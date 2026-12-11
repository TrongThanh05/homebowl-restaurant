// src/pages/ReservationLookupPage.jsx
// Trang tra cứu và hủy đặt bàn bằng mã đặt bàn + số điện thoại (không cần đăng nhập)

import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useLanguage } from '../i18n/languageContext.js';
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
  const [searchParams, setSearchParams] = useSearchParams();
  // Chỉ điền sẵn mã từ URL (?code=), tuyệt đối không đọc hay đưa SĐT vào URL
  const initialCode = searchParams.get('code') || '';

  const {
    code,
    setCode,
    phone,
    setPhone,
    loading,
    cancelling,
    error,
    cancelError,
    cancelSuccess,
    fieldErrors,
    reservations,
    search,
    cancelBooking,
  } = useReservationLookup(initialCode);

  const [cancellingCode, setCancellingCode] = useState(null);
  const [cancelReason, setCancelReason] = useState('');
  const [verifyPhone, setVerifyPhone] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    const cleanedCode = code.trim().toUpperCase();
    const found = await search(cleanedCode, phone.trim());
    if (found) {
      const foundCode = found.reservationCode || found.reservation_code;
      if (foundCode) {
        setSearchParams({ code: foundCode }, { replace: true });
      }
      setCancellingCode(null);
      setVerifyPhone('');
    }
  };

  const handleCancelSubmit = async (e, targetCode) => {
    e.preventDefault();
    const res = await cancelBooking({
      reservationCode: targetCode,
      phone: phone.trim() || verifyPhone.trim(),
      reason: cancelReason.trim(),
    });
    if (res) {
      setCancellingCode(null);
      setCancelReason('');
      setVerifyPhone('');
    }
  };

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
              <div className="form-row">
                <div className="form-group col-md-5">
                  <label htmlFor="lookup-code-input" className="font-weight-bold small">
                    {t('reservationLookup.codeLabel')}
                  </label>
                  <input
                    id="lookup-code-input"
                    type="text"
                    maxLength={20}
                    className={`form-control ${fieldErrors.code ? 'is-invalid' : ''}`}
                    placeholder={t('reservationLookup.codePlaceholder')}
                    value={code}
                    onChange={(e) => setCode(e.target.value.toUpperCase())}
                    aria-invalid={Boolean(fieldErrors.code)}
                    aria-describedby={fieldErrors.code ? 'lookup-code-err' : undefined}
                  />
                  {fieldErrors.code && (
                    <div id="lookup-code-err" className="invalid-feedback d-block" role="alert">
                      {t(fieldErrors.code)}
                    </div>
                  )}
                </div>

                <div className="form-group col-md-5">
                  <label htmlFor="lookup-phone-input" className="font-weight-bold small">
                    {t('reservationLookup.phoneLabel')}
                  </label>
                  <input
                    id="lookup-phone-input"
                    type="tel"
                    maxLength={20}
                    className={`form-control ${fieldErrors.phone ? 'is-invalid' : ''}`}
                    placeholder={t('booking.phonePlaceholder')}
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    aria-invalid={Boolean(fieldErrors.phone)}
                    aria-describedby={fieldErrors.phone ? 'lookup-phone-err' : undefined}
                  />
                  {fieldErrors.phone && (
                    <div id="lookup-phone-err" className="invalid-feedback d-block" role="alert">
                      {t(fieldErrors.phone)}
                    </div>
                  )}
                </div>

                <div className="form-group col-md-2 d-flex align-items-end">
                  <button type="submit" className="btn btn-danger btn-block" disabled={loading}>
                    {loading ? t('common.loading') : t('reservationLookup.searchBtn')}
                  </button>
                </div>
              </div>
              {fieldErrors.form && (
                <div className="alert alert-warning py-2 small mt-2 mb-0" role="alert">
                  {t(fieldErrors.form)}
                </div>
              )}
            </form>

            {error && (
              <div className="alert alert-danger mb-0 mt-2" role="alert">
                {error}
              </div>
            )}
          </div>

          {!loading && reservations.length === 0 && !error && (
            <div className="text-center text-muted small py-4 bg-white border rounded">
              {t('reservationLookup.emptyHint')}
            </div>
          )}

          {loading && (
            <div className="text-center py-4 small text-muted bg-white border rounded" role="status">
              <span className="spinner-border spinner-border-sm text-danger mr-2" aria-hidden="true" />
              {t('common.loading')}
            </div>
          )}

          {reservations.map((item) => {
            const displayCode = item?.reservationCode || item?.reservation_code;
            const displayTime = item?.reservedAt || item?.reserved_at;
            const displayName = item?.fullName || item?.customer_name;
            const canCustomerCancel = Boolean(item?.canCancel);
            const isCancelOpen = cancellingCode === displayCode;

            return (
            <div key={displayCode} className="card shadow-sm border rounded p-4 bg-white mb-3" role="region" aria-label={t('reservationLookup.resultTitle')}>
              <div className="d-flex flex-wrap justify-content-between align-items-center mb-3" style={{ gap: '8px' }}>
                <div>
                  <div className="small text-muted">{t('booking.success.codeLabel')}</div>
                  <h4 className="h4 font-weight-bold text-danger mb-0">{displayCode}</h4>
                </div>
                <span className={`badge px-3 py-2 ${STATUS_BADGE_MAP[item.status] || 'badge-secondary'}`}>
                  {t(`reservations.status.${item.status}`)}
                </span>
              </div>

              {cancelSuccess && item.status === 'CANCELLED' && (
                <div className="alert alert-success" role="status">
                  {t(cancelSuccess)}
                </div>
              )}

              <dl className="row mb-0">
                <dt className="col-sm-4 text-muted">{t('reservations.date')}</dt>
                <dd className="col-sm-8 font-weight-bold">{formatDateTime(displayTime)}</dd>

                <dt className="col-sm-4 text-muted">{t('reservations.guests')}</dt>
                <dd className="col-sm-8">{item.guests}</dd>

                <dt className="col-sm-4 text-muted">{t('reservations.table')}</dt>
                <dd className="col-sm-8">
                  {item.tables?.length > 0
                    ? item.tables
                        .map((tbl) => {
                          const typeText = tbl.table_type
                            ? t(`booking.tableTypeBadge.${tbl.table_type}`)
                            : '';
                          const extras = [tbl.area, typeText].filter(Boolean).join(' · ');
                          return `${tbl.code}${extras ? ` (${extras})` : ''}`;
                        })
                        .join(', ')
                    : item.table_code || t('booking.success.unassignedTable')}
                </dd>

                <dt className="col-sm-4 text-muted">{t('booking.name')}</dt>
                <dd className="col-sm-8">{displayName || '—'}</dd>

                {item.note && (
                  <>
                    <dt className="col-sm-4 text-muted">{t('reservations.note')}</dt>
                    <dd className="col-sm-8">{item.note}</dd>
                  </>
                )}
              </dl>

              {item.items?.length > 0 && (
                <div className="mt-3 pt-3 border-top">
                  <h5 className="h6 font-weight-bold mb-2">{t('booking.menuSelectedTitle')}</h5>
                  <ul className="list-unstyled mb-2 small">
                    {item.items.map((menuItem) => (
                      <li key={menuItem.menu_item_id} className="d-flex justify-content-between py-1">
                        <span>{menuItem.name} × {menuItem.quantity}</span>
                        <span className="font-weight-bold">
                          {Number(menuItem.line_total ?? menuItem.unit_price * menuItem.quantity).toLocaleString('vi-VN')} ₫
                        </span>
                      </li>
                    ))}
                  </ul>
                  <div className="d-flex justify-content-between small font-weight-bold border-top pt-2">
                    <span>{t('booking.menuTotalLabel')}</span>
                    <span className="text-danger">
                      {Number(item.pre_order_total || 0).toLocaleString('vi-VN')} ₫
                    </span>
                  </div>
                </div>
              )}

              <div className="mt-4 pt-3 border-top d-flex flex-wrap justify-content-between align-items-center" style={{ gap: '10px' }}>
                <Link to="/Reservation" className="btn btn-outline-secondary btn-sm">
                  {t('reservationLookup.backToBooking')}
                </Link>

                {canCustomerCancel && !isCancelOpen && (
                  <button
                    type="button"
                    className="btn btn-outline-danger btn-sm"
                    onClick={() => {
                      setCancellingCode(displayCode);
                      setVerifyPhone('');
                    }}
                  >
                    {t('reservationLookup.cancelBtn')}
                  </button>
                )}
              </div>

              {canCustomerCancel && isCancelOpen && (
                <form onSubmit={(e) => handleCancelSubmit(e, displayCode)} className="mt-3 p-3 bg-light border rounded" noValidate>
                  <h5 className="h6 font-weight-bold mb-2">{t('reservationLookup.cancelConfirmTitle')}</h5>
                  {cancelError && (
                    <div className="alert alert-danger py-2 small" role="alert">
                      {cancelError}
                    </div>
                  )}
                  {!phone.trim() && (
                    <div className="form-group mb-2">
                      <label htmlFor={`cancel-verify-phone-${displayCode}`} className="small font-weight-bold">
                        {t('reservationLookup.verifyPhoneLabel')} <span className="text-danger">*</span>
                      </label>
                      <input
                        id={`cancel-verify-phone-${displayCode}`}
                        type="tel"
                        maxLength={20}
                        className="form-control form-control-sm"
                        placeholder={t('booking.phonePlaceholder')}
                        value={verifyPhone}
                        onChange={(e) => setVerifyPhone(e.target.value)}
                      />
                    </div>
                  )}
                  <div className="form-group mb-2">
                    <label htmlFor={`cancel-reason-input-${displayCode}`} className="small font-weight-bold">
                      {t('reservationLookup.cancelReasonLabel')}
                    </label>
                    <input
                      id={`cancel-reason-input-${displayCode}`}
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
                      onClick={() => setCancellingCode(null)}
                      disabled={cancelling}
                    >
                      {t('reservationLookup.cancelNoBtn')}
                    </button>
                  </div>
                </form>
              )}
            </div>
            );
          })}
        </div>
      </section>
    </>
  );
}
