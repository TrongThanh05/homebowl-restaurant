# Báo cáo khảo sát hệ thống đặt bàn (Phase 0)

Ngày khảo sát: 2026-12-11  
Mục tiêu: Khảo sát cấu trúc backend, frontend và database hiện tại trước khi triển khai hoặc điều chỉnh theo `PLAN_dat_ban_khong_dang_nhap.md`.

---

## 1. Cấu trúc thư mục

### Backend (`backend/src/`)
- `config/`: `database.js`, `env.js`
- `controllers/`: `reservations.controller.js`, `auth.controller.js`, `customer.controller.js`, ...
- `dtos/`: `reservations.dto.js`
- `middlewares/`: `auth.js`, `rateLimit.js`, `requireRole.js`, `security.js`
- `repositories/`: `reservations.repository.js`, `tables.repository.js`, `auth.repository.js`, `customer.repository.js`, ...
- `routes/`: `index.js`, `reservations.routes.js`, ...
- `services/`: `reservations.service.js`, `notification.service.js`, `auth.service.js`, ...
- `utils/`: `errors.js`, `http.js`, `router.js`, `timezone.js`, `lang.js`, `imageMagic.js`
- `validators/`: `reservations.validator.js`
- Entry point: `server.js`, `app.js`

### Frontend (`src/`)
- `pages/`: `Reservation.jsx`, `ReservationLookupPage.jsx`, `ReservationHistoryPage.jsx`, `Home.jsx`, ...
- `components/reservation/`: `ReservationForm.jsx`, `TableLayoutSelector.jsx`, `MenuPreOrderTable.jsx`
- `components/common/`: `BookingSection.jsx`, `CustomerLoginModal.jsx`, `CustomerRoute.jsx`, ...
- `hooks/`: `useReservationBooking.js`, `useReservationLookup.js`, `useRestaurantLayout.js`
- `services/`: `apiClient.js`, `reservationPublicService.js`, `authService.js`, `customerService.js`, ...
- `admin/`: `AdminApp.jsx`, `pages/ReservationsPage.jsx`, `services/reservationsService.js`, ...
- `test/`: `Reservation.test.jsx`

---

## 2. Cấu hình `package.json`

### Backend (`backend/package.json`)
- `"type": "module"` (ESM)
- `engines.node`: `>=20.6.0`
- `dependencies`: `bcryptjs`, `busboy`, `jsonwebtoken`, `mssql`
- `scripts.test`: `node --test tests/app.test.js`

### Frontend (`package.json`)
- `"type": "module"` (ESM)
- `dependencies`: `react` (19.2.8), `react-dom` (19.2.8), `react-router-dom` (7.18.4), `axios`, `bootstrap` (4.6.2), `react-datepicker`, `react-select`, ...
- `devDependencies`: `vitest`, `@testing-library/react`, `@testing-library/user-event`, `@testing-library/jest-dom`, `eslint`
- `scripts.test`: `vitest run`

---

## 3. Điểm vào server và cơ chế routing

- `backend/src/server.js`: gọi `getPool()`, `validateStartupConfig()`, tạo HTTP server qua `createApp()` và lắng nghe `env.PORT` (mặc định `3000`).
- `backend/src/app.js`: dùng `http.createServer` (Vanilla Node.js, không dùng Express/Fastify/Koa).
- Pipeline trong `app.js`: phục vụ static `/uploads/*` → `securityMiddleware` (CORS + security headers) → kiểm tra `Content-Length <= env.MAX_BODY_BYTES` → `router.handle(req, res)` → trả JSON 404 nếu không khớp route, hoặc `sendError(res, err)` nếu có exception.
- Router tự viết tại `backend/src/utils/router.js`, mount tất cả route module dưới prefix `/api` tại `backend/src/routes/index.js`.

---

## 4. Module đặt bàn hiện có

- Route: `backend/src/routes/reservations.routes.js`
  - `GET /api/reservations/availability`
  - `POST /api/reservations` (dùng `bookingRateLimiter`, `optionalAuthenticate`)
  - `GET /api/reservations/:code` (dùng `lookupRateLimiter`)
  - `PATCH /api/reservations/:code/cancel` (dùng `lookupRateLimiter`, `optionalAuthenticate`)
  - Các route quản trị `/api/admin/reservations...` và alias `/api/reservations` (GET/PATCH có `authenticate` + `requireRole`).
- Controller: `backend/src/controllers/reservations.controller.js`
- Service: `backend/src/services/reservations.service.js`
- Repository: `backend/src/repositories/reservations.repository.js`
- DTO: `backend/src/dtos/reservations.dto.js`
- Validator: `backend/src/validators/reservations.validator.js`

---

## 5. Kết nối Database

- File: `backend/src/config/database.js` & `backend/src/config/env.js`.
- Sử dụng connection pool của `mssql` (`sql.connect(config)`, `pool.max = 10`).
- Biến môi trường bắt buộc (`REQUIRED`): `DB_SERVER`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `JWT_SECRET`.
- Biến tùy chọn: `PORT`, `CORS_ORIGINS`, `DB_PORT`, `DB_ENCRYPT`, `DB_TRUST_SERVER_CERT`, `JWT_EXPIRES_IN`, `MAX_BODY_BYTES`.

---

## 6. Hash mật khẩu, đọc JSON body, và format response/lỗi

- **Hash mật khẩu:** `bcryptjs` (`bcrypt.compare`, `bcrypt.hash`) trong `backend/src/services/auth.service.js`.
- **Đọc JSON body:** `readJsonBody(req, maxBytes)` trong `backend/src/utils/http.js` (giới hạn `env.MAX_BODY_BYTES` mặc định 102400 bytes = 100 KB; trả 413 `PAYLOAD_TOO_LARGE` nếu vượt, 400 `INVALID_JSON` nếu JSON lỗi). Hiện chưa kiểm tra `Content-Type` là `application/json` (trả 415).
- **Format response:**
  - Thành công: `{ "success": true, "data": ... }` (`sendSuccess`)
  - Lỗi: `{ "success": false, "error": { "code": "...", "message": "..." } }` (`sendError` + `HttpError` trong `backend/src/utils/errors.js`). Lỗi chưa xử lý trả `500 INTERNAL_ERROR`, không trả stack trace.

---

## 7. Frontend đặt bàn và tra cứu

- **Routes (`src/App.jsx`):**
  - `/Reservation` → `src/pages/Reservation.jsx`
  - `/ReservationLookup` → `src/pages/ReservationLookupPage.jsx`
  - `/my-reservations` → `CustomerRoute` → `src/pages/ReservationHistoryPage.jsx` (yêu cầu đăng nhập)
- **Form đặt bàn:** `src/components/reservation/ReservationForm.jsx` (dùng chung cho `Reservation.jsx` và `BookingSection.jsx` ở trang chủ), kết hợp hook `src/hooks/useReservationBooking.js`, `TableLayoutSelector.jsx`, `MenuPreOrderTable.jsx`.
- **Trang tra cứu:** `src/pages/ReservationLookupPage.jsx`, kết hợp hook `src/hooks/useReservationLookup.js`.
- **API client:** `src/services/apiClient.js` (Axios, `baseURL: import.meta.env.VITE_API_URL || '/api'`) và `src/services/reservationPublicService.js`.

---

## 8. Trạng thái endpoint đặt bàn hiện tại

- Hệ thống đã triển khai sẵn luồng đặt bàn không cần đăng nhập (`optionalAuthenticate`, `user_id` có thể `NULL` trong `customers`), lưu `guest_name`, `guest_phone`, `guest_email` trên `reservations` và gán bàn qua `reservation_tables` + món đặt trước qua `reservation_items`.
- `findOrCreateCustomer` trong `reservations.repository.js` tra cứu `customers` theo `phone` (và cập nhật `user_id` nếu đăng nhập hoặc tạo mới nếu chưa có).
- **Khác biệt lớn so với `PLAN_dat_ban_khong_dang_nhap.md`:**
  1. **Endpoint tra cứu & hủy:** Hiện tại dùng `GET /api/reservations/:code` (chỉ cần mã, không cần SĐT; trả về dữ liệu có mask contact) và `PATCH /api/reservations/:code/cancel` (yêu cầu SĐT hoặc chủ sở hữu). Trong khi Plan yêu cầu `POST /api/reservations/lookup` (bắt buộc cả `code` + `phone`, chỉ trả khi khớp) và `POST /api/reservations/cancel` (bắt buộc `code` + `phone`).
  2. **Format mã đặt bàn:** Hiện tại sinh `HB-` + 8 ký tự hex (`crypto.randomBytes(4).toString('hex').toUpperCase()`, cột `NVARCHAR(20)`). Plan ghi `HB-` + 6 ký tự từ bảng `ABCDEFGHJKLMNPQRSTUVWXYZ23456789` (`VARCHAR(12)`).
  3. **Trường dữ liệu & chọn bàn/món:** Hiện tại `POST /api/reservations` nhận `date`, `time`, `guests`, `full_name`, `phone`, `email`, `note`, `table_ids`, `items`. Plan đề xuất `reservedDate`, `reservedTime`, `guests`, `fullName`, `phone`, `email`, `note` (không có `table_ids` hay `items`).
  4. **Cấu hình rate limit, CORS, MAX_BODY_BYTES, `TRUST_PROXY`:** Hiện tại `rateLimit.js` luôn đọc `X-Forwarded-For` không kiểm tra `TRUST_PROXY`; `security.js` fallback `Access-Control-Allow-Origin: *` khi `CORS_ORIGINS` rỗng; `MAX_BODY_BYTES` mặc định 100 KB (plan gợi ý 10 KB); `readJsonBody` chưa kiểm tra `Content-Type`.

---

## 9. Kiểm tra database thật (`RestaurantDB`)

Kết quả truy vấn `sqlcmd` ngày 2026-12-11:
- `SELECT COUNT(*) AS total_reservations FROM dbo.reservations;` → **21** dòng.
- `SELECT COUNT(*) AS empty_phone_customers FROM dbo.customers WHERE phone IS NULL OR phone = '';` → **1** dòng `customers` có `phone` rỗng hoặc NULL.
- `SELECT COL_LENGTH('dbo.reservations', 'reservation_code');` → **20** (cột `reservation_code` **đã tồn tại**, kiểu `NVARCHAR(20)` hoặc `VARCHAR(20)`).
- `SELECT name FROM sys.indexes WHERE name = 'ux_reservations_code' AND object_id = OBJECT_ID('dbo.reservations');` → **1** dòng (`UX_reservations_code` **đã tồn tại**).
