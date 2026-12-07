import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { LanguageProvider } from '../../i18n/LanguageProvider.jsx';

const mockGetRevenueReport = vi.fn();
const mockGetTopItems = vi.fn();
const mockGetOverviewReport = vi.fn();
const mockExportReportsCsv = vi.fn();
const mockGetDashboardSummary = vi.fn();
const mockGetOrders = vi.fn();
const mockGetReservations = vi.fn();
const mockGetLowStock = vi.fn();

vi.mock('../services/dashboardService.js', () => ({
  getRevenueReport: (...args) => mockGetRevenueReport(...args),
  getTopItems: (...args) => mockGetTopItems(...args),
  getOverviewReport: (...args) => mockGetOverviewReport(...args),
  exportReportsCsv: (...args) => mockExportReportsCsv(...args),
  getDashboardSummary: (...args) => mockGetDashboardSummary(...args),
}));

vi.mock('../services/ordersService.js', () => ({
  getOrders: (...args) => mockGetOrders(...args),
}));

vi.mock('../services/reservationsService.js', () => ({
  getReservations: (...args) => mockGetReservations(...args),
}));

vi.mock('../services/inventoryService.js', () => ({
  getLowStock: (...args) => mockGetLowStock(...args),
}));

import ReportsPage from '../pages/ReportsPage.jsx';
import DashboardPage from '../pages/DashboardPage.jsx';

describe('Stage 5 ReportsPage & DashboardPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetRevenueReport.mockResolvedValue([
      { date: '2026-11-28', order_count: 5, gross_revenue: 1500000, refunded_amount: 100000, revenue: 1400000 },
    ]);
    mockGetTopItems.mockResolvedValue([
      { name: 'Phở Bò Đặc Biệt', total_qty: 12, total_revenue: 960000 },
    ]);
    mockGetOverviewReport.mockResolvedValue({
      timezone: 'Asia/Ho_Chi_Minh (local SYSDATETIME)',
      summary: {
        total_orders: 10,
        paid_orders: 8,
        cancelled_orders: 2,
        cancel_rate_pct: 20,
        avg_orders_per_day: 2.5,
        avg_order_value: 175000,
        gross_revenue: 1500000,
        total_refunded: 100000,
        net_revenue: 1400000,
        total_reservations: 8,
        no_show_reservations: 1,
        no_show_rate_pct: 12.5,
      },
      by_method: [{ method: 'CASH', payment_count: 5, revenue: 900000 }],
      by_hour: [{ hour: 19, order_count: 4, revenue: 800000 }],
      by_employee: [{ employee_id: 1, employee_name: 'Trần Thị B', order_count: 5, revenue: 1100000 }],
    });
    mockExportReportsCsv.mockResolvedValue(new Blob(['csv'], { type: 'text/csv' }));
  });

  it('ReportsPage renders extended KPIs, breakdowns, groupBy, and CSV export', async () => {
    URL.createObjectURL = vi.fn(() => 'blob:mock');
    URL.revokeObjectURL = vi.fn();

    render(
      <MemoryRouter>
        <ReportsPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('20%')).toBeInTheDocument();
      expect(screen.getByText('12.5%')).toBeInTheDocument();
      expect(screen.getByText(/Tiền mặt/)).toBeInTheDocument();
      expect(screen.getByText(/19:00 – 19:59/)).toBeInTheDocument();
      expect(screen.getByText('Trần Thị B')).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText('Nhóm theo'), { target: { value: 'week' } });
    await waitFor(() => {
      expect(mockGetRevenueReport).toHaveBeenCalledWith(expect.objectContaining({ groupBy: 'week' }));
    });

    fireEvent.click(screen.getByRole('button', { name: /Xuất CSV/i }));
    await waitFor(() => {
      expect(mockExportReportsCsv).toHaveBeenCalled();
    });
  });

  it('DashboardPage renders today metrics, open orders, pending reservations, and low-stock alert', async () => {
    mockGetDashboardSummary.mockResolvedValue({
      revenue_today: 2500000,
      orders_today: 12,
      active_orders: 3,
      reservations_today: 6,
      pending_reservations: 2,
      available_tables: 8,
      total_tables: 12,
      occupied_tables: 3,
      reserved_tables: 1,
      low_stock_count: 1,
    });
    mockGetOrders.mockResolvedValue({ items: [{ id: 101, table_code: 'B01', status: 'OPEN' }] });
    mockGetReservations.mockResolvedValue({ items: [] });
    mockGetLowStock.mockResolvedValue([
      { id: 1, name: 'Thịt bò', current_stock: 2, min_stock: 5, unit: 'kg' },
    ]);

    render(
      <MemoryRouter>
        <LanguageProvider>
          <DashboardPage />
        </LanguageProvider>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Doanh thu hôm nay')).toBeInTheDocument();
      expect(screen.getByText(/3 đơn đang phục vụ/)).toBeInTheDocument();
      expect(screen.getByText(/2 đơn chờ xác nhận/)).toBeInTheDocument();
      expect(screen.getByText('Thịt bò')).toBeInTheDocument();
    });
  });
});
