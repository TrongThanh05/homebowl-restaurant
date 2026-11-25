// src/admin/pages/OrdersPage.jsx
// Danh sách đơn hàng + modal chi tiết với chuyển trạng thái

import { useState, useEffect, useCallback } from 'react';
import { getOrders, getOrder, updateOrderStatus, updateOrderItemStatus } from '../services/ordersService.js';
import Spinner from '../components/Spinner.jsx';
import AlertBox from '../components/AlertBox.jsx';
import Pagination from '../components/Pagination.jsx';
import { useAuth } from '../../context/useAuth.js';

const ORDER_STATUS = {
  OPEN:      { label: 'Mới mở',       cls: 'adm-badge--info'    },
  SERVING:   { label: 'Đang phục vụ', cls: 'adm-badge--warn'    },
  PAID:      { label: 'Đã thanh toán',cls: 'adm-badge--success' },
  CANCELLED: { label: 'Đã hủy',       cls: 'adm-badge--danger'  },
};

const ITEM_STATUS = {
  NEW:       { label: 'Mới',          cls: 'adm-badge--info'    },
  COOKING:   { label: 'Đang nấu',     cls: 'adm-badge--warn'    },
  READY:     { label: 'Sẵn sàng',     cls: 'adm-badge--accent'  },
  SERVED:    { label: 'Đã phục vụ',   cls: 'adm-badge--success' },
  CANCELLED: { label: 'Đã hủy',       cls: 'adm-badge--muted'   },
};

const ORDER_TRANSITIONS = {
  OPEN:      ['SERVING', 'CANCELLED'],
  SERVING:   ['PAID', 'CANCELLED'],
  PAID:      [],
  CANCELLED: [],
};

const ITEM_TRANSITIONS = {
  NEW:       ['COOKING', 'CANCELLED'],
  COOKING:   ['READY', 'CANCELLED'],
  READY:     ['SERVED'],
  SERVED:    [],
  CANCELLED: [],
};

function fmtVND(n) {
  return new Intl.NumberFormat('vi-VN').format(n) + 'đ';
}
function fmtDT(s) {
  if (!s) return '—';
  return new Date(s).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' });
}

export default function OrdersPage() {
  const { user } = useAuth();
  const [data,     setData]     = useState({ items: [], meta: {} });
  const [loading,  setLoading]  = useState(true);
  const [error,    setError]    = useState('');
  const [page,     setPage]     = useState(1);
  const [filterStatus, setFilter] = useState('');

  // Detail
  const [detail,   setDetail]   = useState(null);  // full order object
  const [detLoading, setDetLoad]= useState(false);
  const [detError, setDetErr]   = useState('');
  const [updating, setUpdating] = useState(false);

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const res = await getOrders({ page, pageSize: 15, ...(filterStatus ? { status: filterStatus } : {}) });
      setData(res);
    } catch (e) {
      setError(e.response?.data?.error?.message || e.message);
    } finally { setLoading(false); }
  }, [page, filterStatus]);

  useEffect(() => { load(); }, [load]);

  async function openDetail(id) {
    setDetLoad(true); setDetErr(''); setDetail(null);
    // open modal with spinner first
    setDetail({ id, _loading: true });
    try {
      const d = await getOrder(id);
      setDetail(d);
    } catch (e) {
      setDetErr(e.response?.data?.error?.message || e.message);
      setDetail({ id, _error: true });
    } finally { setDetLoad(false); }
  }

  async function handleOrderStatus(status) {
    setUpdating(true); setDetErr('');
    try {
      await updateOrderStatus(detail.id, status);
      const updated = await getOrder(detail.id);
      setDetail(updated);
      load();
    } catch (e) {
      setDetErr(e.response?.data?.error?.message || e.message);
    } finally { setUpdating(false); }
  }

  async function handleItemStatus(itemId, status) {
    setUpdating(true); setDetErr('');
    try {
      await updateOrderItemStatus(detail.id, itemId, status);
      const updated = await getOrder(detail.id);
      setDetail(updated);
    } catch (e) {
      setDetErr(e.response?.data?.error?.message || e.message);
    } finally { setUpdating(false); }
  }

  const isManagerAdmin = ['MANAGER', 'ADMIN'].includes(user?.roleName);
  const allowedOrderNext = detail?._loading || detail?._error
    ? []
    : (ORDER_TRANSITIONS[detail?.status] || []).filter((s) => {
        if (detail?.status === 'SERVING' && s === 'CANCELLED') return isManagerAdmin;
        return true;
      });

  return (
    <div>
      {error && <AlertBox type="error">{error}</AlertBox>}

      <div className="adm-card">
        <div className="adm-card__header">
          <span className="adm-card__title">Đơn hàng ({data.meta?.total ?? 0})</span>
          <select className="adm-select" style={{ maxWidth: 200 }}
            value={filterStatus} onChange={(e) => { setFilter(e.target.value); setPage(1); }}>
            <option value="">Tất cả trạng thái</option>
            {Object.entries(ORDER_STATUS).map(([v, { label }]) => (
              <option key={v} value={v}>{label}</option>
            ))}
          </select>
        </div>

        {loading ? <Spinner /> : (
          <>
            <div className="adm-table-wrap">
              <table className="adm-table">
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>Bàn</th>
                    <th>Nhân viên</th>
                    <th>Thời gian mở</th>
                    <th>Trạng thái</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.length === 0 ? (
                    <tr><td colSpan={6} style={{ textAlign: 'center', padding: 32, color: 'var(--adm-text-muted)' }}>Không có đơn nào</td></tr>
                  ) : data.items.map((o) => {
                    const s = ORDER_STATUS[o.status] || { label: o.status, cls: 'adm-badge--muted' };
                    return (
                      <tr key={o.id}>
                        <td className="adm-text-muted">#{o.id}</td>
                        <td style={{ fontWeight: 600 }}>{o.table_code || o.table_id}</td>
                        <td>{o.employee_name || <span className="adm-text-muted">—</span>}</td>
                        <td style={{ whiteSpace: 'nowrap' }}>{fmtDT(o.created_at)}</td>
                        <td><span className={`adm-badge ${s.cls}`}>{s.label}</span></td>
                        <td>
                          <button className="adm-btn adm-btn--outline adm-btn--sm" onClick={() => openDetail(o.id)}>
                            Chi tiết
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <Pagination page={page} total={data.meta?.total ?? 0} pageSize={15} onChange={setPage} />
          </>
        )}
      </div>

      {/* Detail modal */}
      {detail && (
        <div className="adm-modal-backdrop">
          <div className="adm-modal" style={{ maxWidth: 640, width: '100%' }}>
            <div className="adm-modal__header">
              <span className="adm-modal__title">Đơn #{detail.id}</span>
              <button className="adm-modal__close" onClick={() => setDetail(null)}>×</button>
            </div>
            <div className="adm-modal__body">
              {detError  && <AlertBox type="error">{detError}</AlertBox>}
              {detail._loading && <Spinner text="Đang tải chi tiết..." />}

              {!detail._loading && !detail._error && (
                <>
                  {/* Order info */}
                  <div style={{ display: 'flex', gap: 24, flexWrap: 'wrap', marginBottom: 16, fontSize: 13 }}>
                    <div><span className="adm-text-muted">Bàn: </span><strong>{detail.table_code || detail.table_id}</strong></div>
                    <div><span className="adm-text-muted">Nhân viên: </span>{detail.employee_name || '—'}</div>
                    <div><span className="adm-text-muted">Mở lúc: </span>{fmtDT(detail.created_at)}</div>
                    <div>
                      <span className="adm-text-muted">Trạng thái: </span>
                      <span className={`adm-badge ${ORDER_STATUS[detail.status]?.cls}`}>
                        {ORDER_STATUS[detail.status]?.label}
                      </span>
                    </div>
                  </div>

                  {/* Items table */}
                  <div className="adm-table-wrap adm-mb-4" style={{ border: '1px solid var(--adm-border)', borderRadius: 6 }}>
                    <table className="adm-table">
                      <thead>
                        <tr>
                          <th>Món ăn</th>
                          <th style={{ textAlign: 'center' }}>SL</th>
                          <th style={{ textAlign: 'right' }}>Đơn giá</th>
                          <th style={{ textAlign: 'right' }}>Thành tiền</th>
                          <th>Trạng thái</th>
                          {!['PAID','CANCELLED'].includes(detail.status) && <th></th>}
                        </tr>
                      </thead>
                      <tbody>
                        {(detail.items || detail.order_items || []).map((item) => {
                          const is = ITEM_STATUS[item.status] || { label: item.status, cls: 'adm-badge--muted' };
                          const nextItemStatus = ITEM_TRANSITIONS[item.status] || [];
                          return (
                            <tr key={item.id}>
                              <td>{item.name || item.menu_item_name}</td>
                              <td style={{ textAlign: 'center' }}>{item.quantity}</td>
                              <td style={{ textAlign: 'right' }}>{fmtVND(item.unit_price)}</td>
                              <td style={{ textAlign: 'right', fontWeight: 600 }}>{fmtVND(item.quantity * item.unit_price)}</td>
                              <td><span className={`adm-badge ${is.cls}`}>{is.label}</span></td>
                              {!['PAID','CANCELLED'].includes(detail.status) && (
                                <td>
                                  {nextItemStatus.length > 0 && (
                                    <select
                                      className="adm-select adm-btn--sm"
                                      style={{ fontSize: 11, padding: '3px 6px', width: 'auto' }}
                                      value=""
                                      disabled={updating}
                                      onChange={(e) => e.target.value && handleItemStatus(item.id, e.target.value)}
                                    >
                                      <option value="">—</option>
                                      {nextItemStatus.map((s) => (
                                        <option key={s} value={s}>{ITEM_STATUS[s]?.label || s}</option>
                                      ))}
                                    </select>
                                  )}
                                </td>
                              )}
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  {/* Total */}
                  <div style={{ textAlign: 'right', fontSize: 15, fontWeight: 700, marginBottom: 16 }}>
                    Tổng: {fmtVND(
                      (detail.items || detail.order_items || [])
                        .filter((i) => i.status !== 'CANCELLED')
                        .reduce((s, i) => s + i.quantity * i.unit_price, 0)
                    )}
                  </div>

                  {/* Order status transitions */}
                  {allowedOrderNext.length > 0 && (
                    <div className="adm-flex" style={{ gap: 8, flexWrap: 'wrap' }}>
                      <span className="adm-text-muted" style={{ fontSize: 13 }}>Chuyển trạng thái:</span>
                      {allowedOrderNext.map((s) => (
                        <button
                          key={s}
                          className={`adm-btn adm-btn--sm ${s === 'CANCELLED' ? 'adm-btn--danger' : 'adm-btn--primary'}`}
                          onClick={() => handleOrderStatus(s)}
                          disabled={updating}
                        >
                          {ORDER_STATUS[s]?.label || s}
                        </button>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
            <div className="adm-modal__footer">
              <button className="adm-btn adm-btn--outline" onClick={() => setDetail(null)}>Đóng</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
