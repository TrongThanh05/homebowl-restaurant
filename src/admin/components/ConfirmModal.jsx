// src/admin/components/ConfirmModal.jsx
export default function ConfirmModal({ title, message, onConfirm, onCancel, loading }) {
  return (
    <div className="adm-modal-backdrop" role="dialog" aria-modal="true">
      <div className="adm-modal" style={{ maxWidth: 360 }}>
        <div className="adm-modal__header">
          <span className="adm-modal__title">{title || 'Xác nhận'}</span>
          <button className="adm-modal__close" onClick={onCancel} aria-label="Đóng">×</button>
        </div>
        <div className="adm-modal__body">
          <p style={{ margin: 0, fontSize: 14 }}>{message}</p>
        </div>
        <div className="adm-modal__footer">
          <button className="adm-btn adm-btn--outline" onClick={onCancel} disabled={loading}>
            Hủy
          </button>
          <button className="adm-btn adm-btn--danger" onClick={onConfirm} disabled={loading}>
            {loading ? 'Đang xử lý...' : 'Xác nhận'}
          </button>
        </div>
      </div>
    </div>
  );
}
