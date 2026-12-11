// src/validators/reservations.validator.js
// Kiểm tra và chuẩn hóa dữ liệu đầu vào cho chức năng đặt bàn trực tuyến

import { badRequest } from '../utils/errors.js';
import { normalizePhone } from '../utils/phone.js';
import {
  parseVietnamDateTime,
  parseReservationTimestamp,
  parseTimeToMinutes,
  toVietnamWallClock,
} from '../utils/timezone.js';

export const VALID_STATUSES = Object.freeze([
  'PENDING',
  'CONFIRMED',
  'REJECTED',
  'CANCELLED',
  'NO_SHOW',
  'COMPLETED',
]);

export const RESERVATION_TRANSITIONS = Object.freeze({
  PENDING: ['CONFIRMED', 'REJECTED', 'CANCELLED'],
  CONFIRMED: ['COMPLETED', 'CANCELLED', 'NO_SHOW'],
  REJECTED: [],
  CANCELLED: [],
  NO_SHOW: [],
  COMPLETED: [],
});

export const STATUS_ROLE_PERMISSIONS = Object.freeze({
  CONFIRMED: ['MANAGER', 'ADMIN'],
  REJECTED: ['MANAGER', 'ADMIN'],
  CANCELLED: ['MANAGER', 'ADMIN'],
  COMPLETED: ['WAITER', 'MANAGER', 'ADMIN'],
  NO_SHOW: ['WAITER', 'MANAGER', 'ADMIN'],
});

export const VALID_TABLE_TYPES = Object.freeze(['STANDARD', 'VIP', 'OUTDOOR']);
export const VALID_SEATING_PREFERENCES = Object.freeze([
  'WINDOW',
  'PRIVATE',
  'OUTDOOR',
  'QUIET',
  'NEAR_BAR',
]);

// Đồng bộ với site_settings: mở cửa 09:30–23:00, giữ bàn 120 phút -> lượt bắt đầu cuối là 21:00; tối đa 10 khách online
export const DEFAULT_RESERVATION_SETTINGS = Object.freeze({
  openTime: '09:30',
  closeTime: '23:00',
  slotMinutes: 30,
  maxGuests: 10,
  holdMinutes: 120,
  pendingHoldMinutes: 120,
});

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const RESERVATION_CODE_RE = /^HB-([A-Z2-9]{6}|[A-F0-9]{8})$/;

function formatMinutesToHhMm(totalMinutes) {
  const h = String(Math.floor(totalMinutes / 60)).padStart(2, '0');
  const m = String(totalMinutes % 60).padStart(2, '0');
  return `${h}:${m}`;
}

function parseStrictIntSetting(raw, key, fallback, min, max, errors) {
  if (raw === undefined || raw === null || String(raw).trim() === '') return fallback;
  const num = Number(String(raw).trim());
  if (!Number.isInteger(num) || num < min || num > max) {
    errors.push(`${key}="${raw}" không hợp lệ (cần số nguyên trong [${min}, ${max}]), dùng mặc định ${fallback}`);
    return fallback;
  }
  return num;
}

/**
 * Parse và kiểm tra toàn bộ cấu hình đặt bàn từ site_settings (lưu dạng NVARCHAR).
 * Trả về cấu hình đã chuẩn hóa cùng danh sách cảnh báo nếu có giá trị sai định dạng.
 */
export function normalizeReservationSettings(rawMap = {}, { collectErrors = false } = {}) {
  const errors = [];

  const rawOpen = rawMap.reservation_open_time;
  let openTime = DEFAULT_RESERVATION_SETTINGS.openTime;
  if (rawOpen !== undefined && rawOpen !== null && String(rawOpen).trim() !== '') {
    if (parseTimeToMinutes(rawOpen) !== null) {
      openTime = String(rawOpen).trim();
    } else {
      errors.push(`reservation_open_time="${rawOpen}" không đúng định dạng HH:mm, dùng mặc định ${openTime}`);
    }
  }

  const rawClose = rawMap.reservation_close_time;
  let closeTime = DEFAULT_RESERVATION_SETTINGS.closeTime;
  if (rawClose !== undefined && rawClose !== null && String(rawClose).trim() !== '') {
    if (parseTimeToMinutes(rawClose) !== null) {
      closeTime = String(rawClose).trim();
    } else {
      errors.push(`reservation_close_time="${rawClose}" không đúng định dạng HH:mm, dùng mặc định ${closeTime}`);
    }
  }

  const slotMinutes = parseStrictIntSetting(
    rawMap.reservation_slot_minutes,
    'reservation_slot_minutes',
    DEFAULT_RESERVATION_SETTINGS.slotMinutes,
    10,
    120,
    errors
  );
  const maxGuests = parseStrictIntSetting(
    rawMap.reservation_max_guests,
    'reservation_max_guests',
    DEFAULT_RESERVATION_SETTINGS.maxGuests,
    1,
    100,
    errors
  );
  const holdMinutes = parseStrictIntSetting(
    rawMap.reservation_hold_minutes,
    'reservation_hold_minutes',
    DEFAULT_RESERVATION_SETTINGS.holdMinutes,
    30,
    480,
    errors
  );
  const pendingHoldMinutes = parseStrictIntSetting(
    rawMap.reservation_pending_hold_minutes,
    'reservation_pending_hold_minutes',
    DEFAULT_RESERVATION_SETTINGS.pendingHoldMinutes,
    15,
    480,
    errors
  );

  let openMinutes = parseTimeToMinutes(openTime);
  let closeMinutes = parseTimeToMinutes(closeTime);
  if (openMinutes === null || closeMinutes === null || closeMinutes - holdMinutes < openMinutes) {
    errors.push(
      `Khung giờ mở/đóng (${openTime}–${closeTime}) không tương thích với thời gian giữ bàn ${holdMinutes} phút; khôi phục mặc định`
    );
    openTime = DEFAULT_RESERVATION_SETTINGS.openTime;
    closeTime = DEFAULT_RESERVATION_SETTINGS.closeTime;
    openMinutes = parseTimeToMinutes(openTime);
    closeMinutes = parseTimeToMinutes(closeTime);
  }

  const lastSlotMinutes = closeMinutes - holdMinutes;
  const lastSlotTime = formatMinutesToHhMm(lastSlotMinutes);

  const settings = {
    openTime,
    closeTime,
    lastSlotTime,
    openMinutes,
    closeMinutes,
    lastSlotMinutes,
    slotMinutes,
    maxGuests,
    holdMinutes,
    pendingHoldMinutes,
  };

  if (collectErrors) {
    return { settings, errors };
  }
  return settings;
}

export function normalizePhoneDigits(phone) {
  if (typeof phone !== 'string') return '';
  let digits = phone.replace(/\D/g, '');
  if (digits.startsWith('84') && digits.length >= 10) {
    digits = `0${digits.slice(2)}`;
  }
  return digits;
}

export function validateCustomerContact(body) {
  const rawName = body?.fullName ?? body?.full_name;
  const fullName = typeof rawName === 'string' ? rawName.trim() : '';
  if (fullName.length < 2 || fullName.length > 150) {
    throw badRequest('Tên khách hàng là bắt buộc (2-150 ký tự)', 'VALIDATION_ERROR');
  }

  const phone = normalizePhone(body?.phone);

  const rawEmail = body?.email;
  const email = rawEmail !== undefined && rawEmail !== null && String(rawEmail).trim() !== ''
    ? String(rawEmail).trim()
    : null;
  if (email && (email.length > 150 || !EMAIL_RE.test(email))) {
    throw badRequest('Định dạng email không hợp lệ', 'VALIDATION_ERROR');
  }

  return { fullName, phone, email };
}

export function validateGuests(rawGuests, maxGuests = DEFAULT_RESERVATION_SETTINGS.maxGuests) {
  const guestsNum = Number(rawGuests);
  if (!Number.isInteger(guestsNum) || guestsNum <= 0) {
    throw badRequest('Số khách phải là số nguyên dương lớn hơn 0');
  }
  if (guestsNum > maxGuests) {
    throw badRequest(`Đặt bàn trực tuyến hỗ trợ tối đa ${maxGuests} khách; nhóm đông hơn vui lòng gọi trực tiếp nhà hàng`);
  }
  return guestsNum;
}

export function parseSlotDateTime({ date, time, reserved_at }) {
  if (date !== undefined || time !== undefined) {
    if (!date || !time) {
      throw badRequest('Ngày đến và giờ đến là bắt buộc');
    }
    const parsed = parseVietnamDateTime(date, time);
    if (!parsed) {
      throw badRequest('Ngày hoặc giờ đặt bàn không hợp lệ (định dạng YYYY-MM-DD và HH:mm)');
    }
    return parsed;
  }

  if (!reserved_at) {
    throw badRequest('Thời gian đặt bàn là bắt buộc');
  }
  const parsed = parseReservationTimestamp(reserved_at);
  if (!parsed) {
    throw badRequest('Thời gian đặt bàn không hợp lệ');
  }
  return parsed;
}

export function validateOperatingHours(vnTimeInfo, settings) {
  const openMin = settings.openMinutes ?? parseTimeToMinutes(settings.openTime);
  const closeMin = settings.closeMinutes ?? parseTimeToMinutes(settings.closeTime);
  const holdMin = Number(settings.holdMinutes || DEFAULT_RESERVATION_SETTINGS.holdMinutes);
  const lastStartMin = settings.lastSlotMinutes ?? (closeMin !== null ? closeMin - holdMin : null);
  const lastStartLabel = settings.lastSlotTime || (lastStartMin !== null ? formatMinutesToHhMm(lastStartMin) : settings.closeTime);

  if (openMin === null || lastStartMin === null) return;
  if (vnTimeInfo.minutesOfDay < openMin || vnTimeInfo.minutesOfDay > lastStartMin) {
    throw badRequest(
      `Giờ nhận đặt bàn từ ${settings.openTime} đến ${lastStartLabel} (nhà hàng đóng cửa lúc ${settings.closeTime})`,
      'OUTSIDE_OPERATING_HOURS'
    );
  }
}

export function validateNotInPast(vnTimeInfo, now = new Date()) {
  if (vnTimeInfo.date.getTime() <= now.getTime()) {
    throw badRequest('Thời gian đặt bàn phải là thời điểm trong tương lai');
  }
}

export function validateLeadTime(vnTimeInfo, now = new Date(), minHours = 2) {
  const minTimeMs = now.getTime() + minHours * 60 * 60 * 1000;
  if (vnTimeInfo.date.getTime() < minTimeMs) {
    throw badRequest(`Vui lòng đặt trước ít nhất ${minHours} giờ`, 'TOO_SOON');
  }
}

export function validateTableIds(rawTableIds, rawSingleTableId) {
  if (rawTableIds === undefined && rawSingleTableId === undefined) {
    return [];
  }

  const list = [];
  if (rawTableIds !== undefined && rawTableIds !== null) {
    if (!Array.isArray(rawTableIds)) {
      throw badRequest('Danh sách bàn (table_ids) phải là một mảng');
    }
    for (const item of rawTableIds) {
      const id = Number(item);
      if (!Number.isInteger(id) || id <= 0) {
        throw badRequest('Mã bàn được chọn không hợp lệ');
      }
      if (!list.includes(id)) list.push(id);
    }
  } else if (rawSingleTableId !== undefined && rawSingleTableId !== null && rawSingleTableId !== '') {
    const id = Number(rawSingleTableId);
    if (!Number.isInteger(id) || id <= 0) {
      throw badRequest('Mã bàn được chọn không hợp lệ');
    }
    list.push(id);
  }

  if (list.length > 20) {
    throw badRequest('Mỗi lượt đặt chỉ được chọn tối đa 20 bàn');
  }
  return list;
}

function normalizeOptionalEnum(val, allowed, fieldLabel) {
  if (val === undefined || val === null) return null;
  if (typeof val !== 'string') {
    throw badRequest(`${fieldLabel} phải là chuỗi ký tự`);
  }
  const trimmed = val.trim().toUpperCase();
  if (!trimmed) return null;
  if (!allowed.includes(trimmed)) {
    throw badRequest(`${fieldLabel} không hợp lệ. Chỉ chấp nhận: ${allowed.join(', ')}`);
  }
  return trimmed;
}

function normalizeOptionalText(val, maxLen, fieldLabel) {
  if (val === undefined || val === null) return null;
  if (typeof val !== 'string') {
    throw badRequest(`${fieldLabel} phải là chuỗi ký tự`);
  }
  const trimmed = val.trim();
  if (!trimmed) return null;
  if (trimmed.length > maxLen) {
    throw badRequest(`${fieldLabel} tối đa ${maxLen} ký tự`);
  }
  return trimmed;
}

export function validatePreOrderItems(rawItems) {
  if (rawItems === undefined || rawItems === null) return [];
  if (!Array.isArray(rawItems)) {
    throw badRequest('Danh sách món đặt trước (items) phải là một mảng');
  }
  if (rawItems.length > 50) {
    throw badRequest('Mỗi lượt đặt bàn chỉ được chọn tối đa 50 dòng món ăn');
  }

  const merged = new Map();
  for (const entry of rawItems) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      throw badRequest('Thông tin món đặt trước không hợp lệ');
    }
    const menuItemId = Number(entry.menu_item_id);
    if (!Number.isInteger(menuItemId) || menuItemId <= 0) {
      throw badRequest('Mã món ăn (menu_item_id) không hợp lệ');
    }
    const qty = entry.quantity === undefined ? 1 : Number(entry.quantity);
    if (!Number.isInteger(qty) || qty <= 0 || qty > 99) {
      throw badRequest('Số lượng mỗi món đặt trước phải là số nguyên từ 1 đến 99');
    }
    const note = normalizeOptionalText(entry.note, 300, 'Ghi chú món ăn');

    const prev = merged.get(menuItemId);
    if (prev) {
      const nextQty = prev.quantity + qty;
      if (nextQty > 99) {
        throw badRequest('Tổng số lượng của một món đặt trước không vượt quá 99');
      }
      prev.quantity = nextQty;
      if (note && !prev.note) prev.note = note;
    } else {
      merged.set(menuItemId, { menu_item_id: menuItemId, quantity: qty, note });
    }
  }

  return Array.from(merged.values());
}

export function validatePublicReservationPayload(body, settings, now = new Date()) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw badRequest('Dữ liệu đặt bàn không hợp lệ');
  }

  const { fullName, phone, email } = validateCustomerContact(body);
  const guests = validateGuests(body.guests, settings.maxGuests);
  const slot = parseSlotDateTime({
    date: body.reservedDate ?? body.date,
    time: body.reservedTime ?? body.time,
    reserved_at: body.reserved_at,
  });

  validateNotInPast(slot, now);
  validateLeadTime(slot, now, 2);
  validateOperatingHours(slot, settings);

  const tableIds = validateTableIds(body.table_ids, body.table_id);
  const tableType = normalizeOptionalEnum(body.table_type, VALID_TABLE_TYPES, 'Loại bàn');
  const seatingPreference = normalizeOptionalEnum(
    body.seating_preference,
    VALID_SEATING_PREFERENCES,
    'Yêu cầu chỗ ngồi'
  );
  const occasion = normalizeOptionalText(body.occasion, 100, 'Dịp đặc biệt');
  const note = normalizeOptionalText(body.note, 500, 'Ghi chú');
  const promoCode = normalizeOptionalText(body.promo_code, 50, 'Mã giảm giá');
  const items = validatePreOrderItems(body.items ?? body.pre_order_items);

  return {
    fullName,
    phone,
    email,
    guests,
    slot,
    tableIds,
    tableType,
    occasion,
    seatingPreference,
    note,
    promoCode,
    items,
  };
}

export function validateAvailabilityQuery(query = {}, settings, now = new Date()) {
  const slot = parseSlotDateTime({ date: query.date, time: query.time });
  validateNotInPast(slot, now);
  validateOperatingHours(slot, settings);
  const guests = query.guests !== undefined && query.guests !== ''
    ? validateGuests(query.guests, settings.maxGuests)
    : 1;
  return { slot, guests };
}

export function validateLayoutQuery(query = {}, settings) {
  const floor = typeof query.floor === 'string' && query.floor.trim() ? query.floor.trim() : null;
  if (query.date || query.time) {
    const slot = parseSlotDateTime({ date: query.date, time: query.time });
    validateOperatingHours(slot, settings);
    return { floor, slot };
  }
  return { floor, slot: null };
}

export function validateReservationCode(rawCode) {
  const code = typeof rawCode === 'string' ? rawCode.trim().toUpperCase() : '';
  if (!code || !RESERVATION_CODE_RE.test(code)) {
    throw badRequest('Mã đặt bàn không hợp lệ', 'VALIDATION_ERROR');
  }
  return code;
}

export function validateLookupPayload(body = {}) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw badRequest('Dữ liệu tra cứu không hợp lệ', 'VALIDATION_ERROR');
  }
  const rawCode = typeof body.code === 'string' ? body.code.trim() : '';
  const rawPhone = typeof body.phone === 'string' ? body.phone.trim() : '';
  if (!rawCode && !rawPhone) {
    throw badRequest('Vui lòng nhập mã đặt bàn hoặc số điện thoại', 'VALIDATION_ERROR');
  }
  const code = rawCode ? validateReservationCode(rawCode) : null;
  const phone = rawPhone ? normalizePhone(rawPhone) : null;
  return { code, phone };
}

export function validatePostCancelPayload(body = {}) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw badRequest('Dữ liệu hủy đặt bàn không hợp lệ', 'VALIDATION_ERROR');
  }
  const code = validateReservationCode(body.code);
  const phone = normalizePhone(body.phone);
  const reason = normalizeOptionalText(body.reason, 300, 'Lý do hủy');
  return { code, phone, reason };
}

export function validateCustomerCancelPayload(body = {}) {
  if (body !== null && body !== undefined && (typeof body !== 'object' || Array.isArray(body))) {
    throw badRequest('Dữ liệu hủy đặt bàn không hợp lệ');
  }
  const phone = typeof body?.phone === 'string' ? body.phone.trim() : '';
  const reason = normalizeOptionalText(body?.reason, 300, 'Lý do hủy');
  return { phone, reason };
}

export function validateAdminListQuery(query = {}) {
  const page = Math.max(1, parseInt(query.page || '1', 10) || 1);
  const rawLimit = query.limit ?? query.pageSize ?? '15';
  const pageSize = Math.min(100, Math.max(1, parseInt(rawLimit, 10) || 15));

  const status = typeof query.status === 'string' && query.status.trim()
    ? query.status.trim().toUpperCase()
    : null;
  if (status && !VALID_STATUSES.includes(status)) {
    throw badRequest(`Trạng thái không hợp lệ. Các giá trị hợp lệ: ${VALID_STATUSES.join(', ')}`);
  }

  let dateVn = null;
  if (query.date !== undefined && String(query.date).trim() !== '') {
    const parsed = parseVietnamDateTime(String(query.date).trim(), '00:00');
    if (!parsed) throw badRequest('Định dạng ngày lọc (date) không hợp lệ, cần YYYY-MM-DD');
    dateVn = parsed.vnDate;
  }

  let fromVn = null;
  if (query.from !== undefined && String(query.from).trim() !== '') {
    const raw = String(query.from).trim();
    const parsed = /^\d{4}-\d{2}-\d{2}$/.test(raw)
      ? parseVietnamDateTime(raw, '00:00')
      : parseReservationTimestamp(raw);
    if (!parsed) throw badRequest('Định dạng ngày lọc (from) không hợp lệ');
    fromVn = parsed.vnLocalString;
  }

  let toVn = null;
  if (query.to !== undefined && String(query.to).trim() !== '') {
    const raw = String(query.to).trim();
    const parsed = /^\d{4}-\d{2}-\d{2}$/.test(raw)
      ? parseVietnamDateTime(raw, '23:59:59')
      : parseReservationTimestamp(raw);
    if (!parsed) throw badRequest('Định dạng ngày lọc (to) không hợp lệ');
    toVn = parsed.vnLocalString;
  }

  const search = typeof query.search === 'string' && query.search.trim()
    ? query.search.trim().slice(0, 100)
    : null;

  return { page, pageSize, status, dateVn, fromVn, toVn, search };
}

export function validateStatusPatchPayload(body = {}) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw badRequest('Dữ liệu cập nhật không hợp lệ');
  }
  const status = body.status !== undefined && body.status !== null && String(body.status).trim() !== ''
    ? String(body.status).trim().toUpperCase()
    : undefined;
  if (status !== undefined && !VALID_STATUSES.includes(status)) {
    throw badRequest(`Trạng thái không hợp lệ. Các giá trị hợp lệ: ${VALID_STATUSES.join(', ')}`);
  }

  const hasTableUpdate = body.table_ids !== undefined || body.table_id !== undefined;
  const tableIds = hasTableUpdate ? validateTableIds(body.table_ids, body.table_id) : undefined;

  const note = body.note !== undefined
    ? normalizeOptionalText(body.note, 500, 'Ghi chú')
    : undefined;

  const rejectionReason = body.rejection_reason !== undefined
    ? normalizeOptionalText(body.rejection_reason, 300, 'Lý do từ chối')
    : undefined;

  let guests;
  if (body.guests !== undefined) {
    guests = Number(body.guests);
    if (!Number.isInteger(guests) || guests <= 0) {
      throw badRequest('Số khách phải là số nguyên dương lớn hơn 0');
    }
  }

  let slot;
  if (body.reserved_at !== undefined || body.date !== undefined || body.time !== undefined) {
    slot = parseSlotDateTime({
      date: body.date,
      time: body.time,
      reserved_at: body.reserved_at,
    });
  }

  return { status, tableIds, note, rejectionReason, guests, slot };
}

export function normalizeDateInputToVnLocal(value) {
  if (!value) return null;
  if (value instanceof Date) return toVietnamWallClock(value)?.vnLocalString || null;
  return parseReservationTimestamp(value)?.vnLocalString || null;
}
