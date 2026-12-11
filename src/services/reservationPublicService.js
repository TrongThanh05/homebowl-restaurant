// src/services/reservationPublicService.js
// Service gọi API đặt bàn trực tuyến công khai (dùng apiClient cấu hình qua VITE_API_URL)

import apiClient from './apiClient.js';

export async function fetchReservationAvailability({ date, time, guests }) {
  const res = await apiClient.get('/reservations/availability', {
    params: { date, time, guests },
  });
  return res.data?.data;
}

export async function fetchRestaurantLayoutForSlot({ date, time, floor } = {}) {
  const params = {};
  if (date) params.date = date;
  if (time) params.time = time;
  if (floor) params.floor = floor;
  const res = await apiClient.get('/restaurant/layout', { params });
  return res.data?.data;
}

export async function createPublicReservation(payload) {
  const res = await apiClient.post('/reservations', payload);
  return res.data?.data;
}

export async function lookupReservation({ code, phone } = {}) {
  const normalizedCode = String(code || '').trim().toUpperCase();
  const normalizedPhone = String(phone || '').trim();
  const payload = {};
  if (normalizedCode) payload.code = normalizedCode;
  if (normalizedPhone) payload.phone = normalizedPhone;
  const res = await apiClient.post('/reservations/lookup', payload);
  return res.data?.data;
}

export async function cancelReservation({ code, phone, reason } = {}) {
  const normalizedCode = String(code || '').trim().toUpperCase();
  const res = await apiClient.post('/reservations/cancel', {
    code: normalizedCode,
    phone: String(phone || '').trim(),
    ...(reason ? { reason } : {}),
  });
  return res.data?.data;
}

export async function lookupReservationByCode(code) {
  const normalized = encodeURIComponent(String(code || '').trim().toUpperCase());
  const res = await apiClient.get(`/reservations/${normalized}`);
  return res.data?.data;
}

export async function cancelReservationByCode(code, { phone, reason } = {}) {
  const normalized = encodeURIComponent(String(code || '').trim().toUpperCase());
  const res = await apiClient.patch(`/reservations/${normalized}/cancel`, {
    ...(phone ? { phone } : {}),
    ...(reason ? { reason } : {}),
  });
  return res.data?.data;
}

export async function fetchAvailableMenuItems({ lang } = {}) {
  const params = { page: 1, pageSize: 100 };
  if (lang) params.lang = lang;
  const res = await apiClient.get('/menu-items', { params });
  return res.data?.data?.items || [];
}
