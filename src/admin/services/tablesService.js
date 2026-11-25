// src/admin/services/tablesService.js

import adminApi from './adminApi.js';

export async function getTables(params = {}) {
  const res = await adminApi.get('/tables', { params });
  return res.data?.data ?? [];
}

export async function createTable(body) {
  const res = await adminApi.post('/tables', body);
  return res.data?.data;
}

export async function updateTable(id, body) {
  const res = await adminApi.patch(`/tables/${id}`, body);
  return res.data?.data;
}

export async function updateTableStatus(id, status) {
  const res = await adminApi.patch(`/tables/${id}/status`, { status });
  return res.data?.data;
}
