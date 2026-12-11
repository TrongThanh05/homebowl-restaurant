import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createReservationsRoutes } from '../../src/routes/reservations.routes.js';
import { createReservationsController } from '../../src/controllers/reservations.controller.js';
import { createReservationsService } from '../../src/services/reservations.service.js';
import { securityMiddleware } from '../../src/middlewares/security.js';
import { sendError } from '../../src/utils/http.js';
import { HttpError, notFound } from '../../src/utils/errors.js';

function createInMemoryHarness() {
  const reservations = [];
  const customers = [];
  let nextCustId = 1;
  let nextResId = 1;

  const repo = {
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
    async findOrCreateCustomer(fullName, phone, email) {
      let c = customers.find((x) => x.phone === phone);
      if (!c) {
        c = { id: nextCustId++, full_name: fullName, phone, email: email || null };
        customers.push(c);
      }
      return c;
    },
    async reservationCodeExistsTx(code) {
      return reservations.some((r) => r.reservation_code === code);
    },
    async createReservation(customerId, reservedAt, guests, note, opts) {
      const row = {
        id: nextResId++,
        customer_id: customerId,
        reservation_code: opts.reservationCode,
        status: opts.status || 'PENDING',
        reserved_at: reservedAt,
        guests,
        note: note || null,
        guest_name: opts.guestName,
        guest_phone: opts.guestPhone,
        guest_email: opts.guestEmail || null,
        tables: [],
        items: [],
        created_at: new Date(),
      };
      reservations.push(row);
      return row;
    },
    async findByCodeAndPhone(code, phone) {
      const row = reservations.find(
        (r) => r.reservation_code === code && r.guest_phone === phone
      );
      if (!row) return null;
      return {
        ...row,
        can_cancel: ['PENDING', 'CONFIRMED'].includes(row.status) ? 1 : 0,
      };
    },
    async findByReservationCodeForLookup(code) {
      const row = reservations.find((r) => r.reservation_code === code);
      if (!row) return null;
      return {
        ...row,
        can_cancel: ['PENDING', 'CONFIRMED'].includes(row.status) ? 1 : 0,
      };
    },
    async findByPhoneForLookup(phone) {
      return reservations
        .filter((r) => r.guest_phone === phone)
        .map((row) => ({
          ...row,
          can_cancel: ['PENDING', 'CONFIRMED'].includes(row.status) ? 1 : 0,
        }));
    },
    async updateReservation(id, fields) {
      const row = reservations.find((r) => r.id === id);
      if (!row) return null;
      Object.assign(row, fields);
      return row;
    },
  };

  const service = createReservationsService({
    repo,
    createTransaction: async () => ({
      async begin() {},
      async commit() {},
      async rollback() {},
    }),
    nowProvider: () => new Date('2026-12-11T03:00:00.000Z'), // 10:00 UTC+7
  });

  const controller = createReservationsController(service);
  const router = createReservationsRoutes({ controller });

  const server = http.createServer(async (req, res) => {
    await new Promise((resolve) => {
      securityMiddleware(req, res, () => resolve());
      if (req.method === 'OPTIONS') resolve();
    });
    if (res.writableEnded) return;

    const len = parseInt(req.headers['content-length'] || '0', 10);
    if (len > 10240) {
      sendError(res, new HttpError(413, 'Request body quá lớn', 'PAYLOAD_TOO_LARGE'));
      return;
    }

    try {
      const matched = await router.handle(req, res);
      if (!matched && !res.writableEnded) {
        sendError(res, notFound('Route không tồn tại'));
      }
    } catch (err) {
      if (!res.writableEnded) sendError(res, err);
    }
  });

  return { server, reservations, customers };
}

test('HTTP integration: create -> lookup -> cancel -> validation -> 405 -> 413 -> 429', async () => {
  const { server } = createInMemoryHarness();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    // 1. Create valid -> 201
    const resCreate = await fetch(`${baseUrl}/reservations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        reservedDate: '2026-12-11',
        reservedTime: '18:00',
        guests: 2,
        fullName: 'Trần Văn Bình',
        phone: '0901234567',
        note: 'Bàn yên tĩnh',
      }),
    });
    assert.equal(resCreate.status, 201);
    const createdBody = await resCreate.json();
    assert.equal(createdBody.success, true);
    assert.match(createdBody.data.reservationCode, /^HB-[A-Z2-9]{6}$/);
    const code = createdBody.data.reservationCode;

    // 2. Missing fields -> 400
    const resMissing = await fetch(`${baseUrl}/reservations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reservedDate: '2026-12-11' }),
    });
    assert.equal(resMissing.status, 400);

    // 3. Invalid JSON -> 400 INVALID_JSON
    const resBadJson = await fetch(`${baseUrl}/reservations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{invalid-json',
    });
    assert.equal(resBadJson.status, 400);
    const badJsonBody = await resBadJson.json();
    assert.equal(badJsonBody.error.code, 'INVALID_JSON');

    // 4. Body > 10KB -> 413
    const resBig = await fetch(`${baseUrl}/reservations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ note: 'a'.repeat(11000) }),
    });
    assert.equal(resBig.status, 413);

    // 5. Wrong method GET & DELETE /reservations/lookup -> 405
    const resGet405 = await fetch(`${baseUrl}/reservations/lookup`, { method: 'GET' });
    assert.equal(resGet405.status, 405);
    const res405 = await fetch(`${baseUrl}/reservations/lookup`, { method: 'DELETE' });
    assert.equal(res405.status, 405);

    // 6. Lookup đúng mã + SĐT -> 200, không lộ id/customer_id/email/phone
    const resLookupOk = await fetch(`${baseUrl}/reservations/lookup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code, phone: '0901234567' }),
    });
    assert.equal(resLookupOk.status, 200);
    const lookupBody = await resLookupOk.json();
    assert.equal(lookupBody.data.reservationCode, code);
    assert.equal(lookupBody.data.canCancel, true);
    assert.equal('id' in lookupBody.data, false);
    assert.equal('customer_id' in lookupBody.data, false);
    assert.equal('customer_email' in lookupBody.data, false);
    assert.equal('customer_phone' in lookupBody.data, false);

    // 6b. Lookup thiếu cả mã & SĐT -> 400; chỉ mã -> 200; chỉ SĐT -> 200
    const resEmpty = await fetch(`${baseUrl}/reservations/lookup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    assert.equal(resEmpty.status, 400);

    const resCodeOnly = await fetch(`${baseUrl}/reservations/lookup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code }),
    });
    assert.equal(resCodeOnly.status, 200);

    const resPhoneOnly = await fetch(`${baseUrl}/reservations/lookup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: '0901234567' }),
    });
    assert.equal(resPhoneOnly.status, 200);

    // 7. Lookup sai SĐT -> 404, sai mã -> 404
    const resWrongPhone = await fetch(`${baseUrl}/reservations/lookup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code, phone: '0909999999' }),
    });
    assert.equal(resWrongPhone.status, 404);

    const resWrongCode = await fetch(`${baseUrl}/reservations/lookup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: 'HB-222222', phone: '0901234567' }),
    });
    assert.equal(resWrongCode.status, 404);

    // 8. Cancel PENDING -> 200 CANCELLED; Cancel lần 2 -> 409
    const resCancel1 = await fetch(`${baseUrl}/reservations/cancel`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code, phone: '0901234567' }),
    });
    assert.equal(resCancel1.status, 200);
    const cancel1Body = await resCancel1.json();
    assert.equal(cancel1Body.data.status, 'CANCELLED');

    const resCancel2 = await fetch(`${baseUrl}/reservations/cancel`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code, phone: '0901234567' }),
    });
    assert.equal(resCancel2.status, 409);

    // 9. Rate limit lookup: đã gọi 3 lần, gọi thêm 8 lần (tổng 11) -> lần 11 trả 429
    let got429 = false;
    for (let i = 0; i < 8; i += 1) {
      const r = await fetch(`${baseUrl}/reservations/lookup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code, phone: '0901234567' }),
      });
      if (r.status === 429) {
        got429 = true;
        assert.ok(r.headers.get('retry-after'));
      }
    }
    assert.equal(got429, true);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
