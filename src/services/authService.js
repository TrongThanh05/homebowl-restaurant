// src/services/authService.js
// Dịch vụ xác thực hợp nhất dùng chung cho khách hàng và quản trị

import apiClient from './apiClient.js';

/**
 * Đăng nhập hợp nhất: chỉ gửi email và password, backend tự xác định role từ DB.
 * @returns {Promise<{ token: string, user: { id, email, role, roleName, full_name, avatar } }>}
 */
export async function login(email, password) {
  const res = await apiClient.post('/auth/login', { email, password });
  return res.data?.data;
}

/**
 * Đăng ký tài khoản khách hàng mới (backend tự gán role CUSTOMER).
 */
export async function register(email, password, extra = {}) {
  const payload = { email, password };
  if (extra && typeof extra.full_name === 'string' && extra.full_name.trim()) {
    payload.full_name = extra.full_name.trim();
  }
  if (extra && typeof extra.phone === 'string' && extra.phone.trim()) {
    payload.phone = extra.phone.trim();
  }
  const res = await apiClient.post('/auth/register', payload);
  return res.data?.data;
}

/**
 * Lấy thông tin người dùng hiện tại từ token.
 */
export async function getMe() {
  const res = await apiClient.get('/auth/me');
  return res.data?.data;
}
