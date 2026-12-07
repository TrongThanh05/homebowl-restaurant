// src/admin/pages/ReportsPage.jsx
// Báo cáo doanh thu & vận hành: theo ngày/tuần/tháng, phương thức TT, theo giờ, nhân viên, tỉ lệ huỷ/no-show, xuất CSV

import { useState, useEffect, useCallback } from 'react';
import {
  getRevenueReport,
  getTopItems,
  getOverviewReport,
  exportReportsCsv,
} from '../services/dashboardService.js';
import Spinner from '../components/Spinner.jsx';
import AlertBox from '../components/AlertBox.jsx';

const METHOD_LABEL = {
  CASH: 'Tiền mặt',
  CARD: 'Thẻ',
  TRANSFER: 'Chuyển khoản',
  E_WALLET: 'Ví điện tử',
};

const GROUP_OPTIONS = [
  { key: 'day', label: 'Theo ngày' },
  { key: 'week', label: 'Theo tuần' },
  { key: 'month', label: 'Theo tháng' },
];

function fmtVND(n) {
  return new Intl.NumberFormat('vi-VN').format(Number(n) || 0) + 'đ';
}

function isoLocalDate(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getDefaultRange() {
  const to = new Date();
  const from = new Date(Date.now() - 29 * 86400000);
  return { from: isoLocalDate(from), to: isoLocalDate(to) };
}

function formatPeriodLabel(dateStr, groupBy) {
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return String(dateStr);
  if (groupBy === 'month') {
    return `Tháng ${d.getMonth() + 1}/${d.getFullYear()}`;
  }
  if (groupBy === 'week') {
    return `Tuần ${d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' })}`;
  }
  return d.toLocaleDateString('vi-VN', { weekday: 'short', day: 'numeric', month: 'numeric' });
}

export default function ReportsPage() {
  const [range, setRange] = useState(getDefaultRange);
  const [groupBy, setGroupBy] = useState('day');
  const [revenue, setRevenue] = useState([]);
  const [topItems, setTopItems] = useState([]);
  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState('');

  const loadReports = useCallback(async (targetRange, targetGroup) => {
    if (!targetRange.from || !targetRange.to) return;
    setLoading(true);
    setError('');
    try {
      const [rev, top, ov] = await Promise.all([
        getRevenueReport({ ...targetRange, groupBy: targetGroup }),
        getTopItems({ ...targetRange, limit: 10 }),
        getOverviewReport(targetRange),
      ]);
      setRevenue(Array.isArray(rev) ? rev : []);
      setTopItems(Array.isArray(top) ? top : []);
      setOverview(ov || null);
    } catch (e) {
      setError(e.response?.data?.error?.message || e.message || 'Không tải được báo cáo');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([
      getRevenueReport({ ...range, groupBy }),
      getTopItems({ ...range, limit: 10 }),
      getOverviewReport(range),
    ])
      .then(([rev, top, ov]) => {
        if (!active) return;
        setRevenue(Array.isArray(rev) ? rev : []);
        setTopItems(Array.isArray(top) ? top : []);
        setOverview(ov || null);
        setError('');
      })
      .catch((e) => {
        if (!active) return;
        setError(e.response?.data?.error?.message || e.message || 'Không tải được báo cáo');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [groupBy]);

  async function handleExportCsv() {
    if (!range.from || !range.to) return;
    setExporting(true);
    setError('');
    try {
      const blob = await exportReportsCsv({ ...range, groupBy });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `bao-cao-doanh-thu-${range.from}-${range.to}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (e) {
      setError(e.response?.data?.error?.message || e.message || 'Xuất CSV thất bại');
    } finally {
      setExporting(false);
    }
  }

  const summary = overview?.summary;
  const byMethod = overview?.by_method || [];
  const byHour = overview?.by_hour || [];
  const byEmployee = overview?.by_employee || [];

  const totalRevenue = summary ? Number(summary.net_revenue || 0) : revenue.reduce((s, r) => s + Number(r.revenue || 0), 0);
  const totalOrders = summary ? Number(summary.total_orders || 0) : revenue.reduce((s, r) => s + Number(r.order_count || 0), 0);
  const maxRevDay = revenue.length ? Math.max(...revenue.map((r) => Number(r.revenue || 0)), 1) : 1;
  const maxMethodRev = byMethod.length ? Math.max(...byMethod.map((m) => Number(m.revenue || 0)), 1) : 1;
  const maxHourRev = byHour.length ? Math.max(...byHour.map((h) => Number(h.revenue || 0)), 1) : 1;

  const hasData = revenue.length > 0 || (summary && (summary.total_orders > 0 || summary.total_reservations > 0));

  return (
    <div>
      {/* Page header */}
      <div className="adm-page-header">
        <div className="adm-page-header__left">
          <h1 className="adm-page-title">Báo cáo doanh thu & vận hành</h1>
          <p className="adm-page-subtitle">
            Phân tích doanh thu, phương thức thanh toán, khung giờ, nhân viên và tỉ lệ huỷ / no-show
          </p>
        </div>
        <div className="adm-page-header__actions">
          <button
            type="button"
            className="adm-btn adm-btn--outline"
            onClick={handleExportCsv}
            disabled={loading || exporting}
          >
            <i className={`fas ${exporting ? 'fa-spinner fa-spin' : 'fa-file-csv'}`} />{' '}
            {exporting ? 'Đang xuất...' : 'Xuất CSV'}
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="adm-card adm-mb-5">
        <div className="adm-card__body">
          <div className="adm-flex" style={{ gap: 14, flexWrap: 'wrap', alignItems: 'flex-end' }}>
            <div className="adm-form-group adm-mb-0">
              <label className="adm-label" htmlFor="report-from">Từ ngày</label>
              <input
                id="report-from"
                type="date"
                className="adm-input"
                style={{ width: 160 }}
                value={range.from}
                onChange={(e) => setRange((r) => ({ ...r, from: e.target.value }))}
              />
            </div>
            <div className="adm-form-group adm-mb-0">
              <label className="adm-label" htmlFor="report-to">Đến ngày</label>
              <input
                id="report-to"
                type="date"
                className="adm-input"
                style={{ width: 160 }}
                value={range.to}
                onChange={(e) => setRange((r) => ({ ...r, to: e.target.value }))}
              />
            </div>
            <div className="adm-form-group adm-mb-0">
              <label className="adm-label" htmlFor="report-groupby">Nhóm theo</label>
              <select
                id="report-groupby"
                className="adm-input"
                style={{ width: 150 }}
                value={groupBy}
                onChange={(e) => setGroupBy(e.target.value)}
              >
                {GROUP_OPTIONS.map((g) => (
                  <option key={g.key} value={g.key}>{g.label}</option>
                ))}
              </select>
            </div>
            <div className="adm-flex" style={{ gap: 6 }}>
              {[
                { label: '7 ngày', days: 6 },
                { label: '30 ngày', days: 29 },
                { label: '90 ngày', days: 89 },
              ].map(({ label, days }) => (
                <button
                  key={label}
                  type="button"
                  className="adm-btn adm-btn--outline adm-btn--sm"
                  onClick={() => {
                    const nextRange = {
                      from: isoLocalDate(new Date(Date.now() - days * 86400000)),
                      to: isoLocalDate(new Date()),
                    };
                    setRange(nextRange);
                    loadReports(nextRange, groupBy);
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
            <button
              type="button"
              className="adm-btn adm-btn--primary"
              onClick={() => loadReports(range, groupBy)}
              disabled={loading}
            >
              <i className="fas fa-search" /> Xem báo cáo
            </button>
          </div>
          <div className="adm-text-muted" style={{ fontSize: 12, marginTop: 8 }}>
            Múi giờ: {overview?.timezone || 'Giờ địa phương hệ thống (SYSDATETIME)'} · Khoảng tối đa 366 ngày
          </div>
        </div>
      </div>

      {error && <AlertBox type="error">{error}</AlertBox>}
      {loading && <Spinner />}

      {!loading && hasData && (
        <>
          {/* Summary stats */}
          <div className="adm-stats adm-mb-5" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))' }}>
            <div className="adm-stat adm-stat--accent">
              <div className="adm-stat__header">
                <span className="adm-stat__label">Doanh thu ròng</span>
                <div className="adm-stat__icon"><i className="fas fa-coins" /></div>
              </div>
              <span className="adm-stat__value" style={{ fontSize: 22 }}>{fmtVND(totalRevenue)}</span>
              {summary && (
                <span className="adm-text-muted" style={{ fontSize: 12 }}>
                  Gộp: {fmtVND(summary.gross_revenue)} · Hoàn: {fmtVND(summary.total_refunded)}
                </span>
              )}
            </div>
            <div className="adm-stat adm-stat--info">
              <div className="adm-stat__header">
                <span className="adm-stat__label">Đơn hàng & TB/đơn</span>
                <div className="adm-stat__icon"><i className="fas fa-receipt" /></div>
              </div>
              <span className="adm-stat__value" style={{ fontSize: 22 }}>{totalOrders.toLocaleString('vi-VN')} đơn</span>
              {summary && (
                <span className="adm-text-muted" style={{ fontSize: 12 }}>
                  TB {summary.avg_orders_per_day} đơn/ngày · TB {fmtVND(summary.avg_order_value)}/đơn
                </span>
              )}
            </div>
            <div className="adm-stat adm-stat--warn">
              <div className="adm-stat__header">
                <span className="adm-stat__label">Tỉ lệ huỷ đơn</span>
                <div className="adm-stat__icon"><i className="fas fa-ban" /></div>
              </div>
              <span className="adm-stat__value" style={{ fontSize: 22 }}>
                {summary ? `${summary.cancel_rate_pct}%` : '0%'}
              </span>
              {summary && (
                <span className="adm-text-muted" style={{ fontSize: 12 }}>
                  {summary.cancelled_orders} / {summary.total_orders} đơn bị huỷ
                </span>
              )}
            </div>
            <div className="adm-stat adm-stat--danger">
              <div className="adm-stat__header">
                <span className="adm-stat__label">Đặt bàn No-show</span>
                <div className="adm-stat__icon"><i className="fas fa-user-times" /></div>
              </div>
              <span className="adm-stat__value" style={{ fontSize: 22 }}>
                {summary ? `${summary.no_show_rate_pct}%` : '0%'}
              </span>
              {summary && (
                <span className="adm-text-muted" style={{ fontSize: 12 }}>
                  {summary.no_show_reservations} / {summary.total_reservations} lượt đặt bàn
                </span>
              )}
            </div>
          </div>

          {/* Revenue by period + Top items */}
          <div className="adm-row adm-mb-5">
            <div style={{ flex: 2, minWidth: 280 }}>
              <div className="adm-card">
                <div className="adm-card__header">
                  <span className="adm-card__title">
                    Doanh thu {GROUP_OPTIONS.find((g) => g.key === groupBy)?.label.toLowerCase()}
                  </span>
                  <span className="adm-text-muted" style={{ fontSize: 12 }}>{revenue.length} kỳ có dữ liệu</span>
                </div>
                <div className="adm-card__body">
                  {revenue.length === 0 ? (
                    <div className="adm-text-muted">Chưa có thanh toán trong khoảng thời gian này</div>
                  ) : (
                    revenue.map((row) => {
                      const pct = Math.round((Number(row.revenue || 0) / maxRevDay) * 100);
                      return (
                        <div key={row.date} className="adm-rev-row">
                          <div className="adm-rev-row__meta">
                            <span className="adm-rev-row__label">
                              {formatPeriodLabel(row.date, groupBy)}{' '}
                              <span style={{ opacity: 0.7 }}>({row.order_count} đơn)</span>
                            </span>
                            <span className="adm-rev-row__value">{fmtVND(row.revenue)}</span>
                          </div>
                          <div className="adm-rev-row__track">
                            <div className="adm-rev-row__fill" style={{ width: `${pct}%` }} />
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>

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
                      {topItems.length === 0 ? (
                        <tr><td colSpan={4} className="adm-text-muted">Chưa có dữ liệu món bán</td></tr>
                      ) : topItems.map((item, i) => (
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

          {/* Payment method + Hourly + Employee breakdown */}
          <div className="adm-row adm-mb-5">
            <div style={{ flex: 1, minWidth: 260 }}>
              <div className="adm-card">
                <div className="adm-card__header">
                  <span className="adm-card__title">Theo phương thức thanh toán</span>
                </div>
                <div className="adm-card__body">
                  {byMethod.length === 0 ? (
                    <div className="adm-text-muted">Chưa có giao dịch</div>
                  ) : byMethod.map((m) => {
                    const pct = Math.round((Number(m.revenue || 0) / maxMethodRev) * 100);
                    return (
                      <div key={m.method} className="adm-rev-row">
                        <div className="adm-rev-row__meta">
                          <span className="adm-rev-row__label">
                            {METHOD_LABEL[m.method] || m.method} ({m.payment_count} lượt)
                          </span>
                          <span className="adm-rev-row__value">{fmtVND(m.revenue)}</span>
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

            <div style={{ flex: 1, minWidth: 260 }}>
              <div className="adm-card">
                <div className="adm-card__header">
                  <span className="adm-card__title">Theo khung giờ trong ngày</span>
                </div>
                <div className="adm-card__body">
                  {byHour.length === 0 ? (
                    <div className="adm-text-muted">Chưa có dữ liệu theo giờ</div>
                  ) : byHour.map((h) => {
                    const pct = Math.round((Number(h.revenue || 0) / maxHourRev) * 100);
                    const hh = String(h.hour).padStart(2, '0');
                    return (
                      <div key={h.hour} className="adm-rev-row">
                        <div className="adm-rev-row__meta">
                          <span className="adm-rev-row__label">
                            {hh}:00 – {hh}:59 ({h.order_count} đơn)
                          </span>
                          <span className="adm-rev-row__value">{fmtVND(h.revenue)}</span>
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

            <div style={{ flex: 1, minWidth: 260 }}>
              <div className="adm-card">
                <div className="adm-card__header">
                  <span className="adm-card__title">Doanh thu theo nhân viên</span>
                </div>
                <div className="adm-table-wrap">
                  <table className="adm-table">
                    <thead>
                      <tr>
                        <th>Nhân viên</th>
                        <th style={{ textAlign: 'right' }}>Số đơn</th>
                        <th style={{ textAlign: 'right' }}>Doanh thu</th>
                      </tr>
                    </thead>
                    <tbody>
                      {byEmployee.length === 0 ? (
                        <tr><td colSpan={3} className="adm-text-muted">Chưa có dữ liệu nhân viên</td></tr>
                      ) : byEmployee.map((emp, idx) => (
                        <tr key={`${emp.employee_id ?? 'none'}-${idx}`}>
                          <td style={{ fontWeight: 500 }}>{emp.employee_name}</td>
                          <td style={{ textAlign: 'right' }}>{emp.order_count}</td>
                          <td style={{ textAlign: 'right', fontWeight: 600 }}>{fmtVND(emp.revenue)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>

          {/* Detail table */}
          {revenue.length > 0 && (
            <div className="adm-card">
              <div className="adm-card__header">
                <span className="adm-card__title">Chi tiết theo kỳ</span>
                <span className="adm-text-muted" style={{ fontSize: 12 }}>
                  {range.from} → {range.to}
                </span>
              </div>
              <div className="adm-table-wrap">
                <table className="adm-table">
                  <thead>
                    <tr>
                      <th>Kỳ</th>
                      <th style={{ textAlign: 'center' }}>Số đơn</th>
                      <th style={{ textAlign: 'right' }}>Doanh thu gộp</th>
                      <th style={{ textAlign: 'right' }}>Hoàn tiền</th>
                      <th style={{ textAlign: 'right' }}>Doanh thu ròng</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...revenue].reverse().map((row) => (
                      <tr key={row.date}>
                        <td>{formatPeriodLabel(row.date, groupBy)}</td>
                        <td style={{ textAlign: 'center' }}>{row.order_count}</td>
                        <td style={{ textAlign: 'right' }}>{fmtVND(row.gross_revenue ?? row.revenue)}</td>
                        <td style={{ textAlign: 'right' }}>{fmtVND(row.refunded_amount ?? 0)}</td>
                        <td style={{ textAlign: 'right', fontWeight: 600 }}>{fmtVND(row.revenue)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}

      {!loading && !hasData && !error && (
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
