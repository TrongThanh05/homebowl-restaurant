// src/repositories/layout.repository.js
// SQL Server repository for dbo.restaurant_layout_items and public dining_tables queries

import { getPool, sql } from '../config/database.js';

const BASE_SELECT = `
  SELECT
    l.id,
    l.item_type,
    l.floor,
    CAST(l.pos_x AS FLOAT) AS pos_x,
    CAST(l.pos_y AS FLOAT) AS pos_y,
    CAST(l.pos_z AS FLOAT) AS pos_z,
    CAST(l.rot_y AS FLOAT) AS rot_y,
    CAST(l.width AS FLOAT) AS width,
    CAST(l.depth AS FLOAT) AS depth,
    CAST(l.height AS FLOAT) AS height,
    l.label,
    l.table_id,
    l.updated_at,
    t.code AS table_code,
    t.area AS table_area,
    t.capacity AS table_capacity,
    t.status AS table_status
  FROM dbo.restaurant_layout_items l
  LEFT JOIN dbo.dining_tables t ON t.id = l.table_id
`;

function bindLayoutParams(request, item) {
  request.input('item_type', sql.NVarChar(30), item.item_type);
  request.input('floor', sql.NVarChar(30), item.floor);
  request.input('pos_x', sql.Decimal(10, 2), item.pos_x);
  request.input('pos_y', sql.Decimal(10, 2), item.pos_y);
  request.input('pos_z', sql.Decimal(10, 2), item.pos_z);
  request.input('rot_y', sql.Decimal(10, 2), item.rot_y);
  request.input('width', sql.Decimal(10, 2), item.width);
  request.input('depth', sql.Decimal(10, 2), item.depth);
  request.input('height', sql.Decimal(10, 2), item.height);
  request.input('label', sql.NVarChar(100), item.label);
  request.input('table_id', sql.Int, item.table_id);
}

export async function listLayoutItems({ floor } = {}) {
  const pool = await getPool();
  const request = pool.request();
  let query = BASE_SELECT;

  if (floor) {
    request.input('floor', sql.NVarChar(30), floor);
    query += ' WHERE l.floor = @floor';
  }

  query += ' ORDER BY l.floor ASC, l.id ASC';
  const result = await request.query(query);
  return result.recordset;
}

export async function listPublicTables({ area } = {}) {
  const pool = await getPool();
  const request = pool.request();
  let query = `
    SELECT id, code, area, capacity, status
    FROM dbo.dining_tables
  `;

  if (area) {
    request.input('area', sql.NVarChar(50), area);
    query += ' WHERE area = @area';
  }

  query += ' ORDER BY area ASC, code ASC';
  const result = await request.query(query);
  return result.recordset;
}

export async function getLayoutItemById(id) {
  const pool = await getPool();
  const result = await pool
    .request()
    .input('id', sql.Int, id)
    .query(`${BASE_SELECT} WHERE l.id = @id`);
  return result.recordset[0] || null;
}

export async function findDiningTableById(tableId) {
  const pool = await getPool();
  const result = await pool
    .request()
    .input('id', sql.Int, tableId)
    .query('SELECT id, code, area, capacity, status FROM dbo.dining_tables WHERE id = @id');
  return result.recordset[0] || null;
}

export async function findLayoutItemByTableId(tableId, excludeItemId = null) {
  const pool = await getPool();
  const request = pool.request().input('table_id', sql.Int, tableId);
  let query = 'SELECT id, table_id FROM dbo.restaurant_layout_items WHERE table_id = @table_id';
  if (excludeItemId !== null) {
    request.input('exclude_id', sql.Int, excludeItemId);
    query += ' AND id <> @exclude_id';
  }
  const result = await request.query(query);
  return result.recordset[0] || null;
}

export async function createLayoutItem(item) {
  const pool = await getPool();
  const request = pool.request();
  bindLayoutParams(request, item);

  const result = await request.query(`
    INSERT INTO dbo.restaurant_layout_items (
      item_type, floor, pos_x, pos_y, pos_z, rot_y, width, depth, height, label, table_id
    )
    OUTPUT INSERTED.id
    VALUES (
      @item_type, @floor, @pos_x, @pos_y, @pos_z, @rot_y, @width, @depth, @height, @label, @table_id
    );
  `);

  const insertedId = result.recordset[0]?.id;
  return getLayoutItemById(insertedId);
}

export async function updateLayoutItem(id, item) {
  const pool = await getPool();
  const request = pool.request().input('id', sql.Int, id);
  bindLayoutParams(request, item);

  const result = await request.query(`
    UPDATE dbo.restaurant_layout_items
    SET
      item_type  = @item_type,
      floor      = @floor,
      pos_x      = @pos_x,
      pos_y      = @pos_y,
      pos_z      = @pos_z,
      rot_y      = @rot_y,
      width      = @width,
      depth      = @depth,
      height     = @height,
      label      = @label,
      table_id   = @table_id,
      updated_at = SYSUTCDATETIME()
    WHERE id = @id;
    SELECT @@ROWCOUNT AS affected;
  `);

  if (!result.recordset[0]?.affected) {
    return null;
  }
  return getLayoutItemById(id);
}

export async function deleteLayoutItem(id) {
  const pool = await getPool();
  const result = await pool
    .request()
    .input('id', sql.Int, id)
    .query('DELETE FROM dbo.restaurant_layout_items WHERE id = @id; SELECT @@ROWCOUNT AS affected;');

  return Boolean(result.recordset[0]?.affected);
}

export async function saveLayoutBatch(items) {
  const pool = await getPool();
  const transaction = new sql.Transaction(pool);
  let begun = false;

  try {
    await transaction.begin();
    begun = true;

    const keepIds = items
      .map((item) => item.id)
      .filter((id) => Number.isInteger(id) && id > 0);

    // Clear table_id on rows that will be updated/deleted first to avoid transient unique index collisions
    await new sql.Request(transaction).query(
      'UPDATE dbo.restaurant_layout_items SET table_id = NULL WHERE table_id IS NOT NULL;'
    );

    if (keepIds.length > 0) {
      const deleteReq = new sql.Request(transaction);
      const idParams = keepIds.map((id, idx) => {
        const paramName = `keep_${idx}`;
        deleteReq.input(paramName, sql.Int, id);
        return `@${paramName}`;
      });
      await deleteReq.query(
        `DELETE FROM dbo.restaurant_layout_items WHERE id NOT IN (${idParams.join(', ')});`
      );
    } else {
      await new sql.Request(transaction).query('DELETE FROM dbo.restaurant_layout_items;');
    }

    for (const item of items) {
      const req = new sql.Request(transaction);
      bindLayoutParams(req, item);

      if (Number.isInteger(item.id) && item.id > 0) {
        req.input('id', sql.Int, item.id);
        await req.query(`
          UPDATE dbo.restaurant_layout_items
          SET
            item_type  = @item_type,
            floor      = @floor,
            pos_x      = @pos_x,
            pos_y      = @pos_y,
            pos_z      = @pos_z,
            rot_y      = @rot_y,
            width      = @width,
            depth      = @depth,
            height     = @height,
            label      = @label,
            table_id   = @table_id,
            updated_at = SYSUTCDATETIME()
          WHERE id = @id;
        `);
      } else {
        await req.query(`
          INSERT INTO dbo.restaurant_layout_items (
            item_type, floor, pos_x, pos_y, pos_z, rot_y, width, depth, height, label, table_id
          )
          VALUES (
            @item_type, @floor, @pos_x, @pos_y, @pos_z, @rot_y, @width, @depth, @height, @label, @table_id
          );
        `);
      }
    }

    await transaction.commit();
    begun = false;
    return listLayoutItems();
  } catch (err) {
    if (begun) {
      try {
        await transaction.rollback();
      } catch {
        /* ignore rollback failure */
      }
    }
    throw err;
  }
}
