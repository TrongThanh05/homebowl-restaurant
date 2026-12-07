// src/routes/employees.routes.js

import { createRouter } from '../utils/router.js';
import { authenticate } from '../middlewares/auth.js';
import { requireRole } from '../middlewares/requireRole.js';
import {
  listEmployees,
  listChefs,
  getEmployee,
  createEmployee,
  updateEmployee,
  deactivateEmployee,
  getEmployeeTranslations,
  upsertEmployeeTranslation,
} from '../controllers/employees.controller.js';

const router = createRouter();

router.get('/employees/chefs', listChefs);
router.get('/chefs', listChefs);
router.get('/employees', authenticate, requireRole('MANAGER', 'ADMIN'), listEmployees);
router.get('/employees/all', authenticate, requireRole('MANAGER', 'ADMIN'), listEmployees);
router.get('/employees/:id', authenticate, requireRole('MANAGER', 'ADMIN'), getEmployee);
router.get('/employees/:id/translations', authenticate, requireRole('MANAGER', 'ADMIN'), getEmployeeTranslations);
router.patch('/employees/:id/translations/:lang', authenticate, requireRole('MANAGER', 'ADMIN'), upsertEmployeeTranslation);
router.post('/employees', authenticate, requireRole('ADMIN'), createEmployee);
router.patch('/employees/:id', authenticate, requireRole('MANAGER', 'ADMIN'), updateEmployee);
router.delete('/employees/:id', authenticate, requireRole('ADMIN'), deactivateEmployee);

export default router;
