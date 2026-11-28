// src/admin/pages/InventoryPage.jsx
// Quản lý kho: Nguyên liệu (vw_ingredient_stock), Nhà cung cấp, Phiếu nhập/xuất/điều chỉnh

import { useState, useEffect, useCallback } from 'react';
import {
  getIngredients, createIngredient, updateIngredient,
  getSuppliers, createSupplier, updateSupplier,
  getMovements, createMovement,
} from '../services/inventoryService.js';
import LoadingSpinner from '../components/LoadingSpinner.jsx';
import AlertBox from '../components/AlertBox.jsx';
import EmptyState from '../components/EmptyState.jsx';

// ─── helpers ─────────────────────────────────────────────────────────────────
function fmtNum(n) { return new Intl.NumberFormat('vi-VN').format(Number(n) || 0); }
function stockLevel(item) {
  const stock = Number(item.current_stock ?? item.quantity ?? 0);
  const min   = Number(item.min_stock ?? 0);
  if (min > 0 && stock <= min) return 'low';
  if (min > 0 && stock <= min * 1.5) return 'warn';
  return 'ok';
}
const MOVEMENT_TYPE_LABELS = { IN: 'Nhập kho', OUT: 'Xuất kho', ADJUST: 'Điều chỉnh' };

// ─── Ingredient row ───────────────────────────────────────────────────────────
function IngredientModal({ item, suppliers, onSave, onClose }) {
  const [form, setForm]     = useState(item
    ? { name: item.name, unit: item.unit || '', min_stock: item.min_stock ?? '', supplier_id: item.supplier_id ?? '' }
    : { name: '', unit: '', min_stock: '', supplier_id: '' });
  const [err, setErr]       = useState('');
  const [saving, setSaving] = useState(false);

  async function handleSave() {
    if (!form.name.trim()) { setErr('Tên nguyên liệu là bắt buộc'); return; }
    setSaving(true); setErr('');
    try {
      const payload = {
        name: form.name.trim(),
        unit: form.unit.trim() || null,
        min_stock: form.min_stock !== '' ? Number(form.min_stock) : null,
        supplier_id: form.supplier_id || null,
      };
      if (item) await updateIngredient(item.id, payload);
      else await createIngredient(payload);
      onSave();
    } catch (e) { setErr(e.response?.data?.error?.message || e.message); }
    finally { setSaving(false); }
  }

  return (
    <div className="adm-modal-backdrop">
      <div className="adm-modal" style={{ maxWidth: 480 }}>
        <div className="adm-modal__header">
          <span className="adm-modal__title">
            <i className={`fas ${item ? 'fa-edit' : 'fa-plus'}`} style={{ marginRight: 8, color: 'var(--adm-accent)' }} />
            {item ? 'Sửa nguyên liệu' : 'Thêm nguyên liệu'}
          </span>
          <button className="adm-modal__close" onClick={onClose}>×</button>
        </div>
        <div className="adm-modal__body">
          {err && <AlertBox type="error">{err}</AlertBox>}
          <div className="adm-row">
            <div className="adm-col">
              <div className="adm-form-group">
                <label className="adm-label">Tên nguyên liệu *</label>
                <input className="adm-input" value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  disabled={saving} placeholder="Thịt bò, Rau muống..." />
              </div>
            </div>
            <div className="adm-col">
              <div className="adm-form-group">
                <label className="adm-label">Đơn vị</label>
                <input className="adm-input" value={form.unit}
                  onChange={(e) => setForm({ ...form, unit: e.target.value })}
                  disabled={saving} placeholder="kg, lít, cái..." />
              </div>
            </div>
          </div>
          <div className="adm-row">
            <div className="adm-col">
              <div className="adm-form-group">
                <label className="adm-label">Tồn tối thiểu</label>
                <input type="number" className="adm-input" value={form.min_stock}
                  onChange={(e) => setForm({ ...form, min_stock: e.target.value })}
                  disabled={saving} placeholder="0" min="0" />
              </div>
            </div>
            <div className="adm-col">
              <div className="adm-form-group">
                <label className="adm-label">Nhà cung cấp</label>
                <select className="adm-select" value={form.supplier_id}
                  onChange={(e) => setForm({ ...form, supplier_id: e.target.value })}
                  disabled={saving}>
                  <option value="">— Không có —</option>
                  {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              </div>
            </div>
          </div>
        </div>
        <div className="adm-modal__footer">
          <button className="adm-btn adm-btn--outline" onClick={onClose} disabled={saving}>Hủy</button>
          <button className="adm-btn adm-btn--primary" onClick={handleSave} disabled={saving}>
            {saving ? <><i className="fas fa-spinner fa-spin" style={{ marginRight: 6 }} />Đang lưu...</> : 'Lưu'}
          </button>
        </div>
      </div>
    </div>
  );
}

function SupplierModal({ supplier, onSave, onClose }) {
  const [form, setForm]     = useState(supplier
    ? { name: supplier.name, phone: supplier.phone || '', email: supplier.email || '', address: supplier.address || '' }
    : { name: '', phone: '', email: '', address: '' });
  const [err, setErr]       = useState('');
  const [saving, setSaving] = useState(false);

  async function handleSave() {
    if (!form.name.trim()) { setErr('Tên nhà cung cấp là bắt buộc'); return; }
    setSaving(true); setErr('');
    try {
      const payload = { name: form.name.trim(), phone: form.phone || null, email: form.email || null, address: form.address || null };
      if (supplier) await updateSupplier(supplier.id, payload);
      else await createSupplier(payload);
      onSave();
    } catch (e) { setErr(e.response?.data?.error?.message || e.message); }
    finally { setSaving(false); }
  }

  return (
    <div className="adm-modal-backdrop">
      <div className="adm-modal" style={{ maxWidth: 480 }}>
        <div className="adm-modal__header">
          <span className="adm-modal__title">
            <i className={`fas ${supplier ? 'fa-edit' : 'fa-plus'}`} style={{ marginRight: 8, color: 'var(--adm-accent)' }} />
            {supplier ? 'Sửa nhà cung cấp' : 'Thêm nhà cung cấp'}
          </span>
          <button className="adm-modal__close" onClick={onClose}>×</button>
        </div>
        <div className="adm-modal__body">
          {err && <AlertBox type="error">{err}</AlertBox>}
          <div className="adm-form-group">
            <label className="adm-label">Tên nhà cung cấp *</label>
            <input className="adm-input" value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              disabled={saving} placeholder="Công ty TNHH..." />
          </div>
          <div className="adm-row">
            <div className="adm-col">
              <div className="adm-form-group">
                <label className="adm-label">Điện thoại</label>
                <input className="adm-input" value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  disabled={saving} placeholder="0901 234 567" />
              </div>
            </div>
            <div className="adm-col">
              <div className="adm-form-group">
                <label className="adm-label">Email</label>
                <input type="email" className="adm-input" value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  disabled={saving} placeholder="ncc@email.com" />
              </div>
            </div>
          </div>
          <div className="adm-form-group">
            <label className="adm-label">Địa chỉ</label>
            <input className="adm-input" value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              disabled={saving} placeholder="123 Đường..." />
          </div>
        </div>
        <div className="adm-modal__footer">
          <button className="adm-btn adm-btn--outline" onClick={onClose} disabled={saving}>Hủy</button>
          <button className="adm-btn adm-btn--primary" onClick={handleSave} disabled={saving}>
            {saving ? <><i className="fas fa-spinner fa-spin" style={{ marginRight: 6 }} />Đang lưu...</> : 'Lưu'}
          </button>
        </div>
      </div>
    </div>
  );
}

function MovementModal({ ingredients, onSave, onClose }) {
  const [form, setForm]     = useState({ ingredient_id: '', movement_type: 'IN', quantity: '', note: '' });
  const [err, setErr]       = useState('');
  const [saving, setSaving] = useState(false);

  async function handleSave() {
    if (!form.ingredient_id) { setErr('Chọn nguyên liệu'); return; }
    if (!form.quantity || Number(form.quantity) <= 0) { setErr('Số lượng phải > 0'); return; }
    setSaving(true); setErr('');
    try {
      await createMovement({
        ingredient_id: Number(form.ingredient_id),
        movement_type: form.movement_type,
        quantity: Number(form.quantity),
        note: form.note || null,
      });
      onSave();
    } catch (e) { setErr(e.response?.data?.error?.message || e.message); }
    finally { setSaving(false); }
  }

  return (
    <div className="adm-modal-backdrop">
      <div className="adm-modal" style={{ maxWidth: 440 }}>
        <div className="adm-modal__header">
          <span className="adm-modal__title">
            <i className="fas fa-boxes" style={{ marginRight: 8, color: 'var(--adm-accent)' }} />
            Tạo phiếu kho
          </span>
          <button className="adm-modal__close" onClick={onClose}>×</button>
        </div>
        <div className="adm-modal__body">
          {err && <AlertBox type="error">{err}</AlertBox>}
          <div className="adm-form-group">
            <label className="adm-label">Nguyên liệu *</label>
            <select className="adm-select" value={form.ingredient_id}
              onChange={(e) => setForm({ ...form, ingredient_id: e.target.value })} disabled={saving}>
              <option value="">— Chọn —</option>
              {ingredients.map((i) => <option key={i.id} value={i.id}>{i.name} ({i.unit})</option>)}
            </select>
          </div>
          <div className="adm-row">
            <div className="adm-col">
              <div className="adm-form-group">
                <label className="adm-label">Loại phiếu</label>
                <select className="adm-select" value={form.movement_type}
                  onChange={(e) => setForm({ ...form, movement_type: e.target.value })} disabled={saving}>
                  {Object.entries(MOVEMENT_TYPE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
              </div>
            </div>
            <div className="adm-col">
              <div className="adm-form-group">
                <label className="adm-label">Số lượng *</label>
                <input type="number" className="adm-input" value={form.quantity}
                  onChange={(e) => setForm({ ...form, quantity: e.target.value })}
                  disabled={saving} min="0.01" step="0.01" />
              </div>
            </div>
          </div>
          <div className="adm-form-group">
            <label className="adm-label">Ghi chú</label>
            <input className="adm-input" value={form.note}
              onChange={(e) => setForm({ ...form, note: e.target.value })}
              disabled={saving} placeholder="Lý do điều chỉnh, nhà cung cấp..." />
          </div>
        </div>
        <div className="adm-modal__footer">
          <button className="adm-btn adm-btn--outline" onClick={onClose} disabled={saving}>Hủy</button>
          <button className="adm-btn adm-btn--primary" onClick={handleSave} disabled={saving}>
            {saving ? <><i className="fas fa-spinner fa-spin" style={{ marginRight: 6 }} />Đang lưu...</> : 'Tạo phiếu'}
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Main page ────────────────────────────────────────────────────────────────
export default function InventoryPage() {
  const [tab, setTab]             = useState('ingredients');
  const [ingredients, setIngred]  = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [movements, setMovements] = useState([]);
  const [loading, setLoading]     = useState(true);
  const [error, setError]         = useState('');
  const [ingSearch, setIngSearch] = useState('');
  const [supSearch, setSupSearch] = useState('');
  const [modal, setModal]         = useState(null); // 'ingredient' | 'supplier' | 'movement'
  const [editing, setEditing]     = useState(null);

  const load = useCallback(() => {
    let active = true;
    async function fetchAll() {
      if (active) setLoading(true);
      if (active) setError('');
      try {
        const [ings, sups, movs] = await Promise.all([
          getIngredients(),
          getSuppliers(),
          getMovements({ limit: 50 }),
        ]);
        if (!active) return;
        setIngred(Array.isArray(ings) ? ings : []);
        setSuppliers(Array.isArray(sups) ? sups : []);
        setMovements(Array.isArray(movs?.items) ? movs.items : (Array.isArray(movs) ? movs : []));
      } catch (e) { if (active) setError(e.response?.data?.error?.message || e.message); }
      finally { if (active) setLoading(false); }
    }
    fetchAll();
    return () => { active = false; };
  }, []);

  useEffect(() => load(), [load]);

  const filteredIngs = ingredients.filter((i) =>
    !ingSearch || i.name?.toLowerCase().includes(ingSearch.toLowerCase()) || i.unit?.toLowerCase().includes(ingSearch.toLowerCase())
  );
  const filteredSups = suppliers.filter((s) =>
    !supSearch || s.name?.toLowerCase().includes(supSearch.toLowerCase()) || s.phone?.includes(supSearch)
  );

  const lowStockCount = ingredients.filter((i) => stockLevel(i) === 'low').length;

  function closeModal() { setModal(null); setEditing(null); }
  function afterSave()  { closeModal(); load(); }

  return (
    <div>
      {/* Page header */}
      <div className="adm-page-header">
        <div className="adm-page-header__left">
          <h1 className="adm-page-title">Kho nguyên liệu</h1>
          <p className="adm-page-subtitle">Quản lý nguyên liệu, nhà cung cấp và phiếu nhập/xuất kho</p>
        </div>
        <div className="adm-page-header__actions">
          {tab === 'ingredients' && (
            <button className="adm-btn adm-btn--primary" onClick={() => { setEditing(null); setModal('ingredient'); }}>
              <i className="fas fa-plus" /> Thêm nguyên liệu
            </button>
          )}
          {tab === 'suppliers' && (
            <button className="adm-btn adm-btn--primary" onClick={() => { setEditing(null); setModal('supplier'); }}>
              <i className="fas fa-plus" /> Thêm nhà cung cấp
            </button>
          )}
          {tab === 'movements' && (
            <button className="adm-btn adm-btn--primary" onClick={() => setModal('movement')}>
              <i className="fas fa-boxes" /> Tạo phiếu kho
            </button>
          )}
        </div>
      </div>

      {error && <AlertBox type="error">{error}</AlertBox>}

      {/* Low-stock alert */}
      {!loading && lowStockCount > 0 && (
        <div className="adm-alert adm-alert--warn adm-mb-4">
          <i className="fas fa-exclamation-triangle" style={{ marginTop: 2 }} />
          <span>
            <strong>{lowStockCount} nguyên liệu</strong> đang dưới ngưỡng tồn kho tối thiểu.
            {tab !== 'ingredients' && (
              <button className="adm-btn adm-btn--outline adm-btn--sm" style={{ marginLeft: 12 }}
                onClick={() => setTab('ingredients')}>Xem ngay</button>
            )}
          </span>
        </div>
      )}

      {/* Tabs */}
      <div className="adm-filter-tabs adm-mb-4">
        {[
          { key: 'ingredients', label: 'Nguyên liệu', icon: 'fa-seedling', count: ingredients.length },
          { key: 'suppliers',   label: 'Nhà cung cấp', icon: 'fa-truck',   count: suppliers.length },
          { key: 'movements',   label: 'Phiếu kho',    icon: 'fa-boxes',   count: null },
        ].map(({ key, label, icon, count }) => (
          <button
            key={key}
            className={`adm-filter-tab${tab === key ? ' active' : ''}`}
            onClick={() => setTab(key)}
          >
            <i className={`fas ${icon}`} style={{ marginRight: 6 }} />
            {label}
            {count !== null && (
              <span className="adm-badge adm-badge--muted" style={{ marginLeft: 6 }}>{count}</span>
            )}
          </button>
        ))}
      </div>

      {/* ── INGREDIENTS TAB ── */}
      {tab === 'ingredients' && (
        <div className="adm-card">
          <div className="adm-card__header" style={{ flexWrap: 'wrap', gap: 10 }}>
            <span className="adm-card__title">
              Danh sách nguyên liệu
              <span className="adm-text-muted" style={{ fontWeight: 400, marginLeft: 8 }}>({filteredIngs.length})</span>
            </span>
            <div className="adm-search-wrap">
              <i className="fas fa-search adm-search-icon" />
              <input className="adm-input adm-input--search" placeholder="Tìm nguyên liệu..."
                value={ingSearch} onChange={(e) => setIngSearch(e.target.value)} />
            </div>
          </div>
          {loading ? <LoadingSpinner /> : filteredIngs.length === 0 ? (
            <EmptyState icon="fa-seedling" text="Chưa có nguyên liệu nào" />
          ) : (
            <div className="adm-table-wrap">
              <table className="adm-table">
                <thead>
                  <tr>
                    <th>Tên nguyên liệu</th>
                    <th>Đơn vị</th>
                    <th style={{ textAlign: 'right' }}>Tồn kho</th>
                    <th style={{ textAlign: 'right' }}>Tối thiểu</th>
                    <th>Nhà cung cấp</th>
                    <th style={{ textAlign: 'center' }}>Trạng thái</th>
                    <th style={{ textAlign: 'right' }}>Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredIngs.map((ing) => {
                    const level = stockLevel(ing);
                    return (
                      <tr key={ing.id}>
                        <td style={{ fontWeight: 500 }}>{ing.name}</td>
                        <td><span className="adm-badge adm-badge--muted">{ing.unit || '—'}</span></td>
                        <td style={{ textAlign: 'right', fontWeight: 600,
                          color: level === 'low' ? 'var(--adm-danger)' : level === 'warn' ? 'var(--adm-warn)' : 'inherit' }}>
                          {fmtNum(ing.current_stock ?? ing.quantity ?? 0)}
                        </td>
                        <td style={{ textAlign: 'right', color: 'var(--adm-text-muted)' }}>
                          {ing.min_stock != null ? fmtNum(ing.min_stock) : '—'}
                        </td>
                        <td>{ing.supplier_name || <span className="adm-text-muted">—</span>}</td>
                        <td style={{ textAlign: 'center' }}>
                          {level === 'low' && <span className="adm-badge adm-badge--danger">Thiếu hàng</span>}
                          {level === 'warn' && <span className="adm-badge adm-badge--warn">Sắp hết</span>}
                          {level === 'ok'  && <span className="adm-badge adm-badge--success">Đủ hàng</span>}
                        </td>
                        <td style={{ textAlign: 'right' }}>
                          <button className="adm-btn adm-btn--outline adm-btn--sm adm-btn--icon"
                            title="Sửa" onClick={() => { setEditing(ing); setModal('ingredient'); }}>
                            <i className="fas fa-pen" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ── SUPPLIERS TAB ── */}
      {tab === 'suppliers' && (
        <div className="adm-card">
          <div className="adm-card__header" style={{ flexWrap: 'wrap', gap: 10 }}>
            <span className="adm-card__title">
              Nhà cung cấp
              <span className="adm-text-muted" style={{ fontWeight: 400, marginLeft: 8 }}>({filteredSups.length})</span>
            </span>
            <div className="adm-search-wrap">
              <i className="fas fa-search adm-search-icon" />
              <input className="adm-input adm-input--search" placeholder="Tìm nhà cung cấp..."
                value={supSearch} onChange={(e) => setSupSearch(e.target.value)} />
            </div>
          </div>
          {loading ? <LoadingSpinner /> : filteredSups.length === 0 ? (
            <EmptyState icon="fa-truck" text="Chưa có nhà cung cấp nào" />
          ) : (
            <div className="adm-table-wrap">
              <table className="adm-table">
                <thead>
                  <tr>
                    <th>Nhà cung cấp</th>
                    <th>Điện thoại</th>
                    <th>Email</th>
                    <th>Địa chỉ</th>
                    <th style={{ textAlign: 'right' }}>Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredSups.map((s) => (
                    <tr key={s.id}>
                      <td style={{ fontWeight: 500 }}>{s.name}</td>
                      <td>{s.phone || <span className="adm-text-muted">—</span>}</td>
                      <td>{s.email || <span className="adm-text-muted">—</span>}</td>
                      <td className="adm-text-muted" style={{ maxWidth: 200, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {s.address || '—'}
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        <button className="adm-btn adm-btn--outline adm-btn--sm adm-btn--icon"
                          title="Sửa" onClick={() => { setEditing(s); setModal('supplier'); }}>
                          <i className="fas fa-pen" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ── MOVEMENTS TAB ── */}
      {tab === 'movements' && (
        <div className="adm-card">
          <div className="adm-card__header">
            <span className="adm-card__title">Phiếu kho gần đây
              <span className="adm-text-muted" style={{ fontWeight: 400, marginLeft: 8 }}>(50 mới nhất)</span>
            </span>
          </div>
          {loading ? <LoadingSpinner /> : movements.length === 0 ? (
            <EmptyState icon="fa-boxes" text="Chưa có phiếu kho nào" />
          ) : (
            <div className="adm-table-wrap">
              <table className="adm-table">
                <thead>
                  <tr>
                    <th>Thời gian</th>
                    <th>Nguyên liệu</th>
                    <th style={{ textAlign: 'center' }}>Loại</th>
                    <th style={{ textAlign: 'right' }}>Số lượng</th>
                    <th>Ghi chú</th>
                  </tr>
                </thead>
                <tbody>
                  {movements.map((m) => (
                    <tr key={m.id}>
                      <td className="adm-nowrap" style={{ color: 'var(--adm-text-muted)', fontSize: 13 }}>
                        {m.created_at ? new Date(m.created_at).toLocaleString('vi-VN') : '—'}
                      </td>
                      <td style={{ fontWeight: 500 }}>{m.ingredient_name || m.ingredient_id}</td>
                      <td style={{ textAlign: 'center' }}>
                        <span className={`adm-badge ${
                          m.movement_type === 'IN'     ? 'adm-badge--success' :
                          m.movement_type === 'OUT'    ? 'adm-badge--danger'  :
                          'adm-badge--warn'
                        }`}>
                          {MOVEMENT_TYPE_LABELS[m.movement_type] || m.movement_type}
                        </span>
                      </td>
                      <td style={{ textAlign: 'right', fontWeight: 600 }}>
                        {m.movement_type === 'OUT' ? '-' : '+'}{fmtNum(m.quantity)}
                        {m.unit && <span className="adm-text-muted" style={{ fontSize: 12, marginLeft: 4 }}>{m.unit}</span>}
                      </td>
                      <td style={{ color: 'var(--adm-text-muted)' }}>{m.note || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Modals */}
      {modal === 'ingredient' && (
        <IngredientModal item={editing} suppliers={suppliers} onSave={afterSave} onClose={closeModal} />
      )}
      {modal === 'supplier' && (
        <SupplierModal supplier={editing} onSave={afterSave} onClose={closeModal} />
      )}
      {modal === 'movement' && (
        <MovementModal ingredients={ingredients} onSave={afterSave} onClose={closeModal} />
      )}
    </div>
  );
}
