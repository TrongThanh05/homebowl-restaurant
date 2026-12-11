// src/components/reservation/TableLayoutSelector.jsx
// Sơ đồ bàn lấy từ API (/api/restaurant/layout & /api/reservations/availability)
// Cho phép xem sơ đồ theo khu vực/tầng và chọn nhiều bàn còn trống cho khung giờ đã chọn

import { useMemo, useState } from 'react';
import { useLanguage } from '../../i18n/languageContext.js';

const AREAS = ['Tầng 1', 'Tầng 2', 'Sân vườn'];

const AREA_FLOOR_MAP = {
  'Tầng 1': 'Tầng 1',
  'Tầng 2': 'Tầng 2',
  'Sân vườn': 'Ngoại thất',
};

const TABLE_TYPE_BADGE_MAP = {
  VIP: 'badge-warning text-dark',
  OUTDOOR: 'badge-info',
  STANDARD: 'badge-light border text-secondary',
};

export default function TableLayoutSelector({
  tables = [],
  layoutItems = [],
  selectedTableIds = [],
  onToggleTable,
  guests = 1,
  loading = false,
  error = '',
  onRetry,
  validationError = '',
}) {
  const { t } = useLanguage();
  const [activeArea, setActiveArea] = useState('Tầng 1');
  const [typeFilter, setTypeFilter] = useState('ALL');

  const tablesByArea = useMemo(() => {
    const grouped = { 'Tầng 1': [], 'Tầng 2': [], 'Sân vườn': [] };
    for (const tbl of tables) {
      const key = grouped[tbl.area] ? tbl.area : 'Tầng 1';
      grouped[key].push(tbl);
    }
    return grouped;
  }, [tables]);

  const availableCountByArea = useMemo(() => {
    const counts = {};
    for (const area of AREAS) {
      counts[area] = (tablesByArea[area] || []).filter(
        (tbl) => tbl.is_available,
      ).length;
    }
    return counts;
  }, [tablesByArea]);

  const activeTables = useMemo(() => {
    const areaTables = tablesByArea[activeArea] || [];
    if (typeFilter === 'ALL') return areaTables;
    return areaTables.filter(
      (tbl) => (tbl.table_type || 'STANDARD') === typeFilter,
    );
  }, [tablesByArea, activeArea, typeFilter]);
  const activeFloor = AREA_FLOOR_MAP[activeArea] || activeArea;
  const activeDecorItems = useMemo(
    () =>
      layoutItems.filter(
        (item) => item.floor === activeFloor && item.item_type !== 'BÀN_ĂN',
      ),
    [layoutItems, activeFloor],
  );

  const layoutTableCoords = useMemo(() => {
    const map = new Map();
    for (const item of layoutItems) {
      if (item.table_id) map.set(item.table_id, item);
    }
    return map;
  }, [layoutItems]);

  const selectedTables = useMemo(
    () => tables.filter((tbl) => selectedTableIds.includes(tbl.id)),
    [tables, selectedTableIds],
  );
  const totalSelectedCapacity = selectedTables.reduce(
    (sum, tbl) => sum + Number(tbl.capacity || 0),
    0,
  );
  const totalAvailableCount = tables.filter((tbl) => tbl.is_available).length;

  return (
    <div className="bo2 bo-rad-10 bgwhite p-3 p-md-4 m-t-3 m-b-23">
      <div
        className="d-flex flex-wrap justify-content-between align-items-center mb-3"
        style={{ gap: '8px' }}
      >
        <div>
          <span className="txt9 font-weight-bold d-block mb-1">
            {t('booking.layout.title')}
          </span>
          <p className="text-muted small mb-0">
            {t('booking.layout.subtitle')}
          </p>
        </div>

        <div className="d-flex flex-wrap align-items-center" style={{ gap: '8px' }}>
          <div
            className="btn-group btn-group-sm"
            role="group"
            aria-label={t('booking.layout.areaTabs')}
          >
            {AREAS.map((area) => (
              <button
                key={area}
                type="button"
                className={`btn ${activeArea === area ? 'btn-danger' : 'btn-outline-secondary'}`}
                onClick={() => setActiveArea(area)}
                aria-pressed={activeArea === area}
              >
                {area} ({availableCountByArea[area] ?? 0})
              </button>
            ))}
          </div>

          <select
            className="form-control form-control-sm"
            style={{ width: 'auto', minWidth: 140 }}
            aria-label={t('booking.tableTypeFilter.ALL')}
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
          >
            <option value="ALL">{t('booking.tableTypeFilter.ALL')}</option>
            <option value="STANDARD">{t('booking.tableType.STANDARD')}</option>
            <option value="VIP">{t('booking.tableType.VIP')}</option>
            <option value="OUTDOOR">{t('booking.tableType.OUTDOOR')}</option>
          </select>
        </div>
      </div>

      {/* Chú thích trạng thái bàn */}
      <div
        className="d-flex flex-wrap small text-secondary mb-3"
        style={{ gap: '16px' }}
      >
        <span>
          <span
            className="d-inline-block rounded-circle bg-success mr-1"
            style={{ width: 10, height: 10 }}
          />
          {t('booking.layout.available')}
        </span>
        <span>
          <span
            className="d-inline-block rounded-circle bg-danger mr-1"
            style={{ width: 10, height: 10 }}
          />
          {t('booking.layout.selected')}
        </span>
        <span>
          <span
            className="d-inline-block rounded-circle bg-warning mr-1"
            style={{ width: 10, height: 10 }}
          />
          {t('booking.layout.busy')}
        </span>
        <span>
          <span
            className="d-inline-block rounded-circle bg-secondary mr-1"
            style={{ width: 10, height: 10 }}
          />
          {t('booking.layout.outOfService')}
        </span>
      </div>

      {loading ? (
        <div className="text-center py-4" role="status" aria-live="polite">
          <div
            className="spinner-border spinner-border-sm text-danger mr-2"
            aria-hidden="true"
          />
          <span>{t('booking.layout.loading')}</span>
        </div>
      ) : error ? (
        <div
          className="alert alert-danger d-flex justify-content-between align-items-center mb-0"
          role="alert"
        >
          <span>{error}</span>
          {onRetry && (
            <button
              type="button"
              className="btn btn-sm btn-outline-danger"
              onClick={onRetry}
            >
              {t('booking.layout.retry')}
            </button>
          )}
        </div>
      ) : tables.length === 0 ? (
        <div className="alert alert-info mb-0" role="status">
          {t('booking.layout.empty')}
        </div>
      ) : (
        <>
          {totalAvailableCount === 0 && (
            <div className="alert alert-warning mb-3" role="status">
              {t('booking.layout.noTablesAtSlot')}
            </div>
          )}

          {/* Sơ đồ 2D minh họa vị trí từ RestaurantArchitecture */}
          <div className="mb-3 p-2 bg-light border rounded">
            <svg
              viewBox="0 0 600 220"
              className="w-100"
              style={{ maxHeight: '220px' }}
              role="img"
              aria-label={`${t('booking.layout.mapLabel')} ${activeArea}`}
            >
              <rect
                x="10"
                y="10"
                width="580"
                height="200"
                rx="8"
                fill="#ffffff"
                stroke="#dee2e6"
                strokeWidth="1.5"
              />
              <text x="24" y="32" fontSize="13" fontWeight="600" fill="#495057">
                {activeArea}
              </text>

              {activeDecorItems.map((item, idx) => {
                const x = Math.max(
                  45,
                  Math.min(540, 300 + (Number(item.pos_x) || 0) * 18),
                );
                const y = Math.max(
                  55,
                  Math.min(185, 115 + (Number(item.pos_z) || 0) * 10),
                );
                return (
                  <g key={item.id ?? `decor-${idx}`}>
                    <rect
                      x={x - 26}
                      y={y - 12}
                      width="52"
                      height="24"
                      rx="4"
                      fill="#f1f5f9"
                      stroke="#cbd5e1"
                    />
                    <text
                      x={x}
                      y={y + 4}
                      textAnchor="middle"
                      fontSize="9"
                      fill="#475569"
                    >
                      {item.label || item.item_type}
                    </text>
                  </g>
                );
              })}

              {activeTables.map((table, idx) => {
                const coord = layoutTableCoords.get(table.id);
                const fallbackCol = idx % 4;
                const fallbackRow = Math.floor(idx / 4);
                const x = coord
                  ? Math.max(
                      50,
                      Math.min(545, 300 + (Number(coord.pos_x) || 0) * 18),
                    )
                  : 110 + fallbackCol * 125;
                const y = coord
                  ? Math.max(
                      55,
                      Math.min(180, 115 + (Number(coord.pos_z) || 0) * 10),
                    )
                  : 75 + fallbackRow * 65;
                const isSelected = selectedTableIds.includes(table.id);
                const fill = isSelected
                  ? '#dc3545'
                  : table.is_available
                    ? '#28a745'
                    : table.status === 'OUT_OF_SERVICE'
                      ? '#6c757d'
                      : '#ffc107';
                const textColor =
                  !isSelected &&
                  !table.is_available &&
                  table.status !== 'OUT_OF_SERVICE'
                    ? '#212529'
                    : '#ffffff';

                return (
                  <g
                    key={`svg-${table.id}`}
                    style={{
                      cursor: table.is_available ? 'pointer' : 'not-allowed',
                    }}
                    onClick={() =>
                      table.is_available && onToggleTable?.(table.id)
                    }
                  >
                    <rect
                      x={x - 32}
                      y={y - 18}
                      width="64"
                      height="36"
                      rx="6"
                      fill={fill}
                      stroke={isSelected ? '#7f1d1d' : '#ffffff'}
                      strokeWidth={isSelected ? 2.5 : 1.5}
                    />
                    <text
                      x={x}
                      y={y - 1}
                      textAnchor="middle"
                      fontSize="11"
                      fontWeight="700"
                      fill={textColor}
                    >
                      {table.code}
                    </text>
                    <text
                      x={x}
                      y={y + 12}
                      textAnchor="middle"
                      fontSize="9"
                      fill={textColor}
                    >
                      {table.capacity} {t('booking.layout.seatsShort')}
                      {table.table_type === 'VIP' ? ' · VIP' : ''}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          {/* Danh sách nút bàn truy cập được bằng bàn phím */}
          {activeTables.length === 0 ? (
            <p className="text-muted small mb-0">
              {t('booking.layout.emptyArea')}
            </p>
          ) : (
            <div className="row">
              {activeTables.map((table) => {
                const isSelected = selectedTableIds.includes(table.id);
                const disabled = !table.is_available;
                const btnClass = isSelected
                  ? 'btn-danger text-white'
                  : disabled
                    ? 'btn-outline-secondary'
                    : 'btn-outline-success';

                const statusLabel = isSelected
                  ? t('booking.layout.selected')
                  : table.is_available
                    ? t('booking.layout.available')
                    : table.status === 'OUT_OF_SERVICE'
                      ? t('booking.layout.outOfService')
                      : t('booking.layout.busy');

                const tableTypeKey = table.table_type || 'STANDARD';
                const tableTypeLabel = t(`booking.tableType.${tableTypeKey}`);
                const tableTypeBadgeText = t(`booking.tableTypeBadge.${tableTypeKey}`);
                const tableTypeBadgeClass =
                  TABLE_TYPE_BADGE_MAP[tableTypeKey] || TABLE_TYPE_BADGE_MAP.STANDARD;

                return (
                  <div key={table.id} className="col-6 col-sm-4 col-md-3 mb-2">
                    <button
                      type="button"
                      className={`btn btn-block text-left p-2 ${btnClass}`}
                      disabled={disabled}
                      aria-pressed={isSelected}
                      aria-label={`${t('booking.layout.tableLabel')} ${table.code}, ${tableTypeLabel}, ${table.capacity} ${t('booking.layout.seatsShort')}, ${statusLabel}`}
                      onClick={() => onToggleTable?.(table.id)}
                    >
                      <div className="d-flex justify-content-between align-items-center">
                        <strong>{table.code}</strong>
                        <span className="badge badge-light">
                          {table.capacity} {t('booking.layout.seatsShort')}
                        </span>
                      </div>
                      <div className="d-flex justify-content-between align-items-center mt-1" style={{ gap: '4px' }}>
                        <span className="small">{statusLabel}</span>
                        <span className={`badge ${tableTypeBadgeClass}`}>
                          {tableTypeBadgeText}
                        </span>
                      </div>
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {/* Tổng sức chứa đã chọn */}
          <div
            className="mt-3 pt-3 border-top d-flex flex-wrap justify-content-between align-items-center"
            style={{ gap: '8px' }}
          >
            <div className="small">
              <strong>{t('booking.layout.selectedTablesLabel')}:</strong>{' '}
              {selectedTables.length > 0
                ? selectedTables
                    .map(
                      (tbl) =>
                        `${tbl.code} (${t(`booking.tableTypeBadge.${tbl.table_type || 'STANDARD'}`)}, ${tbl.capacity})`,
                    )
                    .join(', ')
                : t('booking.layout.noneSelected')}
            </div>
            <div
              className={`small font-weight-bold ${totalSelectedCapacity >= guests ? 'text-success' : 'text-danger'}`}
            >
              {t('booking.layout.capacitySummary')
                .replace('{capacity}', totalSelectedCapacity)
                .replace('{guests}', guests)}
            </div>
          </div>

          {validationError && (
            <div
              className="text-danger small mt-2 font-weight-bold"
              role="alert"
            >
              {t(validationError)}
            </div>
          )}
        </>
      )}
    </div>
  );
}
