// src/admin/components/Pagination.jsx
export default function Pagination({ page, total, pageSize, onChange }) {
  const totalPages = Math.ceil(total / pageSize) || 1;
  const from = Math.min((page - 1) * pageSize + 1, total);
  const to   = Math.min(page * pageSize, total);

  return (
    <div className="adm-pagination">
      <span className="adm-pagination__info">
        {total > 0 ? `${from}–${to} trong ${total}` : 'Không có dữ liệu'}
      </span>
      <button
        className="adm-page-btn"
        disabled={page <= 1}
        onClick={() => onChange(page - 1)}
        aria-label="Trang trước"
      >‹</button>

      {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
        // window of 5 pages centered on current
        let p = page - 2 + i;
        if (p < 1) p = i + 1;
        if (p > totalPages) p = totalPages - (4 - i);
        if (p < 1) return null;
        return (
          <button
            key={p}
            className={`adm-page-btn${p === page ? ' active' : ''}`}
            onClick={() => onChange(p)}
            aria-current={p === page ? 'page' : undefined}
          >{p}</button>
        );
      })}

      <button
        className="adm-page-btn"
        disabled={page >= totalPages}
        onClick={() => onChange(page + 1)}
        aria-label="Trang sau"
      >›</button>
    </div>
  );
}
