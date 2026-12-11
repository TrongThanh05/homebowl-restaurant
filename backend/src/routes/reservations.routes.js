// src/routes/reservations.routes.js

import { createRouter } from '../utils/router.js';
import { authenticate, optionalAuthenticate } from '../middlewares/auth.js';
import { requireRole } from '../middlewares/requireRole.js';
import { createRateLimiter } from '../middlewares/rateLimit.js';
import { createReservationsController } from '../controllers/reservations.controller.js';

export function createReservationsRoutes({
  controller = createReservationsController(),
  bookingRateLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    max: 15,
    message: 'Bạn gửi yêu cầu đặt bàn quá nhanh, vui lòng thử lại sau ít phút',
  }),
  lookupRateLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    max: 60,
    message: 'Quá nhiều lượt tra cứu mã đặt bàn, vui lòng thử lại sau',
  }),
  authMiddleware = authenticate,
  optionalAuthMiddleware = optionalAuthenticate,
} = {}) {
  const router = createRouter();

  // Public online reservation endpoints
  // Lưu ý thứ tự route: /reservations/availability phải đăng ký TRƯỚC /reservations/:code
  router.get('/reservations/availability', controller.getAvailability);
  router.post('/reservations', bookingRateLimiter, optionalAuthMiddleware, controller.createReservation);
  router.get('/reservations/:code', lookupRateLimiter, controller.lookupReservationByCode);
  router.patch('/reservations/:code/cancel', lookupRateLimiter, optionalAuthMiddleware, controller.cancelReservationByCode);

  // Admin / Staff endpoints (phân quyền chi tiết theo hành động ở reservations.service.js)
  const staffRoles = requireRole('WAITER', 'MANAGER', 'ADMIN');
  const managerAdminRoles = requireRole('MANAGER', 'ADMIN');
  router.get('/admin/reservations', authMiddleware, staffRoles, controller.listReservations);
  router.post('/admin/reservations', authMiddleware, managerAdminRoles, controller.createAdminReservation);
  router.get('/admin/reservations/:id', authMiddleware, staffRoles, controller.getReservation);
  router.patch('/admin/reservations/:id/status', authMiddleware, staffRoles, controller.updateReservation);

  // Backward-compatible aliases
  router.get('/reservations', authMiddleware, staffRoles, controller.listReservations);
  router.patch('/reservations/:id', authMiddleware, staffRoles, controller.updateReservation);

  return router;
}

export default createReservationsRoutes();
