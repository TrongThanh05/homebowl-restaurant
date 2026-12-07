// tests/stage1.test.js
// Tests for Stage 1 endpoints: GET /customers and DELETE /blog-posts/:id (service + RBAC routing)

import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import jwt from 'jsonwebtoken';

import { env } from '../src/config/env.js';
import { createRouter } from '../src/utils/router.js';
import { sendSuccess, sendError } from '../src/utils/http.js';
import { createAuthenticate } from '../src/middlewares/auth.js';
import { requireRole } from '../src/middlewares/requireRole.js';
import * as customerService from '../src/services/customer.service.js';
import * as blogService from '../src/services/blog.service.js';

function createMockReq(method, url, headers = {}) {
  const req = new EventEmitter();
  req.method = method;
  req.url = url;
  req.headers = { ...headers };
  process.nextTick(() => req.emit('end'));
  return req;
}

function createMockRes() {
  const headers = {};
  let raw = '';
  return {
    headers,
    statusCode: 200,
    writableEnded: false,
    setHeader(k, v) { headers[k.toLowerCase()] = v; },
    writeHead(code, head) {
      this.statusCode = code;
      if (head) {
        for (const [k, v] of Object.entries(head)) headers[k.toLowerCase()] = v;
      }
    },
    write(chunk) { raw += chunk; },
    end(chunk) { if (chunk) raw += chunk; this.writableEnded = true; },
    get json() { return raw ? JSON.parse(raw) : null; },
  };
}

async function dispatch(router, method, url, headers = {}) {
  const req = createMockReq(method, url, headers);
  const res = createMockRes();
  try {
    const matched = await router.handle(req, res);
    if (!matched && !res.writableEnded) {
      res.writeHead(404);
      res.end(JSON.stringify({ success: false }));
    }
  } catch (err) {
    if (!res.writableEnded) sendError(res, err);
  }
  return res;
}

function makeAuthRouter() {
  const users = [
    { id: 1, email: 'admin@demo.vn', role_id: 1, role_name: 'ADMIN', is_active: true },
    { id: 2, email: 'manager@demo.vn', role_id: 2, role_name: 'MANAGER', is_active: true },
    { id: 3, email: 'waiter@demo.vn', role_id: 3, role_name: 'WAITER', is_active: true },
    { id: 6, email: 'cust@demo.vn', role_id: 6, role_name: 'CUSTOMER', is_active: true },
  ];
  const authenticate = createAuthenticate({
    async findUserById(id) {
      return users.find((u) => u.id === Number(id)) || null;
    },
  });

  const router = createRouter();
  router.get('/api/customers', authenticate, requireRole('MANAGER', 'ADMIN'), (_req, res) => {
    sendSuccess(res, { items: [], meta: { page: 1, pageSize: 20, total: 0 } });
  });
  router.delete('/api/blog-posts/:id', authenticate, requireRole('MANAGER', 'ADMIN'), (_req, res) => {
    sendSuccess(res, { deleted: true });
  });

  const sign = (u) => jwt.sign({ id: u.id, email: u.email, roleId: u.role_id, roleName: u.role_name }, env.JWT_SECRET);
  return {
    router,
    tokens: {
      ADMIN: sign(users[0]),
      MANAGER: sign(users[1]),
      WAITER: sign(users[2]),
      CUSTOMER: sign(users[3]),
    },
  };
}

test('GET /api/customers phân quyền: 401 chưa đăng nhập, 403 WAITER/CUSTOMER, 200 MANAGER/ADMIN', async () => {
  const { router, tokens } = makeAuthRouter();

  assert.equal((await dispatch(router, 'GET', '/api/customers')).statusCode, 401);
  assert.equal((await dispatch(router, 'GET', '/api/customers', { authorization: `Bearer ${tokens.CUSTOMER}` })).statusCode, 403);
  assert.equal((await dispatch(router, 'GET', '/api/customers', { authorization: `Bearer ${tokens.WAITER}` })).statusCode, 403);
  assert.equal((await dispatch(router, 'GET', '/api/customers', { authorization: `Bearer ${tokens.MANAGER}` })).statusCode, 200);
  assert.equal((await dispatch(router, 'GET', '/api/customers', { authorization: `Bearer ${tokens.ADMIN}` })).statusCode, 200);
});

test('customerService.listCustomers: phân trang, search và format latest_review', async () => {
  let capturedParams = null;
  const mockRepo = {
    async listCustomers(params) {
      capturedParams = params;
      return [
        {
          id: 10,
          user_id: 6,
          full_name: 'Nguyễn Văn A',
          phone: '0901234567',
          email: 'a@example.com',
          created_at: '2026-01-01T00:00:00Z',
          reservation_count: 3,
          last_visit: '2026-02-01T12:00:00Z',
          latest_review_rating: 5,
          latest_review_content: 'Rất ngon',
          latest_review_at: '2026-02-02T12:00:00Z',
          latest_review_published: true,
        },
        {
          id: 11,
          user_id: null,
          full_name: 'Trần Thị B',
          phone: '0909998887',
          email: null,
          created_at: '2026-01-05T00:00:00Z',
          reservation_count: 0,
          last_visit: null,
          latest_review_rating: null,
          latest_review_content: null,
          latest_review_at: null,
          latest_review_published: null,
        },
      ];
    },
    async countCustomers(search) {
      assert.equal(search, 'Nguyễn');
      return 2;
    },
  };

  const result = await customerService.listCustomers({ page: '0', pageSize: '500', search: '  Nguyễn  ' }, mockRepo);
  assert.deepEqual(capturedParams, { page: 1, pageSize: 100, search: 'Nguyễn' });
  assert.equal(result.meta.total, 2);
  assert.equal(result.items[0].reservation_count, 3);
  assert.deepEqual(result.items[0].latest_review, {
    rating: 5,
    content: 'Rất ngon',
    created_at: '2026-02-02T12:00:00Z',
    is_published: true,
  });
  assert.equal(result.items[1].latest_review, null);
});

test('DELETE /api/blog-posts/:id phân quyền: 401 chưa đăng nhập, 403 WAITER/CUSTOMER, 200 MANAGER/ADMIN', async () => {
  const { router, tokens } = makeAuthRouter();

  assert.equal((await dispatch(router, 'DELETE', '/api/blog-posts/1')).statusCode, 401);
  assert.equal((await dispatch(router, 'DELETE', '/api/blog-posts/1', { authorization: `Bearer ${tokens.CUSTOMER}` })).statusCode, 403);
  assert.equal((await dispatch(router, 'DELETE', '/api/blog-posts/1', { authorization: `Bearer ${tokens.WAITER}` })).statusCode, 403);
  assert.equal((await dispatch(router, 'DELETE', '/api/blog-posts/1', { authorization: `Bearer ${tokens.MANAGER}` })).statusCode, 200);
  assert.equal((await dispatch(router, 'DELETE', '/api/blog-posts/1', { authorization: `Bearer ${tokens.ADMIN}` })).statusCode, 200);
});

test('blogService.deletePost: validate ID, 404 khi không tồn tại, 200 khi xóa thành công', async () => {
  const mockRepo = {
    async deletePost(id) {
      return id === 42 ? { deleted: true, id: 42 } : null;
    },
  };

  await assert.rejects(() => blogService.deletePost('abc', mockRepo), { statusCode: 400 });
  await assert.rejects(() => blogService.deletePost('0', mockRepo), { statusCode: 400 });
  await assert.rejects(() => blogService.deletePost('999', mockRepo), { statusCode: 404 });

  const deleted = await blogService.deletePost('42', mockRepo);
  assert.deepEqual(deleted, { deleted: true, id: 42 });
});
