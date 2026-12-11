// src/services/tables.service.js

import * as tablesRepo from '../repositories/tables.repository.js';
import { badRequest, notFound } from '../utils/errors.js';
import { SUPPORTED_LANGS } from '../utils/lang.js';

const VALID_STATUSES = ['AVAILABLE', 'OCCUPIED', 'RESERVED', 'OUT_OF_SERVICE'];
const VALID_TABLE_TYPES = ['STANDARD', 'VIP', 'OUTDOOR'];

function normalizeTableType(raw, fallback = 'STANDARD') {
  if (raw === undefined || raw === null || String(raw).trim() === '') return fallback;
  const val = String(raw).trim().toUpperCase();
  if (!VALID_TABLE_TYPES.includes(val)) {
    throw badRequest(`Loại bàn không hợp lệ. Chỉ chấp nhận: ${VALID_TABLE_TYPES.join(', ')}`);
  }
  return val;
}

export async function listTables(query) {
  const status = query.status || null;
  if (status && !VALID_STATUSES.includes(status)) {
    throw badRequest(`Trạng thái không hợp lệ. Các giá trị hợp lệ: ${VALID_STATUSES.join(', ')}`);
  }
  return tablesRepo.listTables(status);
}

export async function getTableById(id) {
  const table = await tablesRepo.findTableById(Number(id));
  if (!table) throw notFound('Bàn không tồn tại');
  return table;
}

export async function createTable(body) {
  const { code, area, capacity, table_type } = body;
  if (!code || !code.trim()) throw badRequest('Mã bàn là bắt buộc');
  if (!capacity || Number(capacity) <= 0) throw badRequest('Sức chứa phải lớn hơn 0');
  const normalizedType = normalizeTableType(table_type, 'STANDARD');
  return tablesRepo.createTable(code.trim(), area, Number(capacity), normalizedType);
}

export async function updateTable(id, body) {
  const table = await tablesRepo.findTableById(Number(id));
  if (!table) throw notFound('Bàn không tồn tại');
  if (body.capacity !== undefined && Number(body.capacity) <= 0) {
    throw badRequest('Sức chứa phải lớn hơn 0');
  }
  const payload = { ...body };
  if (body.table_type !== undefined) {
    payload.table_type = normalizeTableType(body.table_type, table.table_type || 'STANDARD');
  }
  return tablesRepo.updateTable(Number(id), payload);
}

export async function updateTableStatus(id, body) {
  const { status } = body;
  if (!status || !VALID_STATUSES.includes(status)) {
    throw badRequest(`Trạng thái không hợp lệ. Các giá trị hợp lệ: ${VALID_STATUSES.join(', ')}`);
  }
  const table = await tablesRepo.findTableById(Number(id));
  if (!table) throw notFound('Bàn không tồn tại');
  return tablesRepo.updateTableStatus(Number(id), status);
}

export async function getTableTranslations(id) {
  const table = await tablesRepo.findTableById(Number(id));
  if (!table) throw notFound('Bàn không tồn tại');
  return tablesRepo.getTableTranslations(Number(id));
}

export async function upsertTableTranslation(id, lang, body) {
  if (!SUPPORTED_LANGS.includes(lang) || lang === 'vi') {
    throw badRequest('Ngôn ngữ không được hỗ trợ hoặc là ngôn ngữ gốc (vi)', 'UNSUPPORTED_LANG');
  }
  const table = await tablesRepo.findTableById(Number(id));
  if (!table) throw notFound('Bàn không tồn tại');
  const area = typeof body?.area === 'string' ? body.area.trim() : '';
  if (!area || area.length > 50) throw badRequest('Khu vực (area) là bắt buộc (tối đa 50 ký tự)');
  return tablesRepo.upsertTableTranslation(Number(id), lang, area);
}
