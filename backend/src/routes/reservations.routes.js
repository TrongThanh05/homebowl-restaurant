// src/routes/reservations.routes.js

import { createRouter } from '../utils/router.js';
import { authenticate, optionalAuthenticate } from '../middlewares/auth.js';
import { requireRole } from '../middlewares/requireRole.js';
import { createRateLimiter, getClientIp } from '../middlewares/rateLimit.js';
import { createReservationsController } from '../controllers/reservations.controller.js';

export function createReservationsRoutes({
  controller = createReservationsController(),
  bookingRateLimiter = createRateLimiter({
    windowMs: 60 * 1000,
    max: 5,
    keyGenerator: (req) => `booking:${getClientIp(req)}`,
    message: 'Bạn gửi yêu cầu đặt bàn quá nhanh, vui lòng thử lại sau ít phút',
  }),
  lookupRateLimiter = createRateLimiter({
    windowMs: 60 * 1000,
    max: 10,
    keyGenerator: (req) => `lookup:${getClientIp(req)}`,
    message: 'Quá nhiều lượt tra cứu mã đặt bàn, vui lòng thử lại sau',
  }),
  cancelRateLimiter = createRateLimiter({
    windowMs: 60 * 1000,
    max: 10,
    keyGenerator: (req) => `cancel:${getClientIp(req)}`,
    message: 'Quá nhiều yêu cầu hủy đặt bàn, vui lòng thử lại sau',
  }),
  authMiddleware = authenticate,
  optionalAuthMiddleware = optionalAuthenticate,
} = {}) {
  const router = createRouter();

  // Public online reservation endpoints
  // Lưu ý thứ tự route: các route tĩnh đăng ký TRƯỚC các route có param
  router.get('/reservations/availability', controller.getAvailability);
  router.post('/reservations', bookingRateLimiter, optionalAuthMiddleware, controller.createReservation);
  router.post('/reservations/lookup', lookupRateLimiter, controller.lookupReservationPost);
  router.post('/reservations/cancel', cancelRateLimiter, controller.cancelReservationPost);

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
