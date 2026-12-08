// src/routes/reservations.routes.js

import { createRouter } from '../utils/router.js';
import { authenticate, optionalAuthenticate } from '../middlewares/auth.js';
import { requireRole } from '../middlewares/requireRole.js';
import { createReservation, createAdminReservation, listReservations, getReservation, updateReservation } from '../controllers/reservations.controller.js';

const router = createRouter();

router.post('/reservations', optionalAuthenticate, createReservation);
router.post('/admin/reservations', authenticate, requireRole('WAITER', 'MANAGER', 'ADMIN'), createAdminReservation);
router.get('/reservations', authenticate, requireRole('WAITER', 'MANAGER', 'ADMIN'), listReservations);
router.get('/reservations/:id', authenticate, requireRole('WAITER', 'MANAGER', 'ADMIN'), getReservation);
router.patch('/reservations/:id', authenticate, requireRole('WAITER', 'MANAGER', 'ADMIN'), updateReservation);

export default router;
