// src/admin/pages/OrdersPage.jsx
// Quản lý đơn hàng: lọc theo trạng thái OPEN/SERVING/PAID/CANCELLED, bàn, ngày; tạo đơn & xem chi tiết

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../context/useAuth.js';
import { createOrder, getOrders } from '../services/ordersService.js';
import { getTables } from '../services/tablesService.js';
import { formatDateTime } from '../utils/adminFormat.js';
import DataTable from '../components/DataTable.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import FormModal from '../components/FormModal.jsx';
import AlertBox from '../components/AlertBox.jsx';

const ORDER_TABS = [
  { value: '', label: 'Tất cả' },
  { value: 'OPEN', label: 'Đang mở' },
  { value: 'SERVING', label: 'Đang phục vụ' },
  { value: 'PAID', label: 'Đã thanh toán' },
  { value: 'CANCELLED', label: 'Đã hủy' },
];

const EMPTY_CREATE = { table_id: '', note: '' };

export default function OrdersPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [data, setData] = useState({ items: [], meta: { total: 0 } });
  const [tables, setTables] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [page, setPage] = useState(1);
  const [filterStatus, setFilterStatus] = useState('');
  const [filterTableId, setFilterTableId] = useState('');
  const [filterDate, setFilterDate] = useState('');
  const [search, setSearch] = useState(() => searchParams.get('search') || '');

  // Create order modal
  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_CREATE);
  const [formErrors, setFormErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const canCreate = ['ADMIN', 'MANAGER', 'WAITER'].includes(user?.roleName);

  const fetchOrders = useCallback(async (targetPage, status, tableId, dateVal, searchVal) => {
    const params = {
      page: targetPage,
      pageSize: 15,
      ...(status ? { status } : {}),
      ...(tableId ? { tableId } : {}),
      ...(dateVal ? { from: dateVal, to: dateVal } : {}),
      ...(searchVal?.trim() ? { search: searchVal.trim() } : {}),
    };
    return getOrders(params);
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([fetchOrders(page, filterStatus, filterTableId, filterDate, search), getTables()])
      .then(([ordersRes, tablesRes]) => {
        if (!active) return;
        setData(ordersRes || { items: [], meta: { total: 0 } });
        setTables(Array.isArray(tablesRes) ? tablesRes : []);
        setError('');
      })
      .catch((err) => {
        if (!active) return;
        setError(err.response?.data?.error?.message || err.message || 'Không tải được danh sách đơn hàng');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [fetchOrders, page, filterStatus, filterTableId, filterDate, search]);

  async function reloadOrders() {
    setLoading(true);
    setError('');
    try {
      const res = await fetchOrders(page, filterStatus, filterTableId, filterDate, search);
      setData(res || { items: [], meta: { total: 0 } });
    } catch (err) {
      setError(err.response?.data?.error?.message || err.message);
    } finally {
      setLoading(false);
    }
  }

  // Lọc theo ngày & từ khóa tìm kiếm trên trang hiện tại (backend chưa có param date/search)
  const visibleRows = useMemo(() => {
    return (data.items || []).filter((o) => {
      if (filterDate) {
        const orderDate = o.created_at ? new Date(o.created_at).toISOString().slice(0, 10) : '';
        if (orderDate !== filterDate) return false;
      }
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        const hay = `#${o.id} ${o.table_code || ''} ${o.employee_name || ''} ${o.note || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [data.items, filterDate, search]);

  function openCreateModal() {
    setForm(EMPTY_CREATE);
    setFormErrors({});
    setFormError('');
    setCreateOpen(true);
  }

  async function handleCreateSubmit(e) {
    e.preventDefault();
    const errs = {};
    if (!form.table_id) errs.table_id = 'Vui lòng chọn bàn';
    setFormErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setSaving(true);
    setFormError('');
    try {
      const created = await createOrder({
        table_id: Number(form.table_id),
        note: form.note.trim() || undefined,
      });
      setCreateOpen(false);
      if (created?.id) {
        navigate(`/admin/orders/${created.id}`);
      } else {
        reloadOrders();
      }
    } catch (err) {
      setFormError(err.response?.data?.error?.message || err.message);
    } finally {
      setSaving(false);
    }
  }

  const columns = [
    {
      key: 'id',
      label: 'Mã đơn',
      sortable: true,
      render: (o) => <span className="adm-fw-700 adm-text-accent">#{o.id}</span>,
    },
    {
      key: 'table_code',
      label: 'Bàn',
      sortable: true,
      sortValue: (o) => o.table_code || o.table_id,
      render: (o) => <span className="adm-fw-600">{o.table_code || `Bàn #${o.table_id}`}</span>,
    },
    {
      key: 'employee_name',
      label: 'Nhân viên',
      sortable: true,
      render: (o) => o.employee_name || <span className="adm-text-muted">—</span>,
    },
    {
      key: 'created_at',
      label: 'Thời gian mở',
      sortable: true,
      render: (o) => <span className="adm-nowrap">{formatDateTime(o.created_at)}</span>,
    },
    {
      key: 'status',
      label: 'Trạng thái',
      sortable: true,
      render: (o) => <StatusBadge status={o.status} />,
    },
    {
      key: 'actions',
      label: 'Thao tác',
      align: 'right',
      searchable: false,
      render: (o) => (
        <button
          type="button"
          className="adm-btn adm-btn--outline adm-btn--sm"
          onClick={(e) => {
            e.stopPropagation();
            navigate(`/admin/orders/${o.id}`);
          }}
        >
          <i className="fas fa-eye" aria-hidden="true" /> Chi tiết
        </button>
      ),
    },
  ];

  return (
    <div>
      <div className="adm-page-header">
        <div className="adm-page-header__left">
          <h1 className="adm-page-title">Đơn hàng</h1>
          <p className="adm-page-subtitle">
            Theo dõi đơn theo bàn, thêm món, cập nhật trạng thái và thanh toán
          </p>
        </div>
        <div className="adm-page-header__actions">
          <button
            type="button"
            className="adm-btn adm-btn--outline adm-btn--sm"
            onClick={reloadOrders}
            disabled={loading}
          >
            <i className={`fas fa-sync-alt${loading ? ' fa-spin' : ''}`} aria-hidden="true" />
            Làm mới
          </button>
          {canCreate && (
            <button
              type="button"
              className="adm-btn adm-btn--primary"
              onClick={openCreateModal}
            >
              <i className="fas fa-plus" aria-hidden="true" /> Tạo đơn
            </button>
          )}
        </div>
      </div>

      <DataTable
        columns={columns}
        rows={visibleRows}
        loading={loading}
        error={error}
        filterTabs={ORDER_TABS}
        activeTab={filterStatus}
        onTabChange={(val) => {
          setLoading(true);
          setFilterStatus(val);
          setPage(1);
        }}
        searchable
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Tìm mã đơn, bàn, nhân viên..."
        toolbarExtra={
          <div className="d-flex align-items-center flex-wrap adm-gap-2">
            <select
              className="adm-select"
              style={{ width: 150 }}
              aria-label="Lọc theo bàn"
              value={filterTableId}
              onChange={(e) => {
                setLoading(true);
                setFilterTableId(e.target.value);
                setPage(1);
              }}
            >
              <option value="">Tất cả bàn</option>
              {tables.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.code} {t.area ? `(${t.area})` : ''}
                </option>
              ))}
            </select>
            <input
              type="date"
              className="adm-input"
              style={{ width: 155 }}
              aria-label="Lọc theo ngày mở đơn"
              title="Lọc ngày trên trang hiện tại (cần backend để lọc toàn lịch sử)"
              value={filterDate}
              onChange={(e) => setFilterDate(e.target.value)}
            />
          </div>
        }
        page={page}
        pageSize={15}
        total={data.meta?.total ?? 0}
        onPageChange={(nextPage) => {
          setLoading(true);
          setPage(nextPage);
        }}
        onRowClick={(o) => navigate(`/admin/orders/${o.id}`)}
        emptyIcon="fas fa-receipt"
        emptyTitle="Chưa có đơn hàng phù hợp"
        emptyHint="Thử đổi bộ lọc hoặc tạo đơn mới cho bàn đang phục vụ."
      />

      {createOpen && (
        <FormModal
          title="Tạo đơn hàng mới"
          onClose={() => setCreateOpen(false)}
          onSubmit={handleCreateSubmit}
          submitLabel="Tạo đơn"
          loading={saving}
          maxWidth={440}
        >
          {formError && <AlertBox type="error">{formError}</AlertBox>}

          <div className="adm-form-group">
            <label htmlFor="order-table-id" className="adm-label">
              Chọn bàn *
            </label>
            <select
              id="order-table-id"
              className={`adm-select${formErrors.table_id ? ' error' : ''}`}
              value={form.table_id}
              onChange={(e) => setForm((f) => ({ ...f, table_id: e.target.value }))}
              disabled={saving}
            >
              <option value="">— Chọn bàn phục vụ —</option>
              {tables
                .filter((t) => t.status !== 'OUT_OF_SERVICE')
                .map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.code} {t.area ? `(${t.area})` : ''} — {t.capacity} chỗ ({t.status})
                  </option>
                ))}
            </select>
            {formErrors.table_id && <div className="adm-error-msg">{formErrors.table_id}</div>}
          </div>

          <div className="adm-form-group mb-0">
            <label htmlFor="order-note" className="adm-label">
              Ghi chú đơn
            </label>
            <textarea
              id="order-note"
              className="adm-textarea"
              rows={3}
              placeholder="Yêu cầu riêng của khách..."
              value={form.note}
              onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))}
              disabled={saving}
            />
          </div>
        </FormModal>
      )}
    </div>
  );
}
