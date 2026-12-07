// src/repositories/gallery.repository.js

import { getPool, sql } from '../config/database.js';

export async function listVisible(lang = 'vi', showInFooter = null, category = null) {
  const pool = await getPool();
  const req = pool.request().input('lang', sql.VarChar(5), lang);
  let query = `
      SELECT g.id,
             COALESCE(NULLIF(git.title, N''), g.title) AS title,
             g.thumb_url, g.image_url, g.sort_order, g.is_visible, g.show_in_footer, g.created_at,
             gc.slug AS category_slug
      FROM gallery_images g
      LEFT JOIN gallery_image_translations git ON git.image_id = g.id AND git.lang_code = @lang
      LEFT JOIN gallery_image_categories gic ON gic.image_id = g.id
      LEFT JOIN gallery_categories gc ON gc.id = gic.category_id
      WHERE g.is_visible = 1
  `;
  if (showInFooter !== null && showInFooter !== undefined) {
    req.input('showInFooter', sql.Bit, showInFooter ? 1 : 0);
    query += ` AND g.show_in_footer = @showInFooter`;
  }
  if (category && category !== '*' && category !== 'tat-ca' && category !== 'all') {
    req.input('category', sql.NVarChar(50), category);
    query += ` AND EXISTS (
      SELECT 1 FROM gallery_image_categories gic2
      JOIN gallery_categories gc2 ON gc2.id = gic2.category_id
      WHERE gic2.image_id = g.id
        AND (gc2.slug = @category OR CAST(gc2.id AS NVARCHAR(20)) = @category)
    )`;
  }
  query += ` ORDER BY g.sort_order, g.id`;
  const result = await req.query(query);

  const imageMap = new Map();
  for (const row of result.recordset) {
    if (!imageMap.has(row.id)) {
      imageMap.set(row.id, {
        id: row.id,
        title: row.title,
        thumb_url: row.thumb_url,
        image_url: row.image_url,
        sort_order: row.sort_order,
        is_visible: row.is_visible,
        show_in_footer: row.show_in_footer,
        created_at: row.created_at,
        categories: [],
      });
    }
    if (row.category_slug && row.category_slug !== '*' && row.category_slug !== 'tat-ca') {
      const item = imageMap.get(row.id);
      if (!item.categories.includes(row.category_slug)) {
        item.categories.push(row.category_slug);
      }
    }
  }
  return Array.from(imageMap.values());
}

export async function listCategories(lang = 'vi') {
  const pool = await getPool();
  const result = await pool.request()
    .input('lang', sql.VarChar(5), lang)
    .query(`
      SELECT gc.id,
             gc.slug,
             COALESCE(NULLIF(gct.name, N''), gc.name) AS name,
             gc.sort_order
      FROM gallery_categories gc
      LEFT JOIN gallery_category_translations gct ON gct.category_id = gc.id AND gct.lang_code = @lang
      ORDER BY gc.sort_order
    `);
  return result.recordset;
}

export async function listAll() {
  const pool = await getPool();
  const result = await pool.request().query(`
    SELECT g.*, gic.category_id
    FROM gallery_images g
    LEFT JOIN gallery_image_categories gic ON gic.image_id = g.id
    ORDER BY g.sort_order, g.id
  `);
  const map = new Map();
  for (const row of result.recordset) {
    if (!map.has(row.id)) {
      const img = { ...row };
      delete img.category_id;
      map.set(row.id, { ...img, category_ids: [] });
    }
    if (row.category_id) {
      map.get(row.id).category_ids.push(row.category_id);
    }
  }
  return Array.from(map.values());
}

export async function findImageById(id) {
  const pool = await getPool();
  const result = await pool.request()
    .input('id', sql.Int, id)
    .query('SELECT * FROM gallery_images WHERE id = @id');
  return result.recordset[0] || null;
}

export async function createImage(title, thumbUrl, imageUrl, sortOrder) {
  const pool = await getPool();
  const result = await pool.request()
    .input('title', sql.NVarChar, title ?? null)
    .input('thumbUrl', sql.NVarChar, thumbUrl)
    .input('imageUrl', sql.NVarChar, imageUrl)
    .input('sortOrder', sql.Int, sortOrder ?? 0)
    .query(`
      INSERT INTO gallery_images (title, thumb_url, image_url, sort_order)
      OUTPUT INSERTED.*
      VALUES (@title, @thumbUrl, @imageUrl, @sortOrder)
    `);
  return result.recordset[0];
}

export async function updateImage(id, fields) {
  const pool = await getPool();
  const sets = [];
  const req = pool.request().input('id', sql.Int, id);
  if (fields.title !== undefined) {
    sets.push('title = @title');
    req.input('title', sql.NVarChar, fields.title);
  }
  if (fields.thumb_url !== undefined) {
    sets.push('thumb_url = @thumbUrl');
    req.input('thumbUrl', sql.NVarChar, fields.thumb_url);
  }
  if (fields.image_url !== undefined) {
    sets.push('image_url = @imageUrl');
    req.input('imageUrl', sql.NVarChar, fields.image_url);
  }
  if (fields.sort_order !== undefined) {
    sets.push('sort_order = @sortOrder');
    req.input('sortOrder', sql.Int, fields.sort_order);
  }
  if (fields.is_visible !== undefined) {
    sets.push('is_visible = @isVisible');
    req.input('isVisible', sql.Bit, fields.is_visible ? 1 : 0);
  }
  if (!sets.length) {
    return findImageById(id);
  }
  const result = await req.query(`
    UPDATE gallery_images SET ${sets.join(', ')}
    OUTPUT INSERTED.*
    WHERE id = @id
  `);
  return result.recordset[0] || null;
}

// ── TRANSLATIONS ─────────────────────────────────────────────

export async function getImageTranslations(imageId) {
  const pool = await getPool();
  const result = await pool.request()
    .input('id', sql.Int, imageId)
    .query(`
      SELECT lang_code, title, updated_at
      FROM gallery_image_translations
      WHERE image_id = @id
      ORDER BY lang_code
    `);
  return result.recordset;
}

export async function upsertImageTranslation(imageId, langCode, title) {
  const pool = await getPool();
  const tx = pool.transaction();
  await tx.begin();
  try {
    const upd = await new sql.Request(tx)
      .input('id', sql.Int, imageId)
      .input('lang', sql.VarChar(5), langCode)
      .input('title', sql.NVarChar(150), title)
      .query(`UPDATE gallery_image_translations WITH (UPDLOCK, HOLDLOCK)
              SET title = @title, updated_at = SYSDATETIME()
              WHERE image_id = @id AND lang_code = @lang`);
    if (upd.rowsAffected[0] === 0) {
      await new sql.Request(tx)
        .input('id', sql.Int, imageId)
        .input('lang', sql.VarChar(5), langCode)
        .input('title', sql.NVarChar(150), title)
        .query(`INSERT INTO gallery_image_translations (image_id, lang_code, title)
                VALUES (@id, @lang, @title)`);
    }
    await tx.commit();
    return { image_id: imageId, lang_code: langCode, title };
  } catch (err) {
    await tx.rollback();
    throw err;
  }
}

export async function deleteImage(id) {
  const pool = await getPool();
  const tx = pool.transaction();
  await tx.begin();
  try {
    const check = await new sql.Request(tx).input('id', sql.Int, id).query('SELECT id FROM gallery_images WHERE id = @id');
    if (!check.recordset[0]) {
      await tx.rollback();
      return null;
    }
    await new sql.Request(tx).input('id', sql.Int, id).query('DELETE FROM gallery_image_translations WHERE image_id = @id');
    await new sql.Request(tx).input('id', sql.Int, id).query('DELETE FROM gallery_image_categories WHERE image_id = @id');
    await new sql.Request(tx).input('id', sql.Int, id).query('DELETE FROM gallery_images WHERE id = @id');
    await tx.commit();
    return { deleted: true, id };
  } catch (err) {
    await tx.rollback();
    throw err;
  }
}

export async function setImageCategories(imageId, categoryIds) {
  const pool = await getPool();
  const tx = pool.transaction();
  await tx.begin();
  try {
    await new sql.Request(tx).input('id', sql.Int, imageId).query('DELETE FROM gallery_image_categories WHERE image_id = @id');
    for (const cid of categoryIds) {
      await new sql.Request(tx)
        .input('imageId', sql.Int, imageId)
        .input('categoryId', sql.Int, cid)
        .query('INSERT INTO gallery_image_categories (image_id, category_id) VALUES (@imageId, @categoryId)');
    }
    await tx.commit();
    return { image_id: imageId, category_ids: categoryIds };
  } catch (err) {
    await tx.rollback();
    throw err;
  }
}

export async function findCategoryById(id) {
  const pool = await getPool();
  const result = await pool.request().input('id', sql.Int, id).query('SELECT * FROM gallery_categories WHERE id = @id');
  return result.recordset[0] || null;
}

export async function createCategory(name, slug, sortOrder = 0) {
  const pool = await getPool();
  const result = await pool.request()
    .input('name', sql.NVarChar(100), name)
    .input('slug', sql.VarChar(50), slug)
    .input('sortOrder', sql.Int, sortOrder)
    .query('INSERT INTO gallery_categories (name, slug, sort_order) OUTPUT INSERTED.* VALUES (@name, @slug, @sortOrder)');
  return result.recordset[0];
}

export async function updateCategory(id, fields) {
  const pool = await getPool();
  const sets = [];
  const req = pool.request().input('id', sql.Int, id);
  if (fields.name !== undefined) { sets.push('name = @name'); req.input('name', sql.NVarChar(100), fields.name); }
  if (fields.slug !== undefined) { sets.push('slug = @slug'); req.input('slug', sql.VarChar(50), fields.slug); }
  if (fields.sort_order !== undefined) { sets.push('sort_order = @sortOrder'); req.input('sortOrder', sql.Int, Number(fields.sort_order)); }
  if (!sets.length) return findCategoryById(id);
  const result = await req.query(`UPDATE gallery_categories SET ${sets.join(', ')} OUTPUT INSERTED.* WHERE id = @id`);
  return result.recordset[0] || null;
}

export async function deleteCategory(id) {
  const pool = await getPool();
  const tx = pool.transaction();
  await tx.begin();
  try {
    const check = await new sql.Request(tx).input('id', sql.Int, id).query('SELECT id FROM gallery_categories WHERE id = @id');
    if (!check.recordset[0]) {
      await tx.rollback();
      return null;
    }
    await new sql.Request(tx).input('id', sql.Int, id).query('DELETE FROM gallery_category_translations WHERE category_id = @id');
    await new sql.Request(tx).input('id', sql.Int, id).query('DELETE FROM gallery_image_categories WHERE category_id = @id');
    await new sql.Request(tx).input('id', sql.Int, id).query('DELETE FROM gallery_categories WHERE id = @id');
    await tx.commit();
    return { deleted: true, id };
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
      .query(`UPDATE gallery_category_translations WITH (UPDLOCK, HOLDLOCK)
              SET name = @name, updated_at = SYSDATETIME()
              WHERE category_id = @id AND lang_code = @lang`);
    if (upd.rowsAffected[0] === 0) {
      await new sql.Request(tx)
        .input('id', sql.Int, categoryId)
        .input('lang', sql.VarChar(5), langCode)
        .input('name', sql.NVarChar(100), name)
        .query('INSERT INTO gallery_category_translations (category_id, lang_code, name) VALUES (@id, @lang, @name)');
    }
    await tx.commit();
    return { category_id: categoryId, lang_code: langCode, name };
  } catch (err) {
    await tx.rollback();
    throw err;
  }
}
