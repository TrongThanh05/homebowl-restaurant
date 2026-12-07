// src/admin/services/menuService.js
// Service quản lý danh mục, món ăn và bản dịch tiếng Anh (*_translations)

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

export async function upsertCategoryTranslation(id, lang, body) {
  const res = await adminApi.patch(`/menu-categories/${id}/translations/${lang}`, body);
  return res.data?.data;
}

// ── Items ───────────────────────────────────────────────────
export async function getMenuItems(params = {}) {
  const res = await adminApi.get('/admin/menu-items', { params });
  const d = res.data?.data;
  if (Array.isArray(d)) return { items: d, meta: { total: d.length } };
  if (d?.items) return d;
  return { items: [], meta: {} };
}

export async function getMenuItem(id, params = {}) {
  const res = await adminApi.get(`/menu-items/${id}`, { params });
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

export async function getItemTranslations(id) {
  const res = await adminApi.get(`/menu-items/${id}/translations`);
  return res.data?.data ?? [];
}

export async function upsertItemTranslation(id, lang, body) {
  const res = await adminApi.patch(`/menu-items/${id}/translations/${lang}`, body);
  return res.data?.data;
}

export async function getItemRecipe(id) {
  const res = await adminApi.get(`/menu-items/${id}/recipe`);
  return res.data?.data ?? [];
}

export async function updateItemRecipe(id, items) {
  const res = await adminApi.put(`/menu-items/${id}/recipe`, { items });
  return res.data?.data ?? [];
}

export async function getWebsiteMenuItems() {
  const res = await adminApi.get('/website-menu-items');
  return res.data?.data ?? [];
}

export async function setWebsiteMenuSection(section, items) {
  const res = await adminApi.put(`/website-menu-items/${section}`, { items });
  return res.data?.data ?? [];
}
