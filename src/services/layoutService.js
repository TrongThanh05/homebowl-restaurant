// src/services/layoutService.js
// API client calls for restaurant layout and public dining tables

import apiClient from './apiClient.js';

export async function fetchLayout(floor) {
  const params = floor ? { floor } : undefined;
  const res = await apiClient.get('/layout', { params });
  return res.data?.data ?? [];
}

export async function fetchPublicTables(area) {
  const params = area ? { area } : undefined;
  const res = await apiClient.get('/layout/tables', { params });
  return res.data?.data ?? [];
}

export async function createLayoutItem(payload) {
  const res = await apiClient.post('/layout', payload);
  return res.data?.data;
}

export async function updateLayoutItem(id, payload) {
  const res = await apiClient.put(`/layout/${id}`, payload);
  return res.data?.data;
}

export async function deleteLayoutItem(id) {
  const res = await apiClient.delete(`/layout/${id}`);
  return res.data?.data;
}

export async function saveLayoutBatch(items) {
  const res = await apiClient.put('/layout/batch', { items });
  return res.data?.data ?? [];
}
