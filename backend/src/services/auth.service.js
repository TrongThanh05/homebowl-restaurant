// src/services/auth.service.js

import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import * as defaultAuthRepo from '../repositories/auth.repository.js';
import { badRequest, unauthorized, forbidden, conflict } from '../utils/errors.js';

export const ADMIN_ROLES = Object.freeze(['ADMIN', 'MANAGER', 'WAITER', 'CHEF', 'CASHIER']);
export const CUSTOMER_ROLE = 'CUSTOMER';
export const VALID_ROLES = new Set([...ADMIN_ROLES, CUSTOMER_ROLE]);

// Hash giả dùng để giữ thời gian kiểm tra ổn định khi email không tồn tại
const DUMMY_BCRYPT_HASH = '$2b$10$6V5DDjlXALfREPx3SiSdTOXMqGEtB0aFAXbe4joGS9MtaLzBMlWeS';
const INVALID_CREDENTIALS_MSG = 'Sai tài khoản hoặc mật khẩu';

function validateEmail(email) {
  return typeof email === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function validatePhone(phone) {
  if (typeof phone !== 'string') return false;
  const trimmed = phone.trim();
  if (!/^[0-9+\s()-]{8,20}$/.test(trimmed)) return false;
  const digits = trimmed.replace(/\D/g, '');
  return digits.length >= 8 && digits.length <= 15;
}

function validatePassword(password) {
  return typeof password === 'string' && password.length >= 6;
}

export function isAccountDisabled(user) {
  return !user.is_active || (user.employee_id != null && !user.employee_is_active);
}

function formatUser(user) {
  return {
    id: user.id,
    email: user.email,
    role: user.role_name,
    roleName: user.role_name,
    full_name: user.full_name || null,
    avatar: user.avatar || null,
    must_change_password: Boolean(user.must_change_password),
  };
}

export function createAuthService(repo = defaultAuthRepo) {
  async function login(email, password) {
    const normalizedEmail = typeof email === 'string' ? email.trim() : '';
    if (!normalizedEmail || typeof password !== 'string' || !password) {
      throw badRequest('Email và mật khẩu là bắt buộc');
    }

    const user = await repo.findUserByEmail(normalizedEmail);
    if (!user) {
      await bcrypt.compare(password, DUMMY_BCRYPT_HASH);
      throw unauthorized(INVALID_CREDENTIALS_MSG);
    }

    const match = await bcrypt.compare(password, user.password_hash);
    if (!match) {
      throw unauthorized(INVALID_CREDENTIALS_MSG);
    }

    if (isAccountDisabled(user)) {
      throw forbidden('Tài khoản đã bị khóa hoặc vô hiệu hóa', 'ACCOUNT_DISABLED');
    }

    if (!user.role_name || !VALID_ROLES.has(user.role_name)) {
      throw forbidden('Vai trò tài khoản không hợp lệ', 'INVALID_ROLE');
    }

    const token = jwt.sign(
      { id: user.id, email: user.email, roleId: user.role_id, roleName: user.role_name },
      env.JWT_SECRET,
      { expiresIn: env.JWT_EXPIRES_IN }
    );

    return {
      token,
      user: formatUser(user),
    };
  }

  async function register(email, password, options = {}) {
    const normalizedIdentifier = typeof email === 'string' ? email.trim() : '';
    const isEmail = validateEmail(normalizedIdentifier);
    const isPhone = !isEmail && validatePhone(normalizedIdentifier);
    if (!isEmail && !isPhone) {
      throw badRequest('Định dạng email hoặc số điện thoại không hợp lệ');
    }
    if (!validatePassword(password)) throw badRequest('Mật khẩu phải có ít nhất 6 ký tự');

    const existing = await repo.findUserByEmail(normalizedIdentifier);
    if (existing) throw conflict('Email hoặc số điện thoại đã được sử dụng', 'EMAIL_EXISTS');

    // Luôn gán cứng role CUSTOMER ở backend, không nhận role từ frontend
    const role = await repo.findRoleByName(CUSTOMER_ROLE);
    if (!role) throw badRequest(`Role không hợp lệ: ${CUSTOMER_ROLE}`);

    const rawFullName = typeof options?.full_name === 'string' ? options.full_name.trim() : '';
    const fullName = rawFullName || (isEmail ? normalizedIdentifier.split('@')[0] : normalizedIdentifier);
    const phone = isPhone
      ? normalizedIdentifier.replace(/[\s()-]/g, '').slice(0, 20)
      : (typeof options?.phone === 'string' ? options.phone.trim().slice(0, 20) || null : null);

    const passwordHash = await bcrypt.hash(password, 10);
    const user = await repo.createUser(normalizedIdentifier, passwordHash, role.id, { fullName, phone });

    return {
      id: user.id,
      email: user.email,
      full_name: fullName,
      role: CUSTOMER_ROLE,
      roleName: CUSTOMER_ROLE,
      created_at: user.created_at,
    };
  }

  async function getMe(userId) {
    const user = await repo.findUserById(userId);
    if (!user) {
      throw unauthorized('Tài khoản không tồn tại hoặc phiên đã hết hạn');
    }
    if (isAccountDisabled(user)) {
      throw forbidden('Tài khoản đã bị khóa hoặc vô hiệu hóa', 'ACCOUNT_DISABLED');
    }
    if (!user.role_name || !VALID_ROLES.has(user.role_name)) {
      throw forbidden('Vai trò tài khoản không hợp lệ', 'INVALID_ROLE');
    }

    return {
      ...formatUser(user),
      roleId: user.role_id,
    };
  }

  async function changePassword(userId, currentPassword, newPassword) {
    if (typeof currentPassword !== 'string' || !currentPassword) {
      throw badRequest('Vui lòng nhập mật khẩu hiện tại');
    }
    if (typeof newPassword !== 'string' || newPassword.length < 8) {
      throw badRequest('Mật khẩu mới phải có ít nhất 8 ký tự');
    }

    const user = await repo.findUserById(userId);
    if (!user) {
      throw unauthorized('Tài khoản không tồn tại hoặc phiên đã hết hạn');
    }
    if (isAccountDisabled(user)) {
      throw forbidden('Tài khoản đã bị khóa hoặc vô hiệu hóa', 'ACCOUNT_DISABLED');
    }

    const match = await bcrypt.compare(currentPassword, user.password_hash);
    if (!match) {
      throw badRequest('Mật khẩu hiện tại không đúng', 'INVALID_CURRENT_PASSWORD');
    }

    if (newPassword === currentPassword || (await bcrypt.compare(newPassword, user.password_hash))) {
      throw badRequest('Mật khẩu mới phải khác mật khẩu hiện tại', 'SAME_PASSWORD');
    }

    const newHash = await bcrypt.hash(newPassword, 10);
    await repo.updateUserPassword(userId, newHash);

    return { message: 'Đổi mật khẩu thành công' };
  }

  return { login, register, getMe, changePassword };
}

const defaultService = createAuthService();

export const login = defaultService.login;
export const register = defaultService.register;
export const getMe = defaultService.getMe;
export const changePassword = defaultService.changePassword;
