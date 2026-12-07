// src/repositories/reports.repository.js

import { getPool, sql } from '../config/database.js';

export async function revenueByPeriod(fromDate, toDate, groupBy = 'day') {
  const pool = await getPool();
  let periodExpr = 'CONVERT(VARCHAR(10), CAST(p.paid_at AS DATE), 23)';
  if (groupBy === 'week') {
    periodExpr = 'CONVERT(VARCHAR(10), DATEADD(WEEK, DATEDIFF(WEEK, 0, p.paid_at), 0), 23)';
  } else if (groupBy === 'month') {
    periodExpr = "CONVERT(VARCHAR(7), p.paid_at, 23) + '-01'";
  }

  const result = await pool.request()
    .input('from', sql.DateTime2, fromDate)
    .input('to', sql.DateTime2, toDate)
    .query(`
      SELECT
        ${periodExpr} AS date,
        SUM(p.amount) AS gross_revenue,
        SUM(ISNULL(pr.refunded, 0)) AS refunded_amount,
        SUM(p.amount - ISNULL(pr.refunded, 0)) AS revenue,
        COUNT(DISTINCT p.order_id) AS order_count
      FROM payments p
      LEFT JOIN (
        SELECT payment_id, SUM(amount) AS refunded
        FROM payment_refunds
        GROUP BY payment_id
      ) pr ON pr.payment_id = p.id
      WHERE p.paid_at BETWEEN @from AND @to
      GROUP BY ${periodExpr}
      ORDER BY date
    `);
  return result.recordset;
}

export const revenueByDay = (fromDate, toDate) => revenueByPeriod(fromDate, toDate, 'day');

export async function topMenuItems(fromDate, toDate, limit) {
  const pool = await getPool();
  const result = await pool.request()
    .input('from', sql.DateTime2, fromDate)
    .input('to', sql.DateTime2, toDate)
    .input('limit', sql.Int, limit)
    .query(`
      SELECT TOP(@limit)
        mi.name,
        SUM(oi.quantity) AS total_qty,
        SUM(oi.quantity * oi.unit_price) AS total_revenue
      FROM order_items oi
      JOIN menu_items mi ON mi.id = oi.menu_item_id
      JOIN orders o ON o.id = oi.order_id
      WHERE o.status = 'PAID'
        AND o.closed_at BETWEEN @from AND @to
        AND oi.status <> 'CANCELLED'
      GROUP BY mi.id, mi.name
      ORDER BY total_revenue DESC
    `);
  return result.recordset;
}

export async function revenueByPaymentMethod(fromDate, toDate) {
  const pool = await getPool();
  const result = await pool.request()
    .input('from', sql.DateTime2, fromDate)
    .input('to', sql.DateTime2, toDate)
    .query(`
      SELECT
        p.method,
        COUNT(*) AS payment_count,
        SUM(p.amount) AS gross_revenue,
        SUM(ISNULL(pr.refunded, 0)) AS refunded_amount,
        SUM(p.amount - ISNULL(pr.refunded, 0)) AS revenue
      FROM payments p
      LEFT JOIN (
        SELECT payment_id, SUM(amount) AS refunded
        FROM payment_refunds
        GROUP BY payment_id
      ) pr ON pr.payment_id = p.id
      WHERE p.paid_at BETWEEN @from AND @to
      GROUP BY p.method
      ORDER BY revenue DESC
    `);
  return result.recordset;
}

export async function revenueByHour(fromDate, toDate) {
  const pool = await getPool();
  const result = await pool.request()
    .input('from', sql.DateTime2, fromDate)
    .input('to', sql.DateTime2, toDate)
    .query(`
      SELECT
        DATEPART(HOUR, p.paid_at) AS hour,
        COUNT(DISTINCT p.order_id) AS order_count,
        SUM(p.amount - ISNULL(pr.refunded, 0)) AS revenue
      FROM payments p
      LEFT JOIN (
        SELECT payment_id, SUM(amount) AS refunded
        FROM payment_refunds
        GROUP BY payment_id
      ) pr ON pr.payment_id = p.id
      WHERE p.paid_at BETWEEN @from AND @to
      GROUP BY DATEPART(HOUR, p.paid_at)
      ORDER BY hour
    `);
  return result.recordset;
}

export async function revenueByEmployee(fromDate, toDate) {
  const pool = await getPool();
  const result = await pool.request()
    .input('from', sql.DateTime2, fromDate)
    .input('to', sql.DateTime2, toDate)
    .query(`
      SELECT
        o.employee_id,
        COALESCE(e.full_name, N'Không rõ') AS employee_name,
        COUNT(DISTINCT p.order_id) AS order_count,
        SUM(p.amount - ISNULL(pr.refunded, 0)) AS revenue
      FROM payments p
      JOIN orders o ON o.id = p.order_id
      LEFT JOIN employees e ON e.id = o.employee_id
      LEFT JOIN (
        SELECT payment_id, SUM(amount) AS refunded
        FROM payment_refunds
        GROUP BY payment_id
      ) pr ON pr.payment_id = p.id
      WHERE p.paid_at BETWEEN @from AND @to
      GROUP BY o.employee_id, e.full_name
      ORDER BY revenue DESC
    `);
  return result.recordset;
}

export async function operationsSummary(fromDate, toDate) {
  const pool = await getPool();
  const result = await pool.request()
    .input('from', sql.DateTime2, fromDate)
    .input('to', sql.DateTime2, toDate)
    .query(`
      SELECT
        (SELECT COUNT(*) FROM orders WHERE created_at BETWEEN @from AND @to) AS total_orders,
        (SELECT COUNT(*) FROM orders WHERE created_at BETWEEN @from AND @to AND status = 'PAID') AS paid_orders,
        (SELECT COUNT(*) FROM orders WHERE created_at BETWEEN @from AND @to AND status = 'CANCELLED') AS cancelled_orders,
        ISNULL((SELECT SUM(p.amount) FROM payments p WHERE p.paid_at BETWEEN @from AND @to), 0) AS gross_revenue,
        ISNULL((SELECT SUM(pr.amount) FROM payment_refunds pr WHERE pr.created_at BETWEEN @from AND @to), 0) AS total_refunded,
        (SELECT COUNT(DISTINCT p.order_id) FROM payments p WHERE p.paid_at BETWEEN @from AND @to) AS payment_orders,
        (SELECT COUNT(*) FROM reservations WHERE reserved_at BETWEEN @from AND @to) AS total_reservations,
        (SELECT COUNT(*) FROM reservations WHERE reserved_at BETWEEN @from AND @to AND status = 'NO_SHOW') AS no_show_reservations,
        (SELECT COUNT(*) FROM reservations WHERE reserved_at BETWEEN @from AND @to AND status = 'CANCELLED') AS cancelled_reservations
    `);
  return result.recordset[0];
}
