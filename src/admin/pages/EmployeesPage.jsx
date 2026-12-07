// src/admin/pages/EmployeesPage.jsx
// Quản lý nhân viên: danh sách, thêm, sửa, vô hiệu hóa

import { useState, useEffect, useCallback } from 'react';
import { getEmployees, createEmployee, updateEmployee, deactivateEmployee } from '../services/employeesService.js';
import adminApi from '../services/adminApi.js';
import Spinner from '../components/Spinner.jsx';
import AlertBox from '../components/AlertBox.jsx';
import ConfirmModal from '../components/ConfirmModal.jsx';
import Pagination from '../components/Pagination.jsx';
import ImageUploadField from '../components/ImageUploadField.jsx';

const POSITION_OPTS = ['Quản lý', 'Bếp trưởng', 'Bếp phó', 'Phục vụ', 'Thu ngân', 'Khác'];

const EMPTY_FORM = {
  email: '', password: '', full_name: '', phone: '', position: '', hired_date: '', avatar: '', en_position: '', en_description: '',
};

function fmtDate(s) {
  if (!s) return '—';
  return new Date(s).toLocaleDateString('vi-VN');
}

function getInitials(name) {
  if (!name) return '?';
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }
  return name.trim().charAt(0).toUpperCase();
}

export default function EmployeesPage() {
  const [data,       setData]       = useState({ items: [], meta: {} });
  const [loading,    setLoading]    = useState(true);
  const [error,      setError]      = useState('');
  const [page,       setPage]       = useState(1);
  const [search,     setSearch]     = useState('');
  const [showActive, setShowActive] = useState(true);

  const [modal,      setModal]      = useState(null);
  const [editing,    setEditing]    = useState(null);
  const [form,       setForm]       = useState(EMPTY_FORM);
  const [fErrors,    setFErrors]    = useState({});
  const [fError,     setFError]     = useState('');
  const [saving,     setSaving]     = useState(false);
  const [delTarget,  setDelTarget]  = useState(null);

  const pageSize = 15;

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const res = await getEmployees({ page, pageSize });
      // normalize – backend may return array or { items, meta }
      if (Array.isArray(res)) {
        setData({ items: res, meta: { total: res.length } });
      } else {
        setData(res);
      }
    } catch (e) { setError(e.response?.data?.error?.message || e.message); }
    finally { setLoading(false); }
  }, [page]);

  useEffect(() => { load(); }, [load]);

  const items = (data.items || []).filter((emp) => {
    const activeOk = showActive ? emp.is_active !== false : true;
    const searchOk = !search || `${emp.full_name} ${emp.phone || ''} ${emp.position || ''}`.toLowerCase().includes(search.toLowerCase());
    return activeOk && searchOk;
  });

  function openCreate() {
    setEditing(null); setForm(EMPTY_FORM); setFErrors({}); setFError(''); setModal('form');
  }
  function openEdit(emp) {
    setEditing(emp);
    setForm({
      email: '', password: '',
      full_name: emp.full_name, phone: emp.phone || '',
      position: emp.position || '',
      hired_date: emp.hired_date ? emp.hired_date.slice(0, 10) : '',
      avatar: emp.avatar || '',
      en_position: '',
      en_description: '',
    });
    setFErrors({}); setFError(''); setModal('form');
    adminApi.get(`/employees/${emp.id}/translations`).then((res) => {
      const en = (res.data?.data || []).find((t) => t.lang_code === 'en');
      if (en) {
        setForm((f) => ({ ...f, en_position: en.position || '', en_description: en.description || '' }));
      }
    }).catch(() => {});
  }

  function validate() {
    const e = {};
    if (!form.full_name.trim()) e.full_name = 'Họ tên là bắt buộc';
    if (!editing) {
      if (!form.email.trim())    e.email    = 'Email là bắt buộc';
      if (!form.password.trim()) e.password = 'Mật khẩu là bắt buộc';
      if (form.password && form.password.length < 6) e.password = 'Mật khẩu tối thiểu 6 ký tự';
    }
    setFErrors(e);
    return !Object.keys(e).length;
  }

  async function handleSave() {
    if (!validate()) return;
    setSaving(true); setFError('');
    try {
      if (editing) {
        const patch = {
          full_name: form.full_name.trim(),
          phone: form.phone.trim() || null,
          position: form.position.trim() || null,
          avatar: form.avatar?.trim() || null,
        };
        if (form.hired_date) patch.hired_date = form.hired_date;
        await updateEmployee(editing.id, patch);
        if (form.en_position.trim() || form.en_description.trim()) {
          await adminApi.patch(`/employees/${editing.id}/translations/en`, {
            position: form.en_position.trim() || null,
            description: form.en_description.trim() || null,
          });
        }
      } else {
        await createEmployee({
          email: form.email.trim(), password: form.password,
          full_name: form.full_name.trim(), phone: form.phone.trim() || null,
          position: form.position.trim() || null,
          hired_date: form.hired_date || null,
        });
      }
      setModal(null); load();
    } catch (e) { setFError(e.response?.data?.error?.message || e.message); }
    finally { setSaving(false); }
  }

  async function handleDeactivate() {
    setSaving(true);
    try { await deactivateEmployee(delTarget.id); setModal(null); load(); }
    catch (e) { setFError(e.response?.data?.error?.message || e.message); setSaving(false); }
  }

  return (
    <div>
      {/* Page header */}
      <div className="adm-page-header">
        <div className="adm-page-header__left">
          <h1 className="adm-page-title">Nhân viên</h1>
          <p className="adm-page-subtitle">Quản lý hồ sơ, chức vụ và trạng thái hoạt động của đội ngũ</p>
        </div>
        <div className="adm-page-header__actions">
          <button className="adm-btn adm-btn--primary" onClick={openCreate}>
            <i className="fas fa-user-plus" /> Thêm nhân viên
          </button>
        </div>
      </div>

      {error && <AlertBox type="error">{error}</AlertBox>}

      {/* Filter pills */}
      <div className="adm-filter-tabs adm-mb-4">
        <button
          className={`adm-filter-tab${showActive ? ' active' : ''}`}
          onClick={() => setShowActive(true)}
        >
          Đang hoạt động
        </button>
        <button
          className={`adm-filter-tab${!showActive ? ' active' : ''}`}
          onClick={() => setShowActive(false)}
        >
          Tất cả nhân viên
        </button>
      </div>

      <div className="adm-card">
        <div className="adm-card__header" style={{ flexWrap: 'wrap', gap: 10 }}>
          <span className="adm-card__title">
            Danh sách <span className="adm-text-muted" style={{ fontWeight: 400 }}>({items.length} / {data.meta?.total ?? 0})</span>
          </span>
          <div className="adm-search-wrap">
            <i className="fas fa-search adm-search-icon" />
            <input
              className="adm-input adm-input--search"
              placeholder="Tìm tên, SĐT, chức vụ..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>

        {loading ? <Spinner /> : (
          <>
            <div className="adm-table-wrap">
              <table className="adm-table">
                <thead>
                  <tr>
                    <th>Nhân viên</th>
                    <th>Điện thoại</th>
                    <th>Chức vụ</th>
                    <th>Ngày vào làm</th>
                    <th style={{ textAlign: 'center' }}>Trạng thái</th>
                    <th style={{ textAlign: 'right' }}>Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {items.length === 0 ? (
                    <tr><td colSpan={6} style={{ textAlign: 'center', padding: 40, color: 'var(--adm-text-muted)' }}>
                      <i className="fas fa-users" style={{ fontSize: 24, marginBottom: 8, display: 'block', opacity: .4 }} />
                      Không có nhân viên nào
                    </td></tr>
                  ) : items.map((emp) => (
                    <tr key={emp.id}>
                      <td>
                        <div className="adm-avatar-chip">
                          <div className="adm-avatar">{getInitials(emp.full_name)}</div>
                          <div>
                            <div className="adm-avatar-chip__name" style={{ color: 'var(--adm-text)' }}>{emp.full_name}</div>
                            {emp.email && <div className="adm-avatar-chip__sub">{emp.email}</div>}
                          </div>
                        </div>
                      </td>
                      <td>{emp.phone || <span className="adm-text-muted">—</span>}</td>
                      <td>
                        {emp.position
                          ? <span className="adm-badge adm-badge--accent">{emp.position}</span>
                          : <span className="adm-text-muted">—</span>
                        }
                      </td>
                      <td className="adm-nowrap">{fmtDate(emp.hired_date)}</td>
                      <td style={{ textAlign: 'center' }}>
                        <span className={`adm-badge ${emp.is_active !== false ? 'adm-badge--success' : 'adm-badge--muted'}`}>
                          {emp.is_active !== false ? 'Hoạt động' : 'Vô hiệu'}
                        </span>
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }}>
                          <button className="adm-btn adm-btn--outline adm-btn--sm adm-btn--icon" title="Sửa" onClick={() => openEdit(emp)}>
                            <i className="fas fa-pen" />
                          </button>
                          {emp.is_active !== false && (
                            <button
                              className="adm-btn adm-btn--danger adm-btn--sm adm-btn--icon"
                              title="Vô hiệu hóa"
                              onClick={() => { setDelTarget(emp); setModal('deactivate'); }}
                            >
                              <i className="fas fa-user-slash" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination page={page} total={data.meta?.total ?? 0} pageSize={pageSize} onChange={setPage} />
          </>
        )}
      </div>

      {/* Form modal */}
      {modal === 'form' && (
        <div className="adm-modal-backdrop">
          <div className="adm-modal" style={{ maxWidth: 500 }}>
            <div className="adm-modal__header">
              <span className="adm-modal__title">
                <i className={`fas ${editing ? 'fa-user-edit' : 'fa-user-plus'}`} style={{ marginRight: 8, color: 'var(--adm-accent)' }} />
                {editing ? `Sửa: ${editing.full_name}` : 'Thêm nhân viên'}
              </span>
              <button className="adm-modal__close" onClick={() => setModal(null)}>×</button>
            </div>
            <div className="adm-modal__body">
              {fError && <AlertBox type="error">{fError}</AlertBox>}

              {!editing && (
                <div className="adm-row">
                  <div className="adm-col">
                    <div className="adm-form-group">
                      <label className="adm-label">Email *</label>
                      <input type="email" className={`adm-input${fErrors.email ? ' error' : ''}`}
                        value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })}
                        disabled={saving} placeholder="nhanvien@homebowl.vn" />
                      {fErrors.email && <div className="adm-error-msg">{fErrors.email}</div>}
                    </div>
                  </div>
                  <div className="adm-col">
                    <div className="adm-form-group">
                      <label className="adm-label">Mật khẩu *</label>
                      <input type="password" className={`adm-input${fErrors.password ? ' error' : ''}`}
                        value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })}
                        disabled={saving} placeholder="Tối thiểu 6 ký tự" />
                      {fErrors.password && <div className="adm-error-msg">{fErrors.password}</div>}
                    </div>
                  </div>
                </div>
              )}

              <div className="adm-row">
                <div className="adm-col">
                  <div className="adm-form-group">
                    <label className="adm-label">Họ tên *</label>
                    <input className={`adm-input${fErrors.full_name ? ' error' : ''}`}
                      value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                      disabled={saving} placeholder="Nguyễn Văn A" />
                    {fErrors.full_name && <div className="adm-error-msg">{fErrors.full_name}</div>}
                  </div>
                </div>
                <div className="adm-col">
                  <div className="adm-form-group">
                    <label className="adm-label">Điện thoại</label>
                    <input className="adm-input" value={form.phone}
                      onChange={(e) => setForm({ ...form, phone: e.target.value })}
                      disabled={saving} placeholder="0901 234 567" />
                  </div>
                </div>
              </div>

              <div className="adm-row">
                <div className="adm-col">
                  <div className="adm-form-group">
                    <label className="adm-label">Chức vụ</label>
                    <input list="position-opts" className="adm-input" value={form.position}
                      onChange={(e) => setForm({ ...form, position: e.target.value })}
                      disabled={saving} placeholder="Phục vụ, Bếp trưởng..." />
                    <datalist id="position-opts">
                      {POSITION_OPTS.map((p) => <option key={p} value={p} />)}
                    </datalist>
                  </div>
                </div>
                <div className="adm-col">
                  <div className="adm-form-group">
                    <label className="adm-label">Ngày vào làm</label>
                    <input type="date" className="adm-input" value={form.hired_date}
                      onChange={(e) => setForm({ ...form, hired_date: e.target.value })} disabled={saving} />
                  </div>
                </div>
              </div>

              {editing && (
                <>
                  <ImageUploadField
                    label="Ảnh đại diện (Avatar)"
                    value={form.avatar}
                    onChange={(url) => setForm((f) => ({ ...f, avatar: url }))}
                    disabled={saving}
                  />
                  <div className="adm-row">
                    <div className="adm-col">
                      <div className="adm-form-group">
                        <label className="adm-label">Chức vụ (EN)</label>
                        <input className="adm-input" value={form.en_position}
                          onChange={(e) => setForm({ ...form, en_position: e.target.value })}
                          disabled={saving} placeholder="Head Chef, Waiter..." />
                      </div>
                    </div>
                    <div className="adm-col">
                      <div className="adm-form-group">
                        <label className="adm-label">Mô tả (EN)</label>
                        <input className="adm-input" value={form.en_description}
                          onChange={(e) => setForm({ ...form, en_description: e.target.value })}
                          disabled={saving} placeholder="Short bio in English..." />
                      </div>
                    </div>
                  </div>
                </>
              )}
            </div>
            <div className="adm-modal__footer">
              <button className="adm-btn adm-btn--outline" onClick={() => setModal(null)} disabled={saving}>Hủy</button>
              <button className="adm-btn adm-btn--primary" onClick={handleSave} disabled={saving}>
                {saving
                  ? <><i className="fas fa-spinner fa-spin" style={{ marginRight: 6 }} />Đang lưu...</>
                  : editing ? 'Lưu thay đổi' : 'Thêm nhân viên'
                }
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Deactivate confirm */}
      {modal === 'deactivate' && delTarget && (
        <ConfirmModal
          title="Vô hiệu hóa nhân viên"
          message={`Vô hiệu hóa tài khoản của "${delTarget.full_name}"? Nhân viên sẽ không thể đăng nhập.`}
          onConfirm={handleDeactivate}
          onCancel={() => setModal(null)}
          loading={saving}
        />
      )}
    </div>
  );
}
