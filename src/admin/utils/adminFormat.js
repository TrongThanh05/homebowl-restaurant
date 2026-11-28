// src/admin/utils/adminFormat.js
// Các hàm định dạng và tổng hợp dùng chung trong khu vực admin

import { getImage } from '../../utils/images.js';

export function resolveImage(src) {
  if (!src || typeof src !== 'string') return '';
  const trimmed = src.trim();
  if (!trimmed) return '';
  if (/^(https?:|data:|blob:)/i.test(trimmed)) {
    return trimmed;
  }
  const normalized = trimmed
    .replace(/^\/?(?:src\/)?(?:assets\/)?images\//i, '')
    .replace(/^\.\//, '');
  return getImage(trimmed) || getImage(normalized) || trimmed;
}

export function formatVND(value) {
  if (value === null || value === undefined) return '—';
  return new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: 'VND',
    maximumFractionDigits: 0,
  }).format(Number(value));
}

export function formatNumber(value) {
  if (value === null || value === undefined) return '—';
  return Number(value).toLocaleString('vi-VN');
}

export function formatDateTime(iso) {
  if (!iso) return '—';
  return new Date(iso).toLocaleString('vi-VN', {
    dateStyle: 'short',
    timeStyle: 'short',
  });
}

function startOfIsoWeek(date) {
  const d = new Date(date);
  const day = d.getDay() || 7;
  d.setDate(d.getDate() - day + 1);
  return d.toISOString().slice(0, 10);
}

export function aggregateRevenueSeries(rows = [], granularity = 'day') {
  if (!Array.isArray(rows) || rows.length === 0) return [];

  if (granularity === 'day') {
    return rows.map((r) => ({
      key: String(r.date),
      label: new Date(r.date).toLocaleDateString('vi-VN', {
        day: '2-digit',
        month: '2-digit',
      }),
      revenue: Number(r.revenue) || 0,
      orderCount: Number(r.order_count) || 0,
    }));
  }

  const buckets = new Map();
  for (const row of rows) {
    const d = new Date(row.date);
    if (Number.isNaN(d.getTime())) continue;
    const key =
      granularity === 'month'
        ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
        : startOfIsoWeek(d);
    const label =
      granularity === 'month'
        ? `T${d.getMonth() + 1}/${String(d.getFullYear()).slice(-2)}`
        : new Date(key).toLocaleDateString('vi-VN', {
            day: '2-digit',
            month: '2-digit',
          });

    const cur = buckets.get(key) || { key, label, revenue: 0, orderCount: 0 };
    cur.revenue += Number(row.revenue) || 0;
    cur.orderCount += Number(row.order_count) || 0;
    buckets.set(key, cur);
  }

  return Array.from(buckets.values());
}
