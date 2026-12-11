// src/test/Reservation.test.jsx
// React Testing Library tests cho Đặt bàn trực tuyến, Sơ đồ bàn, Tra cứu mã & Quản trị phân quyền

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';

import Reservation from '../pages/Reservation.jsx';
import ReservationLookupPage from '../pages/ReservationLookupPage.jsx';
import ReservationsPage from '../admin/pages/ReservationsPage.jsx';
import { LanguageProvider } from '../i18n/LanguageProvider.jsx';
import * as reservationPublicService from '../services/reservationPublicService.js';
import adminApi from '../admin/services/adminApi.js';

const mockUserState = { current: null };

vi.mock('../context/useAuth.js', () => ({
  useAuth: () => ({ user: mockUserState.current }),
}));

vi.mock('../services/reservationPublicService.js', () => ({
  fetchReservationAvailability: vi.fn(),
  fetchRestaurantLayoutForSlot: vi.fn(),
  fetchAvailableMenuItems: vi.fn(),
  createPublicReservation: vi.fn(),
  lookupReservation: vi.fn(),
  cancelReservation: vi.fn(),
}));

vi.mock('../admin/services/adminApi.js', () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
  },
}));

const MOCK_TABLES = [
  {
    id: 1,
    code: 'A01',
    area: 'Tầng 1',
    capacity: 2,
    table_type: 'STANDARD',
    status: 'AVAILABLE',
    is_available: true,
  },
  {
    id: 2,
    code: 'A02',
    area: 'Tầng 1',
    capacity: 4,
    table_type: 'VIP',
    status: 'AVAILABLE',
    is_available: true,
  },
  {
    id: 3,
    code: 'A03',
    area: 'Tầng 1',
    capacity: 4,
    table_type: 'STANDARD',
    status: 'OCCUPIED',
    is_available: false,
    unavailable_reason: 'RESERVED_AT_SLOT',
  },
  {
    id: 4,
    code: 'VIP-2',
    area: 'Tầng 2',
    capacity: 8,
    table_type: 'VIP',
    status: 'OUT_OF_SERVICE',
    is_available: false,
    unavailable_reason: 'OUT_OF_SERVICE',
  },
];

const MOCK_MENU_ITEMS = [
  {
    id: 10,
    name: 'Bò lúc lắc',
    description: 'Thăn bò, ớt chuông, khoai tây',
    price: 165000,
    image_url: 'bo-luc-lac.jpg',
    category_name: 'Món chính',
    rating: 4.9,
    total_sold: 5,
    is_bestseller: true,
  },
  {
    id: 11,
    name: 'Gỏi cuốn tôm thịt',
    description: 'Rau thơm, bún, nước chấm đặc biệt',
    price: 55000,
    image_url: 'goi-cuon-tom-thit.jpg',
    category_name: 'Khai vị',
    rating: 4.3,
    total_sold: 1,
    is_bestseller: false,
  },
];

function renderWithProviders(ui, initialEntries = ['/Reservation']) {
  return render(
    <MemoryRouter initialEntries={initialEntries}>
      <LanguageProvider>{ui}</LanguageProvider>
    </MemoryRouter>,
  );
}

describe('Online Reservation Frontend', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUserState.current = null;
    reservationPublicService.fetchReservationAvailability.mockResolvedValue({
      config: {
        open_time: '09:30',
        close_time: '23:00',
        last_slot_time: '21:00',
        slot_minutes: 30,
        max_guests: 10,
        hold_minutes: 120,
      },
      tables: MOCK_TABLES,
    });
    reservationPublicService.fetchRestaurantLayoutForSlot.mockResolvedValue({
      items: [],
      tables: MOCK_TABLES,
    });
    reservationPublicService.fetchAvailableMenuItems.mockResolvedValue(MOCK_MENU_ITEMS);
  });

  it('bỏ 3 input thừa, hiển thị loại bàn VIP/Thường trên từng bàn, chọn món ăn và chống gửi trùng', async () => {
    const user = userEvent.setup();
    let resolveCreate;
    reservationPublicService.createPublicReservation.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveCreate = resolve;
        }),
    );

    renderWithProviders(<Reservation />);

    // Đã lược bỏ Loại bàn, Yêu cầu chỗ ngồi, Dịp đặc biệt khỏi form đặt bàn
    expect(screen.queryByLabelText(/^Loại bàn$/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/Yêu cầu chỗ ngồi/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/Dịp đặc biệt/i)).not.toBeInTheDocument();

    // Đợi sơ đồ bàn tải xong và hiển thị rõ loại bàn VIP / Thường trên từng bàn
    const tableA01 = await screen.findByRole('button', { name: /Bàn A01, Bàn thường/i });
    const tableA02 = screen.getByRole('button', { name: /Bàn A02, Bàn VIP/i });
    const tableA03 = screen.getByRole('button', { name: /Bàn A03/i });
    expect(tableA01).not.toBeDisabled();
    expect(tableA02).not.toBeDisabled();
    expect(tableA03).toBeDisabled();

    // Bấm gửi khi chưa nhập họ tên, SĐT và chưa chọn bàn -> scroll lên input đầu tiên bị thiếu, focus và hiển thị lỗi
    const fullNameInput = screen.getByLabelText(/Họ tên/i);
    const scrollSpy = vi.fn();
    fullNameInput.scrollIntoView = scrollSpy;
    const submitBtn = screen.getByRole('button', { name: /Đặt bàn/i });
    await user.click(submitBtn);
    expect(
      await screen.findAllByText(/Vui lòng nhập thông tin này/i),
    ).toHaveLength(2);
    expect(
      screen.getByText(/Vui lòng chọn ít nhất một bàn trống trên sơ đồ/i),
    ).toBeInTheDocument();
    await waitFor(() => {
      expect(scrollSpy).toHaveBeenCalledWith({
        behavior: 'smooth',
        block: 'center',
      });
    });
    expect(fullNameInput).toHaveFocus();

    // Bảng danh sách món ăn: lọc theo bán chạy / số sao / giá, hiển thị ảnh và chọn món trực tiếp
    expect(await screen.findByAltText('Bò lúc lắc')).toBeInTheDocument();
    expect(screen.getByAltText('Gỏi cuốn tôm thịt')).toBeInTheDocument();

    // Lọc món bán chạy -> ẩn món không bán chạy, hiện món bán chạy
    await user.click(screen.getByRole('button', { name: /Bán chạy/i }));
    expect(screen.getByAltText('Bò lúc lắc')).toBeInTheDocument();
    expect(screen.queryByAltText('Gỏi cuốn tôm thịt')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Bán chạy/i }));

    // Lọc theo số sao >= 4.8 và mức giá 100k-500k (không còn option sắp xếp trong bộ lọc giá)
    const priceSelect = screen.getByLabelText(/Lọc theo giá/i);
    expect(screen.queryByRole('option', { name: /Giá tăng dần/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('option', { name: /Giá giảm dần/i })).not.toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText(/Lọc theo số sao/i), '4.8');
    await user.selectOptions(priceSelect, '100_500');
    expect(screen.getByAltText('Bò lúc lắc')).toBeInTheDocument();
    expect(screen.queryByAltText('Gỏi cuốn tôm thịt')).not.toBeInTheDocument();

    // Kiểm tra nút sắp xếp tại cột Giá tiền
    const sortPriceBtn = screen.getByRole('button', { name: /Sắp xếp theo giá tiền/i });
    await user.click(sortPriceBtn);
    expect(sortPriceBtn.closest('th')).toHaveAttribute('aria-sort', 'ascending');
    await user.click(sortPriceBtn);
    expect(sortPriceBtn.closest('th')).toHaveAttribute('aria-sort', 'descending');

    // Chọn món từ nút Chọn trên bảng và tăng số lượng lên 2
    await user.click(screen.getByRole('button', { name: /Chọn Bò lúc lắc/i }));
    await user.click(screen.getByRole('button', { name: /Tăng Bò lúc lắc/i }));
    expect(screen.getByText(/Tạm tính món đặt trước: 330\.000/i)).toBeInTheDocument();

    // Chọn 6 khách trên react-select, đợi tải lại sơ đồ rồi chọn 1 bàn A01 (2 chỗ) -> không đủ sức chứa
    await user.click(screen.getByLabelText(/Số khách/i));
    await user.click(await screen.findByText('6 người'));
    const refreshedA01 = await screen.findByRole('button', {
      name: /Bàn A01/i,
    });
    const refreshedA02 = screen.getByRole('button', { name: /Bàn A02/i });
    await user.click(refreshedA01);
    await user.type(screen.getByLabelText(/Họ tên/i), 'Nguyễn Văn An');
    await user.type(screen.getByLabelText(/Số điện thoại/i), '0901234567');
    await user.click(submitBtn);
    expect(
      await screen.findByText(
        /Số khách vượt quá tổng sức chứa của các bàn đã chọn/i,
      ),
    ).toBeInTheDocument();

    // Chọn thêm bàn A02 (4 chỗ) -> tổng 2 + 4 = 6 (đúng bằng số khách)
    await user.click(refreshedA02);
    expect(
      screen.getByText(/Tổng sức chứa: 6 \/ 6 khách/i),
    ).toBeInTheDocument();

    // Bấm gửi 2 lần liên tiếp trong lúc đang gửi -> disable nút và chỉ gọi API 1 lần với items
    await user.click(submitBtn);
    await waitFor(() => {
      expect(submitBtn).toBeDisabled();
    });
    await user.click(submitBtn);
    expect(
      reservationPublicService.createPublicReservation,
    ).toHaveBeenCalledTimes(1);
    expect(
      reservationPublicService.createPublicReservation.mock.calls[0][0].items,
    ).toEqual([{ menu_item_id: 10, quantity: 2 }]);

    resolveCreate({
      id: 77,
      reservation_code: 'HB-9988AABB',
      status: 'PENDING',
      reserved_at: '2026-12-12T18:00:00+07:00',
      guests: 6,
      tables: [
        { id: 1, code: 'A01', area: 'Tầng 1', capacity: 2, table_type: 'STANDARD' },
        { id: 2, code: 'A02', area: 'Tầng 1', capacity: 4, table_type: 'VIP' },
      ],
      items: [
        { menu_item_id: 10, name: 'Bò lúc lắc', quantity: 2, unit_price: 165000, line_total: 330000 },
      ],
      pre_order_total: 330000,
    });

    expect(
      await screen.findByTestId('created-reservation-code'),
    ).toHaveTextContent('HB-9988AABB');
    expect(screen.getByText(/Đã gửi yêu cầu đặt bàn/i)).toBeInTheDocument();
  }, 15000);

  it('hiển thị trạng thái lỗi API sơ đồ bàn và cho phép thử lại', async () => {
    const user = userEvent.setup();
    reservationPublicService.fetchReservationAvailability.mockRejectedValueOnce(
      new Error('Lỗi kết nối'),
    );
    renderWithProviders(<Reservation />);

    expect(await screen.findByText(/Lỗi kết nối/i)).toBeInTheDocument();
    const retryBtn = screen.getByRole('button', { name: /Thử lại/i });

    reservationPublicService.fetchReservationAvailability.mockResolvedValueOnce(
      {
        config: {
          open_time: '09:30',
          close_time: '23:00',
          last_slot_time: '21:00',
          slot_minutes: 30,
          max_guests: 10,
        },
        tables: MOCK_TABLES,
      },
    );
    await user.click(retryBtn);
    expect(
      await screen.findByRole('button', { name: /Bàn A01/i }),
    ).toBeInTheDocument();
  });

  it('giới hạn chọn số khách tối đa 10 người theo cấu hình', async () => {
    const user = userEvent.setup();
    renderWithProviders(<Reservation />);

    await screen.findByRole('button', { name: /Bàn A01/i });
    await user.click(screen.getByLabelText(/Số khách/i));
    expect(await screen.findByText('10 người')).toBeInTheDocument();
    expect(screen.queryByText('11 người')).not.toBeInTheDocument();
    expect(reservationPublicService.createPublicReservation).not.toHaveBeenCalled();
  });

  it('hiển thị thông báo lỗi TOO_SOON khi server trả mã TOO_SOON', async () => {
    const user = userEvent.setup();
    const err = new Error('Too soon');
    err.code = 'TOO_SOON';
    reservationPublicService.createPublicReservation.mockRejectedValueOnce(err);

    renderWithProviders(<Reservation />);

    await user.click(await screen.findByRole('button', { name: /Bàn A01/i }));
    await user.type(screen.getByLabelText(/Họ tên/i), 'Nguyễn An');
    await user.type(screen.getByLabelText(/Số điện thoại/i), '0901234567');
    await user.click(screen.getByRole('button', { name: /Đặt bàn/i }));

    expect(
      await screen.findByText(/Vui lòng đặt trước ít nhất 2 giờ/i),
    ).toBeInTheDocument();
  });

  it('trang tra cứu đặt bàn tìm theo mã + SĐT và xác nhận/không hủy', async () => {
    const user = userEvent.setup();
    reservationPublicService.lookupReservation.mockResolvedValueOnce({
      reservationCode: 'HB-ABCDEF',
      status: 'PENDING',
      reservedAt: '2026-12-12T19:00:00+07:00',
      guests: 4,
      fullName: 'Trần Bình',
      tables: [{ id: 2, code: 'A02', area: 'Tầng 1' }],
      canCancel: true,
    });
    reservationPublicService.cancelReservation.mockResolvedValueOnce({
      reservationCode: 'HB-ABCDEF',
      status: 'CANCELLED',
      reservedAt: '2026-12-12T19:00:00+07:00',
      guests: 4,
      fullName: 'Trần Bình',
      tables: [{ id: 2, code: 'A02', area: 'Tầng 1' }],
      canCancel: false,
    });

    renderWithProviders(<ReservationLookupPage />, ['/ReservationLookup']);

    await user.type(screen.getByLabelText(/Mã đặt bàn/i), 'HB-ABCDEF');
    await user.type(screen.getByLabelText(/Số điện thoại/i), '0901234567');
    await user.click(screen.getByRole('button', { name: /Tra cứu/i }));

    expect(await screen.findByText('Trần Bình')).toBeInTheDocument();
    expect(reservationPublicService.lookupReservation).toHaveBeenCalledWith({
      code: 'HB-ABCDEF',
      phone: '0901234567',
    });

    // Bấm Hủy đặt bàn rồi bấm Không -> không gọi API
    await user.click(screen.getByRole('button', { name: /Hủy đặt bàn/i }));
    await user.click(screen.getByRole('button', { name: /^Không$/i }));
    expect(reservationPublicService.cancelReservation).not.toHaveBeenCalled();

    // Bấm Hủy đặt bàn rồi bấm Xác nhận hủy -> gọi API
    await user.click(screen.getByRole('button', { name: /Hủy đặt bàn/i }));
    await user.click(screen.getByRole('button', { name: /Xác nhận hủy/i }));

    expect(
      await screen.findByText(/Lượt đặt bàn đã được hủy thành công/i),
    ).toBeInTheDocument();
  });

  it('trang tra cứu ẩn nút hủy khi canCancel = false', async () => {
    const user = userEvent.setup();
    reservationPublicService.lookupReservation.mockResolvedValueOnce({
      reservationCode: 'HB-XYZ234',
      status: 'COMPLETED',
      reservedAt: '2026-12-12T19:00:00+07:00',
      guests: 2,
      fullName: 'Nguyễn Văn C',
      tables: [{ id: 1, code: 'A01', area: 'Tầng 1' }],
      canCancel: false,
    });

    renderWithProviders(<ReservationLookupPage />, ['/ReservationLookup']);

    await user.type(screen.getByLabelText(/Mã đặt bàn/i), 'HB-XYZ234');
    await user.type(screen.getByLabelText(/Số điện thoại/i), '0909998888');
    await user.click(screen.getByRole('button', { name: /Tra cứu/i }));

    expect(await screen.findByText('Nguyễn Văn C')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /Hủy đặt bàn/i }),
    ).not.toBeInTheDocument();
  });

  it('trang tra cứu cho phép nhập chỉ mã đặt bàn hoặc chỉ SĐT, và báo lỗi nếu bỏ trống cả hai', async () => {
    const user = userEvent.setup();
    reservationPublicService.lookupReservation
      .mockResolvedValueOnce({
        reservationCode: 'HB-ONLY23',
        status: 'PENDING',
        reservedAt: '2026-12-12T19:00:00+07:00',
        guests: 2,
        fullName: 'Phạm Minh',
        tables: [{ id: 1, code: 'A01', area: 'Tầng 1' }],
        canCancel: true,
      })
      .mockResolvedValueOnce({
        items: [
          {
            reservationCode: 'HB-PHONE1',
            status: 'PENDING',
            reservedAt: '2026-12-12T19:00:00+07:00',
            guests: 2,
            fullName: 'Lê Lan',
            tables: [],
            canCancel: true,
          },
          {
            reservationCode: 'HB-PHONE2',
            status: 'COMPLETED',
            reservedAt: '2026-12-10T18:00:00+07:00',
            guests: 4,
            fullName: 'Lê Lan',
            tables: [],
            canCancel: false,
          },
        ],
        total: 2,
      });

    renderWithProviders(<ReservationLookupPage />, ['/ReservationLookup']);

    // Bỏ trống cả hai -> báo lỗi
    await user.click(screen.getByRole('button', { name: /Tra cứu/i }));
    expect(
      await screen.findByText(/Vui lòng nhập mã đặt bàn hoặc số điện thoại/i),
    ).toBeInTheDocument();
    expect(reservationPublicService.lookupReservation).not.toHaveBeenCalled();

    // Chỉ nhập mã đặt bàn
    await user.type(screen.getByLabelText(/Mã đặt bàn/i), 'HB-ONLY23');
    await user.click(screen.getByRole('button', { name: /Tra cứu/i }));
    expect(await screen.findByText('Phạm Minh')).toBeInTheDocument();
    expect(reservationPublicService.lookupReservation).toHaveBeenLastCalledWith({
      code: 'HB-ONLY23',
      phone: '',
    });

    // Mở hủy khi chưa nhập SĐT -> hiện ô xác nhận SĐT đã đặt bàn
    await user.click(screen.getByRole('button', { name: /Hủy đặt bàn/i }));
    expect(screen.getByLabelText(/Số điện thoại đã đặt bàn/i)).toBeInTheDocument();

    // Xóa mã, chỉ nhập SĐT -> hiển thị danh sách nhiều đơn
    await user.clear(screen.getByLabelText(/Mã đặt bàn/i));
    await user.type(screen.getByLabelText(/^Số điện thoại$/i), '0901234567');
    await user.click(screen.getByRole('button', { name: /Tra cứu/i }));
    expect(await screen.findByText('HB-PHONE1')).toBeInTheDocument();
    expect(screen.getByText('HB-PHONE2')).toBeInTheDocument();
  });

  it('trang quản trị ReservationsPage hiển thị nút xác nhận/từ chối cho MANAGER và ẩn với WAITER', async () => {
    const mockReservations = [
      {
        id: 10,
        reservation_code: 'HB-10101010',
        customer_name: 'Lê Hoa',
        customer_phone: '0901112233',
        reserved_at: '2026-12-12T18:00:00+07:00',
        guests: 4,
        table_code: 'A02',
        table_ids: [2],
        status: 'PENDING',
      },
    ];
    adminApi.get.mockImplementation((url) => {
      if (url === '/admin/reservations') {
        return Promise.resolve({
          data: { data: { items: mockReservations, meta: { total: 1 } } },
        });
      }
      if (url === '/tables') {
        return Promise.resolve({ data: { data: MOCK_TABLES } });
      }
      return Promise.resolve({ data: { data: [] } });
    });

    // MANAGER thấy nút Xác nhận / Từ chối / Hủy
    mockUserState.current = { id: 2, roleName: 'MANAGER' };
    const { unmount } = renderWithProviders(<ReservationsPage />, [
      '/admin/reservations',
    ]);
    expect(await screen.findByText('HB-10101010')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Xác nhận' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Từ chối' })).toBeInTheDocument();
    unmount();

    // WAITER không thấy nút Xác nhận / Từ chối / Walk-in
    mockUserState.current = { id: 3, roleName: 'WAITER' };
    renderWithProviders(<ReservationsPage />, ['/admin/reservations']);
    expect(await screen.findByText('HB-10101010')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Xác nhận' }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Từ chối' }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /Đặt bàn \/ Walk-in/i }),
    ).not.toBeInTheDocument();
  });
});
