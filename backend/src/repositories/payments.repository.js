// src/repositories/payments.repository.js

import { getPool, sql } from '../config/database.js';

export async function findPaymentByIdempotencyKey(orderId, idempotencyKey, transaction) {
  const req = transaction ? transaction.request() : (await getPool()).request();
  const result = await req
    .input('orderId', sql.Int, orderId)
    .input('idempotencyKey', sql.NVarChar(100), idempotencyKey)
    .query(`
      SELECT TOP 1 *
      FROM payments
      WHERE order_id = @orderId AND idempotency_key = @idempotencyKey
    `);
  return result.recordset[0] || null;
}

export async function getVatRateFromSettings(transaction = null) {
  const req = transaction ? transaction.request() : (await getPool()).request();
  const result = await req.query(`
    SELECT setting_value FROM site_settings WHERE setting_key = 'vat_rate'
  `);
  const raw = result.recordset[0]?.setting_value;
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
}

export async function getLockedOrderAndTotals(orderId, transaction) {
  const result = await transaction
    .request()
    .input('orderId', sql.Int, orderId)
    .query(`
      SELECT id, status, table_id, discount_type, discount_value, discount_amount,
             vat_rate, vat_amount, subtotal_amount, grand_total
      FROM orders WITH (UPDLOCK, HOLDLOCK)
      WHERE id = @orderId;

      SELECT
        ISNULL(SUM(CASE WHEN status <> 'CANCELLED' THEN quantity * unit_price ELSE 0 END), 0) AS subtotal_amount
      FROM order_items WITH (UPDLOCK, HOLDLOCK)
      WHERE order_id = @orderId;

      SELECT
        ISNULL(SUM(amount), 0) AS paid_amount
      FROM payments WITH (UPDLOCK, HOLDLOCK)
      WHERE order_id = @orderId;

      SELECT
        ISNULL(SUM(amount), 0) AS refunded_amount
      FROM payment_refunds WITH (UPDLOCK, HOLDLOCK)
      WHERE order_id = @orderId;
    `);
  const order = result.recordsets[0]?.[0] || null;
  if (!order) return null;
  const subtotalAmount = Number(result.recordsets[1]?.[0]?.subtotal_amount || 0);
  const paidAmount = Number(result.recordsets[2]?.[0]?.paid_amount || 0);
  const refundedAmount = Number(result.recordsets[3]?.[0]?.refunded_amount || 0);
  return {
    order,
    subtotal_amount: subtotalAmount,
    total_amount: subtotalAmount,
    paid_amount: paidAmount,
    refunded_amount: refundedAmount,
    net_paid_amount: Math.max(0, paidAmount - refundedAmount),
  };
}

export async function saveOrderPricingTx(orderId, pricing, transaction) {
  await transaction.request()
    .input('orderId', sql.Int, orderId)
    .input('subtotal', sql.Decimal(18, 2), pricing.subtotal_amount)
    .input('discountType', sql.VarChar(10), pricing.discount_type ?? null)
    .input('discountValue', sql.Decimal(18, 2), pricing.discount_value)
    .input('discountAmount', sql.Decimal(18, 2), pricing.discount_amount)
    .input('vatRate', sql.Decimal(5, 2), pricing.vat_rate)
    .input('vatAmount', sql.Decimal(18, 2), pricing.vat_amount)
    .input('grandTotal', sql.Decimal(18, 2), pricing.grand_total)
    .query(`
      UPDATE orders
      SET subtotal_amount = @subtotal,
          discount_type = @discountType,
          discount_value = @discountValue,
          discount_amount = @discountAmount,
          vat_rate = @vatRate,
          vat_amount = @vatAmount,
          grand_total = @grandTotal
      WHERE id = @orderId
    `);
}

export async function createPayment(orderId, method, amount, transaction, idempotencyKey = null) {
  const req = transaction
    ? transaction.request()
    : (await getPool()).request();

  const result = await req
    .input('orderId', sql.Int, orderId)
    .input('method', sql.NVarChar, method)
    .input('amount', sql.Decimal(10, 2), amount)
    .input('idempotencyKey', sql.NVarChar(100), idempotencyKey ?? null)
    .query(`
      INSERT INTO payments (order_id, method, amount, paid_at, idempotency_key)
      OUTPUT INSERTED.*
      VALUES (@orderId, @method, @amount, SYSDATETIME(), @idempotencyKey)
    `);
  return result.recordset[0];
}

export async function markOrderPaid(orderId, transaction) {
  await transaction.request()
    .input('orderId', sql.Int, orderId)
    .query(`
      UPDATE orders SET status = 'PAID', closed_at = SYSDATETIME()
      WHERE id = @orderId
    `);
}

export async function getOrderTotals(orderId) {
  const pool = await getPool();
  const result = await pool.request()
    .input('orderId', sql.Int, orderId)
    .query(`
      SELECT o.id AS order_id,
             o.status,
             o.discount_type,
             o.discount_value,
             o.discount_amount,
             o.vat_rate,
             o.vat_amount,
             o.subtotal_amount AS saved_subtotal_amount,
             o.grand_total AS saved_grand_total,
             ISNULL((SELECT SUM(oi.quantity * oi.unit_price)
                     FROM order_items oi
                     WHERE oi.order_id = o.id AND oi.status <> 'CANCELLED'), 0) AS live_subtotal_amount,
             ISNULL((SELECT SUM(p.amount) FROM payments p WHERE p.order_id = o.id), 0) AS paid_amount,
             ISNULL((SELECT SUM(pr.amount) FROM payment_refunds pr WHERE pr.order_id = o.id), 0) AS refunded_amount
      FROM orders o
      WHERE o.id = @orderId
    `);
  return result.recordset[0] || null;
}

export async function listPayments({ from, to, method, orderId, page, pageSize }) {
  const pool = await getPool();
  const offset = (page - 1) * pageSize;
  const result = await pool.request()
    .input('from', sql.DateTime2, from ?? null)
    .input('to', sql.DateTime2, to ?? null)
    .input('method', sql.VarChar(20), method ?? null)
    .input('orderId', sql.Int, orderId ?? null)
    .input('offset', sql.Int, offset)
    .input('pageSize', sql.Int, pageSize)
    .query(`
      SELECT p.*, o.table_id, dt.code AS table_code,
             ISNULL((SELECT SUM(pr.amount) FROM payment_refunds pr WHERE pr.payment_id = p.id), 0) AS refunded_amount
      FROM payments p
      JOIN orders o ON o.id = p.order_id
      LEFT JOIN dining_tables dt ON dt.id = o.table_id
      WHERE (@from IS NULL OR p.paid_at >= @from)
        AND (@to IS NULL OR p.paid_at <= @to)
        AND (@method IS NULL OR p.method = @method)
        AND (@orderId IS NULL OR p.order_id = @orderId)
      ORDER BY p.paid_at DESC
      OFFSET @offset ROWS FETCH NEXT @pageSize ROWS ONLY
    `);
  return result.recordset;
}

export async function countPayments({ from, to, method, orderId }) {
  const pool = await getPool();
  const result = await pool.request()
    .input('from', sql.DateTime2, from ?? null)
    .input('to', sql.DateTime2, to ?? null)
    .input('method', sql.VarChar(20), method ?? null)
    .input('orderId', sql.Int, orderId ?? null)
    .query(`
      SELECT COUNT(1) AS total
      FROM payments p
      WHERE (@from IS NULL OR p.paid_at >= @from)
        AND (@to IS NULL OR p.paid_at <= @to)
        AND (@method IS NULL OR p.method = @method)
        AND (@orderId IS NULL OR p.order_id = @orderId)
    `);
  return result.recordset[0].total;
}

export async function findPaymentByIdTx(paymentId, transaction) {
  const result = await transaction.request()
    .input('paymentId', sql.Int, paymentId)
    .query(`
      SELECT p.*,
             ISNULL((SELECT SUM(pr.amount) FROM payment_refunds pr WITH (UPDLOCK, HOLDLOCK) WHERE pr.payment_id = p.id), 0) AS refunded_amount
      FROM payments p WITH (UPDLOCK, HOLDLOCK)
      WHERE p.id = @paymentId
    `);
  return result.recordset[0] || null;
}

export async function insertPaymentRefundTx({ paymentId, orderId, amount, reason, refundedBy }, transaction) {
  const result = await transaction.request()
    .input('paymentId', sql.Int, paymentId)
    .input('orderId', sql.Int, orderId)
    .input('amount', sql.Decimal(18, 2), amount)
    .input('reason', sql.NVarChar(500), reason)
    .input('refundedBy', sql.Int, refundedBy ?? null)
    .query(`
      INSERT INTO payment_refunds (payment_id, order_id, amount, reason, refunded_by)
      OUTPUT INSERTED.*
      VALUES (@paymentId, @orderId, @amount, @reason, @refundedBy)
    `);
  return result.recordset[0];
}
