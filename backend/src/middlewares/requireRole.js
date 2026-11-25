// src/middlewares/requireRole.js
// Role-based access control middleware factory

import { VALID_ROLES } from '../services/auth.service.js';
import { forbidden } from '../utils/errors.js';

export function requireRole(...roles) {
  return function (req, res, next) {
    if (!req.user || !VALID_ROLES.has(req.user.roleName) || !roles.includes(req.user.roleName)) {
      return next(forbidden('Không đủ quyền thực hiện thao tác này'));
    }
    return next();
  };
}
