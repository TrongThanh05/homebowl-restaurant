// src/services/notification.service.js
// Interface/stub thông báo đặt bàn qua email.
// Ghi chú: Dự án chưa tích hợp SMTP / dịch vụ gửi email thật nên chỉ trả về trạng thái stub.

export function maskEmail(email) {
  if (!email || typeof email !== 'string') return null;
  const trimmed = email.trim();
  const atIdx = trimmed.indexOf('@');
  if (atIdx <= 1) return '***';
  const local = trimmed.slice(0, atIdx);
  const domain = trimmed.slice(atIdx + 1);
  return `${local[0]}***@${domain}`;
}

export function maskPhone(phone) {
  if (!phone || typeof phone !== 'string') return null;
  const digits = phone.replace(/\s+/g, '');
  if (digits.length <= 4) return '****';
  return `${'*'.repeat(Math.max(2, digits.length - 4))}${digits.slice(-4)}`;
}

export function createNotificationService({ logger = console } = {}) {
  async function sendReservationReceived({ reservationCode, email, reservedAt, guests }) {
    if (!email) {
      return { sent: false, stub: true, channel: 'email', reason: 'NO_EMAIL_PROVIDED' };
    }
    logger.info?.(
      `[NotificationStub] Reservation ${reservationCode} (${guests} guests at ${reservedAt}) queued for ${maskEmail(email)} (email transport not configured)`
    );
    return {
      sent: false,
      stub: true,
      channel: 'email',
      reason: 'EMAIL_SERVICE_NOT_IMPLEMENTED',
    };
  }

  async function sendReservationStatusChanged({ reservationCode, status, email, reservedAt }) {
    if (!email) {
      return { sent: false, stub: true, channel: 'email', reason: 'NO_EMAIL_PROVIDED' };
    }
    logger.info?.(
      `[NotificationStub] Status update ${reservationCode} -> ${status} (${reservedAt}) queued for ${maskEmail(email)} (email transport not configured)`
    );
    return {
      sent: false,
      stub: true,
      channel: 'email',
      reason: 'EMAIL_SERVICE_NOT_IMPLEMENTED',
    };
  }

  return {
    sendReservationReceived,
    sendReservationStatusChanged,
  };
}

const defaultNotificationService = createNotificationService();
export const sendReservationReceived = defaultNotificationService.sendReservationReceived;
export const sendReservationStatusChanged = defaultNotificationService.sendReservationStatusChanged;
