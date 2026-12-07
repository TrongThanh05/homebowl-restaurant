// src/admin/pages/DashboardPage.jsx
// Trang tổng quan (ADMIN, MANAGER) theo bố cục FoodTown

import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { getDashboardSummary, getRevenueReport, getTopItems } from '../services/dashboardService.js';
import { getOrders } from '../services/ordersService.js';
import { getReservations } from '../services/reservationsService.js';
import { getLowStock } from '../services/inventoryService.js';
import StatCard from '../components/StatCard.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import AlertBox from '../components/AlertBox.jsx';
import EmptyState from '../components/EmptyState.jsx';
import LoadingSpinner from '../components/LoadingSpinner.jsx';
import RevenueChart from '../components/RevenueChart.jsx';

const PERIOD_CONFIG = [
  { key: 'day', label: '7 ngày', days: 6 },
  { key: 'week', label: '8 tuần', days: 55 },
  { key: 'month', label: '6 tháng', days: 179 },
];

function formatVND(n) {
  if (n == null) return '—';
  return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(n);
}

function fmt(n) {
  return n != null ? Number(n).toLocaleString('vi-VN') : '—';
}

function isoDaysAgo(days) {
  return new Date(Date.now() - days * 86400000).toISOString().slice(0, 10);
}

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

export default function DashboardPage() {
  const navigate = useNavigate();

  const [period, setPeriod] = useState('day');
  const [summary, setSummary] = useState(null);
  const [revenue, setRevenue] = useState([]);
  const [topItems, setTopItems] = useState([]);
  const [recentOrders, setRecentOrders] = useState([]);
  const [upcomingReservations, setUpcomingReservations] = useState([]);
  const [lowStock, setLowStock] = useState([]);
  const [loading, setLoading] = useState(true);
  const [chartLoading, setChartLoading] = useState(false);
  const [error, setError] = useState('');

  const loadAll = useCallback(async (selectedPeriod, initial = false) => {
    if (initial) setLoading(true);
    else setChartLoading(true);
    setError('');

    const conf = PERIOD_CONFIG.find((p) => p.key === selectedPeriod) || PERIOD_CONFIG[0];
    const from = isoDaysAgo(conf.days);
    const to = todayIso();

    try {
      const [sumRes, revRes, topRes, ordRes, resvPending, resvConfirmed, lowRes] =
        await Promise.all([
          getDashboardSummary(),
          getRevenueReport({ from, to }),
          getTopItems({ from, to, limit: 5 }),
          getOrders({ page: 1, pageSize: 5 }),
          getReservations({ status: 'PENDING', page: 1, pageSize: 5 }),
          getReservations({ status: 'CONFIRMED', page: 1, pageSize: 5 }),
          getLowStock(),
        ]);

      setSummary(sumRes);
      setRevenue(Array.isArray(revRes) ? revRes : []);
      setTopItems(Array.isArray(topRes) ? topRes : []);
      setRecentOrders(Array.isArray(ordRes?.items) ? ordRes.items : []);

      const mergedResv = [
        ...(resvPending?.items || []),
        ...(resvConfirmed?.items || []),
      ]
        .sort((a, b) => new Date(a.reserved_at) - new Date(b.reserved_at))
        .slice(0, 5);
      setUpcomingReservations(mergedResv);
      setLowStock(Array.isArray(lowRes) ? lowRes : []);
    } catch (err) {
      const msg = err.response?.data?.error?.message || err.message;
      setError(msg || 'Không tải được dữ liệu dashboard');
    } finally {
      setLoading(false);
      setChartLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const conf = PERIOD_CONFIG.find((p) => p.key === period) || PERIOD_CONFIG[0];
    const from = isoDaysAgo(conf.days);
    const to = todayIso();

    Promise.all([
      getDashboardSummary(),
      getRevenueReport({ from, to }),
      getTopItems({ from, to, limit: 5 }),
      getOrders({ page: 1, pageSize: 5 }),
      getReservations({ status: 'PENDING', page: 1, pageSize: 5 }),
      getReservations({ status: 'CONFIRMED', page: 1, pageSize: 5 }),
      getLowStock(),
    ])
      .then(([sumRes, revRes, topRes, ordRes, resvPending, resvConfirmed, lowRes]) => {
        if (!active) return;
        setSummary(sumRes);
        setRevenue(Array.isArray(revRes) ? revRes : []);
        setTopItems(Array.isArray(topRes) ? topRes : []);
        setRecentOrders(Array.isArray(ordRes?.items) ? ordRes.items : []);
        const mergedResv = [
          ...(resvPending?.items || []),
          ...(resvConfirmed?.items || []),
        ]
          .sort((a, b) => new Date(a.reserved_at) - new Date(b.reserved_at))
          .slice(0, 5);
        setUpcomingReservations(mergedResv);
        setLowStock(Array.isArray(lowRes) ? lowRes : []);
        setError('');
      })
      .catch((err) => {
        if (!active) return;
        const msg = err.response?.data?.error?.message || err.message;
        setError(msg || 'Không tải được dữ liệu dashboard');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [period]);

  if (loading) return <LoadingSpinner />;

  const maxTopRev = Math.max(...topItems.map((i) => Number(i.total_revenue) || 0), 1);

  return (
    <div>
      {error && (
        <div className="mb-3">
          <AlertBox type="error">{error}</AlertBox>
        </div>
      )}

      {/* Tiêu đề trang */}
      <div className="adm-page-header">
        <div className="adm-page-header__left">
          <h1 className="adm-page-title">Dashboard</h1>
          <p className="adm-page-subtitle">
            Tổng quan doanh thu, đơn hàng, đặt bàn và cảnh báo kho hôm nay
          </p>
        </div>
        <div className="adm-page-header__actions">
          <button
            type="button"
            className="adm-btn adm-btn--outline adm-btn--sm"
            onClick={() => loadAll(period, false)}
            disabled={chartLoading}
          >
            <i className={`fas fa-sync-alt${chartLoading ? ' fa-spin' : ''}`} aria-hidden="true" />
            Làm mới
          </button>
        </div>
      </div>

      {/* 4 StatCard chính (FoodTown grid) */}
      {summary && (
        <div className="row mb-4">
          <div className="col-12 col-sm-6 col-xl-3 mb-3 mb-xl-0">
            <StatCard
              label="Doanh thu hôm nay"
              value={formatVND(summary.revenue_today)}
              sub="Tổng thanh toán ghi nhận hôm nay"
              icon="fas fa-coins"
              variant="accent"
              onClick={() => navigate('/admin/payments')}
            />
          </div>
          <div className="col-12 col-sm-6 col-xl-3 mb-3 mb-xl-0">
            <StatCard
              label="Đơn hôm nay"
              value={fmt(summary.orders_today)}
              sub={`${fmt(summary.active_orders)} đơn đang phục vụ`}
              icon="fas fa-receipt"
              variant="info"
              onClick={() => navigate('/admin/orders')}
            />
          </div>
          <div className="col-12 col-sm-6 col-xl-3 mb-3 mb-sm-0">
            <StatCard
              label="Đặt bàn hôm nay"
              value={fmt(summary.reservations_today)}
              sub={`${fmt(summary.pending_reservations)} đơn chờ xác nhận`}
              icon="fas fa-calendar-check"
              variant={Number(summary.pending_reservations) > 0 ? 'warn' : 'success'}
              onClick={() => navigate('/admin/reservations')}
            />
          </div>
          <div className="col-12 col-sm-6 col-xl-3">
            <StatCard
              label="Bàn đang trống"
              value={`${fmt(summary.available_tables)} / ${fmt(summary.total_tables)}`}
              sub={`${fmt(summary.occupied_tables)} đang dùng · ${fmt(summary.reserved_tables)} đã đặt`}
              icon="fas fa-chair"
              variant="success"
              onClick={() => navigate('/admin/tables')}
            />
          </div>
        </div>
      )}

      {/* Biểu đồ doanh thu & Top món bán chạy */}
      <div className="row mb-4">
        <div className="col-12 col-lg-7 mb-4 mb-lg-0">
          <div className="adm-card h-100">
            <div className="adm-card__header">
              <span className="adm-card__title">Biểu đồ doanh thu</span>
              <div className="adm-filter-tabs" role="tablist" aria-label="Chu kỳ doanh thu">
                {PERIOD_CONFIG.map((p) => (
                  <button
                    key={p.key}
                    type="button"
                    role="tab"
                    aria-selected={period === p.key}
                    className={`adm-filter-tab${period === p.key ? ' active' : ''}`}
                    onClick={() => setPeriod(p.key)}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="adm-card__body">
              <RevenueChart rows={revenue} granularity={period} />
            </div>
          </div>
        </div>

        <div className="col-12 col-lg-5">
          <div className="adm-card h-100">
            <div className="adm-card__header">
              <span className="adm-card__title">Top món bán chạy</span>
              <Link to="/admin/reports" className="adm-btn adm-btn--outline adm-btn--sm">
                Báo cáo chi tiết
              </Link>
            </div>
            <div className="adm-card__body">
              {topItems.length === 0 ? (
                <EmptyState
                  icon="fas fa-utensils"
                  title="Chưa có dữ liệu món bán"
                  hint="Dữ liệu tổng hợp từ các đơn đã thanh toán."
                />
              ) : (
                <div>
                  {topItems.map((item, idx) => {
                    const pct = Math.round(((Number(item.total_revenue) || 0) / maxTopRev) * 100);
                    return (
                      <div key={item.name} className="adm-rev-row">
                        <div className="adm-rev-row__meta">
                          <span className="adm-rev-row__label">
                            <strong className="mr-1" style={{ color: idx < 3 ? 'var(--adm-accent)' : 'inherit' }}>
                              #{idx + 1}
                            </strong>
                            {item.name} ({item.total_qty} phần)
                          </span>
                          <span className="adm-rev-row__value">
                            {formatVND(item.total_revenue)}
                          </span>
                        </div>
                        <div className="adm-rev-row__track">
                          <div className="adm-rev-row__fill" style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* 3 danh sách: Đơn gần đây, Đặt bàn sắp tới, Nguyên liệu dưới ngưỡng */}
      <div className="row">
        {/* Đơn gần đây */}
        <div className="col-12 col-lg-4 mb-4 mb-lg-0">
          <div className="adm-card h-100">
            <div className="adm-card__header">
              <span className="adm-card__title">Đơn gần đây</span>
              <Link to="/admin/orders" className="adm-btn adm-btn--outline adm-btn--sm">
                Tất cả
              </Link>
            </div>
            {recentOrders.length === 0 ? (
              <EmptyState icon="fas fa-receipt" title="Chưa có đơn hàng nào" />
            ) : (
              <div className="table-responsive">
                <table className="table adm-table mb-0">
                  <thead>
                    <tr>
                      <th>Đơn</th>
                      <th>Bàn</th>
                      <th>Trạng thái</th>
                    </tr>
                  </thead>
                  <tbody>
                    {recentOrders.map((o) => (
                      <tr
                        key={o.id}
                        className="adm-row-clickable"
                        onClick={() => navigate(`/admin/orders/${o.id}`)}
                      >
                        <td className="adm-fw-700 adm-text-accent">#{o.id}</td>
                        <td>{o.table_code || `Bàn ${o.table_id}`}</td>
                        <td>
                          <StatusBadge status={o.status} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        {/* Đặt bàn sắp tới */}
        <div className="col-12 col-lg-4 mb-4 mb-lg-0">
          <div className="adm-card h-100">
            <div className="adm-card__header">
              <span className="adm-card__title">Đặt bàn sắp tới</span>
              <Link to="/admin/reservations" className="adm-btn adm-btn--outline adm-btn--sm">
                Quản lý
              </Link>
            </div>
            {upcomingReservations.length === 0 ? (
              <EmptyState icon="fas fa-calendar-check" title="Không có lịch đặt bàn sắp tới" />
            ) : (
              <div className="table-responsive">
                <table className="table adm-table mb-0">
                  <thead>
                    <tr>
                      <th>Khách</th>
                      <th>Giờ</th>
                      <th>Trạng thái</th>
                    </tr>
                  </thead>
                  <tbody>
                    {upcomingReservations.map((r) => (
                      <tr key={r.id}>
                        <td>
                          <div className="adm-fw-600">{r.customer_name || 'Khách'}</div>
                          <div className="adm-avatar-chip__sub">{r.guests} khách</div>
                        </td>
                        <td className="adm-nowrap">
                          {new Date(r.reserved_at).toLocaleString('vi-VN', {
                            day: '2-digit',
                            month: '2-digit',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </td>
                        <td>
                          <StatusBadge status={r.status} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        {/* Nguyên liệu dưới min_stock */}
        <div className="col-12 col-lg-4">
          <div className="adm-card h-100">
            <div className="adm-card__header">
              <span className="adm-card__title">
                Nguyên liệu dưới ngưỡng
                {Number(summary?.low_stock_count ?? lowStock.length) > 0 && (
                  <span className="badge badge-warning ml-2">
                    {summary?.low_stock_count ?? lowStock.length}
                  </span>
                )}
              </span>
              <Link to="/admin/inventory" className="adm-btn adm-btn--outline adm-btn--sm">
                Xem kho
              </Link>
            </div>
            {lowStock.length === 0 ? (
              <EmptyState
                icon="fas fa-check-circle"
                title="Kho đang ở mức an toàn"
                hint="Không có nguyên liệu nào dưới min_stock."
              />
            ) : (
              <div className="table-responsive">
                <table className="table adm-table mb-0">
                  <thead>
                    <tr>
                      <th>Nguyên liệu</th>
                      <th className="text-right">Tồn / Tối thiểu</th>
                      <th>Mức</th>
                    </tr>
                  </thead>
                  <tbody>
                    {lowStock.slice(0, 6).map((ing) => {
                      const cur = Number(ing.current_stock) || 0;
                      const min = Number(ing.min_stock) || 0;
                      const statusKey = cur <= 0 ? 'OUT_OF_STOCK' : 'LOW_STOCK';
                      return (
                        <tr key={ing.id}>
                          <td className="adm-fw-600">{ing.name}</td>
                          <td className="text-right adm-nowrap">
                            {cur} / {min} {ing.unit}
                          </td>
                          <td>
                            <StatusBadge status={statusKey} />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
