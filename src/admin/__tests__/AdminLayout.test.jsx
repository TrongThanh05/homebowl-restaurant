// src/admin/__tests__/AdminLayout.test.jsx
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route } from 'react-router-dom';

import { LanguageProvider } from '../../i18n/LanguageProvider.jsx';
import { AuthProvider } from '../../context/AuthContext.jsx';
import * as authService from '../../services/authService.js';
import adminApi from '../services/adminApi.js';
import AdminLayout from '../components/AdminLayout.jsx';

vi.mock('../../services/authService.js', () => ({
  login: vi.fn(),
  register: vi.fn(),
  getMe: vi.fn(),
}));

vi.mock('../services/adminApi.js', () => ({
  default: {
    get: vi.fn(),
  },
}));

function renderAdminShell(initialRoute = '/admin') {
  return render(
    <MemoryRouter initialEntries={[initialRoute]}>
      <LanguageProvider>
        <AuthProvider>
          <Routes>
            <Route path="/admin" element={<AdminLayout />}>
              <Route index element={<div data-testid="dummy-dashboard">Dashboard Body</div>} />
              <Route path="kitchen" element={<div data-testid="dummy-kitchen">Kitchen Body</div>} />
              <Route path="orders" element={<div data-testid="dummy-orders">Orders Body</div>} />
            </Route>
          </Routes>
        </AuthProvider>
      </LanguageProvider>
    </MemoryRouter>,
  );
}

describe('AdminLayout, Sidebar Role Filtering & Topbar', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    adminApi.get.mockImplementation((url) => {
      if (url === '/settings') {
        return Promise.resolve({
          data: { data: { restaurant_name: 'Phở House', restaurant_tagline: 'Kitchen & Bar' } },
        });
      }
      if (url === '/admin/dashboard') {
        return Promise.resolve({
          data: { data: { active_orders: 3, pending_reservations: 2 } },
        });
      }
      if (url === '/ingredients/low-stock') {
        return Promise.resolve({
          data: { data: [{ id: 1, name: 'Thịt bò' }] },
        });
      }
      return Promise.resolve({ data: { data: { items: [], meta: { total: 0 } } } });
    });
  });

  it('loads restaurant branding from settings, displays notifications, and toggles collapse & language', async () => {
    const user = userEvent.setup();
    localStorage.setItem('auth_token', 'tok-admin');
    authService.getMe.mockResolvedValueOnce({
      id: 1,
      email: 'admin@restaurant.demo',
      roleName: 'ADMIN',
      full_name: 'Quản trị viên',
    });

    renderAdminShell('/admin');

    expect(await screen.findByText('Phở House')).toBeInTheDocument();
    expect(screen.getByText('Tài khoản & Role')).toBeInTheDocument();
    expect(screen.getByTestId('dummy-dashboard')).toBeInTheDocument();

    // Thông báo tổng hợp (3 + 2 + 1 = 6)
    await waitFor(() => {
      expect(screen.getByLabelText('6 thông báo')).toHaveTextContent('6');
    });

    await user.click(screen.getByRole('button', { name: 'Thông báo' }));
    expect(await screen.findByText('3 đơn hàng đang phục vụ')).toBeInTheDocument();
    expect(screen.getByText('1 nguyên liệu dưới ngưỡng tồn')).toBeInTheDocument();

    // Đổi ngôn ngữ sang EN
    await user.click(screen.getByRole('button', { name: 'EN' }));
    expect(await screen.findByText('Orders')).toBeInTheDocument();

    // Thu gọn sidebar trên desktop
    const collapseBtn = screen.getByRole('button', { name: 'Thu gọn thanh bên' });
    await user.click(collapseBtn);
    expect(localStorage.getItem('adm_sidebar_collapsed')).toBe('1');
    expect(screen.getByRole('button', { name: 'Mở rộng thanh bên' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('hides ADMIN/MANAGER-only links when signed in as CHEF', async () => {
    localStorage.setItem('auth_token', 'tok-chef');
    authService.getMe.mockResolvedValueOnce({
      id: 4,
      email: 'chef@restaurant.demo',
      roleName: 'CHEF',
      full_name: 'Bếp trưởng',
    });

    renderAdminShell('/admin/kitchen');

    expect(await screen.findByTestId('dummy-kitchen')).toBeInTheDocument();
    const sidebarNav = screen.getByRole('navigation', { name: 'Menu quản trị' });
    expect(within(sidebarNav).getByText('Bếp (KDS)')).toBeInTheDocument();
    expect(within(sidebarNav).getByText('Kho nguyên liệu')).toBeInTheDocument();
    expect(within(sidebarNav).queryByText('Dashboard')).not.toBeInTheDocument();
    expect(within(sidebarNav).queryByText('Tài khoản & Role')).not.toBeInTheDocument();
    expect(within(sidebarNav).queryByText('Báo cáo')).not.toBeInTheDocument();
  });
});
