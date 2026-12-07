// src/repositories/auth.repository.js

import { getPool, sql } from '../config/database.js';

const USER_SELECT = `
  SELECT u.id, u.email, u.password_hash, u.role_id, u.is_active, u.avatar, u.must_change_password,
         r.name AS role_name,
         e.id AS employee_id, e.is_active AS employee_is_active,
         COALESCE(e.full_name, c.full_name) AS full_name
  FROM users u
  JOIN roles r ON r.id = u.role_id
  LEFT JOIN employees e ON e.user_id = u.id
  LEFT JOIN customers c ON c.user_id = u.id
`;

export async function findUserByEmail(email) {
  const pool = await getPool();
  const result = await pool.request()
    .input('email', sql.NVarChar, email)
    .query(`${USER_SELECT} WHERE u.email = @email`);
  return result.recordset[0] || null;
}

export async function findUserById(id) {
  const pool = await getPool();
  const result = await pool.request()
    .input('id', sql.Int, id)
    .query(`
      SELECT u.id, u.email, u.password_hash, u.role_id, u.is_active, u.avatar, u.must_change_password,
             r.name AS role_name,
             e.id AS employee_id, e.is_active AS employee_is_active,
             COALESCE(e.full_name, c.full_name) AS full_name
      FROM users u
      JOIN roles r ON r.id = u.role_id
      LEFT JOIN employees e ON e.user_id = u.id
      LEFT JOIN customers c ON c.user_id = u.id
      WHERE u.id = @id
    `);
  return result.recordset[0] || null;
}

export async function updateUserPassword(userId, passwordHash) {
  const pool = await getPool();
  await pool.request()
    .input('userId', sql.Int, userId)
    .input('hash', sql.NVarChar, passwordHash)
    .query('UPDATE users SET password_hash = @hash, must_change_password = 0, updated_at = SYSDATETIME() WHERE id = @userId');
}

export async function createUser(email, passwordHash, roleId) {
  const pool = await getPool();
  const result = await pool.request()
    .input('email', sql.NVarChar, email)
    .input('hash', sql.NVarChar, passwordHash)
    .input('roleId', sql.Int, roleId)
    .query(`
      INSERT INTO users (email, password_hash, role_id)
      OUTPUT INSERTED.id, INSERTED.email, INSERTED.created_at
      VALUES (@email, @hash, @roleId)
    `);
  return result.recordset[0];
}

export async function findRoleByName(name) {
  const pool = await getPool();
  const result = await pool.request()
    .input('name', sql.NVarChar, name)
    .query('SELECT id, name FROM roles WHERE name = @name');
  return result.recordset[0] || null;
}
