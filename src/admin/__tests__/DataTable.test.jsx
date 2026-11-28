// src/admin/__tests__/DataTable.test.jsx
import { describe, it, expect, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import DataTable from '../components/DataTable.jsx';

const COLUMNS = [
  { key: 'id', label: 'ID', sortable: true },
  { key: 'name', label: 'Tên món', sortable: true },
  { key: 'price', label: 'Giá', sortable: true, align: 'right' },
];

const ROWS = [
  { id: 1, name: 'Bún chả', price: 65000, status: 'AVAILABLE' },
  { id: 2, name: 'Phở bò', price: 55000, status: 'AVAILABLE' },
  { id: 3, name: 'Cơm tấm', price: 75000, status: 'HIDDEN' },
];

describe('DataTable component', () => {
  it('renders loading, error, and empty states', () => {
    const { rerender } = render(<DataTable columns={COLUMNS} rows={[]} loading />);
    expect(screen.getByRole('status')).toHaveTextContent('Đang tải...');

    rerender(
      <DataTable
        columns={COLUMNS}
        rows={[]}
        error="Lỗi tải dữ liệu API"
        emptyTitle="Danh sách trống"
      />,
    );
    expect(screen.getByRole('alert')).toHaveTextContent('Lỗi tải dữ liệu API');
    expect(screen.getByText('Danh sách trống')).toBeInTheDocument();
  });

  it('supports search filtering, column sorting, and filter tabs', async () => {
    const user = userEvent.setup();
    const onTabChange = vi.fn();

    render(
      <DataTable
        columns={COLUMNS}
        rows={ROWS}
        searchable
        searchPlaceholder="Tìm món..."
        filterTabs={[
          { value: '', label: 'Tất cả', count: 3 },
          { value: 'AVAILABLE', label: 'Đang bán', count: 2 },
        ]}
        activeTab=""
        onTabChange={onTabChange}
      />,
    );

    // Kiểm tra tab filter
    await user.click(screen.getByRole('tab', { name: /Đang bán/i }));
    expect(onTabChange).toHaveBeenCalledWith('AVAILABLE');

    // Sắp xếp theo cột Giá tăng dần
    await user.click(screen.getByRole('button', { name: 'Giá' }));
    const tbody = screen.getByRole('table').querySelector('tbody');
    const firstRowCells = within(tbody).getAllByRole('row')[0];
    expect(firstRowCells).toHaveTextContent('Phở bò');

    // Tìm kiếm client-side
    const searchInput = screen.getByPlaceholderText('Tìm món...');
    await user.type(searchInput, 'Cơm');
    expect(screen.getByText('Cơm tấm')).toBeInTheDocument();
    expect(screen.queryByText('Phở bò')).not.toBeInTheDocument();
  });

  it('supports server-side pagination', async () => {
    const user = userEvent.setup();
    const onPageChange = vi.fn();

    render(
      <DataTable
        columns={COLUMNS}
        rows={ROWS}
        page={1}
        pageSize={3}
        total={9}
        onPageChange={onPageChange}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Trang sau' }));
    expect(onPageChange).toHaveBeenCalledWith(2);
  });
});
