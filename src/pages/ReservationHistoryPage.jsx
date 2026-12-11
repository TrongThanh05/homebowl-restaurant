// src/pages/ReservationHistoryPage.jsx
// Lịch sử đặt bàn của khách hàng đang đăng nhập
// - Danh sách phân trang, mới nhất trước
// - Bấm vào hàng → xem chi tiết

import { useState, useEffect, useCallback } from 'react';
import { useLanguage } from '../i18n/languageContext';
import { getMyReservations, getMyReservationById } from '../services/customerService';
import { getImage } from '../utils/images';

const PAGE_SIZE = 10;

function StatusPill({ status, t }) {
  const label = t(`reservations.status.${status}`) || status;
  return (
    <span className={`cust-status-pill cust-status--${status}`}>
      {label}
    </span>
  );
}

function formatDateTime(dt) {
  if (!dt) return '—';
  const d = new Date(dt);
  return d.toLocaleString('vi-VN', {
    day: '2-digit', month: '2-digit', year: 'numeric',
    hour: '2-digit', minute: '2-digit',
  });
}

/* ── Chi tiết 1 lần đặt bàn ─────────────────────────────── */
function ReservationDetail({ id, onBack, t }) {
  const [detail, setDetail] = useState(null);
  const [err, setErr]       = useState('');

  useEffect(() => {
    getMyReservationById(id)
      .then(setDetail)
      .catch(() => setErr(t('error.generic')));
  }, [id, t]);

  if (err) return <p className="cust-error-msg" role="alert">{err}</p>;
  if (!detail) return <p className="cust-loading">{t('common.loading')}</p>;

  const tableLabel = detail.table_code
    ? `${detail.table_code}${detail.table_area ? ` — ${detail.table_area}` : ''}`
    : '—';

  return (
    <div className="resv-detail-wrap">
      {/* Back */}
      <button type="button" className="cust-back-link m-b-24" onClick={onBack}>
        <i className="fa fa-arrow-left m-r-6" aria-hidden="true" />
        {t('reservations.backToList')}
      </button>

      <h2 className="resv-detail-title">{t('reservations.detail.title')}</h2>

      {/* Info grid */}
      <div className="resv-detail-card">
        <div className="resv-detail-grid">
          <div className="resv-detail-field">
            <span className="resv-detail-field__label">{t('booking.success.codeLabel')}</span>
            <span className="resv-detail-field__value font-weight-bold">{detail.reservation_code || `#${detail.id}`}</span>
          </div>
          <div className="resv-detail-field">
            <span className="resv-detail-field__label">{t('reservations.date')}</span>
            <span className="resv-detail-field__value">{formatDateTime(detail.reserved_at)}</span>
          </div>
          <div className="resv-detail-field">
            <span className="resv-detail-field__label">{t('reservations.status')}</span>
            <span className="resv-detail-field__value">
              <StatusPill status={detail.status} t={t} />
            </span>
          </div>
          <div className="resv-detail-field">
            <span className="resv-detail-field__label">{t('reservations.table')}</span>
            <span className="resv-detail-field__value">{tableLabel}</span>
          </div>
          <div className="resv-detail-field">
            <span className="resv-detail-field__label">{t('reservations.guests')}</span>
            <span className="resv-detail-field__value">{detail.guests}</span>
          </div>
          {detail.note && (
            <div className="resv-detail-field resv-detail-field--full">
              <span className="resv-detail-field__label">{t('reservations.note')}</span>
              <span className="resv-detail-field__value">{detail.note}</span>
            </div>
          )}
        </div>

        {/* Danh sách món */}
        <div className="resv-items-section">
          <p className="resv-items-heading">
            <i className="fa fa-utensils m-r-8" aria-hidden="true" />
            {t('reservations.items')}
          </p>
          {detail.order_items.length === 0 ? (
            <p className="resv-items-empty">{t('reservations.noItems')}</p>
          ) : (
            <ul className="resv-items-list">
              {detail.order_items.map((item, idx) => (
                <li key={idx} className="resv-item-row">
                  <span className="resv-item-name">{item.item_name}</span>
                  <span className="resv-item-meta">
                    {t('reservations.qty').replace('{qty}', item.quantity)}
                    <span className="resv-item-sep">·</span>
                    {Number(item.charged_price).toLocaleString('vi-VN')} ₫
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}

/* ── Danh sách đặt bàn ───────────────────────────────────── */
export default function ReservationHistoryPage() {
  const { t }     = useLanguage();
  const [page, setPage]       = useState(1);
  const [data, setData]       = useState(null);
  const [err, setErr]         = useState('');
  const [loading, setLoading] = useState(false);
  const [detailId, setDetailId] = useState(null);

  const loadPage = useCallback((p) => {
    setLoading(true);
    setErr('');
    getMyReservations(p, PAGE_SIZE)
      .then((res) => { setData(res); setPage(p); })
      .catch(() => setErr(t('error.generic')))
      .finally(() => setLoading(false));
  }, [t]);

  useEffect(() => { loadPage(1); }, [loadPage]);

  const totalPages = data ? Math.ceil(data.meta.total / PAGE_SIZE) : 1;

  return (
    <div className="resv-page">

      {/* Title Page */}
      <section
        className="bg-title-page flex-c-m p-t-160 p-b-80 p-l-15 p-r-15"
        style={{ backgroundImage: `url(${getImage('bg-title-page-01.jpg')})` }}
      >
        <h2 className="tit6 t-center">{t('reservations.title')}</h2>
      </section>

      {/* ── Content ─────────────────────────────────────── */}
      <div className="container p-t-60 p-b-80">

        {detailId ? (
          <ReservationDetail
            id={detailId}
            onBack={() => setDetailId(null)}
            t={t}
          />
        ) : (
          <>
            {err && <p className="cust-error-msg" role="alert">{err}</p>}

            {loading && <p className="cust-loading">{t('common.loading')}</p>}

            {!loading && data && data.items.length === 0 && (
              <div className="resv-empty-state">
                <i className="fa fa-calendar-times resv-empty-icon" aria-hidden="true" />
                <p className="resv-empty-text">{t('reservations.empty')}</p>
              </div>
            )}

            {!loading && data && data.items.length > 0 && (
              <>
                {/* Table */}
                <div className="resv-table-wrap">
                  <table className="resv-table" aria-label={t('reservations.title')}>
                    <thead>
                      <tr>
                        <th>{t('booking.success.codeLabel')}</th>
                        <th>{t('reservations.date')}</th>
                        <th>{t('reservations.status')}</th>
                        <th>{t('reservations.table')}</th>
                        <th>{t('reservations.guests')}</th>
                        <th aria-label={t('reservations.viewDetail')}></th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.items.map((r) => (
                        <tr key={r.id} className="resv-table__row">
                          <td className="font-weight-bold">{r.reservation_code || `#${r.id}`}</td>
                          <td className="resv-table__date">{formatDateTime(r.reserved_at)}</td>
                          <td><StatusPill status={r.status} t={t} /></td>
                          <td>
                            {r.table_code
                              ? `${r.table_code}${r.table_area ? ` — ${r.table_area}` : ''}`
                              : '—'}
                          </td>
                          <td>{r.guests}</td>
                          <td>
                            <button
                              type="button"
                              className="resv-view-btn trans-0-4"
                              onClick={() => setDetailId(r.id)}
                            >
                              {t('reservations.viewDetail')}
                              <i className="fa fa-chevron-right m-l-6" aria-hidden="true" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Pagination */}
                {totalPages > 1 && (
                  <div className="resv-pagination">
                    <button
                      type="button"
                      className="resv-pagination__btn trans-0-4"
                      onClick={() => loadPage(page - 1)}
                      disabled={page <= 1}
                      aria-label="Trang trước"
                    >
                      <i className="fa fa-chevron-left" aria-hidden="true" />
                    </button>

                    <span className="resv-pagination__info">
                      {t('reservations.page')
                        .replace('{page}', page)
                        .replace('{total}', totalPages)}
                    </span>

                    <button
                      type="button"
                      className="resv-pagination__btn trans-0-4"
                      onClick={() => loadPage(page + 1)}
                      disabled={page >= totalPages}
                      aria-label="Trang sau"
                    >
                      <i className="fa fa-chevron-right" aria-hidden="true" />
                    </button>
                  </div>
                )}
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
}
