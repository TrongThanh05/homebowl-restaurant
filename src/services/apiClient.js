// src/services/apiClient.js
// Axios client hợp nhất cho cả giao diện khách hàng và quản trị

import axios from 'axios';

export const TOKEN_KEY = 'auth_token';
const LEGACY_TOKEN_KEYS = ['admin_token', 'admin_user', 'customer_token'];

const BASE = import.meta.env.VITE_API_URL || '/api';

let unauthorizedHandler = null;

export function setUnauthorizedHandler(handler) {
  unauthorizedHandler = typeof handler === 'function' ? handler : null;
}

export function readStoredToken() {
  try {
    return (
      localStorage.getItem(TOKEN_KEY) ||
      localStorage.getItem('admin_token') ||
      localStorage.getItem('customer_token') ||
      null
    );
  } catch {
    return null;
  }
}

export function saveStoredToken(token) {
  try {
    for (const key of LEGACY_TOKEN_KEYS) {
      localStorage.removeItem(key);
    }
    localStorage.setItem(TOKEN_KEY, token);
  } catch {
    /* ignore */
  }
}

export function clearStoredTokens() {
  try {
    localStorage.removeItem(TOKEN_KEY);
    for (const key of LEGACY_TOKEN_KEYS) {
      localStorage.removeItem(key);
    }
  } catch {
    /* ignore */
  }
}

const apiClient = axios.create({ baseURL: BASE });

apiClient.interceptors.request.use((config) => {
  const token = readStoredToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

apiClient.interceptors.response.use(
  (res) => res,
  (err) => {
    const reqUrl = err.config?.url || '';
    const isAuthSubmit = reqUrl.includes('/auth/login') || reqUrl.includes('/auth/register');

    if (err.response?.status === 401 && !isAuthSubmit) {
      clearStoredTokens();
      if (unauthorizedHandler) {
        unauthorizedHandler();
      }
    }
    return Promise.reject(err);
  },
);

export default apiClient;
