// src/hooks/useReservationLookup.js
// Custom hook tra cứu và tự hủy đặt bàn bằng mã đặt bàn

import { useCallback, useState } from 'react';
import {
  cancelReservationByCode,
  lookupReservationByCode,
} from '../services/reservationPublicService.js';

export function useReservationLookup(initialCode = '') {
  const [code, setCode] = useState(initialCode);
  const [loading, setLoading] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [error, setError] = useState('');
  const [cancelError, setCancelError] = useState('');
  const [cancelSuccess, setCancelSuccess] = useState('');
  const [validationError, setValidationError] = useState('');
  const [reservation, setReservation] = useState(null);

  const search = useCallback(async (rawCode) => {
    const target = String(rawCode ?? code).trim().toUpperCase();
    setValidationError('');
    setError('');
    setCancelError('');
    setCancelSuccess('');

    if (!target) {
      setValidationError('reservationLookup.codeRequired');
      setReservation(null);
      return null;
    }
    if (!/^[A-Z0-9-]{4,20}$/.test(target)) {
      setValidationError('reservationLookup.codeInvalid');
      setReservation(null);
      return null;
    }

    setLoading(true);
    try {
      const data = await lookupReservationByCode(target);
      setReservation(data);
      return data;
    } catch (err) {
      setReservation(null);
      const msg =
        err?.response?.data?.error?.message ||
        err?.message ||
        'Không tìm thấy lượt đặt bàn';
      setError(msg);
      return null;
    } finally {
      setLoading(false);
    }
  }, [code]);

  const cancelBooking = useCallback(async ({ phone, reason } = {}) => {
    if (!reservation?.reservation_code || cancelling) return null;
    setCancelling(true);
    setCancelError('');
    setCancelSuccess('');
    try {
      const updated = await cancelReservationByCode(reservation.reservation_code, { phone, reason });
      setReservation(updated);
      setCancelSuccess('reservationLookup.cancelSuccess');
      return updated;
    } catch (err) {
      const msg =
        err?.response?.data?.error?.message ||
        err?.message ||
        'Không thể hủy lượt đặt bàn';
      setCancelError(msg);
      return null;
    } finally {
      setCancelling(false);
    }
  }, [reservation, cancelling]);

  return {
    code,
    setCode: (val) => {
      setCode(val);
      if (validationError) setValidationError('');
    },
    loading,
    cancelling,
    error,
    cancelError,
    cancelSuccess,
    validationError,
    reservation,
    search,
    cancelBooking,
  };
}
