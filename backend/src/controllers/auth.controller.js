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
      const data = await authService.register(body.email, body.password, {
        full_name: body.full_name,
        phone: body.phone,
      });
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

  async function changePasswordController(req, res) {
    try {
      const body = await readJsonBody(req, env.MAX_BODY_BYTES);
      const data = await authService.changePassword(
        req.user.id,
        body.current_password,
        body.new_password
      );
      sendSuccess(res, data, 200);
    } catch (err) {
      sendError(res, err);
    }
  }

  return { loginController, registerController, me, changePasswordController };
}

const defaultController = createAuthController();

export const loginController = defaultController.loginController;
export const registerController = defaultController.registerController;
export const me = defaultController.me;
export const changePasswordController = defaultController.changePasswordController;
