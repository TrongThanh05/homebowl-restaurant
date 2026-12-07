// src/services/payments.service.js

import * as defaultPaymentsRepo from '../repositories/payments.repository.js';
import { syncTableStatusTx as defaultSyncTableStatusTx } from '../repositories/tables.repository.js';
import { getPool as defaultGetPool, sql } from '../config/database.js';
import { badRequest, notFound, conflict } from '../utils/errors.js';

const VALID_METHODS = ['CASH', 'CARD', 'TRANSFER', 'E_WALLET'];
const VALID_DISCOUNT_TYPES = ['PERCENT', 'AMOUNT'];

export function computeOrderPricing(subtotal, discountType, discountValue, vatRate) {
  const sub = Math.max(0, Number(subtotal || 0));
  const val = Math.max(0, Number(discountValue || 0));
  let discountAmount = 0;
  if (discountType === 'PERCENT') {
    discountAmount = Math.round(sub * (Math.min(100, val) / 100) * 100) / 100;
  } else if (discountType === 'AMOUNT') {
    discountAmount = Math.round(Math.min(sub, val) * 100) / 100;
  }
  const taxable = Math.max(0, sub - discountAmount);
  const rate = Math.max(0, Number(vatRate || 0));
  const vatAmount = Math.round(taxable * (rate / 100) * 100) / 100;
  const grandTotal = Math.round((taxable + vatAmount) * 100) / 100;
  return {
    subtotal_amount: sub,
    discount_type: discountType || null,
    discount_value: val,
    discount_amount: discountAmount,
    vat_rate: rate,
    vat_amount: vatAmount,
    grand_total: grandTotal,
  };
}

function parseDateBoundary(val, endOfDay = false) {
  if (!val) return null;
  const s = String(val).trim();
  if (!s) return null;
  const d = /^\d{4}-\d{2}-\d{2}$/.test(s)
    ? new Date(`${s}T${endOfDay ? '23:59:59.999' : '00:00:00.000'}`)
    : new Date(s);
  if (isNaN(d.getTime())) throw badRequest('Định dạng ngày lọc không hợp lệ');
  return d;
}

export function createPaymentsService({
  repo = defaultPaymentsRepo,
  syncTableStatusTx = defaultSyncTableStatusTx,
  getPool = defaultGetPool,
  createTransaction = async () => {
    const pool = await getPool();
    return new sql.Transaction(pool);
  },
} = {}) {
  async function createPayment(body, options = {}) {
    const { order_id, method, amount } = body || {};
    const orderId = Number(order_id);
    if (!Number.isInteger(orderId) || orderId <= 0) throw badRequest('order_id là bắt buộc');
    if (!method || !VALID_METHODS.includes(method)) {
      throw badRequest(`Phương thức thanh toán không hợp lệ. Các giá trị hợp lệ: ${VALID_METHODS.join(', ')}`);
    }
    if (!amount || Number(amount) <= 0) throw badRequest('Số tiền phải lớn hơn 0');

    const rawKey = options.idempotencyKey ?? body?.idempotency_key ?? null;
    const idempotencyKey = rawKey !== null && rawKey !== undefined ? String(rawKey).trim() : null;
    if (idempotencyKey !== null && idempotencyKey.length === 0) {
      throw badRequest('Idempotency-Key không hợp lệ');
    }
    if (idempotencyKey && idempotencyKey.length > 100) {
      throw badRequest('Idempotency-Key tối đa 100 ký tự');
    }

    const transaction = await createTransaction();
    await transaction.begin();

    try {
      if (idempotencyKey) {
        const existing = await repo.findPaymentByIdempotencyKey(orderId, idempotencyKey, transaction);
        if (existing) {
          await transaction.commit();
          return existing;
        }
      }

      const locked = await repo.getLockedOrderAndTotals(orderId, transaction);
      if (!locked) throw notFound('Order không tồn tại');

      const { order } = locked;
      const subtotalAmount = locked.subtotal_amount ?? locked.total_amount ?? 0;
      const paidAmount = locked.paid_amount ?? 0;
      const refundedAmount = locked.refunded_amount ?? 0;
      const netPaid = Math.max(0, paidAmount - refundedAmount);

      if (order.status === 'PAID' || order.status === 'CANCELLED') {
        throw conflict('Đơn hàng đã thanh toán hoặc đã hủy, không thể thanh toán', 'INVALID_ORDER_STATUS');
      }
      if (order.status !== 'SERVING') {
        throw conflict('Chỉ cho phép thanh toán khi đơn hàng ở trạng thái SERVING', 'INVALID_ORDER_STATUS');
      }

      const vatRate = Number(order.vat_rate) > 0
        ? Number(order.vat_rate)
        : (repo.getVatRateFromSettings ? await repo.getVatRateFromSettings(transaction) : 0);

      const pricing = computeOrderPricing(
        subtotalAmount,
        order.discount_type || null,
        order.discount_value || 0,
        vatRate
      );

      if (repo.saveOrderPricingTx) {
        await repo.saveOrderPricingTx(orderId, pricing, transaction);
      }

      const remaining = pricing.grand_total - netPaid;
      if (Number(amount) > remaining + 0.01) {
        throw badRequest(`Số tiền thanh toán (${amount}) vượt quá số tiền còn lại (${remaining})`);
      }

      const payment = await repo.createPayment(orderId, method, Number(amount), transaction, idempotencyKey);

      const newNetPaid = netPaid + Number(amount);
      if (newNetPaid >= pricing.grand_total - 0.01) {
        await repo.markOrderPaid(orderId, transaction);
        await syncTableStatusTx(order.table_id, transaction);
      }

      await transaction.commit();
      return payment;
    } catch (err) {
      try {
        await transaction.rollback();
      } catch {
        // ignore rollback error after aborted tx
      }
      throw err;
    }
  }

  async function applyOrderDiscount(orderId, body) {
    const oid = Number(orderId);
    if (!Number.isInteger(oid) || oid <= 0) throw badRequest('order_id không hợp lệ');

    const discountType = body?.discount_type || null;
    const discountValue = Number(body?.discount_value ?? 0);
    if (discountType && !VALID_DISCOUNT_TYPES.includes(discountType)) {
      throw badRequest('discount_type chỉ chấp nhận PERCENT hoặc AMOUNT');
    }
    if (!Number.isFinite(discountValue) || discountValue < 0) {
      throw badRequest('Giá trị giảm giá không hợp lệ');
    }
    if (discountType === 'PERCENT' && discountValue > 100) {
      throw badRequest('Phần trăm giảm giá phải từ 0 đến 100');
    }

    const tx = await createTransaction();
    await tx.begin();
    try {
      const locked = await repo.getLockedOrderAndTotals(oid, tx);
      if (!locked) throw notFound('Order không tồn tại');
      if (!['OPEN', 'SERVING'].includes(locked.order.status)) {
        throw conflict('Chỉ có thể áp dụng giảm giá cho đơn đang OPEN hoặc SERVING', 'INVALID_ORDER_STATUS');
      }
      const vatRate = await repo.getVatRateFromSettings(tx);
      const pricing = computeOrderPricing(locked.subtotal_amount, discountType, discountValue, vatRate);
      await repo.saveOrderPricingTx(oid, pricing, tx);
      await tx.commit();
      return pricing;
    } catch (err) {
      try { await tx.rollback(); } catch { /* ignore */ }
      throw err;
    }
  }

  async function refundPayment(paymentId, body, user) {
    const pid = Number(paymentId);
    if (!Number.isInteger(pid) || pid <= 0) throw badRequest('payment_id không hợp lệ');

    const amount = Number(body?.amount);
    if (!Number.isFinite(amount) || amount <= 0) throw badRequest('Số tiền hoàn phải lớn hơn 0');

    const reason = typeof body?.reason === 'string' ? body.reason.trim() : '';
    if (reason.length < 3 || reason.length > 500) {
      throw badRequest('Lý do hoàn tiền bắt buộc (3-500 ký tự)');
    }

    const tx = await createTransaction();
    await tx.begin();
    try {
      const payment = await repo.findPaymentByIdTx(pid, tx);
      if (!payment) throw notFound('Giao dịch thanh toán không tồn tại');

      const refundable = Number(payment.amount) - Number(payment.refunded_amount || 0);
      if (amount > refundable + 0.01) {
        throw conflict(`Số tiền hoàn (${amount}) vượt quá số tiền có thể hoàn (${refundable})`, 'REFUND_EXCEEDS_PAYMENT');
      }

      const refund = await repo.insertPaymentRefundTx({
        paymentId: pid,
        orderId: payment.order_id,
        amount,
        reason,
        refundedBy: user?.id ?? null,
      }, tx);

      await tx.commit();
      return refund;
    } catch (err) {
      try { await tx.rollback(); } catch { /* ignore */ }
      throw err;
    }
  }

  async function listPayments(query = {}) {
    const page = Math.max(1, parseInt(query.page || '1', 10));
    const pageSize = Math.min(100, Math.max(1, parseInt(query.pageSize || '10', 10)));
    const from = parseDateBoundary(query.from, false);
    const to = parseDateBoundary(query.to, true);
    const method = query.method || null;
    if (method && !VALID_METHODS.includes(method)) {
      throw badRequest(`Phương thức thanh toán không hợp lệ: ${method}`);
    }
    const rawOrderId = query.order_id ?? query.orderId;
    const orderId = rawOrderId ? parseInt(rawOrderId, 10) : null;

    const [items, total] = await Promise.all([
      repo.listPayments({ from, to, method, orderId, page, pageSize }),
      repo.countPayments({ from, to, method, orderId }),
    ]);
    return { items, meta: { page, pageSize, total } };
  }

  async function getOrderTotals(orderId) {
    const row = await repo.getOrderTotals(Number(orderId));
    if (!row) throw notFound('Order không tồn tại hoặc chưa có order');

    if (row.status === 'PAID' && row.saved_grand_total !== null && row.saved_grand_total !== undefined) {
      return {
        order_id: row.order_id,
        subtotal_amount: Number(row.saved_subtotal_amount ?? row.live_subtotal_amount ?? 0),
        discount_type: row.discount_type || null,
        discount_value: Number(row.discount_value || 0),
        discount_amount: Number(row.discount_amount || 0),
        vat_rate: Number(row.vat_rate || 0),
        vat_amount: Number(row.vat_amount || 0),
        grand_total: Number(row.saved_grand_total),
        total_amount: Number(row.saved_grand_total),
        paid_amount: Number(row.paid_amount || 0),
        refunded_amount: Number(row.refunded_amount || 0),
        net_paid_amount: Math.max(0, Number(row.paid_amount || 0) - Number(row.refunded_amount || 0)),
      };
    }

    const vatRate = repo.getVatRateFromSettings ? await repo.getVatRateFromSettings() : 0;
    const pricing = computeOrderPricing(
      row.live_subtotal_amount,
      row.discount_type || null,
      row.discount_value || 0,
      vatRate
    );
    return {
      order_id: row.order_id,
      ...pricing,
      total_amount: pricing.grand_total,
      paid_amount: Number(row.paid_amount || 0),
      refunded_amount: Number(row.refunded_amount || 0),
      net_paid_amount: Math.max(0, Number(row.paid_amount || 0) - Number(row.refunded_amount || 0)),
    };
  }

  return { createPayment, applyOrderDiscount, refundPayment, listPayments, getOrderTotals };
}

const defaultService = createPaymentsService();

export const createPayment = defaultService.createPayment;
export const applyOrderDiscount = defaultService.applyOrderDiscount;
export const refundPayment = defaultService.refundPayment;
export const listPayments = defaultService.listPayments;
export const getOrderTotals = defaultService.getOrderTotals;
