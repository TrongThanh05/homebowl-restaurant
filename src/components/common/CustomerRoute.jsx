// src/components/common/CustomerRoute.jsx
// Guard: yêu cầu đăng nhập với role CUSTOMER

import { Navigate } from 'react-router-dom';
import { useAuth } from '../../context/useAuth.js';
import { isAdminRole, isCustomerRole } from '../../utils/authRoles.js';

export default function CustomerRoute({ children }) {
  const { user, loading } = useAuth();
  if (loading) return null;
  if (!user) return <Navigate to="/" replace state={{ openLogin: true }} />;
  if (isAdminRole(user.roleName)) return <Navigate to="/admin" replace />;
  if (!isCustomerRole(user.roleName)) return <Navigate to="/" replace />;
  return children;
}
