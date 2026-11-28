// src/admin/components/ConfirmModal.jsx
// Hộp thoại xác nhận hành động quan trọng (hỗ trợ Escape, focus, aria)

import { useEffect, useId, useRef } from 'react';

export default function ConfirmModal({
  title = 'Xác nhận',
  message,
  confirmLabel = 'Xác nhận',
  cancelLabel = 'Hủy',
  onConfirm,
  onCancel,
  loading = false,
}) {
  const titleId = useId();
  const descId = useId();
  const cancelBtnRef = useRef(null);

  useEffect(() => {
    cancelBtnRef.current?.focus();
    function handleEsc(e) {
      if (e.key === 'Escape' && !loading) onCancel?.();
    }
    document.addEventListener('keydown', handleEsc);
    return () => document.removeEventListener('keydown', handleEsc);
  }, [loading, onCancel]);

  return (
    <div
      className="adm-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      aria-describedby={descId}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !loading) onCancel?.();
      }}
    >
      <div className="adm-modal" style={{ maxWidth: 420 }}>
        <div className="adm-modal__header">
          <span id={titleId} className="adm-modal__title">
            <i
              className="fas fa-exclamation-triangle mr-2"
              style={{ color: 'var(--adm-danger)' }}
              aria-hidden="true"
            />
            {title}
          </span>
          <button
            type="button"
            className="adm-modal__close"
            onClick={onCancel}
            disabled={loading}
            aria-label="Đóng"
          >
            ×
          </button>
        </div>
        <div className="adm-modal__body">
          <p
            id={descId}
            className="mb-0"
            style={{ fontSize: 13.5, lineHeight: 1.55, color: 'var(--adm-text-muted)' }}
          >
            {message}
          </p>
        </div>
        <div className="adm-modal__footer">
          <button
            ref={cancelBtnRef}
            type="button"
            className="adm-btn adm-btn--outline"
            onClick={onCancel}
            disabled={loading}
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            className="adm-btn adm-btn--danger"
            onClick={onConfirm}
            disabled={loading}
          >
            {loading ? (
              <>
                <i className="fas fa-spinner fa-spin mr-1" aria-hidden="true" />
                Đang xử lý...
              </>
            ) : (
              confirmLabel
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
