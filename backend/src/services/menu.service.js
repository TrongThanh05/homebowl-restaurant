// src/services/menu.service.js

import * as menuRepo from '../repositories/menu.repository.js';
import { badRequest, notFound, conflict } from '../utils/errors.js';
import { SUPPORTED_LANGS } from '../utils/lang.js';

// ── CATEGORIES ────────────────────────────────────────────────

export async function listCategories(lang = 'vi') {
  return menuRepo.listCategories(lang);
}

export async function getCategoryById(id) {
  const cat = await menuRepo.findCategoryById(Number(id));
  if (!cat) throw notFound('Danh mục không tồn tại');
  return cat;
}

export async function createCategory(body) {
  const { name, sort_order } = body;
  if (!name || !name.trim()) throw badRequest('Tên danh mục là bắt buộc');
  return menuRepo.createCategory(name.trim(), sort_order ?? 0);
}

export async function updateCategory(id, body) {
  const cat = await menuRepo.findCategoryById(Number(id));
  if (!cat) throw notFound('Danh mục không tồn tại');
  return menuRepo.updateCategory(Number(id), body);
}

export async function deleteCategory(id) {
  const cat = await menuRepo.findCategoryById(Number(id));
  if (!cat) throw notFound('Danh mục không tồn tại');
  const res = await menuRepo.deleteCategory(Number(id));
  if (res.hasItems) throw conflict('Không thể xóa danh mục đang có món ăn', 'CATEGORY_HAS_ITEMS');
  return { deleted: true };
}

// ── ITEMS ─────────────────────────────────────────────────────

export async function listItems(query, lang = 'vi') {
  const page = Math.max(1, parseInt(query.page || '1', 10));
  const pageSize = Math.min(100, Math.max(1, parseInt(query.pageSize || '10', 10)));
  const categoryId = query.categoryId ? parseInt(query.categoryId, 10) : null;

  const [items, total] = await Promise.all([
    menuRepo.listItems(categoryId, page, pageSize, lang),
    menuRepo.countItems(categoryId),
  ]);

  return { items, meta: { page, pageSize, total } };
}

export async function getItemById(id, lang = 'vi') {
  const item = await menuRepo.findItemById(Number(id), lang);
  if (!item) throw notFound('Món ăn không tồn tại');
  return item;
}

export async function createItem(body) {
  const { category_id, name, description, price, image_url } = body;
  if (!name || !name.trim()) throw badRequest('Tên món ăn là bắt buộc');
  if (price === undefined || price === null || Number(price) < 0) throw badRequest('Giá món ăn không hợp lệ');

  const cat = await menuRepo.findCategoryById(Number(category_id));
  if (!cat) throw badRequest('Danh mục không tồn tại');

  return menuRepo.createItem(Number(category_id), name.trim(), description, Number(price), image_url);
}

export async function updateItem(id, body) {
  const item = await menuRepo.findItemById(Number(id));
  if (!item) throw notFound('Món ăn không tồn tại');
  if (body.price !== undefined && Number(body.price) < 0) throw badRequest('Giá món ăn không hợp lệ');
  if (body.name !== undefined && !body.name.trim()) throw badRequest('Tên món ăn không được rỗng');
  if (body.category_id !== undefined) {
    const cat = await menuRepo.findCategoryById(Number(body.category_id));
    if (!cat) throw badRequest('Danh mục không tồn tại');
  }
  return menuRepo.updateItem(Number(id), body);
}

export async function setAvailability(id, body) {
  const item = await menuRepo.findItemById(Number(id));
  if (!item) throw notFound('Món ăn không tồn tại');
  if (body.is_available === undefined) throw badRequest('Trường is_available là bắt buộc');
  return menuRepo.setAvailability(Number(id), Boolean(body.is_available));
}

// ── TRANSLATIONS ──────────────────────────────────────────────

function validateLang(lang) {
  if (!SUPPORTED_LANGS.includes(lang) || lang === 'vi') {
    throw badRequest('Ngôn ngữ không được hỗ trợ hoặc là ngôn ngữ gốc (vi)', 'UNSUPPORTED_LANG');
  }
}

export async function getItemTranslations(id) {
  const item = await menuRepo.findItemById(Number(id));
  if (!item) throw notFound('Món ăn không tồn tại');
  return menuRepo.getItemTranslations(Number(id));
}

export async function upsertItemTranslation(id, lang, body) {
  validateLang(lang);
  const item = await menuRepo.findItemById(Number(id));
  if (!item) throw notFound('Món ăn không tồn tại');
  if (!body.name || !body.name.trim()) throw badRequest('Tên bản dịch là bắt buộc');
  if (body.name.length > 150) throw badRequest('Tên bản dịch quá dài (tối đa 150 ký tự)');
  if (body.description && body.description.length > 500) throw badRequest('Mô tả quá dài (tối đa 500 ký tự)');
  return menuRepo.upsertItemTranslation(Number(id), lang, body.name.trim(), body.description ?? null);
}

export async function upsertCategoryTranslation(id, lang, body) {
  validateLang(lang);
  const cat = await menuRepo.findCategoryById(Number(id));
  if (!cat) throw notFound('Danh mục không tồn tại');
  if (!body.name || !body.name.trim()) throw badRequest('Tên bản dịch là bắt buộc');
  if (body.name.length > 100) throw badRequest('Tên bản dịch quá dài (tối đa 100 ký tự)');
  return menuRepo.upsertCategoryTranslation(Number(id), lang, body.name.trim());
}

// ── RECIPES ───────────────────────────────────────────────────

export async function getItemRecipe(id) {
  const item = await menuRepo.findItemById(Number(id));
  if (!item) throw notFound('Món ăn không tồn tại');
  return menuRepo.getItemRecipe(Number(id));
}

export async function updateItemRecipe(id, body) {
  const menuItemId = Number(id);
  const item = await menuRepo.findItemById(menuItemId);
  if (!item) throw notFound('Món ăn không tồn tại');

  const rawItems = body?.items;
  if (!Array.isArray(rawItems)) throw badRequest('Danh sách nguyên liệu (items) phải là mảng');

  const seen = new Set();
  const normalized = [];
  for (const row of rawItems) {
    const ingredientId = Number(row?.ingredient_id);
    const quantity = Number(row?.quantity);
    if (!Number.isInteger(ingredientId) || ingredientId <= 0) {
      throw badRequest('ingredient_id không hợp lệ');
    }
    if (!Number.isFinite(quantity) || quantity <= 0) {
      throw badRequest('Định lượng nguyên liệu phải lớn hơn 0');
    }
    if (seen.has(ingredientId)) {
      throw badRequest('Không được trùng nguyên liệu trong cùng công thức');
    }
    seen.add(ingredientId);
    normalized.push({ ingredient_id: ingredientId, quantity });
  }

  return menuRepo.replaceItemRecipe(menuItemId, normalized);
}

// ── WEBSITE MENU SECTIONS ─────────────────────────────────────

const VALID_WEBSITE_SECTIONS = ['starters', 'drinks', 'desserts', 'mains', 'lunch', 'dinner'];

export async function listWebsiteMenuItems() {
  return menuRepo.listWebsiteMenuItems();
}

export async function setWebsiteMenuSection(section, body) {
  if (!VALID_WEBSITE_SECTIONS.includes(section)) {
    throw badRequest(`Section không hợp lệ. Các giá trị hợp lệ: ${VALID_WEBSITE_SECTIONS.join(', ')}`);
  }
  const rawItems = body?.items;
  if (!Array.isArray(rawItems)) throw badRequest('Danh sách món (items) phải là mảng');
  const seen = new Set();
  const normalized = [];
  rawItems.forEach((row, idx) => {
    const menuItemId = Number(row?.menu_item_id ?? row);
    if (!Number.isInteger(menuItemId) || menuItemId <= 0) {
      throw badRequest('menu_item_id không hợp lệ');
    }
    if (!seen.has(menuItemId)) {
      seen.add(menuItemId);
      normalized.push({ menu_item_id: menuItemId, sort_order: Number(row?.sort_order ?? idx + 1) });
    }
  });
  return menuRepo.replaceWebsiteMenuSection(section, normalized);
}
