// src/hooks/useReservationLookup.js
// Custom hook tra cứu và tự hủy đặt bàn bằng mã đặt bàn + số điện thoại (POST /reservations/lookup & /cancel)

import { useCallback, useState } from 'react';
import {
  cancelReservation,
  lookupReservation,
} from '../services/reservationPublicService.js';

const CODE_RE = /^HB-([A-Z2-9]{6}|[A-F0-9]{8})$/;

function isValidVnPhone(raw) {
  const compact = String(raw || '').trim().replace(/[\s.-]/g, '');
  let normalized = compact;
  if (normalized.startsWith('+84')) normalized = `0${normalized.slice(3)}`;
  else if (normalized.startsWith('84') && normalized.length === 11) normalized = `0${normalized.slice(2)}`;
  return /^0\d{9}$/.test(normalized);
}

export function useReservationLookup(initialCode = '') {
  const [code, setCode] = useState(initialCode);
  const [phone, setPhone] = useState('');
  const [loading, setLoading] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [error, setError] = useState('');
  const [cancelError, setCancelError] = useState('');
  const [cancelSuccess, setCancelSuccess] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [reservations, setReservations] = useState([]);

  const search = useCallback(async (rawCode, rawPhone) => {
    const targetCode = String(rawCode ?? code).trim().toUpperCase();
    const targetPhone = String(rawPhone ?? phone).trim();
    setFieldErrors({});
    setError('');
    setCancelError('');
    setCancelSuccess('');

    const errs = {};
    if (!targetCode && !targetPhone) {
      errs.form = 'reservationLookup.eitherRequired';
    } else {
      if (targetCode && !CODE_RE.test(targetCode)) {
        errs.code = 'reservationLookup.codeInvalid';
      }
      if (targetPhone && !isValidVnPhone(targetPhone)) {
        errs.phone = 'reservationLookup.phoneInvalid';
      }
    }

    if (Object.keys(errs).length > 0) {
      setFieldErrors(errs);
      setReservations([]);
      return null;
    }

    setLoading(true);
    try {
      const data = await lookupReservation({ code: targetCode, phone: targetPhone });
      const list = Array.isArray(data)
        ? data
        : Array.isArray(data?.items)
          ? data.items
          : data
            ? [data]
            : [];
      setReservations(list);
      return data;
    } catch (err) {
      setReservations([]);
      const status = err?.response?.status;
      if (status === 429) {
        setError('Bạn thao tác quá nhanh, vui lòng thử lại sau ít phút.');
      } else {
        const msg =
          err?.response?.data?.error?.message ||
          err?.message ||
          'Không tìm thấy đơn đặt bàn với thông tin này.';
        setError(msg);
      }
      return null;
    } finally {
      setLoading(false);
    }
  }, [code, phone]);

  const cancelBooking = useCallback(async ({ reservationCode, phone: overridePhone, reason } = {}) => {
    const targetCode =
      reservationCode ||
      reservations[0]?.reservationCode ||
      reservations[0]?.reservation_code;
    const targetPhone = String(overridePhone ?? phone).trim();
    if (!targetCode || cancelling) return null;

    if (!targetPhone || !isValidVnPhone(targetPhone)) {
      setCancelError('Vui lòng nhập số điện thoại hợp lệ đã dùng khi đặt bàn.');
      return null;
    }

    setCancelling(true);
    setCancelError('');
    setCancelSuccess('');
    try {
      const updated = await cancelReservation({
        code: targetCode,
        phone: targetPhone,
        reason,
      });
      setReservations((prev) =>
        prev.map((item) => {
          const itemCode = item.reservationCode || item.reservation_code;
          if (itemCode !== targetCode) return item;
          return {
            ...item,
            status: updated?.status || 'CANCELLED',
            canCancel: false,
          };
        })
      );
      setCancelSuccess('reservationLookup.cancelSuccess');
      return updated;
    } catch (err) {
      const status = err?.response?.status;
      if (status === 429) {
        setCancelError('Bạn thao tác quá nhanh, vui lòng thử lại sau ít phút.');
      } else {
        const msg =
          err?.response?.data?.error?.message ||
          err?.message ||
          'Đơn này không thể hủy online. Vui lòng gọi nhà hàng.';
        setCancelError(msg);
      }
      return null;
    } finally {
      setCancelling(false);
    }
  }, [reservations, phone, cancelling]);

  return {
    code,
    setCode: (val) => {
      setCode(val);
      if (fieldErrors.code || fieldErrors.form) {
        setFieldErrors((prev) => ({ ...prev, code: undefined, form: undefined }));
      }
    },
    phone,
    setPhone: (val) => {
      setPhone(val);
      if (fieldErrors.phone || fieldErrors.form) {
        setFieldErrors((prev) => ({ ...prev, phone: undefined, form: undefined }));
      }
    },
    loading,
    cancelling,
    error,
    cancelError,
    cancelSuccess,
    fieldErrors,
    reservation: reservations[0] || null,
    reservations,
    search,
    cancelBooking,
  };
}
