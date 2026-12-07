// src/services/blog.service.js

import * as blogRepo from '../repositories/blog.repository.js';
import { badRequest, notFound, conflict } from '../utils/errors.js';
import { SUPPORTED_LANGS } from '../utils/lang.js';

function generateSlug(title) {
  return title
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-') + '-' + Date.now();
}

function validateLang(lang) {
  if (!SUPPORTED_LANGS.includes(lang) || lang === 'vi') {
    throw badRequest('Ngôn ngữ không được hỗ trợ hoặc là ngôn ngữ gốc (vi)', 'UNSUPPORTED_LANG');
  }
}

// ── POSTS ─────────────────────────────────────────────────────

export async function listPosts(query, lang = 'vi') {
  const page = Math.max(1, parseInt(query.page || '1', 10));
  const pageSize = Math.min(100, Math.max(1, parseInt(query.pageSize || '10', 10)));
  const categorySlug = query.categorySlug || null;

  const [items, total] = await Promise.all([
    blogRepo.listPosts(page, pageSize, categorySlug, lang),
    blogRepo.countPosts(categorySlug),
  ]);
  return { items, meta: { page, pageSize, total } };
}

export async function getPostBySlug(slug, lang = 'vi') {
  const post = await blogRepo.findPostBySlug(slug, lang);
  if (!post) throw notFound('Bài viết không tồn tại');
  return post;
}

export async function getMostViewed(query, lang = 'vi') {
  const limit = Math.min(50, Math.max(1, parseInt(query.limit || '5', 10)));
  return blogRepo.getMostViewed(limit, lang);
}

export async function getArchive() {
  return blogRepo.getArchive();
}

export async function createPost(body, user) {
  const { title, slug, excerpt, content, image_url, category_ids } = body;
  if (!title || !title.trim()) throw badRequest('Tiêu đề bài viết là bắt buộc');
  if (!content) throw badRequest('Nội dung bài viết là bắt buộc');

  const finalSlug = slug || generateSlug(title);
  const authorId = user?.id ?? null;

  const post = await blogRepo.createPost(authorId, title.trim(), finalSlug, excerpt, content, image_url);

  if (category_ids && Array.isArray(category_ids) && category_ids.length > 0) {
    await blogRepo.setPostCategories(post.id, category_ids);
  }

  return post;
}

export async function updatePost(id, body) {
  const post = await blogRepo.findPostById(Number(id));
  if (!post) throw notFound('Bài viết không tồn tại');

  const updated = await blogRepo.updatePost(Number(id), body);

  if (body.category_ids && Array.isArray(body.category_ids)) {
    await blogRepo.setPostCategories(Number(id), body.category_ids);
  }

  return updated;
}

export async function deletePost(id, repo = blogRepo) {
  const postId = Number(id);
  if (!Number.isInteger(postId) || postId <= 0) {
    throw badRequest('ID bài viết không hợp lệ');
  }
  const deleted = await repo.deletePost(postId);
  if (!deleted) throw notFound('Bài viết không tồn tại');
  return deleted;
}

// ── CATEGORIES ────────────────────────────────────────────────

export async function listBlogCategories(lang = 'vi') {
  return blogRepo.listBlogCategories(lang);
}

export async function createBlogCategory(body) {
  const name = typeof body?.name === 'string' ? body.name.trim() : '';
  if (!name) throw badRequest('Tên danh mục blog là bắt buộc');
  const slug = (body?.slug && String(body.slug).trim()) || generateSlug(name);
  const existing = await blogRepo.findBlogCategoryBySlug(slug);
  if (existing) throw conflict('Slug danh mục blog đã tồn tại', 'SLUG_EXISTS');
  return blogRepo.createBlogCategory(name, slug, Number(body?.sort_order ?? 0));
}

export async function updateBlogCategory(id, body) {
  const cat = await blogRepo.findBlogCategoryById(Number(id));
  if (!cat) throw notFound('Danh mục blog không tồn tại');
  const patch = {};
  if (body?.name !== undefined) {
    const name = String(body.name).trim();
    if (!name) throw badRequest('Tên danh mục không được rỗng');
    patch.name = name;
  }
  if (body?.slug !== undefined) {
    const slug = String(body.slug).trim();
    if (!slug) throw badRequest('Slug không được rỗng');
    patch.slug = slug;
  }
  if (body?.sort_order !== undefined) patch.sort_order = Number(body.sort_order);
  return blogRepo.updateBlogCategory(Number(id), patch);
}

export async function deleteBlogCategory(id) {
  const cid = Number(id);
  if (!Number.isInteger(cid) || cid <= 0) throw badRequest('ID danh mục không hợp lệ');
  const deleted = await blogRepo.deleteBlogCategory(cid);
  if (!deleted) throw notFound('Danh mục blog không tồn tại');
  return deleted;
}

// ── COMMENTS ─────────────────────────────────────────────────

export async function getApprovedCommentsBySlug(slug) {
  if (!slug) throw badRequest('slug là bắt buộc');
  return blogRepo.getApprovedCommentsBySlug(slug);
}

export async function listPendingComments(query) {
  const page = Math.max(1, parseInt(query.page || '1', 10));
  const pageSize = Math.min(100, Math.max(1, parseInt(query.pageSize || '20', 10)));
  const status = query.status || 'pending'; // 'pending' | 'approved' | 'all'
  const [items, total] = await Promise.all([
    blogRepo.listPendingComments(page, pageSize, status),
    blogRepo.countPendingComments(status),
  ]);
  return { items, meta: { page, pageSize, total } };
}

export async function createComment(body) {
  const { post_id, customer_id, author_name, content } = body;
  if (!post_id) throw badRequest('post_id là bắt buộc');
  if (!author_name || !author_name.trim()) throw badRequest('Tên tác giả là bắt buộc');
  if (!content || !content.trim()) throw badRequest('Nội dung bình luận là bắt buộc');
  return blogRepo.createComment(Number(post_id), customer_id ?? null, author_name.trim(), content.trim());
}

export async function approveComment(id, body) {
  const { is_approved } = body;
  if (is_approved === undefined) throw badRequest('Trường is_approved là bắt buộc');
  const comment = await blogRepo.approveComment(Number(id), Boolean(is_approved));
  if (!comment) throw notFound('Bình luận không tồn tại');
  return comment;
}

export async function deleteComment(id) {
  const cid = Number(id);
  if (!Number.isInteger(cid) || cid <= 0) throw badRequest('ID bình luận không hợp lệ');
  const deleted = await blogRepo.deleteComment(cid);
  if (!deleted) throw notFound('Bình luận không tồn tại');
  return deleted;
}

// ── TRANSLATIONS ──────────────────────────────────────────────

export async function getPostTranslations(id) {
  const post = await blogRepo.findPostById(Number(id));
  if (!post) throw notFound('Bài viết không tồn tại');
  return blogRepo.getPostTranslations(Number(id));
}

export async function upsertPostTranslation(id, lang, body) {
  validateLang(lang);
  const post = await blogRepo.findPostById(Number(id));
  if (!post) throw notFound('Bài viết không tồn tại');
  if (!body.title || !body.title.trim()) throw badRequest('Tiêu đề bản dịch là bắt buộc');
  if (body.title.length > 200) throw badRequest('Tiêu đề quá dài (tối đa 200 ký tự)');
  if (body.excerpt && body.excerpt.length > 500) throw badRequest('Đoạn trích quá dài (tối đa 500 ký tự)');
  if (body.tags && body.tags.length > 200) throw badRequest('Thẻ quá dài (tối đa 200 ký tự)');
  return blogRepo.upsertPostTranslation(Number(id), lang, {
    title: body.title.trim(),
    excerpt: body.excerpt ? body.excerpt.trim() : null,
    content: body.content ? body.content.trim() : null,
    tags: body.tags ? body.tags.trim() : null,
  });
}

export async function upsertBlogCategoryTranslation(id, lang, body) {
  validateLang(lang);
  const cat = await blogRepo.findBlogCategoryById(Number(id));
  if (!cat) throw notFound('Danh mục không tồn tại');
  if (!body.name || !body.name.trim()) throw badRequest('Tên bản dịch là bắt buộc');
  if (body.name.length > 100) throw badRequest('Tên bản dịch quá dài (tối đa 100 ký tự)');
  return blogRepo.upsertBlogCategoryTranslation(Number(id), lang, { name: body.name.trim() });
}
