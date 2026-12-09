# Workshop Service

> **Tài liệu kỹ thuật, API và hướng dẫn kiểm thử QA**

`workshop-service` quản lý quy trình dịch vụ tại xưởng, từ đặt hẹn và tiếp nhận xe đến sửa chữa, kiểm tra chất lượng, báo giá và hỗ trợ Checkout.

## Thông tin module

| Mục | Thông tin |
| --- | --- |
| Người thực hiện | Bình (SV04) |
| Nhánh Git | `feature/workshop-service` |
| Cổng | `8084` |
| Công nghệ | Java 21, Spring Boot 3.5.16, PostgreSQL 17 |
| Database | `mekong_workshop` |
| Môi trường phát triển | Docker Compose, PostgreSQL, Mockoon |
| CORS local | Cấu hình qua `workshop.cors.allowed-origins` / `WORKSHOP_CORS_ALLOWED_ORIGINS`; mặc định xem danh sách đầy đủ trong `application.yml` |
| Cập nhật tài liệu | 2026-12-08 |

| Múi giờ (Timezone) | `Asia/Ho_Chi_Minh` cho API. `ApiError.timestamp` và `WarrantyClaim.claimDate` trả ISO-8601 kèm offset `+07:00`; các trường `LocalDateTime` khác tiếp tục serialize theo giờ Việt Nam. |

### Kết quả kiểm chứng runtime/container gần nhất (2026-12-01)

| Kiểm tra | Kết quả |
| --- | --- |
| `mvn -f backend/pom.xml -pl workshop-service -am test` | PASS: 141 tests, 0 failures, 0 errors, 0 skipped |
| `docker compose -f devops/docker/docker-compose.yml config --quiet` | PASS |
| `git diff --check` | PASS |
| Dashboard revenue SQL trên PostgreSQL 17 | PASS: prepared/execute với cả hai bounds `NULL` và chỉ `from` có giá trị |
| Database Workshop đang dùng để QA | 50 VIN mẫu duy nhất, 3.000 Job Card (2.991 `JC-HISTORY-*`), 5.998 task, 1 intake photo |
| MinIO object demo | GET trả `200`, `image/png` |
| Smoke HTTP | Anonymous `/` trả `401`; `service.advisor` gọi `/`, `/service-bays`, `/dashboard/summary` trả `200`; Customer đọc `vehicles/mine`, `warranty-claims/mine`, `maintenance-reminders/mine` và public recall trả `200` |
| Kiểm tra response read-only | `vehicles/mine` trả 50 xe; reminders trả 50 VIN duy nhất, status hợp lệ và `expectedDate` dạng `yyyy-MM-dd`; VIN recall `...00000050` trả `recallFound=true` |
| Trạng thái container Workshop | Healthy; **chưa rebuild/restart sau các thay đổi source gần nhất**, nên smoke HTTP chỉ phản ánh image đang chạy, không chứng minh image đó chứa source hiện tại |

Test Maven là unit test với mock; không thay thế kiểm thử end-to-end Mobile hoặc xác nhận toàn bộ luồng qua HTTP + PostgreSQL trên image mới.

### Cập nhật code và kiểm thử (2026-12-08)

- **Đợt 1 — Reception và nền Job Card (RO01–RO05, RO11; migration 026):** chuẩn hóa catalog/model; lookup/list Reception và lỗi xung đột có details; Reception đã hủy không chặn check-in lại; bắt buộc có hạng mục hợp lệ khi nhận xe và tự thêm mục `DIAGNOSTIC` cho luồng chỉ kiểm tra. `POST /job-cards/from-reception/{receptionId}` chỉ nhận Reception `RECEIVED`, sao chép thông tin nhận xe và các hạng mục chưa bị hủy/từ chối sang JobTask, đồng thời giữ trạng thái duyệt của hạng mục hợp lệ; index ngăn tạo RO mở trùng theo Reception/VIN, request trùng trả conflict thay vì tạo thêm RO. Migration 026 bổ sung các unique index cho Reception/Job Card còn mở, constraint/cột nguồn và duyệt của JobTask, cùng `job_card_change_logs`; đồng thời tính lại `maintenance_packages.estimated_cost` từ giá model.
- **Fix PR #103 gắn với Đợt 1:** `operationCode` chỉ được đặt cho Reception item loại `OPERATION`; item `MAINTENANCE_PACKAGE`, `DIAGNOSTIC`, `REPAIR` và `RECALL` để null. Chuẩn hóa model rỗng trả null; task từ recall có `taskType=RECALL`; `JobTask.updatedAt` được cập nhật theo lifecycle persist/update.
- **Đợt 2 — Job Card và Job Task (RO06–RO12; không thêm migration):** cho phép bổ sung dữ liệu RO qua `PATCH /job-cards/{id}`, ghi audit và đọc qua `/change-logs`; thêm/sửa/duyệt/hủy task, khóa thao tác khi báo giá đã gửi/chờ khách quyết định. Phân công yêu cầu có ít nhất KTV hoặc khoang, Job Card thuộc trạng thái `INTAKE`/`CUSTOMER_APPROVED`/`IN_PROGRESS`, đủ dữ liệu RO và approval `NOT_REQUIRED`/`APPROVED`; kiểm role KTV, bay active, tranh chấp tài nguyên bằng khóa bi quan. Hủy RO trong một transaction đóng task chưa kết thúc, nhả KTV/khoang, đóng quotation hiện hành và ghi status/change logs. Mapper danh sách RO và enrichment task dùng truy vấn batch để giảm N+1.
- **Fix review PR #106:** báo giá không tính task `CANCELLED` hoặc `REJECTED`; cập nhật trạng thái task bị chặn khi Job Card đã khóa/kết thúc hoặc task chưa được duyệt; không cho duyệt task/Job Card đã kết thúc; chuẩn hóa `sourceType` và mặc định trạng thái duyệt cho hạng mục phát sinh. `updateDetails` bị khóa ở `PAYMENT_PENDING`; operation không hợp lệ trả `400 SERVICE_OPERATION_INVALID`.
- **Đợt 3 và ENV-BE-02B:** `NO_SHOW` được phép từ `PENDING_CONFIRMATION` hoặc `CONFIRMED`; ngưỡng chờ no-show và ngưỡng phân loại đến sớm/trễ cấu hình độc lập, mặc định 15 phút. Check-in lưu `earlyMinutes`, `lateMinutes`, `punctualityStatus` ở Appointment và history; response có `arrivedAt` làm alias của `checkedInAt`. Có API batch availability theo ngày; Reception hỗ trợ `CHECKING -> WAITING`; upload ảnh tiếp nhận nhận WebP. CORS đọc `WORKSHOP_CORS_ALLOWED_ORIGINS`, trim từng origin và bỏ phần tử rỗng; mặc định gồm `http://localhost:5173`, `http://localhost:5174`, `http://localhost:5175`, `http://localhost:8081`, `http://127.0.0.1:5173`, `http://127.0.0.1:5174`, `http://127.0.0.1:5175`, `http://localhost:19006`.
- Xác minh unit test ngày 2026-12-08: `mvn -B -ntp -pl workshop-service -am test` — **211 tests, 0 failures, 0 errors, 0 skipped**; `git diff --check` PASS.
- 211 test là kết quả unit/mock, không phải nghiệm thu runtime. Migration `027_workshop_step3_enhancements.sql` chưa được áp dụng/replay trên PostgreSQL trong lượt kiểm chứng này; chưa xác nhận boot `ddl-auto: validate` hay smoke HTTP trên image mới.

## 1. Phạm vi và trạng thái

Các tính năng dưới đây mô tả phạm vi hiện có, không đồng nghĩa mọi luồng đã được tích hợp end-to-end hoặc sẵn sàng production.

### Dữ liệu xe mẫu

VIN được kiểm tra theo độ dài 17 ký tự và phải có trong `customer_vehicles` ở các luồng tạo Job Card. Seed dev hiện có 50 VIN liên tiếp từ `RL4BZ3CDX00000001` đến `RL4BZ3CDX00000050`; kiểm tra DB ngày 2026-12-01 xác nhận 50 VIN duy nhất, đều gắn với customer `11111111-1111-4111-8111-111111111201`. Đây là dữ liệu mẫu Workshop, không phải xác nhận đồng bộ xe bán ra từ Sales.

| Dòng xe | VIN mẫu |
| --- | --- |
| Toyota Vios | `RL4BZ3CDX00000001` |
| Toyota Fortuner | `RL4BZ3CDX00000002` |
| Toyota Hilux | `RL4BZ3CDX00000003` |
| Các xe mẫu còn lại | `RL4BZ3CDX00000004` đến `RL4BZ3CDX00000050` |

### Tính năng hiện có

| Phân hệ | Phạm vi hiện có | Trạng thái |
| --- | --- | --- |
| Appointments | Customer tạo `PENDING_CONFIRMATION`, Advisor tạo `CONFIRMED`; xác nhận, đến xưởng, đổi/hủy và NO_SHOW theo state machine, có duration, kiểm tra giờ hoạt động/ngày nghỉ, capacity, audit và phân loại đúng giờ. | Migration 021 và phần mở rộng 027; không tạo Reception hoặc Job Card tự động |
| Job Cards | Tạo mới luôn ở `INTAKE`, truy vấn, gán nhân sự, ETA `promisedAt`, timeline, hủy và bàn giao sau Checkout. | MVP; status API vẫn có thể đưa `QC_PASSED` sang `PAYMENT_PENDING` mà không kiểm tra báo giá |
| Job Tasks | Tạo task mới ở `PENDING`, state machine, gán KTV/khoang có khóa tài nguyên, lọc task KTV theo danh tính và tính lại tiền công; kiểm tra trạng thái Job Card và phê duyệt trước khi bắt đầu/duyệt task. | MVP |
| Service Quotations | Tạo báo giá, lưu danh mục phụ tùng JSONB, tính chi phí/thuế, gửi, duyệt hoặc từ chối; duy trì `quotationVersion`; không tính tiền công task `CANCELLED`/`REJECTED`. | MVP |
| Parts reservation | Reserve All-or-Nothing khi duyệt báo giá; release reservation trước khi hủy Job Card; versioned replacement khi sửa báo giá đã duyệt. | Client đã tích hợp theo contract; cần Parts Service chạy và expose API tương ứng |
| Parts backorder | Tạo và tra cứu đơn đặt bù theo Job Card khi Parts trả thiếu hàng; hiển thị trạng thái đơn và ngày dự kiến nhận. | Client/API Workshop đã tích hợp; phụ thuộc Backorder API của Parts |
| QC Inspections | Chỉ tạo khi Job Card `QC_PENDING` và mọi task `FINISHED`; inspector lấy từ Authentication; các bước cuối xét lần QC mới nhất. | MVP |
| Warranty Claims | Tạo/cập nhật yêu cầu bảo hành, kiểm tra VIN và thời hạn bảo hành, lưu minh chứng JSONB. | MVP |
| Tra cứu triệu hồi | Tra cứu chiến dịch OEM theo VIN; customer route kiểm tra chủ xe, public route chỉ trả chiến dịch. | Mock OEM |
| Điều phối thông minh | Chặn gán trùng tài nguyên đang bận; xác nhận KTV là nhân sự `TECHNICIAN`; khóa dòng task/personnel/bay trong lúc gán. | MVP |
| Tài nguyên điều phối | Liệt kê Service Bay và Technician kèm trạng thái `AVAILABLE`/`BUSY`/`INACTIVE`. | MVP |
| Checkout | Kiểm tra báo giá duyệt và QC đạt, chuyển sang `PAYMENT_PENDING`, trả Invoice DTO. | MVP; chưa lưu invoice hoặc xác nhận thanh toán |
| Maintenance packages | List theo mốc km và tạo gói; migration 011 seed 5k/10k/20k/40k. | MVP |
| Maintenance reminders | Tính mốc +5.000 km hoặc +6 tháng từ dịch vụ hoàn tất; phân loại `DUE_SOON`/`OVERDUE`/`UPCOMING`. | MVP |
| CSAT | Customer đánh giá một lần sau Job Card `COMPLETED`; staff tra cứu. | MVP |
| Recall campaigns | Quản lý campaign/VIN, affected vehicles, invite; có `remedyType` và `completionStatus`; Job Card mới tự thêm task recall miễn phí. | MVP; chưa gửi email/SMS thật |
| Dashboard | Summary Job Card, bay, doanh thu và CSAT bằng truy vấn tổng hợp DB. | MVP |

### Dữ liệu seed và tài khoản kiểm thử

- Trong môi trường dev, Compose chạy `workshop_personnel_seed.sql`, `workshop_mobile_seed.sql` và `workshop_history_seed.sql`. History seed bổ sung đến tổng cộng 3.000 Job Card, không xóa dữ liệu nếu DB đã vượt ngưỡng; lần kiểm tra hiện tại có 2.991 `JC-HISTORY-*`.
- Mỗi Job Card lịch sử có hai task, quotation `APPROVED` version 4, QC `PASSED` và status history. Seed được thực hiện ngoài production.
- Job Card Mobile `JC-DEMO-VIOS-001` dùng VIN `RL4BZ3CDX00000001`, có ba task mẫu và một metadata intake photo. Compose `minio-init` tạo object demo tương ứng trong bucket `mekong-workshop`.
- Tài khoản local dùng mật khẩu `password`: `service.advisor`, `foreman.qc`, `tech.staff01`, `tech.staff02`, `kh.nguyenvanan`, `kh.bichngoc` và `admin`; UUID/role được liệt kê tại §5.
- **Cần xử lý trước khi nghiệm thu KTV B bằng JWT:** `tech.staff02`/`11111111-1111-4111-8111-111111111112` hiện chỉ có trong seed Workshop và Basic Auth dev, chưa có user tương ứng trong `01_identity.sql`. UUID `11111111-1111-4111-8111-111111111109` trong Identity là `vehicle.wh`/`ROLE_VEHICLE_WAREHOUSE`, không được dùng làm KTV B. KTV A và các vai trò Cố vấn/Quản đốc có UUID Identity khớp seed Workshop.

### API mở rộng P2

| Method | Endpoint | Quyền |
|---|---|---|
| GET | `/api/v1/services/maintenance-packages?mileageMilestone=&model=` | Authenticated |
| POST | `/api/v1/services/maintenance-packages` | `SERVICE_ADVISOR` |
| GET | `/api/v1/services/service-operations?model=&category=` | Authenticated |
| GET | `/api/v1/services/maintenance-reminders` | `SERVICE_ADVISOR`, `FOREMAN_QC` |
| GET | `/api/v1/services/maintenance-reminders/mine` | `CUSTOMER` |
| POST/GET | `/api/v1/services/job-cards/{id}/csat` | POST `CUSTOMER`; GET customer/staff |
| GET | `/api/v1/services/csat` | `SERVICE_ADVISOR`, `FOREMAN_QC` |
| GET/POST | `/api/v1/services/recalls/campaigns` | `SERVICE_ADVISOR`, `FOREMAN_QC`, `WARRANTY_SPECIALIST` |
| GET | `/api/v1/services/recalls/campaigns/{id}/affected-vehicles` | `SERVICE_ADVISOR`, `FOREMAN_QC`, `WARRANTY_SPECIALIST` |
| POST | `/api/v1/services/recalls/campaigns/{id}/invite` | `SERVICE_ADVISOR`, `FOREMAN_QC`, `WARRANTY_SPECIALIST` |
| GET | `/api/v1/services/dashboard/summary` | `SERVICE_ADVISOR`, `FOREMAN_QC` |

## 2. Khởi chạy

Các lệnh dưới đây chạy từ thư mục gốc repository. Docker Engine phải đang hoạt động.

```bash
cd devops/docker
docker compose up -d postgres database-init
docker compose build workshop-service
docker compose up -d workshop-service
```

### Xác minh service đã sẵn sàng

Endpoint `/` yêu cầu Basic Auth. Khi chạy trên Docker, Workshop kết nối PostgreSQL qua hostname `postgres`, OEM Mock qua `http://mockoon-oem:3001` và lắng nghe cổng nội bộ `8084`.

```http
GET /
Authorization: Basic base64(username:password)
```

Response mong đợi sau khi xác thực:

```json
{
  "service": "workshop-service",
  "status": "UP"
}
```

Có thể kiểm tra container bằng:

```bash
docker compose ps workshop-service postgres mockoon-oem
```

## 3. Danh sách API

Base URL:

```text
http://localhost:8084/api/v1/services
```

### Appointments

| Method | Endpoint | Mô tả | Thành công |
| --- | --- | --- | --- |
| `POST` | `/appointments/availability` | Kiểm tra một slot với VIN, các package/operation tùy chọn; trả `AVAILABLE`, `FULL` hoặc `UNAVAILABLE`, duration/capacity và reason | `200` |
| `POST` | `/appointments/availability/day` | Trả các slot 30 phút trong ngày cho VIN và danh sách hạng mục; yêu cầu `CUSTOMER` hoặc `SERVICE_ADVISOR` | `200` |
| `POST` | `/appointments` | Customer tạo `PENDING_CONFIRMATION`; Advisor tạo `CONFIRMED`; BE lấy model từ VIN, resolve hạng mục/duration từ catalog; yêu cầu xác thực và VIN thuộc customer | `201` |
| `GET` | `/appointments/mine?page=0&size=20` | Lịch của khách đang đăng nhập; mặc định 20 bản ghi, tối đa 100 | `200` |
| `PATCH` | `/appointments/{id}/confirm` | Advisor xác nhận `PENDING_CONFIRMATION` thành `CONFIRMED` | `200` |
| `PATCH` | `/appointments/{id}/arrived` | Advisor/Foreman đánh dấu `CONFIRMED` thành `ARRIVED`; không tạo Reception/Job Card | `200` |
| `PATCH` | `/appointments/{id}/no-show` | Advisor/Foreman đánh dấu `PENDING_CONFIRMATION` hoặc `CONFIRMED` thành `NO_SHOW` sau ngưỡng cấu hình; body có reason | `200` |
| `PATCH` | `/appointments/{id}/cancel` | Customer hủy lịch của mình hoặc Advisor hủy; body reason tùy chọn, lưu audit | `200` |
| `GET` | `/appointments` | Danh sách kèm `customerName`, `customerPhone`, `vehicleModel` | `200` |
| `GET` | `/appointments?vin={vin}` | Lọc theo VIN, cùng DTO hiển thị | `200` |
| `PATCH` | `/appointments/{id}/schedule` | Body `appointmentDate` + `reason`; giữ state hiện tại, lưu slot cũ/mới trong audit | `200` |
| `GET` | `/appointments/{id}/history` | Timeline trạng thái, lịch cũ/mới, actor, role, reason và thời điểm | `200` |

Trạng thái Appointment: `PENDING_CONFIRMATION`, `CONFIRMED`, `ARRIVED`, `CANCELLED`, `NO_SHOW`. Mã `APT-...` được sinh server-side và có unique index; record hủy được giữ lại nên code không được tái sử dụng. Reschedule không thêm trạng thái phụ mà giữ trạng thái hiện tại. `NO_SHOW` yêu cầu reason và chỉ được ghi sau `appointmentDate + noShowGraceMinutes`; mặc định `noShowGraceMinutes=15`.

**Batch availability theo ngày** nhận body gồm `vin`, `date` (`yyyy-MM-dd`) và `items` tùy chọn, mỗi item theo contract `AppointmentItemRequest`. Response gồm `date`, `slotIntervalMinutes` (30 phút) và `slots[]`; mỗi slot có `appointmentDate`, `estimatedDurationMinutes`, `capacity`, `occupiedCapacity`, `status` và `reason`. API dùng cùng quy tắc giờ hoạt động, ngày nghỉ, thời lượng và sức chứa như kiểm tra slot đơn. Ví dụ:

```json
{
  "vin": "RL4BZ3CDX00000001",
  "date": "2026-12-10",
  "items": [
    { "type": "MAINTENANCE_PACKAGE", "code": "MAINT-10000" }
  ]
}
```

Hiện FE chưa được xác nhận là đã gọi endpoint batch này.

**Check-in và độ đúng giờ**: `WORKSHOP_APPOINTMENT_ARRIVAL_TOLERANCE_MINUTES` cấu hình ngưỡng đối xứng, mặc định 15 phút. Khi đánh dấu `ARRIVED`, backend ghi `checkedInAt`, `earlyMinutes`, `lateMinutes` và `punctualityStatus` (`EARLY`, `ON_TIME`, `LATE`) vào Appointment và history. `arrivedAt` trong response là alias của `checkedInAt`. Độ lệch trong ngưỡng được phân loại `ON_TIME`; chỉ độ lệch lớn hơn ngưỡng mới là `EARLY`/`LATE`.

Hai ngưỡng được cấu hình độc lập trong `application.yml`: `workshop.appointment.no-show-grace-minutes` (`WORKSHOP_APPOINTMENT_NO_SHOW_GRACE_MINUTES`) và `workshop.appointment.arrival-tolerance-minutes` (`WORKSHOP_APPOINTMENT_ARRIVAL_TOLERANCE_MINUTES`). Cả hai mặc định 15 phút và phải không âm.

**Slot/duration**: chỉ nhận phút `00`/`30`; mặc định duration 30 phút khi không chọn hạng mục. `items[]` nhận `{type:"MAINTENANCE_PACKAGE",code:"MAINT-10000"}` hoặc `{type:"OPERATION",code:"BRAKE_INSPECTION"}`. Backend tự resolve active catalog theo model lấy từ VIN, cộng standard labor hours, làm tròn lên block 30 phút và lưu snapshot. Không nhận duration/giá từ client. Giờ hoạt động cấu hình mặc định Thứ 2–Thứ 7 08:00–17:30, Chủ nhật nghỉ; ngày nghỉ được quản lý trong `workshop_holidays`.

Capacity bằng số `service_bays` active. Trong transaction, create/reschedule khóa các dòng bay active theo thứ tự ID rồi kiểm tra overlap trên toàn duration; thao tác cạnh tranh được tuần tự hóa. Lịch active chồng lấn cùng VIN trả `409 VEHICLE_ALREADY_BOOKED`; đủ capacity trả `409 SLOT_FULL`; không có bay trả `503 WORKSHOP_NOT_READY`. Lịch `CANCELLED`/`NO_SHOW` giải phóng slot; `ARRIVED` được giữ trạng thái nghiệp vụ riêng. Không khả dụng do giờ/ngày nghỉ/khoảng đệm trả `422` với reason tương ứng.

Các lỗi nghiệp vụ trả `{status, code, message, timestamp}`; `timestamp` là ISO-8601 với offset `+07:00`. Mã chính: `INVALID_SLOT`, `SLOT_FULL`, `APPOINTMENT_INVALID_STATE`, `APPOINTMENT_NOT_FOUND`, `NO_SHOW_TOO_EARLY`, `NO_SHOW_REASON_REQUIRED`, `JOB_CARD_INVALID_STATE`, `JOB_TASK_INVALID_STATE`, `JOB_TASK_APPROVAL_REQUIRED`, `JOB_TASK_APPROVAL_REJECTED`, `SERVICE_OPERATION_INVALID`, `QC_NOT_PASSED`, `QUOTATION_NOT_APPROVED`, `PAYMENT_NOT_CONFIRMED`, `INVALID_FUEL_LEVEL`, `WARRANTY_EXPIRED`, `QUOTATION_PARTS_REQUIRED` và `QUOTATION_PARTS_INVALID`. Lỗi 4xx tổng quát cũng có code fallback ổn định như `INVALID_REQUEST`, `FORBIDDEN` hoặc `RESOURCE_NOT_FOUND`.

### Job Cards

| Method | Endpoint | Mô tả | Thành công |
| --- | --- | --- | --- |
| `POST` | `/job-cards` | Tạo Job Card | `201` |
| `POST` | `/job-cards/from-appointment/{appointmentId}` | Tạo Job Card idempotent chỉ sau khi Appointment đã `ARRIVED`; không tự thay đổi trạng thái Appointment | `201` mới, `200` replay |
| `POST` | `/job-cards/from-reception/{receptionId}` | Tạo Job Card từ Reception `RECEIVED`; chặn RO mở trùng theo Reception/VIN | `201` |
| `POST` | `/job-cards/{id}/intake-images` | Upload nhiều ảnh JPEG/PNG, tối đa 5 MB/ảnh và 10 ảnh/phiếu | `200` |
| `GET` | `/job-cards/{id}/intake-images` | Danh sách ảnh `[{id, url, takenAt}]` | `200` |
| `GET` | `/job-cards` | Lấy danh sách Job Card | `200` |
| `GET` | `/job-cards?vin={vin}` | Lọc Job Card theo VIN | `200` |
| `GET` | `/job-cards/{id}` | Lấy chi tiết Job Card | `200` |
| `PATCH` | `/job-cards/{id}` | Bổ sung/cập nhật thông tin RO trước khi đóng; ghi change log | `200` |
| `GET` | `/job-cards/{id}/change-logs` | Lịch sử thay đổi RO | `200` |
| `PATCH` | `/job-cards/{id}/status?status={status}` | Cập nhật trạng thái | `200` |
| `PATCH` | `/job-cards/{id}/cancel?reason={reason}` | Hủy Job Card; ghi lý do và timeline | `200` |
| `PATCH` | `/job-cards/{id}/handover` hoặc `/complete` | Xác nhận thanh toán và bàn giao xe; chỉ chuyển `PAYMENT_PENDING` sang `COMPLETED` | `200` |
| `PATCH` | `/job-cards/{id}/assignment?serviceAdvisorId={id}&foremanId={id}` | Gán cố vấn dịch vụ và quản đốc | `200` |
| `POST` | `/job-cards/{id}/checkout` | Checkout Job Card; không cần request body | `200` |

**Polling 30s cho khách theo dõi job card**: `GET /job-cards/{id}`, `/job-cards/{id}/tasks` và `/job-cards/{id}/quotations` trả header `Cache-Control: no-store`. Payload nên nhẹ; FE quyết định polling và tự dừng khi job kết thúc.

Các endpoint trả Job Card dùng `JobCardResponse`, gồm các trường dữ liệu Job Card hiện có và `promisedAt`, `bayNumber`, `advisorName`, `technicianNames`, `statusHistory`, `cancelledReason`. `bayNumber` lấy từ task đang chiếm khoang; nếu không có task đang hoạt động thì lấy khoang đầu tiên theo thứ tự tên task. Tên nhân sự được tra trong bảng tạm `workshop_personnel`. Nếu chưa có bản ghi nhân sự tương ứng, tên cố vấn là `null` và danh sách kỹ thuật viên chỉ gồm tên đã tra được.

Mỗi lần tạo Job Card ghi trạng thái khởi tạo; mỗi lần trạng thái thực sự đổi qua API cập nhật, checkout, hủy hoặc handover ghi thêm `job_card_status_history` với thời gian và tài khoản thực hiện. Gửi lại cùng trạng thái không tạo thêm dòng lịch sử.

#### Hủy Job Card

`PATCH /api/v1/services/job-cards/{id}/cancel?reason={reason}` dành cho `SERVICE_ADVISOR` và `FOREMAN_QC`. Backend chuyển Job Card sang `CANCELLED`, lưu `cancelledReason` và ghi timeline. Không cho phép hủy Job Card đã `COMPLETED`, `CLOSED`, `CANCELLED` hoặc `PAYMENT_PENDING`; trả `409`.

Alias tương thích: `PATCH /api/v1/job-cards/{id}/cancel?reason={reason}`.

Nếu Job Card có báo giá `APPROVED` chứa item phụ tùng, Workshop gọi Parts `POST /api/v1/parts/job-cards/{jobCardId}/release` trước khi lưu trạng thái `CANCELLED`. Payload gồm `quotationId`, `quotationVersion`, `reason=JOB_CARD_CANCELLED` và `notes`. Nếu Parts từ chối hoặc không kết nối được, trạng thái Job Card không bị chuyển sang `CANCELLED`; lỗi được trả về client.

#### Handover / Complete

`PATCH /api/v1/services/job-cards/{id}/handover` dành cho `SERVICE_ADVISOR`, với alias `/complete`. API chỉ chấp nhận Job Card ở trạng thái `PAYMENT_PENDING`, chuyển sang `COMPLETED`, cập nhật `endTime` và ghi `COMPLETED` vào `job_card_status_history`. Các trạng thái khác trả `409`. API cập nhật status thông thường không được dùng để bỏ qua bước handover.

`PATCH /api/v1/services/job-cards/{id}` bổ sung thông tin RO gồm `foremanId`, `intakeOdometer`, `fuelLevel`, `initialSymptoms`; cập nhật chi tiết tạo change log. Không cho cập nhật khi Job Card `COMPLETED`, `CLOSED`, `CANCELLED` hoặc `PAYMENT_PENDING`. `GET /api/v1/services/job-cards/{id}/change-logs` trả lịch sử thay đổi.

### Service Bay và Technician

| Method | Endpoint | Mô tả | Thành công |
| --- | --- | --- | --- |
| `GET` | `/service-bays` | Danh sách Bay gồm `id`, `bayNumber`, `active`, `status` | `200` |
| `GET` | `/technicians` | Danh sách nhân sự role `TECHNICIAN` gồm `id`, `fullName`, `roleCode`, `status` | `200` |

Hai endpoint dành cho `SERVICE_ADVISOR`, `FOREMAN_QC` và `TECHNICIAN`. Task ở trạng thái `DISPATCHED`, `IN_PROGRESS` hoặc `PAUSED` chiếm dụng tài nguyên; Bay không hoạt động có trạng thái `INACTIVE`.

### Hồ sơ xe và lịch sử dịch vụ

| Method | Endpoint | Mô tả | Thành công |
| --- | --- | --- | --- |
| `POST` | `/customer-vehicles` | Cố vấn/Admin đăng ký hồ sơ xe; `201` | `201` |
| `GET` | `/vehicles/mine` | Xe của khách đang đăng nhập; thứ tự `deliveredAt DESC NULLS LAST, vin ASC` | `200`, `[]` nếu chưa có xe |
| `GET` | `/vehicles/{vin}` | Hồ sơ xe, bảo hành và `customerId`, `customerName`, `customerPhone`; Customer chỉ xem xe thuộc mình | `200` |
| `GET` | `/vehicles/{vin}/service-history` | Job Card `COMPLETED`/`CLOSED` có báo giá `APPROVED`, tổng tiền và danh sách công việc | `200` |

`VehicleProfileDTO` trả VIN, hãng, dòng xe, phiên bản, biển số, năm sản xuất, màu, số km hiện tại, `warrantyEndDate`, `warrantyKmLimit` và thông tin khách hàng đã lưu trong Workshop snapshot. Lịch sử chỉ gồm Job Card có ít nhất một báo giá được duyệt; nếu có nhiều báo giá được duyệt, lấy báo giá có `customerApprovedAt` mới nhất và dùng `grandTotal` làm `totalAmount`.

**Lưu ý tạo xe:** endpoint POST chỉ dành cho `SERVICE_ADVISOR`/`ADMIN`. Nếu body bỏ `customerId`, code hiện tại gán customer demo `11111111-1111-4111-8111-111111111201`; khi tạo xe cho khách khác phải gửi đúng `customerId`. Cần thay fallback hard-coded trước khi dùng cho dữ liệu production.

#### Checkout (MVP)

**Endpoint:** `POST /api/v1/services/job-cards/{id}/checkout`

**Quyền:** `SERVICE_ADVISOR`, `FOREMAN_QC`

**Request body:** Không yêu cầu.

**Điều kiện lần gọi đầu**

1. Job Card đang ở trạng thái `QC_PASSED`.
2. Có ít nhất một báo giá của Job Card ở trạng thái `APPROVED`.
3. Có phiếu QC của Job Card với kết quả `PASSED`.

Nếu có nhiều báo giá đã duyệt, backend chọn báo giá có `customerApprovedAt` mới nhất.

**Kết quả**

- Thành công trả HTTP `200`, chuyển Job Card sang `PAYMENT_PENDING` và trả Invoice DTO.
- Các giá trị tiền được lấy từ báo giá đã duyệt trong database; không nhận tổng tiền từ client.
- Nếu Job Card đã ở `PAYMENT_PENDING` hoặc `COMPLETED`, endpoint trả DTO được dựng lại từ Job Card và báo giá đã duyệt. Không tạo bản ghi invoice mới.
- DTO chưa được lưu bền vững ở Workshop hoặc Finance. Idempotency hiện áp dụng cho phản hồi API, không phải một hóa đơn tài chính đã phát hành.
- Checkout không xác nhận thanh toán và không tự chuyển trạng thái sang `COMPLETED`. `finance-service` chưa được tích hợp.

**Request mẫu**

```http
POST /api/v1/services/job-cards/{jobCardId}/checkout
Authorization: Basic base64(service.advisor:password)
```

Không gửi request body. Response mẫu:

```json
{
  "invoiceNumber": "SRV-JC-20261113-ABC12345",
  "jobCardId": "11111111-1111-1111-1111-111111111111",
  "quotationId": "22222222-2222-2222-2222-222222222222",
  "customerId": "11111111-1111-4111-8111-111111111201",
  "subtotal": 150.00,
  "taxAmount": 15.00,
  "totalAmount": 165.00
}
```

**Lỗi dự kiến**

| Điều kiện | HTTP | `message` |
| --- | --- | --- |
| Không có báo giá `APPROVED` | `400` | `QUOTATION_NOT_APPROVED` — Cần có báo giá được khách hàng duyệt trước khi thanh toán. |
| Không có QC `PASSED` mới nhất | `400` | `QC_NOT_PASSED` — Cần có kết quả QC mới nhất đạt trước khi thanh toán. |
| Job Card không ở trạng thái cho phép Checkout | `400` | `QC_NOT_PASSED` — Phiếu sửa chữa phải đạt QC trước khi thanh toán. |
| Chưa đăng nhập / không đủ quyền | `401` / `403` | `UNAUTHORIZED` / `FORBIDDEN` |

**Lệnh gọi mẫu** (thay `{jobCardId}` bằng UUID thực tế):

```powershell
curl.exe -i -u service.advisor:password -X POST "http://localhost:8084/api/v1/services/job-cards/{jobCardId}/checkout"
```

### Job Tasks

| Method | Endpoint | Mô tả | Thành công |
| --- | --- | --- | --- |
| `POST` | `/job-cards/{jobCardId}/tasks` | Thêm công việc | `201` |
| `GET` | `/job-cards/{jobCardId}/tasks` | Lấy danh sách; khách chỉ xem task thuộc Job Card của mình (không thuộc trả `404`) | `200` |
| `PATCH` | `/job-cards/{jobCardId}/tasks/{taskId}/status?status={status}` | Cập nhật trạng thái | `200` |
| `PATCH` | `/job-cards/{jobCardId}/tasks/{taskId}/complete` | Hoàn thành công việc | `200` |
| `PATCH` | `/job-cards/{jobCardId}/tasks/{taskId}/assignment?technicianId={id}&bayId={bay}` | Gán kỹ thuật viên và khoang sửa chữa | `200` |
| `PATCH` | `/job-cards/{jobCardId}/tasks/{taskId}` | Cập nhật chi tiết task chưa kết thúc; ghi change log | `200` |
| `PATCH` | `/job-cards/{jobCardId}/tasks/{taskId}/approval` | Khách duyệt hoặc từ chối task phát sinh đang chờ duyệt | `200` |
| `PATCH` | `/job-cards/{jobCardId}/tasks/{taskId}/cancel?reason={reason}` | Hủy task và giải phóng KTV/khoang đang giữ | `200` |

Khi tạo task, client có thể gửi `operationCode`; Workshop lấy tên, `standardLaborHours` và `defaultHourlyRate` từ danh mục đang active, rồi lưu các giá trị đó cùng `operationCode` trên task. Các giá trị là snapshot, không tự thay đổi khi danh mục được cập nhật. Nếu không gửi `operationCode`, các trường task hiện có vẫn được chấp nhận.

`sourceType` được chuẩn hóa trước khi áp dụng mặc định. Với `DIAGNOSIS_FINDING` hoặc `ADVISOR_ADDED`, `approvalStatus` null/rỗng/khoảng trắng mặc định là `PENDING_APPROVAL`; các trạng thái duyệt hợp lệ là `NOT_REQUIRED`, `PENDING_APPROVAL`, `APPROVED`, `REJECTED`. Mã operation không tồn tại hoặc inactive trả `400 SERVICE_OPERATION_INVALID`.

Task chỉ được phân công khi Job Card ở `INTAKE`, `CUSTOMER_APPROVED` hoặc `IN_PROGRESS`, đủ các trường `vin`, `intakeOdometer`, `fuelLevel`, `initialSymptoms`, `serviceAdvisorId`, `foremanId`, và task ở `NOT_REQUIRED`/`APPROVED`. Thiếu thông tin RO trả `422 JOB_CARD_INCOMPLETE` kèm `missingFields`; gọi phân công không có `technicianId` lẫn `bayId` trả `400 ASSIGNMENT_TARGET_REQUIRED`. Job Card đang `QUOTED` hoặc có báo giá hiện tại đã gửi/chờ khách quyết định khóa thao tác task (`409 JOB_CARD_QUOTATION_LOCKED`). KTV phải active, có role `TECHNICIAN`; khoang phải active. Kiểm tra tài nguyên dùng khóa bi quan để tuần tự hóa thao tác cạnh tranh.

Đổi trạng thái task sang `DISPATCHED`, `IN_PROGRESS` hoặc `FINISHED` yêu cầu approval là `NOT_REQUIRED` hoặc `APPROVED`. Cập nhật trạng thái task bị chặn khi Job Card ở `QUOTED`, `PAYMENT_PENDING`, `COMPLETED`, `CLOSED` hoặc `CANCELLED`. Không thể sửa/hủy task đã `FINISHED`/`CANCELLED`; hủy task sẽ giải phóng KTV và khoang. Khách không thể duyệt task đã hoàn thành/hủy hoặc task trên Job Card đã đóng/hủy/đang thanh toán. Thay đổi RO/task được ghi vào `job_card_change_logs`.

### Service Quotations

| Method | Endpoint | Mô tả | Thành công |
| --- | --- | --- | --- |
| `POST` | `/job-cards/{jobCardId}/quotations?partsCost={amount}&taxRate={rate}` | Tạo báo giá từ tổng chi phí phụ tùng | `200` |
| `POST` | `/job-cards/{jobCardId}/quotations/details` | Tạo báo giá từ danh sách phụ tùng chi tiết, lấy giá từ Parts catalog | `200` |
| `GET` | `/job-cards/{jobCardId}/quotations` | Lấy báo giá của Job Card | `200` |
| `GET` | `/quotations?status={status}&jobCardId={id}&vin={vin}&from={datetime}&to={datetime}` | Danh sách báo giá cho Cố vấn/Quản đốc; filter tùy chọn, mới nhất trước, không phân trang | `200` |
| `GET` | `/quotations/{quotationId}` | Lấy một báo giá, có kiểm tra ownership Customer | `200` |
| `PATCH` | `/quotations/{quotationId}/send` | Cố vấn gửi báo giá; chỉ chuyển `DRAFT` sang `SENT_TO_CUSTOMER` | `200` |
| `PATCH` | `/quotations/{quotationId}/approve` | Khách duyệt báo giá | `200` |
| `PATCH` | `/quotations/{quotationId}/reject?reason={reason}` | Khách từ chối báo giá | `200` |
| `GET` | `/vehicles/mine` | Danh sách xe của Customer đang đăng nhập | `200` |

Với endpoint `/quotations/details`, Workshop tra từng `partNumber` qua Parts `GET /api/v1/parts/code/{partNumber}`. `retailPrice`, tên và mã chuẩn từ catalog được lưu vào snapshot báo giá; `unitPrice` và `partName` FE gửi chỉ để tương thích request, không được dùng để tính tiền. Phụ tùng không tồn tại hoặc đã `DISCONTINUED` sẽ bị từ chối; lỗi/kết nối Parts không có fallback về giá FE. Endpoint cũ nhận tổng `partsCost` vẫn được giữ cho tương thích, nhưng không có mã phụ tùng để đối chiếu catalog; luồng có phụ tùng nên dùng `/quotations/details`.

**Thứ tự ổn định (stable sort)**: `/vehicles/mine` trả về sắp xếp theo `deliveredAt DESC, vin ASC` để khách không bị "nhảy xe" giữa các lần tải. FE coi phần tử đầu tiên là xe mặc định khi localStorage/URL không có VIN.

| `GET` | `/warranty-claims/mine` | Danh sách claim bảo hành của Customer | `200` |

`/warranty-claims/mine` trả mảng phẳng, không phân trang; chỉ trả claim theo VIN thuộc customer đang đăng nhập và trả `200 []` nếu chưa có claim/xe.

Khi approve một quotation có phụ tùng, Workshop gọi Parts reserve trước khi lưu trạng thái `APPROVED`. Request outbound:

```json
{
  "quotationId": "UUID",
  "quotationVersion": 1,
  "items": [
    { "partNumber": "PT-000001", "quantity": 2 }
  ],
  "notes": "Quotation approved"
}
```

Parts trả `409` khi không đủ tồn; Workshop giữ nguyên quotation ở trạng thái chưa duyệt và trả lỗi kèm thông tin shortage. Nếu sửa quotation đã duyệt, Workshop giữ nguyên `quotationId`, tăng `quotationVersion`, đặt phiên bản mới về `DRAFT`; khi approve lại, Parts thay thế reservation nguyên tử theo contract. Quotation có tổng chi phí phụ tùng lớn hơn 0 nhưng không có `partsItems` chi tiết sẽ không được duyệt. Parts URL mặc định là `http://localhost:8085`, có thể override bằng `PARTS_SERVICE_URL`; theo README Parts không yêu cầu Authorization header. Lỗi kết nối trả `503`, lỗi HTTP upstream khác trả `502`.

`GET /quotations` chỉ cho `SERVICE_ADVISOR` và `FOREMAN_QC`; `status`, `jobCardId`, `vin`, `from`, `to` đều tùy chọn, trong đó khoảng ngày lọc theo `createdAt`. Response là mảng DTO có thông tin Job Card/VIN/khách hàng, trạng thái/phiên bản, tổng tiền và các mốc thời gian; endpoint hiện chưa phân trang và trả `Cache-Control: no-store`. `sentAt` được ghi khi gửi báo giá; `partsReservedAt` chỉ được ghi sau khi Parts reserve thành công và được xóa sau khi Parts xác nhận release thành công. Nếu lưu trạng thái duyệt thất bại sau reserve, Workshop gọi release bù. Hai timestamp dùng cột PostgreSQL `TIMESTAMP(3)` và JSON ISO-8601 có offset `+07:00`.

### Backorders

| Method | Endpoint | Mô tả | Thành công |
| --- | --- | --- | --- |
| `POST` | `/job-cards/{jobCardId}/backorders` | Cố vấn tạo đơn đặt bù theo danh sách phụ tùng thiếu | `201` |
| `GET` | `/job-cards/{jobCardId}/backorders` | Xem trạng thái, số lượng đã nhận/còn thiếu và ngày dự kiến của các đơn đặt bù | `200` |

Request tạo backorder được chuyển nguyên dạng theo Parts contract:

```json
{
  "items": [
    { "partNumber": "PT-000001", "quantity": 2, "targetPartRequestId": null }
  ],
  "requestId": "UUID",
  "createdBy": "UUID",
  "expectedDeliveryDate": "2026-12-01",
  "notes": "Created after reserve shortage"
}
```

Workshop giữ nguyên wrapper response `data` của Parts khi đọc client, đồng thời map lỗi upstream thống nhất với reserve/issue: `409` conflict, `404` không tìm thấy dữ liệu, `502` lỗi HTTP Parts và `503` lỗi kết nối.

### QC Inspections

| Method | Endpoint | Mô tả | Thành công |
| --- | --- | --- | --- |
| `POST` | `/job-cards/{jobCardId}/qc-inspections` | Tạo phiếu QC | `201` |
| `GET` | `/job-cards/{jobCardId}/qc-inspections` | Lấy danh sách phiếu QC | `200` |

### Warranty Claims

| Method | Endpoint | Mô tả | Thành công |
| --- | --- | --- | --- |
| `POST` | `/warranty-claims` | Tạo yêu cầu bảo hành; khách chỉ gửi claim cho VIN thuộc mình | `201` |
| `GET` | `/warranty-claims` | Lấy danh sách yêu cầu | `200` |
| `GET` | `/warranty-claims?vin={vin}` | Lọc yêu cầu theo VIN | `200` |
| `PATCH` | `/warranty-claims/{id}/status?status={status}` | Cập nhật trạng thái | `200` |

`WarrantyClaimResponseDTO` bổ sung thông tin khách/xe từ Workshop snapshot. Các trường `oemRef`, `approvedAmount`, `paidAt`, `jobCardId` hiện trả `null` vì Workshop chưa có nguồn dữ liệu chuẩn cho chúng; không suy diễn giá trị trước khi có tích hợp Warranty/Finance.

### Tra cứu triệu hồi

| Method | Endpoint | Mô tả | Thành công |
| --- | --- | --- | --- |
| `GET` | `/recalls/check/{vin}` | Tra cứu chiến dịch triệu hồi từ OEM theo VIN; khách hàng chỉ được tra cứu xe thuộc tài khoản của mình. Trả `recallFound` cùng chi tiết chiến dịch khi xe bị ảnh hưởng. | `200` |
| `GET` | `/public/recalls/check/{vin}` | Tra cứu public, chỉ trả dữ liệu chiến dịch; không truy vấn/trả thông tin chủ xe | `200` |

**`remedyType` và `completionStatus` trên recall check**: response của recall check trả thêm 2 field optional (backward-compatible):
- `remedyType`: cách khắc phục theo chiến dịch — `REPLACE_ALL` (thay bắt buộc toàn bộ VIN), `INSPECT_AND_REPLACE` (kiểm tra checklist, đạt tiêu chí mới thay), `SOFTWARE_UPDATE` (nạp phần mềm), `INSPECT_ONLY` (chỉ kiểm tra). Missing field → client hiện fallback "Liên hệ cố vấn để biết xe thuộc diện thay thế hay kiểm tra trước."
- `completionStatus`: trạng thái hoàn thành theo VIN — `NOT_STARTED` (mặc định), `COMPLETED`, `CUSTOMER_DECLINED`.

Response mẫu khi có chiến dịch (có `remedyType`):

```json
{
  "vin": "RL4BZ3CDX00000001",
  "recallFound": true,
  "campaigns": [
    {
      "campaignId": "RC-2026-TAKATA-01",
      "campaignName": "Chiến dịch thay thế cụm bơm khí túi khí phía người lái",
      "requiredPartCode": "AIRBAG-MODULE-01",
      "laborHours": 1.5,
      "remedyType": "REPLACE_ALL",
      "completionStatus": "NOT_STARTED"
    }
  ]
}
```

Các giá trị `remedyType` hợp lệ: `REPLACE_ALL`, `INSPECT_AND_REPLACE`, `SOFTWARE_UPDATE`, `INSPECT_ONLY`. Nếu `INSPECT_*`, Job Card phải có checklist kiểm tra tương ứng.

Khi nhân viên quét/nhập VIN ở màn hình tiếp nhận, frontend cần gọi API này trước khi lập Job Card và hiển thị cảnh báo cùng mã chiến dịch, phụ tùng yêu cầu và số giờ công nếu `recallFound=true`. Nếu OEM không truy cập được hoặc trả dữ liệu không hợp lệ, API trả lỗi `502`; không được hiểu lỗi này là xe không thuộc diện triệu hồi. Cấu hình URL qua `OEM_MOCK_URL`.

API chuẩn hóa VIN thành chữ hoa và kiểm tra đúng 17 ký tự theo tập VIN `[A-HJ-NPR-Z0-9]`. Mockoon trả một chiến dịch với đủ 50 VIN hợp lệ liên tiếp từ `RL4BZ3CDX00000001` đến `RL4BZ3CDX00000050`; cả 50 VIN đều được Workshop nhận diện. Dùng VIN `RL4BZ3CDX00000001` cho kịch bản recall demo.

Response mẫu khi có chiến dịch:

```json
{
  "vin": "RL4BZ3CDX00000001",
  "recallFound": true,
  "campaigns": [
    {
      "campaignId": "RC-2026-TAKATA-01",
      "campaignName": "Chiến dịch thay thế cụm bơm khí túi khí phía người lái",
      "requiredPartCode": "AIRBAG-MODULE-01",
      "laborHours": 1.5
    }
  ]
}
```

## 4. Luồng nghiệp vụ và trạng thái

### Phạm vi dữ liệu tài khoản khách hàng demo

Tài khoản Customer lấy `customerId` từ authority `CUSTOMER_ID_*` do Authentication/JWT cung cấp; customer `kh.nguyenvanan` và `kh.bichngoc` có mapping cố định trong cấu hình local. User `customer` dùng `WORKSHOP_DEMO_CUSTOMER_ID`. Các API xe, lịch hẹn, Job Card/task, báo giá, warranty và backorder kiểm tra ownership theo customer/VIN/Job Card tương ứng; tài nguyên không thuộc khách được trả như không tồn tại. Không cấp quyền xem toàn hệ thống chỉ vì đăng nhập.

### Luồng xử lý dịch vụ

Luồng nghiệp vụ chính:

```text
Appointment
  -> Job Card
  -> Job Task / Service Quotation
  -> Thực hiện sửa chữa
  -> QC Inspection (PASSED)
  -> Checkout
  -> PAYMENT_PENDING
  -> COMPLETED
  -> CLOSED
```

Khi tạo Job Card từ Appointment:

1. VIN và `customerId` được lấy từ Appointment.
2. Service Advisor tạo Job Task và báo giá.
3. Job Task có thể được gán kỹ thuật viên và khoang sửa chữa.
4. QC Inspection phải đạt `PASSED` trước các bước cuối quy trình.
5. Checkout tạo Invoice DTO và đưa Job Card sang `PAYMENT_PENDING`; xác nhận thanh toán chưa được triển khai.

Các thành phần dữ liệu dạng danh sách có cấu trúc phức tạp được lưu dưới dạng JSONB:

| Trường | Phân hệ |
| --- | --- |
| `checklist_items` | QC Inspection |
| `parts_items` | Service Quotation |
| `evidence_images` | Warranty Claim |

### Appointment

Các trạng thái hợp lệ: `PENDING_CONFIRMATION`, `CONFIRMED`, `ARRIVED`, `CANCELLED`, `NO_SHOW`.
Luồng trạng thái: Customer tạo `PENDING_CONFIRMATION`; Advisor xác nhận thành `CONFIRMED`; Advisor/Foreman đánh dấu `ARRIVED` hoặc `NO_SHOW`. Cancel chỉ áp dụng trước `ARRIVED`; reschedule giữ trạng thái và ghi lịch sử. Không trạng thái Appointment nào tự tạo Reception hoặc tự duyệt sửa chữa.

### Job Card

Các trạng thái hợp lệ:

```text
INTAKE -> QUOTED -> CUSTOMER_APPROVED -> IN_PROGRESS
       -> QC_PENDING -> QC_PASSED -> PAYMENT_PENDING
       -> COMPLETED -> CLOSED
```

Có thể hủy từ trạng thái chưa hoàn tất sang `CANCELLED`; không thể hủy `COMPLETED`, `CLOSED` hoặc `CANCELLED`. Trạng thái mặc định là `INTAKE`. API cập nhật trạng thái kiểm tra các chuyển tiếp hợp lệ và yêu cầu có QC `PASSED` khi chuyển sang `QC_PASSED` hoặc `PAYMENT_PENDING`. Chuyển sang `COMPLETED` phải dùng API handover từ `PAYMENT_PENDING`; khi chuyển sang `COMPLETED` hoặc `CLOSED`, backend tự cập nhật `endTime`.

`promisedAt` là thời điểm dự kiến hoàn tất do cố vấn nhập khi tạo Job Card. Job Card mới luôn bắt đầu ở `INTAKE`; `status` phía client bị bỏ qua. `statusHistory` giữ trạng thái khởi tạo và các lần đổi trạng thái được thực hiện qua API.

`PATCH /job-cards/{id}/status` kiểm tra state machine, yêu cầu mọi task `FINISHED` trước `QC_PENDING` và yêu cầu lần QC mới nhất `PASSED` trước `QC_PASSED`/`PAYMENT_PENDING`. Endpoint chặn chuyển trực tiếp sang `COMPLETED`; phải dùng handover. **Giới hạn:** chuyển trực tiếp từ `QC_PASSED` sang `PAYMENT_PENDING` không yêu cầu quotation `APPROVED`; dùng `POST /job-cards/{id}/checkout` để enforce điều kiện báo giá. Checkout không xác nhận thanh toán.

### Job Task

Các trạng thái được chấp nhận:

```text
PENDING -> DISPATCHED -> IN_PROGRESS -> FINISHED
   |                          ↕
   └──────> IN_PROGRESS    PAUSED
```

`COMPLETED` từ phía client được backend ánh xạ thành `FINISHED`.

- Chuyển sang `IN_PROGRESS`: tự đặt `startedAt`.
- Chuyển sang `FINISHED`: tự đặt `finishedAt`.
- Khi `FINISHED`: tính lại tổng tiền công; task `CANCELLED` và task có `approvalStatus=REJECTED` không được tính vào báo giá.
- Backend cưỡng chế chuyển tiếp hợp lệ; không cho phép nhảy từ `PENDING` thẳng sang `FINISHED`.
- Endpoint phân công chuyển task đủ điều kiện từ `PENDING`/`DISPATCHED` sang `DISPATCHED`; payload tạo task không thể tự gán KTV hoặc khoang.

#### Danh sách việc KTV và realtime Mobile

| Method | Endpoint | Mô tả |
| --- | --- | --- |
| `GET` | `/job-cards/technician-tasks?technicianId={uuid}` | KTV chỉ nhận task được gán cho chính mình; Cố vấn/Quản đốc có thể xem toàn bộ hoặc lọc theo `technicianId` |
| `GET` | `/job-cards/{jobCardId}/tasks` | KTV chỉ thấy task của mình; Customer chỉ xem task thuộc Job Card của mình |
| `PATCH` | `/job-cards/{jobCardId}/tasks/{taskId}/status?status={status}` | KTV chỉ cập nhật task gán cho mình; Cố vấn/Quản đốc được quản lý theo role |

Danh tính KTV được ánh xạ từ `Authentication`/JWT sang `workshop_personnel`; không tin `technicianId` do KTV gửi để xem hoặc cập nhật việc của người khác. KTV A thao tác task của KTV B trả `403`.

WebSocket STOMP hỗ trợ endpoint `/ws/service-progress` cho WebSocket thuần và SockJS, broker topic `/topic/service-progress`; endpoint legacy `/ws-workshop` vẫn được giữ. CORS cho WebSocket dùng `setAllowedOriginPatterns("*")`; CORS REST vẫn theo danh sách origin riêng trong `SecurityConfig`. Origin mở không bỏ qua xác thực: security mặc định vẫn yêu cầu đăng nhập, do đó Mobile cần truyền thông tin xác thực phù hợp; kết nối JWT từ Mobile chưa được smoke end-to-end.

Backend gửi event sau commit DB khi gán/đổi người hoặc khoang (`NEW_TASK_DISPATCHED`), đổi trạng thái task (`TASK_STATUS_UPDATED`) và chuyển Job Card qua `QC_PENDING`/`QC_PASSED` (dùng tên event hiện có để tương thích Mobile). Sự kiện QC inspection cũng dùng `TASK_STATUS_UPDATED`. Payload gồm `eventType`, task payload nếu có, `dispatchedBy`, timestamp offset và `jobCardStatus` nếu là event chuyển trạng thái Job Card. Đây là contract kiểm tra từ source/unit test; chưa replay luồng Mobile end-to-end trong lượt xác minh này.

#### Điều phối thông minh (MVP)

API gán tài nguyên:

```http
PATCH /api/v1/services/job-cards/{jobCardId}/tasks/{taskId}/assignment?technicianId={uuid}&bayId={short}
```

1. Phải truyền ít nhất `technicianId` hoặc `bayId`; chỉ tài nguyên có trong request mới được cập nhật nên có thể gán riêng technician, riêng bay hoặc cả hai.
2. KTV phải tồn tại trong `workshop_personnel` với role `TECHNICIAN`.
3. Technician hoặc bay đang được task khác ở trạng thái `DISPATCHED`, `IN_PROGRESS` hoặc `PAUSED` sử dụng sẽ bị từ chối.
4. Task đang cập nhật được loại khỏi truy vấn xung đột để tránh tự xung đột.
5. Bay phải tồn tại trong `service_bays` và có `is_active=true`.
6. Backend khóa task, dòng nhân sự và dòng bay trước khi kiểm tra/cập nhật để serialize các request tranh chấp tài nguyên.
7. Job Card phải ở `INTAKE`, `CUSTOMER_APPROVED` hoặc `IN_PROGRESS`; task phải ở `PENDING`/`DISPATCHED` và approval phải là `NOT_REQUIRED`/`APPROVED`.
8. RO phải có `vin`, `intakeOdometer`, `fuelLevel`, `initialSymptoms`, `serviceAdvisorId`, `foremanId`; nếu thiếu, trả `422 JOB_CARD_INCOMPLETE` cùng `details.missingFields`.
9. Gán thành công chuyển task sang `DISPATCHED`. Job Card đang `QUOTED` hoặc quote hiện tại đã gửi/chờ khách quyết định bị khóa chỉnh sửa task.

Thông báo lỗi:

| Điều kiện | HTTP | `message` |
| --- | --- | --- |
| Không truyền KTV và khoang | `400` | `ASSIGNMENT_TARGET_REQUIRED` |
| RO thiếu thông tin bắt buộc | `422` | `JOB_CARD_INCOMPLETE`, kèm `missingFields` |
| Job Card không ở trạng thái cho phép | `409` | `JOB_CARD_TASKS_LOCKED` hoặc `JOB_CARD_INVALID_STATE` |
| Task chưa được khách duyệt / đã bị từ chối | `409` | `JOB_TASK_APPROVAL_REQUIRED` / `JOB_TASK_APPROVAL_REJECTED` |
| Technician đang có task chiếm dụng | `409` | `Kỹ thuật viên đang bận` |
| Bay đang có task chiếm dụng | `409` | `Khoang sửa chữa đang bận` |
| Bay không tồn tại hoặc inactive | `400` | `Khoang sửa chữa không tồn tại hoặc không hoạt động` |
| Nhân sự không có role `TECHNICIAN` | `400` | `Nhân sự được chọn không có vai trò kỹ thuật viên` |

### Service Quotation

Các trạng thái hợp lệ: `DRAFT`, `SENT_TO_CUSTOMER`, `PARTIALLY_APPROVED`, `APPROVED`, `REJECTED`.

- Báo giá mới mặc định là `DRAFT`.
- Có thể duyệt báo giá ở trạng thái `DRAFT`, `SENT_TO_CUSTOMER` hoặc `PARTIALLY_APPROVED`.
- Báo giá đã `APPROVED` không thể duyệt lại.
- Báo giá đã `APPROVED` không thể từ chối.
- `reject` lưu lý do vào `rejectionReason`.

## 5. Phân quyền Basic Auth

Browser requests from the configured local frontend origins can use CORS. This does not replace authentication or API authorization.

| Username | Password | Role |
| --- | --- | --- |
| `user` | `password` | `ROLE_USER` (không được cấp quyền thay cho role nghiệp vụ) |
| `service.advisor` | `password` | `ROLE_SERVICE_ADVISOR`, personnel `11111111-1111-4111-8111-111111111106` |
| `advisor` | `password` | Alias dev cho `ROLE_SERVICE_ADVISOR`; được resolve về `service.advisor` khi tiếp nhận từ lịch hẹn |
| `foreman.qc` | `password` | `ROLE_FOREMAN_QC`, personnel `11111111-1111-4111-8111-111111111107` |
| `warranty` | `password` | `ROLE_WARRANTY_SPECIALIST` |
| `tech.staff01` | `password` | `ROLE_TECHNICIAN`, personnel `11111111-1111-4111-8111-111111111108` |
| `tech.staff02` | `password` | `ROLE_TECHNICIAN`, dev personnel `11111111-1111-4111-8111-111111111112` |
| `kh.nguyenvanan` | `password` | `ROLE_CUSTOMER`, customer `11111111-1111-4111-8111-111111111201` |
| `kh.bichngoc` | `password` | `ROLE_CUSTOMER`, customer `11111111-1111-4111-8111-111111111202` |
| `customer` | `password` | `ROLE_CUSTOMER`, customer ID từ `WORKSHOP_DEMO_CUSTOMER_ID` |
| `admin` | `password` | `ROLE_ADMIN` |

Basic Auth và các tài khoản demo chỉ được bật ngoài profile `prod`. Profile `prod` không có HTTP Basic và fail-fast nếu thiếu cấu hình JWT JWKS URI, issuer hoặc audience. Các user in-memory không thay thế tài khoản Identity/JWT.

### Quyền theo API

| Nhóm API | Quyền được cấp |
| --- | --- |
| Tạo Appointment | `CUSTOMER`, `SERVICE_ADVISOR` |
| Xem lịch của tôi / hủy lịch của mình trước `ARRIVED` | `CUSTOMER` |
| Xem/lọc Appointment toàn cục, cập nhật trạng thái | `SERVICE_ADVISOR`, `FOREMAN_QC` / `SERVICE_ADVISOR` |
| Tra cứu Recall | `CUSTOMER` (xe thuộc khách), `SERVICE_ADVISOR`, `FOREMAN_QC`, `WARRANTY_SPECIALIST`; endpoint `/public/recalls/check/{vin}` không cần đăng nhập |
| Tạo Job Card | `SERVICE_ADVISOR` |
| Xem Job Card | `CUSTOMER`, `SERVICE_ADVISOR`, `TECHNICIAN`, `FOREMAN_QC`, `WARRANTY_SPECIALIST` |
| Warranty claims | `CUSTOMER`, `SERVICE_ADVISOR`, `WARRANTY_SPECIALIST` (ownership áp dụng cho khách) |
| Cập nhật trạng thái/gán nhân sự Job Card | `SERVICE_ADVISOR`, `FOREMAN_QC` |
| Hủy Job Card | `SERVICE_ADVISOR`, `FOREMAN_QC` |
| Handover/Complete Job Card | `SERVICE_ADVISOR` |
| Checkout Job Card | `SERVICE_ADVISOR`, `FOREMAN_QC` |
| Xem Service Bay/Technician | `SERVICE_ADVISOR`, `FOREMAN_QC`, `TECHNICIAN` |
| Tạo báo giá | `SERVICE_ADVISOR` |
| Xem báo giá | `CUSTOMER`, `SERVICE_ADVISOR`, `FOREMAN_QC` |
| Duyệt/từ chối báo giá | `CUSTOMER`, `SERVICE_ADVISOR` |
| Tạo Job Task | `SERVICE_ADVISOR`, `FOREMAN_QC` |
| Xem Job Task | `CUSTOMER` (Job Card thuộc khách), `SERVICE_ADVISOR`, `TECHNICIAN`, `FOREMAN_QC` |
| Cập nhật Job Task | `SERVICE_ADVISOR`, `TECHNICIAN`, `FOREMAN_QC` |
| Tạo phiếu QC | `FOREMAN_QC`, `SERVICE_ADVISOR` |
| Xem phiếu QC | `SERVICE_ADVISOR`, `FOREMAN_QC`, `TECHNICIAN` |
| Tạo Warranty Claim | `CUSTOMER` (VIN thuộc khách), `SERVICE_ADVISOR` |
| Xem Warranty Claim | `SERVICE_ADVISOR`; `CUSTOMER` chỉ xem claim gắn với xe thuộc tài khoản |
| Cập nhật Warranty Claim | `SERVICE_ADVISOR` |
| Tạo Customer Vehicle | `SERVICE_ADVISOR`, `ADMIN` |
| Tạo intake photo | `SERVICE_ADVISOR`, `FOREMAN_QC` |
| Xem Backorder theo Job Card | `SERVICE_ADVISOR`, `FOREMAN_QC`; `CUSTOMER` chỉ xem khi Job Card thuộc mình |

Các API không nêu riêng ở bảng trên vẫn yêu cầu đăng nhập theo cấu hình mặc định; `ROLE_USER` không được dùng thay cho role nghiệp vụ. Customer ownership được đối chiếu với `customerId` gắn trong Authentication; tài nguyên không thuộc khách được trả như không tồn tại.

## 6. Payload mẫu

Các ví dụ dưới đây dùng dữ liệu demo. Thay UUID mẫu bằng ID hợp lệ trong môi trường QA.

### Tạo Appointment

```http
POST /api/v1/services/appointments
```

```json
{
  "vin": "RL4BZ3CDX00000001",
  "appointmentDate": "2026-12-02T09:30:00",
  "mileageMilestone": 15000,
  "serviceType": "GENERAL_REPAIR",
  "items": [
    { "type": "OPERATION", "code": "BRAKE_INSPECTION" }
  ]
}
```

`CUSTOMER` không cần gửi `customerId`; backend lấy giá trị từ identity và kiểm tra VIN thuộc khách đang đăng nhập. `serviceType` hợp lệ trong luồng này: `PERIODIC_MAINTENANCE`, `GENERAL_REPAIR`. Model code phải là `COROLLA-CROSS`, `COROLLA-ALTIS`, hoặc `HILUX-REVO`; trạng thái, code, duration và giá không nhận từ client.

### Tạo Job Card từ Appointment

```http
POST /api/v1/services/job-cards/from-appointment/{appointmentId}
```

Body mẫu (VIN và khách hàng được lấy từ Appointment):

```json
{
  "serviceAdvisorId": "11111111-1111-4111-8111-111111111106",
  "foremanId": "11111111-1111-4111-8111-111111111107",
  "intakeOdometer": 15000,
  "fuelLevel": "HALF",
  "intakeImages": "[]",
  "initialSymptoms": "Bảo dưỡng định kỳ",
  "serviceType": "GENERAL_REPAIR"
}
```

### Tạo Job Task

```json
{
  "taskName": "Thay dầu động cơ",
  "standardLaborHours": 1.50,
  "hourlyRate": 300000,
  "status": "PENDING"
}
```

```http
POST /api/v1/services/job-cards/{jobCardId}/tasks
```

### Tạo Service Quotation từ danh sách phụ tùng

```http
POST /api/v1/services/job-cards/{jobCardId}/quotations/details
```

```json
{
  "parts": [
    {
      "partNumber": "OIL-001",
      "partName": "Engine Oil",
      "quantity": 4,
      "unitPrice": 250000
    }
  ],
  "taxRate": 0.10
}
```

`unitPrice` trong request được giữ để tương thích client, nhưng Workshop thay bằng `retailPrice` vừa lấy từ Parts trước khi tính `totalPartsCost` và lưu `partsItems`.

### Tạo QC Inspection

```http
POST /api/v1/services/job-cards/{jobCardId}/qc-inspections
```

```json
{
  "testDriveRequired": false,
  "checklistItems": "[]",
  "result": "PASSED",
  "failureReason": null
}
```

`checklistItems` được gửi dưới dạng chuỗi JSON. `result` nhận `PASSED` hoặc `FAILED`. Chỉ được tạo khi Job Card đang `QC_PENDING` và tất cả Job Task đã `FINISHED`; `inspectorId` lấy từ Authentication, không lấy từ body.

### Tạo Warranty Claim

```http
POST /api/v1/services/warranty-claims
```

```json
{
  "vin": "RL4BZ3CDX00000001",
  "customerName": "Khách hàng mẫu",
  "issueDescription": "Mô tả lỗi xe",
  "evidenceImages": "[\"https://example.test/anh-loi-1.jpg\"]"
}
```

Backend kiểm tra VIN tồn tại và thời hạn bảo hành trên xe tương ứng. `evidenceImages` được gửi dưới dạng chuỗi JSON.

## 7. JSON lỗi chuẩn

Body lỗi chuẩn là `ApiError` record `(int status, String code, String message, OffsetDateTime timestamp)` — field `code` có thể `null` để tương thích client cũ. Timestamp dùng `Asia/Ho_Chi_Minh` và có offset:

```json
{
  "status": 409,
  "code": "QUOTATION_INVALID_STATE",
  "message": "Báo giá vừa thay đổi trạng thái. Vui lòng tải lại báo giá.",
  "timestamp": "2026-12-01T10:49:31.585+07:00"
}
```

`WarrantyClaim.claimDate` cũng serialize theo giờ Việt Nam kèm `+07:00`; cột DB vẫn dùng kiểu hiện có, không yêu cầu migration timezone mới. Các mã lỗi thường gặp:

| HTTP status | Ý nghĩa |
| --- | --- |
| `400` | VIN không hợp lệ, payload hoặc trạng thái không hợp lệ |
| `401` | Thiếu/chưa đúng thông tin đăng nhập |
| `403` | Không đủ quyền truy cập |
| `404` | Không tìm thấy tài nguyên hoặc tài nguyên không thuộc khách hàng hiện tại |
| `409` | Vi phạm chuyển trạng thái hoặc quy tắc duyệt |
| `422` | VIN hợp lệ nhưng ngoài thời hạn bảo hành |
| `500` | Lỗi nội bộ máy chủ |
| `502` | OEM không truy cập được/response không hợp lệ hoặc Parts Service trả HTTP lỗi upstream ngoài xung đột |
| `503` | Không kết nối được Parts Service |

### Danh sách `code` nghiệp vụ

Các `code` được gán tập trung qua `BusinessException` và `GlobalExceptionHandler`:

| code | HTTP | Khi nào | Message trả về / ghi chú |
| --- | --- | --- | --- |
| `QUOTATION_INVALID_STATE` | `409` | Duyệt/từ chối báo giá ở trạng thái không hợp lệ | `Báo giá vừa thay đổi trạng thái. Vui lòng tải lại báo giá.` |
| `RESERVATION_VERSION_CONFLICT` | `409` | Parts trả `409` do version quotation không còn khớp | `Phụ tùng vừa được xưởng cập nhật hoặc phiên bản báo giá đã thay đổi. Vui lòng tải lại báo giá.` |
| `PARTS_RESERVATION_CONFLICT` | `409` | Parts trả `409` do conflict giữ chỗ khác | Message lấy từ response conflict của Parts; nội dung upstream có thể khác nhau. |
| `PARTS_UNAVAILABLE` | `503` | Workshop không kết nối được Parts Service | `Parts service is unavailable. Phụ tùng đang tạm gián đoạn. Vui lòng thử lại sau hoặc liên hệ cố vấn dịch vụ.` (message hiện còn phần tiếng Anh) |
| `SLOT_FULL` | `409` | Tạo Appointment vượt sức chứa khung giờ (xem §3 Appointments) | `Khung giờ bạn chọn đã đầy. Vui lòng chọn khung giờ khác.` |
| `CSAT_ALREADY_EXISTS` | `409` | Gửi CSAT lần hai cho cùng Job Card | `Bạn đã đánh giá lệnh sửa chữa này rồi.` |
| `VEHICLE_NOT_FOUND` | `404` | VIN không thuộc khách đang đăng nhập hoặc không tồn tại | `Không tìm thấy xe này trong tài khoản của bạn.` |

## 8. Kiểm tra và hướng dẫn QA

Lệnh chạy toàn bộ unit test Workshop:

```powershell
mvn -f backend\pom.xml -pl workshop-service -am clean test
```

Tại lần xác minh ngày **2026-12-01**, lệnh `mvn -f backend\pom.xml -pl workshop-service -am test` chạy thành công với **126 tests, 0 failures, 0 errors, 0 skipped**. Bộ test gồm các luồng ownership, state machine task/QC, tranh chấp tài nguyên, upload/cleanup MinIO, Parts reserve/release/backorder, CSAT, recall, maintenance, dashboard và ánh xạ lỗi upstream.

Lần xác minh ngày **2026-12-03** sau P2-08: cùng lệnh Maven chạy thành công với **151 tests, 0 failures, 0 errors, 0 skipped**.

### Customer Portal response additions

- Quotation trả `quotationVersion`, `createdAt`, `updatedAt`, `sentAt`, `partsReservedAt`,
  `customerRejectedAt`, `isCurrent`.
- Job Card trả `currentQuotationId`, `advisorPhone`, bay/technician và timestamp ISO-8601 có offset.
- Task trả `technicianName` và `bayNumber`; vehicle profile/history trả thông tin model, giao xe,
  số km dịch vụ, loại dịch vụ và đại lý.
- Public recall hợp nhất campaign nội bộ ACTIVE với OEM; nếu OEM lỗi nhưng nội bộ có dữ liệu,
  endpoint vẫn trả HTTP 200.

Runtime smoke ngày **2026-12-01** trên container đang chạy: anonymous `GET /` trả `401`; `service.advisor:password` gọi `/`, `/api/v1/services/service-bays` và `/api/v1/services/dashboard/summary` đều trả `200`. Customer `kh.nguyenvanan` đọc `/vehicles/mine`, `/warranty-claims/mine` và `/maintenance-reminders/mine` trả `200`; danh sách xe và reminders có 50 dòng, reminders có 50 VIN duy nhất, status hợp lệ và ngày ISO. Public recall check cho VIN `...00000050` trả `200`, `recallFound=true`, một campaign. Container Workshop và dependencies được báo healthy; GET ảnh demo trong MinIO trả `200 image/png`. Database chứa 50 VIN seed, 3.000 Job Card (2.991 history), 5.998 task và một intake photo. `docker compose ... config --quiet` và `git diff --check` đều thành công.

**Giới hạn của smoke:** container Workshop hiện healthy nhưng chưa được rebuild/restart sau các thay đổi source gần nhất. Vì vậy các HTTP smoke nêu trên chỉ xác minh image đang chạy và dependency hiện có, không xác minh source mới qua HTTP. Không thực hiện restart container/JAR trong lượt này. Chưa chạy authenticated end-to-end Mobile/WebSocket trên image mới.

Đây là unit test dùng mock repository, không thay thế kiểm thử tích hợp HTTP + PostgreSQL. Khi QA kiểm thử thủ công, cần chuẩn bị dữ liệu Job Card, báo giá, phiếu QC và bay trong database.

#### Checklist QA

| # | Kịch bản | Kết quả mong đợi |
| --- | --- | --- |
| 1 | Checkout Job Card `QC_PASSED`, có báo giá `APPROVED` và QC `PASSED`. | HTTP `200`; trả Invoice DTO; trạng thái thành `PAYMENT_PENDING`. |
| 2 | Checkout thiếu báo giá duyệt hoặc thiếu QC đạt. | HTTP `400`; trạng thái Job Card không đổi. |
| 3 | Gọi Checkout lại khi Job Card ở `PAYMENT_PENDING`, rồi kiểm tra khi ở `COMPLETED`. | HTTP `200`; trả cùng dữ liệu invoice DTO. Không có invoice record để kiểm tra vì MVP chưa lưu hóa đơn. |
| 4 | Gửi thêm field `total_amount` không đúng trong body. | Backend không dùng giá trị client gửi; tổng tiền phản hồi vẫn lấy từ báo giá đã duyệt trong database. |
| 5 | Gán technician/bay đang được task khác ở trạng thái chiếm dụng. | HTTP `409` với thông báo tài nguyên đang bận. |
| 6 | Gán lại tài nguyên hiện có cho chính task đó. | Không tự phát hiện xung đột với chính task. |
| 7 | Gán bay không tồn tại hoặc `is_active=false`. | HTTP `400`. |
| 8 | Gọi API không đăng nhập hoặc bằng role không được cấp quyền. | HTTP `401` hoặc `403` tương ứng. |
| 9 | Customer tạo Appointment gửi `id`, `customerId`/status giả mạo hoặc VIN của người khác. | ID khách hàng và status lấy từ identity/role; VIN ngoài quyền trả `404`; state khởi tạo `PENDING_CONFIRMATION`. |
| 10 | Customer xem lịch, hủy lịch không thuộc mình hoặc lịch đã qua trạng thái có thể hủy. | Chỉ trả lịch của mình; lịch khác trả `404`; state không hợp lệ trả `409`. |
| 11 | Customer xem tasks/claims của Job Card hoặc VIN không thuộc mình. | Không lộ dữ liệu; trả `404`. |
| 12 | Gửi báo giá `DRAFT` và gửi lại báo giá đã đổi trạng thái. | Lần đầu `SENT_TO_CUSTOMER`; lần sau trả `409`. |
| 13 | Gọi `/public/recalls/check/{vin}` không có credentials. | Endpoint public trả thông tin chiến dịch, không có dữ liệu chủ xe. |
| 14 | Gửi CORS preflight từ `localhost:5173`, `5174`, `5175` với các method được cấu hình. | Preflight được chấp nhận; origin khác không được cấp CORS. |
| 15 | Customer xem hồ sơ xe/lịch sử bằng VIN của mình và của khách khác. | VIN của mình trả `200`; VIN khác trả `404`. |
| 16 | Lịch sử xe có Job Card hoàn tất với báo giá duyệt, chưa duyệt, và nhiều báo giá duyệt. | Chỉ trả Job Card có `APPROVED`; `totalAmount` lấy từ báo giá duyệt mới nhất; `services` gồm tên task. |
| 17 | Tạo Job Card, chuyển trạng thái, gửi lại trạng thái cũ và checkout. | Job Card mới ở `INTAKE`; thêm đúng một history cho mỗi lần đổi thực tế; giữ `changedBy`/`changedAt`. |
| 18 | GET danh sách/chi tiết Job Card có bay và nhân sự đã khai báo trong `workshop_personnel`. | Response có `promisedAt`, `bayNumber`, `advisorName`, `technicianNames`, `statusHistory`. |
| 19 | Hủy Job Card đang hoạt động, hủy Job Card đã hoàn tất hoặc hủy lần hai. | Hủy thành công ghi `CANCELLED` và lý do; các trường hợp bị chặn trả `409`. |
| 20 | Handover Job Card `PAYMENT_PENDING`; thử handover từ trạng thái khác. | Thành công chuyển `COMPLETED` và ghi history; trạng thái khác trả `409`. |
| 21 | Lấy danh sách Service Bay và Technician khi có task chiếm dụng. | Trả đúng `BUSY`, `AVAILABLE`, `INACTIVE`; chỉ trả nhân sự role `TECHNICIAN`. |
| 22 | Duyệt quotation có item phụ tùng và thử thiếu tồn (Parts `409`). | Thành công chỉ khi reserve thành công; `409` không đổi trạng thái sang `APPROVED`, response hiển thị shortage. |
| 23 | KTV A yêu cầu danh sách task của KTV B hoặc cập nhật task của KTV B. | `403`; KTV chỉ thấy và cập nhật task được gán cho chính mình. |
| 24 | Gán task vào KTV/bay đồng thời từ hai request. | Các request tranh chấp được serialize bằng row lock; một request bị `409` nếu tài nguyên đã bận. |
| 25 | Chuyển Job Card sang `QC_PENDING` khi còn task chưa `FINISHED`; hoặc tạo QC khi chưa `QC_PENDING`. | `409`; không đổi Job Card/không tạo inspection. |
| 26 | Tạo QC khi đủ điều kiện rồi thử `QC_PASSED` sau khi inspection mới nhất là `FAILED`. | `409`; kết quả cũ `PASSED` không được dùng thay inspection mới nhất. |
| 27 | Tải ảnh không hỗ trợ/quá 10 MB, hoặc làm DB metadata thất bại sau upload. | Upload bị từ chối; nếu ghi DB lỗi thì object upload được dọn khỏi MinIO. |
| 28 | Gọi `/job-cards/technician-tasks` bằng hai KTV Basic riêng. | Mỗi KTV chỉ thấy task của mình; kết quả không phụ thuộc `technicianId` giả mạo từ KTV. |
| 29 | Tạo revision từ quotation đã duyệt rồi approve lại. | Giữ `quotationId`, tăng `quotationVersion`; Parts thay reservation theo version mới. |
| 30 | Hủy Job Card có quotation đã reserve. | Workshop gọi release với đúng `quotationId`/version trước khi lưu `CANCELLED`; lỗi Parts thì không lưu hủy. |

Để kiểm thử điều phối, lấy `bay_id` đang hoạt động từ `service_bays`. Cần có hai task khác nhau để xác nhận một task đang chiếm dụng tài nguyên sẽ chặn task còn lại.

#### Lưu ý về migration

Migration `007_workshop_completion.sql` chuyển các trường sau sang JSONB:

- `checklist_items`
- `parts_items`
- `evidence_images`

Migration `010_workshop_quotation_version.sql` thêm `service_quotations.quotation_version` (mặc định `1`) để Parts nhận diện và thay reservation theo phiên bản báo giá.

| Migration `013_workshop_recall_remedy.sql` | Tạo/thêm trường `remedy_type` & `completion_status` cho bảng recall: |
| --- | --- |
| `ALTER TABLE public.recall_campaigns` | `ADD COLUMN IF NOT EXISTS remedy_type VARCHAR(32)` |
| `ALTER TABLE public.recall_campaign_vins` | `ADD COLUMN IF NOT EXISTS completion_status VARCHAR(32) NOT NULL DEFAULT 'NOT_STARTED'` |
| `UPDATE public.recall_campaign_vins` | `SET completion_status = 'NOT_STARTED' WHERE completion_status IS NULL` |
| `UPDATE public.recall_campaigns` | `SET remedy_type = 'REPLACE_ALL' WHERE campaign_code = 'RECALL-DEMO-001'` |

## Ví dụ JSON các API P2

### W3 - Gói bảo dưỡng

```http
GET /api/v1/services/maintenance-packages?mileageMilestone=10000&model=COROLLA-CROSS
```

```json
[
  {
    "code": "MAINT-10000",
    "name": "Bảo dưỡng 10.000 km",
    "mileageMilestone": 10000,
    "estimatedCost": 1275000,
    "recommendedItems": "[\"Thay dầu động cơ\",\"Thay lọc dầu\"]",
    "active": true,
    "operations": [
      {
        "operationCode": "OIL_CHANGE",
        "name": "Thay dầu động cơ",
        "category": "ENGINE",
        "standardLaborHours": 0.5,
        "defaultHourlyRate": 350000,
        "model": null,
        "active": true
      }
    ]
  }
]
```

`recommendedItems` được giữ nguyên để tương thích client cũ. Danh mục thao tác chuẩn có thể tra cứu độc lập:

Khi truyền `model`, `estimatedCost` được thay bằng giá riêng của model, tính từ tổng tiền công thao tác và snapshot giá phụ tùng mẫu trong Parts catalog. Không truyền `model` thì `estimatedCost` là trung bình của ba giá model mẫu. Các SKU mẫu có `fitment_verified=false`; không dùng làm giá/fitment production.

```http
GET /api/v1/services/service-operations?model=COROLLA-CROSS
```

`model` nhận mã chuẩn `COROLLA-CROSS`, `COROLLA-ALTIS` hoặc `HILUX-REVO`. Khi có model, kết quả gồm thao tác dùng chung và thao tác riêng của model đó; thao tác của model khác bị loại. Bỏ `model` chỉ trả thao tác dùng chung. Migration `020_workshop_seed_vehicle_models.sql` thêm hai thao tác mẫu cho mỗi model; giờ công và đơn giá theo giờ trong seed chỉ mang tính minh họa, cần được nghiệp vụ duyệt trước khi áp dụng giá thực tế.

```json
{
  "code": "MAINT-60000",
  "name": "Bảo dưỡng 60.000 km",
  "mileageMilestone": 60000,
  "description": "Bảo dưỡng lớn",
  "estimatedCost": 7500000,
  "recommendedItems": ["Thay dầu", "Kiểm tra phanh"],
  "active": true
}
```

### W9 - Campaign triệu hồi

```json
{
  "campaignCode": "RECALL-2026-001",
  "title": "Kiểm tra hệ thống phanh",
  "description": "Chiến dịch kiểm tra miễn phí",
  "defaultTaskName": "Hạng mục triệu hồi: kiểm tra phanh",
  "status": "ACTIVE",
  "remedyType": "REPLACE_ALL",
  "vins": ["RL4BZ3CDX00000001", "RL4BZ3CDX00000002"]
}
```

`remedyType` là field optional (nullable) trên campaign; giá trị hợp lệ: `REPLACE_ALL`, `INSPECT_AND_REPLACE`, `SOFTWARE_UPDATE`, `INSPECT_ONLY`. Mặc định `REPLACE_ALL` nếu không truyền (xem §3.5). Campaign có `completionStatus` theo VIN (mặc định `NOT_STARTED`).

```http
POST /api/v1/services/recalls/campaigns/{id}/invite
Content-Type: application/json
```

```json
{ "vins": ["RL4BZ3CDX00000001"] }
```

Để mời toàn bộ VIN chưa mời, gửi body rỗng hoặc `{ "vins": [] }`. Response trả các dòng VIN với `invited=true` và `invitedAt`.

### W10 - Tự gắn task triệu hồi

Khi tạo Job Card cho VIN thuộc campaign `ACTIVE` và chưa `resolved`, response Job Card sẽ kèm task được tạo tự động:

```json
{
  "taskName": "Hạng mục triệu hồi: kiểm tra phanh",
  "standardLaborHours": 0,
  "hourlyRate": 0,
  "status": "PENDING"
}
```

Nếu Job Card đã có task cùng hạng mục triệu hồi, Workshop bỏ qua và không tạo task trùng.

### W12 - Nhắc bảo dưỡng

```http
GET /api/v1/services/maintenance-reminders/mine
```

```json
[
  {
    "vin": "RL4BZ3CDX00000001",
    "brand": "Toyota",
    "model": "Vios",
    "currentMileage": 4800,
    "expectedMileage": 5000,
    "expectedDate": "2027-05-15",
    "status": "DUE_SOON"
  }
]
```

`expectedMileage` là mốc active nhỏ nhất lớn hơn số km của lần COMPLETED/CLOSED gần nhất; nếu không còn mốc phù hợp, hệ thống dự phòng cộng 5.000 km.

**Quy tắc `nextServiceKm`**: lấy mốc nhỏ nhất trong maintenance package đang active lớn hơn `currentMileage`; nếu không có thì dùng `((currentMileage / 5000) + 1) * 5000`. Ví dụ: 0 → 5000; 6.000 → 10.000; 12.000 → 15.000; 15.000 → 20.000. Reminder hiện chọn mốc dựa trên odometer của Job Card hoàn tất gần nhất, còn `nextServiceKm` dựa trên mileage hiện tại; cần kiểm tra/tách rõ hai giá trị khi mileage đã tăng sau lần bảo dưỡng để bảo đảm chúng không lệch.

Reminder trả tối đa một dòng cho mỗi xe/VIN trong danh sách xe của khách; `status` thuộc `OVERDUE`, `DUE_SOON`, `UPCOMING`; `expectedDate` là ngày ISO `yyyy-MM-dd`; khách chưa có xe nhận `200 []`. Cần chuẩn hóa `LocalDate.now()` trong service về `Asia/Ho_Chi_Minh` để tránh lệch ngày ở thời điểm gần nửa đêm UTC.

### W13 - CSAT

```http
POST /api/v1/services/job-cards/{id}/csat
Content-Type: application/json
```

```json
{ "rating": 5, "comment": "Nhân viên tư vấn tốt, giao xe đúng hẹn." }
```

```json
{
  "jobCardId": "8b5b2a1e-1c2a-4f2c-9a7a-7b5d7cb91c31",
  "rating": 5,
  "comment": "Nhân viên tư vấn tốt, giao xe đúng hẹn.",
  "submittedBy": "customer",
  "createdAt": "2026-11-15T10:00:00+07:00"
}
```

Customer chỉ được đọc/gửi CSAT cho Job Card thuộc tài khoản của mình; tài nguyên khác trả `404`.

### W14 - Dashboard

```http
GET /api/v1/services/dashboard/summary?from=2026-11-01&to=2026-11-15T23:59:59
```

```json
{
  "totalJobCards": 12,
  "jobCardsByStatus": { "COMPLETED": 6, "IN_PROGRESS": 3 },
  "baysByStatus": { "AVAILABLE": 18, "BUSY": 5, "INACTIVE": 2 },
  "totalRevenue": 84500000,
  "averageCsat": 4.5,
  "csatCount": 8
}
```

Khoảng thời gian chỉ lọc doanh thu theo thời điểm approve quotation và CSAT theo `createdAt`; mỗi Job Card chỉ lấy quotation APPROVED có `quotationVersion` mới nhất.

Không có `from/to` thì Dashboard gọi query tổng hợp không lọc ngày, không truyền tham số null vào SQL native. Khi có ít nhất một bound, query doanh thu CAST tham số sang `timestamp` (đúng kiểu `customer_approved_at` trong PostgreSQL); `from` inclusive, `to` exclusive. Query native có `IS NULL` đã được rà soát và không còn tham số thời gian không định kiểu.

## Giới hạn MVP/P2

- Chưa có Finance/payment thật hoặc invoice lưu bền vững.
- Chưa gửi email/SMS cho recall invitation.
- Đã có Parts issue vật lý best-effort khi Job Card vào `IN_PROGRESS` với requestId idempotent;
- Đã có Parts backorder create/query theo Job Card; nhận hàng và auto-reserve vẫn phụ thuộc Parts Service.

### Ảnh tiếp nhận xe

`POST /api/v1/services/job-cards/{id}/intake-photos` nhận `multipart/form-data` với tối đa
5 part tên `files`, mỗi ảnh tối đa 10 MB. Chỉ chấp nhận `image/jpeg`, `image/png` và
`image/webp` sau khi đối chiếu chữ ký nội dung; ảnh được lưu trên MinIO tại
`job-cards/{jobCardId}/intake/{uuid}.{ext}`. Endpoint dành cho `SERVICE_ADVISOR` và
`FOREMAN_QC`, trả về `JobCardResponse` có thêm mảng `intakePhotos`. Nếu ghi metadata DB thất
bại, các object đã upload được xóa. URL response luôn được dựng từ `objectKey` và
`MINIO_PUBLIC_URL`, không dùng hostname nội bộ `minio`.

Compose khởi tạo idempotent bucket `mekong-workshop`, policy public-read chỉ cho prefix
`job-cards/*` và ảnh PNG demo của Job Card `JC-DEMO-VIOS-001`. Đặt `MINIO_PUBLIC_URL` trong
`devops/docker/.env` thành origin mà trình duyệt/điện thoại có thể truy cập khi thử qua LAN.

Ví dụ:

```bash
curl -u service.advisor:password -X POST \
  -F "files=@vehicle-front.jpg;type=image/jpeg" \
  http://localhost:8084/api/v1/services/job-cards/{id}/intake-photos
```

Workshop dùng `MINIO_ENDPOINT` để kết nối nội bộ và `MINIO_PUBLIC_URL` để tạo URL public.
Basic Auth cùng tài khoản demo chỉ được bật ngoài profile `prod`; `prod` bắt buộc cấu hình
`WORKSHOP_JWT_JWK_SET_URI`, `WORKSHOP_JWT_ISSUER` và `WORKSHOP_JWT_AUDIENCE`.

Điều phối task khóa dòng task, nhân sự và khoang trước khi kiểm tra sức chứa;
KTV chỉ nhận task `TECHNICIAN` được gán cho chính mình. Task chỉ chuyển theo luồng
`PENDING/DISPATCHED → IN_PROGRESS ↔ PAUSED → FINISHED`; Job Card chỉ được vào `QC_PENDING`
khi mọi task hoàn tất. Chỉ tạo QC khi Job Card đang `QC_PENDING`, inspector lấy từ tài khoản
đăng nhập, và chuyển `QC_PASSED` phải dựa trên kết quả lần kiểm tra mới nhất.

Dashboard tổng hợp số lượng, doanh thu và CSAT tại database; các báo cáo theo ngày chi tiết
hoặc utilization lịch sử từng bay vẫn nằm ngoài phạm vi hiện tại.

### Các điểm cần xử lý trước nghiệm thu/production

1. Tạo/đồng bộ Identity user KTV B với UUID riêng `11111111-1111-4111-8111-111111111112` và role Technician; không dùng `...1109` vì đó là tài khoản kho xe.
2. Bọc việc kiểm tra capacity và tạo Appointment trong cơ chế khóa theo slot/transaction để `SLOT_FULL` không bị race khi nhiều request đồng thời.
3. Chặn `PATCH /job-cards/{id}/status` đi thẳng `QC_PASSED → PAYMENT_PENDING` nếu chưa có quotation duyệt; hiện Checkout mới kiểm tra báo giá.
4. Bỏ fallback hard-coded customer `...1201` khi tạo Customer Vehicle; bắt buộc xác định owner hợp lệ theo hồ sơ khách.
5. Đồng nhất cách xác định mileage cơ sở giữa `nextServiceKm` và reminder; chuẩn hóa `LocalDate.now()` theo múi giờ Việt Nam.
6. Chuẩn hóa message `PARTS_UNAVAILABLE` hoàn toàn tiếng Việt; message `PARTS_RESERVATION_CONFLICT` hiện có thể phụ thuộc response upstream.
7. Rebuild/redeploy Workshop rồi chạy HTTP + PostgreSQL + MinIO + Mobile/WebSocket smoke trên đúng image source đã kiểm thử. Container hiện healthy nhưng là image cũ hơn source mới nhất.
8. Finance/payment, hóa đơn lưu bền vững và gửi email/SMS recall chưa nằm trong triển khai hiện tại.

Các migration Workshop sau nền tảng `008_workshop_vehicle_job_card_timeline.sql` gồm `009_workshop_job_card_cancellation.sql`, `010_workshop_quotation_version.sql`, `011_workshop_p2_features.sql`, `012_workshop_intake_photos.sql`, `013_workshop_recall_remedy.sql`, `014_workshop_personnel_auth.sql`, `015_workshop_history_indexes.sql`, `017_workshop_staff_intake.sql`, `018_workshop_quotation_timestamps.sql`, `019_workshop_service_operations.sql` và `020_workshop_seed_vehicle_models.sql`. Migration 015 thêm index cho lịch sử Job Card theo VIN/trạng thái, quotation duyệt và task theo Job Card; migration 018 thêm mốc gửi/giữ phụ tùng và backfill `sent_at`; migration 019 tạo danh mục thao tác chuẩn, liên kết gói bảo dưỡng và seed dữ liệu mẫu, đồng thời thêm `operation_code` cho task; migration 020 seed thao tác theo model, liên kết các mốc bảo dưỡng và lưu giá mẫu riêng theo model từ giờ công + giá phụ tùng snapshot. Compose quét migration Workshop theo số thứ tự trước khi chạy seed dev; seed Mobile/history được chạy kể cả khi đã có đủ 50 xe.