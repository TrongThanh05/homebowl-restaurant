// src/admin/components/AlertBox.jsx
export default function AlertBox({ type = 'error', children }) {
  const icons = { error: '⚠', success: '✓', warn: '!', info: 'ℹ' };
  return (
    <div className={`adm-alert adm-alert--${type}`} role="alert">
      <span aria-hidden="true">{icons[type]}</span>
      <span>{children}</span>
    </div>
  );
}
