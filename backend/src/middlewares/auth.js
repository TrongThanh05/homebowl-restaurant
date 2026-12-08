// src/middlewares/auth.js
// JWT authentication middleware

import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { findUserById as defaultFindUserById } from '../repositories/auth.repository.js';
import { VALID_ROLES, isAccountDisabled } from '../services/auth.service.js';
import { unauthorized, forbidden } from '../utils/errors.js';

export function createAuthenticate(repo = { findUserById: defaultFindUserById }) {
  return async function authenticate(req, res, next) {
    const authHeader = req.headers['authorization'] || '';
    if (!authHeader.startsWith('Bearer ')) {
      return next(unauthorized('Chưa đăng nhập hoặc thiếu token'));
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      return next(unauthorized('Chưa đăng nhập hoặc thiếu token'));
    }

    let payload;
    try {
      payload = jwt.verify(token, env.JWT_SECRET);
    } catch {
      return next(unauthorized('Token không hợp lệ hoặc đã hết hạn'));
    }

    try {
      const user = await repo.findUserById(payload.id);
      if (!user) {
        return next(unauthorized('Token không hợp lệ hoặc đã hết hạn'));
      }
      if (isAccountDisabled(user)) {
        return next(forbidden('Tài khoản đã bị khóa hoặc vô hiệu hóa', 'ACCOUNT_DISABLED'));
      }
      if (!user.role_name || !VALID_ROLES.has(user.role_name)) {
        return next(forbidden('Vai trò tài khoản không hợp lệ', 'INVALID_ROLE'));
      }

      req.user = {
        id: user.id,
        email: user.email,
        roleId: user.role_id,
        roleName: user.role_name,
      };
      return await next();
    } catch (err) {
      return next(err);
    }
  };
}

export const authenticate = createAuthenticate();

export function createOptionalAuthenticate(repo = { findUserById: defaultFindUserById }) {
  return async function optionalAuthenticate(req, res, next) {
    const authHeader = req.headers['authorization'] || '';
    if (!authHeader.startsWith('Bearer ')) {
      req.user = null;
      return next();
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      req.user = null;
      return next();
    }

    try {
      const payload = jwt.verify(token, env.JWT_SECRET);
      const user = await repo.findUserById(payload.id);
      if (user && !isAccountDisabled(user) && user.role_name && VALID_ROLES.has(user.role_name)) {
        req.user = {
          id: user.id,
          email: user.email,
          roleId: user.role_id,
          roleName: user.role_name,
        };
      } else {
        req.user = null;
      }
    } catch {
      req.user = null;
    }
    return next();
  };
}

export const optionalAuthenticate = createOptionalAuthenticate();
