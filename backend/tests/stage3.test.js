// tests/stage3.test.js
// Tests for Stage 3: table sync, reservation conflict/transitions/validation,
// order transfer/item edit/stock deduction & restore, discount/VAT/refunds, and recipes.

import test from 'node:test';
import assert from 'node:assert/strict';

import { createReservationsService } from '../src/services/reservations.service.js';
import { createOrdersService } from '../src/services/orders.service.js';
import { createPaymentsService, computeOrderPricing } from '../src/services/payments.service.js';
import * as inventoryService from '../src/services/inventory.service.js';
import reservationsRouter from '../src/routes/reservations.routes.js';
import ordersRouter from '../src/routes/orders.routes.js';
import paymentsRouter from '../src/routes/payments.routes.js';
import menuRouter from '../src/routes/menu.routes.js';
import { sendError } from '../src/utils/http.js';

function createMockRes() {
  const headers = {};
  let body = '';
  return {
    headers,
    statusCode: 200,
    writableEnded: false,
    setHeader(k, v) { headers[k.toLowerCase()] = v; },
    writeHead(code, head) {
      this.statusCode = code;
      if (head) for (const [k, v] of Object.entries(head)) headers[k.toLowerCase()] = v;
    },
    write(chunk) { body += chunk; },
    end(chunk) { if (chunk) body += chunk; this.writableEnded = true; },
    get json() { try { return JSON.parse(body); } catch { return body; } },
  };
}

async function dispatch(router, req, res) {
  try { await router.handle(req, res); } catch (err) { sendError(res, err); }
}

function makeTx() {
  return {
    committed: false,
    rolledBack: false,
    async begin() {},
    async commit() { this.committed = true; },
    async rollback() { this.rolledBack = true; },
  };
}

// ─── A & B. Reservations ─────────────────────────────────────────────────────

test('createPublic requires phone and valid email', async () => {
  const svc = createReservationsService({ repo: {} });
  const future = new Date(Date.now() + 86400_000).toISOString();

  await assert.rejects(
    () => svc.createPublic({ full_name: 'An', reserved_at: future, guests: 2 }),
    (err) => err.statusCode === 400 && /điện thoại/i.test(err.message)
  );

  await assert.rejects(
    () => svc.createPublic({ full_name: 'An', phone: '0901234567', email: 'bad-email', reserved_at: future, guests: 2 }),
    (err) => err.statusCode === 400 && /email/i.test(err.message)
  );
});

test('createAdmin checks table capacity and ±2h conflict (409) and syncs table', async () => {
  const tx = makeTx();
  let syncedTable = null;
  const svc = createReservationsService({
    createTransaction: async () => tx,
    syncTableStatusTx: async (tableId) => { syncedTable = tableId; },
    repo: {
      findTableByIdTx: async () => ({ id: 3, code: 'T03', capacity: 4, status: 'AVAILABLE' }),
      findConflictingReservationTx: async () => null,
      findOrCreateCustomer: async () => ({ id: 9 }),
      createReservation: async (custId, _dt, guests, _note, opts) => ({
        id: 55, customer_id: custId, table_id: opts.tableId, guests, status: opts.status,
      }),
    },
  });

  // Capacity exceeded -> 409
  await assert.rejects(
    () => svc.createAdmin({ full_name: 'Khách', phone: '0901112222', guests: 6, table_id: 3 }),
    (err) => err.statusCode === 409 && err.code === 'TABLE_CAPACITY_EXCEEDED'
  );

  // Success -> syncs table
  const created = await svc.createAdmin({ full_name: 'Khách', phone: '0901112222', guests: 4, table_id: 3 });
  assert.equal(created.id, 55);
  assert.equal(created.status, 'CONFIRMED');
  assert.equal(syncedTable, 3);
  assert.equal(tx.committed, true);
});

test('updateReservation enforces state machine and ±2h conflict', async () => {
  const svcTerminal = createReservationsService({
    createTransaction: async () => makeTx(),
    syncTableStatusTx: async () => {},
    repo: {
      findReservationById: async () => ({ id: 1, status: 'COMPLETED', table_id: 2, guests: 2, reserved_at: new Date() }),
    },
  });

  await assert.rejects(
    () => svcTerminal.updateReservation(1, { status: 'CANCELLED' }),
    (err) => err.statusCode === 409 && err.code === 'INVALID_RESERVATION_TRANSITION'
  );

  const svcConflict = createReservationsService({
    createTransaction: async () => makeTx(),
    syncTableStatusTx: async () => {},
    repo: {
      findReservationById: async () => ({ id: 1, status: 'PENDING', table_id: null, guests: 2, reserved_at: new Date() }),
      findTableByIdTx: async () => ({ id: 2, code: 'T02', capacity: 4, status: 'AVAILABLE' }),
      findConflictingReservationTx: async () => ({ id: 99, status: 'CONFIRMED' }),
    },
  });

  await assert.rejects(
    () => svcConflict.updateReservation(1, { status: 'CONFIRMED', table_id: 2 }),
    (err) => err.statusCode === 409 && err.code === 'RESERVATION_TIME_CONFLICT'
  );
});

// ─── C & E. Orders, Kitchen, Stock Deduction/Restore, Transfer ───────────────

test('createOrder rejects OUT_OF_SERVICE table (409) and syncs table on create', async () => {
  const svcOos = createOrdersService({
    createTransaction: async () => makeTx(),
    syncTableStatusTx: async () => {},
    repo: {
      findTableByIdTx: async () => ({ id: 1, code: 'T01', status: 'OUT_OF_SERVICE' }),
    },
  });

  await assert.rejects(
    () => svcOos.createOrder({ table_id: 1 }, null),
    (err) => err.statusCode === 409 && err.code === 'TABLE_OUT_OF_SERVICE'
  );

  let synced = null;
  const svcOk = createOrdersService({
    createTransaction: async () => makeTx(),
    syncTableStatusTx: async (tid) => { synced = tid; },
    repo: {
      findTableByIdTx: async () => ({ id: 1, code: 'T01', status: 'AVAILABLE' }),
      checkOpenOrderForTable: async () => null,
      createOrder: async (tid) => ({ id: 101, table_id: tid, status: 'OPEN' }),
    },
  });

  const ord = await svcOk.createOrder({ table_id: 1 }, null);
  assert.equal(ord.id, 101);
  assert.equal(synced, 1);
});

test('updateItemStatus deducts stock on NEW->COOKING and restores on COOKING->CANCELLED (MANAGER/ADMIN only)', async () => {
  const movements = [];
  const svc = createOrdersService({
    createTransaction: async () => makeTx(),
    syncTableStatusTx: async () => {},
    repo: {
      findOrderById: async () => ({ id: 10, status: 'SERVING', table_id: 1 }),
      findOrderItemByIdTx: async (_oid, iid) =>
        iid === 1
          ? { id: 1, order_id: 10, menu_item_id: 20, quantity: 2, status: 'NEW' }
          : { id: 2, order_id: 10, menu_item_id: 20, quantity: 2, status: 'COOKING' },
      updateOrderItemFieldsTx: async (iid, fields) => ({ id: iid, ...fields }),
      listOrderItemStockMovementsTx: async (iid) =>
        movements.filter((m) => m.orderItemId === iid),
      getRecipeForMenuItemTx: async () => [{ ingredient_id: 5, quantity: 0.25 }],
      insertStockMovementForOrderItemTx: async (m) => { movements.push(m); },
    },
  });

  // NEW -> COOKING creates OUT movement of 2 * 0.25 = 0.5
  await svc.updateItemStatus(10, 1, { status: 'COOKING' }, { roleName: 'CHEF' });
  assert.equal(movements.length, 1);
  assert.equal(movements[0].type, 'OUT');
  assert.equal(movements[0].quantity, 0.5);

  // WAITER cannot cancel COOKING item -> 403
  await assert.rejects(
    () => svc.updateItemStatus(10, 2, { status: 'CANCELLED' }, { roleName: 'WAITER' }),
    (err) => err.statusCode === 403
  );

  // MANAGER cancels COOKING item -> creates compensating IN movement
  movements.push({ orderItemId: 2, ingredient_id: 5, type: 'OUT', quantity: 0.5 });
  await svc.updateItemStatus(10, 2, { status: 'CANCELLED' }, { roleName: 'MANAGER' });
  const restored = movements.find((m) => m.orderItemId === 2 && m.type === 'IN');
  assert.ok(restored);
  assert.equal(restored.quantity, 0.5);
});

test('transferOrder moves or merges order and syncs both tables', async () => {
  const syncedTables = [];
  let merged = false;
  const svc = createOrdersService({
    createTransaction: async () => makeTx(),
    syncTableStatusTx: async (tid) => { syncedTables.push(tid); },
    repo: {
      findOrderById: async (id) => ({ id, table_id: id === 10 ? 1 : 2, status: 'SERVING', items: [] }),
      findTableByIdTx: async () => ({ id: 2, code: 'T02', status: 'OCCUPIED' }),
      checkOpenOrderForTable: async () => ({ id: 20 }),
      mergeOrderItemsAndCloseSourceTx: async () => { merged = true; },
    },
  });

  await assert.rejects(
    () => svc.transferOrder(10, { target_table_id: 2, merge: false }),
    (err) => err.statusCode === 409 && err.code === 'TARGET_TABLE_HAS_OPEN_ORDER'
  );

  const res = await svc.transferOrder(10, { target_table_id: 2, merge: true });
  assert.equal(merged, true);
  assert.equal(res.id, 20);
  assert.deepEqual(syncedTables, [1, 2]);
});

// ─── D. Pricing, Discount, VAT, Refunds ──────────────────────────────────────

test('computeOrderPricing calculates discount and VAT accurately', () => {
  const p1 = computeOrderPricing(200000, 'PERCENT', 10, 8);
  assert.equal(p1.discount_amount, 20000);
  assert.equal(p1.vat_amount, 14400);
  assert.equal(p1.grand_total, 194400);

  const p2 = computeOrderPricing(100000, 'AMOUNT', 25000, 10);
  assert.equal(p2.discount_amount, 25000);
  assert.equal(p2.vat_amount, 7500);
  assert.equal(p2.grand_total, 82500);
});

test('refundPayment requires reason and prevents refund exceeding paid amount', async () => {
  const svc = createPaymentsService({
    createTransaction: async () => makeTx(),
    syncTableStatusTx: async () => {},
    repo: {
      findPaymentByIdTx: async () => ({ id: 7, order_id: 10, amount: 100000, refunded_amount: 60000 }),
      insertPaymentRefundTx: async (payload) => ({ id: 1, ...payload }),
    },
  });

  await assert.rejects(
    () => svc.refundPayment(7, { amount: 10000, reason: '' }, { id: 1 }),
    (err) => err.statusCode === 400
  );

  await assert.rejects(
    () => svc.refundPayment(7, { amount: 50000, reason: 'Tính nhầm món' }, { id: 1 }),
    (err) => err.statusCode === 409 && err.code === 'REFUND_EXCEEDS_PAYMENT'
  );

  const refund = await svc.refundPayment(7, { amount: 40000, reason: 'Khách hủy món' }, { id: 1 });
  assert.equal(refund.amount, 40000);
  assert.equal(refund.reason, 'Khách hủy món');
});

// ─── E. Inventory ADJUST & RBAC checks ───────────────────────────────────────

test('inventory ADJUST rejects 0 quantity', async () => {
  await assert.rejects(
    () => inventoryService.createMovement({ ingredient_id: 1, type: 'ADJUST', quantity: 0 }, { id: 1 }),
    (err) => err.statusCode === 400
  );
});

test('Stage 3 protected routes return 401 when unauthenticated', async () => {
  const checks = [
    [reservationsRouter, 'POST', '/admin/reservations'],
    [ordersRouter, 'GET', '/kitchen/items'],
    [ordersRouter, 'POST', '/orders/1/transfer'],
    [ordersRouter, 'PATCH', '/orders/1/items/2'],
    [paymentsRouter, 'POST', '/payments/1/refund'],
    [paymentsRouter, 'PATCH', '/orders/1/discount'],
    [menuRouter, 'GET', '/menu-items/1/recipe'],
    [menuRouter, 'PUT', '/menu-items/1/recipe'],
  ];
  for (const [router, method, url] of checks) {
    const res = createMockRes();
    await dispatch(router, { method, url, headers: {} }, res);
    assert.equal(res.statusCode, 401, `${method} ${url} should return 401`);
  }
});
