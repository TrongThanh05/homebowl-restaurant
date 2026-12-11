import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizePhone, maskPhone } from '../../src/utils/phone.js';

test('normalizePhone chuẩn hóa đúng các định dạng SĐT Việt Nam hợp lệ', () => {
  assert.equal(normalizePhone('0901234567'), '0901234567');
  assert.equal(normalizePhone('+84901234567'), '0901234567');
  assert.equal(normalizePhone('090-123-4567'), '0901234567');
  assert.equal(normalizePhone('090.123.4567'), '0901234567');
  assert.equal(normalizePhone(' 090 123 4567 '), '0901234567');
  assert.equal(normalizePhone('84901234567'), '0901234567');
});

test('normalizePhone từ chối các SĐT không hợp lệ', () => {
  for (const invalid of ['123', 'abc', '1901234567', '', null, undefined, '090123456']) {
    assert.throws(
      () => normalizePhone(invalid),
      (err) => err.statusCode === 400 && err.code === 'VALIDATION_ERROR'
    );
  }
});

test('maskPhone che đúng định dạng khi log', () => {
  assert.equal(maskPhone('0901234567'), '090****567');
  assert.equal(maskPhone('12345'), '****');
});
