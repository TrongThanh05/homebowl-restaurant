// src/admin/services/inventoryService.js
// Service quản lý kho: nguyên liệu (vw_ingredient_stock), cảnh báo tồn, nhà cung cấp, phiếu kho

import adminApi from './adminApi.js';

export async function getSuppliers() {
  const res = await adminApi.get('/suppliers');
  return res.data?.data ?? [];
}

export async function createSupplier(body) {
  const res = await adminApi.post('/suppliers', body);
  return res.data?.data;
}

export async function updateSupplier(id, body) {
  const res = await adminApi.patch(`/suppliers/${id}`, body);
  return res.data?.data;
}

export async function getIngredients() {
  const res = await adminApi.get('/ingredients');
  return res.data?.data ?? [];
}

export async function getLowStock() {
  const res = await adminApi.get('/ingredients/low-stock');
  return res.data?.data ?? [];
}

export async function createIngredient(body) {
  const res = await adminApi.post('/ingredients', body);
  return res.data?.data;
}

export async function updateIngredient(id, body) {
  const res = await adminApi.patch(`/ingredients/${id}`, body);
  return res.data?.data;
}

export async function getMovements(params = {}) {
  const res = await adminApi.get('/stock-movements', { params });
  return res.data?.data ?? { items: [], meta: {} };
}

export async function createMovement(body) {
  const res = await adminApi.post('/stock-movements', body);
  return res.data?.data;
}
