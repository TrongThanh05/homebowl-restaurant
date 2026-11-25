// src/admin/pages/MenuItemsPage.jsx
// CRUD món ăn: danh sách phân trang, lọc theo danh mục, thêm/sửa, bật/tắt

import { useState, useEffect, useCallback } from 'react';
import { getMenuItems, createMenuItem, updateMenuItem, setAvailability, getCategories } from '../services/menuService.js';
import Spinner from '../components/Spinner.jsx';
import AlertBox from '../components/AlertBox.jsx';
import Pagination from '../components/Pagination.jsx';

const EMPTY_FORM = { name: '', description: '', price: '', category_id: '', image_url: '', is_available: true };

function fmtVND(n) {
  return new Intl.NumberFormat('vi-VN').format(n) + 'đ';
}

export default function MenuItemsPage() {
  const [data,       setData]       = useState({ items: [], meta: {} });
  const [cats,       setCats]       = useState([]);
  const [loading,    setLoading]    = useState(true);
  const [error,      setError]      = useState('');
  const [page,       setPage]       = useState(1);
  const [filterCat,  setFilterCat]  = useState('');
  const [search,     setSearch]     = useState('');

  const [modal,      setModal]      = useState(null);
  const [editing,    setEditing]    = useState(null);
  const [form,       setForm]       = useState(EMPTY_FORM);
  const [fErrors,    setFErrors]    = useState({});
  const [fError,     setFError]     = useState('');
  const [saving,     setSaving]     = useState(false);

  const pageSize = 15;

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const [itemsRes, catsRes] = await Promise.all([
        getMenuItems({ page, pageSize, ...(filterCat ? { categoryId: filterCat } : {}), ...(search ? { search } : {}) }),
        getCategories(),
      ]);
      setData(itemsRes);
      setCats(Array.isArray(catsRes) ? catsRes : []);
    } catch (e) { setError(e.response?.data?.error?.message || e.message); }
    finally { setLoading(false); }
  }, [page, filterCat, search]);

  useEffect(() => { load(); }, [load]);

  function openCreate() {
    setEditing(null);
    setForm({ ...EMPTY_FORM, category_id: cats[0]?.id ? String(cats[0].id) : '' });
    setFErrors({}); setFError(''); setModal('form');
  }
  function openEdit(item) {
    setEditing(item);
    setForm({
      name: item.name, description: item.description || '',
      price: String(item.price), category_id: String(item.category_id),
      image_url: item.image_url || '', is_available: !!item.is_available,
    });
    setFErrors({}); setFError(''); setModal('form');
  }

  function validate() {
    const e = {};
    if (!form.name.trim())         e.name        = 'Tên món là bắt buộc';
    if (!form.price || Number(form.price) < 0) e.price = 'Giá phải >= 0';
    if (!form.category_id)         e.category_id = 'Vui lòng chọn danh mục';
    setFErrors(e);
    return !Object.keys(e).length;
  }

  async function handleSave() {
    if (!validate()) return;
    setSaving(true); setFError('');
    const payload = {
      name: form.name.trim(),
      description: form.description.trim() || null,
      price: Number(form.price),
      category_id: Number(form.category_id),
      image_url: form.image_url.trim() || null,
      is_available: form.is_available,
    };
    try {
      if (editing) { await updateMenuItem(editing.id, payload); }
      else         { await createMenuItem(payload); }
      setModal(null); load();
    } catch (e) { setFError(e.response?.data?.error?.message || e.message); }
    finally { setSaving(false); }
  }

  async function handleToggle(item) {
    try {
      await setAvailability(item.id, !item.is_available);
      load();
    } catch (e) { setError(e.response?.data?.error?.message || e.message); }
  }

  const catMap = Object.fromEntries(cats.map((c) => [c.id, c.name]));

  return (
    <div>
      {error && <AlertBox type="error">{error}</AlertBox>}

      <div className="adm-card">
        <div className="adm-card__header" style={{ flexWrap: 'wrap', gap: 10 }}>
          <span className="adm-card__title">Món ăn ({data.meta?.total ?? 0})</span>
          <div className="adm-flex" style={{ gap: 8, flexWrap: 'wrap', flex: 1, justifyContent: 'flex-end' }}>
            <input className="adm-input" style={{ maxWidth: 180 }} placeholder="Tìm món ăn..."
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
            <select className="adm-select" style={{ maxWidth: 160 }}
              value={filterCat} onChange={(e) => { setFilterCat(e.target.value); setPage(1); }}>
              <option value="">Tất cả danh mục</option>
              {cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <button className="adm-btn adm-btn--primary" onClick={openCreate}>
              <i className="fas fa-plus" /> Thêm món
            </button>
          </div>
        </div>

        {loading ? <Spinner /> : (
          <>
            <div className="adm-table-wrap">
              <table className="adm-table">
                <thead>
                  <tr>
                    <th>Ảnh</th>
                    <th>Tên món</th>
                    <th>Danh mục</th>
                    <th style={{ textAlign: 'right' }}>Giá</th>
                    <th style={{ textAlign: 'center' }}>Trạng thái</th>
                    <th style={{ textAlign: 'right' }}>Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.length === 0 ? (
                    <tr><td colSpan={6} style={{ textAlign: 'center', padding: 32, color: 'var(--adm-text-muted)' }}>Không có món ăn nào</td></tr>
                  ) : data.items.map((item) => (
                    <tr key={item.id}>
                      <td>
                        {item.image_url ? (
                          <img src={item.image_url} alt={item.name}
                            style={{ width: 44, height: 44, objectFit: 'cover', borderRadius: 4, background: 'var(--adm-bg)' }}
                            onError={(e) => { e.target.style.display = 'none'; }} />
                        ) : (
                          <div style={{ width: 44, height: 44, background: 'var(--adm-bg)', borderRadius: 4, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--adm-text-muted)' }}>
                            <i className="fas fa-image" />
                          </div>
                        )}
                      </td>
                      <td>
                        <div style={{ fontWeight: 600 }}>{item.name}</div>
                        {item.description && (
                          <div style={{ fontSize: 11, color: 'var(--adm-text-muted)', maxWidth: 220, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {item.description}
                          </div>
                        )}
                      </td>
                      <td>{catMap[item.category_id] || item.category_name || '—'}</td>
                      <td style={{ textAlign: 'right', fontWeight: 600 }}>{fmtVND(item.price)}</td>
                      <td style={{ textAlign: 'center' }}>
                        <button
                          className={`adm-badge ${item.is_available ? 'adm-badge--success' : 'adm-badge--muted'}`}
                          style={{ cursor: 'pointer', border: 'none', background: undefined }}
                          title={item.is_available ? 'Nhấn để ngừng bán' : 'Nhấn để mở bán'}
                          onClick={() => handleToggle(item)}
                        >
                          {item.is_available ? 'Còn bán' : 'Hết món'}
                        </button>
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        <button className="adm-btn adm-btn--outline adm-btn--sm adm-btn--icon" title="Sửa" onClick={() => openEdit(item)}>
                          <i className="fas fa-pen" />
                        </button>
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
          <div className="adm-modal" style={{ maxWidth: 520 }}>
            <div className="adm-modal__header">
              <span className="adm-modal__title">{editing ? `Sửa: ${editing.name}` : 'Thêm món ăn'}</span>
              <button className="adm-modal__close" onClick={() => setModal(null)}>×</button>
            </div>
            <div className="adm-modal__body">
              {fError && <AlertBox type="error">{fError}</AlertBox>}

              <div className="adm-row">
                <div className="adm-col">
                  <div className="adm-form-group">
                    <label className="adm-label">Tên món *</label>
                    <input className={`adm-input${fErrors.name ? ' error' : ''}`}
                      value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })}
                      disabled={saving} />
                    {fErrors.name && <div className="adm-error-msg">{fErrors.name}</div>}
                  </div>
                </div>
                <div style={{ width: 140 }}>
                  <div className="adm-form-group">
                    <label className="adm-label">Giá (VNĐ) *</label>
                    <input type="number" min="0" className={`adm-input${fErrors.price ? ' error' : ''}`}
                      value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })}
                      disabled={saving} />
                    {fErrors.price && <div className="adm-error-msg">{fErrors.price}</div>}
                  </div>
                </div>
              </div>

              <div className="adm-form-group">
                <label className="adm-label">Danh mục *</label>
                <select className={`adm-select${fErrors.category_id ? ' error' : ''}`}
                  value={form.category_id} onChange={(e) => setForm({ ...form, category_id: e.target.value })}
                  disabled={saving}>
                  <option value="">— Chọn danh mục —</option>
                  {cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
                {fErrors.category_id && <div className="adm-error-msg">{fErrors.category_id}</div>}
              </div>

              <div className="adm-form-group">
                <label className="adm-label">Mô tả</label>
                <textarea className="adm-textarea" value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  disabled={saving} rows={3} />
              </div>

              <div className="adm-form-group">
                <label className="adm-label">URL ảnh</label>
                <input className="adm-input" value={form.image_url}
                  onChange={(e) => setForm({ ...form, image_url: e.target.value })}
                  disabled={saving} placeholder="https://..." />
              </div>

              <div className="adm-form-group">
                <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
                  <input type="checkbox" checked={form.is_available}
                    onChange={(e) => setForm({ ...form, is_available: e.target.checked })}
                    disabled={saving} />
                  <span className="adm-label" style={{ margin: 0 }}>Còn bán</span>
                </label>
              </div>
            </div>
            <div className="adm-modal__footer">
              <button className="adm-btn adm-btn--outline" onClick={() => setModal(null)} disabled={saving}>Hủy</button>
              <button className="adm-btn adm-btn--primary" onClick={handleSave} disabled={saving}>
                {saving ? 'Đang lưu...' : (editing ? 'Lưu thay đổi' : 'Thêm món')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
