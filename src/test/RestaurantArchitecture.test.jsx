// src/test/RestaurantArchitecture.test.jsx
// React Testing Library tests for floor selection, table info modal, and WebGL fallback

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import RestaurantArchitecture from '../pages/RestaurantArchitecture';

vi.mock('../services/layoutService.js', () => ({
  fetchLayout: vi.fn(),
  fetchPublicTables: vi.fn(),
}));

vi.mock('../utils/restaurantScene3D.js', () => ({
  isWebGLAvailable: vi.fn(() => false),
  createRestaurantScene: vi.fn(),
}));

import { fetchLayout, fetchPublicTables } from '../services/layoutService.js';
import { isWebGLAvailable } from '../utils/restaurantScene3D.js';

const MOCK_TABLES = [
  { id: 1, code: 'T1-01', area: 'Tầng 1', capacity: 4, status: 'AVAILABLE' },
  { id: 2, code: 'T2-01', area: 'Tầng 2', capacity: 6, status: 'RESERVED' },
  { id: 3, code: 'SV-01', area: 'Sân vườn', capacity: 4, status: 'OCCUPIED' },
];

const MOCK_LAYOUT = [
  {
    id: 10,
    item_type: 'CỔNG',
    floor: 'Ngoại thất',
    pos_x: 0,
    pos_y: 0,
    pos_z: 8,
    rot_y: 0,
    width: 3.4,
    depth: 0.6,
    height: 3.2,
    label: 'Cổng chính',
    table_id: null,
  },
];

describe('RestaurantArchitecture', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    isWebGLAvailable.mockReturnValue(false);
    fetchLayout.mockResolvedValue(MOCK_LAYOUT);
    fetchPublicTables.mockResolvedValue(MOCK_TABLES);
  });

  it('renders SVG fallback when WebGL is not supported', async () => {
    render(<RestaurantArchitecture />);

    await waitFor(() => {
      expect(screen.getByRole('region', { name: /Sơ đồ kiến trúc 2D dự phòng/i })).toBeInTheDocument();
    });
    expect(screen.getByText(/không hỗ trợ WebGL/i)).toBeInTheDocument();
  });

  it('switches to interior mode, selects floors, and opens table info modal on click', async () => {
    render(<RestaurantArchitecture />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Vào bên trong nội thất/i })).toBeInTheDocument();
    });

    // Enter interior mode
    fireEvent.click(screen.getByRole('button', { name: /Vào bên trong nội thất/i }));

    const floor1Btn = screen.getByRole('button', { name: 'Chọn Tầng 1' });
    const floor2Btn = screen.getByRole('button', { name: 'Chọn Tầng 2' });
    expect(floor1Btn).toHaveAttribute('aria-pressed', 'true');
    expect(floor2Btn).toHaveAttribute('aria-pressed', 'false');

    // Switch to Tầng 2
    fireEvent.click(floor2Btn);
    expect(floor2Btn).toHaveAttribute('aria-pressed', 'true');
    expect(floor1Btn).toHaveAttribute('aria-pressed', 'false');

    // Click table T2-01 to open Bootstrap modal
    const tableBtn = screen.getAllByRole('button', { name: /Xem thông tin bàn T2-01/i })[0];
    fireEvent.click(tableBtn);

    const dialog = await waitFor(() => screen.getByRole('dialog'));
    expect(within(dialog).getByText('Thông tin bàn T2-01')).toBeInTheDocument();
    expect(within(dialog).getByText('6 người')).toBeInTheDocument();
    expect(within(dialog).getByText('Đã đặt')).toBeInTheDocument();
  });
});
