// src/repositories/admin.repository.js
// Dashboard summary and user management queries

import { getPool, sql } from '../config/database.js';

/** Dashboard: số liệu tổng quan thời gian thực */
export async function getDashboardSummary() {
  const pool = await getPool();
  const result = await pool.request().query(`
    -- Bàn đang sử dụng
    SELECT
      (SELECT COUNT(*) FROM dining_tables WHERE status = 'OCCUPIED')   AS occupied_tables,
      (SELECT COUNT(*) FROM dining_tables WHERE status = 'AVAILABLE')  AS available_tables,
      (SELECT COUNT(*) FROM dining_tables WHERE status = 'RESERVED')   AS reserved_tables,
      (SELECT COUNT(*) FROM dining_tables)                             AS total_tables,

      -- Đơn hàng hôm nay
      (SELECT COUNT(*) FROM orders
       WHERE CAST(created_at AS DATE) = CAST(SYSDATETIME() AS DATE))  AS orders_today,

      -- Đơn đang mở / đang phục vụ
      (SELECT COUNT(*) FROM orders WHERE status IN ('OPEN','SERVING')) AS active_orders,

      -- Doanh thu hôm nay (từ payments)
      ISNULL((SELECT SUM(amount) FROM payments
              WHERE CAST(paid_at AS DATE) = CAST(SYSDATETIME() AS DATE)), 0) AS revenue_today,

      -- Đặt bàn chờ xác nhận
      (SELECT COUNT(*) FROM reservations WHERE status = 'PENDING')    AS pending_reservations,

      -- Khách đặt bàn hôm nay
      (SELECT COUNT(*) FROM reservations
       WHERE CAST(reserved_at AS DATE) = CAST(SYSDATETIME() AS DATE)) AS reservations_today
  `);
  return result.recordset[0];
}

// ─── User management ───────────────────────────────────────────────────────

/** Danh sách user kèm role, có phân trang + lọc theo role */
export async function listUsers({ page, pageSize, roleId, search }) {
  const pool = await getPool();
  const offset = (page - 1) * pageSize;

  const req = pool.request()
    .input('offset', sql.Int, offset)
    .input('pageSize', sql.Int, pageSize);

  let where = 'WHERE 1=1';
  if (roleId) {
    req.input('roleId', sql.Int, roleId);
    where += ' AND u.role_id = @roleId';
  }
  if (search) {
    req.input('search', sql.NVarChar(150), `%${search}%`);
    where += ' AND (u.email LIKE @search OR e.full_name LIKE @search)';
  }

  const result = await req.query(`
    SELECT
      u.id, u.email, u.is_active, u.created_at,
      r.id AS role_id, r.name AS role_name,
      e.full_name, e.phone, e.position
    FROM users u
    JOIN roles r ON r.id = u.role_id
    LEFT JOIN employees e ON e.user_id = u.id
    ${where}
    ORDER BY u.created_at DESC
    OFFSET @offset ROWS FETCH NEXT @pageSize ROWS ONLY;

    SELECT COUNT(*) AS total
    FROM users u
    JOIN roles r ON r.id = u.role_id
    LEFT JOIN employees e ON e.user_id = u.id
    ${where};
  `);

  return {
    items: result.recordsets[0],
    total: result.recordsets[1][0].total,
  };
}

/** Cập nhật role hoặc is_active của user */
export async function updateUser(id, { roleId, isActive }) {
  const pool = await getPool();
  const req = pool.request().input('id', sql.Int, id);

  const sets = [];
  if (roleId !== undefined) {
    req.input('roleId', sql.Int, roleId);
    sets.push('role_id = @roleId');
  }
  if (isActive !== undefined) {
    req.input('isActive', sql.Bit, isActive ? 1 : 0);
    sets.push('is_active = @isActive');
  }
  if (sets.length === 0) return null;

  sets.push('updated_at = SYSDATETIME()');
  const result = await req.query(`
    UPDATE users SET ${sets.join(', ')} WHERE id = @id;
    SELECT u.id, u.email, u.is_active, u.updated_at,
           r.id AS role_id, r.name AS role_name,
           e.full_name, e.phone
    FROM users u
    JOIN roles r ON r.id = u.role_id
    LEFT JOIN employees e ON e.user_id = u.id
    WHERE u.id = @id;
  `);
  return result.recordset[0] ?? null;
}

/** Danh sách tất cả roles */
export async function listRoles() {
  const pool = await getPool();
  const result = await pool.request().query('SELECT id, name FROM roles ORDER BY id');
  return result.recordset;
}

// ─── Admin menu items (kể cả is_available = 0) ─────────────────────────────

/**
 * Danh sách món ăn cho admin: bao gồm cả món ngừng bán, hỗ trợ search, lọc danh mục, phân trang
 */
export async function listAdminMenuItems({ categoryId, search, page, pageSize }) {
  const pool = await getPool();
  const offset = (page - 1) * pageSize;
  const req = pool.request()
    .input('offset', sql.Int, offset)
    .input('pageSize', sql.Int, pageSize)
    .input('categoryId', sql.Int, categoryId ?? null);

  let searchClause = '';
  if (search) {
    req.input('search', sql.NVarChar(150), `%${search}%`);
    searchClause = 'AND (mi.name LIKE @search OR mi.description LIKE @search)';
  }

  const result = await req.query(`
    SELECT mi.id, mi.category_id,
           mi.name, mi.description,
           mi.price, mi.image_url, mi.is_available, mi.created_at,
           mc.name AS category_name
    FROM menu_items mi
    JOIN menu_categories mc ON mc.id = mi.category_id
    WHERE (@categoryId IS NULL OR mi.category_id = @categoryId)
    ${searchClause}
    ORDER BY mi.category_id ASC, mi.created_at DESC
    OFFSET @offset ROWS FETCH NEXT @pageSize ROWS ONLY;

    SELECT COUNT(1) AS total
    FROM menu_items mi
    WHERE (@categoryId IS NULL OR mi.category_id = @categoryId)
    ${searchClause};
  `);

  return {
    items: result.recordsets[0],
    total: result.recordsets[1][0].total,
  };
}
