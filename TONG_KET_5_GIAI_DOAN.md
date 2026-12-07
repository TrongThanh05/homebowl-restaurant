# Tổng kết & Tài liệu Luồng hoạt động — HomeBowl Restaurant (5 Giai đoạn)

Tài liệu này tổng hợp toàn bộ các hạng mục đã hoàn thành, kiến trúc kỹ thuật, thay đổi CSDL (migrations), danh sách API theo phân quyền và **luồng hoạt động chi tiết (end-to-end flows)** qua cả **5 giai đoạn** nâng cấp hệ thống Backend (Node.js + SQL Server) và Admin Frontend (React + Vite).

---

## 1. Kiến trúc tổng thể & Hạ tầng

- **Backend**: Node.js ESM thuần (`http.createServer` tại `backend/src/app.js`), router tự xây dựng (`backend/src/utils/router.js`), kết nối SQL Server qua `mssql` (`backend/src/config/database.js`).
- **Tổ chức 4 lớp rõ ràng**:
  - `routes/` → định tuyến & gắn middleware (`authenticate`, `requireRole`, `createRateLimiter`).
  - `controllers/` → parse HTTP request, gọi service, trả JSON chuẩn qua `sendSuccess` / `sendError`.
  - `services/` → validate nghiệp vụ, điều phối transaction (`sql.Transaction`), state machine, tính toán.
  - `repositories/` → truy vấn SQL Server tham số hóa (`@param`), khóa dòng (`WITH (UPDLOCK, HOLDLOCK)`) khi cần.
- **Admin Frontend**: React + Vite (`src/admin/pages/`), giao tiếp API qua `src/admin/services/`, hiển thị thông báo/lỗi, biểu đồ SVG thuần, và hỗ trợ đa ngôn ngữ / phân quyền theo role (`WAITER`, `CHEF`, `CASHIER`, `MANAGER`, `ADMIN`).

### Các file Migration CSDL đã bổ sung & thực thi
1. `backend/migrations/001_stage2_security.sql`
   - Thêm `users.must_change_password BIT NOT NULL DEFAULT 0` (ép đổi mật khẩu sau khi admin reset).
   - Thêm `payments.idempotency_key NVARCHAR(100) NULL` + unique filtered index `UX_payments_order_idempotency` trên `(order_id, idempotency_key)` để chống ghi trùng thanh toán.
2. `backend/migrations/002_stage3_operations.sql`
   - Thêm vào bảng `orders`: `discount_type`, `discount_value`, `discount_amount`, `vat_rate`, `vat_amount`, `grand_total`.
   - Tạo bảng `payment_refunds` (lưu lịch sử hoàn tiền từng phần/toàn phần, người duyệt `refunded_by`, lý do `reason`).
   - Mở rộng `stock_movements`: thêm cột `order_item_id` (nullable FK → `order_items`) + index `IX_stock_movements_order_item_id` để truy vết xuất/hoàn kho tự động theo từng món.

---

## 2. Chi tiết từng Giai đoạn & Luồng hoạt động

### Giai đoạn 1: Hoàn thiện API còn thiếu mà Frontend đã gọi
**Mục tiêu**: Lấp đầy các endpoint mà giao diện Admin/Customer đã gọi nhưng backend chưa có hoặc chưa khớp.

#### Chức năng đã hoàn thành
- **Đổi mật khẩu tài khoản đang đăng nhập**: `POST /api/auth/change-password` (`backend/src/routes/auth.routes.js`).
- **Quản lý danh sách khách hàng**: `GET /api/customers` (`MANAGER`, `ADMIN`) trong `backend/src/routes/customer.routes.js`.
- **Xóa bài viết & danh mục Blog, cập nhật bản dịch Blog**:
  - `DELETE /api/blog-posts/:id`, `DELETE /api/blog-categories/:id`
  - `GET /api/blog-posts/:id/translations`, `PATCH /api/blog-posts/:id/translations/:lang`, `PATCH /api/blog-categories/:id/translations/:lang` (`backend/src/routes/blog.routes.js`).
- **Danh sách món cho Admin** (bao gồm cả món đang tạm hết `is_available = 0`, có `search` + phân trang): `GET /api/admin/menu-items` (`backend/src/routes/admin.routes.js`).

#### Luồng hoạt động tiêu biểu (Đổi mật khẩu)
1. Client gửi `POST /api/auth/change-password` kèm Bearer JWT (`authenticate`).
2. Service kiểm tra mật khẩu cũ bằng `bcrypt.compare`, kiểm tra độ mạnh mật khẩu mới, hash mật khẩu mới và cập nhật `password_hash` đồng thời đặt `must_change_password = 0`.
3. Trả về trạng thái thành công để user tiếp tục phiên làm việc bình thường.

---

### Giai đoạn 2: Bảo mật, Phân quyền & An toàn giao dịch
**Mục tiêu**: Khóa chặt các lỗ hổng phân quyền, chống brute-force/spam, bảo vệ tài khoản Admin, và đảm bảo an toàn đồng thời (concurrency) khi thanh toán.

#### Chức năng đã hoàn thành
1. **Security Headers & CORS** (`backend/src/middlewares/security.js`, `backend/src/app.js`):
   - Gắn `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `X-XSS-Protection: 0`, và `Strict-Transport-Security` khi chạy sau HTTPS (`x-forwarded-proto: https` hoặc socket encrypted).
   - CORS kiểm soát theo danh sách `env.CORS_ORIGINS`, hỗ trợ header `Idempotency-Key` và xử lý `OPTIONS` preflight (204).
   - Chặn payload vượt `env.MAX_BODY_BYTES` (413 `PAYLOAD_TOO_LARGE`) và chặn path traversal khi serve `/uploads/*`.
2. **Rate Limiting** (`backend/src/middlewares/rateLimit.js`):
   - `POST /api/auth/login` và `POST /api/auth/register`: giới hạn **10 lần / 15 phút** theo khóa `IP:email`.
   - `POST /api/reviews`: giới hạn **5 lần / 15 phút** chống spam đánh giá công khai.
3. **Phân quyền Nhân viên & Quản trị User**:
   - Tách riêng public endpoint chỉ trả đầu bếp `GET /api/employees/chefs` / `GET /api/chefs`, còn `GET /api/employees`, `GET /api/employees/:id`, `PATCH /api/employees/:id` yêu cầu `MANAGER` hoặc `ADMIN`; `POST`/`DELETE /api/employees` chỉ `ADMIN` (`backend/src/routes/employees.routes.js`).
   - `PATCH /api/admin/users/:id` (`backend/src/services/admin.service.js`):
     - Chặn tự hạ quyền hoặc tự khóa tài khoản của chính mình.
     - Chặn hạ quyền hoặc khóa **ADMIN đang hoạt động cuối cùng**.
   - `POST /api/admin/users/:id/reset-password`: sinh mật khẩu tạm ngẫu nhiên bằng `crypto.randomBytes(9).toString('base64url')`, hash bằng `bcrypt`, bật `must_change_password = 1`.
4. **Thanh toán an toàn đồng thời & Idempotency** (`backend/src/services/payments.service.js`):
   - Hỗ trợ header `Idempotency-Key` (tối đa 100 ký tự).
   - Khóa dòng đơn hàng bằng `WITH (UPDLOCK, HOLDLOCK)` trong `sql.Transaction`.

#### Luồng hoạt động thanh toán an toàn (Payment Concurrency + Idempotency Flow)
```mermaid
sequenceDiagram
    participant C as Cashier/Frontend
    participant S as PaymentsService
    participant DB as SQL Server (Transaction)

    C->>S: POST /api/payments (order_id, method, amount, Idempotency-Key)
    S->>DB: BEGIN TRANSACTION
    alt Có Idempotency-Key
        S->>DB: Tìm payment theo (order_id, idempotency_key)
        alt Đã tồn tại
            DB-->>S: Trả về payment cũ
            S->>DB: COMMIT
            S-->>C: 200/201 (không tạo giao dịch trùng)
        end
    end
    S->>DB: getLockedOrderAndTotals (UPDLOCK, HOLDLOCK)
    S->>S: Kiểm tra order.status === 'SERVING', tính VAT + Discount -> grand_total
    S->>S: Kiểm tra amount <= (grand_total - netPaid + 0.01)
    S->>DB: INSERT payments
    alt newNetPaid >= grand_total - 0.01
        S->>DB: UPDATE orders SET status = 'PAID'
        S->>DB: syncTableStatusTx(order.table_id)
    end
    S->>DB: COMMIT
    S-->>C: Trả về payment
```

---

### Giai đoạn 3: Chuẩn hóa Quy trình Vận hành Nhà hàng
**Mục tiêu**: Đồng bộ khép kín vòng đời **Bàn → Đặt bàn → Order → Bếp → Kho/Công thức → Thanh toán/Hoàn tiền**.

#### 1. Đồng bộ trạng thái bàn tự động (`syncTableStatusTx`)
- File: `backend/src/repositories/tables.repository.js`
- Nguyên tắc ưu tiên trong transaction (có `UPDLOCK, HOLDLOCK` trên `dining_tables`):
  1. Nếu bàn đang `OUT_OF_SERVICE` → giữ nguyên `OUT_OF_SERVICE`.
  2. Nếu bàn có order đang `OPEN` hoặc `SERVING` → `OCCUPIED`.
  3. Nếu bàn có đặt bàn `CONFIRMED` trong khoảng **±2 giờ** so với hiện tại → `RESERVED`.
  4. Ngược lại → `AVAILABLE`.

#### 2. Quy trình Đặt bàn (`backend/src/services/reservations.service.js`, `src/admin/pages/ReservationsPage.jsx`)
- Public (`POST /api/reservations`) & Admin Walk-in (`POST /api/admin/reservations`).
- Validate tên, SĐT (`^[0-9+\-\s().]{6,20}$`), email, thời gian tương lai (cho public), sức chứa bàn (`table.capacity >= guests`), bàn không `OUT_OF_SERVICE`, và không trùng lịch đặt bàn khác trong khoảng **`RESERVATION_CONFLICT_HOURS = 2` giờ**.
- **State machine đặt bàn**:
  - `PENDING` → `CONFIRMED` | `CANCELLED`
  - `CONFIRMED` → `COMPLETED` | `NO_SHOW` | `CANCELLED`
  - `CANCELLED`, `NO_SHOW`, `COMPLETED` → trạng thái kết thúc (không chuyển tiếp).
- Khi xác nhận / hủy / hoàn thành / no-show, hệ thống gọi `syncTableStatusTx` để tự động cập nhật trạng thái bàn.

#### 3. Quy trình Order, Chuyển bàn & Bếp (`backend/src/services/orders.service.js`, `OrdersPage.jsx`, `OrderDetailPage.jsx`, `KitchenPage.jsx`)
- **Trạng thái Order**: `OPEN` → `SERVING` | `CANCELLED`; `SERVING` → `PAID` | `CANCELLED` (chỉ `MANAGER`/`ADMIN` mới được hủy đơn đang `SERVING`).
- **Trạng thái Món (`order_items`)**: `NEW` → `COOKING` → `READY` → `SERVED` (có thể chuyển `CANCELLED` trước khi `SERVED`).
- **Chuyển bàn (`POST /api/orders/:id/transfer`)**: chuyển `table_id` sang bàn mới hợp lệ và gọi `syncTableStatusTx` cho cả bàn cũ lẫn bàn mới.
- **Màn hình Bếp (`GET /api/kitchen/items`)**: lấy các món cần chế biến (`NEW`, `COOKING`, `READY`) cho role `CHEF`, `MANAGER`, `ADMIN`.

#### 4. Tự động Xuất / Hoàn kho theo Công thức (`orders.service.js` + `inventory.service.js`, `InventoryPage.jsx`)
- Mỗi món ăn (`menu_items`) có thể gắn công thức nguyên liệu qua `GET/PUT /api/menu-items/:id/recipe`.
- **Luồng xuất kho tự động**: khi món chuyển sang `COOKING` (hoặc chế biến), `deductStockForItemTx` kiểm tra xem `order_item_id` đã có movement `OUT` chưa (tránh trừ lặp); nếu chưa, đọc công thức và ghi nhận phiếu `stock_movements` loại `OUT` với số lượng `recipe.quantity * item.quantity`.
- **Luồng hoàn kho tự động**: khi hủy món đang `COOKING`/`READY` hoặc hủy cả order (`cancelRemainingOrderItemsTx`), `restoreStockForItemTx` tính chênh lệch `OUT - (IN + ADJUST)` theo `order_item_id` và tự động tạo movement `IN` để hoàn lại tồn kho.
- **Quản lý kho (`backend/src/routes/inventory.routes.js`)**: quản lý nhà cung cấp (`/suppliers`), nguyên liệu (`/ingredients`), cảnh báo sắp hết (`/ingredients/low-stock`), và phiếu nhập/xuất/điều chỉnh thủ công (`/stock-movements` với loại `IN`, `OUT`, `ADJUST`).

#### 5. Tính tiền, Giảm giá, VAT & Hoàn tiền (`backend/src/services/payments.service.js`, `PaymentsPage.jsx`)
- Công thức chuẩn hóa trong `computeOrderPricing(subtotal, discountType, discountValue, vatRate)`:
  - `discount_amount`: theo `PERCENT` (tối đa 100%) hoặc `AMOUNT` (tối đa bằng `subtotal`).
  - `taxable = max(0, subtotal - discount_amount)`.
  - `vat_amount = round(taxable * vat_rate / 100, 2)`.
  - `grand_total = round(taxable + vat_amount, 2)`.
- Thu ngân/Quản lý áp dụng giảm giá qua `PATCH /api/orders/:id/discount` (chỉ khi đơn `OPEN` hoặc `SERVING`), lấy tổng tiền chi tiết qua `GET /api/orders/:id/totals`.
- **Hoàn tiền (`POST /api/payments/:id/refund`)** — chỉ `MANAGER` / `ADMIN`:
  - Bắt buộc lý do 3–500 ký tự, kiểm tra số tiền hoàn không vượt quá `payment.amount - payment.refunded_amount`.
  - Ghi vào `payment_refunds` trong transaction.

---

### Giai đoạn 4: Hoàn thiện CMS, Đa ngôn ngữ & Upload ảnh an toàn
**Mục tiêu**: Cho phép quản lý toàn bộ nội dung website (Menu website, Blog, Gallery, Events, Reviews, Settings, Employees/Tables đa ngôn ngữ, Newsletter) và upload ảnh an toàn.

#### Chức năng đã hoàn thành
1. **Upload ảnh an toàn (`POST /api/uploads`)**:
   - File: `backend/src/controllers/uploads.controller.js`, `backend/src/utils/imageMagic.js`, `src/admin/components/ImageUploadField.jsx`.
   - Quyền: `MANAGER`, `ADMIN`.
   - Chỉ nhận `multipart/form-data` (field `file` hoặc `image`), giới hạn tối đa **5 MB** (`MAX_UPLOAD_BYTES = 5 * 1024 * 1024`).
   - **Kiểm tra Magic Bytes** qua `detectImageType(buffer)` (bỏ qua MIME/đuôi file giả mạo từ client): chỉ chấp nhận JPEG (`FF D8 FF`), PNG (`89 50 4E 47 0D 0A 1A 0A`), WEBP (`RIFF....WEBP`).
   - Đặt tên file ngẫu nhiên bằng `crypto.randomBytes(16).toString('hex')` + đuôi thực tế, kiểm tra path traversal (`targetPath.startsWith(UPLOAD_IMAGES_DIR + path.sep)`), lưu vào `uploads/images/` và trả về URL `/uploads/images/<filename>`.
2. **CMS & Đa ngôn ngữ (`vi` / `en` / ...)**:
   - **Menu Website (`website_menu_items`)**: `GET /api/website-menu-items`, `PUT /api/website-menu-items/:section` (`backend/src/routes/menu.routes.js`).
   - **Blog**: CRUD bài viết, danh mục, duyệt/xóa bình luận (`PATCH /api/blog-comments/:id/approve`), và bản dịch bài viết/danh mục (`backend/src/routes/blog.routes.js`).
   - **Gallery**: CRUD ảnh, danh mục (`gallery_categories`), gán nhiều danh mục cho ảnh (`PUT /api/gallery/:id/categories`), bản dịch (`backend/src/routes/gallery.routes.js`).
   - **Events**: CRUD sự kiện, publish/unpublish (`PATCH /api/events/:id/publish`), bản dịch (`backend/src/routes/events.routes.js`).
   - **Reviews**: danh sách public (`GET /api/reviews`), quản trị toàn bộ (`GET /api/reviews/all`), duyệt hiển thị (`PATCH /api/reviews/:id/publish`), xóa, bản dịch (`backend/src/routes/reviews.routes.js`).
   - **Bản dịch Nhân viên & Bàn ăn**: `GET/PATCH /api/employees/:id/translations/:lang`, `GET/PATCH /api/tables/:id/translations/:lang`.
   - **Settings & Newsletter**: cấu hình hệ thống + bản dịch (`backend/src/routes/settings.routes.js`), quản lý subscriber & xuất CSV (`GET /api/newsletter-subscribers/export` trong `backend/src/routes/newsletter.routes.js`).
   - Giao diện quản trị tập trung tại `src/admin/pages/CmsPage.jsx`.

#### Luồng hoạt động Upload ảnh trong CMS
1. Admin chọn file ảnh trong `ImageUploadField.jsx` → gửi `POST /api/uploads` (`multipart/form-data` kèm JWT).
2. Backend stream file qua `Busboy` (cắt ngay nếu > 5 MB) → kiểm tra chữ ký nhị phân (magic bytes) bằng `detectImageType` → lưu file tên ngẫu nhiên tại `uploads/images/<hex>.<ext>`.
3. Backend trả về `{ url: "/uploads/images/<hex>.<ext>", mime_type, size }` → Frontend tự động điền URL vào form (món ăn, blog, gallery, sự kiện, nhân viên) và hiển thị qua static route `GET /uploads/...` trong `app.js`.

---

### Giai đoạn 5: Báo cáo Thống kê & Dashboard
**Mục tiêu**: Cung cấp số liệu vận hành theo thời gian thực trên Dashboard và báo cáo chuyên sâu có lọc khoảng ngày, biểu đồ trực quan, xuất CSV.

#### Chức năng đã hoàn thành
1. **Dashboard tổng quan (`GET /api/admin/dashboard`)**:
   - Repository: `backend/src/repositories/admin.repository.js` (`getDashboardSummary()`).
   - Trả về: trạng thái bàn (`occupied_tables`, `available_tables`, `reserved_tables`, `total_tables`), `orders_today`, `active_orders`, `revenue_today`, `pending_reservations`, `reservations_today`, và **`low_stock_count`** (đếm từ `vw_ingredient_stock WHERE current_stock < min_stock`).
   - Giao diện: `src/admin/pages/DashboardPage.jsx` hiển thị KPI cards, cảnh báo tồn kho thấp, danh sách đơn đang mở/bàn/đặt bàn.
2. **Báo cáo doanh thu & món bán chạy (`backend/src/routes/reports.routes.js`, `reports.service.js`, `reports.repository.js`)** — Quyền `MANAGER`, `ADMIN`:
   - `GET /api/reports/revenue?from=...&to=...&groupBy=day|week|month`: doanh thu theo ngày/tuần/tháng.
   - `GET /api/reports/top-items?from=...&to=...&limit=...`: top món bán chạy theo số lượng & doanh thu.
   - `GET /api/reports/overview?from=...&to=...`: tổng quan nâng cao gồm:
     - `summary`: `total_orders`, `paid_orders`, `cancelled_orders`, `cancel_rate_pct`, `avg_orders_per_day`, `avg_order_value`, `gross_revenue`, `total_refunded`, `net_revenue`, `total_reservations`, `no_show_reservations`, `no_show_rate_pct`.
     - Breakdown theo **phương thức thanh toán** (`methods`), **khung giờ** (`hours`), và **hiệu suất nhân viên** (`employees`).
   - `GET /api/reports/export?from=...&to=...&groupBy=...`: xuất báo cáo doanh thu dạng **CSV** chuẩn hóa UTF-8 (có BOM / escape CSV an toàn).
   - Giới hạn bảo vệ truy vấn: `MAX_REPORT_RANGE_DAYS = 366`, múi giờ `Asia/Ho_Chi_Minh (local SYSDATETIME)`.
   - Giao diện: `src/admin/pages/ReportsPage.jsx` + biểu đồ `src/admin/components/RevenueChart.jsx`.

#### Luồng hoạt động Báo cáo (`ReportsPage.jsx` → SQL Server)
1. Quản lý chọn khoảng ngày (`from`, `to`) và chu kỳ gom nhóm (`day` / `week` / `month`) trên `ReportsPage.jsx`.
2. Frontend gọi song song `/api/reports/revenue`, `/api/reports/top-items`, `/api/reports/overview` qua `src/admin/services/dashboardService.js`.
3. `reports.service.js` validate khoảng ngày hợp lệ (`<= 366` ngày) và `groupBy`, gọi `reports.repository.js` tổng hợp từ `orders`, `payments`, `payment_refunds`, `order_items`, `reservations`, `employees`.
4. Frontend render KPI tổng quan (Doanh thu gộp, Hoàn tiền, Doanh thu ròng, Tỷ lệ hủy/no-show), biểu đồ `RevenueChart`, bảng top món, phân tích theo phương thức thanh toán/khung giờ/nhân viên, và cho phép tải trực tiếp file CSV qua `/api/reports/export`.

---

## 3. Kết quả kiểm thử & Xác minh

Tất cả các kiểm tra sau đã được chạy và xác minh thành công sau khi hoàn tất cả 5 giai đoạn:

| Hạng mục kiểm tra | Lệnh thực thi | Kết quả |
|---|---|---|
| Backend Unit & Integration Tests | `cd backend; node --env-file=.env --test tests/*.test.js` | **75/75 pass** (`2` suites, `0` fail, `0` skipped) |
| Frontend Unit Tests (Vitest) | `npx vitest run` | **8/8 test files pass**, **24/24 tests pass** |
| Frontend Production Build | `npx vite build` | **Thành công** (`780 modules transformed`, `built in 10.93s`) |
| ESLint (Stage 5 files) | `npx eslint` trên các file Stage 5 | **0 errors, 0 warnings** *(lưu ý: `npx eslint .` toàn repo còn lỗi `react-hooks/set-state-in-effect` có sẵn ở một số file cũ chưa sửa như `src/admin/pages/EmployeesPage.jsx`)* |
| Live SQL Server Read-only Check | Kiểm tra trực tiếp trên DB thật | `getDashboardSummary()`, `revenueReport` (`day: 14, week: 4, month: 1`), `topItemsReport (5)`, `overviewReport` (`gross_revenue: 36,673,000`, `net_revenue: 36,673,000`, `methods: 4`, `hours: 5`, `employees: 8`), `exportRevenueCsv` (`5 lines`) |
