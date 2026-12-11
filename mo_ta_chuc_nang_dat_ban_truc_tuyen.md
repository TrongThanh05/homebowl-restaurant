# Chức năng đặt bàn trực tuyến

## 1. Mục đích

Chức năng đặt bàn trực tuyến cho phép khách hàng chủ động chọn ngày, giờ, số lượng khách và gửi yêu cầu đặt bàn qua website mà không cần liên hệ trực tiếp với nhà hàng.

## 2. Luồng hoạt động

1. **Truy cập chức năng:** Khách hàng chọn trang **Đặt bàn** trên website.
2. **Nhập thông tin đặt bàn:** Chọn ngày đến, giờ đến, số lượng khách và yêu cầu bổ sung (nếu có).
3. **Nhập thông tin liên hệ:** Cung cấp họ tên, số điện thoại và email để nhà hàng liên hệ xác nhận.
4. **Bổ sung yêu cầu:** Nhập các ghi chú như vị trí bàn mong muốn, dịp đặc biệt, dị ứng thực phẩm hoặc yêu cầu phục vụ khác.
5. **Xem giao diện nhà hàng:** Để người dùng xem được các vị trí bàn và chọn bàn tùy thích và số lượng bàn tùy thích (với yêu cầu bàn đó trống thì mới có thể đặt), giao diện nhà hàng có thể fetch từ trang RestaurantArchitecture.
6. **Kiểm tra và gửi yêu cầu:** Hệ thống kiểm tra tính hợp lệ của dữ liệu, sau đó tiếp nhận yêu cầu đặt bàn.
7. **Nhà hàng xử lý:** Hệ thống lưu yêu cầu với trạng thái **Chờ xác nhận**. Nhân viên kiểm tra lịch đặt và khả năng phục vụ, sau đó xác nhận hoặc từ chối.
8. **Thông báo kết quả:** Khách hàng nhận thông báo về kết quả đặt bàn qua website (email hoặc điện thoại). Nếu được xác nhận, khách hàng có thể sử dụng mã đặt bàn khi đến nhà hàng.

## 3. Thông tin khách hàng cần cung cấp

### 3.1. Thông tin đặt bàn

| Trường thông tin | Bắt buộc | Mô tả                                              |
| ---------------- | -------- | -------------------------------------------------- |
| Ngày đến         | Có       | Ngày khách muốn đến nhà hàng                       |
| Giờ đến          | Có       | Khung giờ khách muốn đặt                           |
| Số lượng khách   | Có       | Tổng số người tham dự                              |
| Loại bàn         | Không    | Bàn thường, VIP, ngoài trời... nếu nhà hàng hỗ trợ |

### 3.2. Thông tin liên hệ

| Trường thông tin | Bắt buộc    | Mô tả                               |
| ---------------- | ----------- | ----------------------------------- |
| Họ và tên        | Có          | Người đứng ra đặt bàn               |
| Số điện thoại    | Có          | Dùng để nhà hàng liên hệ xác nhận   |
| Email            | Khuyến nghị | Nhận thông báo và thông tin đặt bàn |

### 3.3. Yêu cầu bổ sung

| Trường thông tin | Bắt buộc | Mô tả                                                  |
| ---------------- | -------- | ------------------------------------------------------ |
| Dịp đặc biệt     | Không    | Sinh nhật, kỷ niệm, gặp mặt, công việc...              |
| Yêu cầu chỗ ngồi | Không    | Gần cửa sổ, khu vực riêng tư, ngoài trời...            |
| Ghi chú đặc biệt | Không    | Dị ứng thực phẩm, ghế trẻ em hoặc yêu cầu phục vụ khác |
| Mã giảm giá      | Không    | Mã ưu đãi nếu nhà hàng có hỗ trợ                       |

## 4. Quy tắc nghiệp vụ

- Không cho phép bỏ trống các trường bắt buộc.
- Ngày đặt bàn không được nằm trong quá khứ.
- Số lượng khách phải là số nguyên dương và nằm trong giới hạn phục vụ của nhà hàng.
- Chỉ cho phép chọn các khung giờ nhà hàng nhận đặt bàn.
- Kiểm tra khả năng phục vụ và tình trạng bàn trước khi xác nhận.
- Kiểm tra xung đột với các lượt đặt bàn đã được xác nhận để hạn chế đặt trùng.
- Kiểm tra số lượng người phù hợp với số lượng người tối đa của 1 bàn \* số lượng bàn.
- Yêu cầu mới được lưu ở trạng thái **Chờ xác nhận**; chỉ chuyển thành **Đã xác nhận** sau khi nhân viên hoặc quy trình được phân quyền xác nhận.

## 5. Trạng thái đặt bàn đề xuất

- **Chờ xác nhận:** Yêu cầu đã được gửi và đang chờ nhà hàng xử lý.
- **Đã xác nhận:** Nhà hàng đồng ý tiếp nhận đặt bàn.
- **Đã từ chối:** Nhà hàng không thể tiếp nhận yêu cầu.
- **Đã hủy:** Khách hàng hoặc nhân viên đã hủy lượt đặt bàn.
- **Đã hoàn thành:** Khách đã sử dụng bàn và lượt đặt bàn kết thúc.

## 6. Phạm vi triển khai đề xuất

Ở phiên bản đầu tiên, nên ưu tiên các trường bắt buộc: **ngày đến, giờ đến, số lượng khách, họ tên và số điện thoại**. Email nên được khuyến nghị để thuận tiện gửi thông báo; loại bàn, dịp đặc biệt và ghi chú nên là thông tin tùy chọn.

Cần phân biệt giữa **gửi yêu cầu đặt bàn** và **đặt bàn thành công**. Việc gửi biểu mẫu chỉ tạo yêu cầu ở trạng thái chờ xác nhận, không đồng nghĩa khách hàng đã được giữ bàn. Cách xử lý này giúp nhà hàng kiểm soát số lượng bàn và tránh nhận đặt vượt quá khả năng phục vụ.
