// src/routes/admin.routes.js

import { createRouter } from '../utils/router.js';
import { authenticate } from '../middlewares/auth.js';
import { requireRole } from '../middlewares/requireRole.js';
import {
  dashboardSummary,
  listUsers,
  updateUser,
  resetUserPassword,
  listRoles,
  listAdminMenuItems,
} from '../controllers/admin.controller.js';

const router = createRouter();

// Dashboard summary – MANAGER + ADMIN
router.get('/admin/dashboard', authenticate, requireRole('MANAGER', 'ADMIN'), dashboardSummary);

// User management – ADMIN only
router.get('/admin/users', authenticate, requireRole('ADMIN'), listUsers);
router.patch('/admin/users/:id', authenticate, requireRole('ADMIN'), updateUser);
router.post('/admin/users/:id/reset-password', authenticate, requireRole('ADMIN'), resetUserPassword);

// Roles list – ADMIN only (dùng khi tạo/sửa nhân viên)
router.get('/admin/roles', authenticate, requireRole('ADMIN'), listRoles);

// Menu items for admin – includes unavailable items, supports search
// Lý do tạo mới: GET /api/menu-items lọc is_available=1 và không có search param
router.get('/admin/menu-items', authenticate, requireRole('MANAGER', 'ADMIN'), listAdminMenuItems);

export default router;
