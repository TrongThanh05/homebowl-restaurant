// src/controllers/admin.controller.js

import * as adminService from '../services/admin.service.js';
import { sendSuccess, sendError, readJsonBody } from '../utils/http.js';

export async function dashboardSummary(req, res) {
  try {
    const data = await adminService.getDashboardSummary();
    sendSuccess(res, data);
  } catch (err) { sendError(res, err); }
}

export async function listUsers(req, res) {
  try {
    const query = Object.fromEntries(new URL('http://x' + req.url).searchParams);
    const data = await adminService.listUsers(query);
    sendSuccess(res, data);
  } catch (err) { sendError(res, err); }
}

export async function updateUser(req, res) {
  try {
    const id = req.params.id;
    const body = await readJsonBody(req, 16 * 1024);
    const data = await adminService.updateUser(id, body, req.user?.id);
    sendSuccess(res, data);
  } catch (err) { sendError(res, err); }
}

export async function resetUserPassword(req, res) {
  try {
    const data = await adminService.resetUserPassword(req.params.id);
    sendSuccess(res, data);
  } catch (err) { sendError(res, err); }
}

export async function listRoles(req, res) {
  try {
    const data = await adminService.listRoles();
    sendSuccess(res, data);
  } catch (err) { sendError(res, err); }
}

export async function listAdminMenuItems(req, res) {
  try {
    const query = Object.fromEntries(new URL('http://x' + req.url).searchParams);
    const data = await adminService.listAdminMenuItems(query);
    sendSuccess(res, data);
  } catch (err) { sendError(res, err); }
}
