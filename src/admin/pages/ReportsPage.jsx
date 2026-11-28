// src/admin/pages/ReportsPage.jsx
// Báo cáo doanh thu: theo ngày với date picker, top món bán chạy

import { useState, useEffect } from 'react';
import { getRevenueReport, getTopItems } from '../services/dashboardService.js';
import Spinner from '../components/Spinner.jsx';
import AlertBox from '../components/AlertBox.jsx';

function fmtVND(n) {
  return new Intl.NumberFormat('vi-VN').format(Number(n) || 0) + 'đ';
}

function isoDate(d) {
  return d.toISOString().slice(0, 10);
}

function getDefaultRange() {
  const to   = new Date();
  const from = new Date(Date.now() - 29 * 86400000);
  return { from: isoDate(from), to: isoDate(to) };
}

export default function ReportsPage() {
  const [range,    setRange]    = useState(getDefaultRange());
  const [revenue,  setRevenue]  = useState([]);
  const [topItems, setTopItems] = useState([]);
  const [loading,  setLoading]  = useState(false);
  const [error,    setError]    = useState('');

  async function fetchReports() {
    if (!range.from || !range.to) return;
    setLoading(true); setError('');
    try {
      const [rev, top] = await Promise.all([
        getRevenueReport(range),
        getTopItems({ ...range, limit: 10 }),
      ]);
      setRevenue(Array.isArray(rev) ? rev : []);
      setTopItems(Array.isArray(top) ? top : []);
    } catch (e) {
      setError(e.response?.data?.error?.message || e.message);
    } finally { setLoading(false); }
  }

  // Auto-load on mount
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { fetchReports(); }, []);

  const totalRevenue   = revenue.reduce((s, r) => s + Number(r.revenue || 0), 0);
  const totalOrders    = revenue.reduce((s, r) => s + Number(r.order_count || 0), 0);
  const avgDaily       = revenue.length ? totalRevenue / revenue.length : 0;
  const maxRevDay      = revenue.length ? Math.max(...revenue.map((r) => Number(r.revenue)), 1) : 1;

  return (
    <div>
      {/* Page header */}
      <div className="adm-page-header">
        <div className="adm-page-header__left">
          <h1 className="adm-page-title">Báo cáo doanh thu</h1>
          <p className="adm-page-subtitle">Phân tích doanh thu và món ăn bán chạy theo khoảng thời gian</p>
        </div>
      </div>

      {/* Date range picker */}
      <div className="adm-card adm-mb-5">
        <div className="adm-card__body">
          <div className="adm-flex" style={{ gap: 14, flexWrap: 'wrap', alignItems: 'flex-end' }}>
            <div className="adm-form-group adm-mb-0">
              <label className="adm-label">Từ ngày</label>
              <input
                type="date" className="adm-input" style={{ width: 160 }}
                value={range.from}
                onChange={(e) => setRange((r) => ({ ...r, from: e.target.value }))}
              />
            </div>
            <div className="adm-form-group adm-mb-0">
              <label className="adm-label">Đến ngày</label>
              <input
                type="date" className="adm-input" style={{ width: 160 }}
                value={range.to}
                onChange={(e) => setRange((r) => ({ ...r, to: e.target.value }))}
              />
            </div>
            {/* Quick ranges */}
            <div className="adm-flex" style={{ gap: 6 }}>
              {[
                { label: '7 ngày', days: 6 },
                { label: '30 ngày', days: 29 },
                { label: '90 ngày', days: 89 },
              ].map(({ label, days }) => (
                <button
                  key={label}
                  className="adm-btn adm-btn--outline adm-btn--sm"
                  onClick={() => setRange({ from: isoDate(new Date(Date.now() - days * 86400000)), to: isoDate(new Date()) })}
                >
                  {label}
                </button>
              ))}
            </div>
            <button className="adm-btn adm-btn--primary" onClick={fetchReports} disabled={loading}>
              <i className="fas fa-search" /> Xem báo cáo
            </button>
          </div>
        </div>
      </div>

      {error && <AlertBox type="error">{error}</AlertBox>}
      {loading && <Spinner />}

      {!loading && revenue.length > 0 && (
        <>
          {/* Summary stats */}
          <div className="adm-stats adm-mb-5" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))' }}>
            <div className="adm-stat adm-stat--accent">
              <div className="adm-stat__header">
                <span className="adm-stat__label">Tổng doanh thu</span>
                <div className="adm-stat__icon"><i className="fas fa-coins" /></div>
              </div>
              <span className="adm-stat__value" style={{ fontSize: 24 }}>{fmtVND(totalRevenue)}</span>
            </div>
            <div className="adm-stat adm-stat--info">
              <div className="adm-stat__header">
                <span className="adm-stat__label">Tổng đơn hàng</span>
                <div className="adm-stat__icon"><i className="fas fa-receipt" /></div>
              </div>
              <span className="adm-stat__value" style={{ fontSize: 24 }}>{totalOrders.toLocaleString('vi-VN')}</span>
            </div>
            <div className="adm-stat adm-stat--success">
              <div className="adm-stat__header">
                <span className="adm-stat__label">Trung bình / ngày</span>
                <div className="adm-stat__icon"><i className="fas fa-chart-line" /></div>
              </div>
              <span className="adm-stat__value" style={{ fontSize: 24 }}>{fmtVND(avgDaily)}</span>
            </div>
          </div>

          <div className="adm-row adm-mb-5">
            {/* Revenue chart */}
            <div style={{ flex: 2, minWidth: 280 }}>
              <div className="adm-card">
                <div className="adm-card__header">
                  <span className="adm-card__title">Doanh thu theo ngày</span>
                  <span className="adm-text-muted" style={{ fontSize: 12 }}>{revenue.length} ngày có dữ liệu</span>
                </div>
                <div className="adm-card__body">
                  {revenue.map((row) => {
                    const pct = Math.round((Number(row.revenue) / maxRevDay) * 100);
                    const d   = new Date(row.date);
                    const lbl = d.toLocaleDateString('vi-VN', { weekday: 'short', day: 'numeric', month: 'numeric' });
                    return (
                      <div key={row.date} className="adm-rev-row">
                        <div className="adm-rev-row__meta">
                          <span className="adm-rev-row__label">
                            {lbl} <span style={{ opacity: .7 }}>({row.order_count} đơn)</span>
                          </span>
                          <span className="adm-rev-row__value">{fmtVND(row.revenue)}</span>
                        </div>
                        <div className="adm-rev-row__track">
                          <div className="adm-rev-row__fill" style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Top items */}
            <div style={{ flex: 1, minWidth: 260 }}>
              <div className="adm-card">
                <div className="adm-card__header">
                  <span className="adm-card__title">Top 10 món bán chạy</span>
                </div>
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
                      {topItems.map((item, i) => (
                        <tr key={item.name}>
                          <td style={{ color: i < 3 ? 'var(--adm-accent)' : 'var(--adm-text-muted)', fontWeight: 700, width: 32 }}>
                            {i + 1}
                          </td>
                          <td style={{ fontWeight: 500 }}>{item.name}</td>
                          <td style={{ textAlign: 'right' }}>{item.total_qty}</td>
                          <td style={{ textAlign: 'right', fontWeight: 600, whiteSpace: 'nowrap' }}>
                            {fmtVND(item.total_revenue)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>

          {/* Revenue table */}
          <div className="adm-card">
            <div className="adm-card__header">
              <span className="adm-card__title">Chi tiết theo ngày</span>
              <span className="adm-text-muted" style={{ fontSize: 12 }}>
                {range.from} → {range.to}
              </span>
            </div>
            <div className="adm-table-wrap">
              <table className="adm-table">
                <thead>
                  <tr>
                    <th>Ngày</th>
                    <th style={{ textAlign: 'center' }}>Số đơn</th>
                    <th style={{ textAlign: 'right' }}>Doanh thu</th>
                  </tr>
                </thead>
                <tbody>
                  {[...revenue].reverse().map((row) => (
                    <tr key={row.date}>
                      <td>{new Date(row.date).toLocaleDateString('vi-VN', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}</td>
                      <td style={{ textAlign: 'center' }}>{row.order_count}</td>
                      <td style={{ textAlign: 'right', fontWeight: 600 }}>{fmtVND(row.revenue)}</td>
                    </tr>
                  ))}
                  <tr style={{ background: '#fafafa', fontWeight: 700 }}>
                    <td>Tổng cộng</td>
                    <td style={{ textAlign: 'center' }}>{totalOrders}</td>
                    <td style={{ textAlign: 'right', color: 'var(--adm-accent)' }}>{fmtVND(totalRevenue)}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {!loading && revenue.length === 0 && !error && (
        <div className="adm-card">
          <div className="adm-empty">
            <i className="fas fa-chart-bar adm-empty__icon" />
            <div className="adm-empty__text">Không có dữ liệu doanh thu trong khoảng thời gian này</div>
            <div className="adm-empty__hint">Thử thay đổi khoảng ngày hoặc kiểm tra lại dữ liệu thanh toán</div>
          </div>
        </div>
      )}
    </div>
  );
}
