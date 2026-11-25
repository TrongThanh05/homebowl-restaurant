// src/admin/pages/MenuCategoriesPage.jsx
// CRUD danh mục thực đơn

import { useState, useEffect, useCallback } from 'react';
import { getCategories, createCategory, updateCategory, deleteCategory } from '../services/menuService.js';
import Spinner from '../components/Spinner.jsx';
import AlertBox from '../components/AlertBox.jsx';
import ConfirmModal from '../components/ConfirmModal.jsx';

const EMPTY_FORM = { name: '', sort_order: '0' };

export default function MenuCategoriesPage() {
  const [cats,      setCats]      = useState([]);
  const [loading,   setLoading]   = useState(true);
  const [error,     setError]     = useState('');
  const [search,    setSearch]    = useState('');

  const [modal,     setModal]     = useState(null); // 'form' | 'delete'
  const [editing,   setEditing]   = useState(null);
  const [form,      setForm]      = useState(EMPTY_FORM);
  const [fErrors,   setFErrors]   = useState({});
  const [fError,    setFError]    = useState('');
  const [saving,    setSaving]    = useState(false);
  const [delTarget, setDelTarget] = useState(null);

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const data = await getCategories();
      setCats(Array.isArray(data) ? data : []);
    } catch (e) { setError(e.response?.data?.error?.message || e.message); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  const filtered = cats.filter((c) =>
    !search || c.name.toLowerCase().includes(search.toLowerCase())
  );

  function openCreate() {
    setEditing(null); setForm(EMPTY_FORM); setFErrors({}); setFError(''); setModal('form');
  }
  function openEdit(c) {
    setEditing(c); setForm({ name: c.name, sort_order: String(c.sort_order ?? 0) });
    setFErrors({}); setFError(''); setModal('form');
  }
  function openDelete(c) { setDelTarget(c); setModal('delete'); }

  function validate() {
    const e = {};
    if (!form.name.trim()) e.name = 'Tên danh mục là bắt buộc';
    setFErrors(e);
    return !Object.keys(e).length;
  }

  async function handleSave() {
    if (!validate()) return;
    setSaving(true); setFError('');
    try {
      if (editing) {
        await updateCategory(editing.id, { name: form.name.trim(), sort_order: Number(form.sort_order) });
      } else {
        await createCategory({ name: form.name.trim(), sort_order: Number(form.sort_order) });
      }
      setModal(null); load();
    } catch (e) { setFError(e.response?.data?.error?.message || e.message); }
    finally { setSaving(false); }
  }

  async function handleDelete() {
    setSaving(true);
    try { await deleteCategory(delTarget.id); setModal(null); load(); }
    catch (e) { setFError(e.response?.data?.error?.message || e.message); setSaving(false); }
  }

  return (
    <div>
      {error && <AlertBox type="error">{error}</AlertBox>}

      <div className="adm-card">
        <div className="adm-card__header">
          <span className="adm-card__title">Danh mục thực đơn ({filtered.length})</span>
          <div className="adm-flex" style={{ gap: 8 }}>
            <input className="adm-input" style={{ maxWidth: 200 }} placeholder="Tìm danh mục..."
              value={search} onChange={(e) => setSearch(e.target.value)} />
            <button className="adm-btn adm-btn--primary" onClick={openCreate}>
              <i className="fas fa-plus" /> Thêm danh mục
            </button>
          </div>
        </div>

        {loading ? <Spinner /> : (
          <div className="adm-table-wrap">
            <table className="adm-table">
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Tên danh mục</th>
                  <th style={{ textAlign: 'center' }}>Thứ tự</th>
                  <th style={{ textAlign: 'right' }}>Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {filtered.length === 0 ? (
                  <tr><td colSpan={4} style={{ textAlign: 'center', padding: 32, color: 'var(--adm-text-muted)' }}>Chưa có danh mục</td></tr>
                ) : filtered.map((c) => (
                  <tr key={c.id}>
                    <td className="adm-text-muted">{c.id}</td>
                    <td style={{ fontWeight: 600 }}>{c.name}</td>
                    <td style={{ textAlign: 'center' }}>{c.sort_order ?? 0}</td>
                    <td style={{ textAlign: 'right' }}>
                      <button className="adm-btn adm-btn--outline adm-btn--sm adm-btn--icon" title="Sửa" onClick={() => openEdit(c)}>
                        <i className="fas fa-pen" />
                      </button>{' '}
                      <button className="adm-btn adm-btn--danger adm-btn--sm adm-btn--icon" title="Xóa" onClick={() => openDelete(c)}>
                        <i className="fas fa-trash" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Form modal */}
      {modal === 'form' && (
        <div className="adm-modal-backdrop">
          <div className="adm-modal" style={{ maxWidth: 400 }}>
            <div className="adm-modal__header">
              <span className="adm-modal__title">{editing ? 'Sửa danh mục' : 'Thêm danh mục'}</span>
              <button className="adm-modal__close" onClick={() => setModal(null)}>×</button>
            </div>
            <div className="adm-modal__body">
              {fError && <AlertBox type="error">{fError}</AlertBox>}
              <div className="adm-form-group">
                <label className="adm-label">Tên danh mục *</label>
                <input className={`adm-input${fErrors.name ? ' error' : ''}`}
                  value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })}
                  disabled={saving} placeholder="Khai vị, Món chính..." />
                {fErrors.name && <div className="adm-error-msg">{fErrors.name}</div>}
              </div>
              <div className="adm-form-group">
                <label className="adm-label">Thứ tự hiển thị</label>
                <input type="number" className="adm-input" value={form.sort_order}
                  onChange={(e) => setForm({ ...form, sort_order: e.target.value })}
                  disabled={saving} />
              </div>
            </div>
            <div className="adm-modal__footer">
              <button className="adm-btn adm-btn--outline" onClick={() => setModal(null)} disabled={saving}>Hủy</button>
              <button className="adm-btn adm-btn--primary" onClick={handleSave} disabled={saving}>
                {saving ? 'Đang lưu...' : (editing ? 'Lưu thay đổi' : 'Thêm')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete confirm */}
      {modal === 'delete' && delTarget && (
        <ConfirmModal
          title="Xóa danh mục"
          message={`Xóa danh mục "${delTarget.name}"? Thao tác này không thể hoàn tác.`}
          onConfirm={handleDelete}
          onCancel={() => setModal(null)}
          loading={saving}
        />
      )}
    </div>
  );
}
