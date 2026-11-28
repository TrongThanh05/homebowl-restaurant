// src/admin/components/Pagination.jsx
export default function Pagination({ page, total, pageSize, onChange }) {
  const totalPages = Math.ceil(total / pageSize) || 1;
  const from = Math.min((page - 1) * pageSize + 1, total);
  const to = Math.min(page * pageSize, total);

  const windowSize = Math.min(5, totalPages);
  const startPage = Math.max(1, Math.min(page - 2, totalPages - windowSize + 1));
  const pages = Array.from({ length: windowSize }, (_, i) => startPage + i);

  return (
    <div className="adm-pagination">
      <span className="adm-pagination__info">
        {total > 0 ? `${from}–${to} trong ${total}` : 'Không có dữ liệu'}
      </span>
      <button
        type="button"
        className="adm-page-btn"
        disabled={page <= 1}
        onClick={() => onChange(page - 1)}
        aria-label="Trang trước"
      >
        ‹
      </button>

      {pages.map((p) => (
        <button
          key={p}
          type="button"
          className={`adm-page-btn${p === page ? ' active' : ''}`}
          onClick={() => onChange(p)}
          aria-current={p === page ? 'page' : undefined}
        >
          {p}
        </button>
      ))}

      <button
        type="button"
        className="adm-page-btn"
        disabled={page >= totalPages}
        onClick={() => onChange(page + 1)}
        aria-label="Trang sau"
      >
        ›
      </button>
    </div>
  );
}
