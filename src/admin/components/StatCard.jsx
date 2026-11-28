// src/admin/components/StatCard.jsx
// Thẻ KPI tổng quan theo phong cách FoodTown

export default function StatCard({
  label,
  value,
  sub = '',
  icon = 'fas fa-chart-bar',
  variant = 'accent',
  onClick = null,
}) {
  const Tag = onClick ? 'button' : 'div';

  return (
    <Tag
      type={onClick ? 'button' : undefined}
      onClick={onClick || undefined}
      className={`adm-stat adm-stat--${variant}${onClick ? ' adm-stat--clickable' : ''}`}
    >
      <div className="adm-stat__header">
        <div className="adm-stat__icon" aria-hidden="true">
          <i className={icon} />
        </div>
        <span className="adm-stat__label">{label}</span>
      </div>
      <div className="adm-stat__value">{value}</div>
      {sub && <div className="adm-stat__sub">{sub}</div>}
    </Tag>
  );
}
