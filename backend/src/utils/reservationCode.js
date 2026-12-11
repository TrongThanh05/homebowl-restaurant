// src/utils/reservationCode.js
// Sinh mã đặt bàn ngẫu nhiên bằng crypto.randomInt (không dùng ký tự dễ nhầm 0, O, 1, I)

import crypto from 'node:crypto';

export const RESERVATION_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const RESERVATION_CODE_LENGTH = 6;

/**
 * Sinh mã đặt bàn định dạng HB-XXXXXX (6 ký tự từ bảng không gây nhầm lẫn).
 * Không kiểm tra trùng ở đây; việc chống trùng do unique index + retry ở service.
 */
export function generateReservationCode() {
  let suffix = '';
  for (let i = 0; i < RESERVATION_CODE_LENGTH; i += 1) {
    const idx = crypto.randomInt(0, RESERVATION_CODE_ALPHABET.length);
    suffix += RESERVATION_CODE_ALPHABET[idx];
  }
  return `HB-${suffix}`;
}
