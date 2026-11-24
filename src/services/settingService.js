import axios from 'axios';

const API_BASE_URL =
  import.meta.env.VITE_API_URL || 'http://localhost:3000/api';

/**
 * Lấy cấu hình website từ API (hỗ trợ đa ngôn ngữ)
 * @param {Object} options - { lang, signal }
 * @returns {Promise<Object>} Object dạng key-value của site_settings
 */
export async function getSiteSettings(options = {}) {
  const { lang, signal } = options;
  const response = await axios.get(`${API_BASE_URL}/settings`, {
    params: { ...(lang ? { lang } : {}) },
    ...(signal ? { signal } : {}),
  });

  const resData = response.data;
  const data = resData?.data ?? resData;

  // Nếu trả về dạng array [{ setting_key, setting_value }], chuyển sang dạng key-value object
  if (Array.isArray(data)) {
    return data.reduce((acc, item) => {
      if (item && item.setting_key) {
        acc[item.setting_key] = item.setting_value;
      }
      return acc;
    }, {});
  }

  if (data && typeof data === 'object') {
    return data;
  }

  return {};
}

/**
 * Lấy 1 setting theo key
 * @param {string} key
 * @param {Object} options - { lang, signal }
 * @returns {Promise<string>}
 */
export async function getSiteSettingByKey(key, options = {}) {
  const { lang, signal } = options;
  const response = await axios.get(`${API_BASE_URL}/settings/${encodeURIComponent(key)}`, {
    params: { ...(lang ? { lang } : {}) },
    ...(signal ? { signal } : {}),
  });

  const resData = response.data;
  return resData?.data?.setting_value ?? resData?.setting_value ?? '';
}
