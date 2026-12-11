// src/admin/services/reservationsService.js

import adminApi from './adminApi.js';

export async function getReservations(params = {}) {
  const res = await adminApi.get('/admin/reservations', { params });
  return res.data?.data ?? { items: [], meta: {} };
}

export async function getReservation(id) {
  const res = await adminApi.get(`/admin/reservations/${id}`);
  return res.data?.data;
}

export async function createAdminReservation(body) {
  const res = await adminApi.post('/admin/reservations', body);
  return res.data?.data;
}

export async function updateReservation(id, body) {
  const res = await adminApi.patch(`/admin/reservations/${id}/status`, body);
  return res.data?.data;
}
