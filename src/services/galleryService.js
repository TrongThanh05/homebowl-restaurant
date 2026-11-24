import axios from 'axios';

const API_BASE_URL =
  import.meta.env.VITE_API_URL || 'http://localhost:3000/api';

/**
 * Lấy danh sách ảnh gallery từ API
 * @param {Object} params - { lang, show_in_footer, signal }
 * @returns {Promise<Array>} Danh sách gallery images
 */
export async function getGalleryImages(params = {}) {
  const category = params.category || params.categorySlug;
  const response = await axios.get(`${API_BASE_URL}/gallery`, {
    params: {
      ...(params.lang ? { lang: params.lang } : {}),
      ...(params.show_in_footer !== undefined ? { show_in_footer: params.show_in_footer } : {}),
      ...(category ? { category } : {}),
    },
    ...(params.signal ? { signal: params.signal } : {}),
  });

  const resData = response.data;
  if (Array.isArray(resData)) {
    return resData;
  }
  if (Array.isArray(resData?.data)) {
    return resData.data;
  }
  return [];
}

/**
 * Lấy danh sách danh mục gallery từ API (hỗ trợ đa ngôn ngữ)
 * @param {Object} options - { lang, signal }
 * @returns {Promise<Array>} Danh sách danh mục gallery
 */
export async function getGalleryCategories(options = {}) {
  const { lang, signal } = options;
  const response = await axios.get(`${API_BASE_URL}/gallery/categories`, {
    params: { ...(lang ? { lang } : {}) },
    ...(signal ? { signal } : {}),
  });

  const resData = response.data;
  if (Array.isArray(resData)) {
    return resData;
  }
  if (Array.isArray(resData?.data)) {
    return resData.data;
  }
  return [];
}
