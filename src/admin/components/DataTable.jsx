// src/admin/components/DataTable.jsx
// Bảng dữ liệu tái sử dụng: pill filter tabs, tìm kiếm, lọc, sắp xếp cột, phân trang

import { useMemo, useState } from 'react';
import LoadingSpinner from './LoadingSpinner.jsx';
import EmptyState from './EmptyState.jsx';
import AlertBox from './AlertBox.jsx';
import Pagination from './Pagination.jsx';

export default function DataTable({
  columns = [],
  rows = [],
  rowKey = 'id',
  loading = false,
  error = '',
  emptyIcon = 'fas fa-inbox',
  emptyTitle = 'Chưa có dữ liệu',
  emptyHint = '',
  emptyAction = null,
  filterTabs = null,
  activeTab = '',
  onTabChange = null,
  searchable = false,
  searchValue,
  onSearchChange,
  searchPlaceholder = 'Tìm kiếm...',
  toolbarExtra = null,
  page = 1,
  pageSize = 10,
  total = null,
  onPageChange = null,
  onRowClick = null,
  rowClassName = null,
  caption = '',
}) {
  const [internalSearch, setInternalSearch] = useState('');
  const [sortState, setSortState] = useState({ key: null, dir: 'asc' });
  const [internalPage, setInternalPage] = useState(1);

  const isControlledSearch = searchValue !== undefined && typeof onSearchChange === 'function';
  const currentSearch = isControlledSearch ? searchValue : internalSearch;

  const isServerPaged = typeof onPageChange === 'function' && total !== null;
  const activePage = isServerPaged ? page : internalPage;

  function handleSearchInput(val) {
    if (isControlledSearch) {
      onSearchChange(val);
    } else {
      setInternalSearch(val);
      setInternalPage(1);
    }
  }

  function handleSort(colKey) {
    setSortState((prev) => {
      if (prev.key !== colKey) return { key: colKey, dir: 'asc' };
      if (prev.dir === 'asc') return { key: colKey, dir: 'desc' };
      return { key: null, dir: 'asc' };
    });
  }

  // Lọc client-side khi không truyền onSearchChange
  const filteredRows = useMemo(() => {
    if (isControlledSearch || !currentSearch.trim()) return rows;
    const q = currentSearch.trim().toLowerCase();
    return rows.filter((row) =>
      columns.some((col) => {
        if (col.searchable === false) return false;
        const val = typeof col.sortValue === 'function' ? col.sortValue(row) : row?.[col.key];
        return val !== null && val !== undefined && String(val).toLowerCase().includes(q);
      }),
    );
  }, [rows, columns, currentSearch, isControlledSearch]);

  // Sắp xếp trên danh sách hiện có
  const sortedRows = useMemo(() => {
    if (!sortState.key) return filteredRows;
    const col = columns.find((c) => c.key === sortState.key);
    if (!col) return filteredRows;

    const factor = sortState.dir === 'asc' ? 1 : -1;
    return [...filteredRows].sort((a, b) => {
      const va = typeof col.sortValue === 'function' ? col.sortValue(a) : a?.[col.key];
      const vb = typeof col.sortValue === 'function' ? col.sortValue(b) : b?.[col.key];
      if (va === vb) return 0;
      if (va === null || va === undefined) return 1;
      if (vb === null || vb === undefined) return -1;
      if (typeof va === 'number' && typeof vb === 'number') {
        return (va - vb) * factor;
      }
      return String(va).localeCompare(String(vb), 'vi', { numeric: true }) * factor;
    });
  }, [filteredRows, columns, sortState]);

  const effectiveTotal = isServerPaged ? total : sortedRows.length;
  const displayedRows = useMemo(() => {
    if (isServerPaged || !pageSize) return sortedRows;
    const start = (activePage - 1) * pageSize;
    return sortedRows.slice(start, start + pageSize);
  }, [sortedRows, isServerPaged, activePage, pageSize]);

  const showToolbar = Boolean(filterTabs?.length || searchable || toolbarExtra);
  const showPagination = !loading && effectiveTotal > 0 && (isServerPaged || effectiveTotal > pageSize);

  return (
    <div className="adm-card">
      {showToolbar && (
        <div className="adm-card__header">
          {/* Pill filter tabs bên trái */}
          <div className="adm-filter-tabs" role={filterTabs?.length ? 'tablist' : undefined}>
            {filterTabs?.map((tab) => {
              const isActive = activeTab === tab.value;
              return (
                <button
                  key={String(tab.value)}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  className={`adm-filter-tab${isActive ? ' active' : ''}`}
                  onClick={() => onTabChange?.(tab.value)}
                >
                  <span>{tab.label}</span>
                  {tab.count !== undefined && (
                    <span className="adm-filter-tab__count">{tab.count}</span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Search & bộ lọc bổ sung bên phải */}
          <div className="d-flex align-items-center flex-wrap adm-gap-2 ml-auto">
            {searchable && (
              <div className="adm-search-wrap">
                <i className="fas fa-search adm-search-icon" aria-hidden="true" />
                <input
                  type="search"
                  className="adm-input adm-input--search"
                  placeholder={searchPlaceholder}
                  aria-label={searchPlaceholder}
                  value={currentSearch}
                  onChange={(e) => handleSearchInput(e.target.value)}
                />
              </div>
            )}
            {toolbarExtra}
          </div>
        </div>
      )}

      {error && (
        <div className="p-3 pb-0">
          <AlertBox type="error">{error}</AlertBox>
        </div>
      )}

      {loading ? (
        <LoadingSpinner />
      ) : displayedRows.length === 0 ? (
        <EmptyState
          icon={emptyIcon}
          title={emptyTitle}
          hint={emptyHint}
          action={emptyAction}
        />
      ) : (
        <div className="table-responsive adm-table-wrap">
          <table className="table adm-table mb-0">
            {caption && <caption className="sr-only">{caption}</caption>}
            <thead>
              <tr>
                {columns.map((col) => {
                  const isSorted = sortState.key === col.key;
                  const alignClass = col.align === 'right' ? ' text-right' : col.align === 'center' ? ' text-center' : '';
                  return (
                    <th
                      key={col.key}
                      scope="col"
                      className={`${col.headerClassName || ''}${alignClass}`.trim()}
                      style={col.width ? { width: col.width } : undefined}
                      aria-sort={
                        col.sortable
                          ? isSorted
                            ? sortState.dir === 'asc'
                              ? 'ascending'
                              : 'descending'
                            : 'none'
                          : undefined
                      }
                    >
                      {col.sortable ? (
                        <button
                          type="button"
                          className="adm-sort-btn"
                          onClick={() => handleSort(col.key)}
                        >
                          <span>{col.label}</span>
                          <i
                            className={`fas ${
                              isSorted
                                ? sortState.dir === 'asc'
                                  ? 'fa-sort-up'
                                  : 'fa-sort-down'
                                : 'fa-sort'
                            } adm-sort-icon${isSorted ? ' active' : ''}`}
                            aria-hidden="true"
                          />
                        </button>
                      ) : (
                        col.label
                      )}
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {displayedRows.map((row, idx) => {
                const key = typeof rowKey === 'function' ? rowKey(row) : row?.[rowKey] ?? idx;
                const extraClass = typeof rowClassName === 'function' ? rowClassName(row) : '';
                return (
                  <tr
                    key={key}
                    className={`${onRowClick ? 'adm-row-clickable ' : ''}${extraClass}`.trim() || undefined}
                    onClick={onRowClick ? () => onRowClick(row) : undefined}
                  >
                    {columns.map((col) => {
                      const alignClass = col.align === 'right' ? ' text-right' : col.align === 'center' ? ' text-center' : '';
                      return (
                        <td
                          key={col.key}
                          className={`${col.cellClassName || ''}${alignClass}`.trim() || undefined}
                        >
                          {typeof col.render === 'function'
                            ? col.render(row, idx)
                            : row?.[col.key] ?? '—'}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {showPagination && (
        <Pagination
          page={activePage}
          total={effectiveTotal}
          pageSize={pageSize}
          onChange={(nextPage) => {
            if (isServerPaged) onPageChange(nextPage);
            else setInternalPage(nextPage);
          }}
        />
      )}
    </div>
  );
}
