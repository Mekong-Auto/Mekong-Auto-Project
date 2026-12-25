# Luồng tạo hợp đồng mua bán - Staff Portal

## Luồng mua xe tổng thể tại Mekong Auto

| Bước | Nghiệp vụ | Điểm vào trên Staff Portal | Hiện trạng |
|---|---|---|---|
| 1 | Khách đến showroom, Sale tiếp nhận và tư vấn | Kinh doanh → Khách hàng tiềm năng (`/staff/sales/leads`) | Lead có API tạo/xem/cập nhật; bước tiếp nhận tại showroom vẫn do Sale thao tác. |
| 2 | Tạo Lead nếu là khách mới; tìm hồ sơ Customer nếu khách cũ | Khách hàng tiềm năng (`/staff/sales/leads`) hoặc Khách hàng (`/staff/sales/customers`) | Có API chuyển Lead thành Customer, tìm hồ sơ trùng hoặc tạo hồ sơ mới; Customer được gắn vào Lead. |
| 3 | Lập báo giá: xe/phiên bản, phụ kiện, giá và ưu đãi | Báo giá (`/staff/sales/quotes`, `/staff/sales/quotes/new`) | Tạo báo giá qua API theo Lead, phiên bản và tổng các khoản giá. Màu xe và chi tiết từng phụ kiện chưa được gửi/lưu trong payload hiện tại. |
| 4 | Trưởng phòng duyệt báo giá khi chiết khấu vượt quyền Sale | Báo giá (`/staff/sales/quotes`) hoặc Hàng chờ duyệt (`/staff/sales/approvals`) | Cả hai trang tải báo giá từ Sales API; hàng chờ chỉ hiện trạng thái `PENDING` và gọi API duyệt/từ chối. Backend là nguồn áp dụng hạn mức. |
| 5 | Chọn xe cụ thể còn trong kho và giữ VIN cho khách | Giữ VIN (`/staff/sales/vin-holds`) hoặc Hàng chờ duyệt (`/staff/sales/approvals`) | Trang giữ VIN tải danh sách thật, tạo/hủy phiếu qua API. Backend xác thực báo giá, Lead, trạng thái xe, phiên bản và VIN trùng. Hàng chờ quản lý chỉ thao tác với phiếu còn hiệu lực; không gia hạn phiếu đã hết hạn. |
| 6 | Tạo hợp đồng từ khách, báo giá đã duyệt và VIN giữ hợp lệ | Hợp đồng mua bán (`/staff/sales/contracts/new`) | Đã nối API thật nếu phiếu giữ VIN tồn tại: form lọc khách → báo giá duyệt → VIN giữ; backend kiểm tra lại rồi tạo hợp đồng nháp. |
| 7 | Người có thẩm quyền kiểm tra và duyệt hợp đồng | Hàng chờ hợp đồng trong Admin Portal → Quản lý Kinh doanh | Có luồng duyệt/yêu cầu chỉnh sửa cho `SALES_MANAGER`. |
| 8 | Sale in hợp đồng, khách và đại diện đại lý ký tay | Chi tiết hợp đồng (`/staff/sales/contracts/:contractId`) | Có bản in tóm tắt dữ liệu; chưa có mẫu hợp đồng pháp lý được đại lý phê duyệt. |
| 9 | Sale tải bản đã ký; người có thẩm quyền xác minh | Chi tiết hợp đồng và hàng chờ quản lý | Có upload/xác minh. Lưu file cần migration, MinIO policy và bật cấu hình storage. |
| 10 | Thu cọc, ghi nhận thanh toán thực tế; xử lý hồ sơ vay nếu có | Menu hiện có `/staff/sales/payments`, `/staff/sales/financing`; Finance tại `/staff/finance/queue` | Hai route Sales chưa được khai báo; trang Finance hiện dùng dữ liệu mẫu, chưa phải luồng thanh toán hợp đồng thật. Hồ sơ trả góp chưa có route hoạt động. |
| 11 | PDI, hoàn thiện hồ sơ và bàn giao xe | Kho xe `/staff/vehicle/vins`; menu hiện có `/staff/vehicle/pdi`, `/staff/service/handover` | Trang kho xe có giao diện PDI mẫu; hai đường dẫn PDI riêng và bàn giao chưa có route hoạt động trong Staff Router. |

**Nguyên tắc xuyên suốt:** báo giá phải được duyệt trước khi hợp đồng tạo từ báo giá đó; VIN phải được giữ hợp lệ và khớp báo giá. Thanh toán/trả góp là phân hệ tiếp theo, không thay thế trạng thái duyệt hoặc ký hợp đồng. PDI và bàn giao chỉ hoàn tất sau khi các bộ phận liên quan xác nhận.

## Kết nối API báo giá và giữ VIN

- Hàng chờ duyệt dùng `GET /api/v1/sales/quotations` và các thao tác `POST .../{id}/approve` / `POST .../{id}/reject`; yêu cầu quyền trưởng phòng. Giao diện không tự đặt ngưỡng chiết khấu.
- Danh sách giữ VIN dùng `GET /api/v1/sales/vin-reservations`; tạo mới dùng `POST` với Lead, báo giá đã duyệt, VIN và `STOCK_HOLD`. Hủy dùng `POST .../{id}/cancel`; gia hạn 60 phút dùng `POST .../{id}/extend` và chỉ dành cho trưởng phòng.
- FE tải xe/VIN từ `GET /api/v1/sales/vin-reservations/inventory` để Sale chọn VIN thực; backend trả trạng thái khả dụng, phiên bản và màu xe. Khi tạo phiếu, backend vẫn kiểm tra báo giá, Lead, trạng thái xe, trùng VIN và hợp đồng hiện có. Hỗ trợ giữ xe có sẵn (`STOCK_HOLD`) và xe đang về (`PRE_ORDER_INCOMING`).
- Xác nhận tiền cọc không nằm trong thao tác tạo phiếu giữ VIN; UI chỉ thể hiện trạng thái chờ cọc và không giả lập xác nhận thanh toán.

## Luồng tạo hợp đồng trên FE

1. Mở Kinh doanh → Hợp đồng mua bán → Tạo hợp đồng (`/staff/sales/contracts/new`).
2. Chọn khách hàng. Danh sách chỉ gồm khách có Lead đủ điều kiện và ít nhất một báo giá đã duyệt còn hạn cùng VIN đang giữ hợp lệ.
3. Chọn báo giá của khách đó, sau đó chọn xe/VIN đang giữ cho báo giá. Xe và giá hợp đồng được xác định từ báo giá và phiếu giữ; không chọn VIN bất kỳ từ kho.
4. Kiểm tra thông tin bên mua lấy từ CRM. Có thể cập nhật các trường CRM đang được API hỗ trợ.
5. Kiểm tra giá và chiết khấu lấy từ báo giá; phí đăng ký xe được thể hiện riêng, không cộng vào tổng hợp đồng.
6. Hoàn thiện/đối chiếu 7 nhóm trên giao diện:
   - Thông tin hợp đồng và nguồn báo giá/VIN.
   - Bên mua.
   - Bên bán.
   - Thông tin xe.
   - Giá bán và giá trị hợp đồng.
   - Thanh toán và giao xe.
   - Điều khoản và ký kết.
7. Tạo hợp đồng nháp. Backend kiểm tra lại báo giá, VIN và tạo hợp đồng; Sale tiếp tục gửi hợp đồng cho quản lý theo quy trình duyệt hiện có.

## Phạm vi lưu dữ liệu hiện tại

Đây là phần mở rộng giao diện FE. API tạo hợp đồng hiện chỉ lưu báo giá/VIN và phương thức thanh toán; các trường bổ sung về loại khách doanh nghiệp, thông tin pháp lý, bên bán, chi tiết VIN, lịch thanh toán, giao xe và ký kết chưa được lưu. Form hiển thị cảnh báo để không nhầm dữ liệu nhập trên màn hình với hồ sơ hợp đồng chính thức.

Các thông tin kỹ thuật xe chỉ được điền từ danh mục hoặc hồ sơ VIN. Thông tin pháp nhân đại lý và điều khoản phải lấy từ cấu hình/mẫu được phê duyệt; không tự nhập dữ liệu giả hoặc dùng bản xem trước làm hợp đồng pháp lý.

## Chạy giao diện mới

### Chạy Vite để phát triển

Từ thư mục dự án:

```powershell
Set-Location .\frontend
npm run dev:staff
```

Mở URL Vite in ra trong terminal. Staff Portal mặc định thử cổng `5174`; nếu cổng đang bận, Vite có thể tự chọn cổng khác.

### Chạy qua Docker/Nginx

Docker build Staff Portal thành bundle tĩnh, không mount thư mục source. Sau khi thay đổi FE, cần build lại và thay container:

```powershell
docker compose -f .\devops\docker\docker-compose.yml --profile frontend up -d --build --no-deps staff-portal
```

Sau khi cập nhật, tải lại trang bằng `Ctrl+F5` để bỏ qua cache trình duyệt. Nếu vẫn thấy giao diện cũ, kiểm tra URL/cổng đang mở và xác nhận container `mekong-staff-portal` đã được tạo lại.

Staff Portal Nginx gửi `no-cache` cho trang SPA và chỉ bật cache dài hạn cho asset có tên hash, tránh dùng lại `index.html` cũ sau khi deploy bundle mới.

## Nhật ký thay đổi

- 18/12/2026: Mở rộng trang tạo hợp đồng thành 7 nhóm thông tin; build Staff Portal, lint và kiểm thử dịch vụ hợp đồng thành công.
- 18/12/2026: Đổi thứ tự chọn thành khách hàng → báo giá đã duyệt của khách → VIN đang giữ; điều kiện kiểm tra báo giá, Lead và VIN vẫn giữ nguyên.
- 18/12/2026: Xác định cổng `5174` đang chạy bằng container Docker dùng bundle tĩnh cũ; rebuild/recreate `mekong-staff-portal`, đặt header chống cache cho SPA entry và xác nhận route tạo hợp đồng trả HTTP 200 với bundle mới.
- 18/12/2026: Nối `/staff/sales/approvals` và `/staff/sales/vin-holds` với Sales API; thay dữ liệu mock bằng danh sách thật, thêm duyệt/từ chối báo giá và tạo/hủy/gia hạn phiếu VIN theo quyền. Trang giữ VIN tải tồn kho thật để Sale chọn VIN và loại giữ phù hợp. Build/lint Staff Portal và test liên quan đạt; rebuild container và xác nhận `localhost:5174` trả HTTP 200, container healthy.
