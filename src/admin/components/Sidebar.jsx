// src/admin/components/Sidebar.jsx
// Sidebar trái cố định (thu gọn/mở rộng trên desktop, drawer trượt trên mobile)

import { NavLink, Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/useAuth.js';
import { useLanguage } from '../../i18n/languageContext.js';
import { NAV_SECTIONS, canRoleAccess } from '../constants/navigation.js';
import { resolveImage } from '../utils/adminFormat.js';

export default function Sidebar({
  open = false,
  collapsed = false,
  onClose,
  branding = { name: 'HomeBowl', subtitle: 'Restaurant Admin', logoUrl: '' },
}) {
  const { user, signOut } = useAuth();
  const { t } = useLanguage();
  const navigate = useNavigate();

  const roleName = user?.roleName;
  const initials = (user?.full_name || user?.email || 'A').slice(0, 2).toUpperCase();

  function handleSignOut() {
    signOut();
    navigate('/', { replace: true });
  }

  return (
    <aside
      className={`adm-sidebar${open ? ' open' : ''}${collapsed ? ' adm-sidebar--collapsed' : ''}`}
      aria-label={t('admin.sidebar.aria', {}) !== 'admin.sidebar.aria' ? t('admin.sidebar.aria') : 'Thanh điều hướng quản trị'}
    >
      {/* Logo + tên nhà hàng (từ site_settings) */}
      <Link className="adm-sidebar__brand" to="/admin" onClick={onClose} title={branding.name}>
        <div className="adm-sidebar__brand-icon" aria-hidden="true">
          {branding.logoUrl ? (
            <img src={resolveImage(branding.logoUrl)} alt="" className="adm-sidebar__brand-img" />
          ) : (
            <i className="fas fa-utensils" />
          )}
        </div>
        {!collapsed && (
          <div className="adm-sidebar__brand-meta">
            <div className="adm-sidebar__brand-text text-truncate">{branding.name}</div>
            <div className="adm-sidebar__brand-sub text-truncate">{branding.subtitle}</div>
          </div>
        )}
      </Link>

      {/* Nhóm menu phân quyền hiển thị theo role */}
      <nav className="adm-sidebar__nav" aria-label="Menu quản trị">
        {NAV_SECTIONS.map((section) => {
          const visibleItems = section.items.filter((item) =>
            canRoleAccess(roleName, item.roles),
          );
          if (visibleItems.length === 0) return null;

          const sectionLabel = t(section.labelKey);
          const resolvedSection =
            sectionLabel && sectionLabel !== section.labelKey
              ? sectionLabel
              : section.fallbackLabel;

          return (
            <div key={section.id} className="adm-sidebar__group">
              {!collapsed && (
                <div className="adm-sidebar__section">{resolvedSection}</div>
              )}
              {visibleItems.map((item) => {
                const translated = t(item.labelKey);
                const label =
                  translated && translated !== item.labelKey
                    ? translated
                    : item.fallbackLabel;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    title={collapsed ? label : undefined}
                    className={({ isActive }) =>
                      `adm-sidebar__link${isActive ? ' active' : ''}`
                    }
                    onClick={onClose}
                  >
                    <i className={item.icon} aria-hidden="true" />
                    {!collapsed && <span className="adm-sidebar__link-text">{label}</span>}
                  </NavLink>
                );
              })}
            </div>
          );
        })}
      </nav>

      {/* Chân sidebar: thông tin nhân viên + đăng xuất */}
      <div className="adm-sidebar__footer">
        <div className="adm-sidebar__user">
          <div className="adm-sidebar__user-avatar" aria-hidden="true">
            {user?.avatar ? (
              <img src={resolveImage(user.avatar)} alt="" className="adm-avatar-img" />
            ) : (
              initials
            )}
          </div>
          {!collapsed && (
            <div className="adm-sidebar__user-info">
              <div className="adm-sidebar__user-email" title={user?.email}>
                {user?.full_name || user?.email}
              </div>
              <div className="adm-sidebar__user-role">{roleName}</div>
            </div>
          )}
        </div>

        <button
          type="button"
          className="adm-btn adm-btn--outline adm-btn--sm w-100 justify-content-center"
          onClick={handleSignOut}
          aria-label="Đăng xuất khỏi quản trị"
        >
          <i className="fas fa-sign-out-alt" aria-hidden="true" />
          {!collapsed && <span>Đăng xuất</span>}
        </button>
      </div>
    </aside>
  );
}
