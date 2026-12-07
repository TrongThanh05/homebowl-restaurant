// src/admin/pages/UsersPage.jsx
// Quản lý tài khoản hệ thống: đổi role, bật/tắt is_active (ADMIN only)

import { useState, useEffect, useCallback } from 'react';
import { getUsers, updateUser, resetUserPassword, getRoles } from '../services/employeesService.js';
import Spinner from '../components/Spinner.jsx';
import AlertBox from '../components/AlertBox.jsx';
import Pagination from '../components/Pagination.jsx';
import ConfirmModal from '../components/ConfirmModal.jsx';
import { useAuth } from '../../context/useAuth.js';

const ROLE_BADGE = {
  ADMIN:    'adm-badge--danger',
  MANAGER:  'adm-badge--warn',
  WAITER:   'adm-badge--info',
  CHEF:     'adm-badge--accent',
  CASHIER:  'adm-badge--success',
  CUSTOMER: 'adm-badge--muted',
};

const ROLE_VI = {
  ADMIN: 'Quản trị', MANAGER: 'Quản lý', WAITER: 'Phục vụ',
  CHEF: 'Bếp', CASHIER: 'Thu ngân', CUSTOMER: 'Khách hàng',
};

function fmtDT(s) {
  if (!s) return '—';
  return new Date(s).toLocaleDateString('vi-VN');
}

export default function UsersPage() {
  const { user: me } = useAuth();
  const [data,       setData]     = useState({ items: [], total: 0 });
  const [roles,      setRoles]    = useState([]);
  const [loading,    setLoading]  = useState(true);
  const [error,      setError]    = useState('');
  const [page,       setPage]     = useState(1);
  const [search,     setSearch]   = useState('');
  const [filterRole, setFRole]    = useState('');

  // Inline edit
  const [editing,  setEditing]  = useState(null); // { id, role_id, is_active }
  const [saving,   setSaving]   = useState(false);
  const [upError,  setUpError]  = useState('');

  // Reset password
  const [resetTarget, setResetTarget] = useState(null);
  const [resetting, setResetting] = useState(false);
  const [tempPwResult, setTempPwResult] = useState(null);

  const pageSize = 20;

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const [res, rols] = await Promise.all([
        getUsers({ page, pageSize, ...(search ? { search } : {}), ...(filterRole ? { roleId: filterRole } : {}) }),
        roles.length ? Promise.resolve(roles) : getRoles(),
      ]);
      setData(res);
      if (!roles.length) setRoles(rols);
    } catch (e) { setError(e.response?.data?.error?.message || e.message); }
    finally { setLoading(false); }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, search, filterRole]);

  useEffect(() => { load(); }, [load]);

  function startEdit(u) {
    setEditing({ id: u.id, role_id: u.role_id, is_active: u.is_active });
    setUpError('');
  }

  async function handleSave() {
    setSaving(true); setUpError('');
    try {
      await updateUser(editing.id, { role_id: editing.role_id, is_active: editing.is_active });
      setEditing(null); load();
    } catch (e) { setUpError(e.response?.data?.error?.message || e.message); }
    finally { setSaving(false); }
  }

  async function handleConfirmResetPassword() {
    if (!resetTarget) return;
    setResetting(true); setUpError('');
    try {
      const res = await resetUserPassword(resetTarget.id);
      setTempPwResult(res);
      setResetTarget(null);
    } catch (e) {
      setUpError(e.response?.data?.error?.message || e.message);
      setResetTarget(null);
    } finally {
      setResetting(false);
    }
  }

  return (
    <div>
      {/* Page header */}
      <div className="adm-page-header">
        <div className="adm-page-header__left">
          <h1 className="adm-page-title">Tài khoản</h1>
          <p className="adm-page-subtitle">Phân quyền và kiểm soát trạng thái tài khoản hệ thống</p>
        </div>
      </div>

      {error && <AlertBox type="error">{error}</AlertBox>}

      {tempPwResult && (
        <AlertBox type="success">
          <div>
            Đã đặt lại mật khẩu tạm cho <strong>{tempPwResult.email}</strong>:{' '}
            <code style={{ padding: '2px 6px', background: 'rgba(0,0,0,0.08)', borderRadius: 4 }}>
              {tempPwResult.temporary_password}
            </code>
            <span className="adm-text-muted" style={{ marginLeft: 8 }}>
              (Người dùng sẽ phải đổi mật khẩu ở lần đăng nhập tiếp theo)
            </span>
          </div>
        </AlertBox>
      )}

      <div className="adm-alert adm-alert--warn adm-mb-4">
        <i className="fas fa-shield-alt" style={{ marginTop: 2 }} />
        <span>Trang này chỉ dành cho ADMIN. Thay đổi vai trò sẽ ảnh hưởng ngay đến quyền truy cập của tài khoản.</span>
      </div>

      <div className="adm-card">
        <div className="adm-card__header" style={{ flexWrap: 'wrap', gap: 10 }}>
          <span className="adm-card__title">
            Tài khoản hệ thống <span className="adm-text-muted" style={{ fontWeight: 400 }}>({data.total ?? 0})</span>
          </span>
          <div className="adm-flex" style={{ gap: 8, flexWrap: 'wrap' }}>
            <div className="adm-search-wrap">
              <i className="fas fa-search adm-search-icon" />
              <input
                className="adm-input adm-input--search"
                placeholder="Email hoặc tên..."
                value={search}
                onChange={(e) => { setSearch(e.target.value); setPage(1); }}
              />
            </div>
            <select
              className="adm-select"
              style={{ maxWidth: 160 }}
              value={filterRole}
              onChange={(e) => { setFRole(e.target.value); setPage(1); }}
            >
              <option value="">Tất cả vai trò</option>
              {roles.map((r) => (
                <option key={r.id} value={r.id}>{ROLE_VI[r.name] || r.name}</option>
              ))}
            </select>
          </div>
        </div>

        {upError && <div style={{ padding: '12px 20px 0' }}><AlertBox type="error">{upError}</AlertBox></div>}

        {loading ? <Spinner /> : (
          <>
            <div className="adm-table-wrap">
              <table className="adm-table">
                <thead>
                  <tr>
                    <th>Tài khoản</th>
                    <th>Họ tên</th>
                    <th>Vai trò</th>
                    <th style={{ textAlign: 'center' }}>Trạng thái</th>
                    <th>Ngày tạo</th>
                    <th style={{ textAlign: 'right' }}>Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.length === 0 ? (
                    <tr><td colSpan={6} style={{ textAlign: 'center', padding: 40, color: 'var(--adm-text-muted)' }}>
                      <i className="fas fa-user-lock" style={{ fontSize: 24, marginBottom: 8, display: 'block', opacity: .4 }} />
                      Không có tài khoản nào
                    </td></tr>
                  ) : data.items.map((u) => {
                    const isEditing = editing?.id === u.id;
                    const isSelf    = me?.id === u.id;
                    return (
                      <tr key={u.id} className={isEditing ? 'adm-row-editing' : undefined}>
                        <td>
                          <div className="adm-avatar-chip">
                            <div className="adm-avatar adm-avatar--sm">
                              {(u.full_name || u.email || '?').charAt(0).toUpperCase()}
                            </div>
                            <div>
                              <div style={{ fontWeight: 500 }}>
                                {u.email}
                                {isSelf && (
                                  <span className="adm-badge adm-badge--accent" style={{ marginLeft: 8, fontSize: 10, padding: '1px 7px' }}>
                                    Bạn
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td>{u.full_name || <span className="adm-text-muted">—</span>}</td>
                        <td>
                          {isEditing ? (
                            <select
                              className="adm-select adm-btn--sm"
                              style={{ width: 'auto', minWidth: 120 }}
                              value={editing.role_id}
                              onChange={(e) => setEditing({ ...editing, role_id: Number(e.target.value) })}
                              disabled={saving || isSelf}
                            >
                              {roles.map((r) => (
                                <option key={r.id} value={r.id}>{ROLE_VI[r.name] || r.name}</option>
                              ))}
                            </select>
                          ) : (
                            <span className={`adm-badge ${ROLE_BADGE[u.role_name] || 'adm-badge--muted'}`}>
                              {ROLE_VI[u.role_name] || u.role_name}
                            </span>
                          )}
                        </td>
                        <td style={{ textAlign: 'center' }}>
                          {isEditing ? (
                            <label className="adm-toggle-label" style={{ justifyContent: 'center' }}>
                              <div
                                className={`adm-toggle${editing.is_active ? ' adm-toggle--on' : ''}`}
                                onClick={() => !saving && !isSelf && setEditing({ ...editing, is_active: !editing.is_active })}
                                role="switch"
                                aria-checked={editing.is_active}
                                tabIndex={0}
                                onKeyDown={(e) => e.key === ' ' && !saving && !isSelf && setEditing({ ...editing, is_active: !editing.is_active })}
                              >
                                <div className="adm-toggle__thumb" />
                              </div>
                              <span style={{ fontSize: 12, fontWeight: 500 }}>
                                {editing.is_active ? 'Hoạt động' : 'Vô hiệu'}
                              </span>
                            </label>
                          ) : (
                            <span className={`adm-badge ${u.is_active ? 'adm-badge--success' : 'adm-badge--muted'}`}>
                              {u.is_active ? 'Hoạt động' : 'Vô hiệu'}
                            </span>
                          )}
                        </td>
                        <td className="adm-nowrap">{fmtDT(u.created_at)}</td>
                        <td style={{ textAlign: 'right' }}>
                          {isEditing ? (
                            <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }}>
                              <button className="adm-btn adm-btn--primary adm-btn--sm" onClick={handleSave} disabled={saving}>
                                {saving ? '...' : 'Lưu'}
                              </button>
                              <button className="adm-btn adm-btn--outline adm-btn--sm" onClick={() => setEditing(null)} disabled={saving}>
                                Hủy
                              </button>
                            </div>
                          ) : (
                            <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }}>
                              <button className="adm-btn adm-btn--outline adm-btn--sm" onClick={() => startEdit(u)} disabled={isSelf}>
                                <i className="fas fa-pen" /> Sửa
                              </button>
                              <button
                                className="adm-btn adm-btn--outline adm-btn--sm"
                                onClick={() => setResetTarget(u)}
                                disabled={isSelf}
                                title="Đặt lại mật khẩu tạm"
                              >
                                <i className="fas fa-key" /> Đặt lại MK
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <Pagination page={page} total={data.total ?? 0} pageSize={pageSize} onChange={setPage} />
          </>
        )}
      </div>

      <ConfirmModal
        open={Boolean(resetTarget)}
        title="Đặt lại mật khẩu"
        message={resetTarget ? `Sinh mật khẩu tạm mới cho tài khoản ${resetTarget.email}? Người dùng sẽ phải đổi mật khẩu khi đăng nhập lại.` : ''}
        confirmLabel="Đặt lại mật khẩu"
        loading={resetting}
        onConfirm={handleConfirmResetPassword}
        onCancel={() => !resetting && setResetTarget(null)}
      />
    </div>
  );
}
