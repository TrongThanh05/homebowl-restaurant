// src/admin/services/dashboardService.js

import adminApi from './adminApi.js';

export async function getDashboardSummary() {
  const res = await adminApi.get('/admin/dashboard');
  return res.data?.data;
}

export async function getRevenueReport({ from, to, groupBy = 'day' }) {
  const res = await adminApi.get('/reports/revenue', { params: { from, to, groupBy } });
  return res.data?.data ?? [];
}

export async function getTopItems({ from, to, limit = 5 }) {
  const res = await adminApi.get('/reports/top-items', { params: { from, to, limit } });
  return res.data?.data ?? [];
}

export async function getOverviewReport({ from, to }) {
  const res = await adminApi.get('/reports/overview', { params: { from, to } });
  return res.data?.data ?? null;
}

export async function exportReportsCsv({ from, to, groupBy = 'day' }) {
  const res = await adminApi.get('/reports/export', {
    params: { from, to, groupBy },
    responseType: 'blob',
  });
  return res.data;
}
