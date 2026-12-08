// src/hooks/useRestaurantLayout.js
// Custom hook to load restaurant layout items and dining tables by area

import { useCallback, useEffect, useMemo, useState } from 'react';
import { fetchLayout, fetchPublicTables } from '../services/layoutService.js';

export function useRestaurantLayout() {
  const [items, setItems] = useState([]);
  const [tables, setTables] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const reload = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [layoutData, tableData] = await Promise.all([
        fetchLayout(),
        fetchPublicTables(),
      ]);
      setItems(Array.isArray(layoutData) ? layoutData : []);
      setTables(Array.isArray(tableData) ? tableData : []);
    } catch (err) {
      const msg =
        err?.response?.data?.error?.message ||
        err?.message ||
        'Không thể tải dữ liệu kiến trúc nhà hàng';
      setError(msg);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

  const tablesById = useMemo(() => {
    const map = new Map();
    for (const table of tables) {
      map.set(table.id, table);
    }
    return map;
  }, [tables]);

  const tablesByArea = useMemo(() => {
    const grouped = {
      'Tầng 1': [],
      'Tầng 2': [],
      'Sân vườn': [],
    };
    for (const table of tables) {
      if (grouped[table.area]) {
        grouped[table.area].push(table);
      } else {
        grouped[table.area] = [table];
      }
    }
    return grouped;
  }, [tables]);

  const mergedItems = useMemo(
    () =>
      items.map((item) => {
        if (item.item_type === 'BÀN_ĂN' && item.table_id && tablesById.has(item.table_id)) {
          const t = tablesById.get(item.table_id);
          return {
            ...item,
            table_code: item.table_code || t.code,
            table_area: item.table_area || t.area,
            table_capacity: item.table_capacity ?? t.capacity,
            table_status: item.table_status || t.status,
          };
        }
        return item;
      }),
    [items, tablesById]
  );

  const isEmpty = !loading && !error && mergedItems.length === 0 && tables.length === 0;

  return {
    items: mergedItems,
    tables,
    tablesByArea,
    loading,
    error,
    isEmpty,
    reload,
  };
}
