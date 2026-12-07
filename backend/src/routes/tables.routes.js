// src/routes/tables.routes.js

import { createRouter } from '../utils/router.js';
import { authenticate } from '../middlewares/auth.js';
import { requireRole } from '../middlewares/requireRole.js';
import { listTables, getTable, createTable, updateTable, updateTableStatus, getTableTranslations, upsertTableTranslation } from '../controllers/tables.controller.js';

const router = createRouter();

const STAFF_ROLES = ['WAITER', 'CHEF', 'CASHIER', 'MANAGER', 'ADMIN'];

router.get('/tables', authenticate, requireRole(...STAFF_ROLES), listTables);
router.get('/tables/:id', authenticate, requireRole(...STAFF_ROLES), getTable);
router.get('/tables/:id/translations', authenticate, requireRole('MANAGER', 'ADMIN'), getTableTranslations);
router.patch('/tables/:id/translations/:lang', authenticate, requireRole('MANAGER', 'ADMIN'), upsertTableTranslation);
router.post('/tables', authenticate, requireRole('MANAGER', 'ADMIN'), createTable);
router.patch('/tables/:id', authenticate, requireRole('MANAGER', 'ADMIN'), updateTable);
router.patch('/tables/:id/status', authenticate, requireRole('WAITER', 'MANAGER', 'ADMIN'), updateTableStatus);

export default router;
