// src/services/reservations.service.js
// Nghiệp vụ đặt bàn trực tuyến, kiểm tra bàn trống, chống trùng trong transaction & phân quyền chuyển trạng thái

import * as defaultReservationsRepo from '../repositories/reservations.repository.js';
import { syncTableStatusTx as defaultSyncTableStatusTx } from '../repositories/tables.repository.js';
import { getPool as defaultGetPool, sql } from '../config/database.js';
import { createNotificationService } from './notification.service.js';
import { badRequest, forbidden, notFound, conflict } from '../utils/errors.js';
import { toVietnamWallClock } from '../utils/timezone.js';
import { generateReservationCode } from '../utils/reservationCode.js';
import {
  VALID_STATUSES,
  RESERVATION_TRANSITIONS,
  STATUS_ROLE_PERMISSIONS,
  normalizeReservationSettings,
  normalizePhoneDigits,
  validateCustomerContact,
  validatePublicReservationPayload,
  validateAvailabilityQuery,
  validateLayoutQuery,
  validateReservationCode,
  validateCustomerCancelPayload,
  validateLookupPayload,
  validatePostCancelPayload,
  validateAdminListQuery,
  validateStatusPatchPayload,
  validateTableIds,
  validatePreOrderItems,
  validateGuests,
  parseSlotDateTime,
} from '../validators/reservations.validator.js';
import {
  toPublicReservationDto,
  toLookupReservationDto,
  toAdminReservationDto,
  toAvailabilityResponseDto,
} from '../dtos/reservations.dto.js';

export const RESERVATION_CONFLICT_HOURS = 2;
export { VALID_STATUSES, RESERVATION_TRANSITIONS, STATUS_ROLE_PERMISSIONS };

function extractCurrentTableIds(row) {
  if (Array.isArray(row?.tables) && row.tables.length > 0) {
    return row.tables.map((t) => Number(t.id)).filter((id) => Number.isInteger(id) && id > 0);
  }
  if (row?.table_id) {
    return [Number(row.table_id)];
  }
  return [];
}

export function createReservationsService({
  repo = defaultReservationsRepo,
  syncTableStatusTx = defaultSyncTableStatusTx,
  getPool = defaultGetPool,
  createTransaction = async () => {
    const pool = await getPool();
    return new sql.Transaction(pool);
  },
  notificationService = createNotificationService(),
  nowProvider = () => new Date(),
  logger = console,
} = {}) {
  async function loadSettings() {
    if (typeof repo.getReservationSettings !== 'function') {
      return normalizeReservationSettings({});
    }
    const raw = await repo.getReservationSettings();
    const { settings, errors } = normalizeReservationSettings(raw, { collectErrors: true });
    if (errors.length > 0) {
      logger.warn?.('[ReservationConfig]', errors.join(' | '));
    }
    return settings;
  }

  async function validateStartupConfig() {
    if (typeof repo.getReservationSettings !== 'function') return;
    const raw = await repo.getReservationSettings();
    const { settings, errors } = normalizeReservationSettings(raw, { collectErrors: true });
    if (errors.length > 0) {
      logger.warn?.('[ReservationConfig] Cấu hình đặt bàn trong site_settings có cảnh báo:', errors.join(' | '));
    } else {
      logger.info?.(
        `[ReservationConfig] Đã nạp cấu hình: ${settings.openTime}–${settings.closeTime} (nhận đặt cuối ${settings.lastSlotTime}), tối đa ${settings.maxGuests} khách, giữ bàn ${settings.holdMinutes} phút.`
      );
    }
    return settings;
  }

  function isUniqueCodeViolation(err) {
    const num = Number(err?.number ?? err?.originalError?.info?.number ?? 0);
    if (num === 2601 || num === 2627) return true;
    return /UX_reservations_code|duplicate key|unique.*constraint/i.test(String(err?.message || ''));
  }

  async function generateUniqueReservationCode(tx) {
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const code = generateReservationCode();
      if (typeof repo.reservationCodeExistsTx !== 'function') {
        return code;
      }
      const exists = await repo.reservationCodeExistsTx(code, tx);
      if (!exists) return code;
    }
    throw conflict('Không thể sinh mã đặt bàn duy nhất, vui lòng thử lại', 'CODE_GENERATION_FAILED');
  }

  async function validateTablesAssignmentTx(tableIds, guests, reservedAt, settings, excludeReservationId, tx) {
    if (!tableIds || tableIds.length === 0) return [];

    let tables;
    if (typeof repo.findTablesByIdsTx === 'function') {
      tables = await repo.findTablesByIdsTx(tableIds, tx);
    } else {
      const found = [];
      for (const tid of tableIds) {
        const t = await repo.findTableByIdTx(tid, tx);
        if (t) found.push(t);
      }
      tables = found;
    }

    if (tables.length !== tableIds.length) {
      throw notFound('Một hoặc nhiều bàn được chọn không tồn tại');
    }

    const outOfService = tables.find((t) => t.status === 'OUT_OF_SERVICE');
    if (outOfService) {
      throw conflict(
        `Bàn ${outOfService.code} đang ngừng phục vụ (OUT_OF_SERVICE)`,
        'TABLE_OUT_OF_SERVICE'
      );
    }

    const totalCapacity = tables.reduce((sum, t) => sum + Number(t.capacity || 0), 0);
    if (Number(guests) > totalCapacity) {
      const codes = tables.map((t) => t.code).join(', ');
      throw conflict(
        `Số khách (${guests}) vượt quá tổng sức chứa (${totalCapacity} chỗ) của bàn ${codes}`,
        'TABLE_CAPACITY_EXCEEDED'
      );
    }

    let overlap = null;
    if (typeof repo.findConflictingReservationsForTablesTx === 'function') {
      overlap = await repo.findConflictingReservationsForTablesTx(
        tableIds,
        reservedAt,
        settings.holdMinutes,
        settings.pendingHoldMinutes,
        excludeReservationId,
        tx
      );
    } else if (typeof repo.findConflictingReservationTx === 'function') {
      for (const tid of tableIds) {
        overlap = await repo.findConflictingReservationTx(
          tid,
          reservedAt,
          RESERVATION_CONFLICT_HOURS,
          excludeReservationId,
          tx
        );
        if (overlap) break;
      }
    }

    if (overlap) {
      if (overlap.conflict_type === 'ORDER') {
        throw conflict(
          'Bàn đang có đơn hàng phục vụ (OPEN/SERVING) trong khung giờ này',
          'RESERVATION_TIME_CONFLICT'
        );
      }
      throw conflict(
        `Bàn đã có lượt đặt khác trong khoảng ±${settings.holdMinutes} phút`,
        'RESERVATION_TIME_CONFLICT'
      );
    }

    return tables;
  }

  async function resolvePreOrderItemsTx(rawItems, tx) {
    if (!Array.isArray(rawItems) || rawItems.length === 0) return [];
    const ids = rawItems.map((i) => i.menu_item_id);
    if (typeof repo.findMenuItemsByIdsTx !== 'function') {
      throw badRequest('Hệ thống chưa hỗ trợ tra cứu món đặt trước');
    }
    const dbItems = await repo.findMenuItemsByIdsTx(ids, tx);
    const byId = new Map(dbItems.map((m) => [Number(m.id), m]));

    return rawItems.map((entry) => {
      const found = byId.get(Number(entry.menu_item_id));
      if (!found) {
        throw notFound(`Món ăn #${entry.menu_item_id} không tồn tại`);
      }
      if (!found.is_available) {
        throw conflict(`Món "${found.name}" hiện đang tạm hết hoặc ngừng phục vụ`, 'MENU_ITEM_UNAVAILABLE');
      }
      return {
        menu_item_id: Number(found.id),
        quantity: entry.quantity,
        unit_price: Number(found.price),
        note: entry.note ?? null,
      };
    });
  }

  async function getAvailability(query = {}) {
    const settings = await loadSettings();
    const { slot, guests } = validateAvailabilityQuery(query, settings, nowProvider());
    const tables = await repo.listTablesWithAvailability({
      reservedAtVnLocal: slot.vnLocalString,
      holdMinutes: settings.holdMinutes,
      pendingHoldMinutes: settings.pendingHoldMinutes,
    });
    return toAvailabilityResponseDto({ slot, guests, settings, tables });
  }

  async function getRestaurantLayout(query = {}) {
    const settings = await loadSettings();
    const { floor, slot } = validateLayoutQuery(query, settings);
    const { items, tables } = await repo.listLayoutWithAvailability({
      floor,
      reservedAtVnLocal: slot ? slot.vnLocalString : null,
      holdMinutes: settings.holdMinutes,
      pendingHoldMinutes: settings.pendingHoldMinutes,
    });

    return {
      slot: slot
        ? { date: slot.vnDate, time: slot.vnTime, reserved_at: slot.vnIsoString }
        : null,
      config: {
        open_time: settings.openTime,
        close_time: settings.closeTime,
        last_slot_time: settings.lastSlotTime,
        slot_minutes: settings.slotMinutes,
        max_guests: settings.maxGuests,
        hold_minutes: settings.holdMinutes,
      },
      items,
      tables: tables.map((t) => ({
        ...t,
        table_type: t.table_type || 'STANDARD',
      })),
    };
  }

  async function createPublic(body, user = null) {
    const settings = await loadSettings();
    const payload = validatePublicReservationPayload(body, settings, nowProvider());

    const tx = await createTransaction();
    await tx.begin();
    let created;
    try {
      if (payload.tableIds.length > 0) {
        await validateTablesAssignmentTx(
          payload.tableIds,
          payload.guests,
          payload.slot.date,
          settings,
          null,
          tx
        );
      }

      const resolvedItems = await resolvePreOrderItemsTx(payload.items, tx);

      const customer = await repo.findOrCreateCustomer(
        payload.fullName,
        payload.phone,
        payload.email,
        tx,
        user?.id ?? null
      );

      for (let attempt = 0; attempt < 5; attempt += 1) {
        const reservationCode = await generateUniqueReservationCode(tx);
        try {
          created = await repo.createReservation(
            customer.id,
            payload.slot.date,
            payload.guests,
            payload.note,
            {
              reservationCode,
              guestName: payload.fullName,
              guestPhone: payload.phone,
              guestEmail: payload.email,
              tableIds: payload.tableIds,
              tableId: payload.tableIds[0] ?? null,
              tableType: payload.tableType,
              occasion: payload.occasion,
              seatingPreference: payload.seatingPreference,
              promoCode: payload.promoCode,
              items: resolvedItems,
              status: 'PENDING',
            },
            tx
          );
          break;
        } catch (insertErr) {
          if (isUniqueCodeViolation(insertErr) && attempt < 4) {
            continue;
          }
          throw insertErr;
        }
      }

      await tx.commit();
    } catch (err) {
      try { await tx.rollback(); } catch { /* ignore */ }
      throw err;
    }

    try {
      await notificationService.sendReservationReceived({
        reservationCode: created.reservation_code,
        customerName: payload.fullName,
        email: payload.email || created.guest_email || created.customer_email,
        reservedAt: payload.slot.vnIsoString,
        guests: payload.guests,
      });
    } catch {
      /* Notification stub errors must not fail booking */
    }

    return toPublicReservationDto(created);
  }

  async function createAdmin(body) {
    const settings = await loadSettings();
    const { fullName, phone, email } = validateCustomerContact(body);

    const slot = body?.reserved_at || body?.date || body?.time
      ? parseSlotDateTime({ date: body.date, time: body.time, reserved_at: body.reserved_at })
      : toVietnamWallClock(nowProvider());

    const guestsNum = validateGuests(body?.guests, 200);
    const tableIds = validateTableIds(body?.table_ids, body?.table_id);
    const rawItems = validatePreOrderItems(body?.items ?? body?.pre_order_items);

    const requestedStatus = body?.status
      ? String(body.status).trim().toUpperCase()
      : (tableIds.length > 0 ? 'CONFIRMED' : 'PENDING');
    if (!['PENDING', 'CONFIRMED'].includes(requestedStatus)) {
      throw badRequest('Đặt bàn mới chỉ có thể ở trạng thái PENDING hoặc CONFIRMED');
    }
    if (requestedStatus === 'CONFIRMED' && tableIds.length === 0) {
      throw badRequest('Vui lòng gán ít nhất một bàn khi tạo đặt bàn ở trạng thái CONFIRMED');
    }

    const tx = await createTransaction();
    await tx.begin();
    try {
      if (tableIds.length > 0) {
        await validateTablesAssignmentTx(tableIds, guestsNum, slot.date, settings, null, tx);
      }
      const resolvedItems = await resolvePreOrderItemsTx(rawItems, tx);
      const customer = await repo.findOrCreateCustomer(fullName, phone, email, tx);
      const reservationCode = await generateUniqueReservationCode(tx);

      const created = await repo.createReservation(
        customer.id,
        slot.date,
        guestsNum,
        body?.note ?? null,
        {
          reservationCode,
          guestName: fullName,
          guestPhone: phone,
          guestEmail: email,
          tableIds,
          tableId: tableIds[0] ?? null,
          tableType: body?.table_type ?? null,
          occasion: body?.occasion ?? null,
          seatingPreference: body?.seating_preference ?? null,
          items: resolvedItems,
          status: requestedStatus,
        },
        tx
      );

      for (const tid of tableIds) {
        await syncTableStatusTx(tid, tx);
      }

      await tx.commit();
      return toAdminReservationDto(created);
    } catch (err) {
      try { await tx.rollback(); } catch { /* ignore */ }
      throw err;
    }
  }

  async function lookupByCode(rawCode) {
    const code = validateReservationCode(rawCode);
    const found = await repo.findReservationByCode(code);
    if (!found) {
      throw notFound('Không tìm thấy thông tin đặt bàn với mã đã nhập');
    }
    return toPublicReservationDto(found, { maskContact: true });
  }

  async function cancelByCode(rawCode, body = {}, actorUser = null) {
    const code = validateReservationCode(rawCode);
    const { phone, reason } = validateCustomerCancelPayload(body);

    const tx = await createTransaction();
    await tx.begin();
    let updated;
    try {
      const current = await repo.findReservationByCode(code, tx);
      if (!current) {
        throw notFound('Không tìm thấy thông tin đặt bàn với mã đã nhập');
      }

      const isOwnerUser = Boolean(
        actorUser?.id && current.customer_user_id && Number(actorUser.id) === Number(current.customer_user_id)
      );
      const expectedDigits = normalizePhoneDigits(current.guest_phone ?? current.customer_phone ?? '');
      const providedDigits = normalizePhoneDigits(phone);
      const isPhoneMatch = Boolean(expectedDigits && providedDigits && expectedDigits === providedDigits);

      if (!isOwnerUser && !isPhoneMatch) {
        if (!phone) {
          throw badRequest('Vui lòng nhập số điện thoại đã dùng khi đặt bàn để xác nhận hủy');
        }
        throw forbidden('Số điện thoại xác nhận không khớp với lượt đặt bàn này');
      }

      if (!['PENDING', 'CONFIRMED'].includes(current.status)) {
        throw conflict(
          `Không thể hủy lượt đặt bàn đang ở trạng thái ${current.status}`,
          'INVALID_RESERVATION_TRANSITION'
        );
      }

      const cancelNote = reason
        ? (current.note ? `${current.note} [Khách tự hủy: ${reason}]` : `[Khách tự hủy: ${reason}]`).slice(0, 500)
        : current.note;

      updated = await repo.updateReservation(
        current.id,
        {
          status: 'CANCELLED',
          ...(reason ? { note: cancelNote } : {}),
        },
        tx
      );

      const affectedTableIds = extractCurrentTableIds(current);
      for (const tid of affectedTableIds) {
        await syncTableStatusTx(tid, tx);
      }

      await tx.commit();
    } catch (err) {
      try { await tx.rollback(); } catch { /* ignore */ }
      throw err;
    }

    try {
      await notificationService.sendReservationStatusChanged({
        reservationCode: updated.reservation_code,
        status: updated.status,
        customerName: updated.guest_name ?? updated.customer_name,
        email: updated.guest_email ?? updated.customer_email,
        reservedAt: updated.reserved_at,
      });
    } catch {
      /* ignore notification stub error */
    }

    return toPublicReservationDto(updated, { maskContact: true });
  }

  async function lookupByCodeAndPhone(body = {}) {
    const { code, phone } = validateLookupPayload(body);

    if (code && phone) {
      const found = await repo.findByCodeAndPhone(code, phone);
      if (!found) {
        throw notFound('Không tìm thấy đơn đặt bàn với thông tin này.');
      }
      return toLookupReservationDto(found);
    }

    if (code) {
      const found = repo.findByReservationCodeForLookup
        ? await repo.findByReservationCodeForLookup(code)
        : await repo.findReservationByCode(code);
      if (!found) {
        throw notFound('Không tìm thấy đơn đặt bàn với thông tin này.');
      }
      return toLookupReservationDto(found);
    }

    const rows = repo.findByPhoneForLookup
      ? await repo.findByPhoneForLookup(phone)
      : [];
    if (!rows || rows.length === 0) {
      throw notFound('Không tìm thấy đơn đặt bàn với thông tin này.');
    }
    if (rows.length === 1) {
      return toLookupReservationDto(rows[0]);
    }
    return {
      items: rows.map(toLookupReservationDto),
      total: rows.length,
    };
  }

  async function cancelByCodeAndPhone(body = {}) {
    const { code, phone, reason } = validatePostCancelPayload(body);

    const tx = await createTransaction();
    await tx.begin();
    let updated;
    try {
      const current = await repo.findByCodeAndPhone(code, phone, tx);
      if (!current) {
        throw notFound('Không tìm thấy đơn đặt bàn với mã và số điện thoại này.');
      }

      if (!current.can_cancel) {
        throw conflict(
          'Đơn này không thể hủy online. Vui lòng gọi nhà hàng.',
          'CANNOT_CANCEL'
        );
      }

      const cancelNote = reason
        ? (current.note ? `${current.note} [Khách tự hủy: ${reason}]` : `[Khách tự hủy: ${reason}]`).slice(0, 500)
        : current.note;

      updated = await repo.updateReservation(
        current.id,
        {
          status: 'CANCELLED',
          ...(reason ? { note: cancelNote } : {}),
        },
        tx
      );

      const affectedTableIds = extractCurrentTableIds(current);
      for (const tid of affectedTableIds) {
        await syncTableStatusTx(tid, tx);
      }

      await tx.commit();
    } catch (err) {
      try { await tx.rollback(); } catch { /* ignore */ }
      throw err;
    }

    try {
      await notificationService.sendReservationStatusChanged({
        reservationCode: updated.reservation_code,
        status: updated.status,
        customerName: updated.guest_name ?? updated.customer_name,
        email: updated.guest_email ?? updated.customer_email,
        reservedAt: updated.reserved_at,
      });
    } catch {
      /* ignore notification stub error */
    }

    return {
      reservationCode: updated.reservation_code,
      reservation_code: updated.reservation_code,
      status: updated.status,
    };
  }

  async function listReservations(query = {}) {
    const { page, pageSize, status, dateVn, fromVn, toVn, search } = validateAdminListQuery(query);
    const [rows, total] = await Promise.all([
      repo.listReservations({ status, dateVn, fromVn, toVn, search, page, pageSize }),
      repo.countReservations({ status, dateVn, fromVn, toVn, search }),
    ]);
    return {
      items: rows.map(toAdminReservationDto),
      meta: { page, pageSize, limit: pageSize, total },
    };
  }

  async function getReservationById(id) {
    const rid = Number(id);
    if (!Number.isInteger(rid) || rid <= 0) throw badRequest('ID đặt bàn không hợp lệ');
    const r = await repo.findReservationById(rid);
    if (!r) throw notFound('Đặt bàn không tồn tại');
    return toAdminReservationDto(r);
  }

  async function updateReservation(id, body, actorUser = undefined) {
    const rid = Number(id);
    if (!Number.isInteger(rid) || rid <= 0) throw badRequest('ID đặt bàn không hợp lệ');

    const patch = validateStatusPatchPayload(body);
    const settings = await loadSettings();

    const tx = await createTransaction();
    await tx.begin();
    let current;
    let updated;
    try {
      current = await repo.findReservationById(rid, tx);
      if (!current) throw notFound('Đặt bàn không tồn tại');

      if (patch.status !== undefined && patch.status !== current.status) {
        // Kiểm tra phân quyền chi tiết theo hành động ở backend
        if (actorUser !== undefined) {
          const allowedRoles = STATUS_ROLE_PERMISSIONS[patch.status] || ['MANAGER', 'ADMIN'];
          if (!actorUser?.roleName || !allowedRoles.includes(actorUser.roleName)) {
            throw forbidden(
              `Vai trò ${actorUser?.roleName || 'hiện tại'} không được phép chuyển đặt bàn sang trạng thái ${patch.status}`
            );
          }
        }

        const allowed = RESERVATION_TRANSITIONS[current.status] || [];
        if (!allowed.includes(patch.status)) {
          throw conflict(
            `Không thể chuyển trạng thái đặt bàn từ ${current.status} sang ${patch.status}`,
            'INVALID_RESERVATION_TRANSITION'
          );
        }
      }

      // WAITER chỉ được chuyển trạng thái hoàn tất / không đến, không tự ý sửa thông tin đặt bàn hoặc gán/đổi bàn khi chưa có quyền MANAGER/ADMIN
      if (
        actorUser !== undefined &&
        actorUser?.roleName === 'WAITER' &&
        (patch.tableIds !== undefined || patch.guests !== undefined || patch.slot !== undefined)
      ) {
        throw forbidden('Nhân viên phục vụ chỉ được cập nhật trạng thái hoàn tất hoặc không đến');
      }

      const nextStatus = patch.status ?? current.status;
      const nextGuests = patch.guests !== undefined ? patch.guests : Number(current.guests);
      const nextReservedAt = patch.slot ? patch.slot.date : new Date(current.reserved_at);

      const currentTableIds = extractCurrentTableIds(current);
      const nextTableIds = patch.tableIds !== undefined ? patch.tableIds : currentTableIds;

      if (nextStatus === 'CONFIRMED' && nextTableIds.length === 0) {
        throw badRequest('Vui lòng gán ít nhất một bàn phù hợp trước khi xác nhận đặt bàn');
      }

      if (nextTableIds.length > 0 && ['PENDING', 'CONFIRMED'].includes(nextStatus)) {
        await validateTablesAssignmentTx(nextTableIds, nextGuests, nextReservedAt, settings, rid, tx);
      }

      let nextNote = patch.note;
      if (nextNote === undefined && patch.rejectionReason && nextStatus === 'REJECTED') {
        const prefix = `[Lý do từ chối: ${patch.rejectionReason}]`;
        nextNote = current.note ? `${current.note} ${prefix}`.slice(0, 500) : prefix;
      }

      const updateFields = {};
      if (patch.status !== undefined) updateFields.status = patch.status;
      if (patch.tableIds !== undefined) {
        updateFields.table_ids = nextTableIds;
        updateFields.table_id = nextTableIds[0] ?? null;
      }
      if (nextNote !== undefined) updateFields.note = nextNote;
      if (patch.slot !== undefined) updateFields.reserved_at = patch.slot.date;
      if (patch.guests !== undefined) updateFields.guests = nextGuests;

      updated = await repo.updateReservation(rid, updateFields, tx);

      const affectedTableIds = [...new Set([...currentTableIds, ...nextTableIds])];
      for (const tid of affectedTableIds) {
        await syncTableStatusTx(tid, tx);
      }

      await tx.commit();
    } catch (err) {
      try { await tx.rollback(); } catch { /* ignore */ }
      throw err;
    }

    if (patch.status !== undefined && patch.status !== current.status) {
      try {
        await notificationService.sendReservationStatusChanged({
          reservationCode: updated.reservation_code,
          status: updated.status,
          customerName: updated.guest_name ?? updated.customer_name,
          email: updated.guest_email ?? updated.customer_email,
          reservedAt: updated.reserved_at,
        });
      } catch {
        /* ignore notification stub error */
      }
    }

    return toAdminReservationDto(updated);
  }

  return {
    validateStartupConfig,
    getAvailability,
    getRestaurantLayout,
    createPublic,
    createAdmin,
    lookupByCode,
    cancelByCode,
    lookupByCodeAndPhone,
    cancelByCodeAndPhone,
    listReservations,
    getReservationById,
    updateReservation,
  };
}

const defaultService = createReservationsService();

export const validateStartupConfig = defaultService.validateStartupConfig;
export const getAvailability = defaultService.getAvailability;
export const getRestaurantLayout = defaultService.getRestaurantLayout;
export const createPublic = defaultService.createPublic;
export const createAdmin = defaultService.createAdmin;
export const lookupByCode = defaultService.lookupByCode;
export const cancelByCode = defaultService.cancelByCode;
export const lookupByCodeAndPhone = defaultService.lookupByCodeAndPhone;
export const cancelByCodeAndPhone = defaultService.cancelByCodeAndPhone;
export const listReservations = defaultService.listReservations;
export const getReservationById = defaultService.getReservationById;
export const updateReservation = defaultService.updateReservation;
