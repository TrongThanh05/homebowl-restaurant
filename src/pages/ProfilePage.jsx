// src/pages/ProfilePage.jsx
// Trang thông tin cá nhân khách hàng
// - Hiển thị: full_name, phone, email (contact), account_email (read-only), avatar, ngày tạo
// - Cho phép sửa: full_name, phone
// - Avatar: chọn file → xem trước → lưu riêng

import { useState, useEffect, useRef, useCallback } from 'react';
import { useLanguage } from '../i18n/languageContext';
import { useAuth } from '../context/useAuth';
import {
  getCustomerProfile,
  updateCustomerProfile,
  uploadCustomerAvatar,
} from '../services/customerService';
import { getImage } from '../utils/images';
const DEFAULT_AVATAR = '/images/default-avatar.svg';
const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_BYTES = 2 * 1024 * 1024;

function StatusBadge({ text, type }) {
  const cls =
    {
      success: 'cust-badge--success',
      error: 'cust-badge--error',
    }[type] || '';
  return <span className={`cust-badge ${cls}`}>{text}</span>;
}

export default function ProfilePage() {
  const { t } = useLanguage();
  const { updateUser } = useAuth();

  // Profile state
  const [profile, setProfile] = useState(null);
  const [loadErr, setLoadErr] = useState('');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveStatus, setSaveStatus] = useState(null); // 'saved' | { type:'error', msg } | null

  // Avatar state
  const [avatarSrc, setAvatarSrc] = useState(DEFAULT_AVATAR);
  const [previewSrc, setPreviewSrc] = useState(null);
  const [pendingFile, setPendingFile] = useState(null);
  const [avatarErr, setAvatarErr] = useState('');
  const [uploading, setUploading] = useState(false);
  const [avatarStatus, setAvatarStatus] = useState(null);
  const fileInputRef = useRef(null);

  useEffect(() => {
    getCustomerProfile()
      .then((data) => {
        setProfile(data);
        setFullName(data.full_name || '');
        setPhone(data.phone || '');
        setAvatarSrc(data.avatar || DEFAULT_AVATAR);
      })
      .catch(() => setLoadErr(t('error.generic')));
  }, [t]);

  useEffect(() => {
    return () => {
      if (previewSrc) URL.revokeObjectURL(previewSrc);
    };
  }, [previewSrc]);

  const handleFileSelect = useCallback(
    (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      setAvatarErr('');
      setAvatarStatus(null);
      if (!ALLOWED_TYPES.includes(file.type)) {
        setAvatarErr(t('profile.avatarHint'));
        e.target.value = '';
        return;
      }
      if (file.size > MAX_BYTES) {
        setAvatarErr(t('profile.avatarHint'));
        e.target.value = '';
        return;
      }
      if (previewSrc) URL.revokeObjectURL(previewSrc);
      setPreviewSrc(URL.createObjectURL(file));
      setPendingFile(file);
      e.target.value = '';
    },
    [previewSrc, t],
  );

  const handleCancelPreview = useCallback(() => {
    if (previewSrc) URL.revokeObjectURL(previewSrc);
    setPreviewSrc(null);
    setPendingFile(null);
    setAvatarErr('');
  }, [previewSrc]);

  const handleAvatarUpload = useCallback(async () => {
    if (!pendingFile) return;
    setUploading(true);
    setAvatarErr('');
    try {
      const result = await uploadCustomerAvatar(pendingFile);
      const newUrl = result.avatarUrl;
      setAvatarSrc(newUrl);
      updateUser({ avatar: newUrl });
      if (previewSrc) URL.revokeObjectURL(previewSrc);
      setPreviewSrc(null);
      setPendingFile(null);
      setAvatarStatus('saved');
      setTimeout(() => setAvatarStatus(null), 3000);
    } catch (err) {
      const msg = err.response?.data?.error?.message;
      setAvatarErr(msg || t('error.generic'));
    } finally {
      setUploading(false);
    }
  }, [pendingFile, previewSrc, t, updateUser]);

  const handleSaveProfile = useCallback(
    async (e) => {
      e.preventDefault();
      setSaving(true);
      setSaveStatus(null);
      try {
        const updated = await updateCustomerProfile({
          full_name: fullName,
          phone,
        });
        setProfile(updated);
        updateUser({ full_name: updated.full_name });
        setSaveStatus('saved');
        setTimeout(() => setSaveStatus(null), 3000);
      } catch (err) {
        const msg = err.response?.data?.error?.message;
        setSaveStatus({ type: 'error', msg: msg || t('error.generic') });
      } finally {
        setSaving(false);
      }
    },
    [fullName, phone, t, updateUser],
  );

  /* ── Loading / Error states ── */
  if (loadErr) {
    return (
      <div className="profile-page">
        <section
          className="bg-title-page flex-c-m p-t-160 p-b-80 p-l-15 p-r-15"
          style={{
            backgroundImage: `url(${getImage('bg-title-page-01.jpg')})`,
          }}
        >
          <h2 className="tit6 t-center">{t('profile.title')}</h2>
        </section>
        <div className="container p-t-50 p-b-80">
          <p className="cust-error-msg" role="alert">
            {loadErr}
          </p>
        </div>
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="profile-page">
        <section
          className="bg-title-page flex-c-m p-t-160 p-b-80 p-l-15 p-r-15"
          style={{
            backgroundImage: `url(${getImage('bg-title-page-01.jpg')})`,
          }}
        >
          <h2 className="tit6 t-center">{t('profile.title')}</h2>
        </section>
        <div className="container p-t-50 p-b-80 flex-c-m">
          <p className="cust-loading">{t('common.loading')}</p>
        </div>
      </div>
    );
  }

  const displayAvatar = previewSrc || avatarSrc;

  return (
    <div className="profile-page">
      {/* Title Page */}
      <section
        className="bg-title-page flex-c-m p-t-160 p-b-80 p-l-15 p-r-15"
        style={{ backgroundImage: `url(${getImage('bg-title-page-01.jpg')})` }}
      >
        <h2 className="tit6 t-center">{t('profile.title')}</h2>
      </section>

      {/* ── Main content ──────────────────────────────────── */}
      <div className="container p-t-60 p-b-80">
        <div className="profile-page__inner">
          {/* ── LEFT: Avatar card ─────────────────────────── */}
          <aside
            className="profile-avatar-card"
            aria-label={t('profile.avatar')}
          >
            <div className="profile-avatar-ring">
              <img
                src={displayAvatar}
                alt={profile.full_name || profile.account_email}
                className="profile-avatar-img"
                onError={(e) => {
                  e.currentTarget.src = DEFAULT_AVATAR;
                }}
              />
              {previewSrc && (
                <span
                  className="profile-avatar-preview-badge"
                  aria-label={t('profile.preview')}
                >
                  <i className="fa fa-eye" />
                </span>
              )}
            </div>

            <div className="profile-avatar-name txt11">
              {profile.full_name || profile.account_email}
            </div>

            {/* Member since */}
            <div className="profile-avatar-since">
              <i className="fa fa-clock-o m-r-6" aria-hidden="true" />
              {profile.created_at
                ? new Date(profile.created_at).toLocaleDateString('vi-VN')
                : '—'}
            </div>

            {/* Change avatar controls */}
            <div className="profile-avatar-controls">
              <button
                type="button"
                className="btn3 txt11 trans-0-4 profile-avatar-choose-btn"
                onClick={() => fileInputRef.current?.click()}
                disabled={uploading}
              >
                <i className="fa fa-camera m-r-8" aria-hidden="true" />
                {t('profile.changeAvatar')}
              </button>
              <p className="profile-avatar-hint">{t('profile.avatarHint')}</p>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleFileSelect}
                className="cust-file-input-hidden"
                aria-label={t('profile.changeAvatar')}
              />

              {avatarErr && (
                <p className="cust-error-msg" role="alert">
                  {avatarErr}
                </p>
              )}

              {previewSrc && (
                <div className="profile-avatar-action-row">
                  <button
                    type="button"
                    className="btn3 txt11 trans-0-4"
                    onClick={handleAvatarUpload}
                    disabled={uploading}
                    style={{ padding: '9px 18px', fontSize: 13 }}
                  >
                    {uploading ? t('common.loading') : t('profile.saveChanges')}
                  </button>
                  <button
                    type="button"
                    className="cust-avatar-cancel-btn"
                    onClick={handleCancelPreview}
                    disabled={uploading}
                  >
                    {t('common.close')}
                  </button>
                </div>
              )}

              {avatarStatus === 'saved' && (
                <StatusBadge type="success" text={t('profile.avatarSaved')} />
              )}
            </div>
          </aside>

          {/* ── RIGHT: Profile form ───────────────────────── */}
          <section className="profile-form-card">
            <h2 className="profile-form-heading">{t('profile.title')}</h2>

            <form onSubmit={handleSaveProfile} noValidate>
              {/* Họ tên — editable */}
              <div className="profile-field">
                <label htmlFor="pf-fullname" className="profile-field__label">
                  {t('profile.fullName')}
                </label>
                <input
                  id="pf-fullname"
                  type="text"
                  className="profile-field__input"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  maxLength={150}
                  autoComplete="name"
                  disabled={saving}
                  placeholder={t('profile.fullName')}
                />
              </div>

              {/* Số điện thoại — editable */}
              <div className="profile-field">
                <label htmlFor="pf-phone" className="profile-field__label">
                  {t('profile.phone')}
                </label>
                <input
                  id="pf-phone"
                  type="tel"
                  className="profile-field__input"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  maxLength={20}
                  autoComplete="tel"
                  disabled={saving}
                  placeholder={t('profile.phone')}
                />
              </div>

              {/* Email liên hệ — read-only */}
              <div className="profile-field">
                <label className="profile-field__label">
                  {t('profile.email')}
                  <span className="profile-readonly-tag">
                    {t('profile.readOnly')}
                  </span>
                </label>
                <input
                  type="email"
                  className="profile-field__input profile-field__input--ro"
                  value={profile.email || ''}
                  readOnly
                  tabIndex={-1}
                  aria-readonly="true"
                />
              </div>

              {/* Email tài khoản — read-only */}
              <div className="profile-field">
                <label className="profile-field__label">
                  {t('profile.accountEmail')}
                  <span className="profile-readonly-tag">
                    {t('profile.readOnly')}
                  </span>
                </label>
                <input
                  type="email"
                  className="profile-field__input profile-field__input--ro"
                  value={profile.account_email || ''}
                  readOnly
                  tabIndex={-1}
                  aria-readonly="true"
                />
              </div>

              {/* Nút lưu + trạng thái */}
              <div className="profile-form-actions">
                <button
                  type="submit"
                  className="btn3 flex-c-m size13 txt11 trans-0-4"
                  disabled={saving}
                >
                  {saving ? t('common.loading') : t('profile.saveChanges')}
                </button>

                {saveStatus === 'saved' && (
                  <StatusBadge type="success" text={t('profile.saved')} />
                )}
                {saveStatus?.type === 'error' && (
                  <StatusBadge type="error" text={saveStatus.msg} />
                )}
              </div>
            </form>
          </section>
        </div>
      </div>
    </div>
  );
}
