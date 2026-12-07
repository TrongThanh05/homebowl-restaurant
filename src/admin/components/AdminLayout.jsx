// src/admin/components/AdminLayout.jsx
// Bố cục chung khu vực quản trị: Sidebar cố định, Topbar tiện ích, vùng nội dung

import { useEffect, useState } from 'react';
import { Outlet, useLocation, Navigate } from 'react-router-dom';
import { useAuth } from '../../context/useAuth.js';
import { useLanguage } from '../../i18n/languageContext.js';
import { isAdminRole } from '../../utils/authRoles.js';
import { PAGE_META } from '../constants/navigation.js';
import { useSiteBranding } from '../hooks/useSiteBranding.js';
import { useNotifications } from '../hooks/useNotifications.js';
import Sidebar from './Sidebar.jsx';
import Topbar from './Topbar.jsx';
import LoadingSpinner from './LoadingSpinner.jsx';

const SIDEBAR_COLLAPSED_KEY = 'adm_sidebar_collapsed';

function readCollapsedInitial() {
  try {
    return localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === '1';
  } catch {
    return false;
  }
}

export default function AdminLayout() {
  const { user, loading } = useAuth();
  const { lang, t } = useLanguage();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(readCollapsedInitial);
  const location = useLocation();

  const isAuthorizedStaff = Boolean(user && isAdminRole(user.roleName));
  const branding = useSiteBranding(lang);
  const notifications = useNotifications(isAuthorizedStaff ? user?.roleName : null);

  useEffect(() => {
    if (!mobileOpen) return;
    function onKeyDown(e) {
      if (e.key === 'Escape') setMobileOpen(false);
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [mobileOpen]);

  function handleToggleCollapse() {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(SIDEBAR_COLLAPSED_KEY, next ? '1' : '0');
      } catch {
        /* ignore */
      }
      return next;
    });
  }

  if (loading) {
    return (
      <div className="adm-root d-flex align-items-center justify-content-center" style={{ height: '100vh' }}>
        <LoadingSpinner text="Đang xác thực..." />
      </div>
    );
  }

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
  if (user.must_change_password && location.pathname !== '/admin/profile') {
    return <Navigate to="/admin/profile" replace />;
  }

  // Khớp PAGE_META kể cả route động /admin/orders/:id
  const basePath = location.pathname.startsWith('/admin/orders/')
    ? '/admin/orders'
    : location.pathname;
  const meta = PAGE_META[basePath];
  const resolvedTitle = meta
    ? (t(meta.titleKey) !== meta.titleKey ? t(meta.titleKey) : meta.fallbackTitle)
    : 'Quản trị';

  return (
    <div className={`adm-root${collapsed ? ' adm-root--collapsed' : ''}`}>
      <div className="adm-shell">
        {mobileOpen && (
          <div
            className="adm-mobile-backdrop"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
        )}

        <Sidebar
          open={mobileOpen}
          collapsed={collapsed}
          onClose={() => setMobileOpen(false)}
          branding={branding}
        />

        <div className="adm-content-wrap">
          <Topbar
            pageTitle={resolvedTitle}
            isRootPage={location.pathname === '/admin'}
            collapsed={collapsed}
            onToggleCollapse={handleToggleCollapse}
            onOpenMobileMenu={() => setMobileOpen(true)}
            notifications={notifications}
          />

          <main className="adm-main">
            <Outlet />
          </main>
        </div>
      </div>
    </div>
  );
}
