// src/repositories/tables.repository.js

import { getPool, sql } from '../config/database.js';

export async function listTables(status) {
  const pool = await getPool();
  const result = await pool.request()
    .input('status', sql.NVarChar, status ?? null)
    .query(`
      SELECT * FROM dining_tables
      WHERE (@status IS NULL OR status = @status)
      ORDER BY code
    `);
  return result.recordset;
}

export async function findTableById(id) {
  const pool = await getPool();
  const result = await pool.request()
    .input('id', sql.Int, id)
    .query('SELECT * FROM dining_tables WHERE id = @id');
  return result.recordset[0] || null;
}

export async function createTable(code, area, capacity, tableType = 'STANDARD') {
  const pool = await getPool();
  const result = await pool.request()
    .input('code', sql.NVarChar, code)
    .input('area', sql.NVarChar, area ?? null)
    .input('capacity', sql.Int, capacity)
    .input('tableType', sql.NVarChar(30), tableType || 'STANDARD')
    .query(`
      INSERT INTO dining_tables (code, area, capacity, table_type)
      OUTPUT INSERTED.*
      VALUES (@code, @area, @capacity, @tableType)
    `);
  return result.recordset[0];
}

export async function updateTableStatus(id, status) {
  const pool = await getPool();
  const result = await pool.request()
    .input('id', sql.Int, id)
    .input('status', sql.NVarChar, status)
    .query(`
      UPDATE dining_tables SET status = @status
      OUTPUT INSERTED.*
      WHERE id = @id
    `);
  return result.recordset[0] || null;
}

export async function updateTable(id, fields) {
  const pool = await getPool();
  const sets = [];
  const req = pool.request().input('id', sql.Int, id);
  if (fields.code !== undefined) {
    sets.push('code = @code');
    req.input('code', sql.NVarChar, fields.code);
  }
  if (fields.area !== undefined) {
    sets.push('area = @area');
    req.input('area', sql.NVarChar, fields.area);
  }
  if (fields.capacity !== undefined) {
    sets.push('capacity = @capacity');
    req.input('capacity', sql.Int, fields.capacity);
  }
  if (fields.table_type !== undefined) {
    sets.push('table_type = @tableType');
    req.input('tableType', sql.NVarChar(30), fields.table_type);
  }
  if (!sets.length) return findTableById(id);
  const result = await req.query(`
    UPDATE dining_tables SET ${sets.join(', ')}
    OUTPUT INSERTED.*
    WHERE id = @id
  `);
  return result.recordset[0] || null;
}

/**
 * Synchronize table status inside an existing transaction:
 * - OUT_OF_SERVICE stays OUT_OF_SERVICE
 * - Any OPEN/SERVING order -> OCCUPIED
 * - Any CONFIRMED reservation within ±2h of now -> RESERVED
 * - Otherwise -> AVAILABLE
 */
export async function syncTableStatusTx(tableId, transaction) {
  if (!tableId) return null;
  const result = await transaction.request()
    .input('tableId', sql.Int, tableId)
    .query(`
      SELECT id, status FROM dining_tables WITH (UPDLOCK, HOLDLOCK) WHERE id = @tableId;

      SELECT COUNT(1) AS open_orders
      FROM orders WITH (UPDLOCK, HOLDLOCK)
      WHERE table_id = @tableId AND status IN ('OPEN', 'SERVING');

      SELECT COUNT(1) AS active_reservations
      FROM reservations r WITH (UPDLOCK, HOLDLOCK)
      WHERE r.status = 'CONFIRMED'
        AND r.reserved_at BETWEEN DATEADD(HOUR, -2, SYSDATETIME()) AND DATEADD(HOUR, 2, SYSDATETIME())
        AND (
          r.table_id = @tableId
          OR EXISTS (
            SELECT 1 FROM reservation_tables rt WITH (UPDLOCK, HOLDLOCK)
            WHERE rt.reservation_id = r.id AND rt.table_id = @tableId
          )
        );
    `);

  const table = result.recordsets[0]?.[0];
  if (!table) return null;
  if (table.status === 'OUT_OF_SERVICE') return table;

  const openOrders = Number(result.recordsets[1]?.[0]?.open_orders || 0);
  const activeReservations = Number(result.recordsets[2]?.[0]?.active_reservations || 0);

  let nextStatus = 'AVAILABLE';
  if (openOrders > 0) nextStatus = 'OCCUPIED';
  else if (activeReservations > 0) nextStatus = 'RESERVED';

  if (table.status === nextStatus) return table;

  const upd = await transaction.request()
    .input('tableId', sql.Int, tableId)
    .input('nextStatus', sql.VarChar(20), nextStatus)
    .query(`
      UPDATE dining_tables SET status = @nextStatus
      OUTPUT INSERTED.*
      WHERE id = @tableId
    `);
  return upd.recordset[0] || table;
}

export async function getTableTranslations(tableId) {
  const pool = await getPool();
  const result = await pool.request()
    .input('id', sql.Int, tableId)
    .query('SELECT lang_code, area, updated_at FROM dining_table_translations WHERE table_id = @id ORDER BY lang_code');
  return result.recordset;
}

export async function upsertTableTranslation(tableId, langCode, area) {
  const pool = await getPool();
  const tx = pool.transaction();
  await tx.begin();
  try {
    const upd = await new sql.Request(tx)
      .input('id', sql.Int, tableId)
      .input('lang', sql.VarChar(5), langCode)
      .input('area', sql.NVarChar(50), area)
      .query(`UPDATE dining_table_translations WITH (UPDLOCK, HOLDLOCK)
              SET area = @area, updated_at = SYSDATETIME()
              WHERE table_id = @id AND lang_code = @lang`);
    if (upd.rowsAffected[0] === 0) {
      await new sql.Request(tx)
        .input('id', sql.Int, tableId)
        .input('lang', sql.VarChar(5), langCode)
        .input('area', sql.NVarChar(50), area)
        .query('INSERT INTO dining_table_translations (table_id, lang_code, area) VALUES (@id, @lang, @area)');
    }
    await tx.commit();
    return { table_id: tableId, lang_code: langCode, area };
  } catch (err) {
    await tx.rollback();
    throw err;
  }
}
