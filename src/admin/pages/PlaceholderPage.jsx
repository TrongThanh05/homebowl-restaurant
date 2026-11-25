// src/admin/pages/PlaceholderPage.jsx
// Trang giữ chỗ cho các module chưa làm

export default function PlaceholderPage({ title }) {
  return (
    <div className="adm-card">
      <div className="adm-card__body adm-empty">
        <div className="adm-empty__icon">🚧</div>
        <div className="adm-empty__text" style={{ fontWeight: 600 }}>{title || 'Module đang phát triển'}</div>
        <div className="adm-empty__hint">Sẽ được bổ sung trong module tiếp theo.</div>
      </div>
    </div>
  );
}
