// src/repositories/reservations.repository.js
// Truy vấn SQL Server tham số hóa cho đặt bàn trực tuyến
// Nguồn gán bàn chính: dbo.reservation_tables (cột reservations.table_id giữ bàn đầu tiên để tương thích ngược)

import { getPool, sql } from '../config/database.js';
import { normalizeDateInputToVnLocal } from '../validators/reservations.validator.js';

const TABLE_JOIN_SELECT = `
  SELECT rt.reservation_id, dt.id, dt.code, dt.area, dt.capacity, dt.table_type, dt.status
  FROM reservation_tables rt
  JOIN dining_tables dt ON dt.id = rt.table_id
`;

async function attachTablesToReservations(rows, transaction = null) {
  if (!Array.isArray(rows) || rows.length === 0) return rows || [];
  const ids = [...new Set(rows.map((r) => Number(r.id)).filter((id) => Number.isInteger(id) && id > 0))];
  if (ids.length === 0) return rows;

  const req = transaction ? transaction.request() : (await getPool()).request();
  const idParams = ids.map((id, idx) => {
    const p = `rid_${idx}`;
    req.input(p, sql.Int, id);
    return `@${p}`;
  });

  const tablesRes = await req.query(`
    ${TABLE_JOIN_SELECT}
    WHERE rt.reservation_id IN (${idParams.join(', ')})
    ORDER BY dt.code ASC
  `);

  const byReservation = new Map();
  for (const row of tablesRes.recordset) {
    const list = byReservation.get(row.reservation_id) || [];
    list.push({
      id: row.id,
      code: row.code,
      area: row.area,
      capacity: row.capacity,
      table_type: row.table_type || 'STANDARD',
      status: row.status,
    });
    byReservation.set(row.reservation_id, list);
  }

  return rows.map((r) => {
    const attached = byReservation.get(r.id) || [];
    if (attached.length === 0 && r.table_id && r.table_code) {
      attached.push({
        id: r.table_id,
        code: r.table_code,
        area: r.table_area || null,
        capacity: r.table_capacity ?? null,
        table_type: r.table_type_ref || 'STANDARD',
        status: r.table_status || null,
      });
    }
    return {
      ...r,
      tables: attached,
    };
  });
}

async function attachItemsToReservations(rows, transaction = null) {
  if (!Array.isArray(rows) || rows.length === 0) return rows || [];
  const ids = [...new Set(rows.map((r) => Number(r.id)).filter((id) => Number.isInteger(id) && id > 0))];
  if (ids.length === 0) return rows;

  const req = transaction ? transaction.request() : (await getPool()).request();
  const idParams = ids.map((id, idx) => {
    const p = `irid_${idx}`;
    req.input(p, sql.Int, id);
    return `@${p}`;
  });

  const itemsRes = await req.query(`
    SELECT
      ri.id,
      ri.reservation_id,
      ri.menu_item_id,
      ri.quantity,
      CAST(ri.unit_price AS FLOAT) AS unit_price,
      ri.note,
      mi.name,
      mi.image_url
    FROM reservation_items ri
    JOIN menu_items mi ON mi.id = ri.menu_item_id
    WHERE ri.reservation_id IN (${idParams.join(', ')})
    ORDER BY ri.id ASC
  `);

  const byReservation = new Map();
  for (const row of itemsRes.recordset) {
    const list = byReservation.get(row.reservation_id) || [];
    list.push({
      id: row.id,
      menu_item_id: row.menu_item_id,
      name: row.name,
      image_url: row.image_url || null,
      quantity: row.quantity,
      unit_price: row.unit_price,
      note: row.note || null,
    });
    byReservation.set(row.reservation_id, list);
  }

  return rows.map((r) => ({
    ...r,
    items: byReservation.get(r.id) || [],
  }));
}

async function enrichReservations(rows, transaction = null) {
  const withTables = await attachTablesToReservations(rows, transaction);
  return attachItemsToReservations(withTables, transaction);
}

export async function getReservationSettings() {
  const pool = await getPool();
  const result = await pool.request().query(`
    SELECT setting_key, setting_value
    FROM site_settings
    WHERE setting_key IN (
      'reservation_open_time',
      'reservation_close_time',
      'reservation_slot_minutes',
      'reservation_max_guests',
      'reservation_hold_minutes',
      'reservation_pending_hold_minutes'
    )
  `);
  const map = {};
  for (const row of result.recordset) {
    map[row.setting_key] = row.setting_value;
  }
  return map;
}

/**
 * Kiểm tra bàn trống theo khung giờ (không dựa vào dining_tables.status OCCUPIED/RESERVED,
 * chỉ loại trừ OUT_OF_SERVICE, các lượt đặt trùng khoảng giữ bàn và đơn OPEN/SERVING nếu khung giờ gần hiện tại).
 */
export async function listTablesWithAvailability({
  reservedAtVnLocal,
  holdMinutes,
  pendingHoldMinutes,
}) {
  const pool = await getPool();
  const result = await pool.request()
    .input('reservedAt', sql.VarChar(30), reservedAtVnLocal)
    .input('holdMinutes', sql.Int, holdMinutes)
    .input('pendingHoldMinutes', sql.Int, pendingHoldMinutes)
    .query(`
      SELECT
        dt.id,
        dt.code,
        dt.area,
        dt.capacity,
        dt.table_type,
        dt.status,
        CASE
          WHEN dt.status = 'OUT_OF_SERVICE' THEN 0
          WHEN EXISTS (
            SELECT 1
            FROM reservations r
            WHERE (
              (r.status = 'CONFIRMED' AND ABS(DATEDIFF(MINUTE, r.reserved_at, CAST(@reservedAt AS DATETIME2))) < @holdMinutes)
              OR
              (r.status = 'PENDING' AND ABS(DATEDIFF(MINUTE, r.reserved_at, CAST(@reservedAt AS DATETIME2))) < @pendingHoldMinutes)
            )
            AND (
              r.table_id = dt.id
              OR EXISTS (
                SELECT 1
                FROM reservation_tables rt
                WHERE rt.reservation_id = r.id AND rt.table_id = dt.id
              )
            )
          ) THEN 0
          WHEN ABS(DATEDIFF(MINUTE, SYSDATETIME(), CAST(@reservedAt AS DATETIME2))) < @holdMinutes
            AND EXISTS (
              SELECT 1
              FROM orders o
              WHERE o.table_id = dt.id
                AND o.status IN ('OPEN', 'SERVING')
            ) THEN 0
          ELSE 1
        END AS is_available,
        CASE
          WHEN dt.status = 'OUT_OF_SERVICE' THEN 'OUT_OF_SERVICE'
          WHEN EXISTS (
            SELECT 1
            FROM reservations r
            WHERE (
              (r.status = 'CONFIRMED' AND ABS(DATEDIFF(MINUTE, r.reserved_at, CAST(@reservedAt AS DATETIME2))) < @holdMinutes)
              OR
              (r.status = 'PENDING' AND ABS(DATEDIFF(MINUTE, r.reserved_at, CAST(@reservedAt AS DATETIME2))) < @pendingHoldMinutes)
            )
            AND (
              r.table_id = dt.id
              OR EXISTS (
                SELECT 1
                FROM reservation_tables rt
                WHERE rt.reservation_id = r.id AND rt.table_id = dt.id
              )
            )
          ) THEN 'RESERVED_AT_SLOT'
          WHEN ABS(DATEDIFF(MINUTE, SYSDATETIME(), CAST(@reservedAt AS DATETIME2))) < @holdMinutes
            AND EXISTS (
              SELECT 1
              FROM orders o
              WHERE o.table_id = dt.id
                AND o.status IN ('OPEN', 'SERVING')
            ) THEN 'ACTIVE_ORDER'
          ELSE NULL
        END AS unavailable_reason
      FROM dining_tables dt
      ORDER BY dt.area ASC, dt.code ASC
    `);
  return result.recordset;
}

export async function listLayoutWithAvailability({
  floor = null,
  reservedAtVnLocal = null,
  holdMinutes = 120,
  pendingHoldMinutes = 120,
} = {}) {
  const pool = await getPool();
  const req = pool.request();
  let layoutQuery = `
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
      t.table_type AS table_type,
      t.status AS table_status
    FROM dbo.restaurant_layout_items l
    LEFT JOIN dbo.dining_tables t ON t.id = l.table_id
  `;
  if (floor) {
    req.input('floor', sql.NVarChar(30), floor);
    layoutQuery += ' WHERE l.floor = @floor';
  }
  layoutQuery += ' ORDER BY l.floor ASC, l.id ASC';

  const [layoutResult, tables] = await Promise.all([
    req.query(layoutQuery),
    reservedAtVnLocal
      ? listTablesWithAvailability({ reservedAtVnLocal, holdMinutes, pendingHoldMinutes })
      : pool.request().query(`
          SELECT id, code, area, capacity, table_type, status,
                 CASE WHEN status = 'OUT_OF_SERVICE' THEN 0 ELSE 1 END AS is_available,
                 CASE WHEN status = 'OUT_OF_SERVICE' THEN 'OUT_OF_SERVICE' ELSE NULL END AS unavailable_reason
          FROM dbo.dining_tables
          ORDER BY area ASC, code ASC
        `).then((r) => r.recordset),
  ]);

  const tableMap = new Map(tables.map((t) => [t.id, t]));
  const items = layoutResult.recordset.map((item) => {
    const tbl = item.table_id ? tableMap.get(item.table_id) : null;
    return {
      ...item,
      table_type: tbl ? (tbl.table_type || 'STANDARD') : (item.table_type || null),
      is_available: tbl ? Boolean(tbl.is_available) : null,
      unavailable_reason: tbl ? tbl.unavailable_reason : null,
    };
  });

  return { items, tables };
}

/**
 * Tra cứu hoặc tạo mới khách hàng.
 * Không ghi đè full_name của khách đã tồn tại; chỉ cập nhật thông tin trên customers khi có tài khoản (user_id NOT NULL).
 */
export async function findOrCreateCustomer(fullName, phone, email, transaction = null, userId = null) {
  const getReq = () => (transaction ? transaction.request() : null);
  const pool = transaction ? null : await getPool();

  if (userId) {
    const userReq = getReq() || pool.request();
    const byUser = await userReq
      .input('userId', sql.Int, userId)
      .query('SELECT * FROM customers WHERE user_id = @userId');
    const foundByUser = byUser.recordset[0];
    if (foundByUser) {
      if ((!foundByUser.email && email) || (!foundByUser.phone && phone)) {
        const updReq = getReq() || pool.request();
        const updated = await updReq
          .input('id', sql.Int, foundByUser.id)
          .input('phone', sql.VarChar(20), phone || foundByUser.phone)
          .input('email', sql.NVarChar(150), email || foundByUser.email)
          .query(`
            UPDATE customers
            SET phone = COALESCE(NULLIF(phone, ''), @phone),
                email = COALESCE(email, @email)
            OUTPUT INSERTED.*
            WHERE id = @id
          `);
        return updated.recordset[0] || foundByUser;
      }
      return foundByUser;
    }
  }

  if (phone) {
    const req = getReq() || pool.request();
    const existing = await req
      .input('phone', sql.VarChar(20), phone)
      .query('SELECT TOP 1 * FROM customers WHERE phone = @phone ORDER BY CASE WHEN user_id IS NOT NULL THEN 0 ELSE 1 END, id ASC');
    const found = existing.recordset[0];
    if (found) {
      if (userId && !found.user_id) {
        const linkReq = getReq() || pool.request();
        const linked = await linkReq
          .input('id', sql.Int, found.id)
          .input('userId', sql.Int, userId)
          .input('email', sql.NVarChar(150), !found.email && email ? email : found.email)
          .query(`
            UPDATE customers
            SET user_id = @userId,
                email = COALESCE(email, @email)
            OUTPUT INSERTED.*
            WHERE id = @id
          `);
        return linked.recordset[0] || found;
      }
      // Khách vãng lai: giữ nguyên bản ghi customers để không làm sai lệch lịch sử các đơn trước
      return found;
    }
  }

  const req = getReq() || pool.request();
  const result = await req
    .input('userId', sql.Int, userId ?? null)
    .input('fullName', sql.NVarChar(150), fullName)
    .input('phone', sql.VarChar(20), phone)
    .input('email', sql.NVarChar(150), email ?? null)
    .query(`
      INSERT INTO customers (user_id, full_name, phone, email)
      OUTPUT INSERTED.*
      VALUES (@userId, @fullName, @phone, @email)
    `);
  return result.recordset[0];
}

export async function reservationCodeExistsTx(code, transaction) {
  const req = transaction ? transaction.request() : (await getPool()).request();
  const result = await req
    .input('code', sql.VarChar(20), code)
    .query('SELECT TOP 1 id FROM reservations WITH (UPDLOCK, HOLDLOCK) WHERE reservation_code = @code');
  return Boolean(result.recordset[0]);
}

export async function createReservation(customerId, reservedAt, guests, note, options = {}, transaction = null) {
  const req = transaction ? transaction.request() : (await getPool()).request();
  const tableIds = Array.isArray(options.tableIds)
    ? options.tableIds
    : (options.tableId ? [options.tableId] : []);
  // Cột table_id chỉ lưu bàn đầu tiên để tương thích ngược; reservation_tables là nguồn dữ liệu chính
  const primaryTableId = tableIds.length > 0 ? tableIds[0] : null;
  const status = options.status || 'PENDING';
  const reservedAtVnLocal = normalizeDateInputToVnLocal(reservedAt);

  const result = await req
    .input('customerId', sql.Int, customerId)
    .input('tableId', sql.Int, primaryTableId)
    .input('reservationCode', sql.VarChar(20), options.reservationCode)
    .input('guestName', sql.NVarChar(150), options.guestName ?? null)
    .input('guestPhone', sql.VarChar(20), options.guestPhone ?? null)
    .input('guestEmail', sql.NVarChar(150), options.guestEmail ?? null)
    .input('reservedAt', sql.VarChar(30), reservedAtVnLocal)
    .input('guests', sql.Int, guests)
    .input('tableType', sql.NVarChar(100), options.tableType ?? null)
    .input('occasion', sql.NVarChar(100), options.occasion ?? null)
    .input('seatingPreference', sql.NVarChar(100), options.seatingPreference ?? null)
    .input('promoCode', sql.VarChar(50), options.promoCode ?? null)
    .input('note', sql.NVarChar(500), note ?? null)
    .input('status', sql.VarChar(20), status)
    .query(`
      INSERT INTO reservations (
        customer_id, table_id, reservation_code,
        guest_name, guest_phone, guest_email,
        reserved_at, guests,
        table_type, occasion, seating_preference, promo_code, note, status
      )
      OUTPUT INSERTED.*
      VALUES (
        @customerId, @tableId, @reservationCode,
        @guestName, @guestPhone, @guestEmail,
        CAST(@reservedAt AS DATETIME2), @guests,
        @tableType, @occasion, @seatingPreference, @promoCode, @note, @status
      )
    `);

  const created = result.recordset[0];

  if (tableIds.length > 0) {
    for (const tid of tableIds) {
      const linkReq = transaction ? transaction.request() : (await getPool()).request();
      await linkReq
        .input('reservationId', sql.Int, created.id)
        .input('tableId', sql.Int, tid)
        .query(`
          INSERT INTO reservation_tables (reservation_id, table_id)
          VALUES (@reservationId, @tableId)
        `);
    }
  }

  if (Array.isArray(options.items) && options.items.length > 0) {
    for (const item of options.items) {
      const itemReq = transaction ? transaction.request() : (await getPool()).request();
      await itemReq
        .input('reservationId', sql.Int, created.id)
        .input('menuItemId', sql.Int, item.menu_item_id)
        .input('quantity', sql.Int, item.quantity)
        .input('unitPrice', sql.Decimal(18, 2), item.unit_price)
        .input('note', sql.NVarChar(300), item.note ?? null)
        .query(`
          INSERT INTO reservation_items (reservation_id, menu_item_id, quantity, unit_price, note)
          VALUES (@reservationId, @menuItemId, @quantity, @unitPrice, @note)
        `);
    }
  }

  return findReservationById(created.id, transaction);
}

export async function listReservations({ status, dateVn, fromVn, toVn, search, page, pageSize }) {
  const pool = await getPool();
  const offset = (page - 1) * pageSize;
  const req = pool.request()
    .input('status', sql.VarChar(20), status ?? null)
    .input('dateVn', sql.VarChar(10), dateVn ?? null)
    .input('fromVn', sql.VarChar(30), fromVn ?? null)
    .input('toVn', sql.VarChar(30), toVn ?? null)
    .input('offset', sql.Int, offset)
    .input('pageSize', sql.Int, pageSize);

  let searchClause = '';
  if (search) {
    req.input('search', sql.NVarChar(150), `%${search}%`);
    searchClause = `AND (
      COALESCE(r.guest_name, c.full_name) LIKE @search
      OR COALESCE(r.guest_phone, c.phone) LIKE @search
      OR r.reservation_code LIKE @search
    )`;
  }

  const result = await req.query(`
    SELECT r.*, c.full_name AS customer_name, c.phone AS customer_phone,
           c.email AS customer_email, c.user_id AS customer_user_id,
           dt.code AS table_code, dt.area AS table_area,
           dt.capacity AS table_capacity, dt.table_type AS table_type_ref, dt.status AS table_status
    FROM reservations r
    JOIN customers c ON c.id = r.customer_id
    LEFT JOIN dining_tables dt ON dt.id = r.table_id
    WHERE (@status IS NULL OR r.status = @status)
      AND (@dateVn IS NULL OR CAST(r.reserved_at AS DATE) = CAST(@dateVn AS DATE))
      AND (@fromVn IS NULL OR r.reserved_at >= CAST(@fromVn AS DATETIME2))
      AND (@toVn IS NULL OR r.reserved_at <= CAST(@toVn AS DATETIME2))
      ${searchClause}
    ORDER BY r.reserved_at DESC, r.id DESC
    OFFSET @offset ROWS FETCH NEXT @pageSize ROWS ONLY
  `);

  return enrichReservations(result.recordset);
}

export async function countReservations({ status, dateVn, fromVn, toVn, search }) {
  const pool = await getPool();
  const req = pool.request()
    .input('status', sql.VarChar(20), status ?? null)
    .input('dateVn', sql.VarChar(10), dateVn ?? null)
    .input('fromVn', sql.VarChar(30), fromVn ?? null)
    .input('toVn', sql.VarChar(30), toVn ?? null);

  let searchClause = '';
  if (search) {
    req.input('search', sql.NVarChar(150), `%${search}%`);
    searchClause = `AND (
      COALESCE(r.guest_name, c.full_name) LIKE @search
      OR COALESCE(r.guest_phone, c.phone) LIKE @search
      OR r.reservation_code LIKE @search
    )`;
  }

  const result = await req.query(`
    SELECT COUNT(1) AS total
    FROM reservations r
    JOIN customers c ON c.id = r.customer_id
    WHERE (@status IS NULL OR r.status = @status)
      AND (@dateVn IS NULL OR CAST(r.reserved_at AS DATE) = CAST(@dateVn AS DATE))
      AND (@fromVn IS NULL OR r.reserved_at >= CAST(@fromVn AS DATETIME2))
      AND (@toVn IS NULL OR r.reserved_at <= CAST(@toVn AS DATETIME2))
      ${searchClause}
  `);
  return result.recordset[0].total;
}

export async function findReservationById(id, transaction = null) {
  const req = transaction ? transaction.request() : (await getPool()).request();
  const lockHint = transaction ? 'WITH (UPDLOCK, HOLDLOCK)' : '';
  const result = await req
    .input('id', sql.Int, id)
    .query(`
      SELECT r.*, c.full_name AS customer_name, c.phone AS customer_phone,
             c.email AS customer_email, c.user_id AS customer_user_id,
             dt.code AS table_code, dt.area AS table_area,
             dt.capacity AS table_capacity, dt.table_type AS table_type_ref, dt.status AS table_status
      FROM reservations r ${lockHint}
      JOIN customers c ON c.id = r.customer_id
      LEFT JOIN dining_tables dt ON dt.id = r.table_id
      WHERE r.id = @id
    `);
  if (!result.recordset[0]) return null;
  const enriched = await enrichReservations(result.recordset, transaction);
  return enriched[0];
}

export async function findReservationByCode(code, transaction = null) {
  const req = transaction ? transaction.request() : (await getPool()).request();
  const lockHint = transaction ? 'WITH (UPDLOCK, HOLDLOCK)' : '';
  const result = await req
    .input('code', sql.VarChar(20), code)
    .query(`
      SELECT r.*, c.full_name AS customer_name, c.phone AS customer_phone,
             c.email AS customer_email, c.user_id AS customer_user_id,
             dt.code AS table_code, dt.area AS table_area,
             dt.capacity AS table_capacity, dt.table_type AS table_type_ref, dt.status AS table_status
      FROM reservations r ${lockHint}
      JOIN customers c ON c.id = r.customer_id
      LEFT JOIN dining_tables dt ON dt.id = r.table_id
      WHERE r.reservation_code = @code
    `);
  if (!result.recordset[0]) return null;
  const enriched = await enrichReservations(result.recordset, transaction);
  return enriched[0];
}

export async function findByCodeAndPhone(code, phone, transaction = null) {
  const req = transaction ? transaction.request() : (await getPool()).request();
  const lockHint = transaction ? 'WITH (UPDLOCK, HOLDLOCK)' : '';
  const result = await req
    .input('code', sql.VarChar(20), code)
    .input('phone', sql.VarChar(20), phone)
    .query(`
      SELECT r.*, c.full_name AS customer_name, c.phone AS customer_phone,
             c.email AS customer_email, c.user_id AS customer_user_id,
             dt.code AS table_code, dt.area AS table_area,
             dt.capacity AS table_capacity, dt.table_type AS table_type_ref, dt.status AS table_status,
             CASE WHEN r.status IN ('PENDING', 'CONFIRMED')
                       AND r.reserved_at > DATEADD(HOUR, 2, DATEADD(HOUR, 7, SYSUTCDATETIME()))
                       AND NOT EXISTS (SELECT 1 FROM dbo.orders o WHERE o.reservation_id = r.id)
                  THEN 1 ELSE 0 END AS can_cancel
      FROM reservations r ${lockHint}
      JOIN customers c ON c.id = r.customer_id
      LEFT JOIN dining_tables dt ON dt.id = r.table_id
      WHERE r.reservation_code = @code
        AND (r.guest_phone = @phone OR c.phone = @phone)
    `);
  if (!result.recordset[0]) return null;
  const enriched = await enrichReservations(result.recordset, transaction);
  return enriched[0];
}

export async function findByReservationCodeForLookup(code, transaction = null) {
  const req = transaction ? transaction.request() : (await getPool()).request();
  const result = await req
    .input('code', sql.VarChar(20), code)
    .query(`
      SELECT r.*, c.full_name AS customer_name, c.phone AS customer_phone,
             c.email AS customer_email, c.user_id AS customer_user_id,
             dt.code AS table_code, dt.area AS table_area,
             dt.capacity AS table_capacity, dt.table_type AS table_type_ref, dt.status AS table_status,
             CASE WHEN r.status IN ('PENDING', 'CONFIRMED')
                       AND r.reserved_at > DATEADD(HOUR, 2, DATEADD(HOUR, 7, SYSUTCDATETIME()))
                       AND NOT EXISTS (SELECT 1 FROM dbo.orders o WHERE o.reservation_id = r.id)
                  THEN 1 ELSE 0 END AS can_cancel
      FROM reservations r
      JOIN customers c ON c.id = r.customer_id
      LEFT JOIN dining_tables dt ON dt.id = r.table_id
      WHERE r.reservation_code = @code
    `);
  if (!result.recordset[0]) return null;
  const enriched = await enrichReservations(result.recordset, transaction);
  return enriched[0];
}

export async function findByPhoneForLookup(phone, transaction = null) {
  const req = transaction ? transaction.request() : (await getPool()).request();
  const result = await req
    .input('phone', sql.VarChar(20), phone)
    .query(`
      SELECT TOP 10 r.*, c.full_name AS customer_name, c.phone AS customer_phone,
             c.email AS customer_email, c.user_id AS customer_user_id,
             dt.code AS table_code, dt.area AS table_area,
             dt.capacity AS table_capacity, dt.table_type AS table_type_ref, dt.status AS table_status,
             CASE WHEN r.status IN ('PENDING', 'CONFIRMED')
                       AND r.reserved_at > DATEADD(HOUR, 2, DATEADD(HOUR, 7, SYSUTCDATETIME()))
                       AND NOT EXISTS (SELECT 1 FROM dbo.orders o WHERE o.reservation_id = r.id)
                  THEN 1 ELSE 0 END AS can_cancel
      FROM reservations r
      JOIN customers c ON c.id = r.customer_id
      LEFT JOIN dining_tables dt ON dt.id = r.table_id
      WHERE (r.guest_phone = @phone OR c.phone = @phone)
      ORDER BY CASE WHEN r.status IN ('PENDING', 'CONFIRMED') THEN 0 ELSE 1 END ASC,
               r.reserved_at DESC,
               r.id DESC
    `);
  if (!result.recordset || result.recordset.length === 0) return [];
  return enrichReservations(result.recordset, transaction);
}

export async function findTableByIdTx(tableId, transaction) {
  const result = await transaction.request()
    .input('tableId', sql.Int, tableId)
    .query('SELECT id, code, area, capacity, table_type, status FROM dining_tables WITH (UPDLOCK, HOLDLOCK) WHERE id = @tableId');
  return result.recordset[0] || null;
}

export async function findTablesByIdsTx(tableIds, transaction) {
  if (!Array.isArray(tableIds) || tableIds.length === 0) return [];
  const req = transaction.request();
  const params = tableIds.map((id, idx) => {
    const p = `tid_${idx}`;
    req.input(p, sql.Int, id);
    return `@${p}`;
  });
  const result = await req.query(`
    SELECT id, code, area, capacity, table_type, status
    FROM dining_tables WITH (UPDLOCK, HOLDLOCK)
    WHERE id IN (${params.join(', ')})
  `);
  return result.recordset;
}

export async function findMenuItemsByIdsTx(menuItemIds, transaction) {
  if (!Array.isArray(menuItemIds) || menuItemIds.length === 0) return [];
  const req = transaction ? transaction.request() : (await getPool()).request();
  const params = menuItemIds.map((id, idx) => {
    const p = `mid_${idx}`;
    req.input(p, sql.Int, id);
    return `@${p}`;
  });
  const result = await req.query(`
    SELECT id, name, CAST(price AS FLOAT) AS price, is_available, image_url
    FROM menu_items
    WHERE id IN (${params.join(', ')})
  `);
  return result.recordset;
}

export async function findConflictingReservationTx(tableId, reservedAt, windowHours, excludeId, transaction) {
  const windowMinutes = Math.round(windowHours * 60);
  return findConflictingReservationsForTablesTx(
    [tableId],
    reservedAt,
    windowMinutes,
    windowMinutes,
    excludeId,
    transaction
  );
}

export async function findConflictingReservationsForTablesTx(
  tableIds,
  reservedAt,
  holdMinutes,
  pendingHoldMinutes,
  excludeId,
  transaction
) {
  if (!Array.isArray(tableIds) || tableIds.length === 0) return null;
  const reservedAtVnLocal = normalizeDateInputToVnLocal(reservedAt);
  const req = transaction.request()
    .input('reservedAt', sql.VarChar(30), reservedAtVnLocal)
    .input('holdMinutes', sql.Int, holdMinutes)
    .input('pendingHoldMinutes', sql.Int, pendingHoldMinutes)
    .input('excludeId', sql.Int, excludeId ?? null);

  const params = tableIds.map((id, idx) => {
    const p = `cid_${idx}`;
    req.input(p, sql.Int, id);
    return `@${p}`;
  });
  const inClause = params.join(', ');

  const resConflict = await req.query(`
    SELECT TOP 1 r.id, r.reservation_code, r.reserved_at, r.status, 'RESERVATION' AS conflict_type
    FROM reservations r WITH (UPDLOCK, HOLDLOCK)
    WHERE (@excludeId IS NULL OR r.id <> @excludeId)
      AND (
        (r.status = 'CONFIRMED' AND ABS(DATEDIFF(MINUTE, r.reserved_at, CAST(@reservedAt AS DATETIME2))) < @holdMinutes)
        OR
        (r.status = 'PENDING' AND ABS(DATEDIFF(MINUTE, r.reserved_at, CAST(@reservedAt AS DATETIME2))) < @pendingHoldMinutes)
      )
      AND (
        r.table_id IN (${inClause})
        OR EXISTS (
          SELECT 1
          FROM reservation_tables rt WITH (UPDLOCK, HOLDLOCK)
          WHERE rt.reservation_id = r.id
            AND rt.table_id IN (${inClause})
        )
      )
  `);
  if (resConflict.recordset[0]) return resConflict.recordset[0];

  const ordReq = transaction.request()
    .input('reservedAt', sql.VarChar(30), reservedAtVnLocal)
    .input('holdMinutes', sql.Int, holdMinutes);
  const ordParams = tableIds.map((id, idx) => {
    const p = `oid_${idx}`;
    ordReq.input(p, sql.Int, id);
    return `@${p}`;
  });

  const orderConflict = await ordReq.query(`
    SELECT TOP 1 o.id, o.table_id, o.status, 'ORDER' AS conflict_type
    FROM orders o WITH (UPDLOCK, HOLDLOCK)
    WHERE o.table_id IN (${ordParams.join(', ')})
      AND o.status IN ('OPEN', 'SERVING')
      AND ABS(DATEDIFF(MINUTE, SYSDATETIME(), CAST(@reservedAt AS DATETIME2))) < @holdMinutes
  `);
  return orderConflict.recordset[0] || null;
}

export async function updateReservation(id, fields, transaction = null) {
  const req = (transaction ? transaction.request() : (await getPool()).request()).input('id', sql.Int, id);
  const sets = [];

  if (fields.status !== undefined) {
    sets.push('status = @status');
    req.input('status', sql.VarChar(20), fields.status);
  }
  if (fields.table_ids !== undefined) {
    const primaryId = fields.table_ids.length > 0 ? fields.table_ids[0] : null;
    sets.push('table_id = @tableId');
    req.input('tableId', sql.Int, primaryId);
  } else if (fields.table_id !== undefined) {
    sets.push('table_id = @tableId');
    req.input('tableId', sql.Int, fields.table_id);
  }
  if (fields.note !== undefined) {
    sets.push('note = @note');
    req.input('note', sql.NVarChar(500), fields.note);
  }
  if (fields.reserved_at !== undefined) {
    sets.push('reserved_at = CAST(@reservedAt AS DATETIME2)');
    req.input('reservedAt', sql.VarChar(30), normalizeDateInputToVnLocal(fields.reserved_at));
  }
  if (fields.guests !== undefined) {
    sets.push('guests = @guests');
    req.input('guests', sql.Int, fields.guests);
  }

  if (sets.length > 0) {
    const updResult = await req.query(`
      UPDATE reservations SET ${sets.join(', ')}
      OUTPUT INSERTED.id
      WHERE id = @id
    `);
    if (!updResult.recordset[0]) return null;
  }

  if (fields.table_ids !== undefined) {
    const delReq = transaction ? transaction.request() : (await getPool()).request();
    await delReq
      .input('reservationId', sql.Int, id)
      .query('DELETE FROM reservation_tables WHERE reservation_id = @reservationId');

    for (const tid of fields.table_ids) {
      const insReq = transaction ? transaction.request() : (await getPool()).request();
      await insReq
        .input('reservationId', sql.Int, id)
        .input('tableId', sql.Int, tid)
        .query('INSERT INTO reservation_tables (reservation_id, table_id) VALUES (@reservationId, @tableId)');
    }
  } else if (fields.table_id !== undefined) {
    const delReq = transaction ? transaction.request() : (await getPool()).request();
    await delReq
      .input('reservationId', sql.Int, id)
      .query('DELETE FROM reservation_tables WHERE reservation_id = @reservationId');
    if (fields.table_id) {
      const insReq = transaction ? transaction.request() : (await getPool()).request();
      await insReq
        .input('reservationId', sql.Int, id)
        .input('tableId', sql.Int, fields.table_id)
        .query('INSERT INTO reservation_tables (reservation_id, table_id) VALUES (@reservationId, @tableId)');
    }
  }

  return findReservationById(id, transaction);
}
