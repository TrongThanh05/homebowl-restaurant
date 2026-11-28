// src/admin/components/LoadingSpinner.jsx
// Trạng thái đang tải tái sử dụng cho các màn hình quản trị

export default function LoadingSpinner({ text = 'Đang tải...', size = 'md', inline = false }) {
  if (inline) {
    return (
      <span className="d-inline-flex align-items-center adm-gap-2" role="status">
        <span
          className={`adm-spinner${size === 'sm' ? ' adm-spinner--sm' : ''}`}
          aria-hidden="true"
        />
        {text && <span>{text}</span>}
      </span>
    );
  }

  return (
    <div className="adm-loading" role="status" aria-live="polite">
      <div
        className={`adm-spinner${size === 'sm' ? ' adm-spinner--sm' : ''}`}
        aria-hidden="true"
      />
      {text && <span>{text}</span>}
    </div>
  );
}
