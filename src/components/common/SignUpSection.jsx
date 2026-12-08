import { useState, useEffect, useRef, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { useLanguage } from '../../i18n/languageContext';
import { useAuth } from '../../context/useAuth';
import { login, register } from '../../services/authService';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const CAPTCHA_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function isValidEmailOrPhone(value) {
  const trimmed = value.trim();
  if (EMAIL_RE.test(trimmed)) return true;
  if (!/^[0-9+\s()-]{8,20}$/.test(trimmed)) return false;
  const digits = trimmed.replace(/\D/g, '');
  return digits.length >= 8 && digits.length <= 15;
}

function generateCaptchaCode(length = 6) {
  let code = '';
  for (let i = 0; i < length; i += 1) {
    code += CAPTCHA_CHARS[Math.floor(Math.random() * CAPTCHA_CHARS.length)];
  }
  return code;
}

function drawCaptcha(canvas, code) {
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const { width, height } = canvas;
  ctx.clearRect(0, 0, width, height);

  // Background
  ctx.fillStyle = '#f8f5f2';
  ctx.fillRect(0, 0, width, height);

  // Subtle noise lines
  for (let i = 0; i < 5; i += 1) {
    ctx.strokeStyle = `rgba(180, 140, 130, ${0.25 + Math.random() * 0.25})`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(Math.random() * width, Math.random() * height);
    ctx.lineTo(Math.random() * width, Math.random() * height);
    ctx.stroke();
  }

  // Noise dots
  for (let i = 0; i < 24; i += 1) {
    ctx.fillStyle = 'rgba(120, 100, 95, 0.25)';
    ctx.fillRect(Math.random() * width, Math.random() * height, 1.5, 1.5);
  }

  // Draw characters with slight rotation
  const colors = ['#222222', '#8b1e24', '#3b3b3b', '#b91c1c', '#44403c'];
  const step = (width - 20) / code.length;
  ctx.textBaseline = 'middle';

  for (let i = 0; i < code.length; i += 1) {
    const ch = code[i];
    const x = 12 + i * step + step * 0.35;
    const y = height / 2 + (Math.random() * 6 - 3);
    const angle = (Math.random() - 0.5) * 0.35;

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.font = 'bold 22px monospace';
    ctx.fillStyle = colors[i % colors.length];
    ctx.fillText(ch, -6, 0);
    ctx.restore();
  }
}

const SignUpSection = () => {
  const { t } = useLanguage();
  const { signIn } = useAuth();

  const [username, setUsername] = useState('');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [captchaCode, setCaptchaCode] = useState(() => generateCaptchaCode());
  const [captchaInput, setCaptchaInput] = useState('');

  const [fieldErrors, setFieldErrors] = useState({});
  const [submitError, setSubmitError] = useState('');
  const [submitSuccess, setSubmitSuccess] = useState(false);
  const [loading, setLoading] = useState(false);

  const canvasRef = useRef(null);

  useEffect(() => {
    drawCaptcha(canvasRef.current, captchaCode);
  }, [captchaCode]);

  const refreshCaptcha = useCallback(() => {
    setCaptchaCode(generateCaptchaCode());
    setCaptchaInput('');
    setFieldErrors((prev) => ({ ...prev, captcha: '' }));
  }, []);

  const clearFieldError = (field) => {
    if (fieldErrors[field]) {
      setFieldErrors((prev) => ({ ...prev, [field]: '' }));
    }
  };

  function validate() {
    const errs = {};
    if (!username.trim()) {
      errs.username = t('validation.required');
    }

    if (!identifier.trim()) {
      errs.identifier = t('validation.required');
    } else if (!isValidEmailOrPhone(identifier)) {
      errs.identifier = t('signup.invalidIdentifier');
    }

    if (!password) {
      errs.password = t('validation.required');
    } else if (password.length < 6) {
      errs.password = t('auth.passwordMinLength');
    }

    if (!confirmPassword) {
      errs.confirmPassword = t('validation.required');
    } else if (confirmPassword !== password) {
      errs.confirmPassword = t('signup.passwordMismatch');
    }

    if (!captchaInput.trim()) {
      errs.captcha = t('validation.required');
    } else if (captchaInput.trim().toUpperCase() !== captchaCode) {
      errs.captcha = t('signup.invalidCaptcha');
    }

    setFieldErrors(errs);
    return Object.keys(errs).length === 0;
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setSubmitError('');
    setSubmitSuccess(false);

    if (!validate()) {
      if (captchaInput.trim() && captchaInput.trim().toUpperCase() !== captchaCode) {
        refreshCaptcha();
      }
      return;
    }

    const trimmedUsername = username.trim();
    const trimmedIdentifier = identifier.trim();

    setLoading(true);
    try {
      await register(trimmedIdentifier, password, { full_name: trimmedUsername });
      const data = await login(trimmedIdentifier, password);

      if (data?.token && data?.user) {
        signIn(data.token, data.user);
      }

      setSubmitSuccess(true);
      setUsername('');
      setIdentifier('');
      setPassword('');
      setConfirmPassword('');
      setFieldErrors({});
      refreshCaptcha();
    } catch (err) {
      const msg = err?.response?.data?.error?.message;
      setSubmitError(msg || t('error.generic'));
      refreshCaptcha();
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="section-signup bg1-pattern p-t-85 p-b-85">
      <div className="container">
        <div className="signup-card">
          <div className="signup-card-header t-center">
            <span className="txt5">{t('signup.title')}</span>
            <p className="signup-card-subtitle">{t('signup.subtitle')}</p>
          </div>

          <form onSubmit={handleSubmit} className="signup-form" noValidate>
            <div className="signup-form-grid">
              {/* Tên đăng nhập */}
              <div className="signup-field">
                <label htmlFor="signup-username" className="signup-label">
                  {t('signup.username')}
                </label>
                <div className="wrap-input-signup bo2 bo-rad-10 bgwhite pos-relative txt10">
                  <input
                    id="signup-username"
                    className="bo-rad-10 sizefull txt10 p-l-20 p-r-40"
                    type="text"
                    name="username"
                    autoComplete="name"
                    placeholder={t('signup.usernamePlaceholder')}
                    value={username}
                    onChange={(e) => {
                      setUsername(e.target.value);
                      clearFieldError('username');
                    }}
                    disabled={loading}
                    aria-invalid={Boolean(fieldErrors.username)}
                  />
                  <i className="fa fa-user ab-r-m m-r-18" aria-hidden="true"></i>
                </div>
                {fieldErrors.username && (
                  <p className="signup-field-error" role="alert">
                    {fieldErrors.username}
                  </p>
                )}
              </div>

              {/* Email hoặc SĐT */}
              <div className="signup-field">
                <label htmlFor="signup-identifier" className="signup-label">
                  {t('signup.identifier')}
                </label>
                <div className="wrap-input-signup bo2 bo-rad-10 bgwhite pos-relative txt10">
                  <input
                    id="signup-identifier"
                    className="bo-rad-10 sizefull txt10 p-l-20 p-r-40"
                    type="text"
                    name="identifier"
                    autoComplete="email"
                    placeholder={t('signup.identifierPlaceholder')}
                    value={identifier}
                    onChange={(e) => {
                      setIdentifier(e.target.value);
                      clearFieldError('identifier');
                    }}
                    disabled={loading}
                    aria-invalid={Boolean(fieldErrors.identifier)}
                  />
                  <i className="fa fa-envelope ab-r-m m-r-18" aria-hidden="true"></i>
                </div>
                {fieldErrors.identifier && (
                  <p className="signup-field-error" role="alert">
                    {fieldErrors.identifier}
                  </p>
                )}
              </div>

              {/* Mật khẩu */}
              <div className="signup-field">
                <label htmlFor="signup-password" className="signup-label">
                  {t('customer.password')}
                </label>
                <div className="wrap-input-signup bo2 bo-rad-10 bgwhite pos-relative txt10">
                  <input
                    id="signup-password"
                    className="bo-rad-10 sizefull txt10 p-l-20 p-r-45"
                    type={showPassword ? 'text' : 'password'}
                    name="password"
                    autoComplete="new-password"
                    placeholder={t('signup.passwordPlaceholder')}
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      clearFieldError('password');
                    }}
                    disabled={loading}
                    aria-invalid={Boolean(fieldErrors.password)}
                  />
                  <button
                    type="button"
                    className="signup-eye-btn"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? t('signup.hidePassword') : t('signup.showPassword')}
                    tabIndex={-1}
                  >
                    <i className={`fa ${showPassword ? 'fa-eye-slash' : 'fa-eye'}`} aria-hidden="true" />
                  </button>
                </div>
                {fieldErrors.password && (
                  <p className="signup-field-error" role="alert">
                    {fieldErrors.password}
                  </p>
                )}
              </div>

              {/* Nhập lại mật khẩu */}
              <div className="signup-field">
                <label htmlFor="signup-confirm-password" className="signup-label">
                  {t('signup.confirmPassword')}
                </label>
                <div className="wrap-input-signup bo2 bo-rad-10 bgwhite pos-relative txt10">
                  <input
                    id="signup-confirm-password"
                    className="bo-rad-10 sizefull txt10 p-l-20 p-r-45"
                    type={showConfirmPassword ? 'text' : 'password'}
                    name="confirmPassword"
                    autoComplete="new-password"
                    placeholder={t('signup.confirmPasswordPlaceholder')}
                    value={confirmPassword}
                    onChange={(e) => {
                      setConfirmPassword(e.target.value);
                      clearFieldError('confirmPassword');
                    }}
                    disabled={loading}
                    aria-invalid={Boolean(fieldErrors.confirmPassword)}
                  />
                  <button
                    type="button"
                    className="signup-eye-btn"
                    onClick={() => setShowConfirmPassword((v) => !v)}
                    aria-label={
                      showConfirmPassword ? t('signup.hidePassword') : t('signup.showPassword')
                    }
                    tabIndex={-1}
                  >
                    <i
                      className={`fa ${showConfirmPassword ? 'fa-eye-slash' : 'fa-eye'}`}
                      aria-hidden="true"
                    />
                  </button>
                </div>
                {fieldErrors.confirmPassword && (
                  <p className="signup-field-error" role="alert">
                    {fieldErrors.confirmPassword}
                  </p>
                )}
              </div>
            </div>

            {/* Mã Captcha */}
            <div className="signup-captcha-row">
              <div className="signup-captcha-visual">
                <canvas
                  ref={canvasRef}
                  width={150}
                  height={46}
                  className="signup-captcha-canvas"
                  aria-label={t('signup.captchaImage')}
                />
                <button
                  type="button"
                  className="signup-captcha-refresh"
                  onClick={refreshCaptcha}
                  disabled={loading}
                  title={t('signup.refreshCaptcha')}
                  aria-label={t('signup.refreshCaptcha')}
                >
                  <i className="fa fa-refresh" aria-hidden="true" />
                </button>
              </div>

              <div className="signup-captcha-input-wrap">
                <div className="wrap-input-signup bo2 bo-rad-10 bgwhite pos-relative txt10">
                  <input
                    id="signup-captcha"
                    className="bo-rad-10 sizefull txt10 p-l-20 p-r-40"
                    type="text"
                    name="captcha"
                    autoComplete="off"
                    placeholder={t('signup.captchaPlaceholder')}
                    value={captchaInput}
                    onChange={(e) => {
                      setCaptchaInput(e.target.value);
                      clearFieldError('captcha');
                    }}
                    disabled={loading}
                    aria-invalid={Boolean(fieldErrors.captcha)}
                  />
                  <i className="fa fa-shield ab-r-m m-r-18" aria-hidden="true"></i>
                </div>
                {fieldErrors.captcha && (
                  <p className="signup-field-error" role="alert">
                    {fieldErrors.captcha}
                  </p>
                )}
              </div>
            </div>

            {submitError && (
              <p className="signup-alert signup-alert--error" role="alert">
                {submitError}
              </p>
            )}

            {submitSuccess && (
              <div className="signup-alert signup-alert--success" role="status">
                <span>{t('signup.success')}</span>{' '}
                <Link to="/profile" className="signup-profile-link">
                  {t('customer.profile')}
                </Link>
              </div>
            )}

            <div className="flex-c-m p-t-10">
              <button
                type="submit"
                className="btn3 flex-c-m size18 txt11 trans-0-4"
                disabled={loading}
              >
                {loading ? t('auth.registering') : t('signup.button')}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};

export default SignUpSection;
