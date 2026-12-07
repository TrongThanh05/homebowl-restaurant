// src/admin/__tests__/Stage2Pages.test.jsx
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

import UsersPage from '../pages/UsersPage.jsx';
import ProfilePage from '../pages/ProfilePage.jsx';
import OrderDetailPage from '../pages/OrderDetailPage.jsx';
import adminApi from '../services/adminApi.js';

const mockUpdateUser = vi.fn();
let mockUser = {
  id: 1,
  email: 'admin@restaurant.demo',
  roleName: 'ADMIN',
  full_name: 'Admin',
  must_change_password: false,
};

vi.mock('../../context/useAuth.js', () => ({
  useAuth: () => ({
    user: mockUser,
    updateUser: mockUpdateUser,
  }),
}));

vi.mock('../../i18n/languageContext.js', () => ({
  useLanguage: () => ({ lang: 'vi', setLang: vi.fn() }),
}));

vi.mock('../services/adminApi.js', () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
    put: vi.fn(),
    delete: vi.fn(),
  },
}));

describe('Stage 2 Admin Pages', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUser = {
      id: 1,
      email: 'admin@restaurant.demo',
      roleName: 'ADMIN',
      full_name: 'Admin',
      must_change_password: false,
    };
  });

  it('UsersPage allows resetting password for another user and shows temporary password', async () => {
    const user = userEvent.setup();
    adminApi.get.mockImplementation((url) => {
      if (url === '/admin/users') {
        return Promise.resolve({
          data: {
            data: {
              items: [
                { id: 1, email: 'admin@restaurant.demo', role_id: 1, role_name: 'ADMIN', is_active: true, full_name: 'Admin' },
                { id: 2, email: 'waiter@restaurant.demo', role_id: 3, role_name: 'WAITER', is_active: true, full_name: 'Lan' },
              ],
              total: 2,
            },
          },
        });
      }
      if (url === '/admin/roles') {
        return Promise.resolve({ data: { data: [{ id: 1, name: 'ADMIN' }, { id: 3, name: 'WAITER' }] } });
      }
      return Promise.resolve({ data: { data: [] } });
    });
    adminApi.post.mockResolvedValueOnce({
      data: {
        data: {
          id: 2,
          email: 'waiter@restaurant.demo',
          temporary_password: 'TempPass999',
          must_change_password: true,
        },
      },
    });

    render(<UsersPage />);

    const resetButtons = await screen.findAllByRole('button', { name: /Đặt lại MK/i });
    expect(resetButtons[0]).toBeDisabled(); // self
    expect(resetButtons[1]).not.toBeDisabled();

    await user.click(resetButtons[1]);
    expect(screen.getByText(/Sinh mật khẩu tạm mới cho tài khoản waiter@restaurant.demo/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Đặt lại mật khẩu' }));

    await waitFor(() => {
      expect(adminApi.post).toHaveBeenCalledWith('/admin/users/2/reset-password');
    });
    expect(await screen.findByText('TempPass999')).toBeInTheDocument();
  });

  it('ProfilePage shows must_change_password warning and clears it after changePassword', async () => {
    const user = userEvent.setup();
    mockUser.must_change_password = true;
    adminApi.post.mockResolvedValueOnce({ data: { success: true } });

    const { container } = render(<ProfilePage />);
    expect(screen.getByText(/Bạn đang sử dụng mật khẩu tạm/i)).toBeInTheDocument();

    const [curInput, newInput, confirmInput] = container.querySelectorAll('input[type="password"]');
    await user.type(curInput, 'TempPass999');
    await user.type(newInput, 'NewSecure123');
    await user.type(confirmInput, 'NewSecure123');
    await user.click(screen.getByRole('button', { name: /Đổi mật khẩu/i }));

    await waitFor(() => {
      expect(mockUpdateUser).toHaveBeenCalledWith({ must_change_password: false });
    });
  });

  it('OrderDetailPage only shows payment form when order status is SERVING', async () => {
    adminApi.get.mockImplementation((url) => {
      if (url === '/orders/10') {
        return Promise.resolve({
          data: { data: { id: 10, table_id: 1, table_code: 'T01', status: 'OPEN', items: [] } },
        });
      }
      if (url === '/orders/10/totals') {
        return Promise.resolve({ data: { data: { total_amount: 100000, paid_amount: 0 } } });
      }
      if (url === '/admin/menu-items') {
        return Promise.resolve({ data: { data: { items: [] } } });
      }
      return Promise.resolve({ data: { data: {} } });
    });

    render(
      <MemoryRouter initialEntries={['/admin/orders/10']}>
        <Routes>
          <Route path="/admin/orders/:id" element={<OrderDetailPage />} />
        </Routes>
      </MemoryRouter>
    );

    expect(await screen.findByText(/Đơn hàng #/i)).toBeInTheDocument();
    expect(screen.queryByText('Ghi nhận thanh toán')).not.toBeInTheDocument();
  });
});
