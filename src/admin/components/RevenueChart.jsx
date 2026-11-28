// src/admin/components/RevenueChart.jsx
// Biểu đồ cột SVG nhẹ (0 dependency ngoài) hỗ trợ xem theo ngày / tuần / tháng

import { useMemo, useState } from 'react';
import { aggregateRevenueSeries } from '../utils/adminFormat.js';
import EmptyState from './EmptyState.jsx';

function formatCompactVND(value) {
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
  if (value >= 1_000) return `${Math.round(value / 1_000)}K`;
  return String(Math.round(value));
}

export default function RevenueChart({ rows = [], granularity = 'day' }) {
  const [hoveredKey, setHoveredKey] = useState(null);

  const series = useMemo(
    () => aggregateRevenueSeries(rows, granularity),
    [rows, granularity],
  );

  if (series.length === 0) {
    return (
      <EmptyState
        icon="fas fa-chart-bar"
        title="Chưa có dữ liệu doanh thu"
        hint="Chưa phát sinh thanh toán trong khoảng thời gian đã chọn."
      />
    );
  }

  const maxRev = Math.max(...series.map((s) => s.revenue), 1);
  const svgWidth = Math.max(420, series.length * 54);
  const svgHeight = 220;
  const padLeft = 48;
  const padRight = 16;
  const padTop = 18;
  const padBottom = 34;
  const chartW = svgWidth - padLeft - padRight;
  const chartH = svgHeight - padTop - padBottom;
  const step = chartW / series.length;
  const barWidth = Math.min(34, Math.max(14, step * 0.54));

  const gridTicks = [0, 0.25, 0.5, 0.75, 1];
  const hoveredItem = series.find((s) => s.key === hoveredKey) || null;

  return (
    <div className="adm-chart-box">
      {hoveredItem && (
        <div className="adm-chart-tooltip" role="status">
          <strong>{hoveredItem.label}</strong>:{' '}
          {new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(hoveredItem.revenue)}{' '}
          <span className="text-muted">({hoveredItem.orderCount} đơn)</span>
        </div>
      )}

      <div className="adm-chart-scroll">
        <svg
          viewBox={`0 0 ${svgWidth} ${svgHeight}`}
          className="adm-chart-svg"
          role="img"
          aria-label="Biểu đồ doanh thu"
        >
          {gridTicks.map((ratio) => {
            const y = padTop + chartH * (1 - ratio);
            const val = maxRev * ratio;
            return (
              <g key={ratio}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={svgWidth - padRight}
                  y2={y}
                  stroke="#e5e7eb"
                  strokeDasharray={ratio === 0 ? undefined : '3 3'}
                />
                <text
                  x={padLeft - 8}
                  y={y + 4}
                  textAnchor="end"
                  fontSize="10"
                  fill="#9ca3af"
                >
                  {formatCompactVND(val)}
                </text>
              </g>
            );
          })}

          {series.map((item, idx) => {
            const h = Math.max(2, (item.revenue / maxRev) * chartH);
            const x = padLeft + idx * step + (step - barWidth) / 2;
            const y = padTop + chartH - h;
            const isHovered = hoveredKey === item.key;

            return (
              <g
                key={item.key}
                onMouseEnter={() => setHoveredKey(item.key)}
                onMouseLeave={() => setHoveredKey(null)}
                style={{ cursor: 'pointer' }}
              >
                <rect
                  x={x}
                  y={y}
                  width={barWidth}
                  height={h}
                  rx="5"
                  fill={isHovered ? '#ea6c0a' : '#f97316'}
                  opacity={hoveredKey && !isHovered ? 0.65 : 1}
                >
                  <title>
                    {`${item.label}: ${new Intl.NumberFormat('vi-VN').format(item.revenue)}đ (${item.orderCount} đơn)`}
                  </title>
                </rect>
                <text
                  x={x + barWidth / 2}
                  y={svgHeight - 10}
                  textAnchor="middle"
                  fontSize="10.5"
                  fill="#6b7280"
                >
                  {item.label}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}
