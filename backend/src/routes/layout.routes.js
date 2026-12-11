// src/routes/layout.routes.js
// Public read endpoints + MANAGER-only write endpoints for restaurant layout

import { createRouter } from '../utils/router.js';
import { authenticate } from '../middlewares/auth.js';
import { requireRole } from '../middlewares/requireRole.js';
import {
  getLayout,
  getPublicTables,
  createLayoutItem,
  updateLayoutItem,
  deleteLayoutItem,
  saveLayoutBatch,
} from '../controllers/layout.controller.js';
import { getRestaurantLayout } from '../controllers/reservations.controller.js';

const router = createRouter();

// Public endpoints for /RestaurantArchitecture and online reservation layout
router.get('/layout', getLayout);
router.get('/layout/tables', getPublicTables);
router.get('/restaurant/layout', getRestaurantLayout);

// Write endpoints restricted strictly to MANAGER (401 if unauthenticated, 403 otherwise)
router.post('/layout', authenticate, requireRole('MANAGER'), createLayoutItem);
router.put('/layout/batch', authenticate, requireRole('MANAGER'), saveLayoutBatch);
router.put('/layout/:id', authenticate, requireRole('MANAGER'), updateLayoutItem);
router.delete('/layout/:id', authenticate, requireRole('MANAGER'), deleteLayoutItem);

export default router;
