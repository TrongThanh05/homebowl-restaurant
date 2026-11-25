// src/routes/auth.routes.js

import { createRouter } from '../utils/router.js';
import { createAuthController } from '../controllers/auth.controller.js';
import { authenticate as defaultAuthenticate } from '../middlewares/auth.js';

export function createAuthRoutes({
  controller = createAuthController(),
  authenticate = defaultAuthenticate,
} = {}) {
  const router = createRouter();

  router.post('/auth/login', controller.loginController);
  router.post('/auth/register', controller.registerController);
  router.get('/auth/me', authenticate, controller.me);

  return router;
}

export default createAuthRoutes();
