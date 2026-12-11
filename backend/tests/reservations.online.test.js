// tests/reservations.online.test.js
// Kiểm thử chức năng đặt bàn trực tuyến: validation, UTC+7, sức chứa đa bàn, xung đột, rollback, chuyển trạng thái, RBAC

import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import jwt from 'jsonwebtoken';

import { env } from '../src/config/env.js';
import { createRouter } from '../src/utils/router.js';
import { sendError } from '../src/utils/http.js';
import { createAuthenticate } from '../src/middlewares/auth.js';
import { createReservationsRoutes } from '../src/routes/reservations.routes.js';
import { createReservationsController } from '../src/controllers/reservations.controller.js';
import { createReservationsService } from '../src/services/reservations.service.js';
import { parseVietnamDateTime } from '../src/utils/timezone.js';

function makeTx() {
  return {
    committed: false,
    rolledBack: false,
    async begin() {},
    async commit() { this.committed = true; },
    async rollback() { this.rolledBack = true; },
  };
}

function createMockReq(method, url, headers = {}, body = null) {
  const req = new EventEmitter();
  req.method = method;
  req.url = url;
  req.headers = { ...headers };
  req.socket = { remoteAddress: '127.0.0.1' };
  process.nextTick(() => {
    if (body !== null) {
      req.emit('data', Buffer.from(JSON.stringify(body)));
    }
    req.emit('end');
  });
  return req;
}

function createMockRes() {
  const headers = {};
  let raw = '';
  return {
    headers,
    statusCode: 200,
    writableEnded: false,
    setHeader(k, v) { headers[k.toLowerCase()] = v; },
    writeHead(code, head) {
      this.statusCode = code;
      if (head) for (const [k, v] of Object.entries(head)) headers[k.toLowerCase()] = v;
    },
    write(chunk) { raw += chunk; },
    end(chunk) { if (chunk) raw += chunk; this.writableEnded = true; },
    get json() { return raw ? JSON.parse(raw) : null; },
  };
}

async function dispatch(router, method, url, headers = {}, body = null) {
  const req = createMockReq(method, url, headers, body);
  const res = createMockRes();
  try {
    const matched = await router.handle(req, res);
    if (!matched && !res.writableEnded) {
      res.writeHead(404);
      res.end(JSON.stringify({ success: false }));
    }
  } catch (err) {
    if (!res.writableEnded) sendError(res, err);
  }
  return res;
}

const FIXED_NOW = new Date('2026-12-10T03:00:00.000Z'); // 10:00 UTC+7 ngày 2026-12-10

function createBaseMockRepo(overrides = {}) {
  return {
    async getReservationSettings() {
      return {
        reservation_open_time: '09:30',
        reservation_close_time: '23:00',
        reservation_slot_minutes: '30',
        reservation_max_guests: '10',
        reservation_hold_minutes: '120',
        reservation_pending_hold_minutes: '120',
      };
    },
    async reservationCodeExistsTx() {
      return false;
    },
    async findOrCreateCustomer(fullName, phone, email) {
      return { id: 1, full_name: fullName, phone, email };
    },
    async findTablesByIdsTx(ids) {
      const catalog = [
        { id: 1, code: 'A01', area: 'Tầng 1', capacity: 2, status: 'AVAILABLE' },
        { id: 2, code: 'A02', area: 'Tầng 1', capacity: 4, status: 'AVAILABLE' },
        { id: 3, code: 'B01', area: 'Sân vườn', capacity: 6, status: 'AVAILABLE' },
        { id: 4, code: 'VIP-2', area: 'Tầng 2', capacity: 8, status: 'OUT_OF_SERVICE' },
      ];
      return catalog.filter((t) => ids.includes(t.id));
    },
    async findConflictingReservationsForTablesTx() {
      return null;
    },
    async createReservation(customerId, reservedAt, guests, note, opts) {
      return {
        id: 101,
        customer_id: customerId,
        reservation_code: opts.reservationCode,
        guest_name: opts.guestName,
        guest_phone: opts.guestPhone,
        guest_email: opts.guestEmail,
        reserved_at: '2026-12-11T18:00:00+07:00',
        guests,
        table_id: opts.tableId,
        tables: (opts.tableIds || []).map((id) => ({ id, code: `T${id}`, area: 'Tầng 1', capacity: 4, status: 'AVAILABLE' })),
        table_type: opts.tableType,
        occasion: opts.occasion,
        seating_preference: opts.seatingPreference,
        note,
        status: opts.status,
        created_at: '2026-12-10T10:00:00+07:00',
      };
    },
    ...overrides,
  };
}

test('Validation: từ chối trường bắt buộc, số khách <= 0, quá giới hạn 10, ngày quá khứ, ngoài khung giờ và enum sai', async () => {
  const svc = createReservationsService({
    repo: createBaseMockRepo(),
    createTransaction: async () => makeTx(),
    nowProvider: () => FIXED_NOW,
  });

  // Thiếu họ tên
  await assert.rejects(
    () => svc.createPublic({ date: '2026-12-11', time: '18:00', guests: 2, phone: '0901234567' }),
    (err) => err.statusCode === 400
  );

  // Số khách = 0 hoặc âm
  await assert.rejects(
    () => svc.createPublic({ date: '2026-12-11', time: '18:00', guests: 0, full_name: 'An', phone: '0901234567' }),
    (err) => err.statusCode === 400
  );
  await assert.rejects(
    () => svc.createPublic({ date: '2026-12-11', time: '18:00', guests: -3, full_name: 'An', phone: '0901234567' }),
    (err) => err.statusCode === 400
  );

  // Vượt quá 10 khách online
  await assert.rejects(
    () => svc.createPublic({ date: '2026-12-11', time: '18:00', guests: 11, full_name: 'An', phone: '0901234567' }),
    (err) => err.statusCode === 400 && /10 khách/.test(err.message)
  );

  // Ngày giờ trong quá khứ (09:30 ngày 2026-12-10 khi hiện tại là 10:00 UTC+7)
  await assert.rejects(
    () => svc.createPublic({ date: '2026-12-10', time: '09:30', guests: 2, full_name: 'An', phone: '0901234567' }),
    (err) => err.statusCode === 400
  );

  // Ngoài khung giờ nhận đặt: đóng cửa 23:00, giữ 120p -> bắt đầu cuối 21:00; 21:30 phải bị từ chối
  await assert.rejects(
    () => svc.createPublic({ date: '2026-12-11', time: '21:30', guests: 2, full_name: 'An', phone: '0901234567' }),
    (err) => err.statusCode === 400 && err.code === 'OUTSIDE_OPERATING_HOURS'
  );
  await assert.rejects(
    () => svc.createPublic({ date: '2026-12-11', time: '09:00', guests: 2, full_name: 'An', phone: '0901234567' }),
    (err) => err.statusCode === 400 && err.code === 'OUTSIDE_OPERATING_HOURS'
  );

  // table_type / seating_preference không hợp lệ
  await assert.rejects(
    () => svc.createPublic({
      date: '2026-12-11', time: '18:00', guests: 2, full_name: 'An', phone: '0901234567', table_type: 'INVALID',
    }),
    (err) => err.statusCode === 400
  );
});

test('Biên khung giờ (09:30 và 21:00 UTC+7) và chọn nhiều bàn có tổng sức chứa ĐÚNG BẰNG số khách', async () => {
  const tx = makeTx();
  let notified = false;
  const svc = createReservationsService({
    repo: createBaseMockRepo(),
    createTransaction: async () => tx,
    nowProvider: () => FIXED_NOW,
    notificationService: {
      async sendReservationReceived() {
        notified = true;
        return { sent: false, stub: true };
      },
    },
  });

  // Chọn bàn A01 (2 chỗ) + A02 (4 chỗ) = 6 chỗ cho đúng 6 khách tại khung giờ biên 21:00
  const created = await svc.createPublic({
    date: '2026-12-11',
    time: '21:00',
    guests: 6,
    full_name: 'Nguyễn Văn An',
    phone: '0901234567',
    email: 'an@example.com',
    table_ids: [1, 2],
    table_type: 'STANDARD',
    seating_preference: 'WINDOW',
  });

  assert.equal(tx.committed, true);
  assert.equal(tx.rolledBack, false);
  assert.equal(created.status, 'PENDING');
  assert.match(created.reservation_code, /^HB-[A-Z2-9]{6}$/);
  assert.equal(notified, true);

  // Khung giờ biên sáng 09:30 ngày kế tiếp
  const parsedMorning = parseVietnamDateTime('2026-12-11', '09:30');
  assert.equal(parsedMorning.vnIsoString, '2026-12-11T09:30:00+07:00');
});

test('Sức chứa không đủ, bàn OUT_OF_SERVICE, và rollback transaction khi lỗi giữa chừng', async () => {
  const tx1 = makeTx();
  const svc = createReservationsService({
    repo: createBaseMockRepo(),
    createTransaction: async () => tx1,
    nowProvider: () => FIXED_NOW,
  });

  // Chọn bàn A01 (2 chỗ) cho 4 khách -> 409 TABLE_CAPACITY_EXCEEDED + rollback
  await assert.rejects(
    () => svc.createPublic({
      date: '2026-12-11', time: '18:00', guests: 4, full_name: 'An', phone: '0901234567', table_ids: [1],
    }),
    (err) => err.statusCode === 409 && err.code === 'TABLE_CAPACITY_EXCEEDED'
  );
  assert.equal(tx1.rolledBack, true);
  assert.equal(tx1.committed, false);

  // Chọn bàn VIP-2 OUT_OF_SERVICE -> 409 TABLE_OUT_OF_SERVICE + rollback
  const tx2 = makeTx();
  const svc2 = createReservationsService({
    repo: createBaseMockRepo(),
    createTransaction: async () => tx2,
    nowProvider: () => FIXED_NOW,
  });
  await assert.rejects(
    () => svc2.createPublic({
      date: '2026-12-11', time: '18:00', guests: 4, full_name: 'An', phone: '0901234567', table_ids: [4],
    }),
    (err) => err.statusCode === 409 && err.code === 'TABLE_OUT_OF_SERVICE'
  );
  assert.equal(tx2.rolledBack, true);

  // Lỗi DB giữa chừng sau khi tạo customer -> transaction phải rollback
  const tx3 = makeTx();
  const svc3 = createReservationsService({
    repo: createBaseMockRepo({
      async createReservation() {
        throw new Error('SQL timeout');
      },
    }),
    createTransaction: async () => tx3,
    nowProvider: () => FIXED_NOW,
  });
  await assert.rejects(
    () => svc3.createPublic({
      date: '2026-12-11', time: '18:00', guests: 2, full_name: 'An', phone: '0901234567', table_ids: [1],
    }),
    /SQL timeout/
  );
  assert.equal(tx3.rolledBack, true);
  assert.equal(tx3.committed, false);
});

test('Hai yêu cầu đồng thời cho cùng 1 bàn: yêu cầu thứ hai bị chặn 409 RESERVATION_TIME_CONFLICT', async () => {
  const lockedBookings = [];
  let lockChain = Promise.resolve();

  // Mô phỏng khóa transaction (UPDLOCK, HOLDLOCK) tuần tự hóa các giao dịch tranh chấp cùng bàn
  function createSerializedTx() {
    let releaseLock;
    return {
      committed: false,
      rolledBack: false,
      async begin() {
        const prev = lockChain;
        let resolver;
        lockChain = new Promise((r) => { resolver = r; });
        releaseLock = resolver;
        await prev;
      },
      async commit() {
        this.committed = true;
        releaseLock?.();
      },
      async rollback() {
        this.rolledBack = true;
        releaseLock?.();
      },
    };
  }

  const svc = createReservationsService({
    repo: createBaseMockRepo({
      async findConflictingReservationsForTablesTx(tableIds) {
        return lockedBookings.some((id) => tableIds.includes(id))
          ? { id: 99, status: 'PENDING', conflict_type: 'RESERVATION' }
          : null;
      },
      async createReservation(customerId, reservedAt, guests, note, opts) {
        lockedBookings.push(...(opts.tableIds || []));
        return {
          id: 200,
          customer_id: customerId,
          reservation_code: opts.reservationCode,
          guest_name: opts.guestName,
          guest_phone: opts.guestPhone,
          reserved_at: '2026-12-11T18:00:00+07:00',
          guests,
          tables: [{ id: 2, code: 'A02', area: 'Tầng 1', capacity: 4, status: 'AVAILABLE' }],
          status: 'PENDING',
          created_at: '2026-12-10T10:00:00+07:00',
        };
      },
    }),
    createTransaction: async () => createSerializedTx(),
    nowProvider: () => FIXED_NOW,
  });

  const [r1, r2] = await Promise.allSettled([
    svc.createPublic({ date: '2026-12-11', time: '18:00', guests: 4, full_name: 'Khách 1', phone: '0901111111', table_ids: [2] }),
    svc.createPublic({ date: '2026-12-11', time: '18:00', guests: 4, full_name: 'Khách 2', phone: '0902222222', table_ids: [2] }),
  ]);

  assert.equal(r1.status, 'fulfilled');
  assert.equal(r2.status, 'rejected');
  assert.equal(r2.reason.statusCode, 409);
  assert.equal(r2.reason.code, 'RESERVATION_TIME_CONFLICT');
});

test('Phân quyền chuyển trạng thái (WAITER chỉ COMPLETED/NO_SHOW, MANAGER/ADMIN được CONFIRMED/REJECTED/CANCELLED) & State machine', async () => {
  const svc = createReservationsService({
    createTransaction: async () => makeTx(),
    syncTableStatusTx: async () => {},
    repo: createBaseMockRepo({
      async findReservationById(id) {
        if (id === 1) {
          return { id: 1, reservation_code: 'HB-11111111', status: 'PENDING', table_id: 2, tables: [{ id: 2, code: 'A02', capacity: 4 }], guests: 4, reserved_at: '2026-12-11T18:00:00+07:00' };
        }
        if (id === 2) {
          return { id: 2, reservation_code: 'HB-22222222', status: 'CONFIRMED', table_id: 2, tables: [{ id: 2, code: 'A02', capacity: 4 }], guests: 4, reserved_at: '2026-12-11T18:00:00+07:00' };
        }
        return { id: 3, reservation_code: 'HB-33333333', status: 'REJECTED', table_id: null, tables: [], guests: 2, reserved_at: '2026-12-11T18:00:00+07:00' };
      },
      async updateReservation(id, fields) {
        return {
          id,
          reservation_code: `HB-${id}`,
          status: fields.status || 'CONFIRMED',
          guests: 4,
          reserved_at: '2026-12-11T18:00:00+07:00',
          note: fields.note || null,
          tables: [{ id: 2, code: 'A02', capacity: 4 }],
        };
      },
    }),
  });

  // WAITER không được phép CONFIRMED, REJECTED, CANCELLED -> 403
  await assert.rejects(
    () => svc.updateReservation(1, { status: 'CONFIRMED' }, { id: 3, roleName: 'WAITER' }),
    (err) => err.statusCode === 403
  );
  await assert.rejects(
    () => svc.updateReservation(1, { status: 'REJECTED' }, { id: 3, roleName: 'WAITER' }),
    (err) => err.statusCode === 403
  );
  await assert.rejects(
    () => svc.updateReservation(2, { status: 'CANCELLED' }, { id: 3, roleName: 'WAITER' }),
    (err) => err.statusCode === 403
  );

  // WAITER được phép COMPLETED / NO_SHOW trên CONFIRMED
  const completed = await svc.updateReservation(2, { status: 'COMPLETED' }, { id: 3, roleName: 'WAITER' });
  assert.equal(completed.status, 'COMPLETED');

  // MANAGER được phép REJECTED và lưu lý do
  const rejected = await svc.updateReservation(1, { status: 'REJECTED', rejection_reason: 'Hết bàn' }, { id: 2, roleName: 'MANAGER' });
  assert.equal(rejected.status, 'REJECTED');
  assert.match(rejected.note, /Hết bàn/);

  // REJECTED là trạng thái kết thúc -> không thể chuyển sang CONFIRMED (409)
  await assert.rejects(
    () => svc.updateReservation(3, { status: 'CONFIRMED', table_ids: [2] }, { id: 2, roleName: 'MANAGER' }),
    (err) => err.statusCode === 409 && err.code === 'INVALID_RESERVATION_TRANSITION'
  );
});

test('Khách tự hủy bằng mã đặt bàn (cancelByCode): kiểm tra đúng SĐT, chặn người khác hủy (403)', async () => {
  const svc = createReservationsService({
    createTransaction: async () => makeTx(),
    syncTableStatusTx: async () => {},
    repo: createBaseMockRepo({
      async findReservationByCode(code) {
        if (code !== 'HB-ABCD1234') return null;
        return {
          id: 50,
          reservation_code: 'HB-ABCD1234',
          guest_name: 'Phạm Minh',
          guest_phone: '0909888777',
          guest_email: 'minh@example.com',
          customer_user_id: null,
          status: 'PENDING',
          guests: 2,
          reserved_at: '2026-12-11T18:00:00+07:00',
          tables: [],
        };
      },
      async updateReservation(id, fields) {
        return {
          id,
          reservation_code: 'HB-ABCD1234',
          guest_name: 'Phạm Minh',
          guest_phone: '0909888777',
          guest_email: 'minh@example.com',
          status: fields.status,
          guests: 2,
          reserved_at: '2026-12-11T18:00:00+07:00',
          note: fields.note,
          tables: [],
        };
      },
    }),
  });

  // Sai SĐT -> 403
  await assert.rejects(
    () => svc.cancelByCode('HB-ABCD1234', { phone: '0911111111' }, null),
    (err) => err.statusCode === 403
  );

  // Đúng SĐT -> hủy thành công và che SĐT/email trong response tra cứu
  const cancelled = await svc.cancelByCode('HB-ABCD1234', { phone: '0909888777', reason: 'Bận đột xuất' }, null);
  assert.equal(cancelled.status, 'CANCELLED');
  assert.equal(cancelled.customer_phone, '******8777');
  assert.equal(cancelled.customer_email, 'm***@example.com');
});

test('RBAC HTTP routes: 401 chưa đăng nhập, 403 sai role, thứ tự /reservations/availability trước /:code', async () => {
  const users = [
    { id: 1, email: 'admin@demo.vn', role_id: 1, role_name: 'ADMIN', is_active: true },
    { id: 2, email: 'manager@demo.vn', role_id: 2, role_name: 'MANAGER', is_active: true },
    { id: 3, email: 'waiter@demo.vn', role_id: 3, role_name: 'WAITER', is_active: true },
    { id: 6, email: 'cust@demo.vn', role_id: 6, role_name: 'CUSTOMER', is_active: true },
  ];
  const authenticate = createAuthenticate({
    async findUserById(id) {
      return users.find((u) => u.id === Number(id)) || null;
    },
  });

  const mockedService = createReservationsService({
    repo: createBaseMockRepo({
      async listTablesWithAvailability() {
        return [{ id: 1, code: 'A01', area: 'Tầng 1', capacity: 2, status: 'AVAILABLE', is_available: true }];
      },
    }),
    createTransaction: async () => makeTx(),
    nowProvider: () => FIXED_NOW,
  });

  const router = createRouter();
  router.use('/api', createReservationsRoutes({
    controller: createReservationsController(mockedService),
    authMiddleware: authenticate,
  }));

  const sign = (u) => jwt.sign({ id: u.id, email: u.email, roleId: u.role_id, roleName: u.role_name }, env.JWT_SECRET);
  const custToken = sign(users[3]);
  const waiterToken = sign(users[2]);

  // Chưa đăng nhập vào route admin -> 401
  assert.equal((await dispatch(router, 'GET', '/api/admin/reservations')).statusCode, 401);
  assert.equal((await dispatch(router, 'PATCH', '/api/admin/reservations/1/status', {}, { status: 'CONFIRMED' })).statusCode, 401);

  // CUSTOMER vào route admin -> 403
  assert.equal(
    (await dispatch(router, 'GET', '/api/admin/reservations', { authorization: `Bearer ${custToken}` })).statusCode,
    403
  );

  // WAITER gọi POST /api/admin/reservations (walk-in) -> 403
  assert.equal(
    (await dispatch(router, 'POST', '/api/admin/reservations', { authorization: `Bearer ${waiterToken}` }, {})).statusCode,
    403
  );

  // GET /api/reservations/availability?date=... (thiếu params trả 400 validation chứ KHÔNG bị khớp vào /:code trả 404)
  const availBad = await dispatch(router, 'GET', '/api/reservations/availability');
  assert.equal(availBad.statusCode, 400);
});

test('Đặt trước món ăn (items): chụp giá từ DB, gộp trùng, từ chối món hết & rollback transaction', async () => {
  const tx = makeTx();
  let capturedItems = null;

  const svc = createReservationsService({
    repo: createBaseMockRepo({
      async listTablesWithAvailability() {
        return [
          { id: 1, code: 'A01', area: 'Tầng 1', capacity: 2, table_type: 'STANDARD', status: 'AVAILABLE', is_available: true },
          { id: 4, code: 'VIP-1', area: 'Tầng 2', capacity: 10, table_type: 'VIP', status: 'AVAILABLE', is_available: true },
        ];
      },
      async findMenuItemsByIdsTx(ids) {
        const menu = [
          { id: 10, name: 'Bò lúc lắc', price: 165000, is_available: true },
          { id: 11, name: 'Súp cua', price: 59000, is_available: false },
        ];
        return menu.filter((m) => ids.includes(m.id));
      },
      async createReservation(customerId, reservedAt, guests, note, opts) {
        capturedItems = opts.items;
        return {
          id: 202,
          customer_id: customerId,
          reservation_code: opts.reservationCode,
          guest_name: opts.guestName,
          guest_phone: opts.guestPhone,
          reserved_at: '2026-12-11T18:00:00+07:00',
          guests,
          table_id: opts.tableId,
          tables: [{ id: 2, code: 'A02', area: 'Tầng 1', capacity: 4, table_type: 'STANDARD', status: 'AVAILABLE' }],
          items: opts.items.map((i) => ({ ...i, name: 'Bò lúc lắc' })),
          status: opts.status,
          created_at: '2026-12-10T10:00:00+07:00',
        };
      },
    }),
    createTransaction: async () => tx,
    nowProvider: () => FIXED_NOW,
  });

  // Availability trả về table_type của từng bàn
  const avail = await svc.getAvailability({ date: '2026-12-11', time: '18:00', guests: 2 });
  assert.equal(avail.tables[0].table_type, 'STANDARD');
  assert.equal(avail.tables[1].table_type, 'VIP');

  // Số lượng <= 0 -> 400
  await assert.rejects(
    () => svc.createPublic({
      date: '2026-12-11',
      time: '18:00',
      guests: 2,
      full_name: 'An',
      phone: '0901234567',
      items: [{ menu_item_id: 10, quantity: 0 }],
    }),
    (err) => err.statusCode === 400
  );

  // Món tạm hết (is_available = false) -> 409 & rollback
  const txFail = makeTx();
  const svcFail = createReservationsService({
    repo: createBaseMockRepo({
      async findMenuItemsByIdsTx() {
        return [{ id: 11, name: 'Súp cua', price: 59000, is_available: false }];
      },
    }),
    createTransaction: async () => txFail,
    nowProvider: () => FIXED_NOW,
  });
  await assert.rejects(
    () => svcFail.createPublic({
      date: '2026-12-11',
      time: '18:00',
      guests: 2,
      full_name: 'An',
      phone: '0901234567',
      items: [{ menu_item_id: 11, quantity: 1 }],
    }),
    (err) => err.statusCode === 409 && err.code === 'MENU_ITEM_UNAVAILABLE'
  );
  assert.equal(txFail.rolledBack, true);

  // Gửi trùng menu_item_id -> gộp số lượng, chụp giá 165000 từ DB
  const created = await svc.createPublic({
    date: '2026-12-11',
    time: '18:00',
    guests: 2,
    full_name: 'An',
    phone: '0901234567',
    table_ids: [2],
    items: [
      { menu_item_id: 10, quantity: 1 },
      { menu_item_id: 10, quantity: 2 },
    ],
  });
  assert.equal(tx.committed, true);
  assert.equal(capturedItems.length, 1);
  assert.equal(capturedItems[0].quantity, 3);
  assert.equal(capturedItems[0].unit_price, 165000);
  assert.equal(created.pre_order_total, 495000);
  assert.equal(created.tables[0].table_type, 'STANDARD');
});
