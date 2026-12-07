// src/admin/pages/OrderDetailPage.jsx
// Chi tiết đơn hàng: danh sách món, thêm món, đổi trạng thái, tổng tiền từ vw_order_totals & thanh toán

import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../../context/useAuth.js';
import {
  addOrderItem,
  applyOrderDiscount,
  getOrder,
  getOrderTotals,
  transferOrder,
  updateOrderItem,
  updateOrderItemStatus,
  updateOrderStatus,
} from '../services/ordersService.js';
import { getTables } from '../services/tablesService.js';
import { createPayment } from '../services/paymentsService.js';
import { getMenuItems } from '../services/menuService.js';
import { formatDateTime, formatVND } from '../utils/adminFormat.js';
import LoadingSpinner from '../components/LoadingSpinner.jsx';
import AlertBox from '../components/AlertBox.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import EmptyState from '../components/EmptyState.jsx';
import FormModal from '../components/FormModal.jsx';

const ORDER_TRANSITIONS = {
  OPEN: ['SERVING', 'CANCELLED'],
  SERVING: ['PAID', 'CANCELLED'],
  PAID: [],
  CANCELLED: [],
};

const ITEM_TRANSITIONS = {
  NEW: ['COOKING', 'CANCELLED'],
  COOKING: ['READY', 'CANCELLED'],
  READY: ['SERVED'],
  SERVED: [],
  CANCELLED: [],
};

const ITEM_STATUS_LABEL = {
  NEW: 'Mới gọi',
  COOKING: 'Đang nấu',
  READY: 'Sẵn sàng',
  SERVED: 'Đã lên món',
  CANCELLED: 'Hủy món',
};

const ORDER_STATUS_LABEL = {
  OPEN: 'Đang mở',
  SERVING: 'Đang phục vụ',
  PAID: 'Đã thanh toán',
  CANCELLED: 'Hủy đơn',
};

const PAYMENT_METHODS = [
  { value: 'CASH', label: 'Tiền mặt (CASH)' },
  { value: 'CARD', label: 'Thẻ (CARD)' },
  { value: 'TRANSFER', label: 'Chuyển khoản (TRANSFER)' },
  { value: 'E_WALLET', label: 'Ví điện tử (E_WALLET)' },
];

export default function OrderDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [order, setOrder] = useState(null);
  const [totals, setTotals] = useState(null);
  const [menuItems, setMenuItems] = useState([]);
  const [tables, setTables] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [actionSuccess, setActionSuccess] = useState('');
  const [busy, setBusy] = useState(false);

  // Add item form
  const [addForm, setAddForm] = useState({ menu_item_id: '', quantity: '1', note: '' });
  const [addErrors, setAddErrors] = useState({});

  // Payment form
  const [payForm, setPayForm] = useState({ method: 'CASH', amount: '' });
  const [payErrors, setPayErrors] = useState({});

  // Discount form
  const [discountForm, setDiscountForm] = useState({ discount_type: 'PERCENT', discount_value: '0' });

  // Edit NEW item modal
  const [editItem, setEditItem] = useState(null);
  const [editItemForm, setEditItemForm] = useState({ quantity: '1', note: '' });

  // Transfer table modal
  const [transferOpen, setTransferOpen] = useState(false);
  const [transferForm, setTransferForm] = useState({ target_table_id: '', merge: false });

  const loadOrderData = useCallback(async (orderId) => {
    const [orderData, totalsData] = await Promise.all([
      getOrder(orderId),
      getOrderTotals(orderId).catch(() => null),
    ]);
    return { orderData, totalsData };
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([
      loadOrderData(id),
      getMenuItems({ pageSize: 100 }).catch(() => ({ items: [] })),
    ])
      .then(([{ orderData, totalsData }, menuRes]) => {
        if (!active) return;
        setOrder(orderData);
        setTotals(totalsData);
        setMenuItems((menuRes?.items || []).filter((m) => m.is_available));
        if (totalsData) {
          const rem = Math.max(0, Number(totalsData.total_amount || 0) - Number(totalsData.paid_amount || 0));
          setPayForm((prev) => ({ ...prev, amount: rem > 0 ? String(rem) : '' }));
        }
        setError('');
      })
      .catch((err) => {
        if (!active) return;
        setError(err.response?.data?.error?.message || err.message || 'Không tải được chi tiết đơn');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id, loadOrderData]);

  async function refresh() {
    setActionError('');
    try {
      const { orderData, totalsData } = await loadOrderData(id);
      setOrder(orderData);
      setTotals(totalsData);
      if (totalsData) {
        const rem = Math.max(0, Number(totalsData.total_amount || 0) - Number(totalsData.paid_amount || 0));
        setPayForm((prev) => ({ ...prev, amount: rem > 0 ? String(rem) : '' }));
      }
    } catch (err) {
      setActionError(err.response?.data?.error?.message || err.message);
    }
  }

  async function handleOrderStatus(nextStatus) {
    setBusy(true);
    setActionError('');
    setActionSuccess('');
    try {
      await updateOrderStatus(order.id, nextStatus);
      await refresh();
      setActionSuccess(`Đã chuyển trạng thái đơn sang ${ORDER_STATUS_LABEL[nextStatus] || nextStatus}`);
    } catch (err) {
      setActionError(err.response?.data?.error?.message || err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleItemStatus(itemId, nextStatus) {
    setBusy(true);
    setActionError('');
    setActionSuccess('');
    try {
      await updateOrderItemStatus(order.id, itemId, nextStatus);
      await refresh();
    } catch (err) {
      setActionError(err.response?.data?.error?.message || err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleAddItem(e) {
    e.preventDefault();
    const errs = {};
    if (!addForm.menu_item_id) errs.menu_item_id = 'Vui lòng chọn món';
    if (!addForm.quantity || Number(addForm.quantity) <= 0) errs.quantity = 'Số lượng phải > 0';
    setAddErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setBusy(true);
    setActionError('');
    setActionSuccess('');
    try {
      await addOrderItem(order.id, {
        menu_item_id: Number(addForm.menu_item_id),
        quantity: Number(addForm.quantity),
        note: addForm.note.trim() || undefined,
      });
      setAddForm({ menu_item_id: '', quantity: '1', note: '' });
      await refresh();
      setActionSuccess('Đã thêm món vào đơn');
    } catch (err) {
      setActionError(err.response?.data?.error?.message || err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveEditItem(e) {
    e.preventDefault();
    if (!editItem) return;
    setBusy(true);
    setActionError('');
    try {
      await updateOrderItem(order.id, editItem.id, {
        quantity: Number(editItemForm.quantity),
        note: editItemForm.note,
      });
      setEditItem(null);
      await refresh();
      setActionSuccess('Đã cập nhật món');
    } catch (err) {
      setActionError(err.response?.data?.error?.message || err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleApplyDiscount(e) {
    e.preventDefault();
    setBusy(true);
    setActionError('');
    try {
      await applyOrderDiscount(order.id, {
        discount_type: discountForm.discount_type,
        discount_value: Number(discountForm.discount_value || 0),
      });
      await refresh();
      setActionSuccess('Đã áp dụng giảm giá');
    } catch (err) {
      setActionError(err.response?.data?.error?.message || err.message);
    } finally {
      setBusy(false);
    }
  }

  async function openTransferModal() {
    setTransferOpen(true);
    setTransferForm({ target_table_id: '', merge: false });
    try {
      const list = await getTables();
      setTables((Array.isArray(list) ? list : []).filter((t) => t.id !== order.table_id && t.status !== 'OUT_OF_SERVICE'));
    } catch {
      setTables([]);
    }
  }

  async function handleTransferSubmit(e) {
    e.preventDefault();
    if (!transferForm.target_table_id) return;
    setBusy(true);
    setActionError('');
    try {
      const res = await transferOrder(order.id, {
        target_table_id: Number(transferForm.target_table_id),
        merge: transferForm.merge,
      });
      setTransferOpen(false);
      if (res?.id && res.id !== order.id) {
        navigate(`/admin/orders/${res.id}`);
      } else {
        await refresh();
        setActionSuccess('Đã chuyển bàn thành công');
      }
    } catch (err) {
      setActionError(err.response?.data?.error?.message || err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handlePaymentSubmit(e) {
    e.preventDefault();
    const errs = {};
    const remaining = totals
      ? Math.max(0, Number(totals.total_amount || 0) - Number(totals.paid_amount || 0))
      : 0;
    if (!payForm.method) errs.method = 'Chọn phương thức';
    if (!payForm.amount || Number(payForm.amount) <= 0) errs.amount = 'Số tiền phải > 0';
    else if (totals && Number(payForm.amount) > remaining + 0.01) {
      errs.amount = `Không thể vượt quá số tiền còn lại (${formatVND(remaining)})`;
    }
    setPayErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setBusy(true);
    setActionError('');
    setActionSuccess('');
    try {
      const idempotencyKey = typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : `pay-${order.id}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
      await createPayment({
        order_id: order.id,
        method: payForm.method,
        amount: Number(payForm.amount),
      }, idempotencyKey);
      await refresh();
      setActionSuccess('Thanh toán thành công');
    } catch (err) {
      setActionError(err.response?.data?.error?.message || err.message);
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <LoadingSpinner />;

  if (error || !order) {
    return (
      <div>
        <AlertBox type="error">{error || 'Không tìm thấy đơn hàng'}</AlertBox>
        <Link to="/admin/orders" className="adm-btn adm-btn--outline">
          <i className="fas fa-arrow-left" aria-hidden="true" /> Quay lại danh sách đơn
        </Link>
      </div>
    );
  }

  const roleName = user?.roleName;
  const isClosed = ['PAID', 'CANCELLED'].includes(order.status);
  const canEditItems = !isClosed && ['ADMIN', 'MANAGER', 'WAITER'].includes(roleName);
  const canPay = order.status === 'SERVING' && ['ADMIN', 'MANAGER', 'CASHIER'].includes(roleName);
  const isManagerAdmin = ['ADMIN', 'MANAGER'].includes(roleName);

  const allowedOrderNext = (ORDER_TRANSITIONS[order.status] || []).filter((s) => {
    if (order.status === 'SERVING' && s === 'CANCELLED') return isManagerAdmin;
    return true;
  });

  // Tổng tiền hiển thị lấy trực tiếp từ backend (vw_order_totals), không tự tính ở frontend
  const backendTotal = totals ? Number(totals.total_amount || 0) : null;
  const backendPaid = totals ? Number(totals.paid_amount || 0) : null;
  const backendRemaining =
    backendTotal !== null && backendPaid !== null
      ? Math.max(0, backendTotal - backendPaid)
      : null;

  return (
    <div>
      <div className="adm-page-header">
        <div className="adm-page-header__left">
          <div className="d-flex align-items-center adm-gap-2 mb-1">
            <Link to="/admin/orders" className="adm-btn adm-btn--outline adm-btn--sm">
              <i className="fas fa-arrow-left" aria-hidden="true" /> Đơn hàng
            </Link>
            <StatusBadge status={order.status} />
          </div>
          <h1 className="adm-page-title">Đơn hàng #{order.id}</h1>
          <p className="adm-page-subtitle">
            Bàn {order.table_code || order.table_id} · Mở lúc {formatDateTime(order.created_at)}
            {order.employee_name ? ` · NV: ${order.employee_name}` : ''}
          </p>
        </div>

        <div className="adm-page-header__actions flex-wrap adm-no-print">
          <button
            type="button"
            className="adm-btn adm-btn--outline adm-btn--sm"
            onClick={() => window.print()}
          >
            <i className="fas fa-print" aria-hidden="true" /> In hóa đơn
          </button>
          {!isClosed && ['ADMIN', 'MANAGER', 'WAITER'].includes(roleName) && (
            <button
              type="button"
              className="adm-btn adm-btn--outline adm-btn--sm"
              onClick={openTransferModal}
              disabled={busy}
            >
              <i className="fas fa-exchange-alt" aria-hidden="true" /> Chuyển bàn
            </button>
          )}
          {allowedOrderNext.map((s) => (
            <button
              key={s}
              type="button"
              className={`adm-btn adm-btn--sm ${s === 'CANCELLED' ? 'adm-btn--danger' : 'adm-btn--primary'}`}
              onClick={() => handleOrderStatus(s)}
              disabled={busy}
            >
              {ORDER_STATUS_LABEL[s] || s}
            </button>
          ))}
        </div>
      </div>

      {actionError && <AlertBox type="error">{actionError}</AlertBox>}
      {actionSuccess && <AlertBox type="success">{actionSuccess}</AlertBox>}

      <div className="row">
        {/* Cột trái: Danh sách món & thêm món */}
        <div className="col-12 col-lg-8 mb-4 mb-lg-0">
          <div className="adm-card mb-4">
            <div className="adm-card__header">
              <span className="adm-card__title">
                Danh sách món ({order.items?.length || 0})
              </span>
              {order.note && (
                <span className="adm-badge adm-badge--muted">
                  <i className="fas fa-sticky-note mr-1" aria-hidden="true" />
                  {order.note}
                </span>
              )}
            </div>

            {!order.items || order.items.length === 0 ? (
              <EmptyState
                icon="fas fa-utensils"
                title="Đơn hàng chưa có món nào"
                hint={canEditItems ? 'Sử dụng khung bên dưới để thêm món vào đơn.' : ''}
              />
            ) : (
              <div className="table-responsive">
                <table className="table adm-table mb-0">
                  <thead>
                    <tr>
                      <th>Món ăn</th>
                      <th className="text-center">SL</th>
                      <th className="text-right">Đơn giá</th>
                      <th>Trạng thái</th>
                      {!isClosed && <th className="text-right">Cập nhật</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {order.items.map((item) => {
                      const nextStatuses = ITEM_TRANSITIONS[item.status] || [];
                      return (
                        <tr key={item.id}>
                          <td>
                            <div className="adm-fw-600">
                              {item.item_name || item.name || `Món #${item.menu_item_id}`}
                            </div>
                            {item.note && (
                              <div className="adm-avatar-chip__sub">Ghi chú: {item.note}</div>
                            )}
                          </td>
                          <td className="text-center adm-fw-600">{item.quantity}</td>
                          <td className="text-right adm-nowrap">{formatVND(item.unit_price)}</td>
                          <td>
                            <StatusBadge status={item.status} />
                          </td>
                          {!isClosed && (
                            <td className="text-right adm-no-print">
                              <div className="d-flex justify-content-end align-items-center adm-gap-2">
                                {item.status === 'NEW' && canEditItems && (
                                  <button
                                    type="button"
                                    className="adm-btn adm-btn--outline adm-btn--sm"
                                    onClick={() => {
                                      setEditItem(item);
                                      setEditItemForm({ quantity: String(item.quantity), note: item.note || '' });
                                    }}
                                    disabled={busy}
                                  >
                                    Sửa
                                  </button>
                                )}
                                {nextStatuses.length > 0 ? (
                                  <select
                                    className="adm-select"
                                    aria-label={`Đổi trạng thái ${item.item_name || 'món'}`}
                                    style={{ width: 130, display: 'inline-block' }}
                                    value=""
                                    disabled={busy}
                                    onChange={(e) =>
                                      e.target.value && handleItemStatus(item.id, e.target.value)
                                    }
                                  >
                                    <option value="">— Chuyển —</option>
                                    {nextStatuses.map((s) => (
                                      <option key={s} value={s}>
                                        {ITEM_STATUS_LABEL[s] || s}
                                      </option>
                                    ))}
                                  </select>
                                ) : (
                                  <span className="adm-text-muted">—</span>
                                )}
                              </div>
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Form thêm món */}
          {canEditItems && (
            <div className="adm-card">
              <div className="adm-card__header">
                <span className="adm-card__title">Thêm món vào đơn</span>
              </div>
              <div className="adm-card__body">
                <form onSubmit={handleAddItem} noValidate>
                  <div className="row">
                    <div className="col-12 col-md-5 mb-3 mb-md-0">
                      <label htmlFor="add-item-select" className="adm-label">
                        Món ăn *
                      </label>
                      <select
                        id="add-item-select"
                        className={`adm-select${addErrors.menu_item_id ? ' error' : ''}`}
                        value={addForm.menu_item_id}
                        onChange={(e) =>
                          setAddForm((f) => ({ ...f, menu_item_id: e.target.value }))
                        }
                        disabled={busy}
                      >
                        <option value="">— Chọn món —</option>
                        {menuItems.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.name} — {formatVND(m.price)}
                          </option>
                        ))}
                      </select>
                      {addErrors.menu_item_id && (
                        <div className="adm-error-msg">{addErrors.menu_item_id}</div>
                      )}
                    </div>

                    <div className="col-6 col-md-2 mb-3 mb-md-0">
                      <label htmlFor="add-item-qty" className="adm-label">
                        Số lượng *
                      </label>
                      <input
                        id="add-item-qty"
                        type="number"
                        min="1"
                        className={`adm-input${addErrors.quantity ? ' error' : ''}`}
                        value={addForm.quantity}
                        onChange={(e) =>
                          setAddForm((f) => ({ ...f, quantity: e.target.value }))
                        }
                        disabled={busy}
                      />
                      {addErrors.quantity && (
                        <div className="adm-error-msg">{addErrors.quantity}</div>
                      )}
                    </div>

                    <div className="col-6 col-md-3 mb-3 mb-md-0">
                      <label htmlFor="add-item-note" className="adm-label">
                        Ghi chú bếp
                      </label>
                      <input
                        id="add-item-note"
                        type="text"
                        className="adm-input"
                        placeholder="Ít cay, không hành..."
                        value={addForm.note}
                        onChange={(e) => setAddForm((f) => ({ ...f, note: e.target.value }))}
                        disabled={busy}
                      />
                    </div>

                    <div className="col-12 col-md-2 d-flex align-items-end">
                      <button
                        type="submit"
                        className="adm-btn adm-btn--primary w-100"
                        disabled={busy}
                      >
                        <i className="fas fa-plus" aria-hidden="true" /> Thêm
                      </button>
                    </div>
                  </div>
                </form>
              </div>
            </div>
          )}
        </div>

        {/* Cột phải: Tổng tiền từ vw_order_totals & Thanh toán */}
        <div className="col-12 col-lg-4">
          <div className="adm-card mb-4">
            <div className="adm-card__header">
              <span className="adm-card__title">Tổng kết thanh toán</span>
            </div>
            <div className="adm-card__body">
              {totals?.subtotal_amount !== undefined && (
                <div className="d-flex justify-content-between mb-2">
                  <span className="adm-text-muted">Tạm tính:</span>
                  <span>{formatVND(totals.subtotal_amount)}</span>
                </div>
              )}
              {Number(totals?.discount_amount || 0) > 0 && (
                <div className="d-flex justify-content-between mb-2">
                  <span className="adm-text-muted">Giảm giá:</span>
                  <span className="text-danger">-{formatVND(totals.discount_amount)}</span>
                </div>
              )}
              {Number(totals?.vat_rate || 0) > 0 && (
                <div className="d-flex justify-content-between mb-2">
                  <span className="adm-text-muted">VAT ({totals.vat_rate}%):</span>
                  <span>{formatVND(totals.vat_amount)}</span>
                </div>
              )}
              <div className="d-flex justify-content-between mb-2">
                <span className="adm-text-muted">Tổng đơn (backend):</span>
                <strong className="adm-fw-700">{formatVND(backendTotal)}</strong>
              </div>
              <div className="d-flex justify-content-between mb-2">
                <span className="adm-text-muted">Đã thanh toán:</span>
                <strong className="text-success">{formatVND(backendPaid)}</strong>
              </div>
              <div className="adm-total-row justify-content-between pt-3">
                <span className="adm-total-row__label">Còn lại:</span>
                <span className="adm-total-row__value">{formatVND(backendRemaining)}</span>
              </div>

              {!isClosed && ['ADMIN', 'MANAGER', 'CASHIER'].includes(roleName) && (
                <form onSubmit={handleApplyDiscount} className="mt-3 pt-3 border-top adm-no-print">
                  <div className="adm-label mb-1">Giảm giá</div>
                  <div className="d-flex adm-gap-2">
                    <select
                      className="adm-select"
                      style={{ width: 95 }}
                      value={discountForm.discount_type}
                      onChange={(e) => setDiscountForm((f) => ({ ...f, discount_type: e.target.value }))}
                      disabled={busy}
                    >
                      <option value="PERCENT">%</option>
                      <option value="AMOUNT">VNĐ</option>
                    </select>
                    <input
                      type="number"
                      min="0"
                      className="adm-input"
                      value={discountForm.discount_value}
                      onChange={(e) => setDiscountForm((f) => ({ ...f, discount_value: e.target.value }))}
                      disabled={busy}
                    />
                    <button type="submit" className="adm-btn adm-btn--outline adm-btn--sm" disabled={busy}>
                      Áp dụng
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>

          {canPay && (
            <div className="adm-card">
              <div className="adm-card__header">
                <span className="adm-card__title">Ghi nhận thanh toán</span>
              </div>
              <div className="adm-card__body">
                <form onSubmit={handlePaymentSubmit} noValidate>
                  <div className="adm-form-group">
                    <label htmlFor="pay-method" className="adm-label">
                      Phương thức *
                    </label>
                    <select
                      id="pay-method"
                      className={`adm-select${payErrors.method ? ' error' : ''}`}
                      value={payForm.method}
                      onChange={(e) => setPayForm((f) => ({ ...f, method: e.target.value }))}
                      disabled={busy}
                    >
                      {PAYMENT_METHODS.map((m) => (
                        <option key={m.value} value={m.value}>
                          {m.label}
                        </option>
                      ))}
                    </select>
                    {payErrors.method && <div className="adm-error-msg">{payErrors.method}</div>}
                  </div>

                  <div className="adm-form-group">
                    <label htmlFor="pay-amount" className="adm-label">
                      Số tiền (VNĐ) *
                    </label>
                    <input
                      id="pay-amount"
                      type="number"
                      min="1"
                      step="1000"
                      className={`adm-input${payErrors.amount ? ' error' : ''}`}
                      value={payForm.amount}
                      onChange={(e) => setPayForm((f) => ({ ...f, amount: e.target.value }))}
                      disabled={busy}
                    />
                    {payErrors.amount && <div className="adm-error-msg">{payErrors.amount}</div>}
                  </div>

                  <button
                    type="submit"
                    className="adm-btn adm-btn--primary w-100"
                    disabled={busy || !backendRemaining}
                  >
                    <i className="fas fa-check-circle" aria-hidden="true" />
                    Xác nhận thanh toán
                  </button>
                </form>
              </div>
            </div>
          )}
        </div>
      </div>

      {editItem && (
        <FormModal
          title={`Sửa món: ${editItem.item_name || ''}`}
          onClose={() => !busy && setEditItem(null)}
          onSubmit={handleSaveEditItem}
          submitLabel="Lưu"
          loading={busy}
          maxWidth={420}
        >
          <div className="adm-form-group">
            <label className="adm-label">Số lượng *</label>
            <input
              type="number"
              min="1"
              className="adm-input"
              value={editItemForm.quantity}
              onChange={(e) => setEditItemForm((f) => ({ ...f, quantity: e.target.value }))}
              disabled={busy}
            />
          </div>
          <div className="adm-form-group mb-0">
            <label className="adm-label">Ghi chú bếp</label>
            <input
              className="adm-input"
              value={editItemForm.note}
              onChange={(e) => setEditItemForm((f) => ({ ...f, note: e.target.value }))}
              disabled={busy}
            />
          </div>
        </FormModal>
      )}

      {transferOpen && (
        <FormModal
          title={`Chuyển bàn cho Đơn #${order.id}`}
          onClose={() => !busy && setTransferOpen(false)}
          onSubmit={handleTransferSubmit}
          submitLabel="Xác nhận chuyển"
          loading={busy}
          maxWidth={440}
        >
          <div className="adm-form-group">
            <label className="adm-label">Bàn đích *</label>
            <select
              className="adm-select"
              value={transferForm.target_table_id}
              onChange={(e) => setTransferForm((f) => ({ ...f, target_table_id: e.target.value }))}
              disabled={busy}
            >
              <option value="">— Chọn bàn —</option>
              {tables.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.code} ({t.status})
                </option>
              ))}
            </select>
          </div>
          <div className="form-check mb-0">
            <input
              id="transfer-merge"
              type="checkbox"
              className="form-check-input"
              checked={transferForm.merge}
              onChange={(e) => setTransferForm((f) => ({ ...f, merge: e.target.checked }))}
              disabled={busy}
            />
            <label htmlFor="transfer-merge" className="form-check-label">
              Gộp món vào đơn đang mở nếu bàn đích đã có khách
            </label>
          </div>
        </FormModal>
      )}
    </div>
  );
}
