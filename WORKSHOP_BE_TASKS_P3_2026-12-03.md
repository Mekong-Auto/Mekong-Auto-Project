# Workshop BE — P3 Bảng giá dịch vụ & nguồn phụ tùng (2026-12-03)

Tài liệu mới cho phase **P3** (Bảng giá dịch vụ phía Customer + quy trình báo giá theo bảng giá), thay cho `WORKSHOP_BE_TASKS_P2_2026-12-01.md` (đã đóng phần lớn P2).
Bối cảnh: FE đã dựng trang bảng giá customer đọc trực tiếp API hiện có — không cần BE thêm endpoint mới cho luồng cơ bản.

## Bối cảnh FE (đã làm 2026-12-03)

- Trang mới `/customer/service-prices` (public layout): link "Xem bảng giá dịch vụ" trong trang Đặt lịch.
- Dữ liệu lấy trực tiếp: `GET /api/v1/services/maintenance-packages?model=<CODE>` và `GET /api/v1/services/service-operations?model=<CODE>`; đổi model → refetch; đổi giá trong DB là trang tự cập nhật.
- Nút **In / Tải PDF** dùng print stylesheet của trình duyệt (logo Mekong, A4), ẩn navbar/footer khi in.
- Hiển thị: bảng giá công theo nhóm hạng mục (giờ công × đơn giá), 4 gói bảo dưỡng theo mốc km kèm hạng mục + giá, ghi chú giá tham khảo/chưa gồm VAT.
- Smoke 2026-12-03: tài khoản `customer` gọi cả 2 API trả 200; COROLLA-CROSS và HILUX-REVO ra số liệu khác nhau đúng theo model; console không lỗi; build + type-check pass.

## Việc BE cần làm

### BE-P3-01 — Công khai 2 API đọc bảng giá (chặn production)

- Hiện `SecurityConfig` để `GET /maintenance-packages` và `GET /service-operations` là `.authenticated()`. Dev proxy của Customer Portal tự gắn Basic `customer:password` nên che mất vấn đề; khách chưa đăng nhập qua gateway sẽ bị 401.
- **Đề nghị:** `permitAll` cho 2 GET này, hoặc tạo endpoint read-only công khai `GET /api/v1/services/price-list?model=` (khuyến nghị: endpoint riêng, chỉ trả field cần cho bảng giá).
- Nếu chọn permitAll: giữ nguyên shape hiện tại, FE không phải đổi.

### BE-P3-02 — Trả phụ tùng của gói bảo dưỡng theo model

- DB đã có `maintenance_package_model_parts` (3 model × 4 gói × 3 phụ tùng = 36 dòng) nhưng **không có API/entity đọc bảng này**.
- **Đề nghị:** thêm `parts[]` vào response `GET /maintenance-packages?model=`: `partNumber, partName, quantity, unitPrice (snapshot), fitmentVerified`.
- FE sẽ hiển thị khối "Phụ tùng trong gói" — hiện chỉ có tên hạng mục nên khách chưa thấy phụ tùng nào được thay.

### BE-P3-03 — Chốt VAT và ý nghĩa giá

- `maintenance_package_model_prices.estimated_cost = labor_cost + parts_cost` (migration 020), không có thuế. FE đang ghi "chưa gồm VAT".
- **Cần xác nhận:** giá bảng này là giá trước VAT đúng không; nếu BE muốn hiển thị giá đã gồm VAT thì phải đổi cách tính hoặc trả thêm field (vd `vatIncluded`).

### BE-P3-04 — Model chưa có giá gói

- Chỉ 3 model có `maintenance_package_model_prices`: `COROLLA-CROSS`, `COROLLA-ALTIS`, `HILUX-REVO`. `VIOS` có 1 thao tác riêng nhưng không có giá gói; gọi `?model=VIOS` sẽ trả giá mặc định (không đúng theo xe).
- FE hiện chỉ mở 3 tab model. Nếu muốn mở thêm dòng xe, cần seed giá gói cho model đó trước.

### BE-P3-05 — Lệch nguồn dữ liệu phụ tùng của Job Card (BE báo 2026-12-03)

- Ghi nhận: reserve ghi vào `part_reservations` / `part_reservation_items`, nhưng API chi tiết phụ tùng Job Card (parts-service) đọc `job_card_parts` — bảng này đang trống → API trả rỗng.
- Đã đối chiếu code: `parts-service` map `@Table(name = "job_card_parts")` (`JobCardPart.java`), không có chỗ ghi vào bảng này khi reserve.
- **Cần chốt nguồn đọc:** đề nghị API đọc từ `part_reservation_items` (nguồn thật của giữ chỗ), rồi FE hiển thị được phụ tùng đã giữ cho Job Card. Việc này ảnh hưởng màn chi tiết Job Card của Staff, không ảnh hưởng trang bảng giá.

## Việc FE còn lại (không chặn BE)

- Staff composer: chuyển sang chọn thao tác/gói từ `service-operations` / `maintenance-packages` (autofill giờ công, đơn giá), bỏ nhập giá tay vì BE đã repricing theo Parts catalog (P2-FE-8).
- Trang giá: thêm khối phụ tùng trong gói khi có BE-P3-02; thêm tab model khi có BE-P3-04.

## Câu hỏi BE cần trả lời

1. Chọn `permitAll` cho 2 endpoint hiện có hay tạo endpoint public mới? (ảnh hưởng FE có phải đổi URL không)
2. Giá gói đã gồm VAT chưa? Trả field `vatIncluded` hay FE tự ghi chú?
3. Có trả `parts[]` trong gói bảo dưỡng trong đợt này không? (FE đã sẵn khối hiển thị)
4. Nguồn đọc phụ tùng Job Card chốt là `part_reservation_items` đúng không, và ai sửa (Parts BE hay Workshop BE)?
