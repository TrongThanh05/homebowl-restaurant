// src/admin/components/FormModal.jsx
// Modal dùng chung cho form tạo mới / chỉnh sửa chuẩn accessibility

import { useEffect, useId, useRef } from 'react';

export default function FormModal({
  title,
  onClose,
  onSubmit,
  submitLabel = 'Lưu thay đổi',
  cancelLabel = 'Hủy',
  loading = false,
  maxWidth = 540,
  footer = undefined,
  children,
}) {
  const titleId = useId();
  const dialogRef = useRef(null);

  useEffect(() => {
    function onKeyDown(e) {
      if (e.key === 'Escape' && !loading) {
        onClose?.();
      }
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [loading, onClose]);

  useEffect(() => {
    const firstInput = dialogRef.current?.querySelector(
      'input:not([disabled]), select:not([disabled]), textarea:not([disabled])',
    );
    if (firstInput) {
      firstInput.focus();
    }
  }, []);

  const hasForm = typeof onSubmit === 'function';

  const content = (
    <>
      <div className="adm-modal__header">
        <h2 id={titleId} className="adm-modal__title m-0">
          {title}
        </h2>
        <button
          type="button"
          className="adm-modal__close"
          onClick={onClose}
          disabled={loading}
          aria-label="Đóng"
        >
          ×
        </button>
      </div>

      <div className="adm-modal__body">{children}</div>

      {footer !== undefined ? (
        footer
      ) : (
        <div className="adm-modal__footer">
          <button
            type="button"
            className="adm-btn adm-btn--outline"
            onClick={onClose}
            disabled={loading}
          >
            {cancelLabel}
          </button>
          {hasForm && (
            <button
              type="submit"
              className="adm-btn adm-btn--primary"
              disabled={loading}
            >
              {loading ? (
                <>
                  <i className="fas fa-spinner fa-spin" aria-hidden="true" />
                  <span>Đang lưu...</span>
                </>
              ) : (
                submitLabel
              )}
            </button>
          )}
        </div>
      )}
    </>
  );

  return (
    <div
      className="adm-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !loading) {
          onClose?.();
        }
      }}
    >
      <div
        ref={dialogRef}
        className="adm-modal"
        style={{ maxWidth }}
      >
        {hasForm ? (
          <form onSubmit={onSubmit} noValidate className="d-flex flex-column h-100">
            {content}
          </form>
        ) : (
          content
        )}
      </div>
    </div>
  );
}
