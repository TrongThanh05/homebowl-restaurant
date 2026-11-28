// src/admin/pages/KitchenPage.jsx
// Màn hình Bếp (CHEF): bảng Kanban / danh sách order_items theo NEW → COOKING → READY → SERVED

import { useCallback, useEffect, useState } from 'react';
import { getOrder, getOrders, updateOrderItemStatus } from '../services/ordersService.js';
import { formatDateTime } from '../utils/adminFormat.js';
import LoadingSpinner from '../components/LoadingSpinner.jsx';
import AlertBox from '../components/AlertBox.jsx';
import EmptyState from '../components/EmptyState.jsx';
import StatusBadge from '../components/StatusBadge.jsx';

const COLUMNS = [
  { status: 'NEW', title: 'Mới gọi', next: 'COOKING', nextLabel: 'Bắt đầu nấu', accent: 'info' },
  { status: 'COOKING', title: 'Đang nấu', next: 'READY', nextLabel: 'Báo xong món', accent: 'warn' },
  { status: 'READY', title: 'Sẵn sàng', next: 'SERVED', nextLabel: 'Đã lên món', accent: 'accent' },
  { status: 'SERVED', title: 'Đã phục vụ', next: null, nextLabel: '', accent: 'success' },
];

async function fetchKitchenBoardItems() {
  const [openRes, servingRes] = await Promise.all([
    getOrders({ status: 'OPEN', page: 1, pageSize: 20 }),
    getOrders({ status: 'SERVING', page: 1, pageSize: 20 }),
  ]);

  const activeOrders = [...(openRes?.items || []), ...(servingRes?.items || [])];
  if (activeOrders.length === 0) return [];

  const details = await Promise.all(
    activeOrders.map((o) => getOrder(o.id).catch(() => null)),
  );

  const flat = [];
  for (const ord of details) {
    if (!ord || !Array.isArray(ord.items)) continue;
    for (const item of ord.items) {
      if (item.status === 'CANCELLED') continue;
      flat.push({
        ...item,
        order_id: ord.id,
        table_code: ord.table_code || `Bàn #${ord.table_id}`,
        order_created_at: ord.created_at,
      });
    }
  }
  return flat;
}

export default function KitchenPage() {
  const [items, setItems] = useState([]);
  const [viewMode, setViewMode] = useState('kanban');
  const [loading, setLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState(null);
  const [error, setError] = useState('');

  const reload = useCallback(async () => {
    setError('');
    try {
      const next = await fetchKitchenBoardItems();
      setItems(next);
    } catch (err) {
      setError(err.response?.data?.error?.message || err.message || 'Không tải được danh sách bếp');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetchKitchenBoardItems()
      .then((next) => {
        if (active) {
          setItems(next);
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

  async function handleAdvance(item, nextStatus) {
    setUpdatingId(item.id);
    setError('');
    try {
      await updateOrderItemStatus(item.order_id, item.id, nextStatus);
      await reload();
    } catch (err) {
      setError(err.response?.data?.error?.message || err.message);
    } finally {
      setUpdatingId(null);
    }
  }

  return (
    <div>
      <div className="adm-page-header">
        <div className="adm-page-header__left">
          <h1 className="adm-page-title">Điều phối bếp (KDS)</h1>
          <p className="adm-page-subtitle">
            Theo dõi món theo quy trình Mới gọi → Đang nấu → Sẵn sàng → Đã lên món
          </p>
        </div>
        <div className="adm-page-header__actions">
          <div className="adm-lang-switch mr-1" role="group" aria-label="Chế độ hiển thị bếp">
            <button
              type="button"
              className={`adm-lang-btn${viewMode === 'kanban' ? ' active' : ''}`}
              onClick={() => setViewMode('kanban')}
            >
              Kanban
            </button>
            <button
              type="button"
              className={`adm-lang-btn${viewMode === 'list' ? ' active' : ''}`}
              onClick={() => setViewMode('list')}
            >
              Danh sách
            </button>
          </div>
          <button
            type="button"
            className="adm-btn adm-btn--outline adm-btn--sm"
            onClick={() => {
              setLoading(true);
              reload();
            }}
            disabled={loading}
          >
            <i className={`fas fa-sync-alt${loading ? ' fa-spin' : ''}`} aria-hidden="true" />
            Làm mới
          </button>
        </div>
      </div>

      {error && <AlertBox type="error">{error}</AlertBox>}

      {loading ? (
        <LoadingSpinner />
      ) : items.length === 0 ? (
        <div className="adm-card">
          <EmptyState
            icon="fas fa-fire-alt"
            title="Hiện không có món nào cần chế biến"
            hint="Các món từ đơn Đang mở hoặc Đang phục vụ sẽ tự động xuất hiện tại đây."
          />
        </div>
      ) : viewMode === 'kanban' ? (
        <div className="row">
          {COLUMNS.map((col) => {
            const colItems = items.filter((i) => i.status === col.status);
            return (
              <div key={col.status} className="col-12 col-md-6 col-xl-3 mb-4">
                <div className="adm-card h-100">
                  <div className="adm-card__header">
                    <span className="adm-card__title">{col.title}</span>
                    <StatusBadge status={col.status} label={String(colItems.length)} variant={col.accent} />
                  </div>
                  <div className="adm-card__body p-3">
                    {colItems.length === 0 ? (
                      <div className="text-center py-4 adm-text-muted" style={{ fontSize: 12.5 }}>
                        Trống
                      </div>
                    ) : (
                      <div className="d-flex flex-column adm-gap-2">
                        {colItems.map((item) => (
                          <div key={item.id} className="adm-kds-ticket">
                            <div className="d-flex justify-content-between align-items-start mb-1">
                              <span className="adm-fw-700 adm-text-accent">
                                #{item.order_id} · {item.table_code}
                              </span>
                              <span className="adm-badge adm-badge--muted">x{item.quantity}</span>
                            </div>
                            <div className="adm-fw-600 mb-1">
                              {item.item_name || item.name || `Món #${item.menu_item_id}`}
                            </div>
                            {item.note && (
                              <div className="adm-kds-ticket__note mb-2">
                                <i className="fas fa-comment-alt mr-1" aria-hidden="true" />
                                {item.note}
                              </div>
                            )}
                            <div className="d-flex justify-content-between align-items-center mt-2">
                              <span className="adm-avatar-chip__sub">
                                {formatDateTime(item.order_created_at)}
                              </span>
                              {col.next && (
                                <button
                                  type="button"
                                  className="adm-btn adm-btn--primary adm-btn--sm"
                                  disabled={updatingId === item.id}
                                  onClick={() => handleAdvance(item, col.next)}
                                >
                                  {updatingId === item.id ? 'Đang lưu...' : col.nextLabel}
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="adm-card">
          <div className="table-responsive">
            <table className="table adm-table mb-0">
              <thead>
                <tr>
                  <th>Đơn / Bàn</th>
                  <th>Món ăn</th>
                  <th className="text-center">SL</th>
                  <th>Ghi chú</th>
                  <th>Trạng thái</th>
                  <th className="text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => {
                  const colConf = COLUMNS.find((c) => c.status === item.status);
                  return (
                    <tr key={item.id}>
                      <td className="adm-fw-700 adm-text-accent">
                        #{item.order_id} · {item.table_code}
                      </td>
                      <td className="adm-fw-600">{item.item_name || item.name}</td>
                      <td className="text-center">{item.quantity}</td>
                      <td>{item.note || <span className="adm-text-muted">—</span>}</td>
                      <td>
                        <StatusBadge status={item.status} />
                      </td>
                      <td className="text-right">
                        {colConf?.next && (
                          <button
                            type="button"
                            className="adm-btn adm-btn--primary adm-btn--sm"
                            disabled={updatingId === item.id}
                            onClick={() => handleAdvance(item, colConf.next)}
                          >
                            {colConf.nextLabel}
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
