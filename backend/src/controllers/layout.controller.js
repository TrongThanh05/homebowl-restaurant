// src/controllers/layout.controller.js
// HTTP handlers for restaurant layout & public dining tables endpoints

import * as layoutService from '../services/layout.service.js';
import { sendSuccess, sendError, readJsonBody } from '../utils/http.js';
import { env } from '../config/env.js';

export async function getLayout(req, res) {
  try {
    const query = Object.fromEntries(new URL('http://x' + req.url).searchParams);
    const data = await layoutService.listLayout(query);
    sendSuccess(res, data);
  } catch (err) {
    sendError(res, err);
  }
}

export async function getPublicTables(req, res) {
  try {
    const query = Object.fromEntries(new URL('http://x' + req.url).searchParams);
    const data = await layoutService.listPublicTables(query);
    sendSuccess(res, data);
  } catch (err) {
    sendError(res, err);
  }
}

export async function createLayoutItem(req, res) {
  try {
    const body = await readJsonBody(req, env.MAX_BODY_BYTES);
    const data = await layoutService.createLayoutItem(body);
    sendSuccess(res, data, 201);
  } catch (err) {
    sendError(res, err);
  }
}

export async function updateLayoutItem(req, res) {
  try {
    const body = await readJsonBody(req, env.MAX_BODY_BYTES);
    const data = await layoutService.updateLayoutItem(req.params.id, body);
    sendSuccess(res, data);
  } catch (err) {
    sendError(res, err);
  }
}

export async function deleteLayoutItem(req, res) {
  try {
    const data = await layoutService.deleteLayoutItem(req.params.id);
    sendSuccess(res, data);
  } catch (err) {
    sendError(res, err);
  }
}

export async function saveLayoutBatch(req, res) {
  try {
    const body = await readJsonBody(req, env.MAX_BODY_BYTES);
    const items = Array.isArray(body) ? body : body?.items;
    const data = await layoutService.saveLayoutBatch(items);
    sendSuccess(res, data);
  } catch (err) {
    sendError(res, err);
  }
}
