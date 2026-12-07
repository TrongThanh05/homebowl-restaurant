// src/routes/auth.routes.js

import { createRouter } from '../utils/router.js';
import { createAuthController } from '../controllers/auth.controller.js';
import { authenticate as defaultAuthenticate } from '../middlewares/auth.js';
import { createRateLimiter, getClientIp } from '../middlewares/rateLimit.js';
import { readJsonBody } from '../utils/http.js';
import { env } from '../config/env.js';

async function authRateLimitKey(req) {
  const ip = getClientIp(req);
  let email = '';
  try {
    const body = await readJsonBody(req, env.MAX_BODY_BYTES);
    if (body && typeof body.email === 'string') {
      email = body.email.trim().toLowerCase();
    }
  } catch {
    // Let controller handle invalid JSON / oversized body
  }
  return `${ip}:${email}`;
}

export function createAuthRoutes({
  controller = createAuthController(),
  authenticate = defaultAuthenticate,
  loginRateLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    max: 10,
    keyGenerator: authRateLimitKey,
    message: 'Quá nhiều lần đăng nhập thất bại, vui lòng thử lại sau 15 phút',
  }),
  registerRateLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    max: 10,
    keyGenerator: authRateLimitKey,
    message: 'Quá nhiều yêu cầu đăng ký, vui lòng thử lại sau 15 phút',
  }),
} = {}) {
  const router = createRouter();

  router.post('/auth/login', loginRateLimiter, controller.loginController);
  router.post('/auth/register', registerRateLimiter, controller.registerController);
  router.get('/auth/me', authenticate, controller.me);
  router.post('/auth/change-password', authenticate, controller.changePasswordController);

  return router;
}

export default createAuthRoutes();
