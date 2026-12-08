// src/admin/constants/navigation.js
// Cấu hình menu điều hướng, phân quyền hiển thị theo role và metadata trang

import { ADMIN_ROLES } from '../../utils/authRoles.js';

export const ALL_STAFF_ROLES = ADMIN_ROLES;

export const NAV_SECTIONS = [
  {
    id: 'main',
    labelKey: 'admin.nav.section.main',
    fallbackLabel: 'Tổng quan',
    items: [
      {
        to: '/admin',
        end: true,
        labelKey: 'admin.nav.dashboard',
        fallbackLabel: 'Dashboard',
        icon: 'fas fa-th-large',
        roles: ['ADMIN', 'MANAGER'],
      },
      {
        to: '/admin/orders',
        labelKey: 'admin.nav.orders',
        fallbackLabel: 'Đơn hàng',
        icon: 'fas fa-receipt',
        roles: ['ADMIN', 'MANAGER', 'WAITER', 'CASHIER'],
      },
      {
        to: '/admin/kitchen',
        labelKey: 'admin.nav.kitchen',
        fallbackLabel: 'Bếp (KDS)',
        icon: 'fas fa-fire-alt',
        roles: ['ADMIN', 'MANAGER', 'CHEF'],
      },
      {
        to: '/admin/tables',
        labelKey: 'admin.nav.tables',
        fallbackLabel: 'Sơ đồ bàn',
        icon: 'fas fa-chair',
        roles: ['ADMIN', 'MANAGER', 'WAITER', 'CASHIER'],
      },
      {
        to: '/admin/reservations',
        labelKey: 'admin.nav.reservations',
        fallbackLabel: 'Đặt bàn',
        icon: 'fas fa-calendar-check',
        roles: ['ADMIN', 'MANAGER', 'WAITER'],
      },
      {
        to: '/admin/payments',
        labelKey: 'admin.nav.payments',
        fallbackLabel: 'Thanh toán',
        icon: 'fas fa-cash-register',
        roles: ['ADMIN', 'MANAGER', 'CASHIER'],
      },
    ],
  },
  {
    id: 'restaurant',
    labelKey: 'admin.nav.section.restaurant',
    fallbackLabel: 'Nhà hàng',
    items: [
      {
        to: '/admin/menu-categories',
        labelKey: 'admin.nav.menuCategories',
        fallbackLabel: 'Danh mục món',
        icon: 'fas fa-layer-group',
        roles: ['ADMIN', 'MANAGER'],
      },
      {
        to: '/admin/menu-items',
        labelKey: 'admin.nav.menuItems',
        fallbackLabel: 'Thực đơn món',
        icon: 'fas fa-utensils',
        roles: ['ADMIN', 'MANAGER'],
      },
      {
        to: '/admin/inventory',
        labelKey: 'admin.nav.inventory',
        fallbackLabel: 'Kho nguyên liệu',
        icon: 'fas fa-boxes',
        roles: ['ADMIN', 'MANAGER', 'CHEF'],
      },
      {
        to: '/admin/customers',
        labelKey: 'admin.nav.customers',
        fallbackLabel: 'Khách hàng & Đánh giá',
        icon: 'fas fa-user-friends',
        roles: ['ADMIN', 'MANAGER'],
      },
    ],
  },
  {
    id: 'people_cms',
    labelKey: 'admin.nav.section.system',
    fallbackLabel: 'Quản trị & Nội dung',
    items: [
      {
        to: '/admin/employees',
        labelKey: 'admin.nav.employees',
        fallbackLabel: 'Nhân viên',
        icon: 'fas fa-id-badge',
        roles: ['ADMIN', 'MANAGER'],
      },
      {
        to: '/admin/users',
        labelKey: 'admin.nav.users',
        fallbackLabel: 'Tài khoản & Role',
        icon: 'fas fa-user-shield',
        roles: ['ADMIN'],
      },
      {
        to: '/admin/cms',
        labelKey: 'admin.nav.cms',
        fallbackLabel: 'Nội dung website',
        icon: 'fas fa-globe',
        roles: ['ADMIN', 'MANAGER'],
      },
      {
        to: '/admin/facility-layout',
        labelKey: 'admin.nav.facilityLayout',
        fallbackLabel: 'Bố trí cơ sở vật chất',
        icon: 'fas fa-cubes',
        roles: ['ADMIN', 'MANAGER'],
      },
      {
        to: '/admin/reports',
        labelKey: 'admin.nav.reports',
        fallbackLabel: 'Báo cáo',
        icon: 'fas fa-chart-line',
        roles: ['ADMIN', 'MANAGER'],
      },
      {
        to: '/admin/profile',
        labelKey: 'admin.nav.profile',
        fallbackLabel: 'Hồ sơ & Cài đặt',
        icon: 'fas fa-cog',
        roles: ALL_STAFF_ROLES,
      },
    ],
  },
];

export const PAGE_META = {
  '/admin':                 { titleKey: 'admin.nav.dashboard',      fallbackTitle: 'Dashboard',             subKey: 'admin.sub.dashboard',      fallbackSub: 'Tổng quan vận hành & doanh thu' },
  '/admin/orders':          { titleKey: 'admin.nav.orders',         fallbackTitle: 'Đơn hàng',              subKey: 'admin.sub.orders',         fallbackSub: 'Theo dõi và xử lý đơn gọi món' },
  '/admin/kitchen':         { titleKey: 'admin.nav.kitchen',        fallbackTitle: 'Bếp (KDS)',             subKey: 'admin.sub.kitchen',        fallbackSub: 'Bảng điều phối chế biến theo trạng thái' },
  '/admin/tables':          { titleKey: 'admin.nav.tables',         fallbackTitle: 'Sơ đồ bàn',             subKey: 'admin.sub.tables',         fallbackSub: 'Quản lý bàn ăn theo khu vực & trạng thái' },
  '/admin/reservations':    { titleKey: 'admin.nav.reservations',   fallbackTitle: 'Đặt bàn',               subKey: 'admin.sub.reservations',   fallbackSub: 'Xác nhận, gán bàn và theo dõi lịch đặt' },
  '/admin/payments':        { titleKey: 'admin.nav.payments',       fallbackTitle: 'Thanh toán',            subKey: 'admin.sub.payments',       fallbackSub: 'Lịch sử giao dịch và thu ngân' },
  '/admin/menu-categories': { titleKey: 'admin.nav.menuCategories', fallbackTitle: 'Danh mục thực đơn',     subKey: 'admin.sub.menuCategories', fallbackSub: 'Phân loại nhóm món & bản dịch' },
  '/admin/menu-items':      { titleKey: 'admin.nav.menuItems',      fallbackTitle: 'Thực đơn món ăn',       subKey: 'admin.sub.menuItems',      fallbackSub: 'Quản lý món ăn, giá và trạng thái phục vụ' },
  '/admin/inventory':       { titleKey: 'admin.nav.inventory',      fallbackTitle: 'Kho & Nhà cung cấp',    subKey: 'admin.sub.inventory',      fallbackSub: 'Tồn kho, cảnh báo dưới ngưỡng và phiếu kho' },
  '/admin/customers':       { titleKey: 'admin.nav.customers',      fallbackTitle: 'Khách hàng & Đánh giá', subKey: 'admin.sub.customers',      fallbackSub: 'Kiểm duyệt đánh giá và thông tin khách hàng' },
  '/admin/employees':       { titleKey: 'admin.nav.employees',      fallbackTitle: 'Nhân viên',             subKey: 'admin.sub.employees',      fallbackSub: 'Quản lý hồ sơ nhân sự nhà hàng' },
  '/admin/users':           { titleKey: 'admin.nav.users',          fallbackTitle: 'Tài khoản & Phân quyền',subKey: 'admin.sub.users',          fallbackSub: 'Quản lý tài khoản đăng nhập và vai trò' },
  '/admin/cms':             { titleKey: 'admin.nav.cms',            fallbackTitle: 'Nội dung website',      subKey: 'admin.sub.cms',            fallbackSub: 'Blog, sự kiện, thư viện ảnh, cài đặt & newsletter' },
  '/admin/facility-layout': { titleKey: 'admin.nav.facilityLayout', fallbackTitle: 'Bố trí cơ sở vật chất', subKey: 'admin.sub.facilityLayout', fallbackSub: 'Quản lý sơ đồ 3D cổng, cửa sổ, quầy order, bếp & bàn ăn' },
  '/admin/reports':         { titleKey: 'admin.nav.reports',        fallbackTitle: 'Báo cáo doanh thu',     subKey: 'admin.sub.reports',        fallbackSub: 'Phân tích doanh thu và món bán chạy' },
  '/admin/profile':         { titleKey: 'admin.nav.profile',        fallbackTitle: 'Hồ sơ & Cài đặt',       subKey: 'admin.sub.profile',        fallbackSub: 'Thông tin tài khoản và tùy chọn giao diện' },
};

/**
 * Trả về route mặc định hợp lệ đầu tiên theo vai trò của người dùng.
 */
export function getDefaultAdminRoute(roleName) {
  switch (roleName) {
    case 'CHEF':
      return '/admin/kitchen';
    case 'WAITER':
      return '/admin/orders';
    case 'CASHIER':
      return '/admin/payments';
    case 'ADMIN':
    case 'MANAGER':
    default:
      return '/admin';
  }
}

export function canRoleAccess(roleName, allowedRoles) {
  if (!allowedRoles || allowedRoles.length === 0) return true;
  return Boolean(roleName && allowedRoles.includes(roleName));
}
