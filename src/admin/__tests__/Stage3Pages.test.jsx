// src/admin/__tests__/Stage3Pages.test.jsx
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import KitchenPage from '../pages/KitchenPage.jsx';
import ReservationsPage from '../pages/ReservationsPage.jsx';
import adminApi from '../services/adminApi.js';

vi.mock('../../context/useAuth.js', () => ({
  useAuth: () => ({
    user: { id: 1, email: 'mgr@restaurant.demo', roleName: 'MANAGER', full_name: 'Manager' },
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

describe('Stage 3 Admin Pages', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('KitchenPage fetches items from GET /kitchen/items instead of /orders', async () => {
    adminApi.get.mockResolvedValueOnce({
      data: {
        data: [
          {
            id: 11,
            order_id: 5,
            item_name: 'Phở bò đặc biệt',
            quantity: 2,
            status: 'NEW',
            table_code: 'A01',
            order_created_at: new Date().toISOString(),
          },
        ],
      },
    });

    render(<KitchenPage />);

    expect(await screen.findByText('Phở bò đặc biệt')).toBeInTheDocument();
    expect(adminApi.get).toHaveBeenCalledWith('/kitchen/items', {
      params: { status: 'NEW,COOKING,READY,SERVED' },
    });
  });

  it('ReservationsPage creates walk-in reservation via POST /admin/reservations', async () => {
    const user = userEvent.setup();
    adminApi.get.mockImplementation((url) => {
      if (url === '/admin/reservations') {
        return Promise.resolve({ data: { data: { items: [], meta: { total: 0 } } } });
      }
      if (url === '/tables') {
        return Promise.resolve({ data: { data: [{ id: 1, code: 'A01', capacity: 4, status: 'AVAILABLE' }] } });
      }
      return Promise.resolve({ data: { data: [] } });
    });
    adminApi.post.mockResolvedValueOnce({ data: { data: { id: 99 } } });

    render(<ReservationsPage />);

    const walkInBtn = await screen.findByRole('button', { name: /Đặt bàn \/ Walk-in/i });
    await user.click(walkInBtn);

    await user.type(screen.getByPlaceholderText('Nguyễn Văn A'), 'Trần Bình');
    await user.type(screen.getByPlaceholderText('0901234567'), '0909888777');
    await user.click(screen.getByRole('button', { name: 'Tạo đặt bàn' }));

    await waitFor(() => {
      expect(adminApi.post).toHaveBeenCalledWith('/admin/reservations', expect.objectContaining({
        full_name: 'Trần Bình',
        phone: '0909888777',
      }));
    });
  });
});
