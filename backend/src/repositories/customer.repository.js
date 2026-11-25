// backend/src/repositories/customer.repository.js
// Truy vấn DB cho khách hàng đang đăng nhập (xác định qua token, không nhận id từ client)

import { getPool, sql } from '../config/database.js';

/**
 * Lấy profile đầy đủ của khách hàng từ user_id (lấy từ JWT payload).
 * JOIN users (avatar) + customers (full_name, phone, email).
 */
export async function findCustomerProfileByUserId(userId) {
  const pool = await getPool();
  const result = await pool.request()
    .input('userId', sql.Int, userId)
    .query(`
      SELECT
        c.id            AS customer_id,
        c.full_name,
        c.phone,
        c.email,
        c.created_at,
        u.id            AS user_id,
        u.email         AS account_email,
        u.avatar,
        u.is_active
      FROM customers c
      JOIN users u ON u.id = c.user_id
      WHERE u.id = @userId
    `);
  return result.recordset[0] || null;
}

/**
 * Cập nhật full_name và/hoặc phone trong bảng customers.
 */
export async function updateCustomerByUserId(userId, { full_name, phone }) {
  const pool = await getPool();
  const sets = [];
  const req  = pool.request().input('userId', sql.Int, userId);

  if (full_name !== undefined) {
    sets.push('full_name = @fullName');
    req.input('fullName', sql.NVarChar, full_name);
  }
  if (phone !== undefined) {
    sets.push('phone = @phone');
    req.input('phone', sql.NVarChar, phone);
  }
  if (!sets.length) return findCustomerProfileByUserId(userId);

  await req.query(`
    UPDATE customers SET ${sets.join(', ')}
    WHERE user_id = @userId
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
        r.reserved_at,
        r.guests,
        r.note,
        r.status,
        r.created_at,
        dt.code  AS table_code,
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
      SELECT r.id, r.reserved_at, r.guests, r.note, r.status, r.created_at,
             dt.code AS table_code, dt.area AS table_area, dt.capacity AS table_capacity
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

  reservation.order_items = itemsResult.recordset; // [] nếu chỉ đặt bàn
  return reservation;
}
