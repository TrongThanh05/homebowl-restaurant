// src/components/common/CustomerLoginModal.jsx
// Modal đăng nhập / đăng ký dùng chung cho cả khách hàng và quản trị

import { useState, useRef, useEffect, useId } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLanguage } from '../../i18n/languageContext';
import { useAuth } from '../../context/useAuth';
import { login, register } from '../../services/authService';
import { isAdminRole, isCustomerRole, isValidRole } from '../../utils/authRoles';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function CustomerLoginModalContent({ onClose, returnTo }) {
  const { t } = useLanguage();
  const { signIn } = useAuth();
  const navigate = useNavigate();

  const [mode, setMode] = useState('login'); // 'login' | 'register'
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [loading, setLoading] = useState(false);

  const overlayRef = useRef(null);
  const emailInputRef = useRef(null);

  const titleId = useId();
  const emailErrorId = useId();
  const passwordErrorId = useId();

  // Focus input khi mở, hỗ trợ phím Escape, và khôi phục focus khi đóng
  useEffect(() => {
    const previousFocus = document.activeElement;
    const timer = requestAnimationFrame(() => {
      emailInputRef.current?.focus();
    });

    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && !loading) {
        onClose();
      }
    };
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      cancelAnimationFrame(timer);
      document.removeEventListener('keydown', handleKeyDown);
      if (previousFocus && typeof previousFocus.focus === 'function') {
        previousFocus.focus();
      }
    };
  }, [onClose, loading]);

  function validateForm() {
    const errs = {};
    const trimmedEmail = email.trim();

    if (!trimmedEmail) {
      errs.email = t('validation.required');
    } else if (!EMAIL_RE.test(trimmedEmail)) {
      errs.email = t('validation.email');
    }

    if (!password) {
      errs.password = t('validation.required');
    } else if (mode === 'register' && password.length < 6) {
      errs.password = t('auth.passwordMinLength');
    }

    setFieldErrors(errs);
    return Object.keys(errs).length === 0;
  }

  function switchMode(nextMode) {
    setMode(nextMode);
    setError('');
    setFieldErrors({});
  }

  function resolveAuthError(err) {
    const code = err?.response?.data?.error?.code;
    const status = err?.response?.status;
    const msg = err?.response?.data?.error?.message;

    if (code === 'ACCOUNT_DISABLED') return t('auth.accountDisabled');
    if (code === 'INVALID_ROLE') return t('auth.invalidRole');
    if (status === 401) return t('auth.invalidCredentials');
    return msg || t('error.generic');
  }

  function handleRoleNavigation(roleName) {
    if (isAdminRole(roleName)) {
      const target =
        typeof returnTo === 'string' && returnTo.startsWith('/admin')
          ? returnTo
          : '/admin';
      navigate(target, { replace: true });
      return;
    }
    if (isCustomerRole(roleName)) {
      // Khách hàng ở lại giao diện người dùng hiện tại
      return;
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');

    if (!validateForm()) return;

    const trimmedEmail = email.trim();
    setLoading(true);
    try {
      let data;
      if (mode === 'login') {
        data = await login(trimmedEmail, password);
      } else {
        await register(trimmedEmail, password);
        data = await login(trimmedEmail, password);
      }

      const roleName = data?.user?.roleName;
      if (!data?.token || !data?.user || !isValidRole(roleName)) {
        setError(t('auth.invalidRole'));
        return;
      }

      signIn(data.token, data.user);
      onClose();
      handleRoleNavigation(roleName);
    } catch (err) {
      setError(resolveAuthError(err));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      className="customer-modal-overlay"
      ref={overlayRef}
      onClick={(e) => {
        if (e.target === overlayRef.current && !loading) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
    >
      <div className="customer-modal-box">
        <button
          type="button"
          className="customer-modal-close"
          onClick={onClose}
          disabled={loading}
          aria-label={t('common.close')}
        >
          <i className="fa fa-times" aria-hidden="true" />
        </button>

        <h2 id={titleId} className="customer-modal-title">
          {mode === 'login' ? t('customer.loginTitle') : t('customer.registerTitle')}
        </h2>

        <form onSubmit={handleSubmit} noValidate>
          <div className="customer-form-group">
            <label htmlFor="cust-email">{t('booking.email')}</label>
            <input
              ref={emailInputRef}
              id="cust-email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (fieldErrors.email) setFieldErrors((p) => ({ ...p, email: '' }));
              }}
              aria-invalid={Boolean(fieldErrors.email)}
              aria-describedby={fieldErrors.email ? emailErrorId : undefined}
              disabled={loading}
            />
            {fieldErrors.email && (
              <p id={emailErrorId} className="customer-field-error" role="alert">
                {fieldErrors.email}
              </p>
            )}
          </div>

          <div className="customer-form-group">
            <label htmlFor="cust-password">{t('customer.password')}</label>
            <input
              id="cust-password"
              type="password"
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (fieldErrors.password) setFieldErrors((p) => ({ ...p, password: '' }));
              }}
              aria-invalid={Boolean(fieldErrors.password)}
              aria-describedby={fieldErrors.password ? passwordErrorId : undefined}
              disabled={loading}
            />
            {fieldErrors.password && (
              <p id={passwordErrorId} className="customer-field-error" role="alert">
                {fieldErrors.password}
              </p>
            )}
          </div>

          {error && (
            <p className="customer-form-error" role="alert">
              {error}
            </p>
          )}

          <button
            type="submit"
            className="customer-modal-submit btn3 txt11 trans-0-4"
            disabled={loading}
          >
            {loading
              ? mode === 'login'
                ? t('auth.loggingIn')
                : t('auth.registering')
              : mode === 'login'
                ? t('customer.loginSubmit')
                : t('customer.registerSubmit')}
          </button>
        </form>

        <p className="customer-modal-switch">
          {mode === 'login' ? (
            <>
              {t('customer.noAccount')}{' '}
              <button
                type="button"
                className="customer-link-btn"
                onClick={() => switchMode('register')}
                disabled={loading}
              >
                {t('customer.registerTitle')}
              </button>
            </>
          ) : (
            <>
              {t('customer.hasAccount')}{' '}
              <button
                type="button"
                className="customer-link-btn"
                onClick={() => switchMode('login')}
                disabled={loading}
              >
                {t('customer.loginTitle')}
              </button>
            </>
          )}
        </p>
      </div>
    </div>
  );
}

export default function CustomerLoginModal({ isOpen, onClose, returnTo = null }) {
  if (!isOpen) return null;
  return <CustomerLoginModalContent onClose={onClose} returnTo={returnTo} />;
}
