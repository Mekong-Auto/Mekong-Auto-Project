# Workshop BE — Đặt lịch & Tiếp nhận: việc cần làm (2026-12-09)

Phạm vi: đặt lịch hẹn (customer + staff) và tiếp nhận xe. **Chỉ liệt kê việc còn thiếu.** Các mục đã đạt (BE-P3-22, 23, 25–29, 31–35, 38) không nhắc lại — xem [WORKSHOP_BE_TASKS_2026-12-09.md](WORKSHOP_BE_TASKS_2026-12-09.md). Base path `/api/v1/services`.

## 1. Khách chưa có hồ sơ (nền cho cả đặt lịch và tiếp nhận)

### BE-P3-41 — Tạo khách tại quầy
- `POST /customers/counter` (xử lý ở identity-service — đã chốt 62 mục 10 file 09/12).
- Quyền: `SERVICE_ADVISOR`, `FOREMAN_QC`.
- Body: `{ "fullName": "≤100 ký tự", "phone": "SĐT", "email": "tuỳ chọn" }`.
- Chuẩn hoá `phone`: bỏ khoảng trắng, `+84` → `0`, đúng 10 số bắt đầu bằng `0`.
- Response `201`: `{ "customerId": uuid, "fullName", "phone", "hasPortalAccount": false, "created": true }`.
- SĐT đã có hồ sơ: idempotent `200` cùng shape, `created: false` (không 409 — xem file 09/12 mục 10).
- Lỗi: `400 INVALID_PHONE`.

### BE-P3-42 — Tra khách cho quầy
- `GET /customers?phone=|name=&page=1&size=20`; quyền như BE-P3-41.
- `size` ≤ 20; thiếu cả `phone` và `name` → `400 CUSTOMER_SEARCH_REQUIRED`.
- Response: `{ "data": [{ "customerId", "fullName", "phone", "hasPortalAccount", "lastVisitAt"? }], "meta": { "total" } }`; không kết quả → `200` với `data: []`.

### BE-P3-43 — Walk-in nhận khách mới (gộp yêu cầu cũ BE-P3-24/36)
- **Chốt hướng B**: không sửa BE — FE gọi BE-P3-41 rồi `POST /receptions/walk-in` như hiện tại. Không làm hướng A.

## 2. Đặt lịch hẹn

### BE-P3-39 — Trường `requestMode` chính thức (customer + staff)
- `AppointmentCreateRequest` thêm `requestMode`: `INSPECTION | REPAIR_ON_REQUEST` (đã chốt tên).
- Bắt buộc khi `serviceType = GENERAL_REPAIR`; sai/không hợp lệ → `400 INVALID_REQUEST_MODE`.
- `REPAIR_ON_REQUEST` bắt buộc `note` (hạng mục khách yêu cầu) → `400 REQUEST_NOTE_REQUIRED`.
- DTO lịch hẹn trả `requestMode`; danh sách staff không đổi (FE lọc client-side).
- Check-in từ lịch (`POST /job-cards/from-appointment/{id}`) và tạo item tiếp nhận: đọc `requestMode` thay heuristic `note`; `INSPECTION` → item `CUSTOMER_INSPECTION`; ngừng parse tiền tố `[Chỉ kiểm tra]`.
- Phí kiểm tra: dùng hạ tầng giá theo model sẵn có qua `service_operations` mã `INSPECTION_FEE` (không thêm bảng mới); báo giá `INSPECTION` lấy dòng này.
- Backfill lịch cũ từ tiền tố `note` ngay trong migration (đã chốt): map `[Chỉ kiểm tra]` → `INSPECTION`, `[Sửa chữa theo yêu cầu]` → `REPAIR_ON_REQUEST`; giữ heuristic đọc `note` song song 1 phase phát hành rồi bỏ.

### BE-P3-46 — Đặt lịch cho xe chưa có hồ sơ (staff đặt hộ)
- Khi actor là `SERVICE_ADVISOR`/`FOREMAN_QC`, `customerId` hợp lệ nhưng `vin` chưa có trong `customer_vehicles`: cho phép tạo hồ sơ xe + lịch hẹn trong cùng transaction.
- Body bổ sung bắt buộc trong trường hợp này: `licensePlate`, `modelCode` (thuộc `VehicleModelCodes.SUPPORTED`), tuỳ chọn `brand/model/currentMileage`.
- VIN đã tồn tại: giữ rule cũ — phải thuộc `customerId` (`404 VEHICLE_NOT_FOUND` nếu khác chủ).
- Lỗi: thiếu `licensePlate`/`modelCode` → `400 VEHICLE_INFO_REQUIRED`; model ngoài danh mục → `422 UNSUPPORTED_VEHICLE_MODEL`.
- Chỉ áp cho staff; role `CUSTOMER` không được tạo xe qua đặt lịch.

### BE-P3-37 — Hạng mục REPAIR/DIAGNOSTIC khi đặt lịch (đã chốt)
- `resolveItems` nhận thêm loại `REPAIR`, `DIAGNOSTIC` (hiện chỉ `MAINTENANCE_PACKAGE`/`OPERATION`).
- `DIAGNOSTIC` (kiểm tra/chẩn đoán chuyên sâu): có phí cố định theo model qua `INSPECTION_FEE`; không bắt `note`.
- `REPAIR` (sửa theo yêu cầu khách): không có giá cố định khi đặt lịch — giá chốt ở báo giá sau tiếp nhận; bắt buộc `note` mô tả hạng mục.
- Cả hai chiếm 1 slot capacity như `OPERATION`.
- VIN vẫn **bắt buộc** khi đặt lịch; xe chưa có hồ sơ thì staff dùng BE-P3-46, khách đi walk-in.

### BE-P3-30 — Trả ngưỡng thời gian trong DTO lịch hẹn
- Thêm `noShowGraceMinutes` và `arrivalToleranceMinutes` (số phút, int) vào DTO lịch hẹn để FE bỏ hard-code 15 phút; field thiếu thì FE giữ 15.

## 3. Tiếp nhận xe

- **Walk-in khách mới**: theo BE-P3-43 (mục 1.3).
- **Check-in từ lịch**: theo BE-P3-39 (mục 2.1) — item `CUSTOMER_INSPECTION` sinh từ `requestMode`, không parse `note`.
- Không còn open item khác; 22/23/25/32/33/34/35 đã đạt.

## 4. Liên quan (không thuộc phạm vi file này)

- BE-P3-44 audit duyệt báo giá tại quầy (`approvedBy`, `approvalChannel`, `approvedAt`) — ở mục 10 file 09/12.

## 5. Đã chốt (thay cho câu hỏi 67–70)

- **67**: `requestMode` = `INSPECTION | REPAIR_ON_REQUEST`, bắt buộc với mọi `GENERAL_REPAIR`; `INSPECTION` có phí theo model qua `service_operations` mã `INSPECTION_FEE`.
- **68**: Có backfill từ tiền tố `note` trong migration; giữ heuristic đọc `note` song song 1 phase phát hành rồi bỏ.
- **69**: `DIAGNOSTIC` có phí cố định theo model, không bắt `note`; `REPAIR` không có giá cố định khi đặt lịch (chốt ở báo giá), bắt buộc `note`; cả hai chiếm 1 slot; VIN vẫn bắt buộc (xe mới → BE-P3-46 cho staff, khách đi walk-in).
- **70**: `noShowGraceMinutes`, `arrivalToleranceMinutes`, đơn vị **phút** (int); thiếu field FE giữ 15.
