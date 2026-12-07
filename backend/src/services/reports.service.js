// src/services/reports.service.js

import * as reportsRepo from '../repositories/reports.repository.js';
import { badRequest } from '../utils/errors.js';

export const MAX_REPORT_RANGE_DAYS = 366;
export const REPORT_TIMEZONE = 'Asia/Ho_Chi_Minh (local SYSDATETIME)';
const ALLOWED_GROUP_BY = new Set(['day', 'week', 'month']);
const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

function parseLocalDate(str, endOfDay = false) {
  const m = DATE_RE.exec(String(str || '').trim());
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  const d = endOfDay
    ? new Date(year, month - 1, day, 23, 59, 59, 999)
    : new Date(year, month - 1, day, 0, 0, 0, 0);
  if (
    Number.isNaN(d.getTime()) ||
    d.getFullYear() !== year ||
    d.getMonth() !== month - 1 ||
    d.getDate() !== day
  ) {
    return null;
  }
  return d;
}

export function parseDateRange(query = {}) {
  const { from, to } = query;
  if (!from || !to) {
    throw badRequest('Tham số from và to là bắt buộc (định dạng YYYY-MM-DD)');
  }

  const fromDate = parseLocalDate(from, false);
  const toDate = parseLocalDate(to, true);
  if (!fromDate || !toDate) {
    throw badRequest('Định dạng ngày không hợp lệ. Dùng YYYY-MM-DD');
  }
  if (fromDate > toDate) {
    throw badRequest('from phải nhỏ hơn hoặc bằng to');
  }

  const diffDays = Math.ceil((toDate.getTime() - fromDate.getTime()) / 86400000);
  if (diffDays > MAX_REPORT_RANGE_DAYS) {
    throw badRequest(`Khoảng thời gian báo cáo tối đa ${MAX_REPORT_RANGE_DAYS} ngày`);
  }

  return { fromDate, toDate, from: String(from).trim(), to: String(to).trim() };
}

export function parseGroupBy(groupBy) {
  if (!groupBy) return 'day';
  const val = String(groupBy).trim().toLowerCase();
  if (!ALLOWED_GROUP_BY.has(val)) {
    throw badRequest('groupBy phải là day, week hoặc month');
  }
  return val;
}

function escapeCsvCell(value) {
  let str = value === null || value === undefined ? '' : String(value);
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export async function revenueReport(query, repo = reportsRepo) {
  const { fromDate, toDate } = parseDateRange(query);
  const groupBy = parseGroupBy(query?.groupBy);
  return repo.revenueByPeriod(fromDate, toDate, groupBy);
}

export async function topItemsReport(query, repo = reportsRepo) {
  const { fromDate, toDate } = parseDateRange(query);
  const rawLimit = Number.parseInt(query?.limit || '10', 10);
  const limit = Number.isFinite(rawLimit) ? Math.min(100, Math.max(1, rawLimit)) : 10;
  return repo.topMenuItems(fromDate, toDate, limit);
}

export async function overviewReport(query, repo = reportsRepo) {
  const { fromDate, toDate, from, to } = parseDateRange(query);
  const [rawSummary, byMethod, byHour, byEmployee] = await Promise.all([
    repo.operationsSummary(fromDate, toDate),
    repo.revenueByPaymentMethod(fromDate, toDate),
    repo.revenueByHour(fromDate, toDate),
    repo.revenueByEmployee(fromDate, toDate),
  ]);

  const totalOrders = Number(rawSummary?.total_orders || 0);
  const cancelledOrders = Number(rawSummary?.cancelled_orders || 0);
  const paymentOrders = Number(rawSummary?.payment_orders || 0);
  const grossRevenue = Number(rawSummary?.gross_revenue || 0);
  const totalRefunded = Number(rawSummary?.total_refunded || 0);
  const netRevenue = grossRevenue - totalRefunded;
  const totalReservations = Number(rawSummary?.total_reservations || 0);
  const noShowReservations = Number(rawSummary?.no_show_reservations || 0);
  const dayCount = Math.max(1, Math.ceil((toDate.getTime() - fromDate.getTime()) / 86400000));

  return {
    timezone: REPORT_TIMEZONE,
    range: { from, to },
    summary: {
      total_orders: totalOrders,
      paid_orders: Number(rawSummary?.paid_orders || 0),
      cancelled_orders: cancelledOrders,
      cancel_rate_pct: totalOrders > 0 ? Number(((cancelledOrders / totalOrders) * 100).toFixed(1)) : 0,
      avg_orders_per_day: Number((totalOrders / dayCount).toFixed(1)),
      avg_order_value: paymentOrders > 0 ? Math.round(netRevenue / paymentOrders) : 0,
      gross_revenue: grossRevenue,
      total_refunded: totalRefunded,
      net_revenue: netRevenue,
      total_reservations: totalReservations,
      no_show_reservations: noShowReservations,
      no_show_rate_pct: totalReservations > 0
        ? Number(((noShowReservations / totalReservations) * 100).toFixed(1))
        : 0,
    },
    by_method: byMethod,
    by_hour: byHour,
    by_employee: byEmployee,
  };
}

export async function exportRevenueCsv(query, repo = reportsRepo) {
  const { fromDate, toDate } = parseDateRange(query);
  const groupBy = parseGroupBy(query?.groupBy);
  const rows = await repo.revenueByPeriod(fromDate, toDate, groupBy);

  const header = ['Kỳ', 'Số đơn', 'Doanh thu gộp (VND)', 'Hoàn tiền (VND)', 'Doanh thu ròng (VND)'];
  const lines = [header.map(escapeCsvCell).join(',')];
  for (const r of rows) {
    lines.push([
      r.date,
      Number(r.order_count || 0),
      Number(r.gross_revenue || 0),
      Number(r.refunded_amount || 0),
      Number(r.revenue || 0),
    ].map(escapeCsvCell).join(','));
  }
  return '\uFEFF' + lines.join('\r\n');
}
