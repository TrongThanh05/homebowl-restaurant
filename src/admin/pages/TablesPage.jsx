// src/admin/pages/TablesPage.jsx
// Sơ đồ bàn (lưới thẻ theo khu vực + danh sách), bấm bàn để xem/tạo đơn hoặc đổi trạng thái

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/useAuth.js';
import {
  createTable,
  getTables,
  updateTable,
  updateTableStatus,
} from '../services/tablesService.js';
import { createOrder, getOrders } from '../services/ordersService.js';
import StatCard from '../components/StatCard.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import FormModal from '../components/FormModal.jsx';
import AlertBox from '../components/AlertBox.jsx';
import LoadingSpinner from '../components/LoadingSpinner.jsx';
import EmptyState from '../components/EmptyState.jsx';

const STATUS_META = {
  AVAILABLE: { label: 'Còn trống', variant: 'success', icon: 'fas fa-check-circle' },
  OCCUPIED: { label: 'Đang dùng', variant: 'danger', icon: 'fas fa-utensils' },
  RESERVED: { label: 'Đã đặt', variant: 'warn', icon: 'fas fa-bookmark' },
  OUT_OF_SERVICE: { label: 'Ngưng phục vụ', variant: 'muted', icon: 'fas fa-ban' },
};

const TABLE_TYPE_LABELS = {
  STANDARD: 'Bàn thường',
  VIP: 'Bàn VIP',
  OUTDOOR: 'Ngoài trời',
};

const EMPTY_FORM = { code: '', area: '', capacity: '', table_type: 'STANDARD' };

export default function TablesPage() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [tables, setTables] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [viewMode, setViewMode] = useState('map');
  const [filterStatus, setFilterStatus] = useState('');
  const [filterArea, setFilterArea] = useState('');
  const [search, setSearch] = useState('');

  // CRUD Modal (MANAGER/ADMIN)
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formErrors, setFormErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  // Table action drawer/modal when clicking a table
  const [selectedTable, setSelectedTable] = useState(null);
  const [activeOrder, setActiveOrder] = useState(null);
  const [tableActionLoading, setTableActionLoading] = useState(false);
  const [tableActionError, setTableActionError] = useState('');
  const [nextStatus, setNextStatus] = useState('');

  const canManageTables = ['ADMIN', 'MANAGER'].includes(user?.roleName);
  const canOperateOrder = ['ADMIN', 'MANAGER', 'WAITER'].includes(user?.roleName);

  const reload = useCallback(async () => {
    setError('');
    try {
      const res = await getTables();
      setTables(Array.isArray(res) ? res : []);
    } catch (err) {
      setError(err.response?.data?.error?.message || err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    getTables()
      .then((res) => {
        if (active) {
          setTables(Array.isArray(res) ? res : []);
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
  }, []);

  const areas = useMemo(
    () => [...new Set(tables.map((t) => t.area || 'Khu vực chung'))],
    [tables],
  );

  const filteredTables = useMemo(() => {
    return tables.filter((t) => {
      if (filterStatus && t.status !== filterStatus) return false;
      const areaLabel = t.area || 'Khu vực chung';
      if (filterArea && areaLabel !== filterArea) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        if (!`${t.code} ${areaLabel}`.toLowerCase().includes(q)) return false;
      }
      return true;
    });
  }, [tables, filterStatus, filterArea, search]);

  const groupedByArea = useMemo(() => {
    const groups = new Map();
    for (const t of filteredTables) {
      const areaName = t.area || 'Khu vực chung';
      const list = groups.get(areaName) || [];
      list.push(t);
      groups.set(areaName, list);
    }
    return Array.from(groups.entries());
  }, [filteredTables]);

  async function openTablePanel(table) {
    setSelectedTable(table);
    setNextStatus(table.status);
    setActiveOrder(null);
    setTableActionError('');
    setTableActionLoading(true);

    try {
      const [openRes, servingRes] = await Promise.all([
        getOrders({ tableId: table.id, status: 'OPEN', page: 1, pageSize: 1 }),
        getOrders({ tableId: table.id, status: 'SERVING', page: 1, pageSize: 1 }),
      ]);
      const found = openRes?.items?.[0] || servingRes?.items?.[0] || null;
      setActiveOrder(found);
    } catch {
      setActiveOrder(null);
    } finally {
      setTableActionLoading(false);
    }
  }

  async function handleStatusSubmit(e) {
    e.preventDefault();
    if (!selectedTable || nextStatus === selectedTable.status) return;
    setTableActionLoading(true);
    setTableActionError('');
    try {
      await updateTableStatus(selectedTable.id, nextStatus);
      setSelectedTable(null);
      reload();
    } catch (err) {
      setTableActionError(err.response?.data?.error?.message || err.message);
    } finally {
      setTableActionLoading(false);
    }
  }

  async function handleCreateTableOrder() {
    if (!selectedTable) return;
    setTableActionLoading(true);
    setTableActionError('');
    try {
      const created = await createOrder({ table_id: selectedTable.id });
      setSelectedTable(null);
      if (created?.id) navigate(`/admin/orders/${created.id}`);
      else reload();
    } catch (err) {
      setTableActionError(err.response?.data?.error?.message || err.message);
    } finally {
      setTableActionLoading(false);
    }
  }

  function openCreateModal() {
    setEditing(null);
    setForm(EMPTY_FORM);
    setFormErrors({});
    setFormError('');
    setFormOpen(true);
  }

  function openEditModal(table) {
    setEditing(table);
    setForm({
      code: table.code,
      area: table.area || '',
      capacity: String(table.capacity),
      table_type: table.table_type || 'STANDARD',
    });
    setFormErrors({});
    setFormError('');
    setFormOpen(true);
  }

  async function handleSaveTable(e) {
    e.preventDefault();
    const errs = {};
    if (!form.code.trim()) errs.code = 'Mã bàn là bắt buộc';
    if (!form.capacity || Number(form.capacity) <= 0) errs.capacity = 'Sức chứa phải lớn hơn 0';
    setFormErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setSaving(true);
    setFormError('');
    try {
      const payload = {
        code: form.code.trim(),
        area: form.area.trim() || null,
        capacity: Number(form.capacity),
        table_type: form.table_type || 'STANDARD',
      };
      if (editing) await updateTable(editing.id, payload);
      else await createTable(payload);
      setFormOpen(false);
      reload();
    } catch (err) {
      setFormError(err.response?.data?.error?.message || err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div>
      <div className="adm-page-header">
        <div className="adm-page-header__left">
          <h1 className="adm-page-title">Sơ đồ bàn</h1>
          <p className="adm-page-subtitle">
            Bấm vào bàn để xem đơn đang phục vụ, tạo đơn mới hoặc đổi trạng thái
          </p>
        </div>
        <div className="adm-page-header__actions">
          <div className="adm-lang-switch mr-1" role="group" aria-label="Chế độ xem bàn">
            <button
              type="button"
              className={`adm-lang-btn${viewMode === 'map' ? ' active' : ''}`}
              onClick={() => setViewMode('map')}
            >
              Sơ đồ thẻ
            </button>
            <button
              type="button"
              className={`adm-lang-btn${viewMode === 'list' ? ' active' : ''}`}
              onClick={() => setViewMode('list')}
            >
              Danh sách
            </button>
          </div>
          {canManageTables && (
            <button type="button" className="adm-btn adm-btn--primary" onClick={openCreateModal}>
              <i className="fas fa-plus" aria-hidden="true" /> Thêm bàn
            </button>
          )}
        </div>
      </div>

      {/* Stat cards trạng thái bàn */}
      <div className="row mb-4">
        {Object.entries(STATUS_META).map(([statusKey, meta]) => {
          const count = tables.filter((t) => t.status === statusKey).length;
          return (
            <div key={statusKey} className="col-6 col-xl-3 mb-3 mb-xl-0">
              <StatCard
                label={meta.label}
                value={count}
                icon={meta.icon}
                variant={meta.variant === 'muted' ? 'info' : meta.variant}
                sub={filterStatus === statusKey ? 'Đang lọc theo trạng thái này' : 'Bấm để lọc'}
                onClick={() =>
                  setFilterStatus((prev) => (prev === statusKey ? '' : statusKey))
                }
              />
            </div>
          );
        })}
      </div>

      {error && <AlertBox type="error">{error}</AlertBox>}

      {/* Toolbar tìm kiếm & khu vực */}
      <div className="adm-card mb-4">
        <div className="adm-card__header">
          <span className="adm-card__title">Khu vực & Bộ lọc ({filteredTables.length} bàn)</span>
          <div className="d-flex align-items-center flex-wrap adm-gap-2 ml-auto">
            <div className="adm-search-wrap">
              <i className="fas fa-search adm-search-icon" aria-hidden="true" />
              <input
                type="search"
                className="adm-input adm-input--search"
                placeholder="Tìm mã bàn..."
                aria-label="Tìm mã bàn"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <select
              className="adm-select"
              style={{ width: 170 }}
              aria-label="Lọc theo khu vực"
              value={filterArea}
              onChange={(e) => setFilterArea(e.target.value)}
            >
              <option value="">Tất cả khu vực</option>
              {areas.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {loading ? (
        <LoadingSpinner />
      ) : filteredTables.length === 0 ? (
        <div className="adm-card">
          <EmptyState icon="fas fa-chair" title="Không tìm thấy bàn phù hợp" />
        </div>
      ) : viewMode === 'map' ? (
        <div className="d-flex flex-column adm-gap-3">
          {groupedByArea.map(([areaName, areaTables]) => (
            <div key={areaName} className="adm-card mb-3">
              <div className="adm-card__header">
                <span className="adm-card__title">
                  <i className="fas fa-map-marker-alt mr-2 adm-text-accent" aria-hidden="true" />
                  {areaName}
                </span>
                <span className="adm-text-muted">{areaTables.length} bàn</span>
              </div>
              <div className="adm-card__body">
                <div className="row">
                  {areaTables.map((t) => (
                    <div key={t.id} className="col-6 col-sm-4 col-md-3 col-xl-2 mb-3">
                      <button
                        type="button"
                        className={`adm-table-tile adm-table-tile--${t.status}`}
                        onClick={() => openTablePanel(t)}
                      >
                        <div className="d-flex justify-content-between align-items-center w-100 mb-2">
                          <span className="adm-table-tile__code">{t.code}</span>
                          <span className="adm-avatar-chip__sub">{t.capacity} chỗ</span>
                        </div>
                        <StatusBadge status={t.status} />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="adm-card">
          <div className="table-responsive">
            <table className="table adm-table mb-0">
              <thead>
                <tr>
                  <th>Mã bàn</th>
                  <th>Khu vực</th>
                  <th className="text-center">Sức chứa</th>
                  <th>Trạng thái</th>
                  <th className="text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {filteredTables.map((t) => (
                  <tr key={t.id} className="adm-row-clickable" onClick={() => openTablePanel(t)}>
                    <td className="adm-fw-700">{t.code}</td>
                    <td>{t.area || 'Khu vực chung'}</td>
                    <td className="text-center">{t.capacity} chỗ</td>
                    <td>
                      <StatusBadge status={t.status} />
                    </td>
                    <td className="text-right">
                      {canManageTables && (
                        <button
                          type="button"
                          className="adm-btn adm-btn--outline adm-btn--sm"
                          onClick={(e) => {
                            e.stopPropagation();
                            openEditModal(t);
                          }}
                        >
                          <i className="fas fa-pen" aria-hidden="true" /> Sửa
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal thao tác khi bấm vào bàn */}
      {selectedTable && (
        <FormModal
          title={`Bàn ${selectedTable.code} — ${selectedTable.area || 'Khu vực chung'}`}
          onClose={() => setSelectedTable(null)}
          onSubmit={handleStatusSubmit}
          submitLabel="Cập nhật trạng thái"
          loading={tableActionLoading}
          maxWidth={460}
        >
          {tableActionError && <AlertBox type="error">{tableActionError}</AlertBox>}

          <div className="adm-info-grid mb-3">
            <div>
              <div className="adm-info-item__label">Sức chứa</div>
              <div className="adm-info-item__value">{selectedTable.capacity} khách</div>
            </div>
            <div>
              <div className="adm-info-item__label">Loại bàn</div>
              <div className="adm-info-item__value">{TABLE_TYPE_LABELS[selectedTable.table_type] || 'Bàn thường'}</div>
            </div>
            <div>
              <div className="adm-info-item__label">Trạng thái hiện tại</div>
              <div className="adm-info-item__value">
                <StatusBadge status={selectedTable.status} />
              </div>
            </div>
          </div>

          <div className="adm-alert adm-alert--info mb-3 flex-column">
            {tableActionLoading ? (
              <span>Đang kiểm tra đơn hàng tại bàn...</span>
            ) : activeOrder ? (
              <div className="d-flex justify-content-between align-items-center w-100">
                <span>
                  Đang có đơn <strong>#{activeOrder.id}</strong> ({activeOrder.status})
                </span>
                <button
                  type="button"
                  className="adm-btn adm-btn--primary adm-btn--sm"
                  onClick={() => navigate(`/admin/orders/${activeOrder.id}`)}
                >
                  Mở chi tiết đơn
                </button>
              </div>
            ) : (
              <div className="d-flex justify-content-between align-items-center w-100">
                <span>Chưa có đơn đang mở tại bàn này.</span>
                {canOperateOrder && selectedTable.status !== 'OUT_OF_SERVICE' && (
                  <button
                    type="button"
                    className="adm-btn adm-btn--primary adm-btn--sm"
                    onClick={handleCreateTableOrder}
                    disabled={tableActionLoading}
                  >
                    + Tạo đơn ngay
                  </button>
                )}
              </div>
            )}
          </div>

          {canOperateOrder && (
            <div className="adm-form-group mb-2">
              <label htmlFor="table-status-select" className="adm-label">
                Đổi trạng thái bàn
              </label>
              <select
                id="table-status-select"
                className="adm-select"
                value={nextStatus}
                onChange={(e) => setNextStatus(e.target.value)}
                disabled={tableActionLoading}
              >
                {Object.entries(STATUS_META).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v.label}
                  </option>
                ))}
              </select>
            </div>
          )}

          {canManageTables && (
            <button
              type="button"
              className="adm-btn adm-btn--outline adm-btn--sm mt-1"
              onClick={() => {
                const target = selectedTable;
                setSelectedTable(null);
                openEditModal(target);
              }}
            >
              <i className="fas fa-pen" aria-hidden="true" /> Chỉnh sửa thông tin bàn
            </button>
          )}
        </FormModal>
      )}

      {/* Modal thêm/sửa bàn */}
      {formOpen && (
        <FormModal
          title={editing ? `Cập nhật bàn ${editing.code}` : 'Thêm bàn mới'}
          onClose={() => setFormOpen(false)}
          onSubmit={handleSaveTable}
          submitLabel={editing ? 'Lưu thay đổi' : 'Thêm bàn'}
          loading={saving}
          maxWidth={440}
        >
          {formError && <AlertBox type="error">{formError}</AlertBox>}

          <div className="adm-form-group">
            <label htmlFor="tbl-code" className="adm-label">
              Mã bàn *
            </label>
            <input
              id="tbl-code"
              className={`adm-input${formErrors.code ? ' error' : ''}`}
              value={form.code}
              onChange={(e) => setForm((f) => ({ ...f, code: e.target.value }))}
              placeholder="A01, VIP-1..."
              disabled={saving}
            />
            {formErrors.code && <div className="adm-error-msg">{formErrors.code}</div>}
          </div>

          <div className="adm-form-group">
            <label htmlFor="tbl-area" className="adm-label">
              Khu vực
            </label>
            <input
              id="tbl-area"
              className="adm-input"
              value={form.area}
              onChange={(e) => setForm((f) => ({ ...f, area: e.target.value }))}
              placeholder="Tầng 1, Sân vườn..."
              disabled={saving}
            />
          </div>

          <div className="adm-form-group">
            <label htmlFor="tbl-type" className="adm-label">
              Loại bàn
            </label>
            <select
              id="tbl-type"
              className="adm-select"
              value={form.table_type}
              onChange={(e) => setForm((f) => ({ ...f, table_type: e.target.value }))}
              disabled={saving}
            >
              <option value="STANDARD">Bàn thường</option>
              <option value="VIP">Bàn VIP</option>
              <option value="OUTDOOR">Ngoài trời</option>
            </select>
          </div>

          <div className="adm-form-group mb-0">
            <label htmlFor="tbl-capacity" className="adm-label">
              Sức chứa (người) *
            </label>
            <input
              id="tbl-capacity"
              type="number"
              min="1"
              className={`adm-input${formErrors.capacity ? ' error' : ''}`}
              value={form.capacity}
              onChange={(e) => setForm((f) => ({ ...f, capacity: e.target.value }))}
              disabled={saving}
            />
            {formErrors.capacity && <div className="adm-error-msg">{formErrors.capacity}</div>}
          </div>
        </FormModal>
      )}
    </div>
  );
}
