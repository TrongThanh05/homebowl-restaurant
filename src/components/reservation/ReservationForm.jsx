// src/components/reservation/ReservationForm.jsx
// Component biểu mẫu đặt bàn dùng chung giữa trang /Reservation (đầy đủ) và BookingSection (trang chủ)
// Giữ nguyên format giao diện mẫu gốc (.wrap-form-reservation / .wrap-form-booking, .txt9, .size12.bo2.bo-rad-10, react-select, DatePicker)

import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import DatePicker from 'react-datepicker';
import Select from 'react-select';
import { useLanguage } from '../../i18n/languageContext.js';
import { useAuth } from '../../context/useAuth.js';
import { useReservationBooking } from '../../hooks/useReservationBooking.js';
import {
  selectCustomStyles,
  renderCustomDatePickerHeader,
} from '../../utils/reservationConstants.jsx';
import TableLayoutSelector from './TableLayoutSelector.jsx';
import MenuPreOrderTable from './MenuPreOrderTable.jsx';

const FIELD_ERROR_ORDER = ['date', 'time', 'guests', 'fullName', 'phone', 'email', 'tableIds'];

function formatDisplayDateTime(iso) {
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

function formatPriceVnd(value) {
  return `${Number(value || 0).toLocaleString('vi-VN')} ₫`;
}

function FieldError({ id, message }) {
  if (!message) return null;
  return (
    <div id={id} className="invalid-feedback d-block mt-1" role="alert">
      {message}
    </div>
  );
}

function TemplateTextField({
  colClass,
  id,
  label,
  required = false,
  optionalHint = '',
  wrapperClass = 'wrap-inputname',
  type = 'text',
  maxLength,
  placeholder,
  value,
  onChange,
  errorId,
  errorMessage,
}) {
  return (
    <div className={colClass}>
      <div className="m-b-23">
        <label htmlFor={id} className="txt9 d-block mb-0">
          {label}
          {required && <span className="text-danger ml-1">*</span>}
          {optionalHint && (
            <span className="text-muted font-weight-normal ml-1">
              ({optionalHint})
            </span>
          )}
        </label>
        <div
          className={`${wrapperClass} size12 bo2 bo-rad-10 m-t-3 bgwhite ${
            errorMessage ? 'border-danger' : ''
          }`}
        >
          <input
            id={id}
            type={type}
            maxLength={maxLength}
            className="bo-rad-10 sizefull txt10 p-l-20 border-0"
            placeholder={placeholder}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            aria-invalid={Boolean(errorMessage)}
            aria-describedby={errorMessage ? errorId : undefined}
            required={required}
          />
        </div>
        <FieldError id={errorId} message={errorMessage} />
      </div>
    </div>
  );
}

function TemplateSelectField({
  colClass,
  id,
  label,
  required = false,
  wrapperClass = 'wrap-inputtime',
  valueOption,
  options,
  onChange,
  errorId,
  errorMessage,
}) {
  return (
    <div className={colClass}>
      <div className="m-b-23">
        <label htmlFor={id} className="txt9 d-block mb-0">
          {label}
          {required && <span className="text-danger ml-1">*</span>}
        </label>
        <div
          className={`${wrapperClass} size12 bo2 bo-rad-10 m-t-3 bgwhite ${
            errorMessage ? 'border-danger' : ''
          }`}
        >
          <Select
            inputId={id}
            value={valueOption}
            onChange={(opt) => onChange(opt ? opt.value : '')}
            options={options}
            styles={selectCustomStyles}
            isSearchable={false}
          />
        </div>
        <FieldError id={errorId} message={errorMessage} />
      </div>
    </div>
  );
}

export default function ReservationForm({ mode = 'full', idPrefix = 'resv' }) {
  const { t, lang } = useLanguage();
  const { user } = useAuth();
  const isFullMode = mode === 'full';
  const [copiedCode, setCopiedCode] = useState(false);

  const {
    values,
    setters,
    config,
    timeSlots,
    tables,
    layoutItems,
    layoutLoading,
    layoutError,
    reloadLayout,
    selectedTableIds,
    toggleTableSelection,
    menuItems,
    menuLoading,
    menuError,
    reloadMenu,
    selectedItems,
    addMenuItem,
    updateMenuItemQuantity,
    removeMenuItem,
    preOrderTotal,
    fieldErrors,
    submitError,
    submitting,
    createdReservation,
    submit,
    resetBookingResult,
  } = useReservationBooking({ initialUser: user, enableLayout: isFullMode, lang });

  const maxGuests = config.max_guests || 10;

  const guestOptions = useMemo(
    () =>
      Array.from({ length: maxGuests }, (_, idx) => {
        const count = idx + 1;
        return {
          value: count,
          label: t(
            count === 1 ? 'booking.people.one' : 'booking.people.other',
            { count },
          ),
        };
      }),
    [maxGuests, t],
  );

  const selectedTimeOption = useMemo(
    () => timeSlots.find((slot) => slot.value === values.time) || timeSlots[0] || null,
    [timeSlots, values.time],
  );

  const selectedGuestOption = useMemo(
    () =>
      guestOptions.find((opt) => opt.value === Number(values.guests)) ||
      guestOptions[0],
    [guestOptions, values.guests],
  );

  const getFieldErrorText = (key) => {
    if (!fieldErrors[key]) return '';
    if (fieldErrors[key] === 'validation.guestsMax') {
      return t('validation.guestsMax').replace('{max}', maxGuests);
    }
    return t(fieldErrors[key]);
  };

  if (createdReservation) {
    const createdCode =
      createdReservation.reservationCode || createdReservation.reservation_code;

    const handleCopyCode = async () => {
      if (!createdCode) return;
      try {
        if (navigator?.clipboard?.writeText) {
          await navigator.clipboard.writeText(createdCode);
        }
        setCopiedCode(true);
        setTimeout(() => setCopiedCode(false), 2500);
      } catch {
        setCopiedCode(true);
      }
    };

    const tableSummary =
      createdReservation.tables?.length > 0
        ? createdReservation.tables
            .map((tbl) => {
              const typeLabel = tbl.table_type
                ? t(`booking.tableTypeBadge.${tbl.table_type}`)
                : '';
              return typeLabel ? `${tbl.code} (${typeLabel})` : tbl.code;
            })
            .join(', ')
        : createdReservation.table_code || t('booking.success.unassignedTable');

    return (
      <div
        className="bo2 bo-rad-10 bgwhite p-4 m-t-3 m-b-23"
        role="status"
        aria-live="polite"
      >
        <div className="d-flex align-items-center mb-3">
          <span className="badge badge-success px-3 py-2 mr-2">
            {t('reservations.status.PENDING')}
          </span>
          <h4 className="h5 mb-0 font-weight-bold text-success">
            {t('booking.success.title')}
          </h4>
        </div>

        <p className="text-muted mb-2">{t('booking.success.description')}</p>
        <p className="small text-info mb-3">{t('booking.success.saveHint')}</p>

        <div className="bg-light border rounded p-3 mb-3">
          <div className="row">
            <div className="col-sm-6 mb-2">
              <div className="small text-muted">
                {t('booking.success.codeLabel')}
              </div>
              <div className="d-flex align-items-center flex-wrap" style={{ gap: '8px' }}>
                <div
                  className="h4 font-weight-bold text-danger mb-0"
                  data-testid="created-reservation-code"
                >
                  {createdCode}
                </div>
                <button
                  type="button"
                  className="btn btn-sm btn-outline-secondary"
                  onClick={handleCopyCode}
                >
                  {copiedCode ? t('booking.success.copied') : t('booking.success.copyCode')}
                </button>
              </div>
            </div>
            <div className="col-sm-6 mb-2">
              <div className="small text-muted">{t('reservations.date')}</div>
              <div className="font-weight-bold">
                {formatDisplayDateTime(createdReservation.reserved_at)}
              </div>
            </div>
            <div className="col-sm-6 mb-2 mb-sm-0">
              <div className="small text-muted">{t('booking.guests')}</div>
              <div className="font-weight-bold">
                {createdReservation.guests}
              </div>
            </div>
            <div className="col-sm-6">
              <div className="small text-muted">{t('reservations.table')}</div>
              <div className="font-weight-bold">{tableSummary}</div>
            </div>
          </div>

          {createdReservation.items?.length > 0 && (
            <div className="mt-3 pt-2 border-top">
              <div className="small text-muted mb-1">
                {t('booking.menuSelectedTitle')}
              </div>
              <ul className="list-unstyled mb-1 small">
                {createdReservation.items.map((item) => (
                  <li
                    key={item.menu_item_id}
                    className="d-flex justify-content-between"
                  >
                    <span>
                      {item.name} × {item.quantity}
                    </span>
                    <span className="font-weight-bold">
                      {formatPriceVnd(item.line_total ?? item.unit_price * item.quantity)}
                    </span>
                  </li>
                ))}
              </ul>
              <div className="d-flex justify-content-between small font-weight-bold border-top pt-1">
                <span>{t('booking.menuTotalLabel')}</span>
                <span className="text-danger">
                  {formatPriceVnd(createdReservation.pre_order_total)}
                </span>
              </div>
            </div>
          )}
        </div>

        <div className="d-flex flex-wrap" style={{ gap: '10px' }}>
          <Link
            to={`/ReservationLookup?code=${encodeURIComponent(createdCode || '')}`}
            className="btn3 flex-c-m size13 txt11 trans-0-4 px-4"
          >
            {t('booking.success.lookupAction')}
          </Link>
          <button
            type="button"
            className="btn btn-outline-secondary bo-rad-10"
            onClick={resetBookingResult}
          >
            {t('booking.success.bookAnother')}
          </button>
        </div>
      </div>
    );
  }

  const scrollToFirstError = (errors) => {
    const firstKey = FIELD_ERROR_ORDER.find((key) => Boolean(errors?.[key]));
    if (!firstKey || typeof document === 'undefined') return;
    const targetId = `${idPrefix}-${firstKey}`;
    const runScroll = () => {
      const el = document.getElementById(targetId);
      if (!el) return;
      if (typeof el.scrollIntoView === 'function') {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      if (firstKey !== 'tableIds' && typeof el.focus === 'function') {
        try {
          el.focus({ preventScroll: true });
        } catch {
          el.focus();
        }
      }
    };
    if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
      window.requestAnimationFrame(runScroll);
    } else {
      runScroll();
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    await submit({
      requireTableSelection: isFullMode,
      onValidationError: scrollToFirstError,
    });
  };

  const dateField = (colClass) => (
    <div className={colClass}>
      <div className="m-b-23">
        <label htmlFor={`${idPrefix}-date`} className="txt9 d-block mb-0">
          {t('booking.date')}
          <span className="text-danger ml-1">*</span>
        </label>
        <div
          className={`wrap-inputdate pos-relative txt10 size12 bo2 bo-rad-10 m-t-3 bgwhite ${
            fieldErrors.date ? 'border-danger' : ''
          }`}
        >
          <DatePicker
            id={`${idPrefix}-date`}
            selected={values.date}
            onChange={(d) => setters.setDate(d)}
            minDate={new Date()}
            className="bo-rad-10 sizefull txt10 p-l-20 border-0"
            dateFormat="dd/MM/yyyy"
            renderCustomHeader={renderCustomDatePickerHeader}
            aria-invalid={Boolean(fieldErrors.date)}
            aria-describedby={
              fieldErrors.date ? `${idPrefix}-date-err` : undefined
            }
          />
          <i
            className="btn-calendar fa fa-calendar ab-r-m hov-pointer m-r-18"
            aria-hidden="true"
          />
        </div>
        <FieldError
          id={`${idPrefix}-date-err`}
          message={getFieldErrorText('date')}
        />
      </div>
    </div>
  );

  const timeField = (colClass) => (
    <TemplateSelectField
      colClass={colClass}
      id={`${idPrefix}-time`}
      label={t('booking.time')}
      required
      wrapperClass="wrap-inputtime"
      valueOption={selectedTimeOption}
      options={timeSlots}
      onChange={setters.setTime}
      errorId={`${idPrefix}-time-err`}
      errorMessage={getFieldErrorText('time')}
    />
  );

  const guestsField = (colClass) => (
    <TemplateSelectField
      colClass={colClass}
      id={`${idPrefix}-guests`}
      label={t('booking.guests')}
      required
      wrapperClass={isFullMode ? 'wrap-inputpeople' : 'wrap-inputguest'}
      valueOption={selectedGuestOption}
      options={guestOptions}
      onChange={(val) => setters.setGuests(Number(val))}
      errorId={`${idPrefix}-guests-err`}
      errorMessage={getFieldErrorText('guests')}
    />
  );

  const nameField = (colClass) => (
    <TemplateTextField
      colClass={colClass}
      id={`${idPrefix}-fullName`}
      label={t('booking.name')}
      required
      wrapperClass="wrap-inputname"
      maxLength={150}
      placeholder={t('booking.name')}
      value={values.fullName}
      onChange={setters.setFullName}
      errorId={`${idPrefix}-fullName-err`}
      errorMessage={getFieldErrorText('fullName')}
    />
  );

  const phoneField = (colClass) => (
    <TemplateTextField
      colClass={colClass}
      id={`${idPrefix}-phone`}
      label={t('booking.phone')}
      required
      wrapperClass="wrap-inputphone"
      type="tel"
      maxLength={20}
      placeholder={t('booking.phonePlaceholder')}
      value={values.phone}
      onChange={setters.setPhone}
      errorId={`${idPrefix}-phone-err`}
      errorMessage={getFieldErrorText('phone')}
    />
  );

  const emailField = (colClass) => (
    <TemplateTextField
      colClass={colClass}
      id={`${idPrefix}-email`}
      label={t('booking.email')}
      optionalHint={t('booking.recommended')}
      wrapperClass="wrap-inputemail"
      type="email"
      maxLength={150}
      placeholder={t('booking.emailPlaceholder')}
      value={values.email}
      onChange={setters.setEmail}
      errorId={`${idPrefix}-email-err`}
      errorMessage={getFieldErrorText('email')}
    />
  );

  const noteField = (colClass) => (
    <TemplateTextField
      colClass={colClass}
      id={`${idPrefix}-note`}
      label={t('booking.specialRequest')}
      wrapperClass="wrap-inputemail"
      maxLength={500}
      placeholder={t('booking.notePlaceholder')}
      value={values.note}
      onChange={setters.setNote}
    />
  );

  const menuPreOrderSection = (
    <MenuPreOrderTable
      menuItems={menuItems}
      loading={menuLoading}
      error={menuError}
      onRetry={reloadMenu}
      selectedItems={selectedItems}
      onAddItem={addMenuItem}
      onUpdateQty={updateMenuItemQuantity}
      onRemoveItem={removeMenuItem}
      preOrderTotal={preOrderTotal}
      compact={!isFullMode}
    />
  );

  return (
    <form
      className={
        isFullMode
          ? 'wrap-form-reservation size22 m-l-r-auto'
          : 'wrap-form-booking'
      }
      onSubmit={handleSubmit}
      noValidate
    >
      {submitError && (
        <div className="alert alert-danger m-b-20" role="alert">
          {submitError}
        </div>
      )}

      {isFullMode ? (
        <>
          <div className="row">
            {dateField('col-md-4')}
            {timeField('col-md-4')}
            {guestsField('col-md-4')}
          </div>

          <div className="row">
            {nameField('col-md-4')}
            {phoneField('col-md-4')}
            {emailField('col-md-4')}
          </div>

          <div className="row">
            {noteField('col-md-8')}
            <TemplateTextField
              colClass="col-md-4"
              id={`${idPrefix}-promo`}
              label={t('booking.promoCodeLabel')}
              wrapperClass="wrap-inputname"
              maxLength={50}
              placeholder={t('booking.promoCodePlaceholder')}
              value={values.promoCode}
              onChange={setters.setPromoCode}
            />
          </div>

          {menuPreOrderSection}

          <div id={`${idPrefix}-tableIds`}>
            <TableLayoutSelector
              tables={tables}
              layoutItems={layoutItems}
              selectedTableIds={selectedTableIds}
              onToggleTable={toggleTableSelection}
              guests={values.guests}
              loading={layoutLoading}
              error={layoutError}
              onRetry={reloadLayout}
              validationError={fieldErrors.tableIds || ''}
            />
          </div>
        </>
      ) : (
        <>
          <div className="row">
            <div className="col-md-6">
              <div className="row">
                {dateField('col-12')}
                {timeField('col-12')}
                {guestsField('col-12')}
              </div>
            </div>
            <div className="col-md-6">
              <div className="row">
                {nameField('col-12')}
                {phoneField('col-12')}
                {emailField('col-12')}
              </div>
            </div>
          </div>

          <div className="row">
            {noteField('col-12')}
          </div>

          {menuPreOrderSection}
        </>
      )}

      <div className="wrap-btn-booking flex-c-m m-t-6">
        <button
          type="submit"
          className="btn3 flex-c-m size13 txt11 trans-0-4"
          disabled={submitting}
        >
          {submitting ? (
            <>
              <span
                className="spinner-border spinner-border-sm mr-2"
                aria-hidden="true"
              />
              {t('booking.submitting')}
            </>
          ) : (
            t('booking.submit')
          )}
        </button>
      </div>

      <div className="t-center m-t-15">
        <Link to="/ReservationLookup" className="txt10 mx-2">
          {t('booking.lookupLink')}
        </Link>
        {!isFullMode && (
          <Link to="/Reservation" className="txt10 mx-2">
            {t('booking.chooseTableLink')}
          </Link>
        )}
      </div>
    </form>
  );
}
