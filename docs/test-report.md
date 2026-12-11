# Báo cáo kiểm thử Backend (Phase 3)

Ngày chạy: 2026-12-11  
Môi trường: Node.js v22.16.0, SQL Server (`RestaurantDB` — `DESKTOP-LCCPE50,1433`)

---

## 1. Unit tests & HTTP Integration tests
Lệnh chạy:
```powershell
Set-Location backend
node --env-file=.env --test tests/app.test.js tests/reservations.online.test.js tests/stage2.test.js tests/unit/phone.test.js tests/unit/reservationCode.test.js tests/unit/reservationDto.test.js tests/unit/reservationService.test.js tests/http/reservations.http.test.js
```

Kết quả thực tế:
- Tổng số test: **37**
- Pass: **37**
- Fail: **0**
- Thời gian: ~6.0s

Phạm vi đã kiểm thử:
- `tests/unit/phone.test.js`: chuẩn hóa SĐT Việt Nam (`0901234567`, `+84901234567`, `090-123-4567`, `090.123.4567`, `84901234567`), từ chối định dạng sai (`123`, `abc`, `1901234567`), che SĐT `maskPhone`.
- `tests/unit/reservationCode.test.js`: sinh 1000 mã đúng format `^HB-[A-Z2-9]{6}$`, không chứa `0`, `O`, `1`, `I`.
- `tests/unit/reservationDto.test.js`: kiểm tra `guests` (`0`, `11`, `2.5`, `'abc'`, `1`, `10`), `fullName`, `email`, nhận `reservedDate`/`reservedTime`/`fullName`, `validateReservationCode` chấp nhận cả mã mới (6 ký tự) và mã cũ (8 ký tự hex).
- `tests/unit/reservationService.test.js`: đặt trước < 2 giờ (`TOO_SOON`), ngoài giờ mở cửa (`OUTSIDE_OPERATING_HOURS`), retry khi trùng mã SQL `2627` và rollback khi lỗi 5 lần, `lookupByCodeAndPhone` trả thông báo giống nhau khi sai mã hoặc sai SĐT và không lộ `id`/`customer_id`/`customer_email`/`customer_phone`, `cancelByCodeAndPhone` chặn hủy khi `can_cancel = 0` (`409 CANNOT_CANCEL`).
- `tests/http/reservations.http.test.js`: HTTP end-to-end `POST /reservations` (201, 400 thiếu trường, 400 `INVALID_JSON`, 413 > 10KB), `DELETE /reservations/lookup` (405), `POST /reservations/lookup` (200 không lộ ID/email/SĐT, 404 sai mã/SĐT, 429 lần thứ 11 kèm `Retry-After`), `POST /reservations/cancel` (200 `CANCELLED`, 409 khi hủy lần 2).
- `tests/app.test.js`, `tests/reservations.online.test.js`, `tests/stage2.test.js`: toàn bộ test cũ đều pass.

---

## 2. Database Integration test (`RestaurantDB`)
Migration bổ sung đã áp dụng trước khi chạy: `database/migrations/006_customers_filtered_userid_index.sql` (thay thế `UNIQUE CONSTRAINT` trên `dbo.customers(user_id)` bằng filtered unique index `UX_customers_user_id WHERE user_id IS NOT NULL`).

Lệnh chạy:
```powershell
Set-Location backend
node --env-file=.env --test tests/db/reservations.db.test.js
```

Kết quả thực tế:
- `DB integration: findOrCreateCustomer dùng chung khách theo SĐT và rollback khi lỗi transaction`: **1/1 pass** (331ms).
