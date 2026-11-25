// src/admin/services/paymentsService.js

import adminApi from './adminApi.js';

export async function getPayments(params = {}) {
  const res = await adminApi.get('/payments', { params });
  return res.data?.data ?? { items: [], meta: {} };
}

export async function createPayment(body) {
  const res = await adminApi.post('/payments', body);
  return res.data?.data;
}

export async function getOrderTotals(orderId) {
  const res = await adminApi.get(`/orders/${orderId}/totals`);
  return res.data?.data;
}
