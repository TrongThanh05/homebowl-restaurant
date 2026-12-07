// src/services/orders.service.js

import * as defaultOrdersRepo from '../repositories/orders.repository.js';
import { findItemById as defaultFindMenuItemById } from '../repositories/menu.repository.js';
import { syncTableStatusTx as defaultSyncTableStatusTx } from '../repositories/tables.repository.js';
import { getPool as defaultGetPool, sql } from '../config/database.js';
import { badRequest, notFound, conflict, forbidden } from '../utils/errors.js';

export const VALID_ORDER_STATUSES = ['OPEN', 'SERVING', 'PAID', 'CANCELLED'];
export const VALID_ITEM_STATUSES = ['NEW', 'COOKING', 'READY', 'SERVED', 'CANCELLED'];

export const ITEM_TRANSITIONS = Object.freeze({
  NEW: ['COOKING', 'CANCELLED'],
  COOKING: ['READY', 'CANCELLED'],
  READY: ['SERVED', 'CANCELLED'],
  SERVED: [],
  CANCELLED: [],
});

function parseDateBoundary(val, endOfDay = false) {
  if (!val) return null;
  const s = String(val).trim();
  if (!s) return null;
  const d = /^\d{4}-\d{2}-\d{2}$/.test(s)
    ? new Date(`${s}T${endOfDay ? '23:59:59.999' : '00:00:00.000'}`)
    : new Date(s);
  if (isNaN(d.getTime())) throw badRequest('Định dạng ngày lọc không hợp lệ');
  return d;
}

export function createOrdersService({
  repo = defaultOrdersRepo,
  findMenuItemById = defaultFindMenuItemById,
  syncTableStatusTx = defaultSyncTableStatusTx,
  getPool = defaultGetPool,
  createTransaction = async () => {
    const pool = await getPool();
    return new sql.Transaction(pool);
  },
} = {}) {
  async function getEmployeeIdByUserId(userId) {
    if (!userId) return null;
    const pool = await getPool();
    const result = await pool.request()
      .input('userId', sql.Int, userId)
      .query('SELECT id FROM employees WHERE user_id = @userId AND is_active = 1');
    return result.recordset[0]?.id ?? null;
  }

  async function deductStockForItemTx(item, employeeId, tx) {
    const existingMovements = await repo.listOrderItemStockMovementsTx(item.id, tx);
    const hasOut = existingMovements.some((m) => m.type === 'OUT');
    if (hasOut) return;

    const recipe = await repo.getRecipeForMenuItemTx(item.menu_item_id, tx);
    for (const ing of recipe) {
      const qty = Number(ing.quantity) * Number(item.quantity);
      if (qty > 0) {
        await repo.insertStockMovementForOrderItemTx({
          ingredientId: ing.ingredient_id,
          type: 'OUT',
          quantity: qty,
          orderItemId: item.id,
          employeeId,
          note: `Xuất kho theo công thức món #${item.id}`,
        }, tx);
      }
    }
  }

  async function restoreStockForItemTx(item, employeeId, tx) {
    const existingMovements = await repo.listOrderItemStockMovementsTx(item.id, tx);
    const outByIngredient = new Map();
    const inByIngredient = new Map();
    for (const m of existingMovements) {
      const q = Number(m.quantity || 0);
      if (m.type === 'OUT') {
        outByIngredient.set(m.ingredient_id, (outByIngredient.get(m.ingredient_id) || 0) + q);
      } else if (m.type === 'IN' || m.type === 'ADJUST') {
        inByIngredient.set(m.ingredient_id, (inByIngredient.get(m.ingredient_id) || 0) + q);
      }
    }
    for (const [ingredientId, outQty] of outByIngredient.entries()) {
      const restored = inByIngredient.get(ingredientId) || 0;
      const diff = outQty - restored;
      if (diff > 0) {
        await repo.insertStockMovementForOrderItemTx({
          ingredientId,
          type: 'IN',
          quantity: diff,
          orderItemId: item.id,
          employeeId,
          note: `Hoàn kho do hủy món #${item.id}`,
        }, tx);
      }
    }
  }

  async function createOrder(body, user) {
    const tableId = Number(body?.table_id);
    if (!Number.isInteger(tableId) || tableId <= 0) throw badRequest('table_id là bắt buộc');

    const employeeId = user ? await getEmployeeIdByUserId(user.id) : null;

    const tx = await createTransaction();
    await tx.begin();
    try {
      const table = await repo.findTableByIdTx(tableId, tx);
      if (!table) throw notFound('Bàn không tồn tại');
      if (table.status === 'OUT_OF_SERVICE') {
        throw conflict('Bàn đang ngừng phục vụ (OUT_OF_SERVICE)', 'TABLE_OUT_OF_SERVICE');
      }

      const existing = await repo.checkOpenOrderForTable(tableId, tx);
      if (existing) throw conflict('Bàn này đang có order đang mở', 'TABLE_HAS_OPEN_ORDER');

      const order = await repo.createOrder(
        tableId,
        employeeId,
        body?.reservation_id ?? null,
        body?.note ?? null,
        tx
      );
      await syncTableStatusTx(tableId, tx);
      await tx.commit();
      return order;
    } catch (err) {
      try { await tx.rollback(); } catch { /* ignore */ }
      throw err;
    }
  }

  async function listOrders(query) {
    const page = Math.max(1, parseInt(query.page || '1', 10));
    const pageSize = Math.min(100, Math.max(1, parseInt(query.pageSize || '10', 10)));
    const status = query.status || null;
    const tableId = query.tableId ? parseInt(query.tableId, 10) : null;
    const from = parseDateBoundary(query.from, false);
    const to = parseDateBoundary(query.to, true);
    const search = query.search?.trim() || null;

    if (status && !VALID_ORDER_STATUSES.includes(status)) {
      throw badRequest(`Trạng thái không hợp lệ. Các giá trị hợp lệ: ${VALID_ORDER_STATUSES.join(', ')}`);
    }

    const [items, total] = await Promise.all([
      repo.listOrders({ status, tableId, from, to, search, page, pageSize }),
      repo.countOrders({ status, tableId, from, to, search }),
    ]);

    return { items, meta: { page, pageSize, total } };
  }

  async function getOrderById(id) {
    const order = await repo.findOrderById(Number(id));
    if (!order) throw notFound('Order không tồn tại');
    return order;
  }

  async function addItem(orderId, body) {
    const { menu_item_id, quantity, note } = body || {};
    if (!menu_item_id) throw badRequest('menu_item_id là bắt buộc');
    if (!quantity || Number(quantity) <= 0) throw badRequest('Số lượng phải lớn hơn 0');

    const order = await repo.findOrderById(Number(orderId));
    if (!order) throw notFound('Order không tồn tại');
    if (!['OPEN', 'SERVING'].includes(order.status)) {
      throw badRequest('Chỉ có thể thêm món cho order đang OPEN hoặc SERVING');
    }

    const item = await findMenuItemById(Number(menu_item_id));
    if (!item) throw notFound('Món ăn không tồn tại');
    if (!item.is_available) throw badRequest('Món ăn hiện không có sẵn');

    return repo.addOrderItem(Number(orderId), Number(menu_item_id), Number(quantity), item.price, note);
  }

  async function updateStatus(orderId, body, user) {
    const { status } = body || {};
    if (!status || !VALID_ORDER_STATUSES.includes(status)) {
      throw badRequest(`Trạng thái không hợp lệ. Các giá trị hợp lệ: ${VALID_ORDER_STATUSES.join(', ')}`);
    }

    const oid = Number(orderId);
    const employeeId = user ? await getEmployeeIdByUserId(user.id) : null;

    const tx = await createTransaction();
    await tx.begin();
    try {
      const order = await repo.findOrderById(oid, tx);
      if (!order) throw notFound('Order không tồn tại');

      const current = order.status;
      const allowedTransitions = {
        OPEN: ['SERVING', 'CANCELLED'],
        SERVING: ['PAID', 'CANCELLED'],
        PAID: [],
        CANCELLED: [],
      };

      if (!allowedTransitions[current]?.includes(status)) {
        throw badRequest(`Không thể chuyển từ ${current} sang ${status}`);
      }

      if (current === 'SERVING' && status === 'CANCELLED') {
        if (!['MANAGER', 'ADMIN'].includes(user?.roleName)) {
          throw forbidden('Chỉ MANAGER hoặc ADMIN mới có thể huỷ order đang phục vụ');
        }
      }

      if (status === 'CANCELLED') {
        const cancelledItems = await repo.cancelRemainingOrderItemsTx(oid, tx);
        for (const ci of cancelledItems) {
          if (['COOKING', 'READY'].includes(ci.prev_status)) {
            await restoreStockForItemTx(ci, employeeId, tx);
          }
        }
      }

      const closedAt = status === 'PAID' || status === 'CANCELLED' ? new Date() : null;
      const updated = await repo.updateOrderStatus(oid, status, closedAt, tx);

      if (status === 'PAID' || status === 'CANCELLED') {
        await syncTableStatusTx(order.table_id, tx);
      }

      await tx.commit();
      return updated;
    } catch (err) {
      try { await tx.rollback(); } catch { /* ignore */ }
      throw err;
    }
  }

  async function updateItem(orderId, itemId, body, user) {
    const oid = Number(orderId);
    const iid = Number(itemId);
    const { quantity, note, status } = body || {};

    if (quantity === undefined && note === undefined && status === undefined) {
      throw badRequest('Cần cung cấp quantity, note hoặc status để cập nhật');
    }
    if (quantity !== undefined && (!Number.isInteger(Number(quantity)) || Number(quantity) <= 0)) {
      throw badRequest('Số lượng phải là số nguyên lớn hơn 0');
    }
    if (status !== undefined && status !== 'CANCELLED') {
      throw badRequest('Endpoint này chỉ hỗ trợ hủy món (status=CANCELLED) hoặc sửa số lượng/ghi chú');
    }

    const employeeId = user ? await getEmployeeIdByUserId(user.id) : null;

    const tx = await createTransaction();
    await tx.begin();
    try {
      const order = await repo.findOrderById(oid, tx);
      if (!order) throw notFound('Order không tồn tại');
      if (!['OPEN', 'SERVING'].includes(order.status)) {
        throw conflict('Không thể sửa món của đơn đã đóng');
      }

      const item = await repo.findOrderItemByIdTx(oid, iid, tx);
      if (!item) throw notFound('Order item không tồn tại');

      if (status === 'CANCELLED') {
        if (item.status === 'SERVED' || item.status === 'CANCELLED') {
          throw conflict(`Không thể hủy món đang ở trạng thái ${item.status}`);
        }
        if (['COOKING', 'READY'].includes(item.status) && !['MANAGER', 'ADMIN'].includes(user?.roleName)) {
          throw forbidden('Chỉ MANAGER hoặc ADMIN mới được hủy món đã chế biến');
        }
        const updated = await repo.updateOrderItemFieldsTx(iid, { status: 'CANCELLED' }, tx);
        if (['COOKING', 'READY'].includes(item.status)) {
          await restoreStockForItemTx(item, employeeId, tx);
        }
        await tx.commit();
        return updated;
      }

      if (item.status !== 'NEW') {
        throw conflict('Chỉ được sửa số lượng hoặc ghi chú khi món ở trạng thái NEW');
      }

      const updated = await repo.updateOrderItemFieldsTx(iid, {
        ...(quantity !== undefined ? { quantity: Number(quantity) } : {}),
        ...(note !== undefined ? { note } : {}),
      }, tx);
      await tx.commit();
      return updated;
    } catch (err) {
      try { await tx.rollback(); } catch { /* ignore */ }
      throw err;
    }
  }

  async function updateItemStatus(orderId, itemId, body, user) {
    const { status } = body || {};
    if (!status || !VALID_ITEM_STATUSES.includes(status)) {
      throw badRequest(`Trạng thái không hợp lệ. Các giá trị hợp lệ: ${VALID_ITEM_STATUSES.join(', ')}`);
    }

    const oid = Number(orderId);
    const iid = Number(itemId);
    const employeeId = user ? await getEmployeeIdByUserId(user.id) : null;

    const tx = await createTransaction();
    await tx.begin();
    try {
      const order = await repo.findOrderById(oid, tx);
      if (!order) throw notFound('Order không tồn tại');

      const item = await repo.findOrderItemByIdTx(oid, iid, tx);
      if (!item) throw notFound('Order item không tồn tại');

      const allowed = ITEM_TRANSITIONS[item.status] || [];
      if (!allowed.includes(status)) {
        throw conflict(`Không thể chuyển trạng thái món từ ${item.status} sang ${status}`);
      }

      if (status === 'CANCELLED' && ['COOKING', 'READY'].includes(item.status)) {
        if (!['MANAGER', 'ADMIN'].includes(user?.roleName)) {
          throw forbidden('Chỉ MANAGER hoặc ADMIN mới được hủy món đã chế biến');
        }
      }

      const updated = await repo.updateOrderItemFieldsTx(iid, { status }, tx);

      if (item.status === 'NEW' && status === 'COOKING') {
        await deductStockForItemTx(item, employeeId, tx);
      } else if (status === 'CANCELLED' && ['COOKING', 'READY'].includes(item.status)) {
        await restoreStockForItemTx(item, employeeId, tx);
      }

      await tx.commit();
      return updated;
    } catch (err) {
      try { await tx.rollback(); } catch { /* ignore */ }
      throw err;
    }
  }

  async function getKitchenItems(query = {}) {
    const raw = query.status || 'NEW,COOKING';
    const statuses = String(raw)
      .split(',')
      .map((s) => s.trim().toUpperCase())
      .filter(Boolean);

    if (statuses.length === 0) {
      throw badRequest('Tham số status không hợp lệ');
    }
    for (const s of statuses) {
      if (!VALID_ITEM_STATUSES.includes(s)) {
        throw badRequest(`Trạng thái món không hợp lệ: ${s}`);
      }
    }
    return repo.listKitchenItems(statuses);
  }

  async function transferOrder(orderId, body) {
    const oid = Number(orderId);
    const targetTableId = Number(body?.target_table_id);
    const merge = Boolean(body?.merge);

    if (!Number.isInteger(targetTableId) || targetTableId <= 0) {
      throw badRequest('target_table_id là bắt buộc');
    }

    const tx = await createTransaction();
    await tx.begin();
    try {
      const order = await repo.findOrderById(oid, tx);
      if (!order) throw notFound('Order không tồn tại');
      if (!['OPEN', 'SERVING'].includes(order.status)) {
        throw conflict('Chỉ có thể chuyển bàn cho đơn đang OPEN hoặc SERVING');
      }
      if (order.table_id === targetTableId) {
        throw badRequest('Bàn đích phải khác bàn hiện tại');
      }

      const targetTable = await repo.findTableByIdTx(targetTableId, tx);
      if (!targetTable) throw notFound('Bàn đích không tồn tại');
      if (targetTable.status === 'OUT_OF_SERVICE') {
        throw conflict('Bàn đích đang ngừng phục vụ (OUT_OF_SERVICE)', 'TABLE_OUT_OF_SERVICE');
      }

      const targetOpenOrder = await repo.checkOpenOrderForTable(targetTableId, tx);
      let resultOrder;
      if (targetOpenOrder) {
        if (!merge) {
          throw conflict(
            `Bàn ${targetTable.code} đang có đơn #${targetOpenOrder.id} đang mở. Hãy bật tùy chọn gộp đơn.`,
            'TARGET_TABLE_HAS_OPEN_ORDER'
          );
        }
        await repo.mergeOrderItemsAndCloseSourceTx(oid, targetOpenOrder.id, tx);
        resultOrder = await repo.findOrderById(targetOpenOrder.id, tx);
      } else {
        resultOrder = await repo.moveOrderToTableTx(oid, targetTableId, tx);
      }

      await syncTableStatusTx(order.table_id, tx);
      await syncTableStatusTx(targetTableId, tx);
      await tx.commit();
      return resultOrder;
    } catch (err) {
      try { await tx.rollback(); } catch { /* ignore */ }
      throw err;
    }
  }

  return {
    createOrder,
    listOrders,
    getOrderById,
    addItem,
    updateStatus,
    updateItem,
    updateItemStatus,
    getKitchenItems,
    transferOrder,
  };
}

const defaultService = createOrdersService();

export const createOrder = defaultService.createOrder;
export const listOrders = defaultService.listOrders;
export const getOrderById = defaultService.getOrderById;
export const addItem = defaultService.addItem;
export const updateStatus = defaultService.updateStatus;
export const updateItem = defaultService.updateItem;
export const updateItemStatus = defaultService.updateItemStatus;
export const getKitchenItems = defaultService.getKitchenItems;
export const transferOrder = defaultService.transferOrder;
