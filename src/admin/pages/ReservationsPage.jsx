// src/admin/pages/ReservationsPage.jsx
// Danh sách đặt bàn, lọc theo trạng thái, duyệt / hủy / gán bàn

import { useState, useEffect, useCallback } from 'react';
import { getReservations, updateReservation } from '../services/reservationsService.js';
import { getTables } from '../services/tablesService.js';
import Spinner from '../components/Spinner.jsx';
import AlertBox from '../components/AlertBox.jsx';
import Pagination from '../components/Pagination.jsx';

const STATUS_LABEL = {
  PENDING:   { label: 'Chờ xác nhận',  cls: 'adm-badge--warn'    },
  CONFIRMED: { label: 'Đã xác nhận',   cls: 'adm-badge--success' },
  CANCELLED: { label: 'Đã hủy',        cls: 'adm-badge--danger'  },
  NO_SHOW:   { label: 'Không đến',     cls: 'adm-badge--muted'   },
  COMPLETED: { label: 'Hoàn thành',    cls: 'adm-badge--accent'  },
};

const STATUS_OPTS = Object.entries(STATUS_LABEL).map(([v, { label }]) => ({ value: v, label }));

const TRANSITIONS = {
  PENDING:   ['CONFIRMED', 'CANCELLED'],
  CONFIRMED: ['COMPLETED', 'NO_SHOW', 'CANCELLED'],
  CANCELLED: [],
  NO_SHOW:   [],
  COMPLETED: [],
};

function fmtDateTime(s) {
  if (!s) return '—';
  return new Date(s).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' });
}

export default function ReservationsPage() {
  const [data,       setData]       = useState({ items: [], meta: {} });
  const [tables,     setTables]     = useState([]);
  const [loading,    setLoading]    = useState(true);
  const [error,      setError]      = useState('');
  const [page,       setPage]       = useState(1);
  const [filterStatus, setFilter]   = useState('');

  // Detail modal
  const [selected, setSelected]   = useState(null);
  const [updating, setUpdating]   = useState(false);
  const [upError,  setUpError]    = useState('');
  const [newStatus, setNewStatus] = useState('');
  const [tableId,   setTableId]   = useState('');

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const [res, tbls] = await Promise.all([
        getReservations({ page, pageSize: 15, ...(filterStatus ? { status: filterStatus } : {}) }),
        getTables(),
      ]);
      setData(res);
      setTables(Array.isArray(tbls) ? tbls : []);
    } catch (e) {
      setError(e.response?.data?.error?.message || e.message);
    } finally { setLoading(false); }
  }, [page, filterStatus]);

  useEffect(() => { load(); }, [load]);

  function openDetail(r) {
    setSelected(r);
    setNewStatus('');
    setTableId(r.table_id ? String(r.table_id) : '');
    setUpError('');
  }

  async function handleUpdate() {
    if (!newStatus && !tableId) return;
    setUpdating(true); setUpError('');
    try {
      const patch = {};
      if (newStatus) patch.status = newStatus;
      if (tableId)   patch.table_id = Number(tableId);
      await updateReservation(selected.id, patch);
      setSelected(null);
      load();
    } catch (e) {
      setUpError(e.response?.data?.error?.message || e.message);
    } finally { setUpdating(false); }
  }

  const allowedNext = selected ? TRANSITIONS[selected.status] || [] : [];
  const availTables = tables.filter((t) => ['AVAILABLE', 'RESERVED'].includes(t.status));

  return (
    <div>
      {error && <AlertBox type="error">{error}</AlertBox>}

      <div className="adm-card">
        {/* Toolbar */}
        <div className="adm-card__header">
          <span className="adm-card__title">Đặt bàn ({data.meta?.total ?? 0})</span>
          <select className="adm-select" style={{ maxWidth: 180 }}
            value={filterStatus} onChange={(e) => { setFilter(e.target.value); setPage(1); }}>
            <option value="">Tất cả trạng thái</option>
            {STATUS_OPTS.map(({ value, label }) => (
              <option key={value} value={value}>{label}</option>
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
                    <th>Khách hàng</th>
                    <th>Điện thoại</th>
                    <th>Thời gian đặt</th>
                    <th style={{ textAlign: 'center' }}>Khách</th>
                    <th>Bàn</th>
                    <th>Trạng thái</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.length === 0 ? (
                    <tr><td colSpan={8} style={{ textAlign: 'center', padding: 32, color: 'var(--adm-text-muted)' }}>Không có đặt bàn nào</td></tr>
                  ) : data.items.map((r) => {
                    const s = STATUS_LABEL[r.status] || { label: r.status, cls: 'adm-badge--muted' };
                    return (
                      <tr key={r.id}>
                        <td className="adm-text-muted">#{r.id}</td>
                        <td style={{ fontWeight: 500 }}>{r.full_name || r.customer_name || '—'}</td>
                        <td>{r.phone || '—'}</td>
                        <td style={{ whiteSpace: 'nowrap' }}>{fmtDateTime(r.reserved_at)}</td>
                        <td style={{ textAlign: 'center' }}>{r.guests}</td>
                        <td>{r.table_code || <span className="adm-text-muted">Chưa gán</span>}</td>
                        <td><span className={`adm-badge ${s.cls}`}>{s.label}</span></td>
                        <td>
                          <button className="adm-btn adm-btn--outline adm-btn--sm" onClick={() => openDetail(r)}>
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

      {/* Detail / update modal */}
      {selected && (
        <div className="adm-modal-backdrop">
          <div className="adm-modal" style={{ maxWidth: 500 }}>
            <div className="adm-modal__header">
              <span className="adm-modal__title">Đặt bàn #{selected.id}</span>
              <button className="adm-modal__close" onClick={() => setSelected(null)}>×</button>
            </div>
            <div className="adm-modal__body">
              {upError && <AlertBox type="error">{upError}</AlertBox>}

              {/* Info */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px 16px', marginBottom: 20, fontSize: 13 }}>
                {[
                  ['Khách hàng', selected.full_name || selected.customer_name],
                  ['Điện thoại', selected.phone],
                  ['Email',      selected.email],
                  ['Thời gian',  fmtDateTime(selected.reserved_at)],
                  ['Số khách',   selected.guests],
                  ['Ghi chú',    selected.note || '—'],
                ].map(([k, v]) => (
                  <div key={k}>
                    <div style={{ color: 'var(--adm-text-muted)', fontSize: 11, fontWeight: 600 }}>{k}</div>
                    <div>{v || '—'}</div>
                  </div>
                ))}
              </div>

              {/* Current status badge */}
              <div className="adm-mb-4">
                <span className="adm-label" style={{ display: 'inline' }}>Trạng thái hiện tại: </span>
                <span className={`adm-badge ${STATUS_LABEL[selected.status]?.cls}`}>
                  {STATUS_LABEL[selected.status]?.label}
                </span>
              </div>

              {allowedNext.length > 0 && (
                <div className="adm-form-group">
                  <label className="adm-label">Chuyển sang trạng thái</label>
                  <select className="adm-select" value={newStatus} onChange={(e) => setNewStatus(e.target.value)} disabled={updating}>
                    <option value="">— Giữ nguyên —</option>
                    {allowedNext.map((s) => (
                      <option key={s} value={s}>{STATUS_LABEL[s]?.label || s}</option>
                    ))}
                  </select>
                </div>
              )}

              <div className="adm-form-group">
                <label className="adm-label">Gán bàn</label>
                <select className="adm-select" value={tableId} onChange={(e) => setTableId(e.target.value)} disabled={updating}>
                  <option value="">— Chưa gán —</option>
                  {availTables.map((t) => (
                    <option key={t.id} value={t.id}>{t.code}{t.area ? ` (${t.area})` : ''} — {t.capacity} chỗ</option>
                  ))}
                </select>
              </div>
            </div>
            <div className="adm-modal__footer">
              <button className="adm-btn adm-btn--outline" onClick={() => setSelected(null)} disabled={updating}>Đóng</button>
              <button
                className="adm-btn adm-btn--primary"
                onClick={handleUpdate}
                disabled={updating || (!newStatus && !tableId)}
              >
                {updating ? 'Đang lưu...' : 'Lưu thay đổi'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
