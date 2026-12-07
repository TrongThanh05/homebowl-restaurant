// tests/stage2.test.js
// Tests for Stage 2: security headers/CORS, rate limiting, employees RBAC,
// payments locking/status/idempotency, public reviews validation, and admin user guards.

import test from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';

import { env } from '../src/config/env.js';
import { sendError } from '../src/utils/http.js';
import { createRouter } from '../src/utils/router.js';
import { createAuthenticate } from '../src/middlewares/auth.js';
import { requireRole } from '../src/middlewares/requireRole.js';
import { securityMiddleware } from '../src/middlewares/security.js';
import { createRateLimiter } from '../src/middlewares/rateLimit.js';
import { createAuthRoutes } from '../src/routes/auth.routes.js';
import employeesRouter from '../src/routes/employees.routes.js';
import adminRouter from '../src/routes/admin.routes.js';
import paymentsRouter from '../src/routes/payments.routes.js';
import { createPaymentsService } from '../src/services/payments.service.js';
import { createAdminService } from '../src/services/admin.service.js';
import { createReview } from '../src/services/reviews.service.js';
import { createAuthService } from '../src/services/auth.service.js';

function createMockRes() {
  const headers = {};
  let body = '';
  const res = {
    headers,
    statusCode: 200,
    writableEnded: false,
    setHeader(k, v) {
      headers[k.toLowerCase()] = v;
    },
    writeHead(code, head) {
      res.statusCode = code;
      if (head) {
        for (const [k, v] of Object.entries(head)) {
          headers[k.toLowerCase()] = v;
        }
      }
    },
    write(chunk) {
      body += chunk;
    },
    end(chunk) {
      if (chunk) body += chunk;
      res.writableEnded = true;
    },
    get json() {
      try {
        return JSON.parse(body);
      } catch {
        return body;
      }
    },
  };
  return res;
}

function makeJsonReq(method, url, body, { headers = {}, remoteAddress = '127.0.0.1' } = {}) {
  const listeners = {};
  const raw = body !== undefined ? JSON.stringify(body) : '';
  const req = {
    method,
    url,
    headers: { 'content-type': 'application/json', ...headers },
    socket: { remoteAddress },
    on(event, cb) {
      listeners[event] = cb;
      if (event === 'end') {
        queueMicrotask(() => {
          if (raw && listeners.data) listeners.data(Buffer.from(raw));
          listeners.end();
        });
      }
      return req;
    },
    destroy() {},
  };
  return req;
}

function signToken(payload) {
  return jwt.sign(payload, env.JWT_SECRET, { expiresIn: '1h' });
}

function makeMockAuth(roleName) {
  return createAuthenticate({
    findUserById: async (id) => ({
      id,
      email: 'test@hb.vn',
      role_id: 1,
      role_name: roleName,
      is_active: true,
      employee_id: 1,
      employee_is_active: true,
      full_name: 'Test',
    }),
  });
}

// ─── 1. Security & CORS ──────────────────────────────────────────────────────

test('securityMiddleware includes PUT, Idempotency-Key, and fixes proto precedence', () => {
  // x-forwarded-proto: http should NOT set HSTS
  const reqHttp = { method: 'GET', headers: { 'x-forwarded-proto': 'http' }, socket: { encrypted: false } };
  const resHttp = createMockRes();
  let nextCalled = false;
  securityMiddleware(reqHttp, resHttp, () => { nextCalled = true; });

  assert.equal(nextCalled, true);
  assert.equal(resHttp.headers['strict-transport-security'], undefined);
  assert.match(resHttp.headers['access-control-allow-methods'], /\bPUT\b/);
  assert.match(resHttp.headers['access-control-allow-headers'], /Idempotency-Key/);

  // x-forwarded-proto: https SHOULD set HSTS
  const reqHttps = { method: 'GET', headers: { 'x-forwarded-proto': 'https' }, socket: { encrypted: false } };
  const resHttps = createMockRes();
  securityMiddleware(reqHttps, resHttps, () => {});
  assert.ok(resHttps.headers['strict-transport-security']);
});

// ─── 2. Rate limiting ────────────────────────────────────────────────────────

test('createRateLimiter returns 429 with Retry-After after exceeding max', async () => {
  const limiter = createRateLimiter({ windowMs: 60_000, max: 2, message: 'Too fast' });
  const req = { headers: {}, socket: { remoteAddress: '10.0.0.1' } };

  let passed = 0;
  for (let i = 0; i < 2; i++) {
    const res = createMockRes();
    await limiter(req, res, () => { passed += 1; });
  }
  assert.equal(passed, 2);

  const resBlocked = createMockRes();
  await limiter(req, resBlocked, () => { passed += 1; });
  assert.equal(passed, 2);
  assert.equal(resBlocked.statusCode, 429);
  assert.equal(resBlocked.json.error.code, 'TOO_MANY_REQUESTS');
  assert.ok(resBlocked.headers['retry-after']);
});

test('POST /auth/login rate-limits per IP + email after 10 requests', async () => {
  let loginCalls = 0;
  const router = createAuthRoutes({
    controller: {
      loginController: async (_req, res) => {
        loginCalls += 1;
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: true }));
      },
      registerController: async () => {},
      me: async () => {},
      changePasswordController: async () => {},
    },
  });

  for (let i = 0; i < 10; i++) {
    const req = makeJsonReq('POST', '/auth/login', { email: 'Test@Example.com', password: 'secret' });
    const res = createMockRes();
    await router.handle(req, res);
    assert.equal(res.statusCode, 200);
  }
  assert.equal(loginCalls, 10);

  // 11th request with same IP + email -> 429
  const req11 = makeJsonReq('POST', '/auth/login', { email: 'test@example.com', password: 'secret' });
  const res11 = createMockRes();
  await router.handle(req11, res11);
  assert.equal(res11.statusCode, 429);

  // Different email on same IP is NOT blocked
  const reqOther = makeJsonReq('POST', '/auth/login', { email: 'other@example.com', password: 'secret' });
  const resOther = createMockRes();
  await router.handle(reqOther, resOther);
  assert.equal(resOther.statusCode, 200);
});

// ─── 3. Employees RBAC ───────────────────────────────────────────────────────

async function dispatch(router, req, res) {
  try {
    await router.handle(req, res);
  } catch (err) {
    sendError(res, err);
  }
}

test('GET /employees and GET /employees/:id require MANAGER/ADMIN (401/403)', async () => {
  // Unauthenticated -> 401 directly on employeesRouter
  for (const url of ['/employees', '/employees/1']) {
    const res = createMockRes();
    await dispatch(employeesRouter, { method: 'GET', url, headers: {} }, res);
    assert.equal(res.statusCode, 401);
  }

  // WAITER -> 403 via authenticate + requireRole('MANAGER', 'ADMIN')
  const r = createRouter();
  r.get('/employees', makeMockAuth('WAITER'), requireRole('MANAGER', 'ADMIN'), (_req, res) => {
    res.end('ok');
  });
  const waiterToken = signToken({ id: 2, email: 'w@hb.vn', roleId: 3, roleName: 'WAITER' });
  const res403 = createMockRes();
  await dispatch(r, {
    method: 'GET',
    url: '/employees',
    headers: { authorization: `Bearer ${waiterToken}` },
  }, res403);
  assert.equal(res403.statusCode, 403);
});

// ─── 4. Payments locking, status & idempotency ───────────────────────────────

test('createPayment rejects non-SERVING orders with 409', async () => {
  for (const status of ['OPEN', 'PAID', 'CANCELLED']) {
    let rolledBack = false;
    const svc = createPaymentsService({
      createTransaction: async () => ({
        begin: async () => {},
        commit: async () => {},
        rollback: async () => { rolledBack = true; },
      }),
      repo: {
        findPaymentByIdempotencyKey: async () => null,
        getLockedOrderAndTotals: async () => ({
          order: { id: 10, status, table_id: 1 },
          total_amount: 100000,
          paid_amount: 0,
        }),
        createPayment: async () => { throw new Error('should not insert'); },
        markOrderPaid: async () => {},
      },
    });

    await assert.rejects(
      () => svc.createPayment({ order_id: 10, method: 'CASH', amount: 50000 }),
      (err) => err.statusCode === 409 && err.code === 'INVALID_ORDER_STATUS'
    );
    assert.equal(rolledBack, true);
  }
});

test('createPayment succeeds for SERVING order, marks PAID, and honors Idempotency-Key', async () => {
  const inserted = [];
  let markedPaid = false;

  const svc = createPaymentsService({
    syncTableStatusTx: async () => {},
    createTransaction: async () => ({
      begin: async () => {},
      commit: async () => {},
      rollback: async () => {},
    }),
    repo: {
      findPaymentByIdempotencyKey: async (_orderId, key) =>
        inserted.find((p) => p.idempotency_key === key) || null,
      getLockedOrderAndTotals: async () => ({
        order: { id: 10, status: 'SERVING', table_id: 1 },
        total_amount: 100000,
        paid_amount: 0,
      }),
      createPayment: async (orderId, method, amount, _tx, idempotencyKey) => {
        const row = { id: inserted.length + 1, order_id: orderId, method, amount, idempotency_key: idempotencyKey };
        inserted.push(row);
        return row;
      },
      markOrderPaid: async () => { markedPaid = true; },
    },
  });

  const p1 = await svc.createPayment(
    { order_id: 10, method: 'CASH', amount: 100000 },
    { idempotencyKey: 'key-123' }
  );
  assert.equal(p1.id, 1);
  assert.equal(markedPaid, true);

  // Retry with same Idempotency-Key returns existing payment without second insert
  const p2 = await svc.createPayment(
    { order_id: 10, method: 'CASH', amount: 100000 },
    { idempotencyKey: 'key-123' }
  );
  assert.equal(p2.id, 1);
  assert.equal(inserted.length, 1);
});

test('POST /payments RBAC returns 401/403', async () => {
  const resNoAuth = createMockRes();
  await dispatch(paymentsRouter, { method: 'POST', url: '/payments', headers: {} }, resNoAuth);
  assert.equal(resNoAuth.statusCode, 401);

  const r = createRouter();
  r.post('/payments', makeMockAuth('WAITER'), requireRole('CASHIER', 'MANAGER', 'ADMIN'), (_req, res) => {
    res.end('ok');
  });
  const waiterToken = signToken({ id: 2, email: 'w@hb.vn', roleId: 3, roleName: 'WAITER' });
  const resWaiter = createMockRes();
  await dispatch(r, {
    method: 'POST',
    url: '/payments',
    headers: { authorization: `Bearer ${waiterToken}` },
  }, resWaiter);
  assert.equal(resWaiter.statusCode, 403);
});

// ─── 5. Public POST /reviews validation ──────────────────────────────────────

test('createReview rejects invalid rating, short content, and missing full_name', async () => {
  await assert.rejects(
    () => createReview({ rating: 6, content: 'Ngon lắm', full_name: 'An' }),
    (err) => err.statusCode === 400
  );
  await assert.rejects(
    () => createReview({ rating: 4.5, content: 'Ngon lắm', full_name: 'An' }),
    (err) => err.statusCode === 400
  );
  await assert.rejects(
    () => createReview({ rating: 5, content: 'Ok', full_name: 'An' }),
    (err) => err.statusCode === 400
  );
  await assert.rejects(
    () => createReview({ rating: 5, content: 'Món ăn rất ngon!', customer_id: 1 }),
    (err) => err.statusCode === 400
  );
});

// ─── 6. Admin /admin/users guards & reset-password ───────────────────────────

test('admin routes return 401/403 for unauthenticated or non-ADMIN', async () => {
  const res401 = createMockRes();
  await dispatch(adminRouter, { method: 'POST', url: '/admin/users/5/reset-password', headers: {} }, res401);
  assert.equal(res401.statusCode, 401);

  const r = createRouter();
  r.post('/admin/users/:id/reset-password', makeMockAuth('MANAGER'), requireRole('ADMIN'), (_req, res) => {
    res.end('ok');
  });
  const mgrToken = signToken({ id: 4, email: 'mgr@hb.vn', roleId: 2, roleName: 'MANAGER' });
  const res403 = createMockRes();
  await dispatch(r, {
    method: 'POST',
    url: '/admin/users/5/reset-password',
    headers: { authorization: `Bearer ${mgrToken}` },
  }, res403);
  assert.equal(res403.statusCode, 403);
});

test('admin updateUser prevents self-demotion/self-lock and last-ADMIN demotion/lock with 409', async () => {
  const svc = createAdminService({
    findUserWithRoleById: async (id) => ({
      id,
      email: 'admin@hb.vn',
      role_id: 1,
      role_name: 'ADMIN',
      is_active: true,
    }),
    countActiveAdmins: async () => 1,
    updateUser: async () => ({ id: 1 }),
  });

  // Self-lock -> 409
  await assert.rejects(
    () => svc.updateUser(1, { is_active: false }, 1),
    (err) => err.statusCode === 409
  );

  // Self-demote -> 409
  await assert.rejects(
    () => svc.updateUser(1, { role_id: 2 }, 1),
    (err) => err.statusCode === 409
  );

  // Another actor trying to demote or lock the last ADMIN -> 409
  await assert.rejects(
    () => svc.updateUser(1, { role_id: 2 }, 99),
    (err) => err.statusCode === 409 && /cuối cùng/.test(err.message)
  );
  await assert.rejects(
    () => svc.updateUser(1, { is_active: false }, 99),
    (err) => err.statusCode === 409 && /cuối cùng/.test(err.message)
  );
});

test('admin resetUserPassword generates temp password >= 8 chars and sets must_change_password', async () => {
  let savedHash = null;
  const svc = createAdminService({
    findUserWithRoleById: async (id) => ({
      id,
      email: 'staff@hb.vn',
      role_id: 3,
      role_name: 'WAITER',
      is_active: true,
    }),
    resetUserPassword: async (id, hash) => {
      savedHash = hash;
      return { id, email: 'staff@hb.vn', must_change_password: true };
    },
  });

  const res = await svc.resetUserPassword(5);
  assert.equal(res.id, 5);
  assert.equal(res.must_change_password, true);
  assert.ok(res.temporary_password.length >= 8);
  assert.equal(await bcrypt.compare(res.temporary_password, savedHash), true);
});

test('auth login includes must_change_password flag', async () => {
  const hash = await bcrypt.hash('TempPass123', 10);
  const authSvc = createAuthService({
    findUserByEmail: async () => ({
      id: 5,
      email: 'staff@hb.vn',
      password_hash: hash,
      role_id: 3,
      role_name: 'WAITER',
      is_active: true,
      employee_id: 2,
      employee_is_active: true,
      full_name: 'Staff',
      must_change_password: true,
    }),
  });

  const result = await authSvc.login('staff@hb.vn', 'TempPass123');
  assert.equal(result.user.must_change_password, true);
});
