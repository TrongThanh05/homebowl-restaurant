// src/components/reservation/MenuPreOrderTable.jsx
// Bảng danh sách món ăn đặt trước kèm hình ảnh, giá, số sao đánh giá, món bán chạy,
// bộ lọc giá / bán chạy / đánh giá sao và nút Chọn món / chỉnh số lượng trực tiếp.

import { useMemo, useState } from 'react';
import { useLanguage } from '../../i18n/languageContext.js';
import { getImage } from '../../utils/images.js';

function formatPriceVnd(value) {
  return `${Number(value || 0).toLocaleString('vi-VN')} ₫`;
}

function resolveMenuImage(imageUrl) {
  if (imageUrl) {
    if (imageUrl.startsWith('http') || imageUrl.startsWith('/')) {
      return imageUrl;
    }
    const local = getImage(imageUrl);
    if (local) return local;
  }
  return getImage('lunch-01.jpg') || '';
}

export default function MenuPreOrderTable({
  menuItems = [],
  loading = false,
  error = '',
  onRetry,
  selectedItems = [],
  onAddItem,
  onUpdateQty,
  onRemoveItem,
  preOrderTotal = 0,
  compact = false,
}) {
  const { t } = useLanguage();

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [priceFilter, setPriceFilter] = useState('ALL');
  const [priceSort, setPriceSort] = useState(null); // null | 'asc' | 'desc'
  const [minRating, setMinRating] = useState('0');
  const [onlyBestseller, setOnlyBestseller] = useState(false);

  const categories = useMemo(() => {
    const set = new Set();
    for (const item of menuItems) {
      if (item.category_name) set.add(item.category_name);
    }
    return Array.from(set);
  }, [menuItems]);

  const selectedQtyMap = useMemo(() => {
    const map = new Map();
    for (const item of selectedItems) {
      map.set(Number(item.menu_item_id), Number(item.quantity || 0));
    }
    return map;
  }, [selectedItems]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    const minStars = Number(minRating || 0);

    const list = menuItems.filter((item) => {
      if (q) {
        const hay = `${item.name || ''} ${item.description || ''} ${item.category_name || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (categoryFilter !== 'ALL' && item.category_name !== categoryFilter) {
        return false;
      }
      const price = Number(item.price || 0);
      if (priceFilter === 'UNDER_100' && price >= 100000) return false;
      if (priceFilter === '100_500' && (price < 100000 || price > 500000)) return false;
      if (priceFilter === 'OVER_500' && price <= 500000) return false;

      if (onlyBestseller && !item.is_bestseller) {
        return false;
      }
      const rating = Number(item.rating ?? 4.5);
      if (minStars > 0 && rating < minStars) return false;

      return true;
    });

    if (priceSort === 'asc') {
      return [...list].sort((a, b) => Number(a.price || 0) - Number(b.price || 0));
    }
    if (priceSort === 'desc') {
      return [...list].sort((a, b) => Number(b.price || 0) - Number(a.price || 0));
    }
    if (onlyBestseller) {
      return [...list].sort((a, b) => Number(b.total_sold || 0) - Number(a.total_sold || 0));
    }
    return list;
  }, [menuItems, search, categoryFilter, priceFilter, priceSort, minRating, onlyBestseller]);

  const hasActiveFilters =
    search.trim() !== '' ||
    categoryFilter !== 'ALL' ||
    priceFilter !== 'ALL' ||
    priceSort !== null ||
    minRating !== '0' ||
    onlyBestseller;

  const resetFilters = () => {
    setSearch('');
    setCategoryFilter('ALL');
    setPriceFilter('ALL');
    setPriceSort(null);
    setMinRating('0');
    setOnlyBestseller(false);
  };

  const togglePriceSort = () => {
    setPriceSort((prev) => (prev === 'asc' ? 'desc' : prev === 'desc' ? null : 'asc'));
  };

  return (
    <div className="bo2 bo-rad-10 bgwhite p-3 p-md-4 m-t-3 m-b-23">
      {/* Tiêu đề & tổng quan */}
      <div
        className="d-flex flex-wrap justify-content-between align-items-center mb-3"
        style={{ gap: '8px' }}
      >
        <div>
          <span className="txt9 font-weight-bold d-block">
            {t('booking.menuLabel')}
          </span>
          <span className="small text-muted">
            {t('booking.menuTableSubtitle')}
          </span>
        </div>

        <div className="small font-weight-bold" style={{ color: '#222222' }}>
          {selectedItems.length > 0 ? (
            <span className="text-danger">
              {t('booking.menuSelectedTitle')} ({selectedItems.length}) ·{' '}
              {formatPriceVnd(preOrderTotal)}
            </span>
          ) : (
            <span className="text-muted">
              {t('booking.menuCountLabel').replace('{count}', filteredItems.length)}
            </span>
          )}
        </div>
      </div>

      {/* Thanh bộ lọc: tìm kiếm, mức giá, số sao, danh mục, bán chạy */}
      <div className="mpo-filter-bar mb-3">
        <div className="mpo-search-wrap adm-search-wrap">
          <i className="fas fa-search adm-search-icon" aria-hidden="true" />
          <input
            type="search"
            className="form-control form-control-sm bo-rad-10 mpo-search-input"
            aria-label={t('booking.menuSearchLabel')}
            placeholder={t('booking.menuPlaceholder')}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <select
          className="form-control form-control-sm bo-rad-10 mpo-filter-select"
          aria-label={t('booking.menuFilterPrice')}
          value={priceFilter}
          onChange={(e) => setPriceFilter(e.target.value)}
        >
          <option value="ALL">{t('booking.menuPrice.ALL')}</option>
          <option value="UNDER_100">{t('booking.menuPrice.UNDER_100')}</option>
          <option value="100_500">{t('booking.menuPrice.100_500')}</option>
          <option value="OVER_500">{t('booking.menuPrice.OVER_500')}</option>
        </select>

        <select
          className="form-control form-control-sm bo-rad-10 mpo-filter-select"
          aria-label={t('booking.menuFilterRating')}
          value={minRating}
          onChange={(e) => setMinRating(e.target.value)}
        >
          <option value="0">{t('booking.menuRating.ALL')}</option>
          <option value="4.8">{t('booking.menuRating.4_8')}</option>
          <option value="4.5">{t('booking.menuRating.4_5')}</option>
          <option value="4.0">{t('booking.menuRating.4_0')}</option>
        </select>

        <select
          className="form-control form-control-sm bo-rad-10 mpo-filter-select"
          aria-label={t('booking.menuFilterCategory')}
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
        >
          <option value="ALL">{t('booking.menuCategoryAll')}</option>
          {categories.map((cat) => (
            <option key={cat} value={cat}>
              {cat}
            </option>
          ))}
        </select>

        <button
          type="button"
          className={`btn btn-sm bo-rad-10 mpo-bestseller-btn ${
            onlyBestseller ? 'btn-danger text-white' : 'btn-outline-danger'
          }`}
          aria-pressed={onlyBestseller}
          onClick={() => setOnlyBestseller((prev) => !prev)}
        >
          <i className="fa fa-fire mr-1" aria-hidden="true" />
          {t('booking.menuBestsellerFilter')}
        </button>
      </div>

      {/* Trạng thái tải / lỗi / danh sách bảng */}
      {loading ? (
        <div className="text-center py-4 small text-muted" role="status">
          <span
            className="spinner-border spinner-border-sm text-danger mr-2"
            aria-hidden="true"
          />
          {t('booking.menuLoading')}
        </div>
      ) : error ? (
        <div
          className="alert alert-danger d-flex justify-content-between align-items-center mb-0 py-2"
          role="alert"
        >
          <span className="small">{t('booking.menuLoadError')}</span>
          {onRetry && (
            <button
              type="button"
              className="btn btn-sm btn-outline-danger"
              onClick={onRetry}
            >
              {t('booking.menuRetry')}
            </button>
          )}
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="text-center py-4 border rounded bg-light">
          <p className="small text-muted mb-2">{t('booking.menuEmpty')}</p>
          {hasActiveFilters && (
            <button
              type="button"
              className="btn btn-sm btn-outline-secondary"
              onClick={resetFilters}
            >
              {t('booking.menuResetFilters')}
            </button>
          )}
        </div>
      ) : (
        <div
          className="table-responsive border rounded"
          style={{ maxHeight: compact ? '280px' : '380px', overflowY: 'auto' }}
        >
          <table className="table table-hover mb-0" aria-label={t('booking.menuLabel')}>
            <thead
              style={{
                position: 'sticky',
                top: 0,
                backgroundColor: '#f8f9fa',
                zIndex: 1,
              }}
            >
              <tr className="small text-muted">
                <th scope="col" className="border-top-0">
                  {t('booking.menuColDish')}
                </th>
                <th
                  scope="col"
                  className="border-top-0 text-right"
                  style={{ width: '130px' }}
                  aria-sort={
                    priceSort === 'asc'
                      ? 'ascending'
                      : priceSort === 'desc'
                        ? 'descending'
                        : 'none'
                  }
                >
                  <button
                    type="button"
                    className="mpo-sort-btn adm-sort-btn"
                    aria-label={t('booking.menuSortPriceLabel')}
                    onClick={togglePriceSort}
                  >
                    <span>{t('booking.menuColPrice')}</span>
                    <i
                      className={`fas ${
                        priceSort === 'asc'
                          ? 'fa-sort-up'
                          : priceSort === 'desc'
                            ? 'fa-sort-down'
                            : 'fa-sort'
                      } adm-sort-icon${priceSort ? ' active' : ''}`}
                      aria-hidden="true"
                    />
                  </button>
                </th>
                <th scope="col" className="border-top-0 text-right" style={{ width: '140px' }}>
                  {t('booking.menuColAction')}
                </th>
              </tr>
            </thead>
            <tbody>
              {filteredItems.map((item) => {
                const qty = selectedQtyMap.get(Number(item.id)) || 0;
                const isSelected = qty > 0;
                const ratingVal = Number(item.rating ?? 4.5).toFixed(1);
                const isBest = Boolean(item.is_bestseller);
                const imgSrc = resolveMenuImage(item.image_url);

                return (
                  <tr
                    key={item.id}
                    style={
                      isSelected
                        ? { backgroundColor: '#fff5f5' }
                        : undefined
                    }
                  >
                    <td className="align-middle">
                      <div className="d-flex align-items-center" style={{ gap: '12px' }}>
                        <img
                          src={imgSrc}
                          alt={item.name}
                          width={56}
                          height={56}
                          style={{
                            width: '56px',
                            height: '56px',
                            objectFit: 'cover',
                            borderRadius: '8px',
                            flexShrink: 0,
                            border: '1px solid #ececec',
                          }}
                        />
                        <div style={{ minWidth: 0 }}>
                          <div
                            className="font-weight-bold"
                            style={{ color: '#222222', fontSize: '14px' }}
                          >
                            {item.name}
                          </div>
                          {item.description && !compact && (
                            <div
                              className="small text-muted text-truncate"
                              style={{ maxWidth: '360px' }}
                            >
                              {item.description}
                            </div>
                          )}
                          <div
                            className="d-flex flex-wrap align-items-center mt-1"
                            style={{ gap: '6px' }}
                          >
                            <span
                              className="badge"
                              style={{
                                backgroundColor: '#fffbeb',
                                color: '#b45309',
                                border: '1px solid #fde68a',
                                fontWeight: 600,
                              }}
                            >
                              ★ {ratingVal}
                            </span>
                            {isBest && (
                              <span
                                className="badge"
                                style={{
                                  backgroundColor: '#fff1f0',
                                  color: '#ec1d25',
                                  border: '1px solid #fecaca',
                                  fontWeight: 600,
                                }}
                              >
                                {t('booking.menuBestsellerBadge')}
                              </span>
                            )}
                            {item.category_name && (
                              <span className="small text-muted">
                                {item.category_name}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </td>

                    <td
                      className="align-middle text-right font-weight-bold"
                      style={{
                        color: '#222222',
                        fontVariantNumeric: 'tabular-nums',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {formatPriceVnd(item.price)}
                    </td>

                    <td className="align-middle text-right">
                      {isSelected ? (
                        <div
                          className="d-inline-flex align-items-center justify-content-end"
                          style={{ gap: '4px' }}
                        >
                          <button
                            type="button"
                            className="btn btn-sm btn-outline-secondary px-2 py-0"
                            aria-label={`Giảm ${item.name}`}
                            onClick={() => onUpdateQty?.(item.id, qty - 1)}
                          >
                            -
                          </button>
                          <span
                            className="small font-weight-bold px-2"
                            style={{ minWidth: '24px', textAlign: 'center' }}
                          >
                            {qty}
                          </span>
                          <button
                            type="button"
                            className="btn btn-sm btn-outline-secondary px-2 py-0"
                            aria-label={`Tăng ${item.name}`}
                            onClick={() => onUpdateQty?.(item.id, qty + 1)}
                          >
                            +
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm btn-outline-danger px-2 py-0 ml-1"
                            aria-label={`${t('booking.menuRemove')} ${item.name}`}
                            onClick={() => onRemoveItem?.(item.id)}
                          >
                            ×
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          className="btn btn-sm btn-outline-danger bo-rad-10 px-3"
                          aria-label={`${t('booking.menuSelectBtn')} ${item.name}`}
                          onClick={() => onAddItem?.(item.id)}
                        >
                          {t('booking.menuSelectBtn')}
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Tóm tắt nhanh các món đã chọn */}
      {selectedItems.length > 0 && (
        <div
          className="mt-3 pt-2 border-top d-flex flex-wrap justify-content-between align-items-center"
          style={{ gap: '8px' }}
        >
          <div className="d-flex flex-wrap" style={{ gap: '6px' }}>
            {selectedItems.map((item) => (
              <span
                key={item.menu_item_id}
                className="badge badge-light border px-2 py-1 d-inline-flex align-items-center"
                style={{ gap: '6px', fontSize: '12px' }}
              >
                <span>
                  {item.name} × {item.quantity}
                </span>
                <button
                  type="button"
                  className="btn btn-link btn-sm p-0 text-danger"
                  style={{ lineHeight: 1 }}
                  aria-label={`${t('booking.menuRemove')} ${item.name}`}
                  onClick={() => onRemoveItem?.(item.menu_item_id)}
                >
                  ×
                </button>
              </span>
            ))}
          </div>
          <div className="small font-weight-bold text-danger">
            {t('booking.menuTotalLabel')}: {formatPriceVnd(preOrderTotal)}
          </div>
        </div>
      )}
    </div>
  );
}
