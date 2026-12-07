// src/routes/reports.routes.js

import { createRouter } from '../utils/router.js';
import { authenticate } from '../middlewares/auth.js';
import { requireRole } from '../middlewares/requireRole.js';
import {
  revenueReport,
  topItemsReport,
  overviewReport,
  exportReportsCsv,
} from '../controllers/reports.controller.js';

const router = createRouter();

router.get('/reports/revenue', authenticate, requireRole('MANAGER', 'ADMIN'), revenueReport);
router.get('/reports/top-items', authenticate, requireRole('MANAGER', 'ADMIN'), topItemsReport);
router.get('/reports/overview', authenticate, requireRole('MANAGER', 'ADMIN'), overviewReport);
router.get('/reports/export', authenticate, requireRole('MANAGER', 'ADMIN'), exportReportsCsv);

export default router;
