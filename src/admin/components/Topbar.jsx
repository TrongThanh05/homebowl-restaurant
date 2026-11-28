// src/admin/components/Topbar.jsx
// Topbar chuẩn FoodTown: toggle sidebar, breadcrumb, tìm nhanh, vi/en, thông báo, avatar menu

import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/useAuth.js';
import { useLanguage } from '../../i18n/languageContext.js';
import { NAV_SECTIONS, canRoleAccess } from '../constants/navigation.js';
import { resolveImage } from '../utils/adminFormat.js';
import StatusBadge from './StatusBadge.jsx';

export default function Topbar({
  pageTitle = 'Dashboard',
  isRootPage = false,
  collapsed = false,
  onToggleCollapse,
  onOpenMobileMenu,
  notifications = { items: [], totalCount: 0, loading: false, refresh: () => {} },
}) {
  const { user, signOut } = useAuth();
  const { lang, setLang } = useLanguage();
  const navigate = useNavigate();

  const [quickQuery, setQuickQuery] = useState('');
  const [notifOpen, setNotifOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);

  const notifRef = useRef(null);
  const userMenuRef = useRef(null);

  useEffect(() => {
    function handleOutside(e) {
      if (notifRef.current && !notifRef.current.contains(e.target)) {
        setNotifOpen(false);
      }
      if (userMenuRef.current && !userMenuRef.current.contains(e.target)) {
        setUserMenuOpen(false);
      }
    }
    function handleEsc(e) {
      if (e.key === 'Escape') {
        setNotifOpen(false);
        setUserMenuOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, []);

  const roleName = user?.roleName;
  const initials = (user?.full_name || user?.email || 'A').slice(0, 2).toUpperCase();

  // Danh sách các trang hợp lệ để gợi ý tìm nhanh
  const searchableRoutes = NAV_SECTIONS.flatMap((sec) => sec.items).filter((item) =>
    canRoleAccess(roleName, item.roles),
  );

  function handleQuickSearchSubmit(e) {
    e.preventDefault();
    const q = quickQuery.trim().toLowerCase();
    if (!q) return;

    const matchedRoute = searchableRoutes.find((item) =>
      item.fallbackLabel.toLowerCase().includes(q),
    );
    if (matchedRoute) {
      navigate(matchedRoute.to);
      setQuickQuery('');
      return;
    }

    if (canRoleAccess(roleName, ['ADMIN', 'MANAGER', 'WAITER', 'CASHIER'])) {
      navigate(`/admin/orders?search=${encodeURIComponent(quickQuery.trim())}`);
    } else if (canRoleAccess(roleName, ['CHEF'])) {
      navigate('/admin/kitchen');
    }
  }

  function handleSignOut() {
    setUserMenuOpen(false);
    signOut();
    navigate('/', { replace: true });
  }

  return (
    <header className="adm-topbar">
      {/* Nút toggle drawer mobile */}
      <button
        type="button"
        className="adm-topbar__menu-btn"
        onClick={onOpenMobileMenu}
        aria-label="Mở menu"
      >
        <i className="fas fa-bars" aria-hidden="true" />
      </button>

      {/* Nút thu gọn / mở rộng sidebar trên desktop */}
      <button
        type="button"
        className="adm-topbar__collapse-btn d-none d-md-inline-flex"
        onClick={onToggleCollapse}
        aria-label={collapsed ? 'Mở rộng thanh bên' : 'Thu gọn thanh bên'}
        aria-pressed={collapsed}
        title={collapsed ? 'Mở rộng thanh bên' : 'Thu gọn thanh bên'}
      >
        <i className={`fas ${collapsed ? 'fa-indent' : 'fa-outdent'}`} aria-hidden="true" />
      </button>

      {/* Breadcrumb */}
      <nav className="adm-topbar__breadcrumb" aria-label="Breadcrumb">
        <Link to="/admin">Dashboard</Link>
        {!isRootPage && (
          <>
            <span className="adm-topbar__breadcrumb-sep" aria-hidden="true">/</span>
            <span className="adm-topbar__breadcrumb-cur">{pageTitle}</span>
          </>
        )}
      </nav>

      {/* Ô tìm kiếm nhanh */}
      <form
        className="adm-topbar__search d-none d-lg-flex"
        onSubmit={handleQuickSearchSubmit}
        role="search"
      >
        <i className="fas fa-search adm-search-icon" aria-hidden="true" />
        <input
          type="search"
          className="adm-input adm-input--search adm-topbar__search-input"
          placeholder={lang === 'en' ? 'Quick jump or search...' : 'Tìm nhanh trang, đơn hàng...'}
          aria-label="Tìm kiếm nhanh"
          value={quickQuery}
          onChange={(e) => setQuickQuery(e.target.value)}
        />
      </form>

      {/* Các nút tiện ích bên phải */}
      <div className="adm-topbar__actions d-flex align-items-center adm-gap-2">
        {/* Chuyển ngôn ngữ vi/en */}
        <div className="adm-lang-switch" role="group" aria-label="Chuyển ngôn ngữ">
          <button
            type="button"
            className={`adm-lang-btn${lang === 'vi' ? ' active' : ''}`}
            onClick={() => setLang('vi')}
            aria-pressed={lang === 'vi'}
          >
            VI
          </button>
          <button
            type="button"
            className={`adm-lang-btn${lang === 'en' ? ' active' : ''}`}
            onClick={() => setLang('en')}
            aria-pressed={lang === 'en'}
          >
            EN
          </button>
        </div>

        {/* Chuông thông báo */}
        <div className="position-relative" ref={notifRef}>
          <button
            type="button"
            className="adm-topbar__icon-btn"
            onClick={() => setNotifOpen((v) => !v)}
            aria-label="Thông báo"
            aria-expanded={notifOpen}
            aria-haspopup="true"
          >
            <i className="fas fa-bell" aria-hidden="true" />
            {notifications.totalCount > 0 && (
              <span className="adm-notif-dot" aria-label={`${notifications.totalCount} thông báo`}>
                {notifications.totalCount > 99 ? '99+' : notifications.totalCount}
              </span>
            )}
          </button>

          {notifOpen && (
            <div className="adm-dropdown adm-dropdown--notif" role="menu" aria-label="Danh sách thông báo">
              <div className="adm-dropdown__head d-flex align-items-center justify-content-between">
                <span>{lang === 'en' ? 'Notifications' : 'Thông báo'}</span>
                <button
                  type="button"
                  className="adm-btn adm-btn--outline adm-btn--sm"
                  onClick={notifications.refresh}
                  disabled={notifications.loading}
                >
                  <i className={`fas fa-sync-alt${notifications.loading ? ' fa-spin' : ''}`} aria-hidden="true" />
                </button>
              </div>
              <div className="adm-dropdown__body">
                {notifications.items.length === 0 ? (
                  <div className="adm-dropdown__empty">
                    {lang === 'en' ? 'No new alerts' : 'Không có cảnh báo mới'}
                  </div>
                ) : (
                  notifications.items.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      className="adm-notif-item"
                      onClick={() => {
                        setNotifOpen(false);
                        navigate(item.to);
                      }}
                    >
                      <span className={`adm-notif-item__icon adm-notif-item__icon--${item.type}`}>
                        <i className={item.icon} aria-hidden="true" />
                      </span>
                      <span className="adm-notif-item__text">
                        {lang === 'en' ? item.titleEn : item.titleVi}
                      </span>
                    </button>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        {/* Avatar + menu (Hồ sơ, Đăng xuất) */}
        <div className="position-relative" ref={userMenuRef}>
          <button
            type="button"
            className="adm-topbar__user-trigger"
            onClick={() => setUserMenuOpen((v) => !v)}
            aria-expanded={userMenuOpen}
            aria-haspopup="menu"
            aria-label="Menu tài khoản"
          >
            <div className="adm-topbar__avatar" aria-hidden="true">
              {user?.avatar ? (
                <img src={resolveImage(user.avatar)} alt="" className="adm-avatar-img" />
              ) : (
                initials
              )}
            </div>
            <div className="d-none d-md-flex flex-column text-left">
              <span className="adm-topbar__username">{user?.full_name || user?.email}</span>
              <span className="adm-topbar__role">{roleName}</span>
            </div>
            <i className="fas fa-chevron-down adm-topbar__caret d-none d-md-inline" aria-hidden="true" />
          </button>

          {userMenuOpen && (
            <div className="adm-dropdown adm-dropdown--user" role="menu">
              <div className="adm-dropdown__head">
                <div className="font-weight-bold text-truncate">{user?.email}</div>
                <div className="mt-1">
                  <StatusBadge status="ACTIVE" label={roleName} variant="accent" />
                </div>
              </div>
              <Link
                to="/admin/profile"
                className="adm-dropdown__item"
                role="menuitem"
                onClick={() => setUserMenuOpen(false)}
              >
                <i className="fas fa-user-cog" aria-hidden="true" />
                <span>{lang === 'en' ? 'Profile & Settings' : 'Hồ sơ cá nhân'}</span>
              </Link>
              <button
                type="button"
                className="adm-dropdown__item adm-dropdown__item--danger"
                role="menuitem"
                onClick={handleSignOut}
              >
                <i className="fas fa-sign-out-alt" aria-hidden="true" />
                <span>{lang === 'en' ? 'Sign out' : 'Đăng xuất'}</span>
              </button>
            </div>
          )}
        </div>

        {/* Nút đăng xuất nhanh */}
        <button
          type="button"
          className="adm-topbar__btn"
          onClick={handleSignOut}
          title="Đăng xuất"
          aria-label="Đăng xuất"
        >
          <i className="fas fa-sign-out-alt" aria-hidden="true" />
        </button>
      </div>
    </header>
  );
}
