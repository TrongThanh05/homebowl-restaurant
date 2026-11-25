// src/admin/components/AdminSidebar.jsx

import { NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/useAuth.js';

const NAV = [
  {
    section: 'Tổng quan',
    links: [
      { to: '/admin', label: 'Dashboard', icon: 'fas fa-chart-pie', end: true },
    ],
  },
  {
    section: 'Vận hành',
    links: [
      { to: '/admin/tables',       label: 'Quản lý bàn',    icon: 'fas fa-chair' },
      { to: '/admin/orders',       label: 'Đơn hàng',       icon: 'fas fa-receipt' },
      { to: '/admin/reservations', label: 'Đặt bàn',        icon: 'fas fa-calendar-check' },
      { to: '/admin/payments',     label: 'Thanh toán',     icon: 'fas fa-cash-register' },
    ],
  },
  {
    section: 'Thực đơn',
    links: [
      { to: '/admin/menu-categories', label: 'Danh mục',   icon: 'fas fa-layer-group' },
      { to: '/admin/menu-items',      label: 'Món ăn',      icon: 'fas fa-utensils' },
    ],
  },
  {
    section: 'Nhân sự',
    links: [
      { to: '/admin/employees', label: 'Nhân viên',  icon: 'fas fa-id-badge' },
      { to: '/admin/users',     label: 'Tài khoản',  icon: 'fas fa-users-cog', adminOnly: true },
    ],
  },
  {
    section: 'Báo cáo',
    links: [
      { to: '/admin/reports', label: 'Doanh thu', icon: 'fas fa-chart-line' },
    ],
  },
];

export default function AdminSidebar({ open, onClose }) {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const isAdmin = user?.roleName === 'ADMIN';

  function handleSignOut() {
    signOut();
    navigate('/', { replace: true });
  }

  return (
    <aside className={`adm-sidebar${open ? ' open' : ''}`}>
      {/* Brand */}
      <a className="adm-sidebar__brand" href="/admin">
        <div className="adm-sidebar__brand-icon">🍜</div>
        <div>
          <div className="adm-sidebar__brand-text">Hương Việt</div>
          <div className="adm-sidebar__brand-sub">Quản trị nhà hàng</div>
        </div>
      </a>

      {/* Nav */}
      <nav className="adm-sidebar__nav" aria-label="Menu quản trị">
        {NAV.map((group) => (
          <div key={group.section}>
            <div className="adm-sidebar__section">{group.section}</div>
            {group.links.map((link) => {
              if (link.adminOnly && !isAdmin) return null;
              return (
                <NavLink
                  key={link.to}
                  to={link.to}
                  end={link.end}
                  className={({ isActive }) =>
                    `adm-sidebar__link${isActive ? ' active' : ''}`
                  }
                  onClick={onClose}
                >
                  <i className={link.icon} aria-hidden="true" />
                  {link.label}
                </NavLink>
              );
            })}
          </div>
        ))}
      </nav>

      {/* Footer */}
      <div className="adm-sidebar__footer">
        <div style={{ marginBottom: 6, fontWeight: 600, color: '#9baab9', fontSize: 11 }}>
          {user?.email}
        </div>
        <button
          className="adm-btn adm-btn--outline adm-btn--sm"
          style={{ width: '100%', justifyContent: 'center' }}
          onClick={handleSignOut}
        >
          <i className="fas fa-sign-out-alt" aria-hidden="true" /> Đăng xuất
        </button>
      </div>
    </aside>
  );
}
