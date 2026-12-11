// src/admin/pages/ReservationsPage.jsx
// Quản lý đặt bàn: lọc theo trạng thái/ngày, xác nhận, từ chối, hủy, gán nhiều bàn, hoàn tất, không đến

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAuth } from '../../context/useAuth.js';
import { createAdminReservation, getReservations, updateReservation } from '../services/reservationsService.js';
import { getTables } from '../services/tablesService.js';
import { formatDateTime } from '../utils/adminFormat.js';
import DataTable from '../components/DataTable.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import FormModal from '../components/FormModal.jsx';
import AlertBox from '../components/AlertBox.jsx';

const FILTER_TABS = [
  { value: '', label: 'Tất cả' },
  { value: 'PENDING', label: 'Chờ xác nhận' },
  { value: 'CONFIRMED', label: 'Đã xác nhận' },
  { value: 'REJECTED', label: 'Đã từ chối' },
  { value: 'COMPLETED', label: 'Hoàn tất' },
  { value: 'NO_SHOW', label: 'Không đến' },
  { value: 'CANCELLED', label: 'Đã hủy' },
];

const TRANSITIONS = {
  PENDING: ['CONFIRMED', 'REJECTED', 'CANCELLED'],
  CONFIRMED: ['COMPLETED', 'NO_SHOW', 'CANCELLED'],
  REJECTED: [],
  CANCELLED: [],
  NO_SHOW: [],
  COMPLETED: [],
};

const STATUS_ROLE_PERMISSIONS = {
  CONFIRMED: ['MANAGER', 'ADMIN'],
  REJECTED: ['MANAGER', 'ADMIN'],
  CANCELLED: ['MANAGER', 'ADMIN'],
  COMPLETED: ['WAITER', 'MANAGER', 'ADMIN'],
  NO_SHOW: ['WAITER', 'MANAGER', 'ADMIN'],
};

const STATUS_OPTION_LABEL = {
  CONFIRMED: 'Xác nhận (CONFIRMED)',
  REJECTED: 'Từ chối (REJECTED)',
  COMPLETED: 'Hoàn tất (COMPLETED)',
  NO_SHOW: 'Không đến (NO_SHOW)',
  CANCELLED: 'Hủy đặt bàn (CANCELLED)',
};

const TABLE_TYPE_LABELS = {
  STANDARD: 'Thường',
  VIP: 'VIP',
  OUTDOOR: 'Ngoài trời',
};

function extractReservationTableIds(r) {
  if (Array.isArray(r?.table_ids) && r.table_ids.length > 0) {
    return r.table_ids.map(Number);
  }
  if (Array.isArray(r?.tables) && r.tables.length > 0) {
    return r.tables.map((t) => Number(t.id));
  }
  if (r?.table_id) return [Number(r.table_id)];
  return [];
}

export default function ReservationsPage() {
  const { user } = useAuth();
  const roleName = user?.roleName || '';
  const canManageReservations = ['ADMIN', 'MANAGER'].includes(roleName);

  const [data, setData] = useState({ items: [], meta: { total: 0 } });
  const [tables, setTables] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');

  const [page, setPage] = useState(1);
  const [filterStatus, setFilterStatus] = useState('');
  const [filterDate, setFilterDate] = useState('');
  const [search, setSearch] = useState('');

  // Modal xử lý đặt bàn
  const [selected, setSelected] = useState(null);
  const [newStatus, setNewStatus] = useState('');
  const [selectedTableIds, setSelectedTableIds] = useState([]);
  const [rejectionReason, setRejectionReason] = useState('');
  const [saving, setSaving] = useState(false);
  const [upError, setUpError] = useState('');

  // Walk-in / Admin create modal (chỉ MANAGER/ADMIN)
  const [walkInOpen, setWalkInOpen] = useState(false);
  const [walkInForm, setWalkInForm] = useState({
    full_name: '', phone: '', email: '', guests: '2', table_ids: [], note: '',
  });
  const [walkInSaving, setWalkInSaving] = useState(false);
  const [walkInError, setWalkInError] = useState('');

  const fetchList = useCallback(async (targetPage, status, dateVal, searchVal) => {
    return getReservations({
      page: targetPage,
      limit: 15,
      ...(status ? { status } : {}),
      ...(dateVal ? { date: dateVal } : {}),
      ...(searchVal?.trim() ? { search: searchVal.trim() } : {}),
    });
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([fetchList(page, filterStatus, filterDate, search), getTables()])
      .then(([res, tbls]) => {
        if (!active) return;
        setData(res || { items: [], meta: { total: 0 } });
        setTables(Array.isArray(tbls) ? tbls : []);
        setError('');
      })
      .catch((err) => {
        if (!active) return;
        setError(err.response?.data?.error?.message || err.message || 'Không tải được đặt bàn');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [fetchList, page, filterStatus, filterDate, search]);

  async function reload() {
    setLoading(true);
    setError('');
    setActionError('');
    try {
      const [res, tbls] = await Promise.all([fetchList(page, filterStatus, filterDate, search), getTables()]);
      setData(res || { items: [], meta: { total: 0 } });
      setTables(Array.isArray(tbls) ? tbls : []);
    } catch (err) {
      setError(err.response?.data?.error?.message || err.message);
    } finally {
      setLoading(false);
    }
  }

  const visibleRows = useMemo(() => data.items || [], [data.items]);

  function openDetail(r) {
    setSelected(r);
    setNewStatus('');
    setSelectedTableIds(extractReservationTableIds(r));
    setRejectionReason('');
    setUpError('');
  }

  function toggleModalTable(tid) {
    setSelectedTableIds((prev) =>
      prev.includes(tid) ? prev.filter((id) => id !== tid) : [...prev, tid]
    );
  }

  function toggleWalkInTable(tid) {
    setWalkInForm((prev) => {
      const exists = prev.table_ids.includes(tid);
      return {
        ...prev,
        table_ids: exists ? prev.table_ids.filter((id) => id !== tid) : [...prev.table_ids, tid],
      };
    });
  }

  async function handleQuickAction(r, targetStatus) {
    setActionError('');
    try {
      const patch = { status: targetStatus };
      if (targetStatus === 'CONFIRMED') {
        const currentIds = extractReservationTableIds(r);
        if (currentIds.length === 0) {
          openDetail(r);
          setNewStatus('CONFIRMED');
          return;
        }
        patch.table_ids = currentIds;
      }
      await updateReservation(r.id, patch);
      reload();
    } catch (err) {
      setActionError(err.response?.data?.error?.message || err.message);
    }
  }

  async function handleSave(e) {
    e.preventDefault();
    if (!selected) return;

    const currentIds = extractReservationTableIds(selected);
    const tablesChanged =
      selectedTableIds.length !== currentIds.length ||
      selectedTableIds.some((id) => !currentIds.includes(id));

    if (!newStatus && !tablesChanged) {
      setUpError('Vui lòng chọn trạng thái mới hoặc thay đổi bàn để cập nhật');
      return;
    }

    if (newStatus === 'CONFIRMED' && selectedTableIds.length === 0) {
      setUpError('Vui lòng gán ít nhất một bàn trước khi xác nhận đặt bàn');
      return;
    }

    setSaving(true);
    setUpError('');
    try {
      const patch = {};
      if (newStatus) patch.status = newStatus;
      if (canManageReservations && tablesChanged) {
        patch.table_ids = selectedTableIds;
      }
      if (newStatus === 'REJECTED' && rejectionReason.trim()) {
        patch.rejection_reason = rejectionReason.trim();
      }
      await updateReservation(selected.id, patch);
      setSelected(null);
      reload();
    } catch (err) {
      setUpError(err.response?.data?.error?.message || err.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleWalkInSubmit(e) {
    e.preventDefault();
    if (!walkInForm.full_name.trim() || !walkInForm.phone.trim()) {
      setWalkInError('Vui lòng nhập tên khách và số điện thoại');
      return;
    }
    setWalkInSaving(true);
    setWalkInError('');
    try {
      await createAdminReservation({
        full_name: walkInForm.full_name.trim(),
        phone: walkInForm.phone.trim(),
        ...(walkInForm.email.trim() ? { email: walkInForm.email.trim() } : {}),
        guests: Number(walkInForm.guests) || 2,
        ...(walkInForm.table_ids.length > 0 ? { table_ids: walkInForm.table_ids } : {}),
        ...(walkInForm.note.trim() ? { note: walkInForm.note.trim() } : {}),
      });
      setWalkInOpen(false);
      setWalkInForm({ full_name: '', phone: '', email: '', guests: '2', table_ids: [], note: '' });
      reload();
    } catch (err) {
      setWalkInError(err.response?.data?.error?.message || err.message);
    } finally {
      setWalkInSaving(false);
    }
  }

  const allowedNext = useMemo(() => {
    if (!selected) return [];
    const base = TRANSITIONS[selected.status] || [];
    return base.filter((st) => (STATUS_ROLE_PERMISSIONS[st] || []).includes(roleName));
  }, [selected, roleName]);

  const assignableTables = tables.filter((t) => t.status !== 'OUT_OF_SERVICE');
  const selectedTotalCapacity = assignableTables
    .filter((t) => selectedTableIds.includes(t.id))
    .reduce((sum, t) => sum + Number(t.capacity || 0), 0);

  const columns = [
    {
      key: 'reservation_code',
      label: 'Mã đặt bàn',
      sortable: true,
      render: (r) => <span className="adm-fw-700 adm-text-accent">{r.reservation_code || `#${r.id}`}</span>,
    },
    {
      key: 'customer_name',
      label: 'Khách hàng',
      sortable: true,
      render: (r) => {
        const name = r.customer_name || r.full_name || '—';
        return (
          <div className="adm-avatar-chip">
            <div className="adm-avatar" aria-hidden="true">
              {name.charAt(0).toUpperCase()}
            </div>
            <div>
              <div className="adm-fw-600">{name}</div>
              <div className="adm-avatar-chip__sub">{r.customer_phone || r.phone || '—'}</div>
            </div>
          </div>
        );
      },
    },
    {
      key: 'reserved_at',
      label: 'Thời gian đặt',
      sortable: true,
      render: (r) => <span className="adm-nowrap">{formatDateTime(r.reserved_at)}</span>,
    },
    {
      key: 'guests',
      label: 'Số khách',
      align: 'center',
      sortable: true,
      render: (r) => <span className="adm-fw-600">{r.guests}</span>,
    },
    {
      key: 'table_code',
      label: 'Bàn gán',
      render: (r) => r.table_code || <span className="adm-text-muted">Chưa gán</span>,
    },
    {
      key: 'status',
      label: 'Trạng thái',
      sortable: true,
      render: (r) => <StatusBadge status={r.status} />,
    },
    {
      key: 'actions',
      label: 'Thao tác',
      align: 'right',
      searchable: false,
      render: (r) => (
        <div className="d-inline-flex flex-wrap justify-content-end" style={{ gap: '6px' }}>
          {canManageReservations && r.status === 'PENDING' && (
            <>
              <button
                type="button"
                className="adm-btn adm-btn--primary adm-btn--sm"
                onClick={(e) => {
                  e.stopPropagation();
                  handleQuickAction(r, 'CONFIRMED');
                }}
              >
                Xác nhận
              </button>
              <button
                type="button"
                className="adm-btn adm-btn--danger adm-btn--sm"
                onClick={(e) => {
                  e.stopPropagation();
                  openDetail(r);
                  setNewStatus('REJECTED');
                }}
              >
                Từ chối
              </button>
              <button
                type="button"
                className="adm-btn adm-btn--outline adm-btn--sm"
                onClick={(e) => {
                  e.stopPropagation();
                  handleQuickAction(r, 'CANCELLED');
                }}
              >
                Hủy
              </button>
            </>
          )}
          <button
            type="button"
            className="adm-btn adm-btn--outline adm-btn--sm"
            onClick={(e) => {
              e.stopPropagation();
              openDetail(r);
            }}
          >
            <i className="fas fa-sliders-h" aria-hidden="true" /> Chi tiết
          </button>
        </div>
      ),
    },
  ];

  return (
    <div>
      <div className="adm-page-header">
        <div className="adm-page-header__left">
          <h1 className="adm-page-title">Đặt bàn</h1>
          <p className="adm-page-subtitle">
            Xác nhận đặt bàn, từ chối, gán bàn trống và theo dõi trạng thái khách đến
          </p>
        </div>
        <div className="adm-page-header__actions">
          {canManageReservations && (
            <button
              type="button"
              className="adm-btn adm-btn--primary adm-btn--sm"
              onClick={() => {
                setWalkInError('');
                setWalkInOpen(true);
              }}
            >
              <i className="fas fa-plus" aria-hidden="true" /> Đặt bàn / Walk-in
            </button>
          )}
          <button
            type="button"
            className="adm-btn adm-btn--outline adm-btn--sm"
            onClick={reload}
            disabled={loading}
          >
            <i className={`fas fa-sync-alt${loading ? ' fa-spin' : ''}`} aria-hidden="true" />
            Làm mới
          </button>
        </div>
      </div>

      {actionError && <AlertBox type="error">{actionError}</AlertBox>}

      <DataTable
        columns={columns}
        rows={visibleRows}
        loading={loading}
        error={error}
        filterTabs={FILTER_TABS}
        activeTab={filterStatus}
        onTabChange={(val) => {
          setLoading(true);
          setFilterStatus(val);
          setPage(1);
        }}
        searchable
        searchValue={search}
        onSearchChange={(val) => {
          setSearch(val);
          setPage(1);
        }}
        searchPlaceholder="Tìm mã, khách, SĐT..."
        toolbarExtra={
          <div className="d-flex align-items-center" style={{ gap: '6px' }}>
            <input
              type="date"
              className="adm-input"
              style={{ width: 160 }}
              aria-label="Lọc theo ngày đặt bàn"
              value={filterDate}
              onChange={(e) => {
                setLoading(true);
                setFilterDate(e.target.value);
                setPage(1);
              }}
            />
            {filterDate && (
              <button
                type="button"
                className="adm-btn adm-btn--outline adm-btn--sm"
                onClick={() => {
                  setLoading(true);
                  setFilterDate('');
                  setPage(1);
                }}
              >
                Xóa ngày
              </button>
            )}
          </div>
        }
        page={page}
        pageSize={15}
        total={data.meta?.total ?? 0}
        onPageChange={(nextPage) => {
          setLoading(true);
          setPage(nextPage);
        }}
        onRowClick={openDetail}
        emptyIcon="fas fa-calendar-times"
        emptyTitle="Chưa có lịch đặt bàn phù hợp"
      />

      {selected && (
        <FormModal
          title={`Xử lý đặt bàn ${selected.reservation_code || `#${selected.id}`}`}
          onClose={() => setSelected(null)}
          onSubmit={handleSave}
          submitLabel="Lưu thay đổi"
          loading={saving}
          maxWidth={560}
        >
          {upError && <AlertBox type="error">{upError}</AlertBox>}

          <div className="adm-info-grid mb-3">
            <div>
              <div className="adm-info-item__label">Khách hàng</div>
              <div className="adm-info-item__value">
                {selected.customer_name || selected.full_name || '—'}
              </div>
            </div>
            <div>
              <div className="adm-info-item__label">Điện thoại / Email</div>
              <div className="adm-info-item__value">
                {selected.customer_phone || selected.phone || '—'}
                {selected.customer_email ? ` · ${selected.customer_email}` : ''}
              </div>
            </div>
            <div>
              <div className="adm-info-item__label">Thời gian đặt</div>
              <div className="adm-info-item__value">{formatDateTime(selected.reserved_at)}</div>
            </div>
            <div>
              <div className="adm-info-item__label">Số khách & Trạng thái</div>
              <div className="adm-info-item__value d-flex align-items-center adm-gap-2">
                <span>{selected.guests} người</span>
                <StatusBadge status={selected.status} />
              </div>
            </div>
          </div>

          {(selected.promo_code || selected.note) && (
            <div className="adm-alert adm-alert--info mb-3 flex-column align-items-start">
              {selected.promo_code && <div><strong>Mã ưu đãi:</strong> {selected.promo_code}</div>}
              {selected.note && <div><strong>Ghi chú:</strong> {selected.note}</div>}
            </div>
          )}

          {selected.items?.length > 0 && (
            <div className="border rounded p-2 mb-3 bg-light">
              <div className="small font-weight-bold mb-1">Món ăn khách đặt trước</div>
              <ul className="list-unstyled mb-1 small">
                {selected.items.map((item) => (
                  <li key={item.menu_item_id} className="d-flex justify-content-between">
                    <span>{item.name} × {item.quantity}</span>
                    <span className="font-weight-bold">
                      {Number(item.line_total ?? item.unit_price * item.quantity).toLocaleString('vi-VN')} ₫
                    </span>
                  </li>
                ))}
              </ul>
              <div className="d-flex justify-content-between small font-weight-bold border-top pt-1">
                <span>Tổng tạm tính</span>
                <span className="text-danger">{Number(selected.pre_order_total || 0).toLocaleString('vi-VN')} ₫</span>
              </div>
            </div>
          )}

          {allowedNext.length > 0 && (
            <div className="adm-form-group">
              <label htmlFor="resv-next-status" className="adm-label">
                Chuyển trạng thái
              </label>
              <select
                id="resv-next-status"
                className="adm-select"
                value={newStatus}
                onChange={(e) => setNewStatus(e.target.value)}
                disabled={saving}
              >
                <option value="">— Giữ nguyên ({selected.status}) —</option>
                {allowedNext.map((s) => (
                  <option key={s} value={s}>
                    {STATUS_OPTION_LABEL[s] || s}
                  </option>
                ))}
              </select>
            </div>
          )}

          {newStatus === 'REJECTED' && (
            <div className="adm-form-group">
              <label htmlFor="resv-reject-reason" className="adm-label">
                Lý do từ chối (tùy chọn)
              </label>
              <input
                id="resv-reject-reason"
                className="adm-input"
                maxLength={300}
                placeholder="Ví dụ: Hết bàn vào khung giờ này..."
                value={rejectionReason}
                onChange={(e) => setRejectionReason(e.target.value)}
                disabled={saving}
              />
            </div>
          )}

          {canManageReservations && (
            <div className="adm-form-group mb-0">
              <div className="d-flex justify-content-between align-items-center mb-1">
                <label className="adm-label mb-0">Gán bàn phục vụ (chọn một hoặc nhiều bàn)</label>
                <span className={`small font-weight-bold ${selectedTotalCapacity >= selected.guests ? 'text-success' : 'text-danger'}`}>
                  Sức chứa đã chọn: {selectedTotalCapacity}/{selected.guests} chỗ
                </span>
              </div>
              <div className="border rounded p-2" style={{ maxHeight: 180, overflowY: 'auto' }}>
                <div className="row">
                  {assignableTables.map((t) => {
                    const checked = selectedTableIds.includes(t.id);
                    return (
                      <div key={t.id} className="col-6 mb-1">
                        <label className="d-flex align-items-center small mb-0" style={{ cursor: 'pointer', gap: '6px' }}>
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleModalTable(t.id)}
                            disabled={saving}
                          />
                          <span>
                            <strong>{t.code}</strong> ({TABLE_TYPE_LABELS[t.table_type] || 'Thường'}, {t.area || '—'}, {t.capacity} chỗ)
                          </span>
                        </label>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </FormModal>
      )}

      {walkInOpen && canManageReservations && (
        <FormModal
          title="Tạo đặt bàn / Khách Walk-in"
          onClose={() => !walkInSaving && setWalkInOpen(false)}
          onSubmit={handleWalkInSubmit}
          submitLabel="Tạo đặt bàn"
          loading={walkInSaving}
          maxWidth={520}
        >
          {walkInError && <AlertBox type="error">{walkInError}</AlertBox>}
          <div className="adm-form-group">
            <label className="adm-label">Tên khách *</label>
            <input
              className="adm-input"
              value={walkInForm.full_name}
              onChange={(e) => setWalkInForm((f) => ({ ...f, full_name: e.target.value }))}
              disabled={walkInSaving}
              placeholder="Nguyễn Văn A"
            />
          </div>
          <div className="row">
            <div className="col-6 adm-form-group">
              <label className="adm-label">Số điện thoại *</label>
              <input
                className="adm-input"
                value={walkInForm.phone}
                onChange={(e) => setWalkInForm((f) => ({ ...f, phone: e.target.value }))}
                disabled={walkInSaving}
                placeholder="0901234567"
              />
            </div>
            <div className="col-6 adm-form-group">
              <label className="adm-label">Số khách *</label>
              <input
                type="number"
                min="1"
                className="adm-input"
                value={walkInForm.guests}
                onChange={(e) => setWalkInForm((f) => ({ ...f, guests: e.target.value }))}
                disabled={walkInSaving}
              />
            </div>
          </div>
          <div className="adm-form-group">
            <label className="adm-label">Email</label>
            <input
              type="email"
              className="adm-input"
              value={walkInForm.email}
              onChange={(e) => setWalkInForm((f) => ({ ...f, email: e.target.value }))}
              disabled={walkInSaving}
            />
          </div>
          <div className="adm-form-group">
            <label className="adm-label">Gán bàn ngay</label>
            <div className="border rounded p-2" style={{ maxHeight: 140, overflowY: 'auto' }}>
              <div className="row">
                {assignableTables.map((t) => (
                  <div key={t.id} className="col-6 mb-1">
                    <label className="d-flex align-items-center small mb-0" style={{ cursor: 'pointer', gap: '6px' }}>
                      <input
                        type="checkbox"
                        checked={walkInForm.table_ids.includes(t.id)}
                        onChange={() => toggleWalkInTable(t.id)}
                        disabled={walkInSaving}
                      />
                      <span>{t.code} ({t.capacity} chỗ)</span>
                    </label>
                  </div>
                ))}
              </div>
            </div>
          </div>
          <div className="adm-form-group mb-0">
            <label className="adm-label">Ghi chú</label>
            <input
              className="adm-input"
              value={walkInForm.note}
              onChange={(e) => setWalkInForm((f) => ({ ...f, note: e.target.value }))}
              disabled={walkInSaving}
              placeholder="Khách walk-in..."
            />
          </div>
        </FormModal>
      )}
    </div>
  );
}
