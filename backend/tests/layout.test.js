// backend/tests/layout.test.js
// Tests for layout validation, service rules, and MANAGER-only RBAC

import test from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import { env } from '../src/config/env.js';
import { createAuthenticate } from '../src/middlewares/auth.js';
import { requireRole } from '../src/middlewares/requireRole.js';
import { createRouter } from '../src/utils/router.js';
import { sendError, sendSuccess } from '../src/utils/http.js';
import {
  validateLayoutItemInput,
  createLayoutService,
} from '../src/services/layout.service.js';

function createMockRes() {
  const headers = {};
  let body = '';
  const res = {
    statusCode: 200,
    headers,
    writableEnded: false,
    setHeader(k, v) {
      headers[k.toLowerCase()] = v;
    },
    writeHead(code, head) {
      res.statusCode = code;
      if (head) Object.assign(headers, head);
    },
    end(chunk) {
      if (chunk) body += chunk;
      res.writableEnded = true;
    },
    get json() {
      return JSON.parse(body);
    },
  };
  return res;
}

test('validateLayoutItemInput accepts valid BÀN_ĂN and normalizes numbers', () => {
  const result = validateLayoutItemInput({
    item_type: 'BÀN_ĂN',
    floor: 'Tầng 1',
    pos_x: '2.555',
    pos_y: 0,
    pos_z: -3,
    rot_y: 45,
    width: 1.6,
    depth: 1.6,
    height: 0.85,
    label: '  Bàn T1-01  ',
    table_id: '5',
  });

  assert.equal(result.item_type, 'BÀN_ĂN');
  assert.equal(result.floor, 'Tầng 1');
  assert.equal(result.pos_x, 2.56);
  assert.equal(result.label, 'Bàn T1-01');
  assert.equal(result.table_id, 5);
});

test('validateLayoutItemInput rejects invalid item_type, bounds, and table_id on non-table', () => {
  assert.throws(
    () => validateLayoutItemInput({ item_type: 'INVALID', floor: 'Tầng 1' }),
    (err) => err.statusCode === 400
  );

  assert.throws(
    () => validateLayoutItemInput({ item_type: 'CỔNG', floor: 'Tầng 3' }),
    (err) => err.statusCode === 400
  );

  assert.throws(
    () => validateLayoutItemInput({ item_type: 'BẾP', floor: 'Tầng 1', pos_x: 999 }),
    (err) => err.statusCode === 400
  );

  assert.throws(
    () => validateLayoutItemInput({ item_type: 'BẾP', floor: 'Tầng 1', width: 0 }),
    (err) => err.statusCode === 400
  );

  assert.throws(
    () => validateLayoutItemInput({ item_type: 'QUẦY_ORDER', floor: 'Tầng 1', table_id: 2 }),
    (err) => err.statusCode === 400
  );
});

test('layout service enforces existing table_id and rejects duplicate table assignment', async () => {
  const mockRepo = {
    async findDiningTableById(id) {
      return id === 10 ? { id: 10, code: 'T1-10', area: 'Tầng 1', capacity: 4, status: 'AVAILABLE' } : null;
    },
    async findLayoutItemByTableId(tableId) {
      return tableId === 10 ? { id: 99, table_id: 10 } : null;
    },
    async createLayoutItem(data) {
      return { id: 1, ...data };
    },
    async saveLayoutBatch(items) {
      return items;
    },
  };

  const service = createLayoutService(mockRepo);

  // Non-existent table_id -> 400
  await assert.rejects(
    () => service.createLayoutItem({ item_type: 'BÀN_ĂN', floor: 'Tầng 1', table_id: 999 }),
    (err) => err.statusCode === 400
  );

  // Already assigned table_id -> 409
  await assert.rejects(
    () => service.createLayoutItem({ item_type: 'BÀN_ĂN', floor: 'Tầng 1', table_id: 10 }),
    (err) => err.statusCode === 409
  );

  // Batch with duplicate table_id -> 409
  await assert.rejects(
    () =>
      service.saveLayoutBatch([
        { item_type: 'BÀN_ĂN', floor: 'Tầng 1', table_id: 10 },
        { item_type: 'BÀN_ĂN', floor: 'Tầng 1', table_id: 10 },
      ]),
    (err) => err.statusCode === 409
  );
});

test('RBAC middleware allows MANAGER write, rejects ADMIN with 403 and unauthenticated with 401', async () => {
  const usersById = {
    1: { id: 1, email: 'admin@homebowl.vn', role_id: 1, role_name: 'ADMIN', is_active: true },
    2: { id: 2, email: 'manager@homebowl.vn', role_id: 2, role_name: 'MANAGER', is_active: true },
  };

  const authenticate = createAuthenticate({
    async findUserById(id) {
      return usersById[id] || null;
    },
  });

  const router = createRouter();
  router.post('/layout', authenticate, requireRole('MANAGER'), (_req, res) => {
    sendSuccess(res, { ok: true }, 201);
  });

  async function dispatch(req) {
    const res = createMockRes();
    try {
      await router.handle(req, res);
    } catch (err) {
      sendError(res, err);
    }
    return res;
  }

  // 1. No token -> 401
  const unauthRes = await dispatch({ method: 'POST', url: '/layout', headers: {} });
  assert.equal(unauthRes.statusCode, 401);

  // 2. ADMIN token -> 403
  const adminToken = jwt.sign({ id: 1 }, env.JWT_SECRET, { expiresIn: '1h' });
  const adminRes = await dispatch({
    method: 'POST',
    url: '/layout',
    headers: { authorization: `Bearer ${adminToken}` },
  });
  assert.equal(adminRes.statusCode, 403);

  // 3. MANAGER token -> 201
  const managerToken = jwt.sign({ id: 2 }, env.JWT_SECRET, { expiresIn: '1h' });
  const managerRes = await dispatch({
    method: 'POST',
    url: '/layout',
    headers: { authorization: `Bearer ${managerToken}` },
  });
  assert.equal(managerRes.statusCode, 201);
  assert.equal(managerRes.json.success, true);
});
