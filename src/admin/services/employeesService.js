// src/admin/services/employeesService.js

import adminApi from './adminApi.js';

export async function getEmployees(params = {}) {
  // /employees/all yêu cầu auth MANAGER/ADMIN
  const res = await adminApi.get('/employees/all', { params });
  const d = res.data?.data;
  if (Array.isArray(d)) return { items: d, meta: { total: d.length } };
  if (d?.items) return d;
  return { items: [], meta: {} };
}

export async function getEmployee(id) {
  const res = await adminApi.get(`/employees/${id}`);
  return res.data?.data;
}

export async function createEmployee(body) {
  const res = await adminApi.post('/employees', body);
  return res.data?.data;
}

export async function updateEmployee(id, body) {
  const res = await adminApi.patch(`/employees/${id}`, body);
  return res.data?.data;
}

export async function deactivateEmployee(id) {
  const res = await adminApi.delete(`/employees/${id}`);
  return res.data?.data;
}

// User management (ADMIN only)
export async function getUsers(params = {}) {
  const res = await adminApi.get('/admin/users', { params });
  return res.data?.data ?? { items: [], total: 0 };
}

export async function updateUser(id, body) {
  const res = await adminApi.patch(`/admin/users/${id}`, body);
  return res.data?.data;
}

export async function resetUserPassword(id) {
  const res = await adminApi.post(`/admin/users/${id}/reset-password`);
  return res.data?.data;
}

export async function getRoles() {
  const res = await adminApi.get('/admin/roles');
  return res.data?.data ?? [];
}
