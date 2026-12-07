// src/services/reviews.service.js

import * as reviewsRepo from '../repositories/reviews.repository.js';
import { getPool, sql } from '../config/database.js';
import { badRequest, notFound } from '../utils/errors.js';
import { SUPPORTED_LANGS } from '../utils/lang.js';

async function createPublicCustomer(body) {
  const fullName = typeof body.full_name === 'string' ? body.full_name.trim() : '';
  if (fullName.length < 2 || fullName.length > 150) {
    throw badRequest('Họ tên phải từ 2 đến 150 ký tự');
  }

  const phone = body.phone !== undefined && body.phone !== null && String(body.phone).trim() !== ''
    ? String(body.phone).trim()
    : null;
  if (phone && (phone.length > 20 || !/^[0-9+\-\s().]{6,20}$/.test(phone))) {
    throw badRequest('Số điện thoại không hợp lệ');
  }

  const email = body.email !== undefined && body.email !== null && String(body.email).trim() !== ''
    ? String(body.email).trim()
    : null;
  if (email && (email.length > 150 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) {
    throw badRequest('Định dạng email không hợp lệ');
  }

  const pool = await getPool();
  const result = await pool.request()
    .input('fullName', sql.NVarChar(150), fullName)
    .input('phone', sql.VarChar(20), phone)
    .input('email', sql.NVarChar(150), email)
    .query(`
      INSERT INTO customers (full_name, phone, email)
      OUTPUT INSERTED.id
      VALUES (@fullName, @phone, @email)
    `);
  return result.recordset[0].id;
}

export async function listPublished(query) {
  const page = Math.max(1, parseInt(query.page || '1', 10));
  const pageSize = Math.min(100, Math.max(1, parseInt(query.pageSize || '10', 10)));
  const lang = query.lang || 'vi';
  const [items, total] = await Promise.all([
    reviewsRepo.listPublished(page, pageSize, lang),
    reviewsRepo.countPublished(),
  ]);
  return { items, meta: { page, pageSize, total } };
}

export async function listAll(query) {
  const page = Math.max(1, parseInt(query.page || '1', 10));
  const pageSize = Math.min(100, Math.max(1, parseInt(query.pageSize || '10', 10)));
  const [items, total] = await Promise.all([
    reviewsRepo.listAll(page, pageSize),
    reviewsRepo.countAll(),
  ]);
  return { items, meta: { page, pageSize, total } };
}

export async function createReview(body) {
  const rawRating = Number(body?.rating);
  if (!Number.isInteger(rawRating) || rawRating < 1 || rawRating > 5) {
    throw badRequest('Điểm đánh giá phải là số nguyên từ 1 đến 5');
  }
  const content = typeof body?.content === 'string' ? body.content.trim() : '';
  if (content.length < 5 || content.length > 1000) {
    throw badRequest('Nội dung đánh giá phải từ 5 đến 1000 ký tự');
  }
  const customerId = await createPublicCustomer(body);
  return reviewsRepo.createReview(Number(customerId), rawRating, content);
}

export async function publishReview(id, body) {
  const { is_published } = body;
  if (is_published === undefined) throw badRequest('Trường is_published là bắt buộc');
  const review = await reviewsRepo.publish(Number(id), Boolean(is_published));
  if (!review) throw notFound('Đánh giá không tồn tại');
  return review;
}

export async function deleteReview(id) {
  const rid = Number(id);
  if (!Number.isInteger(rid) || rid <= 0) throw badRequest('ID đánh giá không hợp lệ');
  const deleted = await reviewsRepo.deleteReview(rid);
  if (!deleted) throw notFound('Đánh giá không tồn tại');
  return deleted;
}

export async function getReviewTranslations(id) {
  const review = await reviewsRepo.findReviewById(Number(id));
  if (!review) throw notFound('Đánh giá không tồn tại');
  return reviewsRepo.getItemTranslations(Number(id));
}

export async function upsertReviewTranslation(id, lang, body) {
  if (!SUPPORTED_LANGS.includes(lang) || lang === 'vi') {
    throw badRequest('Ngôn ngữ không được hỗ trợ hoặc là ngôn ngữ gốc (vi)', 'UNSUPPORTED_LANG');
  }
  const review = await reviewsRepo.findReviewById(Number(id));
  if (!review) throw notFound('Đánh giá không tồn tại');
  const content = typeof body?.content === 'string' ? body.content.trim() : '';
  if (!content) throw badRequest('Nội dung bản dịch là bắt buộc');
  return reviewsRepo.upsertItemTranslation(Number(id), lang, content);
}
