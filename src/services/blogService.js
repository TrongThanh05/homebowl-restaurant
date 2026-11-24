// src/services/blogService.js
import axios from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000/api';

/**
 * Lấy danh sách bài viết blog từ API (có phân trang, lọc theo category)
 * GET /blog-posts?page=&pageSize=&categorySlug=&lang=
 * @param {Object} params - { page, pageSize, categorySlug, lang, signal }
 * @returns {Promise<{ items: Array, meta: { page, pageSize, total } }>}
 */
export async function getBlogPosts(params = {}) {
  const response = await axios.get(`${API_BASE_URL}/blog-posts`, {
    params: {
      page: params.page || 1,
      pageSize: params.pageSize || 6,
      ...(params.categorySlug ? { categorySlug: params.categorySlug } : {}),
      ...(params.lang ? { lang: params.lang } : {}),
    },
    ...(params.signal ? { signal: params.signal } : {}),
  });

  const resData = response.data;
  // Hỗ trợ linh hoạt các định dạng response từ backend
  if (resData?.data?.items) return resData.data;
  if (Array.isArray(resData?.data)) return { items: resData.data, meta: { total: resData.data.length } };
  if (Array.isArray(resData)) return { items: resData, meta: { total: resData.length } };
  return { items: [], meta: { page: 1, pageSize: 6, total: 0 } };
}

/**
 * Lấy danh sách danh mục blog từ API (kèm post_count)
 * GET /blog-categories?lang=
 * @param {Object} options - { lang, signal }
 * @returns {Promise<Array<{ id, name, slug, sort_order, post_count }>>}
 */
export async function getBlogCategories({ lang, signal } = {}) {
  const response = await axios.get(`${API_BASE_URL}/blog-categories`, {
    params: { ...(lang ? { lang } : {}) },
    ...(signal ? { signal } : {}),
  });
  const resData = response.data;
  if (Array.isArray(resData?.data)) return resData.data;
  if (Array.isArray(resData)) return resData;
  return [];
}

/**
 * Lấy danh sách bài viết phổ biến nhất (xem nhiều nhất)
 * GET /blog-posts/most-viewed?limit=&lang=
 * @param {Object} options - { limit, lang, signal }
 * @returns {Promise<Array<{ id, title, slug, image_url, view_count, published_at }>>}
 */
export async function getMostViewedPosts({ limit = 5, lang, signal } = {}) {
  const response = await axios.get(`${API_BASE_URL}/blog-posts/most-viewed`, {
    params: { limit, ...(lang ? { lang } : {}) },
    ...(signal ? { signal } : {}),
  });
  const resData = response.data;
  if (Array.isArray(resData?.data)) return resData.data;
  if (Array.isArray(resData)) return resData;
  return [];
}

/**
 * Lấy dữ liệu archive (nhóm theo năm/tháng)
 * GET /blog-posts/archive
 * @returns {Promise<Array<{ year, month, post_count }>>}
 */
export async function getBlogArchive({ signal } = {}) {
  const response = await axios.get(`${API_BASE_URL}/blog-posts/archive`, {
    ...(signal ? { signal } : {}),
  });
  const resData = response.data;
  if (Array.isArray(resData?.data)) return resData.data;
  if (Array.isArray(resData)) return resData;
  return [];
}

/**
 * Lấy chi tiết một bài viết theo slug (hoặc id)
 * GET /blog-posts/:slug?lang=
 * @param {Object} options - { slug, lang, signal }
 * @returns {Promise<Object|null>} - bài viết hoặc null nếu không tìm thấy
 */
export async function getBlogPostBySlug({ slug, lang, signal } = {}) {
  const response = await axios.get(`${API_BASE_URL}/blog-posts/${slug}`, {
    params: { ...(lang ? { lang } : {}) },
    ...(signal ? { signal } : {}),
  });
  const resData = response.data;
  if (resData?.data) return resData.data;
  if (resData?.id) return resData;
  return null;
}

/**
 * Lấy danh sách bình luận đã được duyệt theo slug bài viết
 * GET /blog-posts/:slug/comments
 * @param {Object} options - { slug, signal }
 * @returns {Promise<Array>} - danh sách bình luận
 */
export async function getPostComments({ slug, signal } = {}) {
  const response = await axios.get(`${API_BASE_URL}/blog-posts/${slug}/comments`, {
    ...(signal ? { signal } : {}),
  });
  const resData = response.data;
  if (Array.isArray(resData?.data)) return resData.data;
  if (Array.isArray(resData)) return resData;
  return [];
}

/**
 * Gửi bình luận mới cho bài viết blog
 * POST /blog-comments
 * @param {Object} data - { post_id, author_name, content, customer_id }
 * @returns {Promise<Object>}
 */
export async function createBlogComment(data) {
  const response = await axios.post(`${API_BASE_URL}/blog-comments`, data);
  return response.data;
}
