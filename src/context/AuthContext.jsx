// src/context/AuthContext.jsx
// AuthProvider hợp nhất cho toàn bộ ứng dụng (khách hàng và quản trị)

import { useState, useEffect, useCallback } from 'react';
import { AuthContext } from './useAuth.js';
import { getMe } from '../services/authService.js';
import {
  readStoredToken,
  saveStoredToken,
  clearStoredTokens,
  setUnauthorizedHandler,
} from '../services/apiClient.js';
import { isValidRole } from '../utils/authRoles.js';

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(() => Boolean(readStoredToken()));
  const [loginModal, setLoginModal] = useState({ isOpen: false, returnTo: null });

  useEffect(() => {
    setUnauthorizedHandler(() => {
      setUser(null);
    });
    return () => setUnauthorizedHandler(null);
  }, []);

  // Khôi phục phiên hợp lệ từ storage khi khởi động (tương thích token cũ)
  useEffect(() => {
    const token = readStoredToken();
    if (!token) return;

    let active = true;
    getMe()
      .then((me) => {
        if (!active) return;
        if (me && isValidRole(me.roleName)) {
          saveStoredToken(token);
          setUser(me);
        } else {
          clearStoredTokens();
          setUser(null);
        }
      })
      .catch(() => {
        if (!active) return;
        clearStoredTokens();
        setUser(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const signIn = useCallback((token, userData) => {
    if (!token || !userData || !isValidRole(userData.roleName)) {
      clearStoredTokens();
      throw new Error('Vai trò tài khoản không hợp lệ');
    }
    saveStoredToken(token);
    setUser(userData);
  }, []);

  const signOut = useCallback(() => {
    clearStoredTokens();
    setUser(null);
  }, []);

  const updateUser = useCallback((patch) => {
    setUser((prev) => (prev ? { ...prev, ...patch } : prev));
  }, []);

  const openLoginModal = useCallback((returnTo = null) => {
    setLoginModal({ isOpen: true, returnTo });
  }, []);

  const closeLoginModal = useCallback(() => {
    setLoginModal({ isOpen: false, returnTo: null });
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        signIn,
        signOut,
        updateUser,
        isLoginModalOpen: loginModal.isOpen,
        loginReturnTo: loginModal.returnTo,
        openLoginModal,
        closeLoginModal,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
