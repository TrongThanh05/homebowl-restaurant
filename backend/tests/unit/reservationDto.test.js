import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_RESERVATION_SETTINGS,
  validatePublicReservationPayload,
  validateReservationCode,
} from '../../src/validators/reservations.validator.js';

const FIXED_NOW = new Date('2026-12-11T03:00:00.000Z'); // 10:00 UTC+7

test('validatePublicReservationPayload kiểm tra guests, fullName, email và nhận reservedDate/reservedTime/fullName', () => {
  const validBase = {
    reservedDate: '2026-12-11',
    reservedTime: '18:00',
    guests: 2,
    fullName: 'Nguyễn Văn A',
    phone: '0901234567',
    email: 'a@example.com',
  };

  const parsed1 = validatePublicReservationPayload({ ...validBase, guests: 1 }, DEFAULT_RESERVATION_SETTINGS, FIXED_NOW);
  assert.equal(parsed1.guests, 1);
  assert.equal(parsed1.fullName, 'Nguyễn Văn A');
  assert.equal(parsed1.phone, '0901234567');

  const parsed10 = validatePublicReservationPayload({ ...validBase, guests: 10 }, DEFAULT_RESERVATION_SETTINGS, FIXED_NOW);
  assert.equal(parsed10.guests, 10);

  for (const badGuests of [0, 11, 2.5, 'abc', -1]) {
    assert.throws(
      () => validatePublicReservationPayload({ ...validBase, guests: badGuests }, DEFAULT_RESERVATION_SETTINGS, FIXED_NOW),
      (err) => err.statusCode === 400
    );
  }

  assert.throws(
    () => validatePublicReservationPayload({ ...validBase, fullName: 'A' }, DEFAULT_RESERVATION_SETTINGS, FIXED_NOW),
    (err) => err.statusCode === 400
  );

  assert.throws(
    () => validatePublicReservationPayload({ ...validBase, email: 'not-an-email' }, DEFAULT_RESERVATION_SETTINGS, FIXED_NOW),
    (err) => err.statusCode === 400
  );
});

test('validateReservationCode chấp nhận cả mã mới (6 ký tự) và mã cũ (8 ký tự hex)', () => {
  assert.equal(validateReservationCode('hb-7k3qx9'), 'HB-7K3QX9');
  assert.equal(validateReservationCode('HB-ABCD1234'), 'HB-ABCD1234');
  assert.throws(() => validateReservationCode('HB-0O1I23'), (err) => err.statusCode === 400);
  assert.throws(() => validateReservationCode('INVALID'), (err) => err.statusCode === 400);
});
