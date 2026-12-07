// src/admin/pages/CustomersPage.jsx
// Khách hàng & Đánh giá: duyệt/ẩn reviews, lịch sử đặt bàn

import { useState, useEffect, useCallback } from 'react';
import adminApi from '../services/adminApi.js';
import LoadingSpinner from '../components/LoadingSpinner.jsx';
import AlertBox from '../components/AlertBox.jsx';
import EmptyState from '../components/EmptyState.jsx';
import ConfirmModal from '../components/ConfirmModal.jsx';
import Pagination from '../components/Pagination.jsx';

// ── helpers ───────────────────────────────────────────────────────────────────
function fmtDT(s) {
  if (!s) return '—';
  return new Date(s).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' });
}

function StarRow({ rating }) {
  return (
    <span style={{ color: '#f59e0b', letterSpacing: 1 }}>
      {Array.from({ length: 5 }, (_, i) => (
        <i key={i} className={`fas fa-star${i < rating ? '' : '-o'}`} style={{ fontSize: 12, opacity: i < rating ? 1 : 0.3 }} />
      ))}
      <span style={{ marginLeft: 6, fontSize: 12, color: 'var(--adm-text-muted)' }}>{rating}/5</span>
    </span>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────
export default function CustomersPage() {
  const [tab, setTab]             = useState('reviews');
  const [reviews, setReviews]     = useState([]);
  const [customers, setCustomers] = useState([]);
  const [custMeta, setCustMeta]   = useState({ page: 1, pageSize: 20, total: 0 });
  const [custPage, setCustPage]   = useState(1);
  const [loading, setLoading]     = useState(true);
  const [error, setError]         = useState('');
  const [search, setSearch]       = useState('');
  const [filterRating, setFRating]= useState('');
  const [filterStatus, setFStatus]= useState('');
  const [confirm, setConfirm]     = useState(null); // { review, action: 'publish'|'hide' }
  const [acting, setActing]       = useState(false);

  const load = useCallback(() => {
    let active = true;
    async function fetchAll() {
      if (active) setLoading(true);
      if (active) setError('');
      try {
        const [revRes, custRes] = await Promise.allSettled([
          adminApi.get('/reviews/all'),
          adminApi.get('/customers', {
            params: {
              page: custPage,
              pageSize: 20,
              search: search.trim() || undefined,
            },
          }),
        ]);
        if (!active) return;

        const errs = [];
        if (revRes.status === 'fulfilled') {
          setReviews(Array.isArray(revRes.value.data?.data) ? revRes.value.data.data : []);
        } else {
          setReviews([]);
          errs.push(revRes.reason?.response?.data?.error?.message || revRes.reason?.message || 'Không tải được đánh giá');
        }

        if (custRes.status === 'fulfilled') {
          const payload = custRes.value.data?.data;
          if (Array.isArray(payload)) {
            setCustomers(payload);
            setCustMeta({ page: 1, pageSize: 20, total: payload.length });
          } else {
            setCustomers(Array.isArray(payload?.items) ? payload.items : []);
            setCustMeta(payload?.meta || { page: custPage, pageSize: 20, total: 0 });
          }
        } else {
          setCustomers([]);
          setCustMeta({ page: custPage, pageSize: 20, total: 0 });
          errs.push(custRes.reason?.response?.data?.error?.message || custRes.reason?.message || 'Không tải được danh sách khách hàng');
        }

        if (errs.length > 0) {
          setError(errs.join(' — '));
        }
      } catch (e) { if (active) setError(e.response?.data?.error?.message || e.message); }
      finally { if (active) setLoading(false); }
    }
    fetchAll();
    return () => { active = false; };
  }, [custPage, search]);

  useEffect(() => load(), [load]);

  // Filter reviews
  const filteredReviews = reviews.filter((r) => {
    const matchSearch = !search ||
      r.customer_name?.toLowerCase().includes(search.toLowerCase()) ||
      r.comment?.toLowerCase().includes(search.toLowerCase()) ||
      r.item_name?.toLowerCase().includes(search.toLowerCase());
    const matchRating = !filterRating || String(r.rating) === filterRating;
    const matchStatus = !filterStatus ||
      (filterStatus === 'published' ? r.is_published : !r.is_published);
    return matchSearch && matchRating && matchStatus;
  });

  const filteredCustomers = customers.filter((c) =>
    !search ||
    c.full_name?.toLowerCase().includes(search.toLowerCase()) ||
    c.email?.toLowerCase().includes(search.toLowerCase()) ||
    c.phone?.includes(search)
  );

  async function handleTogglePublish() {
    if (!confirm) return;
    setActing(true); setError('');
    try {
      const { review, action } = confirm;
      await adminApi.patch(`/reviews/${review.id}/publish`, { is_published: action === 'publish' });
      setConfirm(null);
      load();
    } catch (e) { setError(e.response?.data?.error?.message || e.message); }
    finally { setActing(false); }
  }

  const pendingCount = reviews.filter((r) => !r.is_published).length;

  return (
    <div>
      {/* Page header */}
      <div className="adm-page-header">
        <div className="adm-page-header__left">
          <h1 className="adm-page-title">Khách hàng &amp; Đánh giá</h1>
          <p className="adm-page-subtitle">Duyệt bình luận, kiểm soát hiển thị và xem hồ sơ khách hàng</p>
        </div>
      </div>

      {error && <AlertBox type="error">{error}</AlertBox>}

      {/* Pending reviews alert */}
      {!loading && pendingCount > 0 && tab === 'reviews' && (
        <div className="adm-alert adm-alert--info adm-mb-4">
          <i className="fas fa-comment-dots" style={{ marginTop: 2 }} />
          <span><strong>{pendingCount} đánh giá</strong> đang chờ duyệt.</span>
        </div>
      )}

      {/* Tabs */}
      <div className="adm-filter-tabs adm-mb-4">
        <button className={`adm-filter-tab${tab === 'reviews' ? ' active' : ''}`} onClick={() => setTab('reviews')}>
          <i className="fas fa-star" style={{ marginRight: 6 }} />
          Đánh giá
          {pendingCount > 0 && <span className="adm-badge adm-badge--warn" style={{ marginLeft: 6 }}>{pendingCount}</span>}
        </button>
        <button className={`adm-filter-tab${tab === 'customers' ? ' active' : ''}`} onClick={() => setTab('customers')}>
          <i className="fas fa-users" style={{ marginRight: 6 }} />
          Khách hàng
          <span className="adm-badge adm-badge--muted" style={{ marginLeft: 6 }}>{custMeta.total}</span>
        </button>
      </div>

      {/* ── REVIEWS TAB ── */}
      {tab === 'reviews' && (
        <div className="adm-card">
          <div className="adm-card__header" style={{ flexWrap: 'wrap', gap: 10 }}>
            <span className="adm-card__title">
              Đánh giá
              <span className="adm-text-muted" style={{ fontWeight: 400, marginLeft: 8 }}>({filteredReviews.length})</span>
            </span>
            <div className="adm-flex" style={{ gap: 8, flexWrap: 'wrap' }}>
              {/* Rating filter */}
              <select className="adm-select" style={{ width: 'auto' }}
                value={filterRating} onChange={(e) => setFRating(e.target.value)}>
                <option value="">Tất cả sao</option>
                {[5, 4, 3, 2, 1].map((r) => <option key={r} value={r}>{r} sao</option>)}
              </select>
              {/* Status filter */}
              <select className="adm-select" style={{ width: 'auto' }}
                value={filterStatus} onChange={(e) => setFStatus(e.target.value)}>
                <option value="">Tất cả trạng thái</option>
                <option value="published">Đã duyệt</option>
                <option value="hidden">Chờ duyệt / Ẩn</option>
              </select>
              <div className="adm-search-wrap">
                <i className="fas fa-search adm-search-icon" />
                <input className="adm-input adm-input--search" placeholder="Tìm nội dung, tên khách..."
                  value={search} onChange={(e) => setSearch(e.target.value)} />
              </div>
            </div>
          </div>

          {loading ? <LoadingSpinner /> : filteredReviews.length === 0 ? (
            <EmptyState icon="fa-star" text="Không có đánh giá nào" hint="Thử thay đổi bộ lọc" />
          ) : (
            <div className="adm-table-wrap">
              <table className="adm-table">
                <thead>
                  <tr>
                    <th>Khách hàng</th>
                    <th>Món / Nhà hàng</th>
                    <th style={{ textAlign: 'center' }}>Sao</th>
                    <th>Nội dung</th>
                    <th>Thời gian</th>
                    <th style={{ textAlign: 'center' }}>Trạng thái</th>
                    <th style={{ textAlign: 'right' }}>Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredReviews.map((r) => (
                    <tr key={r.id}>
                      <td>
                        <div style={{ fontWeight: 500 }}>{r.customer_name || <span className="adm-text-muted">Ẩn danh</span>}</div>
                        {r.customer_email && <div style={{ fontSize: 12, color: 'var(--adm-text-muted)' }}>{r.customer_email}</div>}
                      </td>
                      <td>{r.item_name || <span className="adm-text-muted">Nhà hàng</span>}</td>
                      <td style={{ textAlign: 'center' }}><StarRow rating={r.rating} /></td>
                      <td style={{ maxWidth: 260 }}>
                        <div style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 240 }}
                          title={r.comment}>
                          {r.comment || <span className="adm-text-muted">—</span>}
                        </div>
                      </td>
                      <td className="adm-nowrap" style={{ color: 'var(--adm-text-muted)', fontSize: 13 }}>
                        {fmtDT(r.created_at)}
                      </td>
                      <td style={{ textAlign: 'center' }}>
                        <span className={`adm-badge ${r.is_published ? 'adm-badge--success' : 'adm-badge--muted'}`}>
                          {r.is_published ? 'Đã duyệt' : 'Chờ duyệt'}
                        </span>
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        {r.is_published ? (
                          <button className="adm-btn adm-btn--outline adm-btn--sm"
                            onClick={() => setConfirm({ review: r, action: 'hide' })}>
                            <i className="fas fa-eye-slash" /> Ẩn
                          </button>
                        ) : (
                          <button className="adm-btn adm-btn--primary adm-btn--sm"
                            onClick={() => setConfirm({ review: r, action: 'publish' })}>
                            <i className="fas fa-check" /> Duyệt
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ── CUSTOMERS TAB ── */}
      {tab === 'customers' && (
        <div className="adm-card">
          <div className="adm-card__header" style={{ flexWrap: 'wrap', gap: 10 }}>
            <span className="adm-card__title">
              Khách hàng
              <span className="adm-text-muted" style={{ fontWeight: 400, marginLeft: 8 }}>({custMeta.total})</span>
            </span>
            <div className="adm-search-wrap">
              <i className="fas fa-search adm-search-icon" />
              <input className="adm-input adm-input--search" placeholder="Tìm tên, email, SĐT..."
                value={search} onChange={(e) => { setSearch(e.target.value); setCustPage(1); }} />
            </div>
          </div>
          {loading ? <LoadingSpinner /> : filteredCustomers.length === 0 ? (
            <EmptyState icon="fa-users" text="Không có khách hàng nào" />
          ) : (
            <>
              <div className="adm-table-wrap">
                <table className="adm-table">
                  <thead>
                    <tr>
                      <th>Khách hàng</th>
                      <th>Điện thoại</th>
                      <th style={{ textAlign: 'center' }}>Lần đặt bàn</th>
                      <th>Lần cuối ghé</th>
                      <th>Đánh giá gần nhất</th>
                      <th>Ngày tham gia</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredCustomers.map((c) => (
                      <tr key={c.id}>
                        <td>
                          <div className="adm-avatar-chip">
                            <div className="adm-avatar adm-avatar--sm">
                              {(c.full_name || c.email || '?').charAt(0).toUpperCase()}
                            </div>
                            <div>
                              <div style={{ fontWeight: 500 }}>{c.full_name || <span className="adm-text-muted">—</span>}</div>
                              <div style={{ fontSize: 12, color: 'var(--adm-text-muted)' }}>{c.email || '—'}</div>
                            </div>
                          </div>
                        </td>
                        <td>{c.phone || <span className="adm-text-muted">—</span>}</td>
                        <td style={{ textAlign: 'center' }}>
                          <span className="adm-badge adm-badge--info">{c.reservation_count ?? 0}</span>
                        </td>
                        <td className="adm-nowrap" style={{ fontSize: 13, color: 'var(--adm-text-muted)' }}>
                          {c.last_visit ? new Date(c.last_visit).toLocaleDateString('vi-VN') : '—'}
                        </td>
                        <td style={{ maxWidth: 220, fontSize: 13 }}>
                          {c.latest_review ? (
                            <div>
                              <StarRow rating={c.latest_review.rating} />
                              {c.latest_review.content && (
                                <div style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 200, color: 'var(--adm-text-muted)' }}
                                  title={c.latest_review.content}>
                                  {c.latest_review.content}
                                </div>
                              )}
                            </div>
                          ) : <span className="adm-text-muted">—</span>}
                        </td>
                        <td className="adm-nowrap" style={{ fontSize: 13, color: 'var(--adm-text-muted)' }}>
                          {fmtDT(c.created_at)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <Pagination
                page={custMeta.page}
                pageSize={custMeta.pageSize}
                total={custMeta.total}
                onPageChange={setCustPage}
              />
            </>
          )}
        </div>
      )}

      {/* Confirm modal for publish/hide */}
      {confirm && (
        <ConfirmModal
          title={confirm.action === 'publish' ? 'Duyệt đánh giá' : 'Ẩn đánh giá'}
          message={
            confirm.action === 'publish'
              ? `Duyệt và hiển thị đánh giá của "${confirm.review.customer_name || 'khách hàng'}"?`
              : `Ẩn đánh giá này khỏi trang công khai?`
          }
          onConfirm={handleTogglePublish}
          onCancel={() => setConfirm(null)}
          loading={acting}
          confirmLabel={confirm.action === 'publish' ? 'Duyệt' : 'Ẩn'}
        />
      )}
    </div>
  );
}
