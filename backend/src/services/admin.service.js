// src/services/admin.service.js

import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import * as defaultAdminRepo from '../repositories/admin.repository.js';
import { badRequest, notFound, conflict } from '../utils/errors.js';

export function createAdminService(adminRepo = defaultAdminRepo) {
  async function getDashboardSummary() {
    return adminRepo.getDashboardSummary();
  }

  async function listUsers(query) {
    const page = Math.max(1, parseInt(query.page) || 1);
    const pageSize = Math.min(100, Math.max(1, parseInt(query.pageSize) || 20));
    const roleId = query.roleId ? parseInt(query.roleId) : undefined;
    const search = query.search?.trim() || undefined;
    return adminRepo.listUsers({ page, pageSize, roleId, search });
  }

  async function updateUser(id, body, actorUserId) {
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

    const target = await adminRepo.findUserWithRoleById(uid);
    if (!target) throw notFound('Không tìm thấy người dùng');

    const isDemoting = patch.roleId !== undefined && patch.roleId !== target.role_id;
    const isDeactivating = patch.isActive === false && Boolean(target.is_active);

    if (actorUserId && Number(actorUserId) === uid && (isDemoting || isDeactivating)) {
      throw conflict('Không thể tự hạ quyền hoặc tự khóa tài khoản của chính mình');
    }

    if (target.role_name === 'ADMIN' && Boolean(target.is_active) && (isDemoting || isDeactivating)) {
      const activeAdminCount = await adminRepo.countActiveAdmins();
      if (activeAdminCount <= 1) {
        throw conflict('Không thể hạ quyền hoặc khóa quản trị viên (ADMIN) cuối cùng');
      }
    }

    const updated = await adminRepo.updateUser(uid, patch);
    if (!updated) throw notFound('Không tìm thấy người dùng');
    return updated;
  }

  async function resetUserPassword(id) {
    const uid = parseInt(id);
    if (!uid) throw badRequest('ID người dùng không hợp lệ');

    const target = await adminRepo.findUserWithRoleById(uid);
    if (!target) throw notFound('Không tìm thấy người dùng');

    const temporaryPassword = crypto.randomBytes(9).toString('base64url');
    const hash = await bcrypt.hash(temporaryPassword, 10);
    const updated = await adminRepo.resetUserPassword(uid, hash);
    if (!updated) throw notFound('Không tìm thấy người dùng');

    return {
      id: updated.id,
      email: updated.email,
      temporary_password: temporaryPassword,
      must_change_password: Boolean(updated.must_change_password),
    };
  }

  async function listRoles() {
    return adminRepo.listRoles();
  }

  async function listAdminMenuItems(query) {
    const page     = Math.max(1, parseInt(query.page) || 1);
    const pageSize = Math.min(100, Math.max(1, parseInt(query.pageSize) || 15));
    const categoryId = query.categoryId ? parseInt(query.categoryId) : null;
    const search   = query.search?.trim() || null;
    const result   = await adminRepo.listAdminMenuItems({ categoryId, search, page, pageSize });
    return { items: result.items, meta: { page, pageSize, total: result.total } };
  }

  return {
    getDashboardSummary,
    listUsers,
    updateUser,
    resetUserPassword,
    listRoles,
    listAdminMenuItems,
  };
}

const defaultService = createAdminService();

export const getDashboardSummary = defaultService.getDashboardSummary;
export const listUsers = defaultService.listUsers;
export const updateUser = defaultService.updateUser;
export const resetUserPassword = defaultService.resetUserPassword;
export const listRoles = defaultService.listRoles;
export const listAdminMenuItems = defaultService.listAdminMenuItems;
