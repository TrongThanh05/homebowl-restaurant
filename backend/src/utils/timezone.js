// src/utils/timezone.js
// Chuẩn hóa ngày giờ theo múi giờ Việt Nam (Asia/Ho_Chi_Minh, UTC+7)

export const VN_TIMEZONE = 'Asia/Ho_Chi_Minh';
export const VN_OFFSET_MINUTES = 7 * 60;
export const VN_OFFSET_MS = VN_OFFSET_MINUTES * 60 * 1000;

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIME_RE = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/;
const NAIVE_DT_RE = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?$/;
const TZ_SUFFIX_RE = /(Z|[+-]\d{2}:?\d{2})$/i;

function pad2(num) {
  return String(num).padStart(2, '0');
}

function isValidCalendarDate(year, month, day) {
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const check = new Date(Date.UTC(year, month - 1, day));
  return (
    check.getUTCFullYear() === year &&
    check.getUTCMonth() === month - 1 &&
    check.getUTCDate() === day
  );
}

/**
 * Chuyển 1 Date instant bất kỳ sang thông tin giờ Việt Nam (UTC+7)
 */
export function toVietnamWallClock(date) {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) return null;
  const shifted = new Date(date.getTime() + VN_OFFSET_MS);
  const year = shifted.getUTCFullYear();
  const month = shifted.getUTCMonth() + 1;
  const day = shifted.getUTCDate();
  const hour = shifted.getUTCHours();
  const minute = shifted.getUTCMinutes();
  const second = shifted.getUTCSeconds();

  const vnDate = `${year}-${pad2(month)}-${pad2(day)}`;
  const vnTime = `${pad2(hour)}:${pad2(minute)}`;
  const vnLocalString = `${vnDate}T${vnTime}:${pad2(second)}`;

  return {
    date,
    vnDate,
    vnTime,
    vnLocalString,
    vnIsoString: `${vnLocalString}+07:00`,
    minutesOfDay: hour * 60 + minute,
  };
}

/**
 * Parse cặp date (YYYY-MM-DD) + time (HH:mm) theo múi giờ Việt Nam (UTC+7)
 */
export function parseVietnamDateTime(dateStr, timeStr) {
  const dMatch = DATE_RE.exec(String(dateStr ?? '').trim());
  const tMatch = TIME_RE.exec(String(timeStr ?? '').trim());
  if (!dMatch || !tMatch) return null;

  const year = Number(dMatch[1]);
  const month = Number(dMatch[2]);
  const day = Number(dMatch[3]);
  const hour = Number(tMatch[1]);
  const minute = Number(tMatch[2]);
  const second = Number(tMatch[3] || 0);

  if (!isValidCalendarDate(year, month, day)) return null;
  if (hour < 0 || hour > 23 || minute < 0 || minute > 59 || second < 0 || second > 59) {
    return null;
  }

  const utcMs = Date.UTC(year, month - 1, day, hour, minute, second) - VN_OFFSET_MS;
  const date = new Date(utcMs);
  return toVietnamWallClock(date);
}

/**
 * Parse chuỗi thời gian đặt bàn (có offset hoặc không có offset -> mặc định +07:00)
 */
export function parseReservationTimestamp(input) {
  if (input instanceof Date) {
    return toVietnamWallClock(input);
  }
  if (typeof input !== 'string' && typeof input !== 'number') return null;

  const raw = String(input).trim();
  if (!raw) return null;

  if (TZ_SUFFIX_RE.test(raw)) {
    const parsed = new Date(raw);
    return Number.isNaN(parsed.getTime()) ? null : toVietnamWallClock(parsed);
  }

  const naiveMatch = NAIVE_DT_RE.exec(raw);
  if (naiveMatch) {
    const datePart = `${naiveMatch[1]}-${naiveMatch[2]}-${naiveMatch[3]}`;
    const timePart = `${naiveMatch[4]}:${naiveMatch[5]}:${naiveMatch[6] || '00'}`;
    return parseVietnamDateTime(datePart, timePart);
  }

  const parsed = new Date(raw);
  return Number.isNaN(parsed.getTime()) ? null : toVietnamWallClock(parsed);
}

/**
 * Chuyển DATETIME2 đọc từ SQL Server (tedious useUTC=true giữ nguyên số giờ VN trong các field UTC)
 * về chuỗi ISO có offset +07:00 để frontend hiển thị nhất quán mọi múi giờ.
 */
export function formatDbDateTimeToVnIso(value) {
  if (!value) return null;
  if (typeof value === 'string') {
    if (TZ_SUFFIX_RE.test(value.trim())) return value.trim();
    const parsed = parseReservationTimestamp(value);
    return parsed ? parsed.vnIsoString : value;
  }
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    const y = value.getUTCFullYear();
    const m = pad2(value.getUTCMonth() + 1);
    const d = pad2(value.getUTCDate());
    const hh = pad2(value.getUTCHours());
    const mm = pad2(value.getUTCMinutes());
    const ss = pad2(value.getUTCSeconds());
    return `${y}-${m}-${d}T${hh}:${mm}:${ss}+07:00`;
  }
  return null;
}

/**
 * Parse chuỗi HH:mm thành tổng số phút trong ngày
 */
export function parseTimeToMinutes(hhmm) {
  const m = TIME_RE.exec(String(hhmm ?? '').trim());
  if (!m) return null;
  const hour = Number(m[1]);
  const minute = Number(m[2]);
  if (hour < 0 || hour > 23 || minute < 0 || minute > 59) return null;
  return hour * 60 + minute;
}
