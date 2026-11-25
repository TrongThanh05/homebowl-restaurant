// src/__tests__/authFlow.test.jsx
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';

import { LanguageProvider } from '../i18n/LanguageProvider';
import { AuthProvider } from '../context/AuthContext';
import { useAuth } from '../context/useAuth';
import Header from '../components/layout/Header';
import AdminLayout from '../admin/components/AdminLayout';
import CustomerRoute from '../components/common/CustomerRoute';
import * as authService from '../services/authService';

vi.mock('../services/authService', () => ({
  login: vi.fn(),
  register: vi.fn(),
  getMe: vi.fn(),
}));

function LocationDisplay() {
  const loc = useLocation();
  return <div data-testid="location-path">{loc.pathname}</div>;
}

function AdminDummyPage({ label }) {
  return <div data-testid="admin-page">{label}</div>;
}

function CustomerProfileDummy() {
  return <div data-testid="customer-profile-page">Profile Page</div>;
}

function renderApp(initialEntries = ['/']) {
  return render(
    <MemoryRouter initialEntries={initialEntries}>
      <LanguageProvider>
        <AuthProvider>
          <LocationDisplay />
          <Routes>
            <Route
              path="/"
              element={
                <>
                  <Header onOpenSidebar={() => {}} />
                  <div data-testid="home-page">Home Page</div>
                </>
              }
            />
            <Route
              path="/profile"
              element={
                <CustomerRoute>
                  <CustomerProfileDummy />
                </CustomerRoute>
              }
            />
            <Route
              path="/admin/*"
              element={
                <Routes>
                  <Route element={<AdminLayout />}>
                    <Route index element={<AdminDummyPage label="Admin Dashboard" />} />
                    <Route path="orders" element={<AdminDummyPage label="Admin Orders" />} />
                  </Route>
                  <Route path="*" element={<Navigate to="/admin" replace />} />
                </Routes>
              }
            />
          </Routes>
        </AuthProvider>
      </LanguageProvider>
    </MemoryRouter>,
  );
}

describe('Unified Auth Modal, Role Navigation & Route Guards', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  it('validates form fields, supports Escape close, and shows loading/error states', async () => {
    const user = userEvent.setup();
    renderApp(['/']);

    // Mở modal từ nút đăng nhập trên Header
    const openBtn = await screen.findByRole('button', { name: 'Đăng nhập' });
    await user.click(openBtn);

    const dialog = await screen.findByRole('dialog');
    expect(dialog).toBeInTheDocument();

    // Focus tự động vào input email
    const emailInput = screen.getByLabelText('Email');
    await waitFor(() => expect(emailInput).toHaveFocus());

    // Submit rỗng -> hiển thị lỗi validate, không gọi API
    await user.click(within(dialog).getByRole('button', { name: 'Đăng nhập' }));
    expect(screen.getAllByText('Vui lòng nhập thông tin này')).toHaveLength(2);
    expect(authService.login).not.toHaveBeenCalled();

    // Email sai định dạng -> hiển thị lỗi email
    await user.type(emailInput, 'not-an-email');
    await user.type(screen.getByLabelText('Mật khẩu'), '123456');
    await user.click(within(dialog).getByRole('button', { name: 'Đăng nhập' }));
    expect(screen.getByText('Email không hợp lệ')).toBeInTheDocument();
    expect(authService.login).not.toHaveBeenCalled();

    // Chuyển sang chế độ đăng ký -> kiểm tra mật khẩu < 6 ký tự
    await user.click(within(dialog).getByRole('button', { name: 'Đăng ký' }));
    await user.clear(emailInput);
    await user.type(emailInput, 'guest@example.com');
    await user.clear(screen.getByLabelText('Mật khẩu'));
    await user.type(screen.getByLabelText('Mật khẩu'), '123');
    await user.click(within(dialog).getByRole('button', { name: 'Tạo tài khoản' }));
    expect(screen.getByText('Mật khẩu phải có ít nhất 6 ký tự')).toBeInTheDocument();

    // Quay lại đăng nhập, giả lập pending + lỗi 401 chung chung
    await user.click(within(dialog).getByRole('button', { name: 'Đăng nhập' }));
    let rejectLogin;
    authService.login.mockImplementationOnce(
      () =>
        new Promise((_, reject) => {
          rejectLogin = reject;
        }),
    );

    await user.clear(emailInput);
    await user.type(emailInput, 'guest@example.com');
    await user.clear(screen.getByLabelText('Mật khẩu'));
    await user.type(screen.getByLabelText('Mật khẩu'), 'wrongpass');
    await user.click(within(dialog).getByRole('button', { name: 'Đăng nhập' }));

    expect(within(dialog).getByRole('button', { name: 'Đang đăng nhập...' })).toBeDisabled();

    rejectLogin({
      response: { status: 401, data: { error: { code: 'UNAUTHORIZED', message: 'Sai tài khoản hoặc mật khẩu' } } },
    });

    expect(await screen.findByText('Sai tài khoản hoặc mật khẩu')).toBeInTheDocument();

    // Nhấn Escape để đóng modal
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('rejects unknown role without saving token or navigating', async () => {
    const user = userEvent.setup();
    renderApp(['/']);

    await user.click(await screen.findByRole('button', { name: 'Đăng nhập' }));
    const dialog = await screen.findByRole('dialog');
    await user.type(screen.getByLabelText('Email'), 'weird@example.com');
    await user.type(screen.getByLabelText('Mật khẩu'), 'Demo@123');

    authService.login.mockResolvedValueOnce({
      token: 'tok-weird',
      user: { id: 9, email: 'weird@example.com', roleName: 'UNKNOWN_ROLE' },
    });

    await user.click(within(dialog).getByRole('button', { name: 'Đăng nhập' }));

    expect(await screen.findByText('Tài khoản không có vai trò hợp lệ để đăng nhập')).toBeInTheDocument();
    expect(localStorage.getItem('auth_token')).toBeNull();
    expect(screen.getByTestId('location-path')).toHaveTextContent('/');
  });

  it('logs in CUSTOMER -> stays on customer UI, shows avatar dropdown and shared logout clears token', async () => {
    const user = userEvent.setup();
    renderApp(['/']);

    await user.click(await screen.findByRole('button', { name: 'Đăng nhập' }));
    const dialog = await screen.findByRole('dialog');
    await user.type(screen.getByLabelText('Email'), 'an.nguyen@example.com');
    await user.type(screen.getByLabelText('Mật khẩu'), 'Demo@123');

    authService.login.mockResolvedValueOnce({
      token: 'cust-jwt',
      user: { id: 6, email: 'an.nguyen@example.com', role: 'CUSTOMER', roleName: 'CUSTOMER', full_name: 'Nguyễn Văn An' },
    });

    await user.click(within(dialog).getByRole('button', { name: 'Đăng nhập' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(localStorage.getItem('auth_token')).toBe('cust-jwt');
    expect(screen.getByTestId('location-path')).toHaveTextContent('/');

    // Avatar xuất hiện -> mở dropdown có Thông tin cá nhân, Lịch sử đặt bàn, Đăng xuất
    const avatarBtn = await screen.findByRole('button', { name: 'Tài khoản của tôi' });
    await user.click(avatarBtn);
    expect(screen.getByText('Thông tin cá nhân')).toBeInTheDocument();
    expect(screen.getByText('Lịch sử đặt bàn')).toBeInTheDocument();

    // Đăng xuất xóa token và quay về nút đăng nhập
    await user.click(screen.getByText('Đăng xuất'));
    expect(localStorage.getItem('auth_token')).toBeNull();
    expect(await screen.findByRole('button', { name: 'Đăng nhập' })).toBeInTheDocument();
  });

  it('redirects unauthenticated /admin/orders to home with open modal, then returns to /admin/orders on admin login', async () => {
    const user = userEvent.setup();
    renderApp(['/admin/orders']);

    // Chuyển về trang chủ và tự mở modal đăng nhập
    await waitFor(() => expect(screen.getByTestId('location-path')).toHaveTextContent('/'));
    const dialog = await screen.findByRole('dialog');

    await user.type(screen.getByLabelText('Email'), 'admin@restaurant.demo');
    await user.type(screen.getByLabelText('Mật khẩu'), 'Demo@123');

    authService.login.mockResolvedValueOnce({
      token: 'admin-jwt',
      user: { id: 1, email: 'admin@restaurant.demo', role: 'ADMIN', roleName: 'ADMIN', full_name: 'Admin' },
    });

    await user.click(within(dialog).getByRole('button', { name: 'Đăng nhập' }));

    await waitFor(() => expect(screen.getByTestId('location-path')).toHaveTextContent('/admin/orders'));
    expect(screen.getByTestId('admin-page')).toHaveTextContent('Admin Orders');
    expect(localStorage.getItem('auth_token')).toBe('admin-jwt');

    // Đăng xuất từ AdminLayout -> xóa token và về /
    await user.click(screen.getByTitle('Đăng xuất'));
    await waitFor(() => expect(screen.getByTestId('location-path')).toHaveTextContent('/'));
    expect(localStorage.getItem('auth_token')).toBeNull();
  });

  it('denies CUSTOMER accessing /admin/orders and redirects ADMIN from /profile to /admin', async () => {
    // 1. CUSTOMER truy cập /admin/orders -> bị chuyển về /
    localStorage.setItem('auth_token', 'cust-jwt');
    authService.getMe.mockResolvedValueOnce({
      id: 6,
      email: 'an.nguyen@example.com',
      roleName: 'CUSTOMER',
    });

    const first = renderApp(['/admin/orders']);
    await waitFor(() => expect(screen.getByTestId('location-path')).toHaveTextContent('/'));
    expect(screen.queryByTestId('admin-page')).not.toBeInTheDocument();
    first.unmount();

    // 2. ADMIN truy cập /profile -> bị chuyển về /admin
    localStorage.setItem('auth_token', 'admin-jwt');
    authService.getMe.mockResolvedValueOnce({
      id: 1,
      email: 'admin@restaurant.demo',
      roleName: 'ADMIN',
    });

    renderApp(['/profile']);
    await waitFor(() => expect(screen.getByTestId('location-path')).toHaveTextContent(/^\/admin$/));
    expect(screen.getByTestId('admin-page')).toHaveTextContent('Admin Dashboard');
  });

  it('migrates legacy admin_token to auth_token on startup without logging user out', async () => {
    localStorage.setItem('admin_token', 'legacy-admin-jwt');
    localStorage.setItem('admin_user', '{"id":1}');
    authService.getMe.mockResolvedValueOnce({
      id: 1,
      email: 'manager@restaurant.demo',
      roleName: 'MANAGER',
    });

    function Probe() {
      const { user, loading } = useAuth();
      if (loading) return <div>loading</div>;
      return <div data-testid="probe-role">{user?.roleName || 'none'}</div>;
    }

    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );

    expect(await screen.findByTestId('probe-role')).toHaveTextContent('MANAGER');
    expect(localStorage.getItem('auth_token')).toBe('legacy-admin-jwt');
    expect(localStorage.getItem('admin_token')).toBeNull();
    expect(localStorage.getItem('admin_user')).toBeNull();
  });

  it('redirects legacy /admin/login path to home modal and lands on /admin after staff login', async () => {
    const user = userEvent.setup();
    renderApp(['/admin/login']);

    await waitFor(() => expect(screen.getByTestId('location-path')).toHaveTextContent('/'));
    const dialog = await screen.findByRole('dialog');

    await user.type(screen.getByLabelText('Email'), 'manager@restaurant.demo');
    await user.type(screen.getByLabelText('Mật khẩu'), 'Demo@123');

    authService.login.mockResolvedValueOnce({
      token: 'mgr-jwt',
      user: { id: 2, email: 'manager@restaurant.demo', role: 'MANAGER', roleName: 'MANAGER' },
    });

    await user.click(within(dialog).getByRole('button', { name: 'Đăng nhập' }));

    await waitFor(() => expect(screen.getByTestId('location-path')).toHaveTextContent(/^\/admin$/));
    expect(screen.getByTestId('admin-page')).toHaveTextContent('Admin Dashboard');
  });
});
