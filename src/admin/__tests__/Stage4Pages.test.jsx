// src/admin/__tests__/Stage4Pages.test.jsx
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import ImageUploadField from '../components/ImageUploadField.jsx';
import CmsPage from '../pages/CmsPage.jsx';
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

describe('Stage 4 CMS & ImageUploadField', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('ImageUploadField uploads file via POST /uploads and calls onChange with returned URL', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    adminApi.post.mockResolvedValueOnce({
      data: { data: { url: '/uploads/images/abc123.jpg' } },
    });

    const { container } = render(<ImageUploadField label="Ảnh" value="" onChange={onChange} />);
    const fileInput = container.querySelector('input[type="file"]');
    const file = new File([new Uint8Array([0xff, 0xd8, 0xff])], 'dish.jpg', { type: 'image/jpeg' });

    await user.upload(fileInput, file);

    await waitFor(() => {
      expect(adminApi.post).toHaveBeenCalledWith(
        '/uploads',
        expect.any(FormData),
        { headers: { 'Content-Type': 'multipart/form-data' } }
      );
      expect(onChange).toHaveBeenCalledWith('/uploads/images/abc123.jpg');
    });
  });

  it('CmsPage renders Bình luận & Đánh giá tabs and moderates comments/reviews', async () => {
    const user = userEvent.setup();
    adminApi.get.mockImplementation((url) => {
      if (url === '/blog-comments') {
        return Promise.resolve({
          data: { data: { items: [{ id: 10, post_id: 1, post_title: 'Bài 1', author_name: 'Khách', content: 'Hay quá', is_approved: false }], meta: { total: 1 } } },
        });
      }
      if (url === '/reviews/all') {
        return Promise.resolve({
          data: { data: { items: [{ id: 20, full_name: 'Lan', rating: 5, content: 'Tuyệt vời', is_published: true }], meta: { total: 1 } } },
        });
      }
      if (url === '/newsletter-subscribers') {
        return Promise.resolve({ data: { data: { items: [], meta: { total: 0 } } } });
      }
      return Promise.resolve({ data: { data: [] } });
    });
    adminApi.patch.mockResolvedValue({ data: { data: {} } });

    render(<CmsPage />);

    await user.click(await screen.findByRole('button', { name: /Bình luận/i }));
    expect(await screen.findByText('Hay quá')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Duyệt' }));
    await waitFor(() => {
      expect(adminApi.patch).toHaveBeenCalledWith('/blog-comments/10/approve', { is_approved: true });
    });

    await user.click(screen.getByRole('button', { name: /Đánh giá/i }));
    expect(await screen.findByText('Tuyệt vời')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Bỏ duyệt' }));
    await waitFor(() => {
      expect(adminApi.patch).toHaveBeenCalledWith('/reviews/20/publish', { is_published: false });
    });
  });
});
