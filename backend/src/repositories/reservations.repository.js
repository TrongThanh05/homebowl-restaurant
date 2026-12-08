// src/repositories/reservations.repository.js

import { getPool, sql } from '../config/database.js';

export async function findOrCreateCustomer(fullName, phone, email, transaction = null, userId = null) {
  const getReq = () => (transaction ? transaction.request() : null);
  const pool = transaction ? null : await getPool();

  if (userId) {
    const userReq = getReq() || pool.request();
    const byUser = await userReq
      .input('userId', sql.Int, userId)
      .query('SELECT * FROM customers WHERE user_id = @userId');
    if (byUser.recordset[0]) return byUser.recordset[0];
  }

  if (phone) {
    const req = getReq() || pool.request();
    const existing = await req
      .input('phone', sql.VarChar(20), phone)
      .query('SELECT * FROM customers WHERE phone = @phone');
    const found = existing.recordset[0];
    if (found) {
      if (userId && !found.user_id) {
        const linkReq = getReq() || pool.request();
        const linked = await linkReq
          .input('id', sql.Int, found.id)
          .input('userId', sql.Int, userId)
          .query('UPDATE customers SET user_id = @userId OUTPUT INSERTED.* WHERE id = @id');
        return linked.recordset[0] || found;
      }
      return found;
    }
  }
  const req = getReq() || pool.request();
  const result = await req
    .input('userId', sql.Int, userId ?? null)
    .input('fullName', sql.NVarChar(150), fullName)
    .input('phone', sql.VarChar(20), phone)
    .input('email', sql.NVarChar(150), email ?? null)
    .query(`
      INSERT INTO customers (user_id, full_name, phone, email)
      OUTPUT INSERTED.*
      VALUES (@userId, @fullName, @phone, @email)
    `);
  return result.recordset[0];
}

export async function createReservation(customerId, reservedAt, guests, note, options = {}, transaction = null) {
  const req = transaction ? transaction.request() : (await getPool()).request();
  const tableId = options.tableId ?? null;
  const status = options.status || 'PENDING';
  const result = await req
    .input('customerId', sql.Int, customerId)
    .input('tableId', sql.Int, tableId)
    .input('reservedAt', sql.DateTime2, reservedAt)
    .input('guests', sql.Int, guests)
    .input('note', sql.NVarChar(500), note ?? null)
    .input('status', sql.VarChar(20), status)
    .query(`
      INSERT INTO reservations (customer_id, table_id, reserved_at, guests, note, status)
      OUTPUT INSERTED.*
      VALUES (@customerId, @tableId, @reservedAt, @guests, @note, @status)
    `);
  return result.recordset[0];
}

export async function listReservations({ status, from, to, search, page, pageSize }) {
  const pool = await getPool();
  const offset = (page - 1) * pageSize;
  const req = pool.request()
    .input('status', sql.VarChar(20), status ?? null)
    .input('from', sql.DateTime2, from ?? null)
    .input('to', sql.DateTime2, to ?? null)
    .input('offset', sql.Int, offset)
    .input('pageSize', sql.Int, pageSize);

  let searchClause = '';
  if (search) {
    req.input('search', sql.NVarChar(150), `%${search}%`);
    searchClause = 'AND (c.full_name LIKE @search OR c.phone LIKE @search)';
  }

  const result = await req.query(`
      SELECT r.*, c.full_name AS customer_name, c.phone AS customer_phone,
             c.email AS customer_email, dt.code AS table_code
      FROM reservations r
      JOIN customers c ON c.id = r.customer_id
      LEFT JOIN dining_tables dt ON dt.id = r.table_id
      WHERE (@status IS NULL OR r.status = @status)
        AND (@from IS NULL OR r.reserved_at >= @from)
        AND (@to IS NULL OR r.reserved_at <= @to)
        ${searchClause}
      ORDER BY r.reserved_at DESC
      OFFSET @offset ROWS FETCH NEXT @pageSize ROWS ONLY
    `);
  return result.recordset;
}

export async function countReservations({ status, from, to, search }) {
  const pool = await getPool();
  const req = pool.request()
    .input('status', sql.VarChar(20), status ?? null)
    .input('from', sql.DateTime2, from ?? null)
    .input('to', sql.DateTime2, to ?? null);

  let searchClause = '';
  if (search) {
    req.input('search', sql.NVarChar(150), `%${search}%`);
    searchClause = 'AND (c.full_name LIKE @search OR c.phone LIKE @search)';
  }

  const result = await req.query(`
      SELECT COUNT(1) AS total
      FROM reservations r
      JOIN customers c ON c.id = r.customer_id
      WHERE (@status IS NULL OR r.status = @status)
        AND (@from IS NULL OR r.reserved_at >= @from)
        AND (@to IS NULL OR r.reserved_at <= @to)
        ${searchClause}
    `);
  return result.recordset[0].total;
}

export async function findReservationById(id, transaction = null) {
  const req = transaction ? transaction.request() : (await getPool()).request();
  const result = await req
    .input('id', sql.Int, id)
    .query(`
      SELECT r.*, c.full_name AS customer_name, c.phone AS customer_phone,
             c.email AS customer_email, dt.code AS table_code
      FROM reservations r
      JOIN customers c ON c.id = r.customer_id
      LEFT JOIN dining_tables dt ON dt.id = r.table_id
      WHERE r.id = @id
    `);
  return result.recordset[0] || null;
}

export async function findTableByIdTx(tableId, transaction) {
  const result = await transaction.request()
    .input('tableId', sql.Int, tableId)
    .query('SELECT id, code, capacity, status FROM dining_tables WITH (UPDLOCK, HOLDLOCK) WHERE id = @tableId');
  return result.recordset[0] || null;
}

export async function findConflictingReservationTx(tableId, reservedAt, windowHours, excludeId, transaction) {
  const windowMinutes = Math.round(windowHours * 60);
  const result = await transaction.request()
    .input('tableId', sql.Int, tableId)
    .input('reservedAt', sql.DateTime2, reservedAt)
    .input('windowMinutes', sql.Int, windowMinutes)
    .input('excludeId', sql.Int, excludeId ?? null)
    .query(`
      SELECT TOP 1 id, reserved_at, status
      FROM reservations WITH (UPDLOCK, HOLDLOCK)
      WHERE table_id = @tableId
        AND status IN ('PENDING', 'CONFIRMED')
        AND (@excludeId IS NULL OR id <> @excludeId)
        AND ABS(DATEDIFF(MINUTE, reserved_at, @reservedAt)) < @windowMinutes
    `);
  return result.recordset[0] || null;
}

export async function updateReservation(id, fields, transaction = null) {
  const req = (transaction ? transaction.request() : (await getPool()).request()).input('id', sql.Int, id);
  const sets = [];
  if (fields.status !== undefined) {
    sets.push('status = @status');
    req.input('status', sql.VarChar(20), fields.status);
  }
  if (fields.table_id !== undefined) {
    sets.push('table_id = @tableId');
    req.input('tableId', sql.Int, fields.table_id);
  }
  if (fields.note !== undefined) {
    sets.push('note = @note');
    req.input('note', sql.NVarChar(500), fields.note);
  }
  if (fields.reserved_at !== undefined) {
    sets.push('reserved_at = @reservedAt');
    req.input('reservedAt', sql.DateTime2, fields.reserved_at);
  }
  if (fields.guests !== undefined) {
    sets.push('guests = @guests');
    req.input('guests', sql.Int, fields.guests);
  }
  if (!sets.length) return findReservationById(id, transaction);
  const result = await req.query(`
    UPDATE reservations SET ${sets.join(', ')}
    OUTPUT INSERTED.*
    WHERE id = @id
  `);
  return result.recordset[0] || null;
}
