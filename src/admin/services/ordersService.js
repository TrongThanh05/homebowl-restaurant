// src/admin/services/ordersService.js

import adminApi from './adminApi.js';

export async function getOrders(params = {}) {
  const res = await adminApi.get('/orders', { params });
  return res.data?.data ?? { items: [], meta: {} };
}

export async function getOrder(id) {
  const res = await adminApi.get(`/orders/${id}`);
  return res.data?.data;
}

export async function createOrder(body) {
  const res = await adminApi.post('/orders', body);
  return res.data?.data;
}

export async function updateOrderStatus(id, status) {
  const res = await adminApi.patch(`/orders/${id}/status`, { status });
  return res.data?.data;
}

export async function addOrderItem(orderId, body) {
  const res = await adminApi.post(`/orders/${orderId}/items`, body);
  return res.data?.data;
}

export async function updateOrderItem(orderId, itemId, body) {
  const res = await adminApi.patch(`/orders/${orderId}/items/${itemId}`, body);
  return res.data?.data;
}

export async function updateOrderItemStatus(orderId, itemId, status) {
  const res = await adminApi.patch(`/orders/${orderId}/items/${itemId}/status`, { status });
  return res.data?.data;
}

export async function getKitchenItems(params = {}) {
  const res = await adminApi.get('/kitchen/items', { params });
  return res.data?.data ?? [];
}

export async function transferOrder(orderId, body) {
  const res = await adminApi.post(`/orders/${orderId}/transfer`, body);
  return res.data?.data;
}

export async function applyOrderDiscount(orderId, body) {
  const res = await adminApi.patch(`/orders/${orderId}/discount`, body);
  return res.data?.data;
}

export async function getOrderTotals(orderId) {
  const res = await adminApi.get(`/orders/${orderId}/totals`);
  return res.data?.data;
}
