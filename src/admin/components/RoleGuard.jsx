// src/admin/components/RoleGuard.jsx
// Kiểm soát truy cập UI theo vai trò (quyền thật luôn được backend kiểm tra)

import { Link } from 'react-router-dom';
import { useAuth } from '../../context/useAuth.js';
import { canRoleAccess, getDefaultAdminRoute } from '../constants/navigation.js';
import AlertBox from './AlertBox.jsx';

export default function RoleGuard({ roles, children }) {
  const { user } = useAuth();
  const roleName = user?.roleName;

  if (canRoleAccess(roleName, roles)) {
    return children;
  }

  const fallbackRoute = getDefaultAdminRoute(roleName);

  return (
    <div className="adm-card">
      <div className="adm-card__body">
        <AlertBox type="warn">
          Tài khoản vai trò <strong>{roleName}</strong> không có quyền truy cập màn hình này.
        </AlertBox>
        <Link to={fallbackRoute} className="adm-btn adm-btn--primary">
          <i className="fas fa-arrow-left" aria-hidden="true" />
          Quay về trang phù hợp
        </Link>
      </div>
    </div>
  );
}
