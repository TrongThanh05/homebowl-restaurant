// src/components/common/CustomerLoginModal.jsx
// Modal đăng nhập / đăng ký dùng chung cho cả khách hàng và quản trị

import { useState, useRef, useEffect, useId, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLanguage } from '../../i18n/languageContext';
import { useAuth } from '../../context/useAuth';
import { login, register } from '../../services/authService';
import {
  isAdminRole,
  isCustomerRole,
  isValidRole,
} from '../../utils/authRoles';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_RE = /^[0-9+\s()-]{8,20}$/;
const CAPTCHA_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function generateCaptchaCode(length = 5) {
  let code = '';
  for (let i = 0; i < length; i += 1) {
    code += CAPTCHA_CHARS[Math.floor(Math.random() * CAPTCHA_CHARS.length)];
  }
  return code;
}

function isValidPhone(val) {
  const digits = val.replace(/\D/g, '');
  return PHONE_RE.test(val) && digits.length >= 8 && digits.length <= 15;
}

function CustomerLoginModalContent({ onClose, returnTo }) {
  const { t } = useLanguage();
  const { signIn } = useAuth();
  const navigate = useNavigate();

  const [mode, setMode] = useState('login'); // 'login' | 'register'
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [captchaCode, setCaptchaCode] = useState(() => generateCaptchaCode());
  const [captchaInput, setCaptchaInput] = useState('');
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [loading, setLoading] = useState(false);

  const overlayRef = useRef(null);
  const emailInputRef = useRef(null);
  const captchaCanvasRef = useRef(null);

  const titleId = useId();
  const fullNameErrorId = useId();
  const emailErrorId = useId();
  const passwordErrorId = useId();
  const confirmPasswordErrorId = useId();
  const captchaErrorId = useId();

  const drawCaptcha = useCallback((code) => {
    const canvas = captchaCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const { width, height } = canvas;

    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = '#f8f5f0';
    ctx.fillRect(0, 0, width, height);

    for (let i = 0; i < 4; i += 1) {
      ctx.strokeStyle = `rgba(200, 83, 60, ${0.22 + (i % 3) * 0.1})`;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(Math.random() * width, Math.random() * height);
      ctx.lineTo(Math.random() * width, Math.random() * height);
      ctx.stroke();
    }

    ctx.textBaseline = 'middle';
    const step = (width - 20) / code.length;
    for (let i = 0; i < code.length; i += 1) {
      const char = code[i];
      ctx.save();
      const x = 14 + i * step + step * 0.35;
      const y = height / 2 + (Math.random() * 6 - 3);
      const angle = Math.random() * 0.36 - 0.18;
      ctx.translate(x, y);
      ctx.rotate(angle);
      ctx.font = '700 20px "Montserrat", sans-serif';
      ctx.fillStyle = i % 2 === 0 ? '#1e293b' : '#b91c1c';
      ctx.fillText(char, -6, 0);
      ctx.restore();
    }
  }, []);

  useEffect(() => {
    if (mode === 'register') {
      drawCaptcha(captchaCode);
    }
  }, [mode, captchaCode, drawCaptcha]);

  const refreshCaptcha = () => {
    setCaptchaCode(generateCaptchaCode());
    setCaptchaInput('');
    setFieldErrors((p) => ({ ...p, captcha: '' }));
  };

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

    if (mode === 'register') {
      const trimmedName = fullName.trim();
      if (!trimmedName) {
        errs.fullName = t('validation.required');
      } else if (trimmedName.length < 2) {
        errs.fullName = t('signup.errors.usernameMin');
      }

      if (!trimmedEmail) {
        errs.email = t('validation.required');
      } else if (!EMAIL_RE.test(trimmedEmail) && !isValidPhone(trimmedEmail)) {
        errs.email = t('signup.errors.identifierInvalid');
      }
    } else {
      if (!trimmedEmail) {
        errs.email = t('validation.required');
      } else if (!EMAIL_RE.test(trimmedEmail) && !isValidPhone(trimmedEmail)) {
        errs.email = t('validation.email');
      }
    }

    if (!password) {
      errs.password = t('validation.required');
    } else if (mode === 'register' && password.length < 6) {
      errs.password = t('auth.passwordMinLength');
    }

    if (mode === 'register') {
      if (!confirmPassword) {
        errs.confirmPassword = t('validation.required');
      } else if (confirmPassword !== password) {
        errs.confirmPassword = t('signup.errors.passwordMismatch');
      }

      if (!captchaInput.trim()) {
        errs.captcha = t('validation.required');
      } else if (
        captchaInput.trim().toUpperCase() !== captchaCode.toUpperCase()
      ) {
        errs.captcha = t('signup.errors.captchaInvalid');
      }
    }

    setFieldErrors(errs);
    return Object.keys(errs).length === 0;
  }

  function switchMode(nextMode) {
    setMode(nextMode);
    setError('');
    setFieldErrors({});
    if (nextMode === 'register') {
      setCaptchaCode(generateCaptchaCode());
      setCaptchaInput('');
    }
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
        const isPhone =
          !EMAIL_RE.test(trimmedEmail) && isValidPhone(trimmedEmail);
        await register(trimmedEmail, password, {
          full_name: fullName.trim(),
          ...(isPhone
            ? { phone: trimmedEmail.replace(/[\s()-]/g, '').slice(0, 20) }
            : {}),
        });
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
      if (mode === 'register') {
        refreshCaptcha();
      }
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
          {mode === 'login'
            ? t('customer.loginTitle')
            : t('customer.registerTitle')}
        </h2>

        <form onSubmit={handleSubmit} noValidate>
          {mode === 'register' && (
            <div className="customer-form-group">
              <label htmlFor="cust-fullname">{t('signup.username')}</label>
              <input
                id="cust-fullname"
                type="text"
                autoComplete="name"
                placeholder={t('signup.usernamePlaceholder')}
                value={fullName}
                onChange={(e) => {
                  setFullName(e.target.value);
                  if (fieldErrors.fullName)
                    setFieldErrors((p) => ({ ...p, fullName: '' }));
                }}
                aria-invalid={Boolean(fieldErrors.fullName)}
                aria-describedby={
                  fieldErrors.fullName ? fullNameErrorId : undefined
                }
                disabled={loading}
              />
              {fieldErrors.fullName && (
                <p
                  id={fullNameErrorId}
                  className="customer-field-error"
                  role="alert"
                >
                  {fieldErrors.fullName}
                </p>
              )}
            </div>
          )}

          <div className="customer-form-group">
            <label htmlFor="cust-email">
              {mode === 'register'
                ? t('signup.identifier')
                : t('booking.email')}
            </label>
            <input
              ref={emailInputRef}
              id="cust-email"
              type={mode === 'register' ? 'text' : 'email'}
              autoComplete="email"
              placeholder={
                mode === 'register'
                  ? t('signup.identifierPlaceholder')
                  : 'email@example.com'
              }
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (fieldErrors.email)
                  setFieldErrors((p) => ({ ...p, email: '' }));
              }}
              aria-invalid={Boolean(fieldErrors.email)}
              aria-describedby={fieldErrors.email ? emailErrorId : undefined}
              disabled={loading}
            />
            {fieldErrors.email && (
              <p
                id={emailErrorId}
                className="customer-field-error"
                role="alert"
              >
                {fieldErrors.email}
              </p>
            )}
          </div>

          <div className="customer-form-group">
            <label htmlFor="cust-password">{t('customer.password')}</label>
            <input
              id="cust-password"
              type="password"
              autoComplete={
                mode === 'login' ? 'current-password' : 'new-password'
              }
              placeholder="••••••••"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (fieldErrors.password)
                  setFieldErrors((p) => ({ ...p, password: '' }));
              }}
              aria-invalid={Boolean(fieldErrors.password)}
              aria-describedby={
                fieldErrors.password ? passwordErrorId : undefined
              }
              disabled={loading}
            />
            {fieldErrors.password && (
              <p
                id={passwordErrorId}
                className="customer-field-error"
                role="alert"
              >
                {fieldErrors.password}
              </p>
            )}
          </div>

          {mode === 'register' && (
            <>
              <div className="customer-form-group">
                <label htmlFor="cust-confirm-password">
                  {t('signup.confirmPassword')}
                </label>
                <input
                  id="cust-confirm-password"
                  type="password"
                  autoComplete="new-password"
                  placeholder="••••••••"
                  value={confirmPassword}
                  onChange={(e) => {
                    setConfirmPassword(e.target.value);
                    if (fieldErrors.confirmPassword) {
                      setFieldErrors((p) => ({ ...p, confirmPassword: '' }));
                    }
                  }}
                  aria-invalid={Boolean(fieldErrors.confirmPassword)}
                  aria-describedby={
                    fieldErrors.confirmPassword
                      ? confirmPasswordErrorId
                      : undefined
                  }
                  disabled={loading}
                />
                {fieldErrors.confirmPassword && (
                  <p
                    id={confirmPasswordErrorId}
                    className="customer-field-error"
                    role="alert"
                  >
                    {fieldErrors.confirmPassword}
                  </p>
                )}
              </div>

              <div className="customer-form-group">
                <label htmlFor="cust-captcha">
                  {t('signup.captchaPlaceholder')}
                </label>
                <div className="signup-captcha-row">
                  <div className="signup-captcha-box">
                    <canvas
                      ref={captchaCanvasRef}
                      width={132}
                      height={42}
                      className="signup-captcha-canvas"
                      aria-label={t('signup.captchaImage')}
                    />
                    <button
                      type="button"
                      className="signup-captcha-refresh"
                      onClick={refreshCaptcha}
                      aria-label={t('signup.refreshCaptcha')}
                      title={t('signup.refreshCaptcha')}
                      disabled={loading}
                    >
                      <i className="fa fa-refresh" aria-hidden="true" />
                    </button>
                  </div>
                  <input
                    id="cust-captcha"
                    type="text"
                    placeholder={t('signup.captchaPlaceholder')}
                    value={captchaInput}
                    maxLength={8}
                    onChange={(e) => {
                      setCaptchaInput(e.target.value.toUpperCase());
                      if (fieldErrors.captcha)
                        setFieldErrors((p) => ({ ...p, captcha: '' }));
                    }}
                    aria-invalid={Boolean(fieldErrors.captcha)}
                    aria-describedby={
                      fieldErrors.captcha ? captchaErrorId : undefined
                    }
                    disabled={loading}
                  />
                </div>
                {fieldErrors.captcha && (
                  <p
                    id={captchaErrorId}
                    className="customer-field-error"
                    role="alert"
                  >
                    {fieldErrors.captcha}
                  </p>
                )}
              </div>
            </>
          )}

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

export default function CustomerLoginModal({
  isOpen,
  onClose,
  returnTo = null,
}) {
  if (!isOpen) return null;
  return <CustomerLoginModalContent onClose={onClose} returnTo={returnTo} />;
}
