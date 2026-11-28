// src/admin/pages/PaymentsPage.jsx
// Lịch sử thanh toán & ghi nhận thanh toán mới dùng tổng tiền chính thức từ backend (vw_order_totals)

import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { createPayment, getOrderTotals, getPayments } from '../services/paymentsService.js';
import { getOrders } from '../services/ordersService.js';
import { formatDateTime, formatVND } from '../utils/adminFormat.js';
import DataTable from '../components/DataTable.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import FormModal from '../components/FormModal.jsx';
import AlertBox from '../components/AlertBox.jsx';
import LoadingSpinner from '../components/LoadingSpinner.jsx';

const METHOD_OPTIONS = [
  { value: 'CASH', label: 'Tiền mặt (CASH)' },
  { value: 'CARD', label: 'Thẻ (CARD)' },
  { value: 'TRANSFER', label: 'Chuyển khoản (TRANSFER)' },
  { value: 'E_WALLET', label: 'Ví điện tử (E_WALLET)' },
];

const EMPTY_FORM = { order_id: '', method: 'CASH', amount: '' };

export default function PaymentsPage() {
  const [data, setData] = useState({ items: [], meta: { total: 0 } });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [page, setPage] = useState(1);

  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formErrors, setFormErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const [pendingOrders, setPendingOrders] = useState([]);
  const [totals, setTotals] = useState(null);
  const [totalsLoading, setTotalsLoading] = useState(false);

  const fetchPayments = useCallback(async (targetPage) => {
    return getPayments({ page: targetPage, pageSize: 20 });
  }, []);

  useEffect(() => {
    let active = true;
    fetchPayments(page)
      .then((res) => {
        if (active) {
          setData(res || { items: [], meta: { total: 0 } });
          setError('');
        }
      })
      .catch((err) => {
        if (active) setError(err.response?.data?.error?.message || err.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [fetchPayments, page]);

  async function reload() {
    setLoading(true);
    setError('');
    try {
      const res = await fetchPayments(page);
      setData(res || { items: [], meta: { total: 0 } });
    } catch (err) {
      setError(err.response?.data?.error?.message || err.message);
    } finally {
      setLoading(false);
    }
  }

  async function openCreateModal() {
    setForm(EMPTY_FORM);
    setFormErrors({});
    setFormError('');
    setTotals(null);
    setModalOpen(true);

    try {
      const [servingRes, openRes] = await Promise.all([
        getOrders({ status: 'SERVING', pageSize: 50 }),
        getOrders({ status: 'OPEN', pageSize: 50 }),
      ]);
      setPendingOrders([...(servingRes?.items || []), ...(openRes?.items || [])]);
    } catch {
      setPendingOrders([]);
    }
  }

  async function handleOrderChange(orderId) {
    setForm((f) => ({ ...f, order_id: orderId, amount: '' }));
    setTotals(null);
    if (!orderId) return;

    setTotalsLoading(true);
    try {
      const t = await getOrderTotals(orderId);
      setTotals(t);
      const remaining = Math.max(0, Number(t.total_amount || 0) - Number(t.paid_amount || 0));
      setForm((f) => ({ ...f, amount: remaining > 0 ? String(remaining) : '' }));
    } catch {
      setTotals(null);
    } finally {
      setTotalsLoading(false);
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    const errs = {};
    const remaining = totals
      ? Math.max(0, Number(totals.total_amount || 0) - Number(totals.paid_amount || 0))
      : null;

    if (!form.order_id) errs.order_id = 'Vui lòng chọn đơn hàng';
    if (!form.method) errs.method = 'Vui lòng chọn phương thức';
    if (!form.amount || Number(form.amount) <= 0) errs.amount = 'Số tiền phải lớn hơn 0';
    else if (remaining !== null && Number(form.amount) > remaining + 0.01) {
      errs.amount = `Vượt quá số tiền còn lại (${formatVND(remaining)})`;
    }
    setFormErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setSaving(true);
    setFormError('');
    try {
      await createPayment({
        order_id: Number(form.order_id),
        method: form.method,
        amount: Number(form.amount),
      });
      setModalOpen(false);
      reload();
    } catch (err) {
      setFormError(err.response?.data?.error?.message || err.message);
    } finally {
      setSaving(false);
    }
  }

  const remaining = totals
    ? Math.max(0, Number(totals.total_amount || 0) - Number(totals.paid_amount || 0))
    : null;

  const columns = [
    {
      key: 'id',
      label: 'Mã GD',
      sortable: true,
      render: (p) => <span className="adm-text-muted">#{p.id}</span>,
    },
    {
      key: 'order_id',
      label: 'Đơn hàng',
      sortable: true,
      render: (p) => (
        <Link to={`/admin/orders/${p.order_id}`} className="adm-fw-700 adm-text-accent">
          Đơn #{p.order_id}
        </Link>
      ),
    },
    {
      key: 'method',
      label: 'Phương thức',
      sortable: true,
      render: (p) => <StatusBadge status={p.method} />,
    },
    {
      key: 'amount',
      label: 'Số tiền',
      align: 'right',
      sortable: true,
      render: (p) => <span className="adm-fw-700">{formatVND(p.amount)}</span>,
    },
    {
      key: 'paid_at',
      label: 'Thời gian',
      sortable: true,
      render: (p) => <span className="adm-nowrap">{formatDateTime(p.paid_at)}</span>,
    },
  ];

  return (
    <div>
      <div className="adm-page-header">
        <div className="adm-page-header__left">
          <h1 className="adm-page-title">Thanh toán</h1>
          <p className="adm-page-subtitle">
            Lịch sử giao dịch và thu ngân theo đơn hàng
          </p>
        </div>
        <div className="adm-page-header__actions">
          <button
            type="button"
            className="adm-btn adm-btn--primary"
            onClick={openCreateModal}
          >
            <i className="fas fa-plus" aria-hidden="true" /> Tạo thanh toán
          </button>
        </div>
      </div>

      <DataTable
        columns={columns}
        rows={data.items || []}
        loading={loading}
        error={error}
        searchable
        searchPlaceholder="Tìm theo mã đơn, phương thức..."
        page={page}
        pageSize={20}
        total={data.meta?.total ?? 0}
        onPageChange={(next) => {
          setLoading(true);
          setPage(next);
        }}
        emptyIcon="fas fa-credit-card"
        emptyTitle="Chưa có giao dịch thanh toán nào"
      />

      {modalOpen && (
        <FormModal
          title="Ghi nhận thanh toán"
          onClose={() => setModalOpen(false)}
          onSubmit={handleSubmit}
          submitLabel="Xác nhận thanh toán"
          loading={saving}
          maxWidth={480}
        >
          {formError && <AlertBox type="error">{formError}</AlertBox>}

          <div className="adm-form-group">
            <label htmlFor="payment-order-id" className="adm-label">
              Đơn hàng *
            </label>
            <select
              id="payment-order-id"
              className={`adm-select${formErrors.order_id ? ' error' : ''}`}
              value={form.order_id}
              onChange={(e) => handleOrderChange(e.target.value)}
              disabled={saving}
            >
              <option value="">— Chọn đơn hàng cần thanh toán —</option>
              {pendingOrders.map((o) => (
                <option key={o.id} value={o.id}>
                  Đơn #{o.id} — Bàn {o.table_code || o.table_id} ({o.status})
                </option>
              ))}
            </select>
            {formErrors.order_id && <div className="adm-error-msg">{formErrors.order_id}</div>}
          </div>

          {totalsLoading && <LoadingSpinner inline text="Đang tải tổng tiền từ hệ thống..." />}

          {totals && (
            <div className="adm-alert adm-alert--info flex-column mb-3">
              <div className="d-flex justify-content-between w-100">
                <span>Tổng đơn (vw_order_totals):</span>
                <strong>{formatVND(totals.total_amount)}</strong>
              </div>
              <div className="d-flex justify-content-between w-100">
                <span>Đã thanh toán:</span>
                <strong>{formatVND(totals.paid_amount)}</strong>
              </div>
              <div className="d-flex justify-content-between w-100 pt-1 border-top">
                <span>Còn lại:</span>
                <strong className="adm-text-accent">{formatVND(remaining)}</strong>
              </div>
            </div>
          )}

          <div className="adm-form-group">
            <label htmlFor="payment-method" className="adm-label">
              Phương thức *
            </label>
            <select
              id="payment-method"
              className={`adm-select${formErrors.method ? ' error' : ''}`}
              value={form.method}
              onChange={(e) => setForm((f) => ({ ...f, method: e.target.value }))}
              disabled={saving}
            >
              {METHOD_OPTIONS.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </select>
            {formErrors.method && <div className="adm-error-msg">{formErrors.method}</div>}
          </div>

          <div className="adm-form-group mb-0">
            <label htmlFor="payment-amount" className="adm-label">
              Số tiền (VNĐ) *
            </label>
            <input
              id="payment-amount"
              type="number"
              min="1"
              step="1000"
              className={`adm-input${formErrors.amount ? ' error' : ''}`}
              value={form.amount}
              onChange={(e) => setForm((f) => ({ ...f, amount: e.target.value }))}
              disabled={saving}
              placeholder="0"
            />
            {formErrors.amount && <div className="adm-error-msg">{formErrors.amount}</div>}
          </div>
        </FormModal>
      )}
    </div>
  );
}
