// src/admin/pages/TablesPage.jsx
// Quản lý bàn: danh sách, lọc theo trạng thái/khu vực, thêm/sửa, đổi trạng thái

import { useState, useEffect, useCallback } from 'react';
import { getTables, createTable, updateTable, updateTableStatus } from '../services/tablesService.js';
import Spinner from '../components/Spinner.jsx';
import AlertBox from '../components/AlertBox.jsx';
import ConfirmModal from '../components/ConfirmModal.jsx';

const STATUS_LABEL = {
  AVAILABLE:      { label: 'Còn trống',       cls: 'adm-badge--success' },
  OCCUPIED:       { label: 'Đang sử dụng',    cls: 'adm-badge--danger'  },
  RESERVED:       { label: 'Đã đặt',           cls: 'adm-badge--warn'    },
  OUT_OF_SERVICE: { label: 'Ngừng sử dụng',   cls: 'adm-badge--muted'   },
};

const STATUS_OPTIONS = Object.entries(STATUS_LABEL).map(([v, { label }]) => ({ value: v, label }));

const AREA_DISPLAY = { 'Tầng 1': 'Tầng 1', 'Tầng 2': 'Tầng 2', 'Sân vườn': 'Sân vườn' };

const EMPTY_FORM = { code: '', area: '', capacity: '' };

export default function TablesPage() {
  const [tables,      setTables]      = useState([]);
  const [loading,     setLoading]     = useState(true);
  const [error,       setError]       = useState('');
  const [filterStatus, setFilter]     = useState('');
  const [filterArea,   setFilterArea] = useState('');
  const [search,       setSearch]     = useState('');

  // Form
  const [modal,       setModal]       = useState(null); // null | 'create' | 'edit' | 'status'
  const [editing,     setEditing]     = useState(null);
  const [form,        setForm]        = useState(EMPTY_FORM);
  const [formErrors,  setFormErrors]  = useState({});
  const [saving,      setSaving]      = useState(false);
  const [formError,   setFormError]   = useState('');

  // Status change
  const [statusTarget, setStatusTarget] = useState(null);
  const [newStatus,    setNewStatus]    = useState('');

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const data = await getTables();
      setTables(Array.isArray(data) ? data : []);
    } catch (e) {
      setError(e.response?.data?.error?.message || e.message);
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  // Lọc client-side (danh sách thường < 100 bàn)
  const filtered = tables.filter((t) => {
    if (filterStatus && t.status !== filterStatus) return false;
    if (filterArea   && t.area   !== filterArea)   return false;
    if (search && !`${t.code} ${t.area || ''}`.toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  });

  const areas = [...new Set(tables.map((t) => t.area).filter(Boolean))];

  // ── Form helpers ──
  function openCreate() {
    setEditing(null); setForm(EMPTY_FORM);
    setFormErrors({}); setFormError('');
    setModal('form');
  }
  function openEdit(t) {
    setEditing(t);
    setForm({ code: t.code, area: t.area || '', capacity: String(t.capacity) });
    setFormErrors({}); setFormError('');
    setModal('form');
  }
  function openStatus(t) {
    setStatusTarget(t); setNewStatus(t.status);
    setFormError(''); setModal('status');
  }

  function validate() {
    const e = {};
    if (!form.code.trim())          e.code     = 'Mã bàn là bắt buộc';
    if (!form.capacity || Number(form.capacity) <= 0) e.capacity = 'Sức chứa phải lớn hơn 0';
    setFormErrors(e);
    return !Object.keys(e).length;
  }

  async function handleSave() {
    if (!validate()) return;
    setSaving(true); setFormError('');
    try {
      if (editing) {
        await updateTable(editing.id, { code: form.code.trim(), area: form.area.trim() || null, capacity: Number(form.capacity) });
      } else {
        await createTable({ code: form.code.trim(), area: form.area.trim() || null, capacity: Number(form.capacity) });
      }
      setModal(null);
      load();
    } catch (e) {
      setFormError(e.response?.data?.error?.message || e.message);
    } finally { setSaving(false); }
  }

  async function handleStatusChange() {
    setSaving(true); setFormError('');
    try {
      await updateTableStatus(statusTarget.id, newStatus);
      setModal(null);
      load();
    } catch (e) {
      setFormError(e.response?.data?.error?.message || e.message);
    } finally { setSaving(false); }
  }

  // Stats summary
  const counts = STATUS_OPTIONS.reduce((acc, { value }) => {
    acc[value] = tables.filter((t) => t.status === value).length;
    return acc;
  }, {});

  return (
    <div>
      {/* Stat strip */}
      <div className="adm-stats adm-mb-5" style={{ gridTemplateColumns: 'repeat(4, 1fr)' }}>
        {STATUS_OPTIONS.map(({ value, label }) => (
          <button
            key={value}
            onClick={() => setFilter(filterStatus === value ? '' : value)}
            className={`adm-stat${filterStatus === value ? ' adm-stat--accent' : ''}`}
            style={{ cursor: 'pointer', textAlign: 'left', border: filterStatus === value ? '2px solid var(--adm-accent)' : undefined }}
          >
            <span className="adm-stat__label">{label}</span>
            <span className="adm-stat__value">{counts[value] ?? 0}</span>
          </button>
        ))}
      </div>

      {error && <AlertBox type="error">{error}</AlertBox>}

      <div className="adm-card">
        {/* Toolbar */}
        <div className="adm-card__header" style={{ flexWrap: 'wrap', gap: 10 }}>
          <span className="adm-card__title">Danh sách bàn ({filtered.length})</span>
          <div className="adm-flex" style={{ gap: 8, flexWrap: 'wrap', flex: 1, justifyContent: 'flex-end' }}>
            <input
              className="adm-input" style={{ maxWidth: 160 }}
              placeholder="Tìm mã bàn..."
              value={search} onChange={(e) => setSearch(e.target.value)}
            />
            <select className="adm-select" style={{ maxWidth: 140 }} value={filterArea} onChange={(e) => setFilterArea(e.target.value)}>
              <option value="">Tất cả khu vực</option>
              {areas.map((a) => <option key={a} value={a}>{a}</option>)}
            </select>
            <button className="adm-btn adm-btn--primary" onClick={openCreate}>
              <i className="fas fa-plus" /> Thêm bàn
            </button>
          </div>
        </div>

        {loading ? <Spinner /> : (
          <>
            <div className="adm-table-wrap">
              <table className="adm-table">
                <thead>
                  <tr>
                    <th>Mã bàn</th>
                    <th>Khu vực</th>
                    <th style={{ textAlign: 'center' }}>Sức chứa</th>
                    <th>Trạng thái</th>
                    <th style={{ textAlign: 'right' }}>Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.length === 0 ? (
                    <tr><td colSpan={5} style={{ textAlign: 'center', padding: 32, color: 'var(--adm-text-muted)' }}>Không có bàn nào</td></tr>
                  ) : filtered.map((t) => {
                    const s = STATUS_LABEL[t.status] || { label: t.status, cls: 'adm-badge--muted' };
                    return (
                      <tr key={t.id}>
                        <td style={{ fontWeight: 600 }}>{t.code}</td>
                        <td>{t.area || <span className="adm-text-muted">—</span>}</td>
                        <td style={{ textAlign: 'center' }}>{t.capacity}</td>
                        <td><span className={`adm-badge ${s.cls}`}>{s.label}</span></td>
                        <td style={{ textAlign: 'right' }}>
                          <button className="adm-btn adm-btn--outline adm-btn--sm adm-btn--icon" title="Đổi trạng thái" onClick={() => openStatus(t)}>
                            <i className="fas fa-exchange-alt" />
                          </button>{' '}
                          <button className="adm-btn adm-btn--outline adm-btn--sm adm-btn--icon" title="Sửa" onClick={() => openEdit(t)}>
                            <i className="fas fa-pen" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      {/* Form modal: Thêm / Sửa */}
      {modal === 'form' && (
        <div className="adm-modal-backdrop">
          <div className="adm-modal">
            <div className="adm-modal__header">
              <span className="adm-modal__title">{editing ? `Sửa bàn ${editing.code}` : 'Thêm bàn mới'}</span>
              <button className="adm-modal__close" onClick={() => setModal(null)}>×</button>
            </div>
            <div className="adm-modal__body">
              {formError && <AlertBox type="error">{formError}</AlertBox>}
              <div className="adm-form-group">
                <label className="adm-label">Mã bàn *</label>
                <input className={`adm-input${formErrors.code ? ' error' : ''}`}
                  value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })}
                  placeholder="A01, VIP-1..." disabled={saving} />
                {formErrors.code && <div className="adm-error-msg">{formErrors.code}</div>}
              </div>
              <div className="adm-form-group">
                <label className="adm-label">Khu vực</label>
                <input className="adm-input" value={form.area}
                  onChange={(e) => setForm({ ...form, area: e.target.value })}
                  placeholder="Tầng 1, Sân vườn..." disabled={saving} />
              </div>
              <div className="adm-form-group">
                <label className="adm-label">Sức chứa (người) *</label>
                <input type="number" min="1" className={`adm-input${formErrors.capacity ? ' error' : ''}`}
                  value={form.capacity} onChange={(e) => setForm({ ...form, capacity: e.target.value })}
                  disabled={saving} />
                {formErrors.capacity && <div className="adm-error-msg">{formErrors.capacity}</div>}
              </div>
            </div>
            <div className="adm-modal__footer">
              <button className="adm-btn adm-btn--outline" onClick={() => setModal(null)} disabled={saving}>Hủy</button>
              <button className="adm-btn adm-btn--primary" onClick={handleSave} disabled={saving}>
                {saving ? 'Đang lưu...' : (editing ? 'Lưu thay đổi' : 'Thêm bàn')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Status change modal */}
      {modal === 'status' && statusTarget && (
        <div className="adm-modal-backdrop">
          <div className="adm-modal" style={{ maxWidth: 360 }}>
            <div className="adm-modal__header">
              <span className="adm-modal__title">Đổi trạng thái — {statusTarget.code}</span>
              <button className="adm-modal__close" onClick={() => setModal(null)}>×</button>
            </div>
            <div className="adm-modal__body">
              {formError && <AlertBox type="error">{formError}</AlertBox>}
              <div className="adm-form-group">
                <label className="adm-label">Trạng thái mới</label>
                <select className="adm-select" value={newStatus} onChange={(e) => setNewStatus(e.target.value)} disabled={saving}>
                  {STATUS_OPTIONS.map(({ value, label }) => (
                    <option key={value} value={value}>{label}</option>
                  ))}
                </select>
              </div>
            </div>
            <div className="adm-modal__footer">
              <button className="adm-btn adm-btn--outline" onClick={() => setModal(null)} disabled={saving}>Hủy</button>
              <button className="adm-btn adm-btn--primary" onClick={handleStatusChange} disabled={saving || newStatus === statusTarget.status}>
                {saving ? 'Đang lưu...' : 'Cập nhật'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
