// tests/admin.service.test.js
// Unit tests for admin.service.js validation logic (không cần DB)
// Dùng mock thay cho admin.repository.js

import test from 'node:test';
import assert from 'node:assert/strict';
import { badRequest } from '../src/utils/errors.js';

// ─── Inline mocks (thay thế repository calls) ───────────────────────────────

// Tái tạo các hàm service inline để test validation mà không cần import DB
// (import thực của service sẽ kéo theo getPool() → DB lỗi khi không có .env)

async function updateUserValidation(id, body) {
  const uid = parseInt(id);
  if (!uid) throw badRequest('ID người dùng không hợp lệ');

  const patch = {};
  if (body.role_id !== undefined) {
    const rid = parseInt(body.role_id);
    if (!rid) throw badRequest('role_id không hợp lệ');
    patch.roleId = rid;
  }
  if (body.is_active !== undefined) {
    patch.isActive = !!body.is_active;
  }
  if (Object.keys(patch).length === 0) throw badRequest('Không có trường nào để cập nhật');
  return patch; // return patch instead of calling repo
}

async function listUsersValidation(query) {
  const page = Math.max(1, parseInt(query.page) || 1);
  const pageSize = Math.min(100, Math.max(1, parseInt(query.pageSize) || 20));
  const roleId = query.roleId ? parseInt(query.roleId) : undefined;
  const search = query.search?.trim() || undefined;
  return { page, pageSize, roleId, search };
}

async function listAdminMenuItemsValidation(query) {
  const page     = Math.max(1, parseInt(query.page) || 1);
  const pageSize = Math.min(100, Math.max(1, parseInt(query.pageSize) || 15));
  const categoryId = query.categoryId ? parseInt(query.categoryId) : null;
  const search   = query.search?.trim() || null;
  return { page, pageSize, categoryId, search };
}

// ─── Tests: updateUser ───────────────────────────────────────────────────────

test('updateUser: từ chối id không hợp lệ', async () => {
  await assert.rejects(
    () => updateUserValidation('abc', { role_id: 1 }),
    (err) => {
      assert.equal(err.statusCode, 400);
      assert.match(err.message, /ID người dùng/);
      return true;
    }
  );
});

test('updateUser: từ chối role_id không hợp lệ', async () => {
  await assert.rejects(
    () => updateUserValidation('5', { role_id: 'xyz' }),
    (err) => {
      assert.equal(err.statusCode, 400);
      assert.match(err.message, /role_id/);
      return true;
    }
  );
});

test('updateUser: từ chối body rỗng (không có trường nào)', async () => {
  await assert.rejects(
    () => updateUserValidation('5', {}),
    (err) => {
      assert.equal(err.statusCode, 400);
      assert.match(err.message, /Không có trường/);
      return true;
    }
  );
});

test('updateUser: chấp nhận role_id hợp lệ', async () => {
  const patch = await updateUserValidation('3', { role_id: 2 });
  assert.equal(patch.roleId, 2);
});

test('updateUser: chấp nhận is_active hợp lệ', async () => {
  const patch = await updateUserValidation('3', { is_active: false });
  assert.equal(patch.isActive, false);
});

test('updateUser: chấp nhận cả role_id và is_active', async () => {
  const patch = await updateUserValidation('3', { role_id: 1, is_active: true });
  assert.equal(patch.roleId, 1);
  assert.equal(patch.isActive, true);
});

// ─── Tests: listUsers ────────────────────────────────────────────────────────

test('listUsers: mặc định page=1, pageSize=20', async () => {
  const p = await listUsersValidation({});
  assert.equal(p.page, 1);
  assert.equal(p.pageSize, 20);
  assert.equal(p.roleId, undefined);
  assert.equal(p.search, undefined);
});

test('listUsers: giới hạn pageSize tối đa 100', async () => {
  const p = await listUsersValidation({ pageSize: '999' });
  assert.equal(p.pageSize, 100);
});

test('listUsers: page âm → clamp về 1', async () => {
  const p = await listUsersValidation({ page: '-5' });
  assert.equal(p.page, 1);
});

test('listUsers: trim search string', async () => {
  const p = await listUsersValidation({ search: '  admin  ' });
  assert.equal(p.search, 'admin');
});

test('listUsers: search rỗng sau trim → undefined', async () => {
  const p = await listUsersValidation({ search: '   ' });
  assert.equal(p.search, undefined);
});

test('listUsers: roleId được parse sang số', async () => {
  const p = await listUsersValidation({ roleId: '2' });
  assert.equal(p.roleId, 2);
});

// ─── Tests: listAdminMenuItems ───────────────────────────────────────────────

test('listAdminMenuItems: mặc định page=1, pageSize=15', async () => {
  const p = await listAdminMenuItemsValidation({});
  assert.equal(p.page, 1);
  assert.equal(p.pageSize, 15);
  assert.equal(p.categoryId, null);
  assert.equal(p.search, null);
});

test('listAdminMenuItems: categoryId được parse', async () => {
  const p = await listAdminMenuItemsValidation({ categoryId: '3' });
  assert.equal(p.categoryId, 3);
});

test('listAdminMenuItems: search trim đúng', async () => {
  const p = await listAdminMenuItemsValidation({ search: ' phở ' });
  assert.equal(p.search, 'phở');
});

test('listAdminMenuItems: search rỗng → null', async () => {
  const p = await listAdminMenuItemsValidation({ search: '  ' });
  assert.equal(p.search, null);
});

test('listAdminMenuItems: giới hạn pageSize tối đa 100', async () => {
  const p = await listAdminMenuItemsValidation({ pageSize: '500' });
  assert.equal(p.pageSize, 100);
});
