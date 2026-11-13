# Workshop Service - Quản lý dịch vụ và bảo hành

## Thông tin module

| Mục | Thông tin |
| --- | --- |
| Người thực hiện | Bình (SV04) |
| Nhánh Git | `feature/workshop-service` |
| Cổng chạy | `8084` |
| Công nghệ | Java 21, Spring Boot 3.5.16, PostgreSQL 17 |
| Database | `mekong_workshop` |
| Triển khai | Docker |

## 1. Trạng thái phát triển

Module `workshop-service` đã hoàn thiện 6 phân hệ nghiệp vụ cốt lõi:

### Dữ liệu xe cơ bản

Dữ liệu xe cơ bản (Seed Data & Mock Data)

Khóa ngoại & Validation VIN: Tự động kiểm tra tính tồn tại của mã VIN trong CSDL mekong_workshop trước khi khởi tạo Đặt hẹn hay Lệnh sửa chữa.

Dữ liệu mẫu 3 dòng xe chủ đạo:

Toyota Vios (Sedan 5 chỗ) - VIN Mẫu: RL4BZ3CDX00000001

Toyota Fortuner (SUV 7 chỗ) - VIN Mẫu: RL4BZ3CDX00000002

Toyota Hilux (Bán tải Pick-up 5 chỗ) - VIN Mẫu: RL4BZ3CDX00000003

### Các phân hệ nghiệp vụ

| Phân hệ | Chức năng đã hoàn thiện |
| --- | --- |
| Appointments | Tạo mới, xem danh sách, lọc theo VIN, cập nhật `RESCHEDULED` hoặc `CANCELLED`, chuyển sang Job Card tự động lấy VIN và khách hàng. |
| Job Cards | Tạo trực tiếp hoặc từ Appointment, kiểm tra luồng trạng thái, gán cố vấn dịch vụ và đội trưởng, tự động cập nhật thời gian. |
| Job Tasks | Thêm công việc, gán kỹ thuật viên và khoang sửa chữa, cập nhật trạng thái, tính lại tiền công. |
| Service Quotations | Lưu danh mục phụ tùng dạng JSONB, tính tiền công/phụ tùng/thuế/tổng tiền, duyệt và từ chối báo giá. |
| QC Inspections | Lưu checklist dạng JSONB, ghi nhận `PASSED/FAILED`, khóa hoàn tất Job Card khi chưa có QC đạt. |
| Warranty Claims | Kiểm tra VIN và ngày hết hạn bảo hành, lưu minh chứng lỗi dạng JSONB. |

## 2. Khởi chạy

```bash
cd devops/docker
docker compose up -d postgres database-init
docker compose build workshop-service
docker compose up -d workshop-service
```

### Kiểm tra trạng thái service

Khi chưa đăng nhập, endpoint `/` yêu cầu xác thực Basic Auth.

```http
GET /
Authorization: Basic base64(username:password)
```

Response mong đợi:

```json
{
  "service": "workshop-service",
  "status": "UP"
}
```

Khi chạy trên Docker, service sử dụng PostgreSQL qua hostname `postgres`, Mock OEM qua `http://mockoon-oem:3001` và lắng nghe cổng nội bộ `8084`.

## 3. Danh sách API

Base URL:

```text
http://localhost:8084/api/v1/services
```

### Appointments

| Method | Endpoint | Mô tả |
| --- | --- | --- |
| `POST` | `/appointments` | Tạo lịch hẹn |
| `GET` | `/appointments` | Lấy danh sách |
| `GET` | `/appointments?vin={vin}` | Lọc theo VIN |
| `PATCH` | `/appointments/{id}/status?status={CANCELLED\|RESCHEDULED}` | Cập nhật trạng thái |

### Job Cards

| Method | Endpoint | Mô tả |
| --- | --- | --- |
| `POST` | `/job-cards` | Tạo Job Card |
| `POST` | `/job-cards/from-appointment/{appointmentId}` | Tạo Job Card từ Appointment; VIN và customer được lấy từ Appointment |
| `GET` | `/job-cards` | Lấy danh sách Job Card |
| `GET` | `/job-cards?vin={vin}` | Lọc Job Card theo VIN |
| `GET` | `/job-cards/{id}` | Lấy chi tiết Job Card |
| `PATCH` | `/job-cards/{id}/status?status={status}` | Cập nhật trạng thái |
| `PATCH` | `/job-cards/{id}/assignment?serviceAdvisorId={id}&foremanId={id}` | Gán Service Advisor và Foreman |
| `POST` | `/job-cards/{id}/checkout` | Kiểm tra báo giá đã duyệt và QC đạt, chuyển Job Card sang `PAYMENT_PENDING`, trả Invoice DTO |

Checkout hiện tạo Invoice DTO từ báo giá đã duyệt trong Workshop; không nhận tổng tiền từ request body và chưa ghi hóa đơn vào Finance. Gọi lại khi Job Card đã ở `PAYMENT_PENDING` hoặc `COMPLETED` trả lại cùng dữ liệu hóa đơn tổng hợp, không tạo bản ghi mới. Xác nhận thanh toán và tích hợp lưu hóa đơn với Finance chưa nằm trong MVP này.

### Job Tasks

| Method | Endpoint | Mô tả |
| --- | --- | --- |
| `POST` | `/job-cards/{jobCardId}/tasks` | Thêm công việc |
| `GET` | `/job-cards/{jobCardId}/tasks` | Lấy danh sách công việc |
| `PATCH` | `/job-cards/{jobCardId}/tasks/{taskId}/status?status={status}` | Cập nhật trạng thái |
| `PATCH` | `/job-cards/{jobCardId}/tasks/{taskId}/complete` | Hoàn thành công việc |
| `PATCH` | `/job-cards/{jobCardId}/tasks/{taskId}/assignment?technicianId={id}&bayId={bay}` | Gán kỹ thuật viên và khoang sửa chữa |

### Service Quotations

| Method | Endpoint | Mô tả |
| --- | --- | --- |
| `POST` | `/job-cards/{jobCardId}/quotations?partsCost={amount}&taxRate={rate}` | Tạo báo giá từ tổng chi phí phụ tùng |
| `POST` | `/job-cards/{jobCardId}/quotations/details` | Tạo báo giá từ danh sách phụ tùng chi tiết |
| `GET` | `/job-cards/{jobCardId}/quotations` | Lấy báo giá của Job Card |
| `PATCH` | `/quotations/{quotationId}/approve` | Khách duyệt báo giá |
| `PATCH` | `/quotations/{quotationId}/reject?reason={reason}` | Khách từ chối báo giá |

### QC Inspections

| Method | Endpoint | Mô tả |
| --- | --- | --- |
| `POST` | `/job-cards/{jobCardId}/qc-inspections` | Tạo phiếu QC |
| `GET` | `/job-cards/{jobCardId}/qc-inspections` | Lấy danh sách phiếu QC |

### Warranty Claims

| Method | Endpoint | Mô tả |
| --- | --- | --- |
| `POST` | `/warranty-claims` | Tạo yêu cầu bảo hành |
| `GET` | `/warranty-claims` | Lấy danh sách yêu cầu |
| `GET` | `/warranty-claims?vin={vin}` | Lọc yêu cầu theo VIN |
| `PATCH` | `/warranty-claims/{id}/status?status={status}` | Cập nhật trạng thái |

### Tra cứu triệu hồi

| Method | Endpoint | Mô tả |
| --- | --- | --- |
| `GET` | `/recalls/check/{vin}` | Tra cứu chiến dịch triệu hồi từ OEM theo VIN; khách hàng chỉ được tra cứu xe thuộc tài khoản của mình. Trả `recallFound` cùng chi tiết chiến dịch khi xe bị ảnh hưởng. |

Khi nhân viên quét/nhập VIN ở màn hình tiếp nhận, frontend cần gọi API này trước khi lập Job Card và hiển thị cảnh báo cùng mã chiến dịch, phụ tùng yêu cầu và số giờ công nếu `recallFound=true`. Nếu OEM không truy cập được hoặc trả dữ liệu không hợp lệ, API trả lỗi `502`; không được hiểu lỗi này là xe không thuộc diện triệu hồi. Cấu hình URL qua `OEM_MOCK_URL`.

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

## 4. Quy tắc trạng thái

### Phạm vi dữ liệu tài khoản khách hàng demo

Tài khoản Basic Auth `customer` chỉ được xem lệnh sửa chữa và báo giá thuộc `customer_id` được cấu hình trong `WORKSHOP_DEMO_CUSTOMER_ID` (mặc định trùng với khách hàng mẫu trong `workshop_seed.sql`). Các tài khoản khách hàng không được liên kết với chủ xe sẽ bị từ chối, không được xem danh sách toàn hệ thống. Khi tích hợp xác thực với `identity-service`, cần thay ánh xạ demo này bằng `customer_id` lấy từ thông tin định danh đã xác thực.

Chạy kiểm thử backend bằng `mvn -f backend/pom.xml -pl workshop-service -am test`.

### Luồng xử lý dịch vụ

Luồng nghiệp vụ chính của module:

```text
Appointment
  -> Job Card
  -> Job Task
  -> Service Quotation
  -> Thực hiện sửa chữa
  -> QC Inspection
  -> Thanh toán/Hoàn tất Job Card
```

Khi chuyển Appointment sang Job Card:

1. Job Card lấy VIN từ Appointment.
2. Job Card lấy thông tin khách hàng liên quan.
3. Service Advisor có thể tiếp tục tạo công việc và báo giá.
4. Job Task được gán kỹ thuật viên và khoang sửa chữa.
5. QC Inspection bắt buộc đạt `PASSED` trước khi Job Card có thể hoàn tất.

Các thành phần dữ liệu dạng danh sách có cấu trúc phức tạp được lưu dưới dạng JSONB:

| Trường | Phân hệ |
| --- | --- |
| `checklist_items` | QC Inspection |
| `parts_items` | Service Quotation |
| `evidence_images` | Warranty Claim |

### Appointment

Các trạng thái hợp lệ: `BOOKED`, `ARRIVED`, `RESCHEDULED`, `CANCELLED`.

API cập nhật chỉ cho phép chuyển sang `RESCHEDULED` hoặc `CANCELLED`. Một Appointment đã `CANCELLED` không thể thay đổi tiếp.

### Job Card

Các trạng thái hợp lệ:

```text
INTAKE -> QUOTED -> CUSTOMER_APPROVED -> IN_PROGRESS
       -> QC_PENDING -> QC_PASSED -> PAYMENT_PENDING
       -> COMPLETED -> CLOSED
```

Hệ thống chặn trạng thái nhảy cóc. Trạng thái mặc định: `INTAKE`. Khi chuyển sang `COMPLETED` hoặc `CLOSED`, backend tự cập nhật `endTime`.

### Job Task

Các trạng thái hợp lệ:

```text
PENDING -> DISPATCHED -> IN_PROGRESS -> FINISHED
                              |
                              -> PAUSED -> IN_PROGRESS
```

`COMPLETED` từ phía client được backend ánh xạ thành `FINISHED`.

- Chuyển sang `IN_PROGRESS`: tự đặt `startedAt`.
- Chuyển sang `FINISHED`: tự đặt `finishedAt`.
- Khi `FINISHED`: tính lại tổng tiền công của các báo giá chưa duyệt/từ chối.

### Service Quotation

Các trạng thái hợp lệ: `DRAFT`, `SENT_TO_CUSTOMER`, `PARTIALLY_APPROVED`, `APPROVED`, `REJECTED`.

- Báo giá mới mặc định là `DRAFT`.
- Có thể duyệt báo giá ở trạng thái `DRAFT`, `SENT_TO_CUSTOMER` hoặc `PARTIALLY_APPROVED`.
- Báo giá đã `APPROVED` không thể duyệt lại.
- Báo giá đã `APPROVED` không thể từ chối.
- `reject` lưu lý do vào `rejectionReason`.

## 5. Phân quyền Basic Auth

| Username | Password | Role |
| --- | --- | --- |
| `user` | `password` | `ROLE_USER` |
| `advisor` | `password` | `ROLE_SERVICE_ADVISOR` |
| `technician` | `password` | `ROLE_TECHNICIAN` |
| `customer` | `password` | `ROLE_CUSTOMER` |
| `foreman` | `password` | `ROLE_FOREMAN_QC` |

Tài khoản trên là tài khoản in-memory dành cho môi trường phát triển và demo. Khi triển khai production cần thay bằng nguồn người dùng/JWT của hệ thống identity.

## 6. Payload mẫu

### Tạo báo giá từ danh sách phụ tùng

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

Endpoint:

```http
POST /api/v1/services/job-cards/{jobCardId}/quotations/details
```

### Tạo yêu cầu bảo hành

```json
{
  "vin": "RL4BZ3CDX00000001",
  "customerName": "Khách hàng mẫu",
  "issueDescription": "Mô tả lỗi xe",
  "evidenceImages": "[\"https://.../anh-loi-1.jpg\"]"
}
```

Backend kiểm tra VIN tồn tại và ngày hết hạn bảo hành trên xe tương ứng.

## 7. JSON lỗi chuẩn

```json
{
  "status": 409,
  "message": "Job card cannot be completed without a PASSED QC inspection",
  "timestamp": "2026-11-05T11:49:31.585"
}
```

Các mã lỗi phổ biến:

| HTTP status | Ý nghĩa |
| --- | --- |
| `400` | VIN không hợp lệ, payload hoặc trạng thái không hợp lệ |
| `401` | Thiếu/chưa đúng thông tin đăng nhập |
| `403` | Không đủ quyền truy cập |
| `409` | Vi phạm luồng nghiệp vụ hoặc duyệt trạng thái |
| `422` | VIN hợp lệ nhưng ngoài thời hạn bảo hành |
| `500` | Lỗi nội bộ máy chủ |

## 8. Kiểm tra đã thực hiện

- Maven `clean test`: build thành công.
- Workshop container chạy ổn định trên cổng `8084`.
- VIN hợp lệ trả dữ liệu thành công; VIN sai hoặc không tồn tại trả `400`.
- Báo giá chi tiết từ danh sách phụ tùng trả `200`.
- Job Card chuyển sang `COMPLETED` khi chưa có QC đạt trả `409`.
- Migration `007_workshop_completion.sql` đã chuyển các trường sau sang JSONB:
  - `checklist_items`
  - `parts_items`
  - `evidence_images`