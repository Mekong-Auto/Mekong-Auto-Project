# Workshop — Việc BE cần làm (theo từng P)

> File dùng chung cho toàn bộ các đợt P0 → P7 của Staff Portal.
> Quy ước: mỗi khi hoàn thành một P ở FE, bổ sung một mục mới vào cuối file; không sửa các mục đã bàn giao trừ khi có quyết định mới.
> Nguồn đối chiếu: [WORKSHOP_STAFF_PORTAL_PLAN_2026-12-01.md](WORKSHOP_STAFF_PORTAL_PLAN_2026-12-01.md) · FE đã triển khai lớp API tại `frontend/packages/api-client/src/staff-workshop.ts`.
> Cập nhật gần nhất: 2026-12-01.

## Trạng thái tổng hợp

| P | Nội dung | Trạng thái FE | Việc BE còn mở |
|---|---|---|---|
| P0 | Nền tảng API Staff | Hoàn thành 2026-12-01 | BE-P0-01, BE-P0-02, BE-P0-04 (BE-P0-03 hoãn) |
| P1 | Lịch hẹn + Tiếp nhận | Hoàn thành FE 2026-12-01 (P1-1→P1-3, P1-5) | BE-P1-01 → BE-P1-07 |

---

## P0 — Nền tảng API Staff (hoàn thành FE 2026-12-01)

### BE-P0-01 — Map role `WARRANTY_SPECIALIST` và mở quyền URL (chặn P5/P6)

**Hiện trạng:** `backend/workshop-service/.../config/SecurityConfig.java` chỉ khai báo `SERVICE_ADVISOR`, `FOREMAN_QC`, `TECHNICIAN`, `CUSTOMER`; không có rule nào cho `WARRANTY_SPECIALIST`. Do `.anyRequest().authenticated()` cộng không có rule khớp, mọi API warranty/recall sẽ trả **403** cho chuyên viên bảo hành.

**Cần làm:**

1. identity-service: thêm role `WARRANTY_SPECIALIST` vào enum/bảng role, seed tài khoản demo, cấp permission tương ứng (`WARRANTY_VIEW/MANAGE`, `RECALL_VIEW/MANAGE`, `JOB_CARD_VIEW`, `VIN_VIEW`) và trả role trong token/login.
2. workshop-service `SecurityConfig`: bổ sung role vào các matcher sau:

| Method + URL | Role hiện tại | Cần thêm |
|---|---|---|
| `GET/POST /api/v1/services/warranty-claims`, `GET .../mine`, `PATCH .../{id}/status` | USER, CUSTOMER, SERVICE_ADVISOR | `WARRANTY_SPECIALIST` |
| `GET /api/v1/services/recalls/campaigns`, `GET .../{id}/affected-vehicles` | SERVICE_ADVISOR, FOREMAN_QC | `WARRANTY_SPECIALIST` |
| `POST /api/v1/services/recalls/campaigns`, `POST .../{id}/invite` | SERVICE_ADVISOR, FOREMAN_QC | `WARRANTY_SPECIALIST` |
| `GET /api/v1/services/job-cards`, `GET /api/v1/services/job-cards/{id}` | CUSTOMER, SERVICE_ADVISOR, TECHNICIAN, FOREMAN_QC | `WARRANTY_SPECIALIST` (để mở Job Card từ hồ sơ bảo hành) |
| `GET /api/v1/services/vehicles/{vin}` | CUSTOMER, SERVICE_ADVISOR, FOREMAN_QC, TECHNICIAN | `WARRANTY_SPECIALIST` (đối chiếu xe khi lập claim) |
| `GET /api/v1/services/recalls/check/{vin}` | CUSTOMER, SERVICE_ADVISOR, FOREMAN_QC | `WARRANTY_SPECIALIST` |

3. Thêm user Basic demo `warranty:password` với `ROLE_WARRANTY_SPECIALIST` trong `SecurityConfig#userDetailsService` để FE test local bằng `WORKSHOP_STAFF_BASIC_AUTH=warranty:password`.
4. Trả body 403 thống nhất `{status, code, message, timestamp}` (hiện Spring Security trả body mặc định, FE chỉ đọc được HTTP status).

**FE đang dùng:** dev proxy staff gắn Basic `advisor:password` (biến `WORKSHOP_STAFF_BASIC_AUTH`); production sẽ chuyển sang JWT — cần BE xác nhận tên claim role/permission khi có.

### BE-P0-02 — Bổ sung `code` cho lỗi nghiệp vụ (chặn P0-4)

FE đã có bảng map mã lỗi tại `frontend/packages/api-client/src/workshop-errors.ts` (dựa trên `ApiError.code`). Nhiều nhánh hiện dùng `ResponseStatusException` nên `code = null`, FE chỉ còn câu fallback chung.

**Cần chuyển sang `BusinessException(status, code, message)`** (hoặc trả `code` tương đương) cho các nhánh sau:

| File/dòng | Hiện tại | Đề xuất code |
|---|---|---|
| `AppointmentService` 52/56/60/63 | 400 thiếu customer, ngày quá khứ, sai serviceType, thiếu VIN | `CUSTOMER_ID_REQUIRED`, `APPOINTMENT_PAST_DATE`, `INVALID_SERVICE_TYPE`, `VIN_REQUIRED` |
| `AppointmentService` 117/131/133/141 | 404/400 lịch hẹn | `APPOINTMENT_NOT_FOUND`, `APPOINTMENT_INVALID_STATE`, `APPOINTMENT_CANCELLED` |
| `AppointmentService` 149/152/155/161 | 400 VIN sai/không có | `VIN_REQUIRED`, `INVALID_VIN_FORMAT`, `VEHICLE_NOT_FOUND` |
| `WarrantyClaimService#validateWarranty` | 422 hết hạn bảo hành | `WARRANTY_EXPIRED` |
| `WarrantyClaimService#create` | 400 VIN sai định dạng | `INVALID_VIN_FORMAT` |
| `JobCardService` 185/190/195/202, 252/261/295/376 | 400/409 chuyển trạng thái, QC, checkout, handover | `JOB_CARD_INVALID_STATE`, `QC_NOT_PASSED`, `QUOTATION_NOT_APPROVED`, `PAYMENT_NOT_CONFIRMED` |
| `ServiceQuotationService` 132/173/188/209/231/239 | 400 thiếu/sai danh sách phụ tùng | `QUOTATION_PARTS_REQUIRED`, `QUOTATION_PARTS_INVALID` |

Giữ nguyên các mã đã có: `SLOT_FULL`, `WORKSHOP_NOT_READY`, `QUOTATION_INVALID_STATE`, `PARTS_UNAVAILABLE`, `PARTS_RESERVATION_CONFLICT`, `RESERVATION_VERSION_CONFLICT`, `APPROVAL_ROLLBACK`, `VEHICLE_NOT_FOUND`, `JOB_CARD_CANCELLED`, `CSAT_ALREADY_EXISTS`.

### BE-P0-03 — Chốt cơ chế xác thực staff — **HOÃN (Lead/Infra)**

**Quyết định 2026-12-01:** ưu tiên hoàn thiện chức năng và phân quyền giữa các vai trò trước. Gateway/JWT thật để sau, trước buổi demo tích hợp/UAT.

- Dev tiếp tục dùng Vite proxy `/api/staff-workshop` + Basic Auth demo (biến `WORKSHOP_STAFF_BASIC_AUTH`), không chặn P1–P6.
- Việc còn lại của workshop-service (không phải gateway): thêm user Basic demo theo role, gồm `warranty:password` → `ROLE_WARRANTY_SPECIALIST` (thuộc BE-P0-01).
- Khi mở lại mục này, Lead/Infra cần chốt: route gateway cho `/api/v1/services/**`, phát/validate JWT, tên claim role/permission, hành vi 401/403. FE chỉ đổi đích proxy và gắn header, không sửa trang.

### BE-P0-04 — Xác nhận dữ liệu trả về cho màn Staff (chặn P1-1/P5-1/P6-1)

Các API đọc hiện trả entity/DTO **chưa đủ trường hiển thị** cho bảng Staff. Cần xác nhận hoặc bổ sung:

| API | Thiếu so với UI | Dùng ở |
|---|---|---|
| `GET /appointments` | tên khách, số điện thoại, model xe (entity chỉ có `customerId`, `licensePlate`, `vin`) | Lịch hẹn (P1) |
| `GET /warranty-claims` | `customerName` có nhưng không có plate/model; không có `oemRef`, `approvedAmount`, `paidAt`, `jobCardId` | Hồ sơ bảo hành (P5) |
| `GET /recalls/campaigns` | đủ field campaign; VIN list thiếu plate/customer/model/soldAt | Triệu hồi (P6) |
| `GET /maintenance-reminders` | thiếu thông tin khách/plate để gọi nhắc | Bảo dưỡng (P3) |

Đề xuất: BE trả DTO tổng hợp (join customer_vehicles) thay vì entity thô, hoặc bổ sung endpoint tra cứu xe để FE tự ghép. Chốt hướng nào trước khi FE bỏ mock.

### Nghiệm thu P0

- [ ] `warranty:password` gọi được `GET /warranty-claims` và `GET /recalls/campaigns` (không 403).
- [ ] `GET /appointments` với `advisor:password` trả 200 và có `code` trong body lỗi khi gửi ngày quá khứ.
- [ ] Body lỗi 4xx luôn có `status`, `code`, `message`, `timestamp`.
- [ ] Trả lời BE-P0-04 bằng văn bản để FE chốt hợp đồng P1.

---

## P1 — Lịch hẹn (hoàn thành FE 2026-12-01)

FE đã nối dữ liệu thật: danh sách lọc client-side, đặt lịch hộ (POST), hủy lịch (PATCH status). E2E Playwright đã tạo → mở drawer → hủy thành công, dòng test đã xóa khỏi DB.

### BE-P1-01 — Trả đủ thông tin khách + xe trong `GET /appointments` (chặn hiển thị đúng)

Trùng phạm vi BE-P0-04, nay chốt theo UI: mỗi dòng cần thêm `customerName`, `customerPhone`, `vehicleModel` (hoặc `brand + model`), giữ `licensePlate`. Hiện FE in "Khách aaaaaaaa" + "BE chưa trả tên khách". Nếu BE chọn hướng "endpoint tra cứu riêng" thì ghi rõ hợp đồng để FE ghép.

### BE-P1-02 — Tra cứu khách để lấy `customerId` khi đặt lịch hộ (chặn luồng tạo)

`POST /appointments` bắt buộc `customerId`, nhưng FE không có API tìm khách. Hiện UI yêu cầu nhân viên dán UUID thủ công (lấy từ drawer một lịch cũ) — không dùng được cho khách mới.

Đề xuất (chọn 1):
- `GET /vehicles/{vin}` trả thêm `customerId` + tên khách; hoặc
- `GET /customers?search={sdt|ten|vin}` trả `{id, name, phone, vinList}`.

Ưu tiên hướng 1 vì FE đã gọi `GET /vehicles/{vin}` để hiển thị dòng xe.

### BE-P1-03 — API đổi giờ hẹn (chặn nút "Đổi lịch")

`PATCH /appointments/{id}/status` chỉ nhận `RESCHEDULED|CANCELLED` và không nhận thời gian mới, nên FE đang disable nút "Đổi lịch (chờ BE)" kèm tooltip. Cần một trong hai:
- `PATCH /appointments/{id}/status?status=RESCHEDULED` nhận thêm body `{appointmentDate}`; hoặc
- `PUT /appointments/{id}/schedule` với `{appointmentDate}` (đổi giờ, giữ nguyên status nếu đang BOOKED).

Cần chốt quy tắc: giữ `appointmentCode`, kiểm slot/capacity như tạo mới, trả 409 `SLOT_FULL` khi trùng.

### BE-P1-04 — Chốt trạng thái `ARRIVED` (FE đã bỏ khỏi UI)

DB constraint cho phép `ARRIVED` và dữ liệu seed có dòng `ARRIVED`, nhưng API không có đường chuyển sang trạng thái này (PATCH chỉ nhận RESCHEDULED/CANCELLED). FE đã bỏ khỏi bộ lọc/nút thao tác và hiển thị read-only.

Cần chốt: khách đến thì cập nhật qua appointment-status hay chỉ qua luồng tiếp nhận Job Card (P2)? Nếu qua appointment, mở `ARRIVED` trong PATCH kèm điều kiện thời gian.

### BE-P1-05 — Tạo Job Card từ lịch hẹn (FE đã xong 2026-12-01, BE còn 6 điểm)

FE đã nối `POST /job-cards/from-appointment/{appointmentId}` (E2E 201 → `INTAKE`). Màn **Tiếp nhận xe** liệt kê lịch `BOOKED/RESCHEDULED/ARRIVED`, thu 5 trường bắt buộc và gọi endpoint có sẵn. Các điểm BE cần bổ sung/chốt:

1. **Chống tạo trùng:** bảng `job_cards` không có `appointment_id` nên BE không biết lịch đã được tiếp nhận; gọi lại tạo thêm Job Card. Đề xuất thêm cột `appointment_id` (unique, nullable) + idempotent: nếu đã có thì trả Job Card cũ kèm mã lỗi `APPOINTMENT_ALREADY_INTAKEN` (409) hoặc 200.
2. **Đổi trạng thái lịch hẹn:** sau khi tạo Job Card, appointment vẫn `BOOKED` → khách vẫn thấy "đã đặt" và lịch tiếp tục chiếm slot. Cần chốt cùng P1-04 (`ARRIVED` + `checked_in_at` hoặc `CONVERTED`).
3. **Service type:** FE map `RECALL → RECALL_SERVICE` vì enum `job_cards` khác `appointments`. BE nên tự suy ra từ appointment và bỏ qua/validate `serviceType` client gửi.
4. **Advisor/foreman:** DB bắt buộc `service_advisor_id`, `foreman_id` nhưng hiện lấy từ body (FE đang dùng UUID seed `bbbb…/cccc…`). Khi có JWT, BE nên lấy advisor từ token và validate foreman thuộc xưởng.
5. **Fuel level:** cột `varchar(16)` không có CHECK; FE đang dùng bộ `FULL | THREE_QUARTER | HALF | QUARTER | EMPTY`. Đề nghị BE chốt enum để tránh dữ liệu tự do.
6. **Ảnh/checklist hiện trạng:** `intake_images` có cột nhưng chưa có endpoint upload; checklist hiện trạng chưa lưu. Cần endpoint upload (như P5-3) và field checklist nếu muốn giữ.

Ngoài ra `createFromAppointment` ném 404 không có `code`; thuộc BE-P0-02 (`APPOINTMENT_NOT_FOUND`).

### BE-P1-06 — Ghi chú vận hành proxy/CORS

workshop-service trả `Invalid CORS request` cho POST/PATCH khi request có header `Origin` (dev proxy Vite gắn Origin của `localhost:5176`). FE đã xử lý bằng cách bỏ header `Origin` trong proxy dev. Khi chuyển sang gateway/JWT thật, cần cấu hình CORS hoặc dùng same-origin qua gateway — BE/Infra xác nhận trước demo.

### BE-P1-07 — API lịch lái thử cho Customer Portal (tab "Lịch lái thử" trong Lịch hẹn của tôi)

Customer Portal (2026-12-01) đã thêm tab lọc **Tất cả / Lịch dịch vụ / Lịch lái thử** cho trang "Lịch hẹn của tôi". Tab "Lịch dịch vụ" chạy thật bằng `GET /api/v1/services/appointments/mine`; tab "Lịch lái thử" hiện chỉ hiển thị empty state vì:

1. `createTestDrive` ở FE vẫn là mock (`TODO(api): POST /api/v1/sales/test-drives`) — đăng ký lái thử không được lưu ở đâu cả.
2. Không có endpoint trả danh sách lịch lái thử của tài khoản đang đăng nhập.

**Cần làm (sales-service):**

- `POST /api/v1/sales/test-drives`: nhận `modelCode`, `trimId`, `date`, `timeSlot`, `location`, `note`; gắn `customerId` từ token, trả `id`, `code`, `scheduledFor`, `status`.
- `GET /api/v1/sales/test-drives/mine`: trả mảng lịch lái thử của tài khoản, trường tối thiểu `{id, modelCode, modelName, scheduledFor (ISO-8601 có offset), timeSlot, location, status}` để FE vẽ chấm màu trên lịch tháng như lịch dịch vụ.
- Chốt enum `status` (đề xuất `PENDING | CONFIRMED | COMPLETED | CANCELLED`) và quy tắc huỷ (`PATCH .../cancel`) nếu cho phép khách tự huỷ.

**FE đang chờ:** `frontend/apps/customer-portal/src/pages/MyBookingsPage.tsx` — hằng `NO_TEST_DRIVES` là điểm ghép dữ liệu khi API có.

### Nghiệm thu P1

- [ ] `GET /appointments` trả `customerName`, `customerPhone`, `vehicleModel` cho mọi dòng.
- [ ] `GET /vehicles/{vin}` (hoặc API tra cứu khách) trả `customerId` để đặt lịch hộ không cần dán UUID.
- [ ] Đổi giờ hẹn lưu được thời gian mới, kiểm slot, giữ mã lịch; FE mở nút "Đổi lịch".
- [ ] Chốt và trả lời cơ chế `ARRIVED` bằng văn bản.
- [ ] `POST /job-cards/from-appointment/{id}` có `appointment_id` + idempotent/409 (không tạo trùng).
- [ ] BE tự suy ra `serviceType` và `serviceAdvisorId` từ appointment/token, không tin body.
- [ ] Chốt bộ giá trị `fuel_level` và endpoint upload ảnh hiện trạng.
- [ ] `POST /sales/test-drives` lưu được và `GET /sales/test-drives/mine` trả lịch lái thử để tab "Lịch lái thử" có dữ liệu (BE-P1-07).
