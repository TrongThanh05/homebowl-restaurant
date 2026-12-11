// src/hooks/useReservationBooking.js
// Custom hook tách toàn bộ state, validate và gọi API đặt bàn khỏi component hiển thị

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  createPublicReservation,
  fetchAvailableMenuItems,
  fetchReservationAvailability,
  fetchRestaurantLayoutForSlot,
} from '../services/reservationPublicService.js';

export const DEFAULT_BOOKING_CONFIG = {
  open_time: '09:30',
  close_time: '23:00',
  last_slot_time: '21:00',
  slot_minutes: 30,
  max_guests: 10,
  hold_minutes: 120,
};

export const TABLE_TYPE_OPTIONS = [
  { value: 'STANDARD', labelKey: 'booking.tableType.STANDARD' },
  { value: 'VIP', labelKey: 'booking.tableType.VIP' },
  { value: 'OUTDOOR', labelKey: 'booking.tableType.OUTDOOR' },
];

export const SEATING_PREFERENCE_OPTIONS = [
  { value: 'WINDOW', labelKey: 'booking.seating.WINDOW' },
  { value: 'PRIVATE', labelKey: 'booking.seating.PRIVATE' },
  { value: 'OUTDOOR', labelKey: 'booking.seating.OUTDOOR' },
  { value: 'QUIET', labelKey: 'booking.seating.QUIET' },
  { value: 'NEAR_BAR', labelKey: 'booking.seating.NEAR_BAR' },
];

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_CHAR_RE = /^[0-9+\-\s().]{8,20}$/;

export function formatLocalYyyyMmDd(date) {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) return '';
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function buildTimeSlots(openTime = '09:30', lastSlotTime = '21:00', stepMinutes = 30) {
  const [oh, om] = String(openTime).split(':').map(Number);
  const [ch, cm] = String(lastSlotTime).split(':').map(Number);
  if (!Number.isFinite(oh) || !Number.isFinite(om) || !Number.isFinite(ch) || !Number.isFinite(cm)) {
    return [];
  }
  const start = oh * 60 + om;
  const end = ch * 60 + cm;
  const step = Math.max(10, Number(stepMinutes) || 30);
  const slots = [];
  for (let mins = start; mins <= end; mins += step) {
    const h = String(Math.floor(mins / 60)).padStart(2, '0');
    const m = String(mins % 60).padStart(2, '0');
    const val = `${h}:${m}`;
    slots.push({ value: val, label: val });
  }
  return slots;
}

export function getDefaultFutureSlot(openTime = '09:30', lastSlotTime = '21:00', stepMinutes = 30) {
  const now = new Date();
  const slots = buildTimeSlots(openTime, lastSlotTime, stepMinutes);
  const nowMins = now.getHours() * 60 + now.getMinutes() + 30;
  const todaySlot = slots.find((s) => {
    const [h, m] = s.value.split(':').map(Number);
    return h * 60 + m >= nowMins;
  });
  if (todaySlot) {
    return { date: new Date(now.getFullYear(), now.getMonth(), now.getDate()), time: todaySlot.value };
  }
  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  return { date: tomorrow, time: slots[0]?.value || '18:00' };
}

export function validateBookingValues(values, { tables = [], requireTableSelection = false, maxGuests = 10 } = {}) {
  const errors = {};

  if (!values.date || !formatLocalYyyyMmDd(values.date)) {
    errors.date = 'validation.dateRequired';
  } else {
    const today = new Date();
    const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    const chosenDay = new Date(values.date.getFullYear(), values.date.getMonth(), values.date.getDate());
    if (chosenDay < todayStart) {
      errors.date = 'validation.datePast';
    }
  }

  if (!values.time) {
    errors.time = 'validation.timeRequired';
  } else if (values.date instanceof Date && !Number.isNaN(values.date.getTime())) {
    const [hh, mm] = String(values.time).split(':').map(Number);
    const chosenInstant = new Date(
      values.date.getFullYear(),
      values.date.getMonth(),
      values.date.getDate(),
      hh || 0,
      mm || 0,
      0,
      0
    );
    if (chosenInstant <= new Date()) {
      errors.time = 'validation.timePast';
    }
  }

  const guestsNum = Number(values.guests);
  if (!Number.isInteger(guestsNum) || guestsNum <= 0) {
    errors.guests = 'validation.guestsPositive';
  } else if (guestsNum > maxGuests) {
    errors.guests = 'validation.guestsMax';
  }

  const fullName = String(values.fullName || '').trim();
  if (!fullName) {
    errors.fullName = 'validation.required';
  } else if (fullName.length > 150) {
    errors.fullName = 'validation.maxLength150';
  }

  const phone = String(values.phone || '').trim();
  const digits = phone.replace(/\D/g, '');
  if (!phone) {
    errors.phone = 'validation.required';
  } else if (!PHONE_CHAR_RE.test(phone) || digits.length < 8 || digits.length > 15) {
    errors.phone = 'validation.phone';
  }

  const email = String(values.email || '').trim();
  if (email && (email.length > 150 || !EMAIL_RE.test(email))) {
    errors.email = 'validation.email';
  }

  const selectedIds = Array.isArray(values.tableIds) ? values.tableIds : [];
  const availableTables = tables.filter((t) => t.is_available);
  if (requireTableSelection && availableTables.length > 0 && selectedIds.length === 0) {
    errors.tableIds = 'validation.tableRequired';
  } else if (selectedIds.length > 0 && tables.length > 0) {
    const selectedCapacity = tables
      .filter((t) => selectedIds.includes(t.id))
      .reduce((sum, t) => sum + Number(t.capacity || 0), 0);
    if (guestsNum > selectedCapacity) {
      errors.tableIds = 'validation.capacityInsufficient';
    }
  }

  return errors;
}

export function useReservationBooking({ initialUser = null, enableLayout = true, lang = 'vi' } = {}) {
  const defaultSlot = useMemo(() => getDefaultFutureSlot(), []);

  const [date, setDate] = useState(defaultSlot.date);
  const [time, setTime] = useState(defaultSlot.time);
  const [guests, setGuests] = useState(2);
  const [note, setNote] = useState('');
  const [promoCode, setPromoCode] = useState('');

  const [fullNameInput, setFullNameInput] = useState(null);
  const [phoneInput, setPhoneInput] = useState(null);
  const [emailInput, setEmailInput] = useState(null);

  const fullName = fullNameInput !== null ? fullNameInput : (initialUser?.full_name || '');
  const phone = phoneInput !== null ? phoneInput : (initialUser?.phone || '');
  const email = emailInput !== null ? emailInput : (initialUser?.email || '');

  const [selectedTableIds, setSelectedTableIds] = useState([]);
  const [selectedItems, setSelectedItems] = useState([]);
  const [menuItems, setMenuItems] = useState([]);
  const [menuLoading, setMenuLoading] = useState(true);
  const [menuError, setMenuError] = useState('');
  const [config, setConfig] = useState(DEFAULT_BOOKING_CONFIG);
  const [tables, setTables] = useState([]);
  const [layoutItems, setLayoutItems] = useState([]);
  const [layoutLoading, setLayoutLoading] = useState(enableLayout);
  const [layoutError, setLayoutError] = useState('');

  const [fieldErrors, setFieldErrors] = useState({});
  const [submitError, setSubmitError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [createdReservation, setCreatedReservation] = useState(null);

  const timeSlots = useMemo(
    () => buildTimeSlots(config.open_time, config.last_slot_time || '21:00', config.slot_minutes),
    [config.open_time, config.last_slot_time, config.slot_minutes]
  );

  const dateStr = useMemo(() => formatLocalYyyyMmDd(date), [date]);

  const fetchSlotData = useCallback(async () => {
    const [availRes, layoutRes] = await Promise.all([
      fetchReservationAvailability({ date: dateStr, time, guests }),
      fetchRestaurantLayoutForSlot({ date: dateStr, time }),
    ]);
    return { availRes, layoutRes };
  }, [dateStr, time, guests]);

  const applySlotData = useCallback(({ availRes, layoutRes }) => {
    if (availRes?.config) {
      setConfig((prev) => ({ ...prev, ...availRes.config }));
    }
    const nextTables = Array.isArray(availRes?.tables)
      ? availRes.tables
      : (Array.isArray(layoutRes?.tables) ? layoutRes.tables : []);
    setTables(nextTables);
    setLayoutItems(Array.isArray(layoutRes?.items) ? layoutRes.items : []);

    const availableSet = new Set(nextTables.filter((t) => t.is_available).map((t) => t.id));
    setSelectedTableIds((prev) => prev.filter((id) => availableSet.has(id)));
  }, []);

  const loadAvailabilityAndLayout = useCallback(async () => {
    if (!enableLayout || !dateStr || !time) return;
    setLayoutLoading(true);
    setLayoutError('');
    try {
      const data = await fetchSlotData();
      applySlotData(data);
    } catch (err) {
      const msg =
        err?.response?.data?.error?.message ||
        err?.message ||
        'Không thể tải danh sách bàn trống';
      setLayoutError(msg);
      setTables([]);
    } finally {
      setLayoutLoading(false);
    }
  }, [enableLayout, dateStr, time, fetchSlotData, applySlotData]);

  useEffect(() => {
    if (!enableLayout || !dateStr || !time) return undefined;
    let active = true;
    fetchSlotData()
      .then((data) => {
        if (!active) return;
        applySlotData(data);
        setLayoutError('');
      })
      .catch((err) => {
        if (!active) return;
        const msg =
          err?.response?.data?.error?.message ||
          err?.message ||
          'Không thể tải danh sách bàn trống';
        setLayoutError(msg);
        setTables([]);
      })
      .finally(() => {
        if (active) setLayoutLoading(false);
      });
    return () => {
      active = false;
    };
  }, [enableLayout, dateStr, time, fetchSlotData, applySlotData]);

  const loadMenuItems = useCallback(async () => {
    setMenuLoading(true);
    setMenuError('');
    try {
      const items = await fetchAvailableMenuItems({ lang });
      setMenuItems(Array.isArray(items) ? items : []);
    } catch (err) {
      setMenuError(err?.response?.data?.error?.message || err?.message || 'Không tải được thực đơn');
      setMenuItems([]);
    } finally {
      setMenuLoading(false);
    }
  }, [lang]);

  useEffect(() => {
    let active = true;
    fetchAvailableMenuItems({ lang })
      .then((items) => {
        if (!active) return;
        setMenuItems(Array.isArray(items) ? items : []);
        setMenuError('');
      })
      .catch((err) => {
        if (!active) return;
        setMenuError(err?.response?.data?.error?.message || err?.message || 'Không tải được thực đơn');
        setMenuItems([]);
      })
      .finally(() => {
        if (active) setMenuLoading(false);
      });
    return () => {
      active = false;
    };
  }, [lang]);

  const addMenuItem = useCallback(
    (menuItemId) => {
      const idNum = Number(menuItemId);
      const found = menuItems.find((m) => Number(m.id) === idNum);
      if (!found) return;
      setSelectedItems((prev) => {
        const existing = prev.find((i) => i.menu_item_id === idNum);
        if (existing) {
          return prev.map((i) =>
            i.menu_item_id === idNum
              ? { ...i, quantity: Math.min(99, i.quantity + 1) }
              : i
          );
        }
        return [
          ...prev,
          {
            menu_item_id: idNum,
            name: found.name,
            price: Number(found.price || 0),
            category_name: found.category_name || '',
            quantity: 1,
          },
        ];
      });
    },
    [menuItems]
  );

  const updateMenuItemQuantity = useCallback((menuItemId, nextQty) => {
    const idNum = Number(menuItemId);
    const qty = Number(nextQty);
    if (!Number.isFinite(qty) || qty <= 0) {
      setSelectedItems((prev) => prev.filter((i) => i.menu_item_id !== idNum));
      return;
    }
    const clamped = Math.min(99, Math.max(1, Math.round(qty)));
    setSelectedItems((prev) =>
      prev.map((i) => (i.menu_item_id === idNum ? { ...i, quantity: clamped } : i))
    );
  }, []);

  const removeMenuItem = useCallback((menuItemId) => {
    const idNum = Number(menuItemId);
    setSelectedItems((prev) => prev.filter((i) => i.menu_item_id !== idNum));
  }, []);

  const preOrderTotal = useMemo(
    () => selectedItems.reduce((sum, i) => sum + Number(i.price || 0) * Number(i.quantity || 0), 0),
    [selectedItems]
  );

  const toggleTableSelection = useCallback((tableId) => {
    setSelectedTableIds((prev) =>
      prev.includes(tableId) ? prev.filter((id) => id !== tableId) : [...prev, tableId]
    );
    setFieldErrors((prev) => {
      if (!prev.tableIds) return prev;
      const copy = { ...prev };
      delete copy.tableIds;
      return copy;
    });
  }, []);

  const clearFieldError = useCallback((field) => {
    setFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const copy = { ...prev };
      delete copy[field];
      return copy;
    });
  }, []);

  const selectedTables = useMemo(
    () => tables.filter((t) => selectedTableIds.includes(t.id)),
    [tables, selectedTableIds]
  );

  const selectedCapacity = useMemo(
    () => selectedTables.reduce((sum, t) => sum + Number(t.capacity || 0), 0),
    [selectedTables]
  );

  const submit = useCallback(async ({ requireTableSelection = enableLayout, onValidationError } = {}) => {
    if (submitting) return null;

    const errors = validateBookingValues(
      {
        date,
        time,
        guests,
        fullName,
        phone,
        email,
        tableIds: selectedTableIds,
      },
      {
        tables: enableLayout ? tables : [],
        requireTableSelection: enableLayout && requireTableSelection,
        maxGuests: config.max_guests || 10,
      }
    );

    setFieldErrors(errors);
    setSubmitError('');

    if (Object.keys(errors).length > 0) {
      if (typeof onValidationError === 'function') {
        onValidationError(errors);
      }
      return null;
    }

    setSubmitting(true);
    try {
      const payload = {
        reservedDate: dateStr,
        reservedTime: time,
        guests: Number(guests),
        fullName: fullName.trim(),
        phone: phone.trim(),
        ...(email.trim() ? { email: email.trim() } : {}),
        ...(selectedTableIds.length > 0 ? { table_ids: selectedTableIds } : {}),
        ...(selectedItems.length > 0
          ? { items: selectedItems.map((i) => ({ menu_item_id: i.menu_item_id, quantity: i.quantity })) }
          : {}),
        ...(note.trim() ? { note: note.trim() } : {}),
        ...(promoCode.trim() ? { promo_code: promoCode.trim() } : {}),
      };

      const created = await createPublicReservation(payload);
      setCreatedReservation(created);
      return created;
    } catch (err) {
      const errCode = err?.response?.data?.error?.code || err?.code;
      const status = err?.response?.status;
      let msg =
        err?.response?.data?.error?.message ||
        err?.message ||
        'Có lỗi xảy ra, vui lòng thử lại.';
      if (errCode === 'TOO_SOON') {
        msg = 'Vui lòng đặt trước ít nhất 2 giờ.';
      } else if (errCode === 'OUTSIDE_OPERATING_HOURS' || errCode === 'OUT_OF_HOURS') {
        msg = 'Giờ đặt nằm ngoài giờ mở cửa.';
      } else if (status === 429 || errCode === 'TOO_MANY_REQUESTS' || errCode === 'RATE_LIMITED') {
        msg = 'Bạn thao tác quá nhanh, vui lòng thử lại sau ít phút.';
      }
      setSubmitError(msg);
      if (status === 409 && enableLayout) {
        loadAvailabilityAndLayout();
      }
      return null;
    } finally {
      setSubmitting(false);
    }
  }, [
    submitting,
    date,
    time,
    guests,
    fullName,
    phone,
    email,
    selectedTableIds,
    selectedItems,
    tables,
    enableLayout,
    config.max_guests,
    dateStr,
    note,
    promoCode,
    loadAvailabilityAndLayout,
  ]);

  const resetBookingResult = useCallback(() => {
    setCreatedReservation(null);
    setSubmitError('');
    setFieldErrors({});
    setSelectedTableIds([]);
    setSelectedItems([]);
    loadAvailabilityAndLayout();
  }, [loadAvailabilityAndLayout]);

  return {
    values: {
      date,
      time,
      guests,
      note,
      promoCode,
      fullName,
      phone,
      email,
    },
    setters: {
      setDate: (val) => {
        if (enableLayout) setLayoutLoading(true);
        setDate(val);
        clearFieldError('date');
      },
      setTime: (val) => {
        if (enableLayout) setLayoutLoading(true);
        setTime(val);
        clearFieldError('time');
      },
      setGuests: (val) => {
        if (enableLayout) setLayoutLoading(true);
        setGuests(val);
        clearFieldError('guests');
        clearFieldError('tableIds');
      },
      setNote,
      setPromoCode,
      setFullName: (val) => { setFullNameInput(val); clearFieldError('fullName'); },
      setPhone: (val) => { setPhoneInput(val); clearFieldError('phone'); },
      setEmail: (val) => { setEmailInput(val); clearFieldError('email'); },
    },
    config,
    timeSlots,
    tables,
    layoutItems,
    layoutLoading,
    layoutError,
    reloadLayout: loadAvailabilityAndLayout,
    selectedTableIds,
    selectedTables,
    selectedCapacity,
    toggleTableSelection,
    menuItems,
    menuLoading,
    menuError,
    reloadMenu: loadMenuItems,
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
  };
}
