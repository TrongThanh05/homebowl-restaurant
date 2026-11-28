// src/admin/pages/ProfilePage.jsx
// Hồ sơ cá nhân: thông tin tài khoản, đổi ngôn ngữ, đổi mật khẩu

import { useState } from 'react';
import { useAuth } from '../../context/useAuth.js';
import { useLanguage } from '../../i18n/languageContext.js';
import adminApi from '../services/adminApi.js';
import AlertBox from '../components/AlertBox.jsx';

const ROLE_VI = {
  ADMIN: 'Quản trị viên', MANAGER: 'Quản lý', WAITER: 'Phục vụ',
  CHEF: 'Bếp trưởng', CASHIER: 'Thu ngân', CUSTOMER: 'Khách hàng',
};

function getInitials(name) {
  if (!name) return '?';
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  return name.trim().charAt(0).toUpperCase();
}

export default function ProfilePage() {
  const { user }       = useAuth();
  const { lang, setLang } = useLanguage();

  // Change password form
  const [pwForm, setPwForm]     = useState({ current: '', next: '', confirm: '' });
  const [pwErrors, setPwErrors] = useState({});
  const [pwMsg, setPwMsg]       = useState('');
  const [pwErr, setPwErr]       = useState('');
  const [pwSaving, setPwSaving] = useState(false);

  function validatePw() {
    const e = {};
    if (!pwForm.current)       e.current = 'Nhập mật khẩu hiện tại';
    if (!pwForm.next)          e.next    = 'Nhập mật khẩu mới';
    if (pwForm.next.length < 6) e.next   = 'Tối thiểu 6 ký tự';
    if (pwForm.next !== pwForm.confirm) e.confirm = 'Xác nhận không khớp';
    setPwErrors(e);
    return !Object.keys(e).length;
  }

  async function handleChangePw(e) {
    e.preventDefault();
    if (!validatePw()) return;
    setPwSaving(true); setPwErr(''); setPwMsg('');
    try {
      await adminApi.post('/auth/change-password', {
        current_password: pwForm.current,
        new_password: pwForm.next,
      });
      setPwMsg('Đổi mật khẩu thành công!');
      setPwForm({ current: '', next: '', confirm: '' });
    } catch (err) {
      setPwErr(err.response?.data?.error?.message || err.message || 'Đổi mật khẩu thất bại');
    } finally { setPwSaving(false); }
  }

  return (
    <div>
      {/* Page header */}
      <div className="adm-page-header">
        <div className="adm-page-header__left">
          <h1 className="adm-page-title">Hồ sơ cá nhân</h1>
          <p className="adm-page-subtitle">Thông tin tài khoản, ngôn ngữ giao diện và bảo mật</p>
        </div>
      </div>

      <div className="adm-row" style={{ gap: 24, alignItems: 'flex-start' }}>
        {/* Left: profile card */}
        <div style={{ flex: '1 1 280px', minWidth: 240 }}>
          <div className="adm-card">
            <div className="adm-card__body" style={{ textAlign: 'center', padding: '32px 24px' }}>
              {/* Avatar */}
              <div style={{
                width: 80, height: 80, borderRadius: '50%',
                background: 'var(--adm-accent)', color: '#fff',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontSize: 28, fontWeight: 700, margin: '0 auto 16px',
                boxShadow: '0 4px 16px rgba(249,115,22,.3)',
              }}>
                {getInitials(user?.full_name || user?.email)}
              </div>
              <div style={{ fontWeight: 700, fontSize: 18, color: 'var(--adm-text)' }}>
                {user?.full_name || '—'}
              </div>
              <div style={{ color: 'var(--adm-text-muted)', fontSize: 13, marginBottom: 12 }}>
                {user?.email}
              </div>
              <span className="adm-badge adm-badge--accent" style={{ fontSize: 12 }}>
                {ROLE_VI[user?.roleName] || user?.roleName || '—'}
              </span>
            </div>

            {/* Account info */}
            <div style={{ borderTop: '1px solid var(--adm-border)', padding: '16px 20px' }}>
              {[
                { label: 'Vai trò', value: ROLE_VI[user?.roleName] || user?.roleName },
                { label: 'Email', value: user?.email },
                { label: 'ID', value: `#${user?.id}` },
              ].map(({ label, value }) => (
                <div key={label} style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0',
                  borderBottom: '1px solid var(--adm-border)', fontSize: 14 }}>
                  <span style={{ color: 'var(--adm-text-muted)' }}>{label}</span>
                  <span style={{ fontWeight: 500 }}>{value || '—'}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Language preference */}
          <div className="adm-card adm-mt-4">
            <div className="adm-card__header">
              <span className="adm-card__title">
                <i className="fas fa-language" style={{ marginRight: 8 }} />
                Ngôn ngữ giao diện
              </span>
            </div>
            <div className="adm-card__body">
              <div style={{ display: 'flex', gap: 10 }}>
                {[
                  { code: 'vi', label: '🇻🇳 Tiếng Việt' },
                  { code: 'en', label: '🇬🇧 English' },
                ].map(({ code, label }) => (
                  <button
                    key={code}
                    className={`adm-btn ${lang === code ? 'adm-btn--primary' : 'adm-btn--outline'}`}
                    style={{ flex: 1 }}
                    onClick={() => setLang(code)}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <p style={{ marginTop: 10, fontSize: 12, color: 'var(--adm-text-muted)' }}>
                Ngôn ngữ áp dụng ngay lập tức cho sidebar và nhãn giao diện.
              </p>
            </div>
          </div>
        </div>

        {/* Right: change password */}
        <div style={{ flex: '2 1 320px' }}>
          <div className="adm-card">
            <div className="adm-card__header">
              <span className="adm-card__title">
                <i className="fas fa-lock" style={{ marginRight: 8 }} />
                Đổi mật khẩu
              </span>
            </div>
            <div className="adm-card__body">
              {pwMsg && <AlertBox type="success">{pwMsg}</AlertBox>}
              {pwErr && <AlertBox type="error">{pwErr}</AlertBox>}

              <form onSubmit={handleChangePw} noValidate>
                <div className="adm-form-group">
                  <label className="adm-label">Mật khẩu hiện tại *</label>
                  <input
                    type="password"
                    className={`adm-input${pwErrors.current ? ' error' : ''}`}
                    value={pwForm.current}
                    onChange={(e) => setPwForm({ ...pwForm, current: e.target.value })}
                    disabled={pwSaving}
                    autoComplete="current-password"
                  />
                  {pwErrors.current && <div className="adm-error-msg">{pwErrors.current}</div>}
                </div>

                <div className="adm-row">
                  <div className="adm-col">
                    <div className="adm-form-group">
                      <label className="adm-label">Mật khẩu mới *</label>
                      <input
                        type="password"
                        className={`adm-input${pwErrors.next ? ' error' : ''}`}
                        value={pwForm.next}
                        onChange={(e) => setPwForm({ ...pwForm, next: e.target.value })}
                        disabled={pwSaving}
                        autoComplete="new-password"
                        placeholder="Tối thiểu 6 ký tự"
                      />
                      {pwErrors.next && <div className="adm-error-msg">{pwErrors.next}</div>}
                    </div>
                  </div>
                  <div className="adm-col">
                    <div className="adm-form-group">
                      <label className="adm-label">Xác nhận mật khẩu mới *</label>
                      <input
                        type="password"
                        className={`adm-input${pwErrors.confirm ? ' error' : ''}`}
                        value={pwForm.confirm}
                        onChange={(e) => setPwForm({ ...pwForm, confirm: e.target.value })}
                        disabled={pwSaving}
                        autoComplete="new-password"
                      />
                      {pwErrors.confirm && <div className="adm-error-msg">{pwErrors.confirm}</div>}
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 8 }}>
                  <button type="submit" className="adm-btn adm-btn--primary" disabled={pwSaving}>
                    {pwSaving
                      ? <><i className="fas fa-spinner fa-spin" style={{ marginRight: 6 }} />Đang lưu...</>
                      : <><i className="fas fa-key" style={{ marginRight: 6 }} />Đổi mật khẩu</>
                    }
                  </button>
                </div>
              </form>

              <div className="adm-alert adm-alert--info" style={{ marginTop: 20 }}>
                <i className="fas fa-info-circle" style={{ marginTop: 2 }} />
                <span style={{ fontSize: 13 }}>
                  Nếu endpoint <code>/api/auth/change-password</code> chưa được backend hỗ trợ,
                  thao tác này sẽ trả về lỗi 404. Liên hệ quản trị viên hệ thống để bật tính năng này.
                </span>
              </div>
            </div>
          </div>

          {/* Security tips */}
          <div className="adm-card adm-mt-4">
            <div className="adm-card__header">
              <span className="adm-card__title">
                <i className="fas fa-shield-alt" style={{ marginRight: 8 }} />
                Bảo mật tài khoản
              </span>
            </div>
            <div className="adm-card__body">
              <ul style={{ margin: 0, padding: '0 0 0 20px', color: 'var(--adm-text-muted)', fontSize: 14, lineHeight: 1.8 }}>
                <li>Sử dụng mật khẩu có ít nhất 8 ký tự, kết hợp chữ hoa, số và ký tự đặc biệt.</li>
                <li>Không chia sẻ thông tin đăng nhập với người khác.</li>
                <li>Đăng xuất khỏi tài khoản khi dùng thiết bị công cộng.</li>
                <li>Thay đổi mật khẩu định kỳ ít nhất mỗi 3 tháng.</li>
              </ul>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
