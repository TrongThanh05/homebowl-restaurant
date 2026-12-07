// src/repositories/orders.repository.js

import { getPool, sql } from '../config/database.js';

export async function createOrder(tableId, employeeId, reservationId, note, transaction = null) {
  const req = transaction ? transaction.request() : (await getPool()).request();
  const result = await req
    .input('tableId', sql.Int, tableId)
    .input('employeeId', sql.Int, employeeId ?? null)
    .input('reservationId', sql.Int, reservationId ?? null)
    .input('note', sql.NVarChar(500), note ?? null)
    .query(`
      INSERT INTO orders (table_id, employee_id, reservation_id, note, status)
      OUTPUT INSERTED.*
      VALUES (@tableId, @employeeId, @reservationId, @note, 'OPEN')
    `);
  return result.recordset[0];
}

export async function findTableByIdTx(tableId, transaction) {
  const result = await transaction.request()
    .input('tableId', sql.Int, tableId)
    .query('SELECT id, code, status, capacity FROM dining_tables WITH (UPDLOCK, HOLDLOCK) WHERE id = @tableId');
  return result.recordset[0] || null;
}

export async function listOrders({ status, tableId, from, to, search, page, pageSize }) {
  const pool = await getPool();
  const offset = (page - 1) * pageSize;
  const req = pool.request()
    .input('status', sql.VarChar(20), status ?? null)
    .input('tableId', sql.Int, tableId ?? null)
    .input('from', sql.DateTime2, from ?? null)
    .input('to', sql.DateTime2, to ?? null)
    .input('offset', sql.Int, offset)
    .input('pageSize', sql.Int, pageSize);

  let searchClause = '';
  if (search) {
    req.input('search', sql.NVarChar(150), `%${search}%`);
    searchClause = `AND (CAST(o.id AS NVARCHAR(20)) LIKE @search OR dt.code LIKE @search OR e.full_name LIKE @search OR o.note LIKE @search)`;
  }

  const result = await req.query(`
      SELECT o.*, dt.code AS table_code, e.full_name AS employee_name
      FROM orders o
      LEFT JOIN dining_tables dt ON dt.id = o.table_id
      LEFT JOIN employees e ON e.id = o.employee_id
      WHERE (@status IS NULL OR o.status = @status)
        AND (@tableId IS NULL OR o.table_id = @tableId)
        AND (@from IS NULL OR o.created_at >= @from)
        AND (@to IS NULL OR o.created_at <= @to)
        ${searchClause}
      ORDER BY o.created_at DESC
      OFFSET @offset ROWS FETCH NEXT @pageSize ROWS ONLY
    `);
  return result.recordset;
}

export async function countOrders({ status, tableId, from, to, search }) {
  const pool = await getPool();
  const req = pool.request()
    .input('status', sql.VarChar(20), status ?? null)
    .input('tableId', sql.Int, tableId ?? null)
    .input('from', sql.DateTime2, from ?? null)
    .input('to', sql.DateTime2, to ?? null);

  let searchClause = '';
  if (search) {
    req.input('search', sql.NVarChar(150), `%${search}%`);
    searchClause = `AND (CAST(o.id AS NVARCHAR(20)) LIKE @search OR dt.code LIKE @search OR e.full_name LIKE @search OR o.note LIKE @search)`;
  }

  const result = await req.query(`
      SELECT COUNT(1) AS total
      FROM orders o
      LEFT JOIN dining_tables dt ON dt.id = o.table_id
      LEFT JOIN employees e ON e.id = o.employee_id
      WHERE (@status IS NULL OR o.status = @status)
        AND (@tableId IS NULL OR o.table_id = @tableId)
        AND (@from IS NULL OR o.created_at >= @from)
        AND (@to IS NULL OR o.created_at <= @to)
        ${searchClause}
    `);
  return result.recordset[0].total;
}

export async function findOrderById(id, transaction = null) {
  const req1 = transaction ? transaction.request() : (await getPool()).request();
  const lockHint = transaction ? 'WITH (UPDLOCK, HOLDLOCK)' : '';
  const orderResult = await req1
    .input('id', sql.Int, id)
    .query(`
      SELECT o.*, dt.code AS table_code, e.full_name AS employee_name
      FROM orders o ${lockHint}
      LEFT JOIN dining_tables dt ON dt.id = o.table_id
      LEFT JOIN employees e ON e.id = o.employee_id
      WHERE o.id = @id
    `);
  const order = orderResult.recordset[0];
  if (!order) return null;

  const req2 = transaction ? transaction.request() : (await getPool()).request();
  const itemsResult = await req2
    .input('orderId', sql.Int, id)
    .query(`
      SELECT oi.*, mi.name AS item_name
      FROM order_items oi
      JOIN menu_items mi ON mi.id = oi.menu_item_id
      WHERE oi.order_id = @orderId
    `);
  order.items = itemsResult.recordset;
  return order;
}

export async function updateOrderStatus(id, status, closedAt, transaction = null) {
  const req = (transaction ? transaction.request() : (await getPool()).request())
    .input('id', sql.Int, id)
    .input('status', sql.VarChar(20), status);

  if (closedAt) {
    req.input('closedAt', sql.DateTime2, closedAt);
    const result = await req.query(`
      UPDATE orders SET status = @status, closed_at = @closedAt
      OUTPUT INSERTED.*
      WHERE id = @id
    `);
    return result.recordset[0] || null;
  }
  const result = await req.query(`
    UPDATE orders SET status = @status
    OUTPUT INSERTED.*
    WHERE id = @id
  `);
  return result.recordset[0] || null;
}

export async function cancelRemainingOrderItemsTx(orderId, transaction) {
  const result = await transaction.request()
    .input('orderId', sql.Int, orderId)
    .query(`
      UPDATE order_items
      SET status = 'CANCELLED'
      OUTPUT DELETED.id, DELETED.menu_item_id, DELETED.quantity, DELETED.status AS prev_status
      WHERE order_id = @orderId AND status <> 'CANCELLED'
    `);
  return result.recordset;
}

export async function findOrderItemByIdTx(orderId, itemId, transaction) {
  const result = await transaction.request()
    .input('orderId', sql.Int, orderId)
    .input('itemId', sql.Int, itemId)
    .query(`
      SELECT oi.*, mi.name AS item_name
      FROM order_items oi WITH (UPDLOCK, HOLDLOCK)
      JOIN menu_items mi ON mi.id = oi.menu_item_id
      WHERE oi.id = @itemId AND oi.order_id = @orderId
    `);
  return result.recordset[0] || null;
}

export async function updateOrderItemFieldsTx(itemId, { quantity, note, status }, transaction) {
  const req = transaction.request().input('id', sql.Int, itemId);
  const sets = [];
  if (quantity !== undefined) {
    sets.push('quantity = @quantity');
    req.input('quantity', sql.Int, quantity);
  }
  if (note !== undefined) {
    sets.push('note = @note');
    req.input('note', sql.NVarChar(300), note);
  }
  if (status !== undefined) {
    sets.push('status = @status');
    req.input('status', sql.VarChar(20), status);
  }
  if (!sets.length) return null;
  const result = await req.query(`
    UPDATE order_items SET ${sets.join(', ')}
    OUTPUT INSERTED.*
    WHERE id = @id
  `);
  return result.recordset[0] || null;
}

export async function getRecipeForMenuItemTx(menuItemId, transaction) {
  const result = await transaction.request()
    .input('menuItemId', sql.Int, menuItemId)
    .query(`
      SELECT ingredient_id, quantity
      FROM menu_item_ingredients
      WHERE menu_item_id = @menuItemId
    `);
  return result.recordset;
}

export async function listOrderItemStockMovementsTx(orderItemId, transaction) {
  const result = await transaction.request()
    .input('orderItemId', sql.Int, orderItemId)
    .query(`
      SELECT ingredient_id, type, quantity
      FROM stock_movements WITH (UPDLOCK, HOLDLOCK)
      WHERE order_item_id = @orderItemId
    `);
  return result.recordset;
}

export async function insertStockMovementForOrderItemTx({
  ingredientId,
  type,
  quantity,
  orderItemId,
  employeeId,
  note,
}, transaction) {
  await transaction.request()
    .input('ingredientId', sql.Int, ingredientId)
    .input('type', sql.VarChar(10), type)
    .input('quantity', sql.Decimal(18, 3), quantity)
    .input('orderItemId', sql.Int, orderItemId)
    .input('employeeId', sql.Int, employeeId ?? null)
    .input('note', sql.NVarChar(300), note ?? null)
    .query(`
      INSERT INTO stock_movements (ingredient_id, type, quantity, order_item_id, created_by, note)
      VALUES (@ingredientId, @type, @quantity, @orderItemId, @employeeId, @note)
    `);
}

export async function listKitchenItems(statuses = ['NEW', 'COOKING']) {
  const pool = await getPool();
  const req = pool.request();
  const placeholders = statuses.map((s, idx) => {
    const p = `st${idx}`;
    req.input(p, sql.VarChar(20), s);
    return `@${p}`;
  });
  const result = await req.query(`
    SELECT oi.id,
           oi.order_id,
           oi.menu_item_id,
           mi.name AS item_name,
           oi.quantity,
           oi.unit_price,
           oi.note,
           oi.status,
           o.table_id,
           dt.code AS table_code,
           o.created_at AS order_created_at,
           DATEDIFF(MINUTE, o.created_at, SYSDATETIME()) AS wait_minutes
    FROM order_items oi
    JOIN orders o ON o.id = oi.order_id
    JOIN menu_items mi ON mi.id = oi.menu_item_id
    LEFT JOIN dining_tables dt ON dt.id = o.table_id
    WHERE o.status IN ('OPEN', 'SERVING')
      AND oi.status IN (${placeholders.join(', ')})
    ORDER BY o.created_at ASC, oi.id ASC
  `);
  return result.recordset;
}

export async function moveOrderToTableTx(orderId, targetTableId, transaction) {
  const result = await transaction.request()
    .input('orderId', sql.Int, orderId)
    .input('targetTableId', sql.Int, targetTableId)
    .query(`
      UPDATE orders SET table_id = @targetTableId
      OUTPUT INSERTED.*
      WHERE id = @orderId
    `);
  return result.recordset[0] || null;
}

export async function mergeOrderItemsAndCloseSourceTx(sourceOrderId, targetOrderId, transaction) {
  await transaction.request()
    .input('sourceOrderId', sql.Int, sourceOrderId)
    .input('targetOrderId', sql.Int, targetOrderId)
    .query(`
      UPDATE order_items SET order_id = @targetOrderId WHERE order_id = @sourceOrderId;
      UPDATE orders
      SET status = 'CANCELLED',
          closed_at = SYSDATETIME(),
          note = CONCAT(ISNULL(note, N''), N' [Gộp sang đơn #', CAST(@targetOrderId AS NVARCHAR(20)), N']')
      WHERE id = @sourceOrderId;
    `);
}

export async function addOrderItem(orderId, menuItemId, quantity, unitPrice, note) {
  const pool = await getPool();
  const result = await pool.request()
    .input('orderId', sql.Int, orderId)
    .input('menuItemId', sql.Int, menuItemId)
    .input('quantity', sql.Int, quantity)
    .input('unitPrice', sql.Decimal(10, 2), unitPrice)
    .input('note', sql.NVarChar, note ?? null)
    .query(`
      INSERT INTO order_items (order_id, menu_item_id, quantity, unit_price, note, status)
      OUTPUT INSERTED.*
      VALUES (@orderId, @menuItemId, @quantity, @unitPrice, @note, 'NEW')
    `);
  return result.recordset[0];
}

export async function updateOrderItemStatus(itemId, status) {
  const pool = await getPool();
  const result = await pool.request()
    .input('id', sql.Int, itemId)
    .input('status', sql.NVarChar, status)
    .query(`
      UPDATE order_items SET status = @status
      OUTPUT INSERTED.*
      WHERE id = @id
    `);
  return result.recordset[0] || null;
}

export async function cancelOrderItem(itemId) {
  const pool = await getPool();
  const result = await pool.request()
    .input('id', sql.Int, itemId)
    .query(`
      UPDATE order_items SET status = 'CANCELLED'
      OUTPUT INSERTED.*
      WHERE id = @id
    `);
  return result.recordset[0] || null;
}

export async function getOrderItems(orderId) {
  const pool = await getPool();
  const result = await pool.request()
    .input('orderId', sql.Int, orderId)
    .query(`
      SELECT oi.*, mi.name AS item_name
      FROM order_items oi
      JOIN menu_items mi ON mi.id = oi.menu_item_id
      WHERE oi.order_id = @orderId
    `);
  return result.recordset;
}

export async function checkOpenOrderForTable(tableId, transaction = null) {
  const req = transaction ? transaction.request() : (await getPool()).request();
  const lockHint = transaction ? 'WITH (UPDLOCK, HOLDLOCK)' : '';
  const result = await req
    .input('tableId', sql.Int, tableId)
    .query(`
      SELECT id FROM orders ${lockHint}
      WHERE table_id = @tableId AND status IN ('OPEN', 'SERVING')
    `);
  return result.recordset[0] || null;
}
