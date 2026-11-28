// src/admin/pages/PlaceholderPage.jsx
// Trang chờ cho các phân hệ sẽ triển khai ở các giai đoạn tiếp theo

import EmptyState from '../components/EmptyState.jsx';

export default function PlaceholderPage({ title, stage, apis }) {
  return (
    <div>
      <div className="adm-page-header">
        <div className="adm-page-header__left">
          <h1 className="adm-page-title">{title}</h1>
          <p className="adm-page-subtitle">
            Phân hệ đang ở lộ trình {stage || 'sắp tới'}
          </p>
        </div>
      </div>

      <div className="adm-card">
        <div className="adm-card__body">
          <EmptyState
            icon="fas fa-tools"
            title={`${title} đang được chuẩn bị`}
            hint={apis ? `API dự kiến: ${apis}` : 'Sẽ được hoàn thiện trong giai đoạn tiếp theo của kế hoạch.'}
          />
        </div>
      </div>
    </div>
  );
}
