// src/admin/services/menuService.js

import adminApi from './adminApi.js';

// ── Categories ─────────────────────────────────────────────
export async function getCategories(params = {}) {
  const res = await adminApi.get('/menu-categories', { params });
  return res.data?.data ?? [];
}

export async function createCategory(body) {
  const res = await adminApi.post('/menu-categories', body);
  return res.data?.data;
}

export async function updateCategory(id, body) {
  const res = await adminApi.patch(`/menu-categories/${id}`, body);
  return res.data?.data;
}

export async function deleteCategory(id) {
  const res = await adminApi.delete(`/menu-categories/${id}`);
  return res.data?.data;
}

// ── Items ───────────────────────────────────────────────────
// Dùng /admin/menu-items thay vì /menu-items:
//   - /menu-items lọc is_available=1 (public) và không có search
//   - /admin/menu-items trả cả món ngừng bán + search
export async function getMenuItems(params = {}) {
  const res = await adminApi.get('/admin/menu-items', { params });
  const d = res.data?.data;
  if (Array.isArray(d)) return { items: d, meta: { total: d.length } };
  if (d?.items) return d;
  return { items: [], meta: {} };
}

export async function getMenuItem(id) {
  const res = await adminApi.get(`/menu-items/${id}`);
  return res.data?.data;
}

export async function createMenuItem(body) {
  const res = await adminApi.post('/menu-items', body);
  return res.data?.data;
}

export async function updateMenuItem(id, body) {
  const res = await adminApi.patch(`/menu-items/${id}`, body);
  return res.data?.data;
}

export async function setAvailability(id, is_available) {
  const res = await adminApi.patch(`/menu-items/${id}/availability`, { is_available });
  return res.data?.data;
}
