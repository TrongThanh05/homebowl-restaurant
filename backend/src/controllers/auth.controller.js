// src/controllers/auth.controller.js

import { createAuthService } from '../services/auth.service.js';
import { sendSuccess, sendError, readJsonBody } from '../utils/http.js';
import { env } from '../config/env.js';

export function createAuthController(authService = createAuthService()) {
  async function loginController(req, res) {
    try {
      const body = await readJsonBody(req, env.MAX_BODY_BYTES);
      // Không nhận role từ frontend: chỉ lấy email và password
      const data = await authService.login(body.email, body.password);
      sendSuccess(res, data);
    } catch (err) {
      sendError(res, err);
    }
  }

  async function registerController(req, res) {
    try {
      const body = await readJsonBody(req, env.MAX_BODY_BYTES);
      // Không nhận role từ frontend: backend tự gán CUSTOMER
      const data = await authService.register(body.email, body.password);
      sendSuccess(res, data, 201);
    } catch (err) {
      sendError(res, err);
    }
  }

  async function me(req, res) {
    try {
      const data = await authService.getMe(req.user.id);
      sendSuccess(res, data);
    } catch (err) {
      sendError(res, err);
    }
  }

  return { loginController, registerController, me };
}

const defaultController = createAuthController();

export const loginController = defaultController.loginController;
export const registerController = defaultController.registerController;
export const me = defaultController.me;
