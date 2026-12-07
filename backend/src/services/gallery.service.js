// src/services/gallery.service.js

import * as galleryRepo from '../repositories/gallery.repository.js';
import { badRequest, notFound } from '../utils/errors.js';
import { SUPPORTED_LANGS } from '../utils/lang.js';

function validateLang(lang) {
  if (!SUPPORTED_LANGS.includes(lang) || lang === 'vi') {
    throw badRequest('Ngôn ngữ không được hỗ trợ hoặc là ngôn ngữ gốc (vi)', 'UNSUPPORTED_LANG');
  }
}

export async function listVisible(lang = 'vi', showInFooter = null, category = null) {
  return galleryRepo.listVisible(lang, showInFooter, category);
}

export async function listCategories(lang = 'vi') {
  return galleryRepo.listCategories(lang);
}

export async function listAll() {
  return galleryRepo.listAll();
}

export async function createImage(body) {
  const { title, thumb_url, image_url, sort_order } = body;
  if (!image_url) throw badRequest('image_url là bắt buộc');
  if (!thumb_url) throw badRequest('thumb_url là bắt buộc');
  return galleryRepo.createImage(title, thumb_url, image_url, sort_order);
}

export async function updateImage(id, body) {
  const image = await galleryRepo.updateImage(Number(id), body);
  if (!image) throw notFound('Ảnh không tồn tại');
  return image;
}

// ── TRANSLATIONS ──────────────────────────────────────────────

export async function getImageTranslations(id) {
  const image = await galleryRepo.findImageById(Number(id));
  if (!image) throw notFound('Ảnh không tồn tại');
  return galleryRepo.getImageTranslations(Number(id));
}

export async function upsertImageTranslation(id, lang, body) {
  validateLang(lang);
  const image = await galleryRepo.findImageById(Number(id));
  if (!image) throw notFound('Ảnh không tồn tại');
  if (!body.title || !body.title.trim()) throw badRequest('Tiêu đề bản dịch là bắt buộc');
  if (body.title.length > 150) throw badRequest('Tiêu đề quá dài (tối đa 150 ký tự)');
  return galleryRepo.upsertImageTranslation(Number(id), lang, body.title.trim());
}

export async function deleteImage(id) {
  const iid = Number(id);
  if (!Number.isInteger(iid) || iid <= 0) throw badRequest('ID ảnh không hợp lệ');
  const deleted = await galleryRepo.deleteImage(iid);
  if (!deleted) throw notFound('Ảnh không tồn tại');
  return deleted;
}

export async function setImageCategories(id, body) {
  const iid = Number(id);
  const image = await galleryRepo.findImageById(iid);
  if (!image) throw notFound('Ảnh không tồn tại');
  const categoryIds = Array.isArray(body?.category_ids)
    ? [...new Set(body.category_ids.map(Number).filter((n) => Number.isInteger(n) && n > 0))]
    : [];
  return galleryRepo.setImageCategories(iid, categoryIds);
}

export async function createCategory(body) {
  const name = typeof body?.name === 'string' ? body.name.trim() : '';
  const slug = typeof body?.slug === 'string' ? body.slug.trim() : '';
  if (!name) throw badRequest('Tên danh mục ảnh là bắt buộc');
  if (!slug) throw badRequest('Slug danh mục ảnh là bắt buộc');
  return galleryRepo.createCategory(name, slug, Number(body?.sort_order ?? 0));
}

export async function updateCategory(id, body) {
  const cat = await galleryRepo.findCategoryById(Number(id));
  if (!cat) throw notFound('Danh mục ảnh không tồn tại');
  return galleryRepo.updateCategory(Number(id), body);
}

export async function deleteCategory(id) {
  const cid = Number(id);
  if (!Number.isInteger(cid) || cid <= 0) throw badRequest('ID danh mục không hợp lệ');
  const deleted = await galleryRepo.deleteCategory(cid);
  if (!deleted) throw notFound('Danh mục ảnh không tồn tại');
  return deleted;
}

export async function upsertCategoryTranslation(id, lang, body) {
  validateLang(lang);
  const cat = await galleryRepo.findCategoryById(Number(id));
  if (!cat) throw notFound('Danh mục ảnh không tồn tại');
  const name = typeof body?.name === 'string' ? body.name.trim() : '';
  if (!name) throw badRequest('Tên bản dịch là bắt buộc');
  return galleryRepo.upsertCategoryTranslation(Number(id), lang, name);
}
