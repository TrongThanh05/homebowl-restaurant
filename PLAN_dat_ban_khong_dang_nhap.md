# PLAN: Đặt bàn không cần đăng nhập, tra cứu bằng mã đặt bàn + số điện thoại

> Tài liệu này dành cho AI agent (và người phát triển) thực thi từng bước.
> Thực hiện **tuần tự** theo phase. Mỗi phase có: mục tiêu, việc cần làm, tiêu chí hoàn thành (Done when).
> Không bỏ qua bước Phase 0. Không đoán cấu trúc repo: phải đọc code trước.

---

## 0. Bối cảnh và ràng buộc (đọc trước khi làm)

### 0.1 Mục tiêu

- Khách đặt bàn **không cần đăng nhập**, chỉ điền form (ngày, giờ, số khách, họ tên, SĐT, email).
- Sau khi đặt, khách nhận **mã đặt bàn** (ví dụ `HB-7K3QX9`).
- Khách tra cứu hoặc hủy đơn tại `/ReservationLookup` bằng **mã đặt bàn + số điện thoại**.
- Tài khoản đăng nhập là **tính năng tùy chọn**, làm sau (Phase 8, ngoài phạm vi chính).

### 0.2 Nguyên tắc

- Dữ liệu đặt bàn lưu trong **SQL Server**, không lưu trong trình duyệt. Session/localStorage chỉ dùng để tiện lợi (ví dụ ghi nhớ SĐT), không là nguồn dữ liệu.
- Mã đặt bàn sinh ở **backend** bằng `crypto`, không sinh ở frontend.
- Chỉ trả chi tiết đơn khi **mã và SĐT cùng khớp**.

### 0.3 Ràng buộc kỹ thuật (bắt buộc)

- Backend: **Vanilla Node.js**, module `http`, `url`, `crypto`, `fs`, `path`. **Không** dùng Express, NestJS, Fastify, Koa.
- Database: **SQL Server**, driver `mssql`. Mọi giá trị người dùng nhập phải dùng **parameterized query**.
- Test backend: `node:test` + `node:assert`. Test frontend: React Testing Library.
- Không xóa, sửa, truncate dữ liệu hiện có. Thay đổi schema phải có script migration và hướng dẫn rollback.
- Không cài thêm package nếu không thật sự cần. Được phép dùng `mssql`, `bcrypt`/`bcryptjs` nếu project đã có hoặc cần thiết.
- Theo đúng cấu trúc, cách đặt tên, ESM/CJS đang dùng trong repo.

### 0.4 Dữ liệu đã biết từ schema (`restaurant_db_vn.sql`)

- `customers`: `id`, `user_id` (NULL được, nghĩa là khách không đăng ký), `full_name`, `phone` (NOT NULL), `email` (NULL được), `created_at`.
- `reservations`: `id`, `customer_id` (NOT NULL), `table_id` (NULL, gán sau khi xác nhận), `reserved_at` (DATETIME2), `guests` (> 0), `note`, `status` ∈ {`PENDING`, `CONFIRMED`, `CANCELLED`, `NO_SHOW`, `COMPLETED`}, `created_at`.
- `orders` có cột `reservation_id` (NULL được).
- `site_settings` có khóa `reservation_note` với nội dung: _"Please book at least 2 hours in advance. For groups of more than 10 guests, please contact us directly by phone."_ (bản tiếng Việt tương đương nằm ở bảng gốc). Dùng đây làm quy tắc nghiệp vụ: **đặt trước tối thiểu 2 giờ**, **đặt online tối đa 10 khách**.
- Bảng `reservations` **chưa có** cột `reservation_code`. Đây là thay đổi cần làm ở Phase 1.

---

## PHASE 0: Khảo sát repo (BẮT BUỘC, không viết code ở phase này)

**Mục tiêu:** hiểu code hiện tại để không phá vỡ cái đang chạy.

### 0.1 Đọc và ghi chú các mục sau (ghi vào file `docs/reservation-discovery.md`)

1. Cấu trúc thư mục backend và frontend (`tree -L 3 -I node_modules`).
2. File `package.json` của backend và frontend: có `"type": "module"` không, có những dependency nào, script `test` là gì.
3. Điểm vào server: file nào tạo `http.createServer`, có router tự viết không.
4. Module đặt bàn hiện có: tìm file chứa từ khóa `reservation` (`grep -ril "reservation" backend/src`). Ghi lại file route, controller, service, repository.
5. Kết nối database: file config, có dùng connection pool của `mssql` không, biến môi trường nào.
6. Cách hash mật khẩu, cách xử lý JSON body, cách trả lỗi (format response hiện tại).
7. Frontend: component form đặt bàn (file nào), component `ReservationLookup` (file nào), route khai báo ở đâu, API client nằm ở đâu.
8. Trạng thái endpoint đặt bàn hiện tại: có đang chạy không, có lưu `customers` theo cách nào, có dùng `user_id` không.
9. Kiểm tra database thật: `SELECT COUNT(*) FROM reservations;` và `SELECT * FROM customers WHERE phone IS NULL OR phone = '';`.

### 0.2 Điều kiện dừng

- Nếu **không tìm thấy** endpoint đặt bàn hoặc component `ReservationLookup`: **DỪNG**, hỏi người phát triển cung cấp file. Không tự bịa tên file hay API.
- Nếu bảng `reservations` đã có cột `reservation_code`: bỏ qua Phase 1 phần ALTER, chỉ kiểm tra index.
  **Done when:** file `docs/reservation-discovery.md` tồn tại và trả lời đủ 9 mục trên.

## PHASE 1: Migration database

**Mục tiêu:** thêm cột mã đặt bàn, không ảnh hưởng dữ liệu cũ.

### 1.1 Tạo file migration

Tạo file `database/migrations/2026-12-11_add_reservation_code.sql` với nội dung:

```sql
USE RestaurantDB;
GO
SET QUOTED_IDENTIFIER ON;
SET ANSI_NULLS ON;
GO

BEGIN TRANSACTION;

IF COL_LENGTH('dbo.reservations', 'reservation_code') IS NULL
BEGIN
    ALTER TABLE dbo.reservations ADD reservation_code VARCHAR(12) NULL;
END;

IF NOT EXISTS (
    SELECT 1 FROM sys.indexes
    WHERE name = 'ux_reservations_code' AND object_id = OBJECT_ID('dbo.reservations')
)
BEGIN
    CREATE UNIQUE INDEX ux_reservations_code
        ON dbo.reservations(reservation_code)
        WHERE reservation_code IS NOT NULL;
END;

COMMIT TRANSACTION;
GO
```

### 1.2 Tạo file rollback

Tạo `database/migrations/2026-12-11_add_reservation_code.rollback.sql`:

```sql
USE RestaurantDB;
GO
IF EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'ux_reservations_code' AND object_id = OBJECT_ID('dbo.reservations'))
    DROP INDEX ux_reservations_code ON dbo.reservations;
GO
IF COL_LENGTH('dbo.reservations', 'reservation_code') IS NOT NULL
    ALTER TABLE dbo.reservations DROP COLUMN reservation_code;
GO
```

### 1.3 Chạy và kiểm tra

- Chạy migration trên **môi trường dev** trước.
- Kiểm tra:

```sql
SELECT COL_LENGTH('dbo.reservations', 'reservation_code') AS col_len;   -- phải khác NULL
SELECT name FROM sys.indexes WHERE name = 'ux_reservations_code';        -- phải có 1 dòng
SELECT COUNT(*) FROM dbo.reservations;                                   -- số dòng không đổi so với trước
```

**Done when:** cột và index tồn tại, số dòng `reservations` không đổi, rollback đã thử thành công trên bản copy.
---

## PHASE 2: Backend (vanilla Node.js)

**Mục tiêu:** 3 endpoint công khai, có validate, rate limit, transaction.

### 2.1 Đặc tả API

Tất cả response dùng format thống nhất:

```json
// thành công
{ "success": true, "data": { ... } }
// lỗi
{ "success": false, "error": { "code": "VALIDATION_ERROR", "message": "..." } }
```

| Method | Path                       | Mục đích         | Thành công | Lỗi chính               |
| ------ | -------------------------- | ---------------- | ---------- | ----------------------- |
| POST   | `/api/reservations`        | Tạo đơn đặt bàn  | 201        | 400, 409, 429, 500      |
| POST   | `/api/reservations/lookup` | Xem chi tiết đơn | 200        | 400, 404, 429, 500      |
| POST   | `/api/reservations/cancel` | Hủy đơn          | 200        | 400, 404, 409, 429, 500 |

Điều chỉnh path theo prefix API hiện có trong repo (ví dụ `/api/v1/...`) nếu repo đang dùng.

### 2.2 Request và response

**POST `/api/reservations`**

```json
// request
{
  "reservedDate": "2026-12-11",
  "reservedTime": "15:30",
  "guests": 2,
  "fullName": "Nguyễn Văn A",
  "phone": "0901234567",
  "email": "a@example.com",
  "note": "Dị ứng hải sản"
}
// response 201
{
  "success": true,
  "data": {
    "reservationCode": "HB-7K3QX9",
    "status": "PENDING",
    "reservedAt": "2026-12-11T15:30:00",
    "guests": 2
  }
}
```

**POST `/api/reservations/lookup`**

```json
// request
{ "code": "HB-7K3QX9", "phone": "0901234567" }
// response 200
{
  "success": true,
  "data": {
    "reservationCode": "HB-7K3QX9",
    "status": "PENDING",
    "reservedAt": "2026-12-11T15:30:00",
    "guests": 2,
    "fullName": "Nguyễn Văn A",
    "note": "Dị ứng hải sản",
    "canCancel": true
  }
}
```

**POST `/api/reservations/cancel`**

```json
// request
{ "code": "HB-7K3QX9", "phone": "0901234567" }
// response 200
{ "success": true, "data": { "reservationCode": "HB-7K3QX9", "status": "CANCELLED" } }
```

### 2.3 Cấu trúc file (điều chỉnh theo repo thực tế ở Phase 0)

```
backend/src/
├── routes/reservationRoutes.js          # map method + path -> controller
├── controllers/reservationController.js # đọc request, gọi service, trả response
├── services/reservationService.js       # nghiệp vụ: validate thời gian, tạo đơn, tra cứu, hủy
├── repositories/customerRepository.js   # SQL cho bảng customers
├── repositories/reservationRepository.js# SQL cho bảng reservations
├── dtos/reservationDto.js               # validate và chuẩn hóa input
├── middlewares/rateLimit.js             # giới hạn số lần theo IP
└── utils/
    ├── reservationCode.js               # sinh mã
    ├── phone.js                         # chuẩn hóa SĐT
    └── httpErrors.js                    # class lỗi có status + code
```

Nếu repo đã có sẵn thư mục/tên tương đương, **dùng lại**, không tạo song song.

### 2.4 Chi tiết từng module

**a `utils/phone.js` — chuẩn hóa SĐT Việt Nam**

- Bỏ khoảng trắng, dấu `-`, `.`.
- `+84xxxxxxxxx` → `0xxxxxxxxx`.
- Chấp nhận đúng 10 chữ số, bắt đầu bằng `0`. Sai thì throw `VALIDATION_ERROR`.
- Mọi nơi so sánh SĐT đều phải đi qua hàm này.

**b `utils/reservationCode.js` — sinh mã**

- Format: `HB-` + 6 ký tự.
- Bảng ký tự: `ABCDEFGHJKLMNPQRSTUVWXYZ23456789` (bỏ `0`, `O`, `1`, `I` để tránh nhầm).
- Dùng `crypto.randomInt` (hoặc `crypto.randomBytes` và lấy modulo, tránh bias).
- Hàm chỉ sinh chuỗi, **không** kiểm tra trùng ở đây (việc đó do unique index + retry ở service).

**c `dtos/reservationDto.js` — validate input tạo đơn**

| Trường         | Quy tắc                                                                         |
| -------------- | ------------------------------------------------------------------------------- |
| `reservedDate` | Định dạng `YYYY-MM-DD`, là ngày hợp lệ                                          |
| `reservedTime` | Định dạng `HH:mm`, nằm trong giờ mở cửa (hằng số config, ví dụ `10:00`–`22:00`) |
| `guests`       | Số nguyên, từ 1 đến 10 (trên 10 phải gọi trực tiếp, theo `reservation_note`)    |
| `fullName`     | Chuỗi, sau khi trim dài 2–150 ký tự                                             |
| `phone`        | Qua `normalizePhone`                                                            |
| `email`        | Không bắt buộc. Nếu có, đúng định dạng và tối đa 150 ký tự                      |
| `note`         | Không bắt buộc, tối đa 500 ký tự                                                |

Ghép `reservedDate` + `reservedTime` thành thời điểm theo **giờ địa phương (Asia/Ho_Chi_Minh)**. Lưu vào DB dạng `DATETIME2` không kèm múi giờ, nên thống nhất: **toàn bộ hệ thống lưu giờ Việt Nam**.
Các lỗi nghiệp vụ trong service:

- Thời điểm đặt < `now + 2 giờ` → `400 TOO_SOON`.
- Thời điểm nằm ngoài giờ mở cửa → `400 OUT_OF_HOURS`.
  **d `repositories/customerRepository.js`**
- `findByPhone(tx, phone)`: `SELECT TOP 1 id, full_name, email FROM customers WHERE phone = @phone ORDER BY id`.
- `createAnonymous(tx, {fullName, phone, email})`: `INSERT ... OUTPUT inserted.id`, `user_id = NULL`.
- `fillMissingEmail(tx, id, email)`: chỉ cập nhật email **khi hiện tại đang NULL**. Không ghi đè tên hay email đã có, để người khác không sửa được thông tin của người đã đặt trước.
  **e `repositories/reservationRepository.js`**
- `insert(tx, {code, customerId, reservedAt, guests, note})` → trả `id`.
- `findByCodeAndPhone(pool, code, phone)`:

```sql
SELECT r.reservation_code, r.status, r.reserved_at, r.guests, r.note,
       c.full_name, c.phone,
       CASE WHEN r.status IN ('PENDING','CONFIRMED')
                 AND r.reserved_at > DATEADD(HOUR, 2, SYSDATETIME())
                 AND NOT EXISTS (SELECT 1 FROM dbo.orders o WHERE o.reservation_id = r.id)
            THEN 1 ELSE 0 END AS can_cancel
FROM dbo.reservations r
JOIN dbo.customers c ON c.id = r.customer_id
WHERE r.reservation_code = @code AND c.phone = @phone;
```

- `updateStatusToCancelled(tx, reservationId)`: `UPDATE ... SET status = 'CANCELLED' WHERE id = @id AND status IN ('PENDING','CONFIRMED')`. Kiểm tra `rowsAffected`, nếu 0 thì trả `409`.

Mọi câu SQL dùng `request.input(...)`, không ghép chuỗi.

**f `services/reservationService.js`**

Hàm `createReservation(input)`:

1. Validate bằng DTO.
2. Kiểm tra quy tắc thời gian (`TOO_SOON`, `OUT_OF_HOURS`).
3. Mở transaction (`new sql.Transaction(pool)`, `begin`).
4. `findByPhone`. Nếu có thì `fillMissingEmail` khi có email mới. Nếu không thì `createAnonymous`.
5. Sinh mã và `insert` reservation. Nếu lỗi trùng mã (SQL error number `2601` hoặc `2627`), **thử lại tối đa 5 lần** với mã mới.
6. `commit`. Nếu có lỗi bất kỳ: `rollback` trong `finally` có kiểm tra trạng thái.
7. Trả về `{reservationCode, status, reservedAt, guests}`.

Hàm `lookupReservation({code, phone})`:

1. Chuẩn hóa `code` (trim, upper-case), validate format `^HB-[A-Z2-9]{6}$`. Sai format → `400`. (Tránh truy vấn không cần thiết.)
2. Chuẩn hóa `phone`.
3. Gọi `findByCodeAndPhone`. Không có kết quả → `404 NOT_FOUND` với message chung: _"Không tìm thấy đơn đặt bàn với mã và số điện thoại này."_
4. Trả dữ liệu, **không** trả `customer_id`, `id` nội bộ hay thông tin khách khác.

Hàm `cancelReservation({code, phone})`:

1. Làm lại bước validate và tra cứu như lookup. Không khớp → `404`.
2. Nếu `can_cancel = 0` → `409 CANNOT_CANCEL`, message: _"Đơn này không thể hủy online. Vui lòng gọi nhà hàng."_
3. Transaction: `updateStatusToCancelled`. `rowsAffected = 0` → `409`.
4. Trả trạng thái mới.

**g `middlewares/rateLimit.js`**

- Cửa sổ trượt 1 phút, lưu trong `Map` theo key `route + IP`.
- Giới hạn gợi ý: tạo đơn 5 lần/phút, lookup và cancel 10 lần/phút (**tính cả lần thất bại**, để chặn dò mã).
- IP lấy từ `req.socket.remoteAddress`. **Chỉ** đọc `X-Forwarded-For` khi có cấu hình proxy tin cậy (biến môi trường `TRUST_PROXY=true`).
- Vượt giới hạn → `429` kèm header `Retry-After`.
- Ghi chú hạn chế: bộ nhớ trong process, không dùng được nhiều instance. Nếu sau này scale nhiều server thì chuyển sang Redis.
- Có định kỳ dọn `Map` để tránh rò bộ nhớ.

**h `routes` và `controllers`**

- Route khớp `req.method` và `pathname` (dùng module `url`).
- Method khác → `405`. Path không có → `404` JSON.
- Controller không chứa logic nghiệp vụ, chỉ gọi service và trả `res.writeHead(status, {'Content-Type': 'application/json; charset=utf-8'})`.

**i Đọc body an toàn (dùng hàm có sẵn trong repo, nếu chưa có thì tạo `utils/readJsonBody.js`)**

- Giới hạn kích thước, ví dụ 10 KB. Vượt → `413`.
- JSON sai → `400 INVALID_JSON`.
- Content-Type không phải JSON → `415`.

**j Xử lý lỗi toàn cục**

- Lỗi có `httpErrors` → trả đúng status và code.
- Lỗi khác → log nội bộ, trả `500 INTERNAL_ERROR` với message chung. **Không** trả stack trace.

**k CORS**

- Chỉ cho origin trong biến `ALLOWED_ORIGINS` (ví dụ `http://localhost:5173`). Không dùng `*`.
- Xử lý preflight `OPTIONS`.

**l Log**

- Không log số điện thoại đầy đủ. Dùng hàm `maskPhone`: `0901234567` → `090****567`.
- Không log nội dung `note` và email.

**Done when (Phase 2):** server chạy được, gọi thử 3 endpoint bằng curl hoặc Postman đều trả đúng format và status.

## PHASE 3: Kiểm thử backend

**Mục tiêu:** chứng minh các quy tắc chạy đúng. Không báo "đã test" nếu chưa thực sự chạy.

### 3.1 Unit test (`node:test`)

Tạo `backend/tests/unit/`:

- `phone.test.js`: `0901234567` hợp lệ; `+84901234567` → `0901234567`; `090-123-4567` → `0901234567`; `123`, `abc`, `1901234567` → lỗi.
- `reservationCode.test.js`: đúng format `HB-XXXXXX`; không chứa `0`, `O`, `1`, `I`; 1000 mã sinh ra có độ dài đúng.
- `reservationDto.test.js`: guests = 0, 11, 2.5, "abc" đều lỗi; guests = 1, 10 hợp lệ; fullName 1 ký tự lỗi; email sai định dạng lỗi.
- `reservationService.test.js` (mock repository):
  - Đặt trước < 2 giờ → `TOO_SOON`.
  - Đặt ngoài giờ mở cửa → `OUT_OF_HOURS`.
  - SĐT đã tồn tại → dùng lại `customer`, không gọi `createAnonymous`.
  - SĐT mới → gọi `createAnonymous`.
  - Trùng mã lần 1 (mock lỗi 2627), lần 2 thành công → vẫn trả 201.
  - Trùng mã 5 lần → lỗi 500 và đã `rollback`.
  - Lookup sai mã hoặc sai SĐT → `NOT_FOUND`, message giống hệt nhau cho cả hai trường hợp.
  - Cancel khi `can_cancel = 0` → `CANNOT_CANCEL`.

### 3.2 Test HTTP (`tests/http/`)

Dùng `node:test` và `fetch` tới server chạy trên port test, database test riêng (hoặc transaction rollback sau mỗi test):

- Tạo đơn hợp lệ → 201, có `reservationCode` đúng format.
- Tạo đơn thiếu trường → 400.
- JSON hỏng → 400 `INVALID_JSON`.
- Body quá 10 KB → 413.
- Method sai (GET `/api/reservations`) → 405.
- Lookup đúng mã + SĐT → 200, **không** có `customer_id`/`id` trong response.
- Lookup đúng mã, sai SĐT → 404.
- Lookup sai mã, đúng SĐT → 404.
- Gọi lookup 11 lần liên tiếp từ cùng IP → lần 11 trả 429.
- Cancel đơn `PENDING` → 200, trạng thái `CANCELLED`.
- Cancel lần 2 → 409.
- Cancel đơn đã `COMPLETED` → 409.

### 3.3 Test database

- Tạo 2 khách cùng SĐT: không được (hoặc xử lý thành dùng chung khách). Kiểm tra logic chọn đúng `customer`.
- Kiểm tra transaction: giả lập lỗi sau khi insert customer, xác nhận **không** có customer mới trong DB (rollback hoạt động).

**Done when:** `node --test` chạy xanh toàn bộ. Ghi lại output thật vào `docs/test-report.md`.

---

## PHASE 4: Frontend (React + Vite)

**Mục tiêu:** form đặt bàn gọi API mới, hiển thị mã, trang tra cứu hoạt động.

### 4.1 Lớp gọi API

- Tìm API client hiện có trong repo, thêm hàm vào đó, không tạo `fetch` rải rác.
- Thêm 3 hàm: `createReservation(payload)`, `lookupReservation({code, phone})`, `cancelReservation({code, phone})`.
- Hàm trả về `data` khi `success: true`, ném lỗi có `code` và `message` khi `success: false`.
- URL base lấy từ biến môi trường Vite (`import.meta.env.VITE_API_BASE_URL`). **Không** hardcode.

### 4.2 Form đặt bàn (component đã có, ví dụ `BookingForm`)

- Giữ giao diện như trong ảnh. Các trường: Ngày, Giờ, Số khách, Họ tên, Số điện thoại, Email, Yêu cầu bổ sung.
- Validate phía client (chỉ để trải nghiệm, backend vẫn là nguồn chính):
  - Ngày không được là quá khứ.
  - Số khách 1–10. Nếu chọn trên 10, hiện thông báo gọi điện trực tiếp, **không** submit.
  - SĐT đúng định dạng.
- Khi submit: nút disabled, hiện trạng thái đang gửi.
- Lỗi từ server hiển thị ngay trên form theo `error.code`:
  - `TOO_SOON`: "Vui lòng đặt trước ít nhất 2 giờ."
  - `OUT_OF_HOURS`: "Giờ đặt nằm ngoài giờ mở cửa."
  - `RATE_LIMITED` (429): "Bạn thao tác quá nhanh, vui lòng thử lại sau ít phút."
  - Lỗi khác: "Có lỗi xảy ra, vui lòng thử lại."
- Thành công (201): chuyển sang màn hình xác nhận.

### 4.3 Màn hình xác nhận đặt bàn

- Hiển thị mã **to, rõ**, nút "Sao chép mã".
- Thông báo: _"Vui lòng lưu lại mã đặt bàn và số điện thoại để tra cứu hoặc hủy đơn."_
- Nút đi tới trang tra cứu.
- Có thể lưu SĐT vào `localStorage` để điền sẵn ở trang tra cứu (chỉ tiện lợi, **không** dùng làm xác thực).

### 4.4 Trang `/ReservationLookup`

- Form 2 trường: mã đặt bàn, số điện thoại. Có thể tự điền mã nếu có query `?code=`. **Không** điền sẵn SĐT từ URL.
- Gọi lookup. Hiển thị: mã, trạng thái (đổi sang tiếng Việt: PENDING → "Chờ xác nhận", CONFIRMED → "Đã xác nhận", CANCELLED → "Đã hủy", COMPLETED → "Đã hoàn thành", NO_SHOW → "Không đến"), thời gian, số khách, ghi chú.
- Nếu `canCancel = true`: hiện nút "Hủy đặt bàn", có hộp thoại xác nhận trước khi gọi cancel.
- Sau khi hủy: cập nhật trạng thái trên màn hình, không cần tải lại trang.
- Lỗi 404: hiện message chung từ server. Lỗi 429: thông báo thử lại sau.
- Trạng thái loading và trạng thái rỗng rõ ràng.

### 4.5 Tránh để lộ thông tin qua URL

- Không đưa SĐT vào query string, không đưa vào đường dẫn.
- Không lưu SĐT vào `sessionStorage` hoặc `localStorage` trừ khi người dùng bấm "Nhớ thông tin" (tùy chọn).

### 4.6 Test frontend (React Testing Library)

- Form: hiển thị lỗi khi số khách = 11, không gọi API.
- Form: submit thành công → hiển thị mã (mock API).
- Form: nhận `TOO_SOON` → hiển thị đúng thông báo.
- Lookup: nhập đúng → hiển thị chi tiết; `canCancel = false` → không có nút hủy.
- Cancel: có bước xác nhận; bấm "Không" thì không gọi API.
  **Done when:** test frontend xanh, và chạy thủ công đủ luồng ở Phase 6.

---

## PHASE 5: Bảo mật (checklist kiểm tra trước khi merge)

- [ ] Mọi SQL dùng parameter, không ghép chuỗi người dùng nhập.
- [ ] Mã đặt bàn sinh bằng `crypto`, không `Math.random`.
- [ ] Lookup và cancel đều yêu cầu cả mã và SĐT.
- [ ] Thông báo lỗi tra cứu giống nhau khi sai mã và sai SĐT.
- [ ] Rate limit có hiệu lực cho cả trường hợp thất bại.
- [ ] Response không chứa `customer_id`, `id` nội bộ, email hay SĐT của người khác.
- [ ] Không ghi đè tên/SĐT của khách đã tồn tại từ request ẩn danh.
- [ ] Log đã che SĐT, không log email và ghi chú.
- [ ] Body có giới hạn kích thước. Content-Type được kiểm tra.
- [ ] CORS không dùng `*`.
- [ ] Không có secret trong code frontend. `.env` không được commit. `.env.example` chỉ có giá trị giả.
- [ ] Không trả stack trace khi lỗi 500.
- [ ] Có ghi chú rằng endpoint công khai cần giám sát bất thường (xem Phase 7).

---

## PHASE 6: Kiểm thử thủ công và nghiệm thu

Chạy trên dev, theo thứ tự:

| #   | Kịch bản                                                | Kết quả mong đợi                                             |
| --- | ------------------------------------------------------- | ------------------------------------------------------------ |
| 1   | Đặt bàn hợp lệ, 2 người, cách hiện tại 3 giờ            | Có mã `HB-XXXXXX`, trạng thái PENDING                        |
| 2   | Đặt bàn cách hiện tại 1 giờ                             | Báo lỗi "phải đặt trước 2 giờ"                               |
| 3   | Đặt 11 người                                            | Form không submit, báo gọi trực tiếp                         |
| 4   | Mở tab ẩn danh, vào `/ReservationLookup`, nhập mã + SĐT | Thấy đúng đơn                                                |
| 5   | Dùng trình duyệt khác, nhập mã đúng nhưng SĐT sai       | Báo không tìm thấy                                           |
| 6   | Đặt lần 2 cùng SĐT                                      | Trong DB chỉ có 1 dòng `customers` cho SĐT đó                |
| 7   | Hủy đơn PENDING                                         | Trạng thái CANCELLED, lookup vẫn thấy nhưng nút hủy biến mất |
| 8   | Hủy đơn đã hủy                                          | Báo không thể hủy                                            |
| 9   | Thử 11 lần lookup sai liên tiếp                         | Bị chặn 429                                                  |
| 10  | Tắt server giữa lúc submit                              | Không có đơn "treo" nửa vời trong DB                         |

Kiểm tra DB sau khi chạy:

```sql
SELECT TOP 20 r.reservation_code, r.status, r.reserved_at, r.guests, c.phone
FROM dbo.reservations r JOIN dbo.customers c ON c.id = r.customer_id
ORDER BY r.created_at DESC;
```

**Done when:** 10 kịch bản đều đạt, kết quả ghi vào `docs/manual-test-report.md`.

---

## PHASE 7: Vận hành và cải tiến sau khi chạy

- Giám sát: số lần 429 theo ngày, số lần lookup thất bại liên tiếp từ cùng IP.
- Nếu có dấu hiệu dò mã: tăng thời gian chặn, hoặc thêm CAPTCHA cho form lookup.
- Hàng ngày: job kiểm tra đơn `PENDING` quá giờ có thể đánh dấu `NO_SHOW` (làm sau, không bắt buộc).
- Email xác nhận: nếu có email, gửi kèm mã và link tra cứu. Nếu chưa có cấu hình SMTP, bỏ qua, **không** chặn luồng đặt bàn.
- Thông báo cho nhân viên nhà hàng khi có đơn mới (làm sau).

---

## PHASE 8 (TÙY CHỌN, làm sau): Tài khoản và lịch sử đặt bàn

Chỉ bắt đầu sau khi Phase 0–7 đã xong và ổn định.

1. Đăng ký/đăng nhập theo cách project đang dùng (hash bằng `bcrypt`/`bcryptjs`, token theo cách đã có).
2. Khi khách đăng ký, **xác thực SĐT hoặc Email bằng OTP** trước khi liên kết các `customers` có cùng SĐT với `users.id` (cập nhật `customers.user_id`). Không liên kết tự động khi chưa xác thực, để tránh người khác "nhận" đơn của người khác.
3. Endpoint `GET /api/me/reservations` (yêu cầu đăng nhập) trả danh sách đơn theo `customer.user_id` của người đang đăng nhập.
4. Trang "Lịch sử đặt bàn" ở frontend. Khách chưa đăng nhập vẫn dùng mã + SĐT như cũ.
5. Viết test cho: không xem được đơn của người khác, không liên kết khi chưa OTP.

---

## PHỤ LỤC A: Thứ tự thực hiện ngắn gọn (checklist cho AI)

```
[ ] Phase 0  Khảo sát repo, tạo nhánh, ghi discovery doc
[ ] Phase 1  Backup, migration thêm reservation_code, rollback, kiểm tra
[ ] Phase 2  utils -> dto -> repository -> service -> middleware -> controller -> route -> wiring server
[ ] Phase 3  Unit test + HTTP test + test DB, chạy thật, ghi báo cáo
[ ] Phase 4  API client -> form -> màn hình xác nhận -> trang lookup/cancel -> test FE
[ ] Phase 5  Checklist bảo mật
[ ] Phase 6  10 kịch bản thủ công, ghi báo cáo
[ ] Phase 7  Giám sát, email (nếu có SMTP)
[ ] Phase 8  Tài khoản và lịch sử (tùy chọn, làm riêng)
```

## PHỤ LỤC B: Quy tắc báo cáo cho AI sau mỗi phase

Sau mỗi phase, AI phải báo cáo đúng 4 mục:

1. **Đã làm:** danh sách file tạo mới và file sửa đổi.
2. **Đã kiểm tra:** lệnh đã chạy và output thật (không ghi "có vẻ ổn").
3. **Quyết định kỹ thuật:** điều gì khác với plan và lý do.
4. **Còn lại / rủi ro:** việc chưa làm, điều cần người phát triển quyết định.

Nếu phát sinh tình huống plan không đề cập, **dừng và hỏi** trước khi quyết định thay đổi schema, xóa dữ liệu, đổi API contract, hoặc thêm dependency mới.
