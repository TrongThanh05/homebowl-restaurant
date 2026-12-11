// src/dtos/reservations.dto.js
// Chuẩn hóa dữ liệu trả về cho API đặt bàn (ưu tiên snapshot thông tin liên hệ trên reservations)

import { formatDbDateTimeToVnIso } from '../utils/timezone.js';
import { maskEmail, maskPhone } from '../services/notification.service.js';

function normalizeTables(row) {
  if (Array.isArray(row.tables) && row.tables.length > 0) {
    return row.tables.map((t) => ({
      id: Number(t.id),
      code: t.code,
      area: t.area || null,
      capacity: Number(t.capacity),
      table_type: t.table_type || 'STANDARD',
      status: t.status,
    }));
  }
  if (row.table_id && row.table_code) {
    return [{
      id: Number(row.table_id),
      code: row.table_code,
      area: row.table_area || null,
      capacity: row.table_capacity !== undefined ? Number(row.table_capacity) : null,
      table_type: row.table_type_ref || row.table_dining_type || 'STANDARD',
      status: row.table_status || null,
    }];
  }
  return [];
}

function normalizePreOrderItems(row) {
  if (!Array.isArray(row.items) || row.items.length === 0) return [];
  return row.items.map((item) => {
    const qty = Number(item.quantity || 0);
    const unitPrice = Number(item.unit_price || 0);
    return {
      id: item.id !== undefined ? Number(item.id) : null,
      menu_item_id: Number(item.menu_item_id),
      name: item.name || item.item_name || null,
      image_url: item.image_url || null,
      quantity: qty,
      unit_price: unitPrice,
      line_total: qty * unitPrice,
      note: item.note || null,
    };
  });
}

export function toPublicReservationDto(row, { maskContact = false } = {}) {
  if (!row) return null;
  const tables = normalizeTables(row);
  const items = normalizePreOrderItems(row);
  const preOrderTotal = items.reduce((sum, i) => sum + i.line_total, 0);
  const tableCodes = tables.map((t) => t.code).filter(Boolean);
  const rawName = row.guest_name ?? row.customer_name ?? row.full_name ?? null;
  const rawPhone = row.guest_phone ?? row.customer_phone ?? row.phone ?? null;
  const rawEmail = row.guest_email ?? row.customer_email ?? row.email ?? null;

  const reservedAtIso = formatDbDateTimeToVnIso(row.reserved_at);
  const code = row.reservation_code || `#${row.id}`;

  return {
    id: row.id,
    reservationCode: code,
    reservation_code: code,
    status: row.status,
    reservedAt: reservedAtIso,
    reserved_at: reservedAtIso,
    guests: Number(row.guests),
    table_id: row.table_id ?? tables[0]?.id ?? null,
    table_ids: tables.map((t) => t.id),
    table_code: tableCodes.length > 0 ? tableCodes.join(', ') : (row.table_code || null),
    tables,
    items,
    pre_order_total: preOrderTotal,
    table_type: row.table_type || null,
    occasion: row.occasion || null,
    seating_preference: row.seating_preference || null,
    note: row.note || null,
    customer_name: rawName,
    customer_phone: maskContact ? maskPhone(rawPhone) : rawPhone,
    customer_email: maskContact ? maskEmail(rawEmail) : rawEmail,
    created_at: formatDbDateTimeToVnIso(row.created_at),
  };
}

export function toLookupReservationDto(row) {
  if (!row) return null;
  const tables = normalizeTables(row);
  const items = normalizePreOrderItems(row);
  const preOrderTotal = items.reduce((sum, i) => sum + i.line_total, 0);
  const tableCodes = tables.map((t) => t.code).filter(Boolean);
  const fullName = row.guest_name ?? row.customer_name ?? row.full_name ?? null;
  const reservedAtIso = formatDbDateTimeToVnIso(row.reserved_at);
  const code = row.reservation_code;

  return {
    reservationCode: code,
    reservation_code: code,
    status: row.status,
    reservedAt: reservedAtIso,
    reserved_at: reservedAtIso,
    guests: Number(row.guests),
    fullName,
    customer_name: fullName,
    note: row.note || null,
    canCancel: Boolean(row.can_cancel),
    table_code: tableCodes.length > 0 ? tableCodes.join(', ') : (row.table_code || null),
    tables,
    items,
    pre_order_total: preOrderTotal,
  };
}

export function toAdminReservationDto(row) {
  if (!row) return null;
  const tables = normalizeTables(row);
  const items = normalizePreOrderItems(row);
  const preOrderTotal = items.reduce((sum, i) => sum + i.line_total, 0);
  const tableCodes = tables.map((t) => t.code).filter(Boolean);

  return {
    id: row.id,
    reservation_code: row.reservation_code || `#${row.id}`,
    customer_id: row.customer_id,
    customer_name: row.guest_name ?? row.customer_name ?? row.full_name ?? null,
    customer_phone: row.guest_phone ?? row.customer_phone ?? row.phone ?? null,
    customer_email: row.guest_email ?? row.customer_email ?? row.email ?? null,
    table_id: row.table_id ?? tables[0]?.id ?? null,
    table_ids: tables.map((t) => t.id),
    table_code: tableCodes.length > 0 ? tableCodes.join(', ') : (row.table_code || null),
    tables,
    items,
    pre_order_total: preOrderTotal,
    reserved_at: formatDbDateTimeToVnIso(row.reserved_at),
    guests: Number(row.guests),
    table_type: row.table_type || null,
    occasion: row.occasion || null,
    seating_preference: row.seating_preference || null,
    promo_code: row.promo_code || null,
    note: row.note || null,
    status: row.status,
    created_at: formatDbDateTimeToVnIso(row.created_at),
  };
}

export function toAvailabilityResponseDto({ slot, guests, settings, tables }) {
  return {
    slot: {
      date: slot.vnDate,
      time: slot.vnTime,
      reserved_at: slot.vnIsoString,
      guests,
    },
    config: {
      open_time: settings.openTime,
      close_time: settings.closeTime,
      last_slot_time: settings.lastSlotTime,
      slot_minutes: settings.slotMinutes,
      max_guests: settings.maxGuests,
      hold_minutes: settings.holdMinutes,
    },
    tables: tables.map((t) => ({
      id: Number(t.id),
      code: t.code,
      area: t.area || null,
      capacity: Number(t.capacity),
      table_type: t.table_type || 'STANDARD',
      status: t.status,
      is_available: Boolean(t.is_available),
      unavailable_reason: t.unavailable_reason || null,
    })),
  };
}
