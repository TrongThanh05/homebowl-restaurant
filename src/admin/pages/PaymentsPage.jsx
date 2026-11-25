// src/admin/pages/PaymentsPage.jsx
// Danh sách thanh toán + tạo payment mới cho một đơn hàng

import { useState, useEffect, useCallback } from 'react';
import { getPayments, createPayment, getOrderTotals } from '../services/paymentsService.js';
import { getOrders } from '../services/ordersService.js';
import Spinner from '../components/Spinner.jsx';
import AlertBox from '../components/AlertBox.jsx';
import Pagination from '../components/Pagination.jsx';

const METHOD_LABEL = {
  CASH:     'Tiền mặt',
  CARD:     'Thẻ',
  TRANSFER: 'Chuyển khoản',
  E_WALLET: 'Ví điện tử',
};

const METHOD_OPTS = Object.entries(METHOD_LABEL).map(([v, l]) => ({ value: v, label: l }));

function fmtVND(n) {
  if (n == null) return '—';
  return new Intl.NumberFormat('vi-VN').format(n) + 'đ';
}
function fmtDT(s) {
  if (!s) return '—';
  return new Date(s).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' });
}

const EMPTY_FORM = { order_id: '', method: 'CASH', amount: '' };

export default function PaymentsPage() {
  const [data,    setData]    = useState({ items: [], meta: {} });
  const [loading, setLoading] = useState(true);
  const [error,   setError]   = useState('');
  const [page,    setPage]    = useState(1);

  // Create payment modal
  const [modal,      setModal]      = useState(false);
  const [form,       setForm]       = useState(EMPTY_FORM);
  const [formErrors, setFErrors]    = useState({});
  const [formError,  setFError]     = useState('');
  const [saving,     setSaving]     = useState(false);
  const [totals,     setTotals]     = useState(null);
  const [toLoading,  setToLoading]  = useState(false);

  // Pending orders for dropdown
  const [pendingOrders, setPending] = useState([]);

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const res = await getPayments({ page, pageSize: 20 });
      setData(res);
    } catch (e) {
      setError(e.response?.data?.error?.message || e.message);
    } finally { setLoading(false); }
  }, [page]);

  useEffect(() => { load(); }, [load]);

  async function openModal() {
    setForm(EMPTY_FORM); setFErrors({}); setFError(''); setTotals(null);
    setModal(true);
    // Load open/serving orders
    try {
      const r = await getOrders({ status: 'SERVING', pageSize: 100 });
      const r2 = await getOrders({ status: 'OPEN', pageSize: 100 });
      const all = [...(r.items || []), ...(r2.items || [])];
      setPending(all);
    } catch { setPending([]); }
  }

  async function handleOrderChange(orderId) {
    setForm((f) => ({ ...f, order_id: orderId, amount: '' }));
    setTotals(null);
    if (!orderId) return;
    setToLoading(true);
    try {
      const t = await getOrderTotals(orderId);
      setTotals(t);
      const remaining = Number(t.total_amount) - Number(t.paid_amount || 0);
      setForm((f) => ({ ...f, amount: remaining > 0 ? String(remaining) : '' }));
    } catch { setTotals(null); }
    finally { setToLoading(false); }
  }

  function validate() {
    const e = {};
    if (!form.order_id)                              e.order_id = 'Vui lòng chọn đơn hàng';
    if (!form.method)                                e.method   = 'Vui lòng chọn phương thức';
    if (!form.amount || Number(form.amount) <= 0)   e.amount   = 'Số tiền phải lớn hơn 0';
    if (totals && form.amount) {
      const remaining = Number(totals.total_amount) - Number(totals.paid_amount || 0);
      if (Number(form.amount) > remaining + 0.01)   e.amount   = `Vượt quá số tiền còn lại (${fmtVND(remaining)})`;
    }
    setFErrors(e);
    return !Object.keys(e).length;
  }

  async function handleSave() {
    if (!validate()) return;
    setSaving(true); setFError('');
    try {
      await createPayment({ order_id: Number(form.order_id), method: form.method, amount: Number(form.amount) });
      setModal(false);
      load();
    } catch (e) {
      setFError(e.response?.data?.error?.message || e.message);
    } finally { setSaving(false); }
  }

  const remaining = totals ? Number(totals.total_amount) - Number(totals.paid_amount || 0) : null;

  return (
    <div>
      {error && <AlertBox type="error">{error}</AlertBox>}

      <div className="adm-card">
        <div className="adm-card__header">
          <span className="adm-card__title">Thanh toán ({data.meta?.total ?? 0})</span>
          <button className="adm-btn adm-btn--primary" onClick={openModal}>
            <i className="fas fa-plus" /> Tạo thanh toán
          </button>
        </div>

        {loading ? <Spinner /> : (
          <>
            <div className="adm-table-wrap">
              <table className="adm-table">
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>Đơn hàng</th>
                    <th>Phương thức</th>
                    <th style={{ textAlign: 'right' }}>Số tiền</th>
                    <th>Thời gian</th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.length === 0 ? (
                    <tr><td colSpan={5} style={{ textAlign: 'center', padding: 32, color: 'var(--adm-text-muted)' }}>Chưa có thanh toán</td></tr>
                  ) : data.items.map((p) => (
                    <tr key={p.id}>
                      <td className="adm-text-muted">#{p.id}</td>
                      <td>Đơn #{p.order_id}</td>
                      <td><span className="adm-badge adm-badge--accent">{METHOD_LABEL[p.method] || p.method}</span></td>
                      <td style={{ textAlign: 'right', fontWeight: 700, color: 'var(--adm-accent)' }}>{fmtVND(p.amount)}</td>
                      <td style={{ whiteSpace: 'nowrap' }}>{fmtDT(p.paid_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination page={page} total={data.meta?.total ?? 0} pageSize={20} onChange={setPage} />
          </>
        )}
      </div>

      {/* Create modal */}
      {modal && (
        <div className="adm-modal-backdrop">
          <div className="adm-modal">
            <div className="adm-modal__header">
              <span className="adm-modal__title">Tạo thanh toán</span>
              <button className="adm-modal__close" onClick={() => setModal(false)}>×</button>
            </div>
            <div className="adm-modal__body">
              {formError && <AlertBox type="error">{formError}</AlertBox>}

              <div className="adm-form-group">
                <label className="adm-label">Đơn hàng *</label>
                <select className={`adm-select${formErrors.order_id ? ' error' : ''}`}
                  value={form.order_id} onChange={(e) => handleOrderChange(e.target.value)} disabled={saving}>
                  <option value="">— Chọn đơn hàng —</option>
                  {pendingOrders.map((o) => (
                    <option key={o.id} value={o.id}>
                      Đơn #{o.id} — Bàn {o.table_code || o.table_id} ({o.status === 'OPEN' ? 'Mới mở' : 'Đang phục vụ'})
                    </option>
                  ))}
                </select>
                {formErrors.order_id && <div className="adm-error-msg">{formErrors.order_id}</div>}
              </div>

              {toLoading && <Spinner text="Đang tính tổng tiền..." />}

              {totals && (
                <div className="adm-alert adm-alert--info adm-mb-4">
                  <div>
                    <div>Tổng đơn: <strong>{fmtVND(totals.total_amount)}</strong></div>
                    <div>Đã thanh toán: <strong>{fmtVND(totals.paid_amount)}</strong></div>
                    <div>Còn lại: <strong style={{ color: 'var(--adm-accent)' }}>{fmtVND(remaining)}</strong></div>
                  </div>
                </div>
              )}

              <div className="adm-form-group">
                <label className="adm-label">Phương thức *</label>
                <select className={`adm-select${formErrors.method ? ' error' : ''}`}
                  value={form.method} onChange={(e) => setForm({ ...form, method: e.target.value })} disabled={saving}>
                  {METHOD_OPTS.map(({ value, label }) => (
                    <option key={value} value={value}>{label}</option>
                  ))}
                </select>
                {formErrors.method && <div className="adm-error-msg">{formErrors.method}</div>}
              </div>

              <div className="adm-form-group">
                <label className="adm-label">Số tiền (VNĐ) *</label>
                <input type="number" min="0" step="1000"
                  className={`adm-input${formErrors.amount ? ' error' : ''}`}
                  value={form.amount}
                  onChange={(e) => setForm({ ...form, amount: e.target.value })}
                  disabled={saving} placeholder="0" />
                {formErrors.amount && <div className="adm-error-msg">{formErrors.amount}</div>}
              </div>
            </div>
            <div className="adm-modal__footer">
              <button className="adm-btn adm-btn--outline" onClick={() => setModal(false)} disabled={saving}>Hủy</button>
              <button className="adm-btn adm-btn--primary" onClick={handleSave} disabled={saving}>
                {saving ? 'Đang xử lý...' : 'Xác nhận thanh toán'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
