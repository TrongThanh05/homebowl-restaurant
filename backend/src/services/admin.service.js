// src/services/admin.service.js

import * as adminRepo from '../repositories/admin.repository.js';
import { badRequest } from '../utils/errors.js';

export async function getDashboardSummary() {
  return adminRepo.getDashboardSummary();
}

export async function listUsers(query) {
  const page = Math.max(1, parseInt(query.page) || 1);
  const pageSize = Math.min(100, Math.max(1, parseInt(query.pageSize) || 20));
  const roleId = query.roleId ? parseInt(query.roleId) : undefined;
  const search = query.search?.trim() || undefined;
  return adminRepo.listUsers({ page, pageSize, roleId, search });
}

export async function updateUser(id, body) {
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

  const updated = await adminRepo.updateUser(uid, patch);
  if (!updated) throw badRequest('Không tìm thấy người dùng');
  return updated;
}

export async function listRoles() {
  return adminRepo.listRoles();
}

export async function listAdminMenuItems(query) {
  const page     = Math.max(1, parseInt(query.page) || 1);
  const pageSize = Math.min(100, Math.max(1, parseInt(query.pageSize) || 15));
  const categoryId = query.categoryId ? parseInt(query.categoryId) : null;
  const search   = query.search?.trim() || null;
  const result   = await adminRepo.listAdminMenuItems({ categoryId, search, page, pageSize });
  return { items: result.items, meta: { page, pageSize, total: result.total } };
}
