// backend/src/services/customer.service.js
// Business logic cho customer API

import path   from 'path';
import fs     from 'fs';
import crypto from 'crypto';
import * as customerRepo from '../repositories/customer.repository.js';
import { notFound, badRequest, forbidden } from '../utils/errors.js';

// Giới hạn upload avatar
const MAX_AVATAR_BYTES = 2 * 1024 * 1024; // 2 MB
const ALLOWED_MIME     = new Set(['image/jpeg', 'image/png', 'image/webp']);
const ALLOWED_EXT      = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp' };

// Thư mục lưu file (tạo nếu chưa có)
const UPLOAD_DIR = path.resolve('uploads', 'avatars');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

export async function getProfile(userId) {
  const profile = await customerRepo.findCustomerProfileByUserId(userId);
  if (!profile) throw notFound('Không tìm thấy thông tin khách hàng');
  return profile;
}

export async function updateProfile(userId, body) {
  const { full_name, phone } = body;
  if (full_name !== undefined && (!full_name || !full_name.trim())) {
    throw badRequest('Họ tên không được để trống');
  }
  return customerRepo.updateCustomerByUserId(userId, {
    full_name: full_name?.trim(),
    phone,
  });
}

/**
 * Lưu buffer avatar vào disk và cập nhật đường dẫn vào DB.
 * @param {number} userId
 * @param {{ buffer: Buffer, mimeType: string, size: number }} fileInfo
 * @returns {{ avatarUrl: string }}
 */
export async function saveAvatar(userId, fileInfo) {
  const { buffer, mimeType, size } = fileInfo;

  if (!ALLOWED_MIME.has(mimeType)) {
    throw badRequest('Chỉ chấp nhận ảnh JPG, PNG hoặc WebP');
  }
  if (size > MAX_AVATAR_BYTES) {
    throw badRequest('Ảnh vượt quá giới hạn 2 MB');
  }

  const ext      = ALLOWED_EXT[mimeType];
  const fileName = `${crypto.randomUUID()}${ext}`;
  const filePath = path.join(UPLOAD_DIR, fileName);

  fs.writeFileSync(filePath, buffer);

  const avatarUrl = `/uploads/avatars/${fileName}`;
  await customerRepo.updateUserAvatar(userId, avatarUrl);
  return { avatarUrl };
}

export async function listReservations(userId, query) {
  const page     = Math.max(1, parseInt(query.page     || '1',  10));
  const pageSize = Math.min(50, Math.max(1, parseInt(query.pageSize || '10', 10)));

  const [items, total] = await Promise.all([
    customerRepo.listReservationsByUserId(userId, page, pageSize),
    customerRepo.countReservationsByUserId(userId),
  ]);
  return { items, meta: { page, pageSize, total } };
}

export async function getReservationDetail(userId, reservationId) {
  const r = await customerRepo.findReservationDetailByUserIdAndId(userId, Number(reservationId));
  if (!r) throw forbidden('Đặt bàn không tồn tại hoặc không thuộc về bạn');
  return r;
}
