// src/admin/components/EmptyState.jsx
// Hiển thị trạng thái trống chuẩn hóa cho bảng / danh sách / widget

export default function EmptyState({
  icon = 'fas fa-inbox',
  title = 'Chưa có dữ liệu',
  hint = '',
  action = null,
}) {
  return (
    <div className="adm-empty">
      <i className={`${icon} adm-empty__icon`} aria-hidden="true" />
      <div className="adm-empty__text">{title}</div>
      {hint && <div className="adm-empty__hint">{hint}</div>}
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}
