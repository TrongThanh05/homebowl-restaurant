// backend/src/routes/customer.routes.js
// Routes dành cho khách hàng đang đăng nhập (role CUSTOMER)

import { createRouter }     from '../utils/router.js';
import { authenticate }     from '../middlewares/auth.js';
import { requireRole }      from '../middlewares/requireRole.js';
import {
  getProfileController,
  updateProfileController,
  uploadAvatarController,
  listReservationsController,
  getReservationDetailController,
  listCustomersController,
} from '../controllers/customer.controller.js';

const router = createRouter();
const auth   = [authenticate, requireRole('CUSTOMER')];

router.get('/customers',                      authenticate, requireRole('MANAGER', 'ADMIN'), listCustomersController);
router.get('/customer/me',                    ...auth, getProfileController);
router.patch('/customer/me',                  ...auth, updateProfileController);
router.post('/customer/me/avatar',            ...auth, uploadAvatarController);
router.get('/customer/reservations',          ...auth, listReservationsController);
router.get('/customer/reservations/:id',      ...auth, getReservationDetailController);

export default router;
