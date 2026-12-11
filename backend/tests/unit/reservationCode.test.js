import test from 'node:test';
import assert from 'node:assert/strict';
import { generateReservationCode } from '../../src/utils/reservationCode.js';

test('generateReservationCode sinh 1000 mã đúng format HB-XXXXXX và không chứa 0, O, 1, I', () => {
  const formatRe = /^HB-[A-Z2-9]{6}$/;
  const ambiguousRe = /[0O1I]/;

  for (let i = 0; i < 1000; i += 1) {
    const code = generateReservationCode();
    assert.equal(code.length, 9);
    assert.match(code, formatRe);
    assert.equal(ambiguousRe.test(code.slice(3)), false);
  }
});
