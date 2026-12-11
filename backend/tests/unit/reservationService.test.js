import test from 'node:test';
import assert from 'node:assert/strict';
import { createReservationsService } from '../../src/services/reservations.service.js';

const FIXED_NOW = new Date('2026-12-11T03:00:00.000Z'); // 10:00 UTC+7

function makeTx() {
  return {
    committed: false,
    rolledBack: false,
    async begin() {},
    async commit() { this.committed = true; },
    async rollback() { this.rolledBack = true; },
  };
}

function makeBaseRepo(overrides = {}) {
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
    async findOrCreateCustomer(fullName, phone, email) {
      return { id: 1, full_name: fullName, phone, email };
    },
    async reservationCodeExistsTx() {
      return false;
    },
    async createReservation(_customerId, reservedAt, guests, note, opts) {
      return {
        id: 100,
        reservation_code: opts.reservationCode,
        status: opts.status || 'PENDING',
        reserved_at: reservedAt,
        guests,
        note,
        guest_name: opts.guestName,
        guest_phone: opts.guestPhone,
        guest_email: opts.guestEmail,
        tables: [],
        items: [],
        created_at: new Date(),
      };
    },
    async findByCodeAndPhone() {
      return null;
    },
    async updateReservation(id, fields) {
      return {
        id,
        reservation_code: 'HB-7K3QX9',
        status: fields.status,
        reserved_at: new Date('2026-12-11T11:00:00.000Z'),
        guests: 2,
        tables: [],
        items: [],
      };
    },
    ...overrides,
  };
}

test('createPublic từ chối đặt trước < 2 giờ với mã TOO_SOON', async () => {
  const svc = createReservationsService({
    repo: makeBaseRepo(),
    createTransaction: async () => makeTx(),
    nowProvider: () => FIXED_NOW,
  });

  await assert.rejects(
    () => svc.createPublic({
      reservedDate: '2026-12-11',
      reservedTime: '11:30',
      guests: 2,
      fullName: 'Nguyễn Văn A',
      phone: '0901234567',
    }),
    (err) => err.statusCode === 400 && err.code === 'TOO_SOON'
  );
});

test('createPublic từ chối ngoài giờ mở cửa với mã OUTSIDE_OPERATING_HOURS', async () => {
  const svc = createReservationsService({
    repo: makeBaseRepo(),
    createTransaction: async () => makeTx(),
    nowProvider: () => FIXED_NOW,
  });

  await assert.rejects(
    () => svc.createPublic({
      reservedDate: '2026-12-11',
      reservedTime: '21:30',
      guests: 2,
      fullName: 'Nguyễn Văn A',
      phone: '0901234567',
    }),
    (err) => err.statusCode === 400 && err.code === 'OUTSIDE_OPERATING_HOURS'
  );
});

test('createPublic retry khi trùng mã SQL 2627 lần 1, thành công lần 2; và rollback nếu trùng 5 lần', async () => {
  let attempts = 0;
  const tx1 = makeTx();
  const svcOk = createReservationsService({
    repo: makeBaseRepo({
      async createReservation(_c, reservedAt, guests, note, opts) {
        attempts += 1;
        if (attempts === 1) {
          const err = new Error('Violation of UNIQUE KEY constraint');
          err.number = 2627;
          throw err;
        }
        return {
          id: 101,
          reservation_code: opts.reservationCode,
          status: 'PENDING',
          reserved_at: reservedAt,
          guests,
          note,
          tables: [],
          items: [],
          created_at: new Date(),
        };
      },
    }),
    createTransaction: async () => tx1,
    nowProvider: () => FIXED_NOW,
  });

  const res = await svcOk.createPublic({
    reservedDate: '2026-12-11',
    reservedTime: '18:00',
    guests: 2,
    fullName: 'Nguyễn Văn A',
    phone: '0901234567',
  });
  assert.equal(attempts, 2);
  assert.equal(tx1.committed, true);
  assert.match(res.reservationCode, /^HB-[A-Z2-9]{6}$/);

  const txFail = makeTx();
  const svcFail = createReservationsService({
    repo: makeBaseRepo({
      async createReservation() {
        const err = new Error('Violation of UNIQUE KEY constraint');
        err.number = 2627;
        throw err;
      },
    }),
    createTransaction: async () => txFail,
    nowProvider: () => FIXED_NOW,
  });

  await assert.rejects(
    () => svcFail.createPublic({
      reservedDate: '2026-12-11',
      reservedTime: '18:00',
      guests: 2,
      fullName: 'Nguyễn Văn A',
      phone: '0901234567',
    }),
    (err) => err.number === 2627
  );
  assert.equal(txFail.rolledBack, true);
});

test('lookupByCodeAndPhone trả thông báo giống hệt nhau khi sai mã hoặc sai SĐT; cancelByCodeAndPhone kiểm tra can_cancel', async () => {
  const svc = createReservationsService({
    repo: makeBaseRepo({
      async findByCodeAndPhone(code, phone) {
        if (code === 'HB-7K3QX9' && phone === '0901234567') {
          return {
            id: 55,
            customer_id: 9,
            reservation_code: 'HB-7K3QX9',
            status: 'CONFIRMED',
            reserved_at: new Date('2026-12-11T11:00:00.000Z'),
            guests: 4,
            guest_name: 'Nguyễn Văn A',
            guest_phone: '0901234567',
            guest_email: 'secret@example.com',
            note: 'Gần cửa sổ',
            can_cancel: 0,
            tables: [],
            items: [],
          };
        }
        return null;
      },
    }),
    createTransaction: async () => makeTx(),
    nowProvider: () => FIXED_NOW,
  });

  let msgWrongCode = '';
  let msgWrongPhone = '';
  try {
    await svc.lookupByCodeAndPhone({ code: 'HB-222222', phone: '0901234567' });
  } catch (e) {
    msgWrongCode = e.message;
  }
  try {
    await svc.lookupByCodeAndPhone({ code: 'HB-7K3QX9', phone: '0909999999' });
  } catch (e) {
    msgWrongPhone = e.message;
  }
  assert.ok(msgWrongCode);
  assert.equal(msgWrongCode, msgWrongPhone);

  const ok = await svc.lookupByCodeAndPhone({ code: 'HB-7K3QX9', phone: '+84901234567' });
  assert.equal(ok.reservationCode, 'HB-7K3QX9');
  assert.equal(ok.canCancel, false);
  assert.equal('id' in ok, false);
  assert.equal('customer_id' in ok, false);
  assert.equal('customer_email' in ok, false);
  assert.equal('customer_phone' in ok, false);

  await assert.rejects(
    () => svc.cancelByCodeAndPhone({ code: 'HB-7K3QX9', phone: '0901234567' }),
    (err) => err.statusCode === 409 && err.code === 'CANNOT_CANCEL'
  );
});

test('lookupByCodeAndPhone hỗ trợ chỉ nhập mã hoặc chỉ nhập SĐT, từ chối khi thiếu cả hai', async () => {
  const sampleRow = (code, reservedAtIso = '2026-12-11T11:00:00.000Z') => ({
    id: code === 'HB-7K3QX9' ? 55 : 56,
    customer_id: 9,
    reservation_code: code,
    status: 'PENDING',
    reserved_at: new Date(reservedAtIso),
    guests: 4,
    guest_name: 'Nguyễn Văn A',
    guest_phone: '0901234567',
    guest_email: 'secret@example.com',
    note: null,
    can_cancel: 1,
    tables: [],
    items: [],
  });

  const svc = createReservationsService({
    repo: makeBaseRepo({
      async findByReservationCodeForLookup(code) {
        return code === 'HB-7K3QX9' ? sampleRow('HB-7K3QX9') : null;
      },
      async findByPhoneForLookup(phone) {
        if (phone === '0901234567') {
          return [sampleRow('HB-7K3QX9'), sampleRow('HB-8M4RY2', '2026-12-12T12:00:00.000Z')];
        }
        if (phone === '0908888888') {
          return [sampleRow('HB-9N5TZ3')];
        }
        return [];
      },
    }),
    createTransaction: async () => makeTx(),
    nowProvider: () => FIXED_NOW,
  });

  await assert.rejects(
    () => svc.lookupByCodeAndPhone({}),
    (err) => err.statusCode === 400 && err.code === 'VALIDATION_ERROR'
  );

  const byCode = await svc.lookupByCodeAndPhone({ code: 'hb-7k3qx9' });
  assert.equal(byCode.reservationCode, 'HB-7K3QX9');
  assert.equal('id' in byCode, false);

  const byPhoneSingle = await svc.lookupByCodeAndPhone({ phone: '0908888888' });
  assert.equal(byPhoneSingle.reservationCode, 'HB-9N5TZ3');

  const byPhoneMulti = await svc.lookupByCodeAndPhone({ phone: '+84901234567' });
  assert.equal(byPhoneMulti.total, 2);
  assert.equal(byPhoneMulti.items.length, 2);
  assert.equal(byPhoneMulti.items[0].reservationCode, 'HB-7K3QX9');
});
