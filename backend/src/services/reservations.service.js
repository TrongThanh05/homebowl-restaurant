// src/services/reservations.service.js

import * as defaultReservationsRepo from '../repositories/reservations.repository.js';
import { syncTableStatusTx as defaultSyncTableStatusTx } from '../repositories/tables.repository.js';
import { getPool as defaultGetPool, sql } from '../config/database.js';
import { badRequest, notFound, conflict } from '../utils/errors.js';

export const RESERVATION_CONFLICT_HOURS = 2;

export const VALID_STATUSES = ['PENDING', 'CONFIRMED', 'CANCELLED', 'NO_SHOW', 'COMPLETED'];

export const RESERVATION_TRANSITIONS = Object.freeze({
  PENDING: ['CONFIRMED', 'CANCELLED'],
  CONFIRMED: ['COMPLETED', 'NO_SHOW', 'CANCELLED'],
  CANCELLED: [],
  NO_SHOW: [],
  COMPLETED: [],
});

function validateCustomerContact(body) {
  const fullName = typeof body?.full_name === 'string' ? body.full_name.trim() : '';
  if (!fullName || fullName.length > 150) {
    throw badRequest('Tên khách hàng là bắt buộc (tối đa 150 ký tự)');
  }

  const phone = typeof body?.phone === 'string' ? body.phone.trim() : '';
  if (!phone) {
    throw badRequest('Số điện thoại là bắt buộc');
  }
  if (phone.length > 20 || !/^[0-9+\-\s().]{6,20}$/.test(phone)) {
    throw badRequest('Số điện thoại không hợp lệ');
  }

  const email = body?.email !== undefined && body?.email !== null && String(body.email).trim() !== ''
    ? String(body.email).trim()
    : null;
  if (email && (email.length > 150 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) {
    throw badRequest('Định dạng email không hợp lệ');
  }

  return { fullName, phone, email };
}

function parseDateBoundary(val, endOfDay = false) {
  if (!val) return null;
  const s = String(val).trim();
  if (!s) return null;
  const d = /^\d{4}-\d{2}-\d{2}$/.test(s)
    ? new Date(`${s}T${endOfDay ? '23:59:59.999' : '00:00:00.000'}`)
    : new Date(s);
  if (isNaN(d.getTime())) throw badRequest('Định dạng ngày lọc không hợp lệ');
  return d;
}

export function createReservationsService({
  repo = defaultReservationsRepo,
  syncTableStatusTx = defaultSyncTableStatusTx,
  getPool = defaultGetPool,
  createTransaction = async () => {
    const pool = await getPool();
    return new sql.Transaction(pool);
  },
} = {}) {
  async function validateTableAssignment(tableId, guests, reservedAt, excludeReservationId, tx) {
    const table = await repo.findTableByIdTx(tableId, tx);
    if (!table) throw notFound('Bàn không tồn tại');
    if (table.status === 'OUT_OF_SERVICE') {
      throw conflict('Bàn đang ngừng phục vụ (OUT_OF_SERVICE)', 'TABLE_OUT_OF_SERVICE');
    }
    if (Number(table.capacity) < Number(guests)) {
      throw conflict(
        `Sức chứa bàn ${table.code} (${table.capacity} chỗ) nhỏ hơn số khách (${guests})`,
        'TABLE_CAPACITY_EXCEEDED'
      );
    }
    const overlap = await repo.findConflictingReservationTx(
      tableId,
      reservedAt,
      RESERVATION_CONFLICT_HOURS,
      excludeReservationId,
      tx
    );
    if (overlap) {
      throw conflict(
        `Bàn ${table.code} đã có đặt bàn khác trong khoảng ±${RESERVATION_CONFLICT_HOURS} giờ`,
        'RESERVATION_TIME_CONFLICT'
      );
    }
    return table;
  }

  async function createPublic(body, user = null) {
    const { fullName, phone, email } = validateCustomerContact(body);
    if (!body?.reserved_at) throw badRequest('Thời gian đặt bàn là bắt buộc');

    const reservedDate = new Date(body.reserved_at);
    if (isNaN(reservedDate.getTime())) throw badRequest('Thời gian đặt bàn không hợp lệ');
    if (reservedDate <= new Date()) throw badRequest('Thời gian đặt bàn phải là thời điểm trong tương lai');

    const guestsNum = Number(body.guests);
    if (!Number.isInteger(guestsNum) || guestsNum <= 0) {
      throw badRequest('Số khách phải là số nguyên lớn hơn 0');
    }

    const customer = await repo.findOrCreateCustomer(fullName, phone, email, null, user?.id ?? null);
    return repo.createReservation(customer.id, reservedDate, guestsNum, body.note ?? null);
  }

  async function createAdmin(body) {
    const { fullName, phone, email } = validateCustomerContact(body);
    const reservedDate = body?.reserved_at ? new Date(body.reserved_at) : new Date();
    if (isNaN(reservedDate.getTime())) throw badRequest('Thời gian đặt bàn không hợp lệ');

    const guestsNum = Number(body?.guests);
    if (!Number.isInteger(guestsNum) || guestsNum <= 0) {
      throw badRequest('Số khách phải là số nguyên lớn hơn 0');
    }

    const tableId = body?.table_id ? Number(body.table_id) : null;
    const requestedStatus = body?.status || (tableId ? 'CONFIRMED' : 'PENDING');
    if (!['PENDING', 'CONFIRMED'].includes(requestedStatus)) {
      throw badRequest('Đặt bàn mới chỉ có thể ở trạng thái PENDING hoặc CONFIRMED');
    }

    const tx = await createTransaction();
    await tx.begin();
    try {
      if (tableId) {
        await validateTableAssignment(tableId, guestsNum, reservedDate, null, tx);
      }
      const customer = await repo.findOrCreateCustomer(fullName, phone, email, tx);
      const created = await repo.createReservation(
        customer.id,
        reservedDate,
        guestsNum,
        body?.note ?? null,
        { tableId, status: requestedStatus },
        tx
      );
      if (tableId) {
        await syncTableStatusTx(tableId, tx);
      }
      await tx.commit();
      return created;
    } catch (err) {
      try { await tx.rollback(); } catch { /* ignore */ }
      throw err;
    }
  }

  async function listReservations(query) {
    const page = Math.max(1, parseInt(query.page || '1', 10));
    const pageSize = Math.min(100, Math.max(1, parseInt(query.pageSize || '10', 10)));
    const status = query.status || null;
    const from = parseDateBoundary(query.from, false);
    const to = parseDateBoundary(query.to, true);
    const search = query.search?.trim() || null;

    if (status && !VALID_STATUSES.includes(status)) {
      throw badRequest(`Trạng thái không hợp lệ. Các giá trị hợp lệ: ${VALID_STATUSES.join(', ')}`);
    }

    const [items, total] = await Promise.all([
      repo.listReservations({ status, from, to, search, page, pageSize }),
      repo.countReservations({ status, from, to, search }),
    ]);

    return { items, meta: { page, pageSize, total } };
  }

  async function getReservationById(id) {
    const r = await repo.findReservationById(Number(id));
    if (!r) throw notFound('Đặt bàn không tồn tại');
    return r;
  }

  async function updateReservation(id, body) {
    const rid = Number(id);
    if (!Number.isInteger(rid) || rid <= 0) throw badRequest('ID đặt bàn không hợp lệ');

    if (body?.status !== undefined && !VALID_STATUSES.includes(body.status)) {
      throw badRequest(`Trạng thái không hợp lệ. Các giá trị hợp lệ: ${VALID_STATUSES.join(', ')}`);
    }

    const tx = await createTransaction();
    await tx.begin();
    try {
      const current = await repo.findReservationById(rid, tx);
      if (!current) throw notFound('Đặt bàn không tồn tại');

      if (body?.status !== undefined && body.status !== current.status) {
        const allowed = RESERVATION_TRANSITIONS[current.status] || [];
        if (!allowed.includes(body.status)) {
          throw conflict(
            `Không thể chuyển trạng thái đặt bàn từ ${current.status} sang ${body.status}`,
            'INVALID_RESERVATION_TRANSITION'
          );
        }
      }

      const nextStatus = body?.status ?? current.status;
      const nextGuests = body?.guests !== undefined ? Number(body.guests) : Number(current.guests);
      if (!Number.isInteger(nextGuests) || nextGuests <= 0) {
        throw badRequest('Số khách phải là số nguyên lớn hơn 0');
      }

      const nextReservedAt = body?.reserved_at ? new Date(body.reserved_at) : new Date(current.reserved_at);
      if (isNaN(nextReservedAt.getTime())) throw badRequest('Thời gian đặt bàn không hợp lệ');

      const nextTableId = body?.table_id !== undefined
        ? (body.table_id ? Number(body.table_id) : null)
        : current.table_id;

      if (nextTableId && ['PENDING', 'CONFIRMED'].includes(nextStatus)) {
        await validateTableAssignment(nextTableId, nextGuests, nextReservedAt, rid, tx);
      }

      const updated = await repo.updateReservation(rid, {
        ...(body?.status !== undefined ? { status: body.status } : {}),
        ...(body?.table_id !== undefined ? { table_id: nextTableId } : {}),
        ...(body?.note !== undefined ? { note: body.note } : {}),
        ...(body?.reserved_at !== undefined ? { reserved_at: nextReservedAt } : {}),
        ...(body?.guests !== undefined ? { guests: nextGuests } : {}),
      }, tx);

      if (current.table_id && current.table_id !== nextTableId) {
        await syncTableStatusTx(current.table_id, tx);
      }
      if (nextTableId) {
        await syncTableStatusTx(nextTableId, tx);
      }

      await tx.commit();
      return updated;
    } catch (err) {
      try { await tx.rollback(); } catch { /* ignore */ }
      throw err;
    }
  }

  return {
    createPublic,
    createAdmin,
    listReservations,
    getReservationById,
    updateReservation,
  };
}

const defaultService = createReservationsService();

export const createPublic = defaultService.createPublic;
export const createAdmin = defaultService.createAdmin;
export const listReservations = defaultService.listReservations;
export const getReservationById = defaultService.getReservationById;
export const updateReservation = defaultService.updateReservation;
