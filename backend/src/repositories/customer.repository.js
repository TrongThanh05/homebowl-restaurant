// backend/src/repositories/customer.repository.js
// Truy vấn DB cho khách hàng đang đăng nhập (xác định qua token, không nhận id từ client)

import { getPool, sql } from '../config/database.js';
import { ensureUserProfileColumns } from './auth.repository.js';

/**
 * Lấy profile của tài khoản đang đăng nhập từ bảng users.
 * Không yêu cầu phải có bản ghi trong bảng customers.
 */
export async function findCustomerProfileByUserId(userId) {
  const pool = await getPool();
  await ensureUserProfileColumns(pool);
  const result = await pool.request()
    .input('userId', sql.Int, userId)
    .query(`
      SELECT
        u.id            AS user_id,
        COALESCE(NULLIF(LTRIM(RTRIM(u.full_name)), ''), NULLIF(LTRIM(RTRIM(c.full_name)), ''), u.email) AS full_name,
        COALESCE(NULLIF(LTRIM(RTRIM(u.phone)), ''), c.phone, '') AS phone,
        u.email         AS email,
        u.email         AS account_email,
        u.avatar,
        u.is_active,
        u.created_at
      FROM users u
      LEFT JOIN customers c ON c.user_id = u.id
      WHERE u.id = @userId
    `);
  return result.recordset[0] || null;
}

/**
 * Cập nhật full_name và/hoặc phone trong bảng users.
 */
export async function updateCustomerByUserId(userId, { full_name, phone }) {
  const pool = await getPool();
  await ensureUserProfileColumns(pool);
  const sets = [];
  const req  = pool.request().input('userId', sql.Int, userId);

  if (full_name !== undefined) {
    sets.push('full_name = @fullName');
    req.input('fullName', sql.NVarChar(150), full_name);
  }
  if (phone !== undefined) {
    sets.push('phone = @phone');
    req.input('phone', sql.VarChar(20), phone);
  }
  if (!sets.length) return findCustomerProfileByUserId(userId);

  sets.push('updated_at = SYSDATETIME()');
  await req.query(`
    UPDATE users SET ${sets.join(', ')}
    WHERE id = @userId
  `);
  return findCustomerProfileByUserId(userId);
}

/**
 * Cập nhật avatar trong bảng users.
 */
export async function updateUserAvatar(userId, avatarPath) {
  const pool = await getPool();
  await pool.request()
    .input('userId', sql.Int, userId)
    .input('avatar', sql.NVarChar, avatarPath)
    .query('UPDATE users SET avatar = @avatar, updated_at = SYSDATETIME() WHERE id = @userId');
}

/**
 * Lấy danh sách đặt bàn của khách hàng (phân trang, mới nhất trước).
 * Xác định customer_id từ user_id; không nhận customer_id từ bên ngoài.
 */
export async function listReservationsByUserId(userId, page, pageSize) {
  const pool   = await getPool();
  const offset = (page - 1) * pageSize;
  const result = await pool.request()
    .input('userId',   sql.Int, userId)
    .input('offset',   sql.Int, offset)
    .input('pageSize', sql.Int, pageSize)
    .query(`
      SELECT
        r.id,
        r.reservation_code,
        CONVERT(VARCHAR(19), r.reserved_at, 126) + '+07:00' AS reserved_at,
        r.guests,
        r.table_type,
        r.occasion,
        r.seating_preference,
        r.note,
        r.status,
        CONVERT(VARCHAR(19), r.created_at, 126) + '+07:00' AS created_at,
        COALESCE(
          (
            SELECT STRING_AGG(dt2.code, ', ') WITHIN GROUP (ORDER BY dt2.code)
            FROM reservation_tables rt
            JOIN dining_tables dt2 ON dt2.id = rt.table_id
            WHERE rt.reservation_id = r.id
          ),
          dt.code
        ) AS table_code,
        dt.area  AS table_area
      FROM reservations r
      JOIN customers c ON c.id = r.customer_id
      LEFT JOIN dining_tables dt ON dt.id = r.table_id
      WHERE c.user_id = @userId
      ORDER BY r.created_at DESC
      OFFSET @offset ROWS FETCH NEXT @pageSize ROWS ONLY
    `);
  return result.recordset;
}

export async function countReservationsByUserId(userId) {
  const pool   = await getPool();
  const result = await pool.request()
    .input('userId', sql.Int, userId)
    .query(`
      SELECT COUNT(1) AS total
      FROM reservations r
      JOIN customers c ON c.id = r.customer_id
      WHERE c.user_id = @userId
    `);
  return result.recordset[0].total;
}

/**
 * Lấy chi tiết 1 lần đặt bàn; chỉ trả nếu thuộc về user đang đăng nhập.
 * Kèm danh sách món nếu có orders liên kết.
 */
export async function findReservationDetailByUserIdAndId(userId, reservationId) {
  const pool = await getPool();

  // Kiểm tra ownership
  const ownerResult = await pool.request()
    .input('userId',        sql.Int, userId)
    .input('reservationId', sql.Int, reservationId)
    .query(`
      SELECT r.id,
             r.reservation_code,
             CONVERT(VARCHAR(19), r.reserved_at, 126) + '+07:00' AS reserved_at,
             r.guests, r.table_type, r.occasion, r.seating_preference, r.note, r.status,
             CONVERT(VARCHAR(19), r.created_at, 126) + '+07:00' AS created_at,
             COALESCE(
               (
                 SELECT STRING_AGG(dt2.code, ', ') WITHIN GROUP (ORDER BY dt2.code)
                 FROM reservation_tables rt
                 JOIN dining_tables dt2 ON dt2.id = rt.table_id
                 WHERE rt.reservation_id = r.id
               ),
               dt.code
             ) AS table_code,
             dt.area AS table_area, dt.capacity AS table_capacity
      FROM reservations r
      JOIN customers c ON c.id = r.customer_id
      LEFT JOIN dining_tables dt ON dt.id = r.table_id
      WHERE c.user_id = @userId AND r.id = @reservationId
    `);

  if (!ownerResult.recordset[0]) return null; // không tồn tại hoặc không phải của user này

  const reservation = ownerResult.recordset[0];

  // Lấy danh sách món từ order liên kết (nếu có)
  const itemsResult = await pool.request()
    .input('reservationId', sql.Int, reservationId)
    .query(`
      SELECT
        mi.name        AS item_name,
        mi.price       AS unit_price,
        oi.quantity,
        oi.unit_price  AS charged_price,
        oi.note        AS item_note,
        oi.status      AS item_status
      FROM orders o
      JOIN order_items oi ON oi.order_id  = o.id
      JOIN menu_items  mi ON mi.id = oi.menu_item_id
      WHERE o.reservation_id = @reservationId
        AND oi.status <> 'CANCELLED'
      ORDER BY mi.name
    `);

  if (itemsResult.recordset.length > 0) {
    reservation.order_items = itemsResult.recordset;
  } else {
    const preOrderRes = await pool.request()
      .input('reservationId', sql.Int, reservationId)
      .query(`
        SELECT
          mi.name       AS item_name,
          mi.price      AS unit_price,
          ri.quantity,
          ri.unit_price AS charged_price,
          ri.note       AS item_note,
          'PRE_ORDER'   AS item_status
        FROM reservation_items ri
        JOIN menu_items mi ON mi.id = ri.menu_item_id
        WHERE ri.reservation_id = @reservationId
        ORDER BY ri.id ASC
      `);
    reservation.order_items = preOrderRes.recordset;
  }
  return reservation;
}

/**
 * Danh sách khách hàng cho quản lý/admin (phân trang, tìm theo tên/SĐT/email),
 * kèm số lần đặt bàn, lần cuối ghé, và đánh giá gần nhất.
 */
export async function listCustomers({ page, pageSize, search }) {
  const pool = await getPool();
  const offset = (page - 1) * pageSize;
  const searchPattern = search ? `%${search}%` : null;

  const result = await pool.request()
    .input('search', sql.NVarChar, searchPattern)
    .input('offset', sql.Int, offset)
    .input('pageSize', sql.Int, pageSize)
    .query(`
      SELECT
        c.id,
        c.user_id,
        c.full_name,
        c.phone,
        COALESCE(c.email, u.email) AS email,
        c.created_at,
        (SELECT COUNT(1) FROM reservations r WHERE r.customer_id = c.id) AS reservation_count,
        (SELECT MAX(r.reserved_at) FROM reservations r WHERE r.customer_id = c.id) AS last_visit,
        lr.rating       AS latest_review_rating,
        lr.content      AS latest_review_content,
        lr.created_at   AS latest_review_at,
        lr.is_published AS latest_review_published
      FROM customers c
      LEFT JOIN users u ON u.id = c.user_id
      OUTER APPLY (
        SELECT TOP 1 rv.rating, rv.content, rv.created_at, rv.is_published
        FROM reviews rv
        WHERE rv.customer_id = c.id
        ORDER BY rv.created_at DESC, rv.id DESC
      ) lr
      WHERE (@search IS NULL
             OR c.full_name LIKE @search
             OR c.phone LIKE @search
             OR COALESCE(c.email, u.email) LIKE @search)
      ORDER BY c.created_at DESC, c.id DESC
      OFFSET @offset ROWS FETCH NEXT @pageSize ROWS ONLY
    `);
  return result.recordset;
}

export async function countCustomers(search) {
  const pool = await getPool();
  const searchPattern = search ? `%${search}%` : null;
  const result = await pool.request()
    .input('search', sql.NVarChar, searchPattern)
    .query(`
      SELECT COUNT(1) AS total
      FROM customers c
      LEFT JOIN users u ON u.id = c.user_id
      WHERE (@search IS NULL
             OR c.full_name LIKE @search
             OR c.phone LIKE @search
             OR COALESCE(c.email, u.email) LIKE @search)
    `);
  return result.recordset[0].total;
}
