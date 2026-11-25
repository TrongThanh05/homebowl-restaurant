// src/admin/pages/DashboardPage.jsx

import { useState, useEffect } from 'react';
import { getDashboardSummary, getRevenueReport, getTopItems } from '../services/dashboardService.js';
import Spinner from '../components/Spinner.jsx';
import AlertBox from '../components/AlertBox.jsx';

// Nhãn trạng thái bàn
const TABLE_STATUS_LABEL = {
  AVAILABLE: 'Còn trống',
  OCCUPIED:  'Đang dùng',
  RESERVED:  'Đã đặt',
};

// Format tiền VNĐ
function formatVND(n) {
  if (n == null) return '—';
  return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(n);
}

// Format số đơn giản
function fmt(n) {
  return n != null ? n.toLocaleString('vi-VN') : '—';
}

// Ngày hôm nay dạng YYYY-MM-DD
function today() {
  return new Date().toISOString().slice(0, 10);
}

export default function DashboardPage() {
  const [summary,   setSummary]   = useState(null);
  const [revenue,   setRevenue]   = useState([]);
  const [topItems,  setTopItems]  = useState([]);
  const [loading,   setLoading]   = useState(true);
  const [error,     setError]     = useState('');
  const [refreshAt, setRefreshAt] = useState(0);

  useEffect(() => {
    setLoading(true);
    setError('');

    const t = today();
    // 7 ngày gần nhất cho báo cáo
    const from7 = new Date(Date.now() - 6 * 86400000).toISOString().slice(0, 10);

    Promise.all([
      getDashboardSummary(),
      getRevenueReport({ from: from7, to: t }),
      getTopItems({ from: from7, to: t, limit: 5 }),
    ])
      .then(([s, r, ti]) => {
        setSummary(s);
        setRevenue(Array.isArray(r) ? r : []);
        setTopItems(Array.isArray(ti) ? ti : []);
      })
      .catch((err) => {
        const msg = err.response?.data?.error?.message || err.message;
        setError(msg || 'Không tải được dữ liệu dashboard');
      })
      .finally(() => setLoading(false));
  }, [refreshAt]);

  if (loading) return <Spinner />;

  return (
    <div>
      {error && (
        <div className="adm-mb-4">
          <AlertBox type="error">{error}</AlertBox>
        </div>
      )}

      {/* Refresh */}
      <div className="adm-flex-between adm-mb-5">
        <h2 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>
          Tổng quan hôm nay
        </h2>
        <button
          className="adm-btn adm-btn--outline adm-btn--sm"
          onClick={() => setRefreshAt(Date.now())}
        >
          <i className="fas fa-sync-alt" /> Làm mới
        </button>
      </div>

      {/* Stat cards */}
      {summary && (
        <div className="adm-stats">
          <StatCard
            label="Doanh thu hôm nay"
            value={formatVND(summary.revenue_today)}
            icon="fas fa-coins"
            variant="accent"
          />
          <StatCard
            label="Đơn hôm nay"
            value={fmt(summary.orders_today)}
            icon="fas fa-receipt"
          />
          <StatCard
            label="Đơn đang phục vụ"
            value={fmt(summary.active_orders)}
            icon="fas fa-fire"
            variant="warn"
          />
          <StatCard
            label="Bàn đang dùng"
            value={`${fmt(summary.occupied_tables)} / ${fmt(summary.total_tables)}`}
            icon="fas fa-chair"
            variant="info"
          />
          <StatCard
            label="Đặt bàn chờ duyệt"
            value={fmt(summary.pending_reservations)}
            icon="fas fa-clock"
            variant={summary.pending_reservations > 0 ? 'warn' : undefined}
          />
          <StatCard
            label="Đặt bàn hôm nay"
            value={fmt(summary.reservations_today)}
            icon="fas fa-calendar-day"
          />
        </div>
      )}

      {/* Two-column section */}
      <div className="adm-row">
        {/* Doanh thu 7 ngày */}
        <div className="adm-col" style={{ minWidth: 280 }}>
          <div className="adm-card adm-mb-4">
            <div className="adm-card__header">
              <span className="adm-card__title">Doanh thu 7 ngày gần nhất</span>
            </div>
            <div className="adm-card__body" style={{ padding: 0 }}>
              {revenue.length === 0 ? (
                <EmptyBlock text="Không có dữ liệu doanh thu" />
              ) : (
                <RevenueBar rows={revenue} />
              )}
            </div>
          </div>
        </div>

        {/* Top món */}
        <div className="adm-col" style={{ minWidth: 240 }}>
          <div className="adm-card adm-mb-4">
            <div className="adm-card__header">
              <span className="adm-card__title">Top 5 món bán chạy (7 ngày)</span>
            </div>
            <div className="adm-card__body" style={{ padding: 0 }}>
              {topItems.length === 0 ? (
                <EmptyBlock text="Chưa có đơn hoàn thành" />
              ) : (
                <TopItemsTable rows={topItems} />
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Trạng thái bàn */}
      {summary && (
        <div className="adm-card">
          <div className="adm-card__header">
            <span className="adm-card__title">Trạng thái bàn</span>
            <a href="/admin/tables" className="adm-btn adm-btn--outline adm-btn--sm">
              Xem chi tiết
            </a>
          </div>
          <div className="adm-card__body">
            <TableStatusBar summary={summary} />
          </div>
        </div>
      )}
    </div>
  );
}

// ── Sub-components ─────────────────────────────────────────────

function StatCard({ label, value, icon, variant }) {
  return (
    <div className={`adm-stat${variant ? ` adm-stat--${variant}` : ''}`}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <span className="adm-stat__label">{label}</span>
        <i className={`${icon} adm-text-muted`} style={{ fontSize: 16 }} aria-hidden="true" />
      </div>
      <div className="adm-stat__value">{value}</div>
    </div>
  );
}

function EmptyBlock({ text }) {
  return (
    <div className="adm-empty" style={{ padding: '32px 24px' }}>
      <div className="adm-empty__text">{text}</div>
    </div>
  );
}

function RevenueBar({ rows }) {
  const max = Math.max(...rows.map((r) => Number(r.revenue) || 0), 1);
  return (
    <div style={{ padding: '12px 20px' }}>
      {rows.map((row) => {
        const pct = Math.round((Number(row.revenue) / max) * 100);
        const label = new Date(row.date).toLocaleDateString('vi-VN', { weekday: 'short', day: 'numeric', month: 'numeric' });
        return (
          <div key={row.date} style={{ marginBottom: 10 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, marginBottom: 3 }}>
              <span style={{ color: 'var(--adm-text-muted)' }}>{label}</span>
              <span style={{ fontWeight: 600 }}>
                {new Intl.NumberFormat('vi-VN').format(row.revenue)}đ
              </span>
            </div>
            <div style={{ background: 'var(--adm-bg)', borderRadius: 4, height: 8, overflow: 'hidden' }}>
              <div style={{
                width: `${pct}%`, height: '100%',
                background: 'var(--adm-accent)', borderRadius: 4,
                transition: 'width .4s ease',
              }} />
            </div>
          </div>
        );
      })}
    </div>
  );
}

function TopItemsTable({ rows }) {
  return (
    <div className="adm-table-wrap">
      <table className="adm-table">
        <thead>
          <tr>
            <th>#</th>
            <th>Món ăn</th>
            <th style={{ textAlign: 'right' }}>SL</th>
            <th style={{ textAlign: 'right' }}>Doanh thu</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, idx) => (
            <tr key={r.name}>
              <td style={{ color: 'var(--adm-text-muted)', fontWeight: 700 }}>{idx + 1}</td>
              <td style={{ fontWeight: 500 }}>{r.name}</td>
              <td style={{ textAlign: 'right' }}>{r.total_qty}</td>
              <td style={{ textAlign: 'right', fontWeight: 600, whiteSpace: 'nowrap' }}>
                {new Intl.NumberFormat('vi-VN').format(r.total_revenue)}đ
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function TableStatusBar({ summary }) {
  const total = summary.total_tables || 1;
  const segments = [
    { key: 'occupied',  label: 'Đang dùng',  count: summary.occupied_tables,  color: '#c0392b' },
    { key: 'reserved',  label: 'Đã đặt',      count: summary.reserved_tables,  color: '#d97706' },
    { key: 'available', label: 'Còn trống',   count: summary.available_tables, color: '#2d6a4f' },
  ];

  return (
    <div>
      {/* Stacked bar */}
      <div style={{ display: 'flex', borderRadius: 6, overflow: 'hidden', height: 16, marginBottom: 16 }}>
        {segments.map((s) => (
          <div
            key={s.key}
            style={{ width: `${Math.round((s.count / total) * 100)}%`, background: s.color }}
            title={`${s.label}: ${s.count}`}
          />
        ))}
      </div>
      {/* Legend */}
      <div style={{ display: 'flex', gap: 24, flexWrap: 'wrap' }}>
        {segments.map((s) => (
          <div key={s.key} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
            <div style={{ width: 10, height: 10, borderRadius: 2, background: s.color }} />
            <span style={{ color: 'var(--adm-text-muted)' }}>{s.label}</span>
            <strong>{s.count}</strong>
          </div>
        ))}
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
          <span style={{ color: 'var(--adm-text-muted)' }}>Tổng</span>
          <strong>{total}</strong>
        </div>
      </div>
    </div>
  );
}
