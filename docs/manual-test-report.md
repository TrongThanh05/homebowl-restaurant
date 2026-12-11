# Báo cáo kiểm thử Phase 5 & Phase 6 — Đặt bàn không cần đăng nhập

## 1. Kết quả kiểm thử 10 kịch bản (Phase 6)

Kiểm thử thực tế trên `createApp()` kết nối SQL Server (`RestaurantDB`), kết hợp kiểm thử giao diện (`vitest`) và rollback transaction (`reservations.db.test.js`):

| #   | Kịch bản                                                | Hình thức kiểm tra                             | Kết quả thực tế                                                                                          | Trạng thái |
| --- | ------------------------------------------------------- | ---------------------------------------------- | -------------------------------------------------------------------------------------------------------- | ---------- |
| 1   | Đặt bàn hợp lệ, 2 người, cách hiện tại >= 3 giờ         | E2E HTTP + SQL Server (`e2e_phase6.mjs`)       | HTTP `201`, sinh mã `HB-AZK6PV` (`^HB-[A-Z2-9]{6}$`), trạng thái `PENDING`                               | Đạt        |
| 2   | Đặt bàn cách hiện tại ~1 giờ                            | E2E HTTP + SQL Server (`e2e_phase6.mjs`)       | HTTP `400`, `error.code = TOO_SOON`, message `"Vui lòng đặt trước ít nhất 2 giờ"`                        | Đạt        |
| 3   | Đặt 11 người                                            | React Testing Library (`Reservation.test.jsx`) | Select `Số khách` giới hạn tối đa `10 người`, không cho chọn 11 và không gọi API                         | Đạt        |
| 4   | Tra cứu đúng mã + SĐT (`POST /api/reservations/lookup`) | E2E HTTP + SQL Server (`e2e_phase6.mjs`)       | HTTP `200`, trả về đúng đơn `HB-AZK6PV`, `canCancel = true`, không lộ `id`/`customer_id`/`email`/`phone` | Đạt        |
| 5   | Tra cứu đúng mã nhưng SĐT sai                           | E2E HTTP + SQL Server (`e2e_phase6.mjs`)       | HTTP `404`, message chung `"Không tìm thấy đơn đặt bàn với mã và số điện thoại này."`                    | Đạt        |
| 6   | Đặt lần 2 cùng SĐT (khác họ tên)                        | E2E HTTP + SQL Server (`e2e_phase6.mjs`)       | HTTP `201`, truy vấn DB `SELECT COUNT(*) FROM dbo.customers WHERE phone = @phone` = `1`                  | Đạt        |
| 7   | Hủy đơn `PENDING` (`POST /api/reservations/cancel`)     | E2E HTTP + SQL Server (`e2e_phase6.mjs`)       | HTTP `200`, `status = CANCELLED`, lookup lại vẫn thấy đơn và `canCancel = false`                         | Đạt        |
| 8   | Hủy lại đơn đã hủy (`CANCELLED`)                        | E2E HTTP + SQL Server (`e2e_phase6.mjs`)       | HTTP `409`, message `"Đơn này không thể hủy online. Vui lòng gọi nhà hàng."`                             | Đạt        |
| 9   | Thử 11 lần lookup sai liên tiếp                         | E2E HTTP (`e2e_phase6.mjs`)                    | Kích hoạt rate limiter, trả HTTP `429` kèm header `Retry-After`                                          | Đạt        |
| 10  | Lỗi giữa chừng trong transaction (rollback)             | DB integration (`reservations.db.test.js`)     | Transaction rollback thành công, không để lại dòng `customers`/`reservations` treo trong DB              | Đạt        |

_Ghi chú:_ Dữ liệu sinh ra trong lúc chạy `e2e_phase6.mjs` đã được dọn sạch ở khối `finally` sau khi kiểm tra `SELECT TOP 5 ... FROM dbo.reservations r JOIN dbo.customers c ON c.id = r.customer_id`.

## 2. Checklist bảo mật (Phase 5)

- [x] Mọi truy vấn SQL dùng tham số (`@param`), không nối chuỗi người dùng nhập.
- [x] Mã đặt bàn sinh bằng `crypto.randomInt` (`backend/src/utils/reservationCode.js`).
- [x] `POST /api/reservations/lookup` và `POST /api/reservations/cancel` đều yêu cầu cả `code` và `phone`.
- [x] Thông báo lỗi `404` khi sai mã và sai SĐT giống hệt nhau.
- [x] Rate limiter (`bookingRateLimiter`, `lookupRateLimiter`, `cancelRateLimiter`) chạy trước controller nên tính cả lượt thất bại.
- [x] `toLookupReservationDto` không trả `id`, `customer_id`, `customer_email`, `customer_phone`.
- [x] `findOrCreateCustomer` không ghi đè tên/SĐT khách đã tồn tại từ request ẩn danh (`guest_name`/`guest_phone`/`guest_email` lưu riêng trên `reservations`).
- [x] Log che SĐT bằng `maskPhone`, không log email và ghi chú.
- [x] Giới hạn kích thước body (`env.MAX_BODY_BYTES`, trả `413`), kiểm tra `Content-Type` JSON (`415`), trả `405` khi sai HTTP method.
- [x] CORS dùng allowlist cấu hình (`env.CORS_ORIGINS`), không fallback `*`.
- [x] Không trả stack trace khi lỗi `500`.
- [x] Ghi chú vận hành Phase 7: giám sát số lượt `429` và chuỗi lookup thất bại theo IP; email xác nhận hiện là stub (`notification.service.js`), không chặn luồng đặt bàn.
