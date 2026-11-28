// src/admin/pages/MenuItemsPage.jsx
// CRUD món ăn: lọc danh mục/tình trạng, bật/tắt is_available (không xóa cứng), preview ảnh, bản dịch EN

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  createMenuItem,
  getCategories,
  getItemTranslations,
  getMenuItems,
  setAvailability,
  updateMenuItem,
  upsertItemTranslation,
} from '../services/menuService.js';
import { formatVND, resolveImage } from '../utils/adminFormat.js';
import DataTable from '../components/DataTable.jsx';
import FormModal from '../components/FormModal.jsx';
import BilingualTabs from '../components/BilingualTabs.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import AlertBox from '../components/AlertBox.jsx';

const EMPTY_FORM = {
  name: '',
  description: '',
  price: '',
  category_id: '',
  image_url: '',
  is_available: true,
  en_name: '',
  en_description: '',
};

const AVAILABILITY_TABS = [
  { value: '', label: 'Tất cả' },
  { value: '1', label: 'Đang phục vụ' },
  { value: '0', label: 'Ngưng bán' },
];

export default function MenuItemsPage() {
  const [data, setData] = useState({ items: [], meta: { total: 0 } });
  const [cats, setCats] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [page, setPage] = useState(1);
  const [filterCat, setFilterCat] = useState('');
  const [filterAvail, setFilterAvail] = useState('');
  const [search, setSearch] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [activeLangTab, setActiveLangTab] = useState('vi');
  const [form, setForm] = useState(EMPTY_FORM);
  const [formErrors, setFormErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const pageSize = 15;

  const fetchItemsAndCats = useCallback(async (targetPage, catId, q) => {
    return Promise.all([
      getMenuItems({
        page: targetPage,
        pageSize,
        ...(catId ? { categoryId: catId } : {}),
        ...(q.trim() ? { search: q.trim() } : {}),
      }),
      getCategories({ lang: 'vi' }),
    ]);
  }, []);

  useEffect(() => {
    let active = true;
    fetchItemsAndCats(page, filterCat, search)
      .then(([itemsRes, catsRes]) => {
        if (!active) return;
        setData(itemsRes || { items: [], meta: { total: 0 } });
        setCats(Array.isArray(catsRes) ? catsRes : []);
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
  }, [fetchItemsAndCats, page, filterCat, search]);

  async function reload() {
    setLoading(true);
    setError('');
    try {
      const [itemsRes, catsRes] = await fetchItemsAndCats(page, filterCat, search);
      setData(itemsRes || { items: [], meta: { total: 0 } });
      setCats(Array.isArray(catsRes) ? catsRes : []);
    } catch (err) {
      setError(err.response?.data?.error?.message || err.message);
    } finally {
      setLoading(false);
    }
  }

  function openCreate() {
    setEditing(null);
    setActiveLangTab('vi');
    setForm({
      ...EMPTY_FORM,
      category_id: cats[0]?.id ? String(cats[0].id) : '',
    });
    setFormErrors({});
    setFormError('');
    setModalOpen(true);
  }

  async function openEdit(item) {
    setEditing(item);
    setActiveLangTab('vi');
    setForm({
      name: item.name || '',
      description: item.description || '',
      price: String(item.price ?? ''),
      category_id: String(item.category_id ?? ''),
      image_url: item.image_url || '',
      is_available: Boolean(item.is_available),
      en_name: '',
      en_description: '',
    });
    setFormErrors({});
    setFormError('');
    setModalOpen(true);

    try {
      const translations = await getItemTranslations(item.id);
      const enRow = Array.isArray(translations)
        ? translations.find((t) => t.lang_code === 'en')
        : translations?.en;
      if (enRow) {
        setForm((prev) => ({
          ...prev,
          en_name: enRow.name || '',
          en_description: enRow.description || '',
        }));
      }
    } catch {
      /* Giữ form trống nếu chưa có bản dịch */
    }
  }

  async function handleSave(e) {
    e.preventDefault();
    const errs = {};
    if (!form.name.trim()) errs.name = 'Tên món ăn là bắt buộc';
    if (form.price === '' || Number(form.price) < 0) errs.price = 'Giá phải >= 0';
    if (!form.category_id) errs.category_id = 'Vui lòng chọn danh mục';
    if (form.en_name.trim().length > 150) errs.en_name = 'Tên tiếng Anh tối đa 150 ký tự';
    if (form.en_description.trim().length > 500) errs.en_description = 'Mô tả tiếng Anh tối đa 500 ký tự';

    setFormErrors(errs);
    if (Object.keys(errs).length > 0) {
      if (errs.name || errs.price || errs.category_id) setActiveLangTab('vi');
      else setActiveLangTab('en');
      return;
    }

    setSaving(true);
    setFormError('');
    const payload = {
      name: form.name.trim(),
      description: form.description.trim() || null,
      price: Number(form.price),
      category_id: Number(form.category_id),
      image_url: form.image_url.trim() || null,
      is_available: form.is_available,
    };

    try {
      const saved = editing
        ? await updateMenuItem(editing.id, payload)
        : await createMenuItem(payload);

      const itemId = saved?.id || editing?.id;
      if (itemId && form.en_name.trim()) {
        await upsertItemTranslation(itemId, 'en', {
          name: form.en_name.trim(),
          description: form.en_description.trim() || null,
        });
      }

      setModalOpen(false);
      reload();
    } catch (err) {
      setFormError(err.response?.data?.error?.message || err.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleAvailable(item) {
    setError('');
    try {
      await setAvailability(item.id, !item.is_available);
      reload();
    } catch (err) {
      setError(err.response?.data?.error?.message || err.message);
    }
  }

  const catMap = useMemo(
    () => Object.fromEntries(cats.map((c) => [c.id, c.name])),
    [cats],
  );

  const visibleItems = useMemo(() => {
    const list = data.items || [];
    if (!filterAvail) return list;
    const expected = filterAvail === '1';
    return list.filter((i) => Boolean(i.is_available) === expected);
  }, [data.items, filterAvail]);

  const columns = [
    {
      key: 'name',
      label: 'Món ăn',
      sortable: true,
      render: (item) => (
        <div className="d-flex align-items-center adm-gap-2">
          {item.image_url ? (
            <img
              src={resolveImage(item.image_url)}
              alt={item.name}
              className="adm-menu-thumb"
              onError={(e) => {
                e.target.style.display = 'none';
              }}
            />
          ) : (
            <div className="adm-menu-thumb adm-menu-thumb--placeholder" aria-hidden="true">
              <i className="fas fa-utensils" />
            </div>
          )}
          <div style={{ minWidth: 0 }}>
            <div className="adm-fw-600">{item.name}</div>
            {item.description && (
              <div className="adm-avatar-chip__sub text-truncate" style={{ maxWidth: 240 }}>
                {item.description}
              </div>
            )}
          </div>
        </div>
      ),
    },
    {
      key: 'category_id',
      label: 'Danh mục',
      sortable: true,
      sortValue: (i) => catMap[i.category_id] || i.category_name || '',
      render: (item) => (
        <StatusBadge
          status="MUTED"
          variant="muted"
          label={catMap[item.category_id] || item.category_name || '—'}
        />
      ),
    },
    {
      key: 'price',
      label: 'Giá bán',
      align: 'right',
      sortable: true,
      render: (item) => <span className="adm-fw-700">{formatVND(item.price)}</span>,
    },
    {
      key: 'is_available',
      label: 'Phục vụ',
      align: 'center',
      sortable: true,
      render: (item) => (
        <label className="adm-toggle-label justify-content-center mb-0">
          <input
            type="checkbox"
            className="sr-only"
            checked={Boolean(item.is_available)}
            onChange={() => handleToggleAvailable(item)}
            aria-label={`Bật hoặc tắt phục vụ món ${item.name}`}
          />
          <span className={`adm-toggle${item.is_available ? ' adm-toggle--on' : ''}`}>
            <span className="adm-toggle__thumb" />
          </span>
        </label>
      ),
    },
    {
      key: 'actions',
      label: 'Thao tác',
      align: 'right',
      searchable: false,
      render: (item) => (
        <button
          type="button"
          className="adm-btn adm-btn--outline adm-btn--sm"
          onClick={() => openEdit(item)}
        >
          <i className="fas fa-pen" aria-hidden="true" /> Sửa & Dịch
        </button>
      ),
    },
  ];

  return (
    <div>
      <div className="adm-page-header">
        <div className="adm-page-header__left">
          <h1 className="adm-page-title">Thực đơn món ăn</h1>
          <p className="adm-page-subtitle">
            Quản lý món ăn, giá, bật/tắt trạng thái phục vụ (không xóa cứng) và bản dịch tiếng Anh
          </p>
        </div>
        <div className="adm-page-header__actions">
          <button type="button" className="adm-btn adm-btn--primary" onClick={openCreate}>
            <i className="fas fa-plus" aria-hidden="true" /> Thêm món ăn
          </button>
        </div>
      </div>

      <DataTable
        columns={columns}
        rows={visibleItems}
        loading={loading}
        error={error}
        filterTabs={AVAILABILITY_TABS}
        activeTab={filterAvail}
        onTabChange={setFilterAvail}
        searchable
        searchValue={search}
        onSearchChange={(val) => {
          setLoading(true);
          setSearch(val);
          setPage(1);
        }}
        searchPlaceholder="Tìm tên món, mô tả..."
        toolbarExtra={
          <select
            className="adm-select"
            style={{ width: 170 }}
            aria-label="Lọc theo danh mục"
            value={filterCat}
            onChange={(e) => {
              setLoading(true);
              setFilterCat(e.target.value);
              setPage(1);
            }}
          >
            <option value="">Tất cả danh mục</option>
            {cats.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        }
        page={page}
        pageSize={pageSize}
        total={data.meta?.total ?? 0}
        onPageChange={(next) => {
          setLoading(true);
          setPage(next);
        }}
        emptyIcon="fas fa-utensils"
        emptyTitle="Chưa có món ăn phù hợp"
      />

      {modalOpen && (
        <FormModal
          title={editing ? `Chỉnh sửa: ${editing.name}` : 'Thêm món ăn mới'}
          onClose={() => setModalOpen(false)}
          onSubmit={handleSave}
          submitLabel={editing ? 'Lưu thay đổi' : 'Thêm món ăn'}
          loading={saving}
          maxWidth={580}
        >
          {formError && <AlertBox type="error">{formError}</AlertBox>}

          <BilingualTabs
            activeTab={activeLangTab}
            onChange={setActiveLangTab}
            viContent={
              <>
                <div className="row">
                  <div className="col-12 col-md-8">
                    <div className="adm-form-group">
                      <label htmlFor="mi-name-vi" className="adm-label">
                        Tên món (Tiếng Việt) *
                      </label>
                      <input
                        id="mi-name-vi"
                        className={`adm-input${formErrors.name ? ' error' : ''}`}
                        value={form.name}
                        onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                        disabled={saving}
                        placeholder="Phở bò đặc biệt..."
                      />
                      {formErrors.name && <div className="adm-error-msg">{formErrors.name}</div>}
                    </div>
                  </div>
                  <div className="col-12 col-md-4">
                    <div className="adm-form-group">
                      <label htmlFor="mi-price" className="adm-label">
                        Giá (VNĐ) *
                      </label>
                      <input
                        id="mi-price"
                        type="number"
                        min="0"
                        className={`adm-input${formErrors.price ? ' error' : ''}`}
                        value={form.price}
                        onChange={(e) => setForm((f) => ({ ...f, price: e.target.value }))}
                        disabled={saving}
                      />
                      {formErrors.price && <div className="adm-error-msg">{formErrors.price}</div>}
                    </div>
                  </div>
                </div>

                <div className="adm-form-group">
                  <label htmlFor="mi-category" className="adm-label">
                    Danh mục *
                  </label>
                  <select
                    id="mi-category"
                    className={`adm-select${formErrors.category_id ? ' error' : ''}`}
                    value={form.category_id}
                    onChange={(e) => setForm((f) => ({ ...f, category_id: e.target.value }))}
                    disabled={saving}
                  >
                    <option value="">— Chọn danh mục —</option>
                    {cats.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                  {formErrors.category_id && (
                    <div className="adm-error-msg">{formErrors.category_id}</div>
                  )}
                </div>

                <div className="adm-form-group">
                  <label htmlFor="mi-desc-vi" className="adm-label">
                    Mô tả (Tiếng Việt)
                  </label>
                  <textarea
                    id="mi-desc-vi"
                    className="adm-textarea"
                    rows={2}
                    value={form.description}
                    onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                    disabled={saving}
                  />
                </div>

                <div className="adm-form-group">
                  <label htmlFor="mi-image-url" className="adm-label">
                    Đường dẫn ảnh (image_url)
                  </label>
                  <input
                    id="mi-image-url"
                    className="adm-input"
                    value={form.image_url}
                    onChange={(e) => setForm((f) => ({ ...f, image_url: e.target.value }))}
                    placeholder="/images/our-menu-01.jpg hoặc https://..."
                    disabled={saving}
                  />
                  <small className="form-text text-muted mt-1">
                    Upload trực tiếp file ảnh món ăn: <strong>cần backend</strong> (hiện nhập URL hoặc đường dẫn tĩnh).
                  </small>
                  {form.image_url.trim() && (
                    <img
                      src={resolveImage(form.image_url)}
                      alt="Xem trước"
                      className="mt-2 rounded border"
                      style={{ width: 72, height: 72, objectFit: 'cover' }}
                      onError={(e) => {
                        e.target.style.display = 'none';
                      }}
                    />
                  )}
                </div>

                <div className="form-check">
                  <input
                    id="mi-avail"
                    type="checkbox"
                    className="form-check-input"
                    checked={form.is_available}
                    onChange={(e) => setForm((f) => ({ ...f, is_available: e.target.checked }))}
                    disabled={saving}
                  />
                  <label htmlFor="mi-avail" className="form-check-label">
                    Đang mở bán (hiển thị trên thực đơn)
                  </label>
                </div>
              </>
            }
            enContent={
              <>
                <div className="adm-form-group">
                  <label htmlFor="mi-name-en" className="adm-label">
                    Dish Name (English)
                  </label>
                  <input
                    id="mi-name-en"
                    className={`adm-input${formErrors.en_name ? ' error' : ''}`}
                    value={form.en_name}
                    onChange={(e) => setForm((f) => ({ ...f, en_name: e.target.value }))}
                    placeholder="Special Beef Pho..."
                    disabled={saving}
                  />
                  {formErrors.en_name && <div className="adm-error-msg">{formErrors.en_name}</div>}
                </div>

                <div className="adm-form-group mb-0">
                  <label htmlFor="mi-desc-en" className="adm-label">
                    Description (English)
                  </label>
                  <textarea
                    id="mi-desc-en"
                    className={`adm-textarea${formErrors.en_description ? ' error' : ''}`}
                    rows={3}
                    value={form.en_description}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, en_description: e.target.value }))
                    }
                    disabled={saving}
                  />
                  {formErrors.en_description && (
                    <div className="adm-error-msg">{formErrors.en_description}</div>
                  )}
                </div>
              </>
            }
          />
        </FormModal>
      )}
    </div>
  );
}
