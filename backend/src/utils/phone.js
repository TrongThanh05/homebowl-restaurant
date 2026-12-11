// src/utils/phone.js
// Chuẩn hóa và che số điện thoại Việt Nam

import { badRequest } from './errors.js';

/**
 * Chuẩn hóa số điện thoại Việt Nam:
 * - Bỏ khoảng trắng, dấu '-', '.'
 * - '+84xxxxxxxxx' hoặc '84xxxxxxxxx' (11 chữ số) -> '0xxxxxxxxx'
 * - Chấp nhận đúng 10 chữ số bắt đầu bằng '0'
 */
export function normalizePhone(rawPhone) {
  if (typeof rawPhone !== 'string') {
    throw badRequest('Số điện thoại là bắt buộc', 'VALIDATION_ERROR');
  }
  const compact = rawPhone.trim().replace(/[\s.-]/g, '');
  if (!compact) {
    throw badRequest('Số điện thoại là bắt buộc', 'VALIDATION_ERROR');
  }

  let normalized = compact;
  if (normalized.startsWith('+84')) {
    normalized = `0${normalized.slice(3)}`;
  } else if (normalized.startsWith('84') && normalized.length === 11) {
    normalized = `0${normalized.slice(2)}`;
  }

  if (!/^0\d{9}$/.test(normalized)) {
    throw badRequest(
      'Số điện thoại không hợp lệ (cần đúng 10 chữ số, bắt đầu bằng 0)',
      'VALIDATION_ERROR'
    );
  }

  return normalized;
}

/**
 * Che số điện thoại khi ghi log: 0901234567 -> 090****567
 */
export function maskPhone(phone) {
  if (!phone || typeof phone !== 'string') return '***';
  const digits = phone.replace(/\s+/g, '');
  if (digits.length < 7) return '****';
  return `${digits.slice(0, 3)}****${digits.slice(-3)}`;
}
