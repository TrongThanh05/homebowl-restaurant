// src/admin/pages/ReservationsPage.jsx
// Quản lý đặt bàn: lọc theo trạng thái/ngày, xác nhận, gán bàn, hủy, no-show, hoàn tất

import { useCallback, useEffect, useMemo, useState } from 'react';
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
  { value: 'COMPLETED', label: 'Hoàn tất' },
  { value: 'NO_SHOW', label: 'Không đến' },
  { value: 'CANCELLED', label: 'Đã hủy' },
];

const TRANSITIONS = {
  PENDING: ['CONFIRMED', 'CANCELLED'],
  CONFIRMED: ['COMPLETED', 'NO_SHOW', 'CANCELLED'],
  CANCELLED: [],
  NO_SHOW: [],
  COMPLETED: [],
};

const STATUS_OPTION_LABEL = {
  CONFIRMED: 'Xác nhận (CONFIRMED)',
  COMPLETED: 'Hoàn tất (COMPLETED)',
  NO_SHOW: 'Không đến (NO_SHOW)',
  CANCELLED: 'Hủy đặt bàn (CANCELLED)',
};

export default function ReservationsPage() {
  const [data, setData] = useState({ items: [], meta: { total: 0 } });
  const [tables, setTables] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [page, setPage] = useState(1);
  const [filterStatus, setFilterStatus] = useState('');
  const [filterDate, setFilterDate] = useState('');
  const [search, setSearch] = useState('');

  // Modal xử lý đặt bàn
  const [selected, setSelected] = useState(null);
  const [newStatus, setNewStatus] = useState('');
  const [tableId, setTableId] = useState('');
  const [saving, setSaving] = useState(false);
  const [upError, setUpError] = useState('');

  // Walk-in / Admin create modal
  const [walkInOpen, setWalkInOpen] = useState(false);
  const [walkInForm, setWalkInForm] = useState({
    full_name: '', phone: '', email: '', guests: '2', table_id: '', note: '',
  });
  const [walkInSaving, setWalkInSaving] = useState(false);
  const [walkInError, setWalkInError] = useState('');

  const fetchList = useCallback(async (targetPage, status, dateVal, searchVal) => {
    return getReservations({
      page: targetPage,
      pageSize: 15,
      ...(status ? { status } : {}),
      ...(dateVal ? { from: dateVal, to: dateVal } : {}),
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

  const visibleRows = useMemo(() => {
    return (data.items || []).filter((r) => {
      if (filterDate) {
        const d = r.reserved_at ? new Date(r.reserved_at).toISOString().slice(0, 10) : '';
        if (d !== filterDate) return false;
      }
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        const hay = `${r.customer_name || r.full_name || ''} ${r.customer_phone || r.phone || ''} ${r.table_code || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [data.items, filterDate, search]);

  function openDetail(r) {
    setSelected(r);
    setNewStatus('');
    setTableId(r.table_id ? String(r.table_id) : '');
    setUpError('');
  }

  async function handleSave(e) {
    e.preventDefault();
    if (!selected) return;
    if (!newStatus && tableId === String(selected.table_id || '')) {
      setUpError('Vui lòng chọn trạng thái mới hoặc bàn để cập nhật');
      return;
    }

    setSaving(true);
    setUpError('');
    try {
      const patch = {};
      if (newStatus) patch.status = newStatus;
      if (tableId) patch.table_id = Number(tableId);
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
        ...(walkInForm.table_id ? { table_id: Number(walkInForm.table_id) } : {}),
        ...(walkInForm.note.trim() ? { note: walkInForm.note.trim() } : {}),
      });
      setWalkInOpen(false);
      setWalkInForm({ full_name: '', phone: '', email: '', guests: '2', table_id: '', note: '' });
      reload();
    } catch (err) {
      setWalkInError(err.response?.data?.error?.message || err.message);
    } finally {
      setWalkInSaving(false);
    }
  }

  const allowedNext = selected ? TRANSITIONS[selected.status] || [] : [];
  const assignableTables = tables.filter((t) => t.status !== 'OUT_OF_SERVICE');

  const columns = [
    {
      key: 'id',
      label: 'Mã',
      sortable: true,
      render: (r) => <span className="adm-fw-700 adm-text-accent">#{r.id}</span>,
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
        <button
          type="button"
          className="adm-btn adm-btn--outline adm-btn--sm"
          onClick={(e) => {
            e.stopPropagation();
            openDetail(r);
          }}
        >
          <i className="fas fa-sliders-h" aria-hidden="true" /> Xử lý
        </button>
      ),
    },
  ];

  return (
    <div>
      <div className="adm-page-header">
        <div className="adm-page-header__left">
          <h1 className="adm-page-title">Đặt bàn</h1>
          <p className="adm-page-subtitle">
            Xác nhận đặt bàn, gán bàn trống và theo dõi trạng thái khách đến
          </p>
        </div>
        <div className="adm-page-header__actions">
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
        onSearchChange={setSearch}
        searchPlaceholder="Tìm khách, SĐT, bàn..."
        toolbarExtra={
          <input
            type="date"
            className="adm-input"
            style={{ width: 160 }}
            aria-label="Lọc theo ngày đặt bàn"
            title="Lọc ngày trên trang hiện tại (lọc SQL theo ngày: cần backend)"
            value={filterDate}
            onChange={(e) => setFilterDate(e.target.value)}
          />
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
          title={`Xử lý đặt bàn #${selected.id}`}
          onClose={() => setSelected(null)}
          onSubmit={handleSave}
          submitLabel="Lưu thay đổi"
          loading={saving}
          maxWidth={500}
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
              <div className="adm-info-item__label">Điện thoại</div>
              <div className="adm-info-item__value">
                {selected.customer_phone || selected.phone || '—'}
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

          {selected.note && (
            <div className="adm-alert adm-alert--info mb-3">
              <span>
                <strong>Ghi chú:</strong> {selected.note}
              </span>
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

          <div className="adm-form-group mb-0">
            <label htmlFor="resv-table-id" className="adm-label">
              Gán bàn phục vụ
            </label>
            <select
              id="resv-table-id"
              className="adm-select"
              value={tableId}
              onChange={(e) => setTableId(e.target.value)}
              disabled={saving}
            >
              <option value="">— Chưa gán bàn —</option>
              {assignableTables.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.code} {t.area ? `(${t.area})` : ''} — {t.capacity} chỗ ({t.status})
                </option>
              ))}
            </select>
          </div>
          {selected && selected.status !== 'CANCELLED' && (
            <div />
          )}
        </FormModal>
      )}

      {walkInOpen && (
        <FormModal
          title="Tạo đặt bàn / Khách Walk-in"
          onClose={() => !walkInSaving && setWalkInOpen(false)}
          onSubmit={handleWalkInSubmit}
          submitLabel="Tạo đặt bàn"
          loading={walkInSaving}
          maxWidth={500}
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
          <div className="row">
            <div className="col-6 adm-form-group">
              <label className="adm-label">Email</label>
              <input
                type="email"
                className="adm-input"
                value={walkInForm.email}
                onChange={(e) => setWalkInForm((f) => ({ ...f, email: e.target.value }))}
                disabled={walkInSaving}
              />
            </div>
            <div className="col-6 adm-form-group">
              <label className="adm-label">Gán bàn ngay</label>
              <select
                className="adm-select"
                value={walkInForm.table_id}
                onChange={(e) => setWalkInForm((f) => ({ ...f, table_id: e.target.value }))}
                disabled={walkInSaving}
              >
                <option value="">— Chưa gán —</option>
                {assignableTables.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.code} ({t.capacity} chỗ)
                  </option>
                ))}
              </select>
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
