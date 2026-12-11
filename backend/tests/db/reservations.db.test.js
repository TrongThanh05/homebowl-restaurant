import test from 'node:test';
import assert from 'node:assert/strict';
import { getPool, closePool, sql } from '../../src/config/database.js';
import { findOrCreateCustomer } from '../../src/repositories/reservations.repository.js';

const TEST_PHONE = '0987654321';

test('DB integration: findOrCreateCustomer dùng chung khách theo SĐT và rollback khi lỗi transaction', async () => {
  const pool = await getPool();

  // Dọn dữ liệu test cũ nếu có
  await pool.request().input('phone', sql.VarChar(20), TEST_PHONE).query('DELETE FROM customers WHERE phone = @phone');

  // 1. Rollback test: insert customer trong transaction rồi rollback -> không tồn tại trong DB
  const txRollback = new sql.Transaction(pool);
  await txRollback.begin();
  try {
    const c1 = await findOrCreateCustomer('Test Rollback', TEST_PHONE, null, txRollback, null);
    assert.ok(c1.id);
    throw new Error('SIMULATED_ERROR_AFTER_CUSTOMER_INSERT');
  } catch (err) {
    assert.equal(err.message, 'SIMULATED_ERROR_AFTER_CUSTOMER_INSERT');
    await txRollback.rollback();
  }

  const checkAfterRollback = await pool
    .request()
    .input('phone', sql.VarChar(20), TEST_PHONE)
    .query('SELECT COUNT(*) AS cnt FROM customers WHERE phone = @phone');
  assert.equal(checkAfterRollback.recordset[0].cnt, 0);

  // 2. Same phone reuse test: 2 lần gọi cùng SĐT -> chỉ tạo 1 dòng customers
  const txCommit = new sql.Transaction(pool);
  await txCommit.begin();
  try {
    const first = await findOrCreateCustomer('Khách A', TEST_PHONE, null, txCommit, null);
    const second = await findOrCreateCustomer('Khách B', TEST_PHONE, 'b@example.com', txCommit, null);
    assert.equal(first.id, second.id);
    await txCommit.commit();
  } catch (err) {
    try { await txCommit.rollback(); } catch { /* ignore */ }
    throw err;
  } finally {
    await pool.request().input('phone', sql.VarChar(20), TEST_PHONE).query('DELETE FROM customers WHERE phone = @phone');
    await closePool();
  }
});
