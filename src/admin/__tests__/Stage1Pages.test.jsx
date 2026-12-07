// src/admin/__tests__/Stage1Pages.test.jsx
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import ProfilePage from '../pages/ProfilePage.jsx';
import CustomersPage from '../pages/CustomersPage.jsx';
import CmsPage from '../pages/CmsPage.jsx';
import adminApi from '../services/adminApi.js';

vi.mock('../../context/useAuth.js', () => ({
  useAuth: () => ({
    user: { id: 1, email: 'admin@restaurant.demo', roleName: 'ADMIN', full_name: 'Admin' },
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

describe('Stage 1 Admin Pages', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('ProfilePage validates min 8 chars and calls POST /auth/change-password', async () => {
    const user = userEvent.setup();
    adminApi.post.mockResolvedValueOnce({ data: { success: true } });

    const { container } = render(<ProfilePage />);
    const inputs = container.querySelectorAll('input[type="password"]');
    const [curInput, newInput, confirmInput] = inputs;

    await user.type(curInput, 'OldPass123');
    await user.type(newInput, 'short');
    await user.type(confirmInput, 'short');
    await user.click(screen.getByRole('button', { name: /Đổi mật khẩu/i }));

    expect(screen.getByText('Mật khẩu mới phải có ít nhất 8 ký tự')).toBeInTheDocument();
    expect(adminApi.post).not.toHaveBeenCalled();

    await user.clear(newInput);
    await user.clear(confirmInput);
    await user.type(newInput, 'NewPass1234');
    await user.type(confirmInput, 'NewPass1234');
    await user.click(screen.getByRole('button', { name: /Đổi mật khẩu/i }));

    await waitFor(() => {
      expect(adminApi.post).toHaveBeenCalledWith('/auth/change-password', {
        current_password: 'OldPass123',
        new_password: 'NewPass1234',
      });
    });
    expect(await screen.findByText('Đổi mật khẩu thành công!')).toBeInTheDocument();
  });

  it('CustomersPage displays real error when /customers fails and renders customer data on success', async () => {
    adminApi.get.mockImplementation((url) => {
      if (url === '/reviews/all') return Promise.resolve({ data: { data: [] } });
      if (url === '/customers') return Promise.reject(new Error('Không có quyền truy cập'));
      return Promise.resolve({ data: { data: [] } });
    });

    render(<CustomersPage />);
    expect(await screen.findByText(/Không có quyền truy cập/)).toBeInTheDocument();

    vi.clearAllMocks();
    adminApi.get.mockImplementation((url) => {
      if (url === '/reviews/all') return Promise.resolve({ data: { data: [] } });
      if (url === '/customers') {
        return Promise.resolve({
          data: {
            data: {
              items: [
                {
                  id: 1,
                  full_name: 'Nguyễn Văn A',
                  phone: '0901234567',
                  email: 'a@example.com',
                  reservation_count: 4,
                  last_visit: '2026-02-01T10:00:00Z',
                  latest_review: { rating: 5, content: 'Tuyệt vời' },
                  created_at: '2026-01-01T10:00:00Z',
                },
              ],
              meta: { page: 1, pageSize: 20, total: 1 },
            },
          },
        });
      }
      return Promise.resolve({ data: { data: [] } });
    });

    const user = userEvent.setup();
    render(<CustomersPage />);
    const tabBtns = await screen.findAllByRole('button', { name: /Khách hàng/i });
    await user.click(tabBtns[tabBtns.length - 1]);
    expect(await screen.findByText('Nguyễn Văn A')).toBeInTheDocument();
    expect(screen.getByText('Tuyệt vời')).toBeInTheDocument();
  });

  it('CmsPage uses PATCH for blog EN translation, warns on failure, and calls DELETE /blog-posts/:id', async () => {
    const user = userEvent.setup();
    adminApi.get.mockImplementation((url) => {
      if (url === '/blog-posts') {
        return Promise.resolve({
          data: {
            data: [
              { id: 10, title: 'Bài viết test', excerpt: 'Tóm tắt', is_published: true, created_at: '2026-01-01' },
            ],
          },
        });
      }
      return Promise.resolve({ data: { data: [] } });
    });
    adminApi.post.mockResolvedValueOnce({ data: { data: { id: 99 } } });
    adminApi.patch.mockRejectedValueOnce(new Error('Lỗi lưu bản dịch'));
    adminApi.delete.mockResolvedValueOnce({ data: { data: { deleted: true } } });

    render(<CmsPage />);
    expect(await screen.findByText('Bài viết test')).toBeInTheDocument();

    // Test create + PATCH translation warning
    await user.click(screen.getByRole('button', { name: /Thêm bài viết/i }));
    await user.type(screen.getByPlaceholderText('Tiêu đề bài viết...'), 'Bài mới');
    await user.click(screen.getByRole('tab', { name: /English/i }));
    await user.type(screen.getByPlaceholderText('Post title in English...'), 'New Post');
    await user.click(screen.getByRole('button', { name: /Lưu bài viết/i }));

    await waitFor(() => {
      expect(adminApi.patch).toHaveBeenCalledWith('/blog-posts/99/translations/en', {
        title: 'New Post',
        content: null,
      });
    });
    expect(adminApi.put).not.toHaveBeenCalled();
    expect(await screen.findByText(/lưu bản dịch tiếng Anh thất bại/i)).toBeInTheDocument();

    // Test delete blog post
    await user.click(screen.getByTitle('Xóa'));
    const dialog = screen.getByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Xóa' }));
    await waitFor(() => {
      expect(adminApi.delete).toHaveBeenCalledWith('/blog-posts/10');
    });
  });
});
