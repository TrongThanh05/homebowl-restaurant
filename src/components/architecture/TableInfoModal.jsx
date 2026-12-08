// src/components/architecture/TableInfoModal.jsx
// Bootstrap 4 modal displaying dining table code, capacity, area, and status

import { useEffect } from 'react';

const STATUS_BADGE = {
  AVAILABLE: { label: 'Còn trống', className: 'badge-success' },
  OCCUPIED: { label: 'Đang dùng', className: 'badge-danger' },
  RESERVED: { label: 'Đã đặt', className: 'badge-warning' },
  OUT_OF_SERVICE: { label: 'Ngưng phục vụ', className: 'badge-secondary' },
};

export default function TableInfoModal({ table, show, onClose }) {
  const isOpen = Boolean(show && table);

  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const statusInfo =
    STATUS_BADGE[table.status] || {
      label: table.status || 'Không rõ',
      className: 'badge-info',
    };

  return (
    <>
      <div className="modal-backdrop fade show" onClick={onClose} />
      <div
        className="modal fade show d-block"
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="table-info-modal-title"
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose?.();
        }}
      >
        <div className="modal-dialog modal-dialog-centered" role="document">
          <div className="modal-content">
            <div className="modal-header">
              <h5 className="modal-title" id="table-info-modal-title">
                Thông tin bàn {table.code}
              </h5>
              <button
                type="button"
                className="close"
                onClick={onClose}
                aria-label="Đóng thông tin bàn"
              >
                <span aria-hidden="true">&times;</span>
              </button>
            </div>
            <div className="modal-body">
              <dl className="row mb-0">
                <dt className="col-sm-4">Mã bàn</dt>
                <dd className="col-sm-8 font-weight-bold">{table.code}</dd>

                <dt className="col-sm-4">Khu vực</dt>
                <dd className="col-sm-8">{table.area || 'Chưa phân khu'}</dd>

                <dt className="col-sm-4">Sức chứa</dt>
                <dd className="col-sm-8">{table.capacity} người</dd>

                <dt className="col-sm-4">Trạng thái</dt>
                <dd className="col-sm-8">
                  <span className={`badge ${statusInfo.className} px-2 py-1`}>
                    {statusInfo.label}
                  </span>
                </dd>
              </dl>
            </div>
            <div className="modal-footer">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={onClose}
                aria-label="Đóng"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
