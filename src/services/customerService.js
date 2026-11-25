// src/services/customerService.js
// Các call API liên quan đến profile khách hàng đang đăng nhập

import customerApi from './customerApi.js';

/**
 * Lấy profile đầy đủ: users.avatar + customers.full_name, phone, email, ...
 */
export async function getCustomerProfile() {
  const res = await customerApi.get('/customer/me');
  return res.data?.data;
}

/**
 * Cập nhật thông tin cá nhân (full_name, phone).
 */
export async function updateCustomerProfile(fields) {
  const res = await customerApi.patch('/customer/me', fields);
  return res.data?.data;
}

/**
 * Upload avatar: gửi FormData multipart.
 * @param {File} file
 */
export async function uploadCustomerAvatar(file) {
  const form = new FormData();
  form.append('avatar', file);
  const res = await customerApi.post('/customer/me/avatar', form, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return res.data?.data; // { avatarUrl }
}

/**
 * Lịch sử đặt bàn của tôi (phân trang).
 */
export async function getMyReservations(page = 1, pageSize = 10) {
  const res = await customerApi.get('/customer/reservations', {
    params: { page, pageSize },
  });
  return res.data?.data; // { items, meta }
}

/**
 * Chi tiết 1 lần đặt bàn của tôi.
 */
export async function getMyReservationById(id) {
  const res = await customerApi.get(`/customer/reservations/${id}`);
  return res.data?.data;
}
