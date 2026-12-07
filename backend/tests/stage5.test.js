// tests/stage5.test.js
// Tests for Stage 5: date range validation (local TZ + max 366 days), groupBy validation,
// overview calculations (cancel rate, no-show rate, avg order value), CSV export, and RBAC.

import test from 'node:test';
import assert from 'node:assert/strict';

import {
  parseDateRange,
  parseGroupBy,
  overviewReport,
  exportRevenueCsv,
  MAX_REPORT_RANGE_DAYS,
} from '../src/services/reports.service.js';
import reportsRouter from '../src/routes/reports.routes.js';
import adminRouter from '../src/routes/admin.routes.js';
import { requireRole } from '../src/middlewares/requireRole.js';
import { sendError } from '../src/utils/http.js';

function createMockRes() {
  const headers = {};
  let body = '';
  return {
    headers,
    statusCode: 200,
    writableEnded: false,
    setHeader(k, v) { headers[k.toLowerCase()] = v; },
    writeHead(code, head) {
      this.statusCode = code;
      if (head) for (const [k, v] of Object.entries(head)) headers[k.toLowerCase()] = v;
    },
    write(chunk) { body += chunk; },
    end(chunk) { if (chunk) body += chunk; this.writableEnded = true; },
    get json() { try { return JSON.parse(body); } catch { return body; } },
  };
}

async function dispatch(router, req, res) {
  try { await router.handle(req, res); } catch (err) { sendError(res, err); }
}

test('parseDateRange validates required fields, format, order, and max 366 days', () => {
  assert.throws(() => parseDateRange({}), /from và to là bắt buộc/);
  assert.throws(() => parseDateRange({ from: '2026/01/01', to: '2026-01-05' }), /Định dạng ngày không hợp lệ/);
  assert.throws(() => parseDateRange({ from: '2026-02-30', to: '2026-03-01' }), /Định dạng ngày không hợp lệ/);
  assert.throws(() => parseDateRange({ from: '2026-05-10', to: '2026-05-01' }), /from phải nhỏ hơn hoặc bằng to/);
  assert.throws(
    () => parseDateRange({ from: '2025-01-01', to: '2026-06-01' }),
    new RegExp(`tối đa ${MAX_REPORT_RANGE_DAYS} ngày`)
  );

  const ok = parseDateRange({ from: '2026-11-01', to: '2026-11-10' });
  assert.equal(ok.fromDate.getFullYear(), 2026);
  assert.equal(ok.fromDate.getMonth(), 10);
  assert.equal(ok.fromDate.getDate(), 1);
  assert.equal(ok.fromDate.getHours(), 0);
  assert.equal(ok.toDate.getDate(), 10);
  assert.equal(ok.toDate.getHours(), 23);
  assert.equal(ok.toDate.getMinutes(), 59);
});

test('parseGroupBy validates day, week, month', () => {
  assert.equal(parseGroupBy(undefined), 'day');
  assert.equal(parseGroupBy('week'), 'week');
  assert.equal(parseGroupBy('MONTH'), 'month');
  assert.throws(() => parseGroupBy('year'), /groupBy phải là day, week hoặc month/);
});

test('overviewReport computes net revenue, avg order value, cancel rate, and no-show rate', async () => {
  const mockRepo = {
    async operationsSummary() {
      return {
        total_orders: 20,
        paid_orders: 16,
        cancelled_orders: 4,
        gross_revenue: 4000000,
        total_refunded: 400000,
        payment_orders: 16,
        total_reservations: 10,
        no_show_reservations: 2,
        cancelled_reservations: 1,
      };
    },
    async revenueByPaymentMethod() {
      return [{ method: 'CASH', payment_count: 10, gross_revenue: 2500000, refunded_amount: 0, revenue: 2500000 }];
    },
    async revenueByHour() {
      return [{ hour: 19, order_count: 8, revenue: 1800000 }];
    },
    async revenueByEmployee() {
      return [{ employee_id: 2, employee_name: 'Nguyễn Văn A', order_count: 10, revenue: 2200000 }];
    },
  };

  const data = await overviewReport({ from: '2026-11-01', to: '2026-11-10' }, mockRepo);
  assert.equal(data.summary.net_revenue, 3600000);
  assert.equal(data.summary.cancel_rate_pct, 20);
  assert.equal(data.summary.no_show_rate_pct, 20);
  assert.equal(data.summary.avg_orders_per_day, 2);
  assert.equal(data.summary.avg_order_value, 225000);
  assert.equal(data.by_method.length, 1);
  assert.equal(data.by_hour[0].hour, 19);
  assert.equal(data.by_employee[0].employee_name, 'Nguyễn Văn A');
});

test('exportRevenueCsv outputs UTF-8 BOM and neutralizes CSV formula injection', async () => {
  const mockRepo = {
    async revenueByPeriod() {
      return [
        { date: '=2026-11-01', order_count: 3, gross_revenue: 500000, refunded_amount: 50000, revenue: 450000 },
      ];
    },
  };
  const csv = await exportRevenueCsv({ from: '2026-11-01', to: '2026-11-02', groupBy: 'day' }, mockRepo);
  assert.ok(csv.startsWith('\uFEFFKỳ,Số đơn'));
  assert.ok(csv.includes("'=2026-11-01,3,500000,50000,450000"));
});

test('Stage 5 report & dashboard routes enforce 401 and 403 RBAC', async () => {
  const routes = [
    [reportsRouter, '/reports/revenue?from=2026-11-01&to=2026-11-02'],
    [reportsRouter, '/reports/top-items?from=2026-11-01&to=2026-11-02'],
    [reportsRouter, '/reports/overview?from=2026-11-01&to=2026-11-02'],
    [reportsRouter, '/reports/export?from=2026-11-01&to=2026-11-02'],
    [adminRouter, '/admin/dashboard'],
  ];

  for (const [router, url] of routes) {
    const res401 = createMockRes();
    await dispatch(router, { method: 'GET', url, headers: {} }, res401);
    assert.equal(res401.statusCode, 401, `Expected 401 for ${url}`);
  }

  const guard = requireRole('MANAGER', 'ADMIN');
  for (const roleName of ['WAITER', 'CHEF', 'CUSTOMER']) {
    let nextErr = null;
    guard({ user: { id: 9, roleName } }, {}, (err) => { nextErr = err; });
    assert.equal(nextErr?.statusCode, 403, `Expected 403 for ${roleName}`);
  }
  let managerErr = null;
  guard({ user: { id: 1, roleName: 'MANAGER' } }, {}, (err) => { managerErr = err; });
  assert.equal(managerErr, undefined);
});
