// src/admin/pages/UsersPage.jsx
// Quản lý tài khoản hệ thống: đổi role, bật/tắt is_active (ADMIN only)

import { useState, useEffect, useCallback } from 'react';
import { getUsers, updateUser, getRoles } from '../services/employeesService.js';
import Spinner from '../components/Spinner.jsx';
import AlertBox from '../components/AlertBox.jsx';
import Pagination from '../components/Pagination.jsx';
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
  const [data,     setData]     = useState({ items: [], total: 0 });
  const [roles,    setRoles]    = useState([]);
  const [loading,  setLoading]  = useState(true);
  const [error,    setError]    = useState('');
  const [page,     setPage]     = useState(1);
  const [search,   setSearch]   = useState('');
  const [filterRole, setFRole]  = useState('');

  // Inline edit
  const [editing,  setEditing]  = useState(null); // { id, role_id, is_active }
  const [saving,   setSaving]   = useState(false);
  const [upError,  setUpError]  = useState('');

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

  return (
    <div>
      {error && <AlertBox type="error">{error}</AlertBox>}

      <div className="adm-alert adm-alert--warn adm-mb-4">
        <i className="fas fa-shield-alt" /> Trang này chỉ dành cho ADMIN. Thay đổi role ảnh hưởng ngay đến quyền truy cập.
      </div>

      <div className="adm-card">
        <div className="adm-card__header" style={{ flexWrap: 'wrap', gap: 10 }}>
          <span className="adm-card__title">Tài khoản hệ thống ({data.total ?? 0})</span>
          <div className="adm-flex" style={{ gap: 8, flexWrap: 'wrap', flex: 1, justifyContent: 'flex-end' }}>
            <input className="adm-input" style={{ maxWidth: 200 }} placeholder="Email hoặc tên..."
              value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
            <select className="adm-select" style={{ maxWidth: 160 }}
              value={filterRole} onChange={(e) => { setFRole(e.target.value); setPage(1); }}>
              <option value="">Tất cả vai trò</option>
              {roles.map((r) => (
                <option key={r.id} value={r.id}>{ROLE_VI[r.name] || r.name}</option>
              ))}
            </select>
          </div>
        </div>

        {upError && <div style={{ padding: '0 20px' }}><AlertBox type="error">{upError}</AlertBox></div>}

        {loading ? <Spinner /> : (
          <>
            <div className="adm-table-wrap">
              <table className="adm-table">
                <thead>
                  <tr>
                    <th>Email</th>
                    <th>Họ tên</th>
                    <th>Vai trò</th>
                    <th style={{ textAlign: 'center' }}>Trạng thái</th>
                    <th>Ngày tạo</th>
                    <th style={{ textAlign: 'right' }}>Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.length === 0 ? (
                    <tr><td colSpan={6} style={{ textAlign: 'center', padding: 32, color: 'var(--adm-text-muted)' }}>Không có tài khoản</td></tr>
                  ) : data.items.map((u) => {
                    const isEditing = editing?.id === u.id;
                    const isSelf    = me?.id === u.id;
                    return (
                      <tr key={u.id} style={isEditing ? { background: '#f0fdf4' } : undefined}>
                        <td>
                          <div style={{ fontWeight: 500 }}>{u.email}</div>
                          {isSelf && <div style={{ fontSize: 10, color: 'var(--adm-accent)' }}>← Bạn</div>}
                        </td>
                        <td>{u.full_name || '—'}</td>
                        <td>
                          {isEditing ? (
                            <select className="adm-select adm-btn--sm" style={{ width: 'auto' }}
                              value={editing.role_id}
                              onChange={(e) => setEditing({ ...editing, role_id: Number(e.target.value) })}
                              disabled={saving || isSelf}>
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
                            <label style={{ display: 'flex', alignItems: 'center', gap: 6, justifyContent: 'center', cursor: 'pointer' }}>
                              <input type="checkbox"
                                checked={editing.is_active}
                                onChange={(e) => setEditing({ ...editing, is_active: e.target.checked })}
                                disabled={saving || isSelf} />
                              <span style={{ fontSize: 12 }}>{editing.is_active ? 'Hoạt động' : 'Vô hiệu'}</span>
                            </label>
                          ) : (
                            <span className={`adm-badge ${u.is_active ? 'adm-badge--success' : 'adm-badge--muted'}`}>
                              {u.is_active ? 'Hoạt động' : 'Vô hiệu'}
                            </span>
                          )}
                        </td>
                        <td style={{ whiteSpace: 'nowrap' }}>{fmtDT(u.created_at)}</td>
                        <td style={{ textAlign: 'right' }}>
                          {isEditing ? (
                            <>
                              <button className="adm-btn adm-btn--primary adm-btn--sm" onClick={handleSave} disabled={saving}>
                                {saving ? '...' : 'Lưu'}
                              </button>{' '}
                              <button className="adm-btn adm-btn--outline adm-btn--sm" onClick={() => setEditing(null)} disabled={saving}>
                                Hủy
                              </button>
                            </>
                          ) : (
                            <button className="adm-btn adm-btn--outline adm-btn--sm" onClick={() => startEdit(u)} disabled={isSelf}>
                              <i className="fas fa-pen" /> Sửa
                            </button>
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
    </div>
  );
}
