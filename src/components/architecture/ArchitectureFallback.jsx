// src/components/architecture/ArchitectureFallback.jsx
// 2D SVG fallback when the browser does not support WebGL

export default function ArchitectureFallback({
  mode,
  floor,
  items = [],
  tables = [],
  onSelectTable,
  onEnterInterior,
}) {
  const activeFloor = mode === 'exterior' ? 'Ngoại thất' : floor;
  const targetArea = mode === 'exterior' ? 'Sân vườn' : floor;
  const visibleItems = items.filter((item) => item.floor === activeFloor);
  const areaTables = tables.filter((t) => t.area === targetArea);

  return (
    <div className="arch-fallback p-3 p-md-4 bg-white rounded border" role="region" aria-label="Sơ đồ kiến trúc 2D dự phòng">
      <div className="alert alert-warning mb-3" role="status">
        Trình duyệt của bạn không hỗ trợ WebGL. Đang hiển thị sơ đồ 2D dự phòng để bạn vẫn có thể xem kiến trúc và thông tin bàn.
      </div>

      <svg
        viewBox="0 0 600 320"
        className="w-100 border rounded bg-light"
        style={{ maxHeight: '360px' }}
        role="img"
        aria-label={`Sơ đồ ${activeFloor}`}
      >
        <rect x="20" y="20" width="560" height="280" rx="8" fill="#f8fafc" stroke="#cbd5e1" strokeWidth="2" />
        <text x="36" y="46" fontSize="14" fontWeight="600" fill="#1e293b">
          {activeFloor}
        </text>

        {mode === 'exterior' ? (
          <g>
            <rect x="140" y="60" width="320" height="150" rx="6" fill="#fef3c7" stroke="#9a3412" strokeWidth="2" />
            <text x="300" y="135" textAnchor="middle" fontSize="15" fontWeight="600" fill="#7c2d12">
              Khối nhà hàng HomeBowl (2 tầng)
            </text>
            <g
              onClick={onEnterInterior}
              style={{ cursor: 'pointer' }}
              role="button"
              tabIndex={0}
              aria-label="Vào bên trong qua cổng chính"
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onEnterInterior?.();
                }
              }}
            >
              <rect x="245" y="200" width="110" height="34" rx="4" fill="#d97706" />
              <text x="300" y="222" textAnchor="middle" fontSize="12" fontWeight="600" fill="#ffffff">
                Cổng vào
              </text>
            </g>
          </g>
        ) : null}

        {visibleItems.map((item, idx) => {
          const x = Math.max(40, Math.min(520, 300 + (Number(item.pos_x) || 0) * 18));
          const y = Math.max(60, Math.min(265, 160 + (Number(item.pos_z) || 0) * 14));
          return (
            <g key={item.id ?? idx}>
              <rect x={x - 22} y={y - 14} width="44" height="28" rx="4" fill="#e2e8f0" stroke="#64748b" />
              <text x={x} y={y + 4} textAnchor="middle" fontSize="10" fill="#0f172a">
                {item.label || item.item_type}
              </text>
            </g>
          );
        })}
      </svg>

      <div className="mt-3">
        <h5 className="h6 font-weight-bold mb-2">Danh sách bàn ({targetArea})</h5>
        {areaTables.length === 0 ? (
          <p className="text-muted mb-0">Chưa có bàn nào trong khu vực này.</p>
        ) : (
          <div className="d-flex flex-wrap" style={{ gap: '8px' }}>
            {areaTables.map((table) => (
              <button
                key={table.id}
                type="button"
                className="btn btn-outline-dark btn-sm"
                onClick={() => onSelectTable?.(table)}
                aria-label={`Xem thông tin bàn ${table.code}`}
              >
                {table.code} ({table.capacity} chỗ)
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
