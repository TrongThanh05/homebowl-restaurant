// src/repositories/menu.repository.js

import { getPool, sql } from '../config/database.js';

// ── CATEGORIES ──────────────────────────────────────────────

export async function listCategories(lang = 'vi') {
  const pool = await getPool();
  const result = await pool.request()
    .input('lang', sql.VarChar(5), lang)
    .query(`
      SELECT mc.id,
             COALESCE(NULLIF(mct.name, N''), mc.name) AS name,
             mc.sort_order
      FROM menu_categories mc
      LEFT JOIN menu_category_translations mct ON mct.category_id = mc.id AND mct.lang_code = @lang
      ORDER BY mc.sort_order
    `);
  return result.recordset;
}

export async function findCategoryById(id) {
  const pool = await getPool();
  const result = await pool.request()
    .input('id', sql.Int, id)
    .query('SELECT id, name, sort_order FROM menu_categories WHERE id = @id');
  return result.recordset[0] || null;
}

export async function createCategory(name, sortOrder) {
  const pool = await getPool();
  const result = await pool.request()
    .input('name', sql.NVarChar, name)
    .input('sortOrder', sql.Int, sortOrder ?? 0)
    .query(`
      INSERT INTO menu_categories (name, sort_order)
      OUTPUT INSERTED.*
      VALUES (@name, @sortOrder)
    `);
  return result.recordset[0];
}

export async function updateCategory(id, fields) {
  const pool = await getPool();
  const sets = [];
  const req = pool.request().input('id', sql.Int, id);
  if (fields.name !== undefined) {
    sets.push('name = @name');
    req.input('name', sql.NVarChar, fields.name);
  }
  if (fields.sort_order !== undefined) {
    sets.push('sort_order = @sortOrder');
    req.input('sortOrder', sql.Int, fields.sort_order);
  }
  if (!sets.length) return findCategoryById(id);
  const result = await req.query(`
    UPDATE menu_categories SET ${sets.join(', ')}
    OUTPUT INSERTED.*
    WHERE id = @id
  `);
  return result.recordset[0] || null;
}

export async function deleteCategory(id) {
  const pool = await getPool();
  // Check if any items use this category
  const check = await pool.request()
    .input('id', sql.Int, id)
    .query('SELECT COUNT(1) AS cnt FROM menu_items WHERE category_id = @id');
  if (check.recordset[0].cnt > 0) {
    return { hasItems: true };
  }
  await pool.request()
    .input('id', sql.Int, id)
    .query('DELETE FROM menu_categories WHERE id = @id');
  return { hasItems: false };
}

// ── ITEMS ────────────────────────────────────────────────────

export async function listItems(categoryId, page, pageSize, lang = 'vi') {
  const pool = await getPool();
  const offset = (page - 1) * pageSize;
  const result = await pool.request()
    .input('categoryId', sql.Int, categoryId ?? null)
    .input('offset', sql.Int, offset)
    .input('pageSize', sql.Int, pageSize)
    .input('lang', sql.VarChar(5), lang)
    .query(`
      SELECT mi.id, mi.category_id,
             COALESCE(NULLIF(mit.name, N''), mi.name)               AS name,
             COALESCE(NULLIF(mit.description, N''), mi.description) AS description,
             CAST(mi.price AS FLOAT) AS price,
             mi.image_url,
             mi.is_available,
             CAST(ISNULL(mi.rating, 4.5) AS FLOAT) AS rating,
             ISNULL(sold.total_sold, 0) AS total_sold,
             CASE WHEN ISNULL(sold.total_sold, 0) >= 3 THEN CAST(1 AS BIT) ELSE CAST(0 AS BIT) END AS is_bestseller,
             mi.created_at,
             COALESCE(NULLIF(mct.name, N''), mc.name)               AS category_name,
             wmi.section,
             COALESCE(wmi.sort_order, 999) AS sort_order
      FROM menu_items mi
      JOIN menu_categories mc ON mc.id = mi.category_id
      LEFT JOIN (
        SELECT oi.menu_item_id, SUM(oi.quantity) AS total_sold
        FROM order_items oi
        WHERE oi.status <> 'CANCELLED'
        GROUP BY oi.menu_item_id
      ) sold ON sold.menu_item_id = mi.id
      LEFT JOIN website_menu_items wmi ON wmi.menu_item_id = mi.id
      LEFT JOIN menu_item_translations mit     ON mit.menu_item_id = mi.id AND mit.lang_code = @lang
      LEFT JOIN menu_category_translations mct ON mct.category_id  = mc.id AND mct.lang_code = @lang
      WHERE (@categoryId IS NULL OR mi.category_id = @categoryId)
        AND mi.is_available = 1
      ORDER BY COALESCE(wmi.sort_order, 999) ASC, mi.created_at DESC
      OFFSET @offset ROWS FETCH NEXT @pageSize ROWS ONLY
    `);
  return result.recordset;
}

export async function countItems(categoryId) {
  const pool = await getPool();
  const result = await pool.request()
    .input('categoryId', sql.Int, categoryId ?? null)
    .query(`
      SELECT COUNT(1) AS total
      FROM menu_items mi
      WHERE (@categoryId IS NULL OR mi.category_id = @categoryId)
        AND mi.is_available = 1
    `);
  return result.recordset[0].total;
}

export async function findItemById(id, lang = 'vi') {
  const pool = await getPool();
  const result = await pool.request()
    .input('id', sql.Int, id)
    .input('lang', sql.VarChar(5), lang)
    .query(`
      SELECT mi.id, mi.category_id,
             COALESCE(NULLIF(mit.name, N''), mi.name)               AS name,
             COALESCE(NULLIF(mit.description, N''), mi.description) AS description,
             mi.price, mi.image_url, mi.is_available, mi.created_at,
             mc.name AS category_name,
             wmi.section
      FROM menu_items mi
      JOIN menu_categories mc ON mc.id = mi.category_id
      LEFT JOIN website_menu_items wmi ON wmi.menu_item_id = mi.id
      LEFT JOIN menu_item_translations mit ON mit.menu_item_id = mi.id AND mit.lang_code = @lang
      WHERE mi.id = @id
    `);
  return result.recordset[0] || null;
}

export async function createItem(categoryId, name, description, price, imageUrl) {
  const pool = await getPool();
  const result = await pool.request()
    .input('categoryId', sql.Int, categoryId)
    .input('name', sql.NVarChar, name)
    .input('description', sql.NVarChar, description ?? null)
    .input('price', sql.Decimal(10, 2), price)
    .input('imageUrl', sql.NVarChar, imageUrl ?? null)
    .query(`
      INSERT INTO menu_items (category_id, name, description, price, image_url)
      OUTPUT INSERTED.*
      VALUES (@categoryId, @name, @description, @price, @imageUrl)
    `);
  return result.recordset[0];
}

export async function updateItem(id, fields) {
  const pool = await getPool();
  const sets = [];
  const req = pool.request().input('id', sql.Int, id);
  if (fields.category_id !== undefined) {
    sets.push('category_id = @categoryId');
    req.input('categoryId', sql.Int, fields.category_id);
  }
  if (fields.name !== undefined) {
    sets.push('name = @name');
    req.input('name', sql.NVarChar, fields.name);
  }
  if (fields.description !== undefined) {
    sets.push('description = @description');
    req.input('description', sql.NVarChar, fields.description);
  }
  if (fields.price !== undefined) {
    sets.push('price = @price');
    req.input('price', sql.Decimal(10, 2), fields.price);
  }
  if (fields.image_url !== undefined) {
    sets.push('image_url = @imageUrl');
    req.input('imageUrl', sql.NVarChar, fields.image_url);
  }
  if (!sets.length) return findItemById(id);
  const result = await req.query(`
    UPDATE menu_items SET ${sets.join(', ')}
    OUTPUT INSERTED.*
    WHERE id = @id
  `);
  return result.recordset[0] || null;
}

export async function setAvailability(id, isAvailable) {
  const pool = await getPool();
  const result = await pool.request()
    .input('id', sql.Int, id)
    .input('isAvailable', sql.Bit, isAvailable ? 1 : 0)
    .query(`
      UPDATE menu_items SET is_available = @isAvailable
      OUTPUT INSERTED.*
      WHERE id = @id
    `);
  return result.recordset[0] || null;
}

// ── TRANSLATIONS ─────────────────────────────────────────────

export async function getItemTranslations(menuItemId) {
  const pool = await getPool();
  const result = await pool.request()
    .input('id', sql.Int, menuItemId)
    .query(`
      SELECT lang_code, name, description, updated_at
      FROM menu_item_translations
      WHERE menu_item_id = @id
      ORDER BY lang_code
    `);
  return result.recordset;
}

export async function upsertItemTranslation(menuItemId, langCode, name, description) {
  const pool = await getPool();
  const tx = pool.transaction();
  await tx.begin();
  try {
    const upd = await new sql.Request(tx)
      .input('id', sql.Int, menuItemId)
      .input('lang', sql.VarChar(5), langCode)
      .input('name', sql.NVarChar(150), name)
      .input('desc', sql.NVarChar(500), description)
      .query(`UPDATE menu_item_translations WITH (UPDLOCK, HOLDLOCK)
              SET name = @name, description = @desc, updated_at = SYSDATETIME()
              WHERE menu_item_id = @id AND lang_code = @lang`);
    if (upd.rowsAffected[0] === 0) {
      await new sql.Request(tx)
        .input('id', sql.Int, menuItemId)
        .input('lang', sql.VarChar(5), langCode)
        .input('name', sql.NVarChar(150), name)
        .input('desc', sql.NVarChar(500), description)
        .query(`INSERT INTO menu_item_translations (menu_item_id, lang_code, name, description)
                VALUES (@id, @lang, @name, @desc)`);
    }
    await tx.commit();
    return { menu_item_id: menuItemId, lang_code: langCode, name, description };
  } catch (err) {
    await tx.rollback();
    throw err;
  }
}

export async function upsertCategoryTranslation(categoryId, langCode, name) {
  const pool = await getPool();
  const tx = pool.transaction();
  await tx.begin();
  try {
    const upd = await new sql.Request(tx)
      .input('id', sql.Int, categoryId)
      .input('lang', sql.VarChar(5), langCode)
      .input('name', sql.NVarChar(100), name)
      .query(`UPDATE menu_category_translations WITH (UPDLOCK, HOLDLOCK)
              SET name = @name, updated_at = SYSDATETIME()
              WHERE category_id = @id AND lang_code = @lang`);
    if (upd.rowsAffected[0] === 0) {
      await new sql.Request(tx)
        .input('id', sql.Int, categoryId)
        .input('lang', sql.VarChar(5), langCode)
        .input('name', sql.NVarChar(100), name)
        .query(`INSERT INTO menu_category_translations (category_id, lang_code, name)
                VALUES (@id, @lang, @name)`);
    }
    await tx.commit();
    return { category_id: categoryId, lang_code: langCode, name };
  } catch (err) {
    await tx.rollback();
    throw err;
  }
}

// ── RECIPES ───────────────────────────────────────────────────

export async function getItemRecipe(menuItemId) {
  const pool = await getPool();
  const result = await pool.request()
    .input('menuItemId', sql.Int, menuItemId)
    .query(`
      SELECT mii.menu_item_id, mii.ingredient_id, mii.quantity,
             i.name AS ingredient_name, i.unit
      FROM menu_item_ingredients mii
      JOIN ingredients i ON i.id = mii.ingredient_id
      WHERE mii.menu_item_id = @menuItemId
      ORDER BY i.name
    `);
  return result.recordset;
}

export async function replaceItemRecipe(menuItemId, items) {
  const pool = await getPool();
  const tx = pool.transaction();
  await tx.begin();
  try {
    await new sql.Request(tx)
      .input('menuItemId', sql.Int, menuItemId)
      .query('DELETE FROM menu_item_ingredients WHERE menu_item_id = @menuItemId');

    for (const row of items) {
      await new sql.Request(tx)
        .input('menuItemId', sql.Int, menuItemId)
        .input('ingredientId', sql.Int, row.ingredient_id)
        .input('quantity', sql.Decimal(18, 3), row.quantity)
        .query(`
          INSERT INTO menu_item_ingredients (menu_item_id, ingredient_id, quantity)
          VALUES (@menuItemId, @ingredientId, @quantity)
        `);
    }

    await tx.commit();
    return getItemRecipe(menuItemId);
  } catch (err) {
    await tx.rollback();
    throw err;
  }
}

// ── WEBSITE MENU SECTIONS ─────────────────────────────────────

export async function listWebsiteMenuItems() {
  const pool = await getPool();
  const result = await pool.request().query(`
    SELECT wmi.section, wmi.menu_item_id, wmi.sort_order,
           mi.name, mi.price, mi.is_available
    FROM website_menu_items wmi
    JOIN menu_items mi ON mi.id = wmi.menu_item_id
    ORDER BY wmi.section, wmi.sort_order, mi.name
  `);
  return result.recordset;
}

export async function replaceWebsiteMenuSection(section, items) {
  const pool = await getPool();
  const tx = pool.transaction();
  await tx.begin();
  try {
    await new sql.Request(tx)
      .input('section', sql.VarChar(20), section)
      .query('DELETE FROM website_menu_items WHERE section = @section');

    for (const row of items) {
      await new sql.Request(tx)
        .input('section', sql.VarChar(20), section)
        .input('menuItemId', sql.Int, row.menu_item_id)
        .input('sortOrder', sql.Int, row.sort_order)
        .query(`
          INSERT INTO website_menu_items (section, menu_item_id, sort_order)
          VALUES (@section, @menuItemId, @sortOrder)
        `);
    }

    await tx.commit();
    return listWebsiteMenuItems();
  } catch (err) {
    await tx.rollback();
    throw err;
  }
}
