// src/admin/components/StatusBadge.jsx
// Hiển thị badge trạng thái thống nhất cho Order, OrderItem, Table, Reservation, Stock, Publish

import { useLanguage } from '../../i18n/languageContext.js';

const STATUS_CONFIG = {
  // Order status
  OPEN:           { variant: 'info',    vi: 'Đang mở',        en: 'Open' },
  SERVING:        { variant: 'warn',    vi: 'Đang phục vụ',   en: 'Serving' },
  PAID:           { variant: 'success', vi: 'Đã thanh toán',  en: 'Paid' },
  CANCELLED:      { variant: 'danger',  vi: 'Đã hủy',         en: 'Cancelled' },

  // Order item status (kitchen)
  NEW:            { variant: 'info',    vi: 'Mới gọi',        en: 'New' },
  COOKING:        { variant: 'warn',    vi: 'Đang nấu',       en: 'Cooking' },
  READY:          { variant: 'accent',  vi: 'Sẵn sàng',       en: 'Ready' },
  SERVED:         { variant: 'success', vi: 'Đã lên món',     en: 'Served' },

  // Table status
  AVAILABLE:      { variant: 'success', vi: 'Trống',          en: 'Available' },
  OCCUPIED:       { variant: 'danger',  vi: 'Có khách',       en: 'Occupied' },
  RESERVED:       { variant: 'warn',    vi: 'Đã đặt trước',   en: 'Reserved' },
  OUT_OF_SERVICE: { variant: 'muted',   vi: 'Ngưng phục vụ',  en: 'Out of service' },

  // Reservation status
  PENDING:        { variant: 'warn',    vi: 'Chờ xác nhận',   en: 'Pending' },
  CONFIRMED:      { variant: 'info',    vi: 'Đã xác nhận',    en: 'Confirmed' },
  REJECTED:       { variant: 'danger',  vi: 'Đã từ chối',     en: 'Rejected' },
  NO_SHOW:        { variant: 'muted',   vi: 'Không đến',      en: 'No show' },
  COMPLETED:      { variant: 'success', vi: 'Hoàn tất',       en: 'Completed' },

  // Stock movement types & stock levels
  IN:             { variant: 'success', vi: 'Nhập kho',       en: 'Stock in' },
  OUT:            { variant: 'danger',  vi: 'Xuất kho',       en: 'Stock out' },
  ADJUST:         { variant: 'info',    vi: 'Điều chỉnh',     en: 'Adjust' },
  LOW_STOCK:      { variant: 'warn',    vi: 'Dưới ngưỡng',    en: 'Low stock' },
  OUT_OF_STOCK:   { variant: 'danger',  vi: 'Hết hàng',       en: 'Out of stock' },
  IN_STOCK:       { variant: 'success', vi: 'Đủ hàng',        en: 'In stock' },

  // Payment methods
  CASH:           { variant: 'success', vi: 'Tiền mặt',       en: 'Cash' },
  CARD:           { variant: 'info',    vi: 'Thẻ',            en: 'Card' },
  TRANSFER:       { variant: 'purple',  vi: 'Chuyển khoản',   en: 'Transfer' },
  E_WALLET:       { variant: 'accent',  vi: 'Ví điện tử',     en: 'E-Wallet' },

  // Boolean / moderation states
  ACTIVE:         { variant: 'success', vi: 'Hoạt động',      en: 'Active' },
  INACTIVE:       { variant: 'muted',   vi: 'Đã khóa',        en: 'Inactive' },
  PUBLISHED:      { variant: 'success', vi: 'Đã duyệt',       en: 'Published' },
  HIDDEN:         { variant: 'muted',   vi: 'Đang ẩn',        en: 'Hidden' },
};

export default function StatusBadge({ status, label, variant }) {
  const { lang } = useLanguage();
  const key = typeof status === 'string' ? status.toUpperCase() : status;
  const conf = STATUS_CONFIG[key];
  const resolvedVariant = variant || conf?.variant || 'muted';
  const resolvedLabel = label || (conf ? (lang === 'en' ? conf.en : conf.vi) : String(status ?? '—'));

  return (
    <span className={`adm-badge adm-badge--${resolvedVariant}`}>
      {resolvedLabel}
    </span>
  );
}
