// tests/auth.test.js
// Tests for unified authentication, role-based access control, locked accounts, and cross-role denial

import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';

import { env } from '../src/config/env.js';
import { createRouter } from '../src/utils/router.js';
import { sendSuccess, sendError } from '../src/utils/http.js';
import { createAuthService } from '../src/services/auth.service.js';
import { createAuthController } from '../src/controllers/auth.controller.js';
import { createAuthRoutes } from '../src/routes/auth.routes.js';
import { createAuthenticate } from '../src/middlewares/auth.js';
import { requireRole } from '../src/middlewares/requireRole.js';

function createMockReq(method, url, body = null, headers = {}) {
  const req = new EventEmitter();
  req.method = method;
  req.url = url;
  req.headers = { ...headers };

  process.nextTick(() => {
    if (body !== null && body !== undefined) {
      const payload = typeof body === 'string' ? body : JSON.stringify(body);
      req.emit('data', Buffer.from(payload, 'utf-8'));
    }
    req.emit('end');
  });

  return req;
}

function createMockRes() {
  const headers = {};
  let raw = '';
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
      raw += chunk;
    },
    end(chunk) {
      if (chunk) raw += chunk;
      res.writableEnded = true;
    },
    get json() {
      return raw ? JSON.parse(raw) : null;
    },
  };
  return res;
}

async function dispatch(router, method, url, body = null, headers = {}) {
  const req = createMockReq(method, url, body, headers);
  const res = createMockRes();
  try {
    const matched = await router.handle(req, res);
    if (!matched && !res.writableEnded) {
      res.writeHead(404);
      res.end(JSON.stringify({ success: false }));
    }
  } catch (err) {
    if (!res.writableEnded) {
      sendError(res, err);
    }
  }
  return res;
}

function makeTestHarness() {
  const passwordHash = bcrypt.hashSync('Demo@123', 4);

  const roles = [
    { id: 1, name: 'ADMIN' },
    { id: 2, name: 'MANAGER' },
    { id: 3, name: 'WAITER' },
    { id: 4, name: 'CHEF' },
    { id: 5, name: 'CASHIER' },
    { id: 6, name: 'CUSTOMER' },
  ];

  const users = [
    {
      id: 1,
      email: 'admin@restaurant.demo',
      password_hash: passwordHash,
      role_id: 1,
      role_name: 'ADMIN',
      is_active: true,
      employee_id: 1,
      employee_is_active: true,
      full_name: 'Hoàng Quản Trị',
      avatar: null,
    },
    {
      id: 2,
      email: 'manager@restaurant.demo',
      password_hash: passwordHash,
      role_id: 2,
      role_name: 'MANAGER',
      is_active: true,
      employee_id: 2,
      employee_is_active: true,
      full_name: 'Nguyễn Thị Mai',
      avatar: null,
    },
    {
      id: 3,
      email: 'waiter@restaurant.demo',
      password_hash: passwordHash,
      role_id: 3,
      role_name: 'WAITER',
      is_active: true,
      employee_id: 3,
      employee_is_active: true,
      full_name: 'Trần Văn Nam',
      avatar: null,
    },
    {
      id: 4,
      email: 'chef@restaurant.demo',
      password_hash: passwordHash,
      role_id: 4,
      role_name: 'CHEF',
      is_active: true,
      employee_id: 4,
      employee_is_active: true,
      full_name: 'Phạm Đức Phúc',
      avatar: null,
    },
    {
      id: 5,
      email: 'cashier@restaurant.demo',
      password_hash: passwordHash,
      role_id: 5,
      role_name: 'CASHIER',
      is_active: true,
      employee_id: 5,
      employee_is_active: true,
      full_name: 'Vũ Thị Quỳnh',
      avatar: null,
    },
    {
      id: 6,
      email: 'customer@restaurant.demo',
      password_hash: passwordHash,
      role_id: 6,
      role_name: 'CUSTOMER',
      is_active: true,
      employee_id: null,
      employee_is_active: null,
      full_name: 'Nguyễn Văn An',
      avatar: '/uploads/avatars/an.jpg',
    },
    {
      id: 7,
      email: 'locked@restaurant.demo',
      password_hash: passwordHash,
      role_id: 6,
      role_name: 'CUSTOMER',
      is_active: false,
      employee_id: null,
      employee_is_active: null,
      full_name: 'Tài khoản bị khóa',
      avatar: null,
    },
    {
      id: 8,
      email: 'locked-emp@restaurant.demo',
      password_hash: passwordHash,
      role_id: 3,
      role_name: 'WAITER',
      is_active: true,
      employee_id: 8,
      employee_is_active: false,
      full_name: 'Nhân viên nghỉ việc',
      avatar: null,
    },
    {
      id: 9,
      email: 'unknown-role@restaurant.demo',
      password_hash: passwordHash,
      role_id: 99,
      role_name: 'GUEST_UNKNOWN',
      is_active: true,
      employee_id: null,
      employee_is_active: null,
      full_name: 'Unknown Role',
      avatar: null,
    },
  ];

  let nextId = 100;
  const repo = {
    async findUserByEmail(email) {
      return users.find((u) => u.email.toLowerCase() === email.toLowerCase()) || null;
    },
    async findUserById(id) {
      return users.find((u) => u.id === Number(id)) || null;
    },
    async updateUserPassword(id, hash) {
      const u = users.find((x) => x.id === Number(id));
      if (u) u.password_hash = hash;
    },
    async findRoleByName(name) {
      return roles.find((r) => r.name === name) || null;
    },
    async createUser(email, hash, roleId) {
      const role = roles.find((r) => r.id === roleId);
      const created = {
        id: nextId++,
        email,
        password_hash: hash,
        role_id: roleId,
        role_name: role.name,
        is_active: true,
        employee_id: null,
        employee_is_active: null,
        full_name: null,
        avatar: null,
        created_at: new Date().toISOString(),
      };
      users.push(created);
      return created;
    },
  };

  const authService = createAuthService(repo);
  const authController = createAuthController(authService);
  const authenticate = createAuthenticate(repo);
  const authRoutes = createAuthRoutes({ controller: authController, authenticate });

  const router = createRouter();
  router.use('/api', authRoutes);

  // Representative protected routes mirroring production RBAC
  router.get('/api/admin/dashboard', authenticate, requireRole('MANAGER', 'ADMIN'), (_req, res) => {
    sendSuccess(res, { ok: true });
  });
  router.get('/api/admin/users', authenticate, requireRole('ADMIN'), (_req, res) => {
    sendSuccess(res, { ok: true });
  });
  router.get('/api/tables', authenticate, requireRole('WAITER', 'CHEF', 'CASHIER', 'MANAGER', 'ADMIN'), (_req, res) => {
    sendSuccess(res, { ok: true });
  });
  router.get('/api/customer/me', authenticate, requireRole('CUSTOMER'), (req, res) => {
    sendSuccess(res, { id: req.user.id, roleName: req.user.roleName });
  });

  return { router, users };
}

test('login thành công với từng role hợp lệ và bỏ qua role gửi từ frontend', async () => {
  const { router } = makeTestHarness();
  const cases = [
    ['admin@restaurant.demo', 'ADMIN'],
    ['manager@restaurant.demo', 'MANAGER'],
    ['waiter@restaurant.demo', 'WAITER'],
    ['chef@restaurant.demo', 'CHEF'],
    ['cashier@restaurant.demo', 'CASHIER'],
    ['customer@restaurant.demo', 'CUSTOMER'],
  ];

  for (const [email, expectedRole] of cases) {
    // Cố tình gửi role: 'ADMIN' từ frontend để kiểm tra backend không tin client
    const res = await dispatch(router, 'POST', '/api/auth/login', {
      email,
      password: 'Demo@123',
      role: 'ADMIN',
    });

    assert.equal(res.statusCode, 200, `Expected 200 for ${email}`);
    assert.equal(res.json.success, true);
    assert.ok(res.json.data.token);
    assert.equal(res.json.data.user.roleName, expectedRole);
    assert.equal(res.json.data.user.role, expectedRole);

    const decoded = jwt.verify(res.json.data.token, env.JWT_SECRET);
    assert.equal(decoded.roleName, expectedRole);
  }
});

test('login thất bại: sai mật khẩu hoặc không tồn tại đều trả thông báo chung', async () => {
  const { router } = makeTestHarness();

  const wrongPass = await dispatch(router, 'POST', '/api/auth/login', {
    email: 'customer@restaurant.demo',
    password: 'WrongPassword!',
  });
  assert.equal(wrongPass.statusCode, 401);
  assert.equal(wrongPass.json.error.message, 'Sai tài khoản hoặc mật khẩu');

  const notFoundEmail = await dispatch(router, 'POST', '/api/auth/login', {
    email: 'noone@restaurant.demo',
    password: 'Demo@123',
  });
  assert.equal(notFoundEmail.statusCode, 401);
  assert.equal(notFoundEmail.json.error.message, 'Sai tài khoản hoặc mật khẩu');
});

test('login: thiếu email hoặc mật khẩu trả 400', async () => {
  const { router } = makeTestHarness();
  const res = await dispatch(router, 'POST', '/api/auth/login', { email: '   ', password: '' });
  assert.equal(res.statusCode, 400);
});

test('tài khoản bị khóa/vô hiệu hóa: báo rõ khi đúng mật khẩu, giấu khi sai mật khẩu', async () => {
  const { router } = makeTestHarness();

  // Sai mật khẩu trên tài khoản bị khóa -> thông báo chung, không lộ tài khoản bị khóa
  const wrongPassOnLocked = await dispatch(router, 'POST', '/api/auth/login', {
    email: 'locked@restaurant.demo',
    password: 'WrongPassword!',
  });
  assert.equal(wrongPassOnLocked.statusCode, 401);
  assert.equal(wrongPassOnLocked.json.error.message, 'Sai tài khoản hoặc mật khẩu');

  // Đúng mật khẩu trên user.is_active = false -> 403 ACCOUNT_DISABLED
  const lockedUser = await dispatch(router, 'POST', '/api/auth/login', {
    email: 'locked@restaurant.demo',
    password: 'Demo@123',
  });
  assert.equal(lockedUser.statusCode, 403);
  assert.equal(lockedUser.json.error.code, 'ACCOUNT_DISABLED');

  // Đúng mật khẩu trên nhân viên có employees.is_active = false -> 403 ACCOUNT_DISABLED
  const lockedEmp = await dispatch(router, 'POST', '/api/auth/login', {
    email: 'locked-emp@restaurant.demo',
    password: 'Demo@123',
  });
  assert.equal(lockedEmp.statusCode, 403);
  assert.equal(lockedEmp.json.error.code, 'ACCOUNT_DISABLED');
});

test('login từ chối role không xác định', async () => {
  const { router } = makeTestHarness();
  const res = await dispatch(router, 'POST', '/api/auth/login', {
    email: 'unknown-role@restaurant.demo',
    password: 'Demo@123',
  });
  assert.equal(res.statusCode, 403);
  assert.equal(res.json.error.code, 'INVALID_ROLE');
});

test('GET /api/auth/me trả thông tin mới nhất và từ chối khi tài khoản bị khóa sau đăng nhập', async () => {
  const { router, users } = makeTestHarness();
  const loginRes = await dispatch(router, 'POST', '/api/auth/login', {
    email: 'customer@restaurant.demo',
    password: 'Demo@123',
  });
  const token = loginRes.json.data.token;

  const meRes = await dispatch(router, 'GET', '/api/auth/me', null, {
    authorization: `Bearer ${token}`,
  });
  assert.equal(meRes.statusCode, 200);
  assert.equal(meRes.json.data.roleName, 'CUSTOMER');
  assert.equal(meRes.json.data.full_name, 'Nguyễn Văn An');
  assert.equal(meRes.json.data.avatar, '/uploads/avatars/an.jpg');

  // Khóa tài khoản sau khi đã cấp token -> /auth/me phải từ chối ngay
  users.find((u) => u.email === 'customer@restaurant.demo').is_active = false;
  const blockedMe = await dispatch(router, 'GET', '/api/auth/me', null, {
    authorization: `Bearer ${token}`,
  });
  assert.equal(blockedMe.statusCode, 403);
  assert.equal(blockedMe.json.error.code, 'ACCOUNT_DISABLED');
});

test('truy cập chéo role và token không hợp lệ', async () => {
  const { router } = makeTestHarness();

  const custLogin = await dispatch(router, 'POST', '/api/auth/login', {
    email: 'customer@restaurant.demo',
    password: 'Demo@123',
  });
  const custToken = custLogin.json.data.token;

  const waiterLogin = await dispatch(router, 'POST', '/api/auth/login', {
    email: 'waiter@restaurant.demo',
    password: 'Demo@123',
  });
  const waiterToken = waiterLogin.json.data.token;

  const adminLogin = await dispatch(router, 'POST', '/api/auth/login', {
    email: 'admin@restaurant.demo',
    password: 'Demo@123',
  });
  const adminToken = adminLogin.json.data.token;

  // CUSTOMER vào route admin -> 403
  const custToDash = await dispatch(router, 'GET', '/api/admin/dashboard', null, {
    authorization: `Bearer ${custToken}`,
  });
  assert.equal(custToDash.statusCode, 403);

  const custToTables = await dispatch(router, 'GET', '/api/tables', null, {
    authorization: `Bearer ${custToken}`,
  });
  assert.equal(custToTables.statusCode, 403);

  // WAITER vào route chỉ dành cho ADMIN/MANAGER -> 403, vào /tables -> 200
  const waiterToUsers = await dispatch(router, 'GET', '/api/admin/users', null, {
    authorization: `Bearer ${waiterToken}`,
  });
  assert.equal(waiterToUsers.statusCode, 403);

  const waiterToTables = await dispatch(router, 'GET', '/api/tables', null, {
    authorization: `Bearer ${waiterToken}`,
  });
  assert.equal(waiterToTables.statusCode, 200);

  // ADMIN vào route chỉ dành cho CUSTOMER -> 403, vào route ADMIN -> 200
  const adminToCustomer = await dispatch(router, 'GET', '/api/customer/me', null, {
    authorization: `Bearer ${adminToken}`,
  });
  assert.equal(adminToCustomer.statusCode, 403);

  const adminToUsers = await dispatch(router, 'GET', '/api/admin/users', null, {
    authorization: `Bearer ${adminToken}`,
  });
  assert.equal(adminToUsers.statusCode, 200);

  // CUSTOMER vào /api/customer/me -> 200
  const custToMe = await dispatch(router, 'GET', '/api/customer/me', null, {
    authorization: `Bearer ${custToken}`,
  });
  assert.equal(custToMe.statusCode, 200);

  // Thiếu token / token giả -> 401
  const noToken = await dispatch(router, 'GET', '/api/auth/me');
  assert.equal(noToken.statusCode, 401);

  const badToken = await dispatch(router, 'GET', '/api/auth/me', null, {
    authorization: 'Bearer invalid.jwt.token',
  });
  assert.equal(badToken.statusCode, 401);
});

test('POST /api/auth/register bỏ qua role từ frontend và luôn tạo CUSTOMER', async () => {
  const { router } = makeTestHarness();
  const res = await dispatch(router, 'POST', '/api/auth/register', {
    email: 'newguest@example.com',
    password: 'Password123',
    role: 'ADMIN',
  });
  assert.equal(res.statusCode, 201);
  assert.equal(res.json.data.role, 'CUSTOMER');
  assert.equal(res.json.data.roleName, 'CUSTOMER');
});

test('POST /api/auth/change-password: yêu cầu đăng nhập, validate và đổi mật khẩu thành công', async () => {
  const { router } = makeTestHarness();

  // Chưa đăng nhập -> 401
  const unauth = await dispatch(router, 'POST', '/api/auth/change-password', {
    current_password: 'Demo@123',
    new_password: 'NewPassword123',
  });
  assert.equal(unauth.statusCode, 401);

  const loginRes = await dispatch(router, 'POST', '/api/auth/login', {
    email: 'waiter@restaurant.demo',
    password: 'Demo@123',
  });
  const token = loginRes.json.data.token;

  // Mật khẩu mới < 8 ký tự -> 400
  const shortPw = await dispatch(router, 'POST', '/api/auth/change-password', {
    current_password: 'Demo@123',
    new_password: 'short',
  }, { authorization: `Bearer ${token}` });
  assert.equal(shortPw.statusCode, 400);

  // Sai mật khẩu hiện tại -> 400
  const wrongCurrent = await dispatch(router, 'POST', '/api/auth/change-password', {
    current_password: 'WrongPassword',
    new_password: 'NewPassword123',
  }, { authorization: `Bearer ${token}` });
  assert.equal(wrongCurrent.statusCode, 400);

  // Trùng mật khẩu cũ -> 400
  const samePw = await dispatch(router, 'POST', '/api/auth/change-password', {
    current_password: 'Demo@123',
    new_password: 'Demo@123',
  }, { authorization: `Bearer ${token}` });
  assert.equal(samePw.statusCode, 400);

  // Hợp lệ -> 200 và đăng nhập bằng mật khẩu mới thành công
  const ok = await dispatch(router, 'POST', '/api/auth/change-password', {
    current_password: 'Demo@123',
    new_password: 'NewPassword123',
  }, { authorization: `Bearer ${token}` });
  assert.equal(ok.statusCode, 200);
  assert.equal(ok.json.success, true);

  const loginOld = await dispatch(router, 'POST', '/api/auth/login', {
    email: 'waiter@restaurant.demo',
    password: 'Demo@123',
  });
  assert.equal(loginOld.statusCode, 401);

  const loginNew = await dispatch(router, 'POST', '/api/auth/login', {
    email: 'waiter@restaurant.demo',
    password: 'NewPassword123',
  });
  assert.equal(loginNew.statusCode, 200);
});
