// src/admin/pages/MenuItemsPage.jsx
// CRUD món ăn: lọc danh mục/tình trạng, bật/tắt is_available (không xóa cứng), preview ảnh, bản dịch EN

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  createMenuItem,
  getCategories,
  getItemRecipe,
  getItemTranslations,
  getMenuItems,
  getWebsiteMenuItems,
  setAvailability,
  setWebsiteMenuSection,
  updateItemRecipe,
  updateMenuItem,
  upsertItemTranslation,
} from '../services/menuService.js';
import { getIngredients } from '../services/inventoryService.js';
import ImageUploadField from '../components/ImageUploadField.jsx';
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

  // Recipe modal
  const [recipeItem, setRecipeItem] = useState(null);
  const [ingredientsList, setIngredientsList] = useState([]);
  const [recipeRows, setRecipeRows] = useState([]);
  const [recipeSaving, setRecipeSaving] = useState(false);
  const [recipeError, setRecipeError] = useState('');

  // Website menu sections modal
  const [webMenuOpen, setWebMenuOpen] = useState(false);
  const [webSection, setWebSection] = useState('starters');
  const [webMenuItems, setWebMenuItems] = useState([]);
  const [webSelectedIds, setWebSelectedIds] = useState([]);
  const [webSaving, setWebSaving] = useState(false);
  const [webError, setWebError] = useState('');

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

  async function openRecipeModal(item) {
    setRecipeItem(item);
    setRecipeError('');
    try {
      const [rec, ings] = await Promise.all([
        getItemRecipe(item.id),
        ingredientsList.length ? Promise.resolve(ingredientsList) : getIngredients(),
      ]);
      setIngredientsList(Array.isArray(ings) ? ings : []);
      setRecipeRows(
        (rec || []).map((r) => ({
          ingredient_id: String(r.ingredient_id),
          quantity: String(r.quantity),
        }))
      );
    } catch (err) {
      setRecipeError(err.response?.data?.error?.message || err.message);
    }
  }

  async function handleRecipeSave(e) {
    e.preventDefault();
    if (!recipeItem) return;
    setRecipeSaving(true);
    setRecipeError('');
    try {
      const payload = recipeRows
        .filter((r) => r.ingredient_id && Number(r.quantity) > 0)
        .map((r) => ({
          ingredient_id: Number(r.ingredient_id),
          quantity: Number(r.quantity),
        }));
      await updateItemRecipe(recipeItem.id, payload);
      setRecipeItem(null);
    } catch (err) {
      setRecipeError(err.response?.data?.error?.message || err.message);
    } finally {
      setRecipeSaving(false);
    }
  }

  async function openWebMenuModal(initialSection = 'starters') {
    setWebMenuOpen(true);
    setWebSection(initialSection);
    setWebError('');
    try {
      const rows = await getWebsiteMenuItems();
      setWebMenuItems(rows || []);
      setWebSelectedIds((rows || []).filter((r) => r.section === initialSection).map((r) => r.menu_item_id));
    } catch (err) {
      setWebError(err.response?.data?.error?.message || err.message);
    }
  }

  function handleChangeWebSection(nextSec) {
    setWebSection(nextSec);
    setWebSelectedIds(webMenuItems.filter((r) => r.section === nextSec).map((r) => r.menu_item_id));
  }

  async function handleSaveWebMenu(e) {
    e.preventDefault();
    setWebSaving(true);
    setWebError('');
    try {
      const updated = await setWebsiteMenuSection(
        webSection,
        webSelectedIds.map((menuItemId, idx) => ({ menu_item_id: menuItemId, sort_order: idx + 1 }))
      );
      setWebMenuItems(updated || []);
      setWebMenuOpen(false);
    } catch (err) {
      setWebError(err.response?.data?.error?.message || err.message);
    } finally {
      setWebSaving(false);
    }
  }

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
        <div className="d-flex justify-content-end adm-gap-2">
          <button
            type="button"
            className="adm-btn adm-btn--outline adm-btn--sm"
            onClick={() => openRecipeModal(item)}
          >
            <i className="fas fa-mortar-pestle" aria-hidden="true" /> Công thức
          </button>
          <button
            type="button"
            className="adm-btn adm-btn--outline adm-btn--sm"
            onClick={() => openEdit(item)}
          >
            <i className="fas fa-pen" aria-hidden="true" /> Sửa & Dịch
          </button>
        </div>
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
          <button type="button" className="adm-btn adm-btn--outline adm-btn--sm" onClick={() => openWebMenuModal('starters')}>
            <i className="fas fa-globe" aria-hidden="true" /> Menu Web
          </button>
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

                <ImageUploadField
                  label="Hình ảnh món ăn"
                  value={form.image_url}
                  onChange={(url) => setForm((f) => ({ ...f, image_url: url }))}
                  disabled={saving}
                  placeholder="/images/our-menu-01.jpg hoặc tải ảnh..."
                />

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

      {recipeItem && (
        <FormModal
          title={`Công thức: ${recipeItem.name}`}
          onClose={() => !recipeSaving && setRecipeItem(null)}
          onSubmit={handleRecipeSave}
          submitLabel="Lưu công thức"
          loading={recipeSaving}
          maxWidth={560}
        >
          {recipeError && <AlertBox type="error">{recipeError}</AlertBox>}
          <div className="mb-3">
            {recipeRows.map((row, idx) => (
              <div key={idx} className="row align-items-center mb-2">
                <div className="col-6">
                  <select
                    className="adm-select"
                    value={row.ingredient_id}
                    onChange={(e) => {
                      const next = [...recipeRows];
                      next[idx] = { ...next[idx], ingredient_id: e.target.value };
                      setRecipeRows(next);
                    }}
                    disabled={recipeSaving}
                  >
                    <option value="">— Chọn nguyên liệu —</option>
                    {ingredientsList.map((ing) => (
                      <option key={ing.id} value={ing.id}>
                        {ing.name} ({ing.unit})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="col-4">
                  <input
                    type="number"
                    step="0.001"
                    min="0.001"
                    className="adm-input"
                    placeholder="Định lượng"
                    value={row.quantity}
                    onChange={(e) => {
                      const next = [...recipeRows];
                      next[idx] = { ...next[idx], quantity: e.target.value };
                      setRecipeRows(next);
                    }}
                    disabled={recipeSaving}
                  />
                </div>
                <div className="col-2 text-right">
                  <button
                    type="button"
                    className="adm-btn adm-btn--outline adm-btn--sm"
                    onClick={() => setRecipeRows(recipeRows.filter((_, i) => i !== idx))}
                    disabled={recipeSaving}
                  >
                    ×
                  </button>
                </div>
              </div>
            ))}
          </div>
          <button
            type="button"
            className="adm-btn adm-btn--outline adm-btn--sm"
            onClick={() => setRecipeRows([...recipeRows, { ingredient_id: '', quantity: '0.1' }])}
            disabled={recipeSaving}
          >
            <i className="fas fa-plus" aria-hidden="true" /> Thêm nguyên liệu
          </button>
        </FormModal>
      )}

      {webMenuOpen && (
        <FormModal
          title="Cấu hình hiển thị Menu Website (website_menu_items)"
          onClose={() => !webSaving && setWebMenuOpen(false)}
          onSubmit={handleSaveWebMenu}
          submitLabel="Lưu khối hiển thị"
          loading={webSaving}
          maxWidth={560}
        >
          {webError && <AlertBox type="error">{webError}</AlertBox>}
          <div className="adm-form-group">
            <label className="adm-label">Khối trang Menu</label>
            <select
              className="adm-select"
              value={webSection}
              onChange={(e) => handleChangeWebSection(e.target.value)}
              disabled={webSaving}
            >
              <option value="starters">Khai vị (starters)</option>
              <option value="mains">Món chính (mains)</option>
              <option value="drinks">Đồ uống (drinks)</option>
              <option value="desserts">Tráng miệng (desserts)</option>
              <option value="lunch">Bữa trưa (lunch)</option>
              <option value="dinner">Bữa tối (dinner)</option>
            </select>
          </div>
          <div style={{ maxHeight: 260, overflowY: 'auto', border: '1px solid var(--adm-border)', borderRadius: 8, padding: 10 }}>
            {(data.items || []).map((item) => {
              const checked = webSelectedIds.includes(item.id);
              return (
                <label key={item.id} className="d-flex align-items-center adm-gap-2 mb-2" style={{ cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={webSaving}
                    onChange={(e) => {
                      if (e.target.checked) setWebSelectedIds([...webSelectedIds, item.id]);
                      else setWebSelectedIds(webSelectedIds.filter((x) => x !== item.id));
                    }}
                  />
                  <span>{item.name}</span>
                  <span className="adm-text-muted" style={{ fontSize: 12 }}>({formatVND(item.price)})</span>
                </label>
              );
            })}
          </div>
        </FormModal>
      )}
    </div>
  );
}
