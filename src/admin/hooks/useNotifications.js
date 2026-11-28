// src/admin/hooks/useNotifications.js
// Tổng hợp thông báo thực tế theo role từ các API backend hiện có

import { useCallback, useEffect, useState } from 'react';
import adminApi from '../services/adminApi.js';

async function fetchNotifications(roleName) {
  if (!roleName) return [];
  const next = [];
  const tasks = [];

  if (roleName === 'ADMIN' || roleName === 'MANAGER') {
    tasks.push(
      adminApi.get('/admin/dashboard').then((res) => {
        const d = res.data?.data;
        if (!d) return;
        if (Number(d.active_orders) > 0) {
          next.push({
            id: 'active-orders',
            type: 'info',
            icon: 'fas fa-receipt',
            to: '/admin/orders',
            count: Number(d.active_orders),
            titleVi: `${d.active_orders} đơn hàng đang phục vụ`,
            titleEn: `${d.active_orders} active orders`,
          });
        }
        if (Number(d.pending_reservations) > 0) {
          next.push({
            id: 'pending-reservations',
            type: 'warn',
            icon: 'fas fa-calendar-check',
            to: '/admin/reservations',
            count: Number(d.pending_reservations),
            titleVi: `${d.pending_reservations} đặt bàn chờ xác nhận`,
            titleEn: `${d.pending_reservations} pending reservations`,
          });
        }
      }),
    );
  } else if (roleName === 'WAITER' || roleName === 'CASHIER') {
    tasks.push(
      adminApi.get('/orders', { params: { status: 'OPEN', pageSize: 1 } }).then((res) => {
        const total = res.data?.data?.meta?.total ?? 0;
        if (total > 0) {
          next.push({
            id: 'open-orders',
            type: 'info',
            icon: 'fas fa-receipt',
            to: '/admin/orders',
            count: total,
            titleVi: `${total} đơn mới đang mở`,
            titleEn: `${total} open orders`,
          });
        }
      }),
    );
    if (roleName === 'WAITER') {
      tasks.push(
        adminApi.get('/reservations', { params: { status: 'PENDING', pageSize: 1 } }).then((res) => {
          const total = res.data?.data?.meta?.total ?? 0;
          if (total > 0) {
            next.push({
              id: 'pending-reservations',
              type: 'warn',
              icon: 'fas fa-calendar-check',
              to: '/admin/reservations',
              count: total,
              titleVi: `${total} đặt bàn chờ xác nhận`,
              titleEn: `${total} pending reservations`,
            });
          }
        }),
      );
    }
  }

  if (roleName === 'ADMIN' || roleName === 'MANAGER' || roleName === 'CHEF') {
    tasks.push(
      adminApi.get('/ingredients/low-stock').then((res) => {
        const rows = res.data?.data;
        if (Array.isArray(rows) && rows.length > 0) {
          next.push({
            id: 'low-stock',
            type: 'danger',
            icon: 'fas fa-exclamation-triangle',
            to: '/admin/inventory',
            count: rows.length,
            titleVi: `${rows.length} nguyên liệu dưới ngưỡng tồn`,
            titleEn: `${rows.length} low-stock ingredients`,
          });
        }
      }),
    );
  }

  await Promise.allSettled(tasks);
  return next;
}

export function useNotifications(roleName) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);

  const refresh = useCallback(async () => {
    if (!roleName) return;
    setLoading(true);
    try {
      const next = await fetchNotifications(roleName);
      setItems(next);
    } finally {
      setLoading(false);
    }
  }, [roleName]);

  useEffect(() => {
    let active = true;
    fetchNotifications(roleName).then((next) => {
      if (active) setItems(next);
    });
    return () => {
      active = false;
    };
  }, [roleName]);

  const totalCount = items.reduce((sum, item) => sum + (item.count || 1), 0);

  return { items, totalCount, loading, refresh };
}

export default useNotifications;
