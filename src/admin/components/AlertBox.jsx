// src/admin/components/AlertBox.jsx
export default function AlertBox({ type = 'error', children }) {
  const icons = {
    error:   'fas fa-exclamation-circle',
    success: 'fas fa-check-circle',
    warn:    'fas fa-exclamation-triangle',
    info:    'fas fa-info-circle',
  };
  return (
    <div className={`adm-alert adm-alert--${type}`} role="alert">
      <i className={icons[type] || icons.info} style={{ marginTop: 2 }} aria-hidden="true" />
      <span>{children}</span>
    </div>
  );
}
