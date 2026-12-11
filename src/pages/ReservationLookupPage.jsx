// src/pages/ReservationLookupPage.jsx
// Trang tra cứu đặt bàn bằng mã đặt bàn và cho phép khách tự hủy khi đặt bàn còn PENDING/CONFIRMED

import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useLanguage } from '../i18n/languageContext.js';
import { useAuth } from '../context/useAuth.js';
import { useReservationLookup } from '../hooks/useReservationLookup.js';
import { getImage } from '../utils/images.js';

const STATUS_BADGE_MAP = {
  PENDING: 'badge-warning',
  CONFIRMED: 'badge-info',
  REJECTED: 'badge-danger',
  CANCELLED: 'badge-secondary',
  NO_SHOW: 'badge-dark',
  COMPLETED: 'badge-success',
};

function formatDateTime(iso) {
  if (!iso) return '—';
  return new Date(iso).toLocaleString('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function ReservationLookupPage() {
  const { t } = useLanguage();
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialCode = searchParams.get('code') || '';

  const {
    code,
    setCode,
    loading,
    cancelling,
    error,
    cancelError,
    cancelSuccess,
    validationError,
    reservation,
    search,
    cancelBooking,
  } = useReservationLookup(initialCode);

  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelPhone, setCancelPhone] = useState('');
  const [cancelReason, setCancelReason] = useState('');
  const lastAutoLoadedCodeRef = useRef('');

  useEffect(() => {
    const normalizedInitial = initialCode.trim().toUpperCase();
    if (normalizedInitial && normalizedInitial !== lastAutoLoadedCodeRef.current) {
      lastAutoLoadedCodeRef.current = normalizedInitial;
      search(normalizedInitial);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialCode]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const cleaned = code.trim().toUpperCase();
    lastAutoLoadedCodeRef.current = cleaned;
    const found = await search(cleaned);
    if (found) {
      lastAutoLoadedCodeRef.current = found.reservation_code;
      setSearchParams({ code: found.reservation_code }, { replace: true });
      setCancelOpen(false);
    }
  };

  const handleCancelSubmit = async (e) => {
    e.preventDefault();
    const res = await cancelBooking({
      phone: cancelPhone.trim(),
      reason: cancelReason.trim(),
    });
    if (res) {
      setCancelOpen(false);
      setCancelPhone('');
      setCancelReason('');
    }
  };

  const canCustomerCancel = reservation && ['PENDING', 'CONFIRMED'].includes(reservation.status);

  return (
    <>
      <section
        className="bg-title-page flex-c-m p-t-160 p-b-80 p-l-15 p-r-15"
        style={{ backgroundImage: `url(${getImage('bg-title-page-01.jpg')})` }}
      >
        <h2 className="tit6 t-center">{t('reservationLookup.title')}</h2>
      </section>

      <section className="bg1-pattern p-t-80 p-b-100">
        <div className="container" style={{ maxWidth: '760px' }}>
          <div className="card shadow-sm border rounded p-4 bg-white mb-4">
            <h3 className="h5 font-weight-bold mb-2">{t('reservationLookup.heading')}</h3>
            <p className="text-muted small mb-3">{t('reservationLookup.subtitle')}</p>

            <form onSubmit={handleSubmit} noValidate>
              <div className="form-group">
                <label htmlFor="lookup-code-input" className="font-weight-bold small">
                  {t('reservationLookup.codeLabel')} <span className="text-danger">*</span>
                </label>
                <div className="input-group">
                  <input
                    id="lookup-code-input"
                    type="text"
                    maxLength={20}
                    className={`form-control ${validationError ? 'is-invalid' : ''}`}
                    placeholder={t('reservationLookup.codePlaceholder')}
                    value={code}
                    onChange={(e) => setCode(e.target.value.toUpperCase())}
                    aria-invalid={Boolean(validationError)}
                    aria-describedby={validationError ? 'lookup-code-err' : undefined}
                  />
                  <div className="input-group-append">
                    <button type="submit" className="btn btn-danger" disabled={loading}>
                      {loading ? t('common.loading') : t('reservationLookup.searchBtn')}
                    </button>
                  </div>
                </div>
                {validationError && (
                  <div id="lookup-code-err" className="invalid-feedback d-block" role="alert">
                    {t(validationError)}
                  </div>
                )}
              </div>
            </form>

            {error && (
              <div className="alert alert-danger mb-0 mt-3" role="alert">
                {error}
              </div>
            )}
          </div>

          {reservation && (
            <div className="card shadow-sm border rounded p-4 bg-white" role="region" aria-label={t('reservationLookup.resultTitle')}>
              <div className="d-flex flex-wrap justify-content-between align-items-center mb-3" style={{ gap: '8px' }}>
                <div>
                  <div className="small text-muted">{t('booking.success.codeLabel')}</div>
                  <h4 className="h4 font-weight-bold text-danger mb-0">{reservation.reservation_code}</h4>
                </div>
                <span className={`badge px-3 py-2 ${STATUS_BADGE_MAP[reservation.status] || 'badge-secondary'}`}>
                  {t(`reservations.status.${reservation.status}`)}
                </span>
              </div>

              {cancelSuccess && (
                <div className="alert alert-success" role="status">
                  {t(cancelSuccess)}
                </div>
              )}

              <dl className="row mb-0">
                <dt className="col-sm-4 text-muted">{t('reservations.date')}</dt>
                <dd className="col-sm-8 font-weight-bold">{formatDateTime(reservation.reserved_at)}</dd>

                <dt className="col-sm-4 text-muted">{t('reservations.guests')}</dt>
                <dd className="col-sm-8">{reservation.guests}</dd>

                <dt className="col-sm-4 text-muted">{t('reservations.table')}</dt>
                <dd className="col-sm-8">
                  {reservation.tables?.length > 0
                    ? reservation.tables
                        .map((tbl) => {
                          const typeText = tbl.table_type
                            ? t(`booking.tableTypeBadge.${tbl.table_type}`)
                            : '';
                          const extras = [tbl.area, typeText].filter(Boolean).join(' · ');
                          return `${tbl.code}${extras ? ` (${extras})` : ''}`;
                        })
                        .join(', ')
                    : reservation.table_code || t('booking.success.unassignedTable')}
                </dd>

                <dt className="col-sm-4 text-muted">{t('booking.name')}</dt>
                <dd className="col-sm-8">{reservation.customer_name || '—'}</dd>

                <dt className="col-sm-4 text-muted">{t('booking.phone')}</dt>
                <dd className="col-sm-8">{reservation.customer_phone || '—'}</dd>

                {reservation.note && (
                  <>
                    <dt className="col-sm-4 text-muted">{t('reservations.note')}</dt>
                    <dd className="col-sm-8">{reservation.note}</dd>
                  </>
                )}
              </dl>

              {reservation.items?.length > 0 && (
                <div className="mt-3 pt-3 border-top">
                  <h5 className="h6 font-weight-bold mb-2">{t('booking.menuSelectedTitle')}</h5>
                  <ul className="list-unstyled mb-2 small">
                    {reservation.items.map((item) => (
                      <li key={item.menu_item_id} className="d-flex justify-content-between py-1">
                        <span>{item.name} × {item.quantity}</span>
                        <span className="font-weight-bold">
                          {Number(item.line_total ?? item.unit_price * item.quantity).toLocaleString('vi-VN')} ₫
                        </span>
                      </li>
                    ))}
                  </ul>
                  <div className="d-flex justify-content-between small font-weight-bold border-top pt-2">
                    <span>{t('booking.menuTotalLabel')}</span>
                    <span className="text-danger">
                      {Number(reservation.pre_order_total || 0).toLocaleString('vi-VN')} ₫
                    </span>
                  </div>
                </div>
              )}

              <div className="mt-4 pt-3 border-top d-flex flex-wrap justify-content-between align-items-center" style={{ gap: '10px' }}>
                <Link to="/Reservation" className="btn btn-outline-secondary btn-sm">
                  {t('reservationLookup.backToBooking')}
                </Link>

                {canCustomerCancel && !cancelOpen && (
                  <button
                    type="button"
                    className="btn btn-outline-danger btn-sm"
                    onClick={() => setCancelOpen(true)}
                  >
                    {t('reservationLookup.cancelBtn')}
                  </button>
                )}
              </div>

              {canCustomerCancel && cancelOpen && (
                <form onSubmit={handleCancelSubmit} className="mt-3 p-3 bg-light border rounded" noValidate>
                  <h5 className="h6 font-weight-bold mb-2">{t('reservationLookup.cancelConfirmTitle')}</h5>
                  {cancelError && (
                    <div className="alert alert-danger py-2 small" role="alert">
                      {cancelError}
                    </div>
                  )}
                  {!user && (
                    <div className="form-group">
                      <label htmlFor="cancel-phone-input" className="small font-weight-bold">
                        {t('reservationLookup.verifyPhoneLabel')} <span className="text-danger">*</span>
                      </label>
                      <input
                        id="cancel-phone-input"
                        type="tel"
                        className="form-control form-control-sm"
                        placeholder={t('booking.phonePlaceholder')}
                        value={cancelPhone}
                        onChange={(e) => setCancelPhone(e.target.value)}
                        required
                      />
                    </div>
                  )}
                  <div className="form-group mb-2">
                    <label htmlFor="cancel-reason-input" className="small font-weight-bold">
                      {t('reservationLookup.cancelReasonLabel')}
                    </label>
                    <input
                      id="cancel-reason-input"
                      type="text"
                      maxLength={300}
                      className="form-control form-control-sm"
                      placeholder={t('reservationLookup.cancelReasonPlaceholder')}
                      value={cancelReason}
                      onChange={(e) => setCancelReason(e.target.value)}
                    />
                  </div>
                  <div className="d-flex" style={{ gap: '8px' }}>
                    <button type="submit" className="btn btn-danger btn-sm" disabled={cancelling}>
                      {cancelling ? t('common.loading') : t('reservationLookup.confirmCancelBtn')}
                    </button>
                    <button
                      type="button"
                      className="btn btn-outline-secondary btn-sm"
                      onClick={() => setCancelOpen(false)}
                      disabled={cancelling}
                    >
                      {t('common.close')}
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}
        </div>
      </section>
    </>
  );
}
