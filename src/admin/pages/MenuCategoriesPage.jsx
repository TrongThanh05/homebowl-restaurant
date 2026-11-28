// src/admin/pages/MenuCategoriesPage.jsx
// Quản lý danh mục thực đơn & bản dịch tiếng Anh (menu_category_translations)

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAuth } from '../../context/useAuth.js';
import {
  createCategory,
  deleteCategory,
  getCategories,
  updateCategory,
  upsertCategoryTranslation,
} from '../services/menuService.js';
import DataTable from '../components/DataTable.jsx';
import FormModal from '../components/FormModal.jsx';
import ConfirmModal from '../components/ConfirmModal.jsx';
import BilingualTabs from '../components/BilingualTabs.jsx';
import AlertBox from '../components/AlertBox.jsx';

const EMPTY_FORM = { name: '', sort_order: '0', en_name: '' };

export default function MenuCategoriesPage() {
  const { user } = useAuth();
  const isAdmin = user?.roleName === 'ADMIN';

  const [cats, setCats] = useState([]);
  const [enMap, setEnMap] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [activeLangTab, setActiveLangTab] = useState('vi');
  const [form, setForm] = useState(EMPTY_FORM);
  const [formErrors, setFormErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const [delTarget, setDelTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const fetchAll = useCallback(async () => {
    const [viCats, enCats] = await Promise.all([
      getCategories({ lang: 'vi' }),
      getCategories({ lang: 'en' }).catch(() => []),
    ]);
    const nextMap = {};
    if (Array.isArray(enCats)) {
      for (const c of enCats) {
        nextMap[c.id] = c.name;
      }
    }
    return { viCats: Array.isArray(viCats) ? viCats : [], nextMap };
  }, []);

  useEffect(() => {
    let active = true;
    fetchAll()
      .then(({ viCats, nextMap }) => {
        if (!active) return;
        setCats(viCats);
        setEnMap(nextMap);
        setError('');
      })
      .catch((err) => {
        if (active) setError(err.response?.data?.error?.message || err.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [fetchAll]);

  async function reload() {
    setLoading(true);
    setError('');
    try {
      const { viCats, nextMap } = await fetchAll();
      setCats(viCats);
      setEnMap(nextMap);
    } catch (err) {
      setError(err.response?.data?.error?.message || err.message);
    } finally {
      setLoading(false);
    }
  }

  function openCreate() {
    setEditing(null);
    setActiveLangTab('vi');
    setForm(EMPTY_FORM);
    setFormErrors({});
    setFormError('');
    setModalOpen(true);
  }

  function openEdit(c) {
    setEditing(c);
    setActiveLangTab('vi');
    const existingEn = enMap[c.id];
    setForm({
      name: c.name || '',
      sort_order: String(c.sort_order ?? 0),
      en_name: existingEn && existingEn !== c.name ? existingEn : '',
    });
    setFormErrors({});
    setFormError('');
    setModalOpen(true);
  }

  async function handleSave(e) {
    e.preventDefault();
    const errs = {};
    if (!form.name.trim()) errs.name = 'Tên danh mục (Tiếng Việt) là bắt buộc';
    if (form.en_name.trim().length > 100) errs.en_name = 'Tên tiếng Anh tối đa 100 ký tự';
    setFormErrors(errs);
    if (Object.keys(errs).length > 0) {
      if (errs.name) setActiveLangTab('vi');
      else if (errs.en_name) setActiveLangTab('en');
      return;
    }

    setSaving(true);
    setFormError('');
    try {
      let savedCat;
      if (editing) {
        savedCat = await updateCategory(editing.id, {
          name: form.name.trim(),
          sort_order: Number(form.sort_order) || 0,
        });
      } else {
        savedCat = await createCategory({
          name: form.name.trim(),
          sort_order: Number(form.sort_order) || 0,
        });
      }

      const targetId = savedCat?.id || editing?.id;
      if (targetId && form.en_name.trim()) {
        await upsertCategoryTranslation(targetId, 'en', { name: form.en_name.trim() });
      }

      setModalOpen(false);
      reload();
    } catch (err) {
      setFormError(err.response?.data?.error?.message || err.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleConfirmDelete() {
    if (!delTarget) return;
    setDeleting(true);
    setError('');
    try {
      await deleteCategory(delTarget.id);
      setDelTarget(null);
      reload();
    } catch (err) {
      setError(err.response?.data?.error?.message || err.message);
      setDelTarget(null);
    } finally {
      setDeleting(false);
    }
  }

  const rows = useMemo(
    () =>
      cats.map((c) => ({
        ...c,
        en_name: enMap[c.id] && enMap[c.id] !== c.name ? enMap[c.id] : '',
      })),
    [cats, enMap],
  );

  const columns = [
    {
      key: 'id',
      label: 'ID',
      sortable: true,
      render: (c) => <span className="adm-text-muted">#{c.id}</span>,
    },
    {
      key: 'name',
      label: 'Tên danh mục (VI)',
      sortable: true,
      render: (c) => <span className="adm-fw-600">{c.name}</span>,
    },
    {
      key: 'en_name',
      label: 'Bản dịch (EN)',
      render: (c) =>
        c.en_name ? (
          <span>{c.en_name}</span>
        ) : (
          <span className="adm-text-muted">Chưa có bản dịch</span>
        ),
    },
    {
      key: 'sort_order',
      label: 'Thứ tự',
      align: 'center',
      sortable: true,
      render: (c) => <span className="adm-badge adm-badge--muted">{c.sort_order ?? 0}</span>,
    },
    {
      key: 'actions',
      label: 'Thao tác',
      align: 'right',
      searchable: false,
      render: (c) => (
        <div className="d-inline-flex adm-gap-2">
          <button
            type="button"
            className="adm-btn adm-btn--outline adm-btn--sm"
            onClick={() => openEdit(c)}
          >
            <i className="fas fa-pen" aria-hidden="true" /> Sửa
          </button>
          {isAdmin && (
            <button
              type="button"
              className="adm-btn adm-btn--danger adm-btn--sm"
              onClick={() => setDelTarget(c)}
              aria-label={`Xóa ${c.name}`}
            >
              <i className="fas fa-trash" aria-hidden="true" />
            </button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div>
      <div className="adm-page-header">
        <div className="adm-page-header__left">
          <h1 className="adm-page-title">Danh mục thực đơn</h1>
          <p className="adm-page-subtitle">
            Quản lý nhóm món ăn tiếng Việt và bản dịch tiếng Anh
          </p>
        </div>
        <div className="adm-page-header__actions">
          <button type="button" className="adm-btn adm-btn--primary" onClick={openCreate}>
            <i className="fas fa-plus" aria-hidden="true" /> Thêm danh mục
          </button>
        </div>
      </div>

      <DataTable
        columns={columns}
        rows={rows}
        loading={loading}
        error={error}
        searchable
        searchPlaceholder="Tìm danh mục..."
        emptyIcon="fas fa-layer-group"
        emptyTitle="Chưa có danh mục thực đơn"
      />

      {modalOpen && (
        <FormModal
          title={editing ? `Chỉnh sửa: ${editing.name}` : 'Thêm danh mục mới'}
          onClose={() => setModalOpen(false)}
          onSubmit={handleSave}
          submitLabel={editing ? 'Lưu thay đổi' : 'Thêm danh mục'}
          loading={saving}
          maxWidth={480}
        >
          {formError && <AlertBox type="error">{formError}</AlertBox>}

          <BilingualTabs
            activeTab={activeLangTab}
            onChange={setActiveLangTab}
            viContent={
              <>
                <div className="adm-form-group">
                  <label htmlFor="cat-name-vi" className="adm-label">
                    Tên danh mục (Tiếng Việt) *
                  </label>
                  <input
                    id="cat-name-vi"
                    className={`adm-input${formErrors.name ? ' error' : ''}`}
                    value={form.name}
                    onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                    placeholder="Khai vị, Món chính, Đồ uống..."
                    disabled={saving}
                  />
                  {formErrors.name && <div className="adm-error-msg">{formErrors.name}</div>}
                </div>

                <div className="adm-form-group mb-0">
                  <label htmlFor="cat-sort" className="adm-label">
                    Thứ tự hiển thị
                  </label>
                  <input
                    id="cat-sort"
                    type="number"
                    className="adm-input"
                    value={form.sort_order}
                    onChange={(e) => setForm((f) => ({ ...f, sort_order: e.target.value }))}
                    disabled={saving}
                  />
                </div>
              </>
            }
            enContent={
              <div className="adm-form-group mb-0">
                <label htmlFor="cat-name-en" className="adm-label">
                  Category name (English)
                </label>
                <input
                  id="cat-name-en"
                  className={`adm-input${formErrors.en_name ? ' error' : ''}`}
                  value={form.en_name}
                  onChange={(e) => setForm((f) => ({ ...f, en_name: e.target.value }))}
                  placeholder="Starters, Main Courses, Drinks..."
                  disabled={saving}
                />
                {formErrors.en_name && <div className="adm-error-msg">{formErrors.en_name}</div>}
              </div>
            }
          />
        </FormModal>
      )}

      {delTarget && (
        <ConfirmModal
          title="Xóa danh mục"
          message={`Bạn có chắc muốn xóa danh mục "${delTarget.name}"? Lưu ý: không thể xóa nếu danh mục đang chứa món ăn.`}
          confirmLabel="Xóa danh mục"
          onConfirm={handleConfirmDelete}
          onCancel={() => setDelTarget(null)}
          loading={deleting}
        />
      )}
    </div>
  );
}
