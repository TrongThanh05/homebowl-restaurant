// src/admin/components/AdminLayout.jsx

import { useState } from 'react';
import { Outlet, useLocation, Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/useAuth.js';
import { isAdminRole } from '../../utils/authRoles.js';
import AdminSidebar from './AdminSidebar.jsx';
import Spinner from './Spinner.jsx';

// Map path → tên tiếng Việt cho topbar
const PAGE_TITLES = {
  '/admin':                 'Tổng quan',
  '/admin/tables':          'Quản lý bàn',
  '/admin/orders':          'Đơn hàng',
  '/admin/reservations':    'Đặt bàn',
  '/admin/payments':        'Thanh toán',
  '/admin/menu-categories': 'Danh mục thực đơn',
  '/admin/menu-items':      'Món ăn',
  '/admin/employees':       'Nhân viên',
  '/admin/users':           'Tài khoản hệ thống',
  '/admin/reports':         'Báo cáo doanh thu',
};

export default function AdminLayout() {
  const { user, loading, signOut } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  if (loading) return (
    <div className="adm-root" style={{ height: '100vh' }}>
      <Spinner text="Đang xác thực..." />
    </div>
  );

  if (!user) {
    return (
      <Navigate
        to="/"
        replace
        state={{ openLogin: true, returnTo: `${location.pathname}${location.search}` }}
      />
    );
  }
  if (!isAdminRole(user.roleName)) return <Navigate to="/" replace />;

  function handleSignOut() {
    signOut();
    navigate('/', { replace: true });
  }

  const title = PAGE_TITLES[location.pathname] || 'Quản trị';
  const initials = (user.email || 'A').slice(0, 1).toUpperCase();

  return (
    <div className="adm-root">
      <div className="adm-shell">
        {/* Overlay mobile */}
        {sidebarOpen && (
          <div
            style={{ position: 'fixed', inset: 0, zIndex: 199, background: 'rgba(0,0,0,.3)' }}
            onClick={() => setSidebarOpen(false)}
          />
        )}

        <AdminSidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />

        <div style={{ flex: 1 }}>
          {/* Topbar */}
          <header className="adm-topbar">
            <button
              className="adm-topbar__menu-btn"
              onClick={() => setSidebarOpen(true)}
              aria-label="Mở menu"
            >
              <i className="fas fa-bars" />
            </button>
            <span className="adm-topbar__title">{title}</span>
            <div className="adm-topbar__user">
              <div className="adm-topbar__avatar" aria-hidden="true">{initials}</div>
              <span className="d-none d-md-inline">{user.roleName}</span>
              <button className="adm-topbar__btn" onClick={handleSignOut} title="Đăng xuất">
                <i className="fas fa-sign-out-alt" />
              </button>
            </div>
          </header>

          {/* Page content */}
          <main className="adm-main">
            <Outlet />
          </main>
        </div>
      </div>
    </div>
  );
}
