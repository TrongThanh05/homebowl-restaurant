// src/admin/pages/EmployeesPage.jsx
// Quản lý nhân viên: danh sách, thêm, sửa, vô hiệu hóa

import { useState, useEffect, useCallback } from 'react';
import { getEmployees, createEmployee, updateEmployee, deactivateEmployee } from '../services/employeesService.js';
import Spinner from '../components/Spinner.jsx';
import AlertBox from '../components/AlertBox.jsx';
import ConfirmModal from '../components/ConfirmModal.jsx';
import Pagination from '../components/Pagination.jsx';

const POSITION_OPTS = ['Quản lý', 'Bếp trưởng', 'Bếp phó', 'Phục vụ', 'Thu ngân', 'Khác'];

const EMPTY_FORM = {
  email: '', password: '', full_name: '', phone: '', position: '', hired_date: '',
};

function fmtDate(s) {
  if (!s) return '—';
  return new Date(s).toLocaleDateString('vi-VN');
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
    });
    setFErrors({}); setFError(''); setModal('form');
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
        const patch = { full_name: form.full_name.trim(), phone: form.phone.trim() || null, position: form.position.trim() || null };
        if (form.hired_date) patch.hired_date = form.hired_date;
        await updateEmployee(editing.id, patch);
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
      {error && <AlertBox type="error">{error}</AlertBox>}

      <div className="adm-card">
        <div className="adm-card__header" style={{ flexWrap: 'wrap', gap: 10 }}>
          <span className="adm-card__title">Nhân viên ({data.meta?.total ?? 0})</span>
          <div className="adm-flex" style={{ gap: 8, flexWrap: 'wrap', flex: 1, justifyContent: 'flex-end' }}>
            <input className="adm-input" style={{ maxWidth: 200 }} placeholder="Tìm tên, chức vụ..."
              value={search} onChange={(e) => setSearch(e.target.value)} />
            <label className="adm-flex" style={{ gap: 6, fontSize: 13, cursor: 'pointer', userSelect: 'none' }}>
              <input type="checkbox" checked={showActive} onChange={(e) => setShowActive(e.target.checked)} />
              Chỉ đang hoạt động
            </label>
            <button className="adm-btn adm-btn--primary" onClick={openCreate}>
              <i className="fas fa-user-plus" /> Thêm nhân viên
            </button>
          </div>
        </div>

        {loading ? <Spinner /> : (
          <>
            <div className="adm-table-wrap">
              <table className="adm-table">
                <thead>
                  <tr>
                    <th>Họ tên</th>
                    <th>Điện thoại</th>
                    <th>Chức vụ</th>
                    <th>Ngày vào làm</th>
                    <th style={{ textAlign: 'center' }}>Trạng thái</th>
                    <th style={{ textAlign: 'right' }}>Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {items.length === 0 ? (
                    <tr><td colSpan={6} style={{ textAlign: 'center', padding: 32, color: 'var(--adm-text-muted)' }}>Không có nhân viên nào</td></tr>
                  ) : items.map((emp) => (
                    <tr key={emp.id}>
                      <td style={{ fontWeight: 600 }}>{emp.full_name}</td>
                      <td>{emp.phone || '—'}</td>
                      <td>{emp.position || '—'}</td>
                      <td>{fmtDate(emp.hired_date)}</td>
                      <td style={{ textAlign: 'center' }}>
                        <span className={`adm-badge ${emp.is_active !== false ? 'adm-badge--success' : 'adm-badge--muted'}`}>
                          {emp.is_active !== false ? 'Hoạt động' : 'Vô hiệu'}
                        </span>
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        <button className="adm-btn adm-btn--outline adm-btn--sm adm-btn--icon" title="Sửa" onClick={() => openEdit(emp)}>
                          <i className="fas fa-pen" />
                        </button>{' '}
                        {emp.is_active !== false && (
                          <button className="adm-btn adm-btn--danger adm-btn--sm adm-btn--icon" title="Vô hiệu hóa"
                            onClick={() => { setDelTarget(emp); setModal('deactivate'); }}>
                            <i className="fas fa-user-slash" />
                          </button>
                        )}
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
              <span className="adm-modal__title">{editing ? `Sửa: ${editing.full_name}` : 'Thêm nhân viên'}</span>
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
                        value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} disabled={saving} />
                      {fErrors.email && <div className="adm-error-msg">{fErrors.email}</div>}
                    </div>
                  </div>
                  <div className="adm-col">
                    <div className="adm-form-group">
                      <label className="adm-label">Mật khẩu *</label>
                      <input type="password" className={`adm-input${fErrors.password ? ' error' : ''}`}
                        value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} disabled={saving} />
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
                      value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} disabled={saving} />
                    {fErrors.full_name && <div className="adm-error-msg">{fErrors.full_name}</div>}
                  </div>
                </div>
                <div className="adm-col">
                  <div className="adm-form-group">
                    <label className="adm-label">Điện thoại</label>
                    <input className="adm-input" value={form.phone}
                      onChange={(e) => setForm({ ...form, phone: e.target.value })} disabled={saving} />
                  </div>
                </div>
              </div>

              <div className="adm-row">
                <div className="adm-col">
                  <div className="adm-form-group">
                    <label className="adm-label">Chức vụ</label>
                    <input list="position-opts" className="adm-input" value={form.position}
                      onChange={(e) => setForm({ ...form, position: e.target.value })} disabled={saving} />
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
            </div>
            <div className="adm-modal__footer">
              <button className="adm-btn adm-btn--outline" onClick={() => setModal(null)} disabled={saving}>Hủy</button>
              <button className="adm-btn adm-btn--primary" onClick={handleSave} disabled={saving}>
                {saving ? 'Đang lưu...' : (editing ? 'Lưu thay đổi' : 'Thêm nhân viên')}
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
