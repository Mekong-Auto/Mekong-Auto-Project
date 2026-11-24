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
| CORS local | `http://localhost:5173`, `5174`, `5175`; methods `GET`, `POST`, `PUT`, `PATCH`, `DELETE`, `OPTIONS` |
| Cập nhật tài liệu | 2026-11-14 |

| Múi giờ (Timezone) | `Asia/Ho_Chi_Minh` (local time, không offset) cho tất cả `LocalDateTime` API (`appointmentDate`, `claimDate`, `customerApprovedAt`, `statusHistory.changedAt`, `issuedAt`, v.v.). BE cấu hình Jackson `Asia/Ho_Chi_Minh`; nếu đổi sang offset thì đổi một lần và ghi vào SPEC để FE cập nhật test.

## 1. Phạm vi và trạng thái

Các tính năng dưới đây mô tả phạm vi hiện có, không đồng nghĩa mọi luồng đã được tích hợp end-to-end hoặc sẵn sàng production.

### Dữ liệu xe mẫu

VIN được kiểm tra theo độ dài 17 ký tự và phải có trong `customer_vehicles` ở các luồng tạo Job Card. Dữ liệu seed gồm:

| Dòng xe | VIN mẫu |
| --- | --- |
| Toyota Vios | `RL4BZ3CDX00000001` |
| Toyota Fortuner | `RL4BZ3CDX00000002` |
| Toyota Hilux | `RL4BZ3CDX00000003` |

### Tính năng hiện có

| Phân hệ | Phạm vi hiện có | Trạng thái |
| --- | --- | --- |
| Appointments | Tạo lịch, xem/phân trang lịch của khách, lọc theo VIN, khách tự hủy khi `BOOKED`; tạo Job Card từ lịch hẹn. | MVP |
| Job Cards | Tạo, truy vấn, gán nhân sự, ETA `promisedAt`, timeline trạng thái, hủy Job Card và bàn giao xe sau thanh toán. | MVP |
| Job Tasks | Tạo task, cập nhật trạng thái, gán kỹ thuật viên/khoang và tính lại tiền công. | MVP |
| Service Quotations | Tạo báo giá, lưu danh mục phụ tùng JSONB, tính chi phí/thuế, gửi, duyệt hoặc từ chối; duy trì `quotationVersion`. | MVP |
| Parts reservation | Reserve All-or-Nothing khi duyệt báo giá; release reservation trước khi hủy Job Card; versioned replacement khi sửa báo giá đã duyệt. | Client đã tích hợp theo contract; cần Parts Service chạy và expose API tương ứng |
| Parts backorder | Tạo và tra cứu đơn đặt bù theo Job Card khi Parts trả thiếu hàng; hiển thị trạng thái đơn và ngày dự kiến nhận. | Client/API Workshop đã tích hợp; phụ thuộc Backorder API của Parts |
| QC Inspections | Lưu checklist JSONB và kết quả `PASSED`/`FAILED`; QC đạt là điều kiện cho các bước cuối quy trình. | MVP |
| Warranty Claims | Tạo/cập nhật yêu cầu bảo hành, kiểm tra VIN và thời hạn bảo hành, lưu minh chứng JSONB. | MVP |
| Tra cứu triệu hồi | Tra cứu chiến dịch OEM theo VIN; customer route kiểm tra chủ xe, public route chỉ trả chiến dịch. | Mock OEM |
| Điều phối thông minh | Chặn gán trùng tài nguyên đang bận; kiểm tra khoang tồn tại và đang hoạt động. | MVP; chưa chống tranh chấp đồng thời |
| Tài nguyên điều phối | Liệt kê Service Bay và Technician kèm trạng thái `AVAILABLE`/`BUSY`/`INACTIVE`. | MVP |
| Checkout | Kiểm tra báo giá duyệt và QC đạt, chuyển sang `PAYMENT_PENDING`, trả Invoice DTO. | MVP; chưa lưu invoice hoặc xác nhận thanh toán |
| Maintenance packages | List theo mốc km và tạo gói; migration 011 seed 5k/10k/20k/40k. | MVP |
| Maintenance reminders | Tính mốc +5.000 km hoặc +6 tháng từ dịch vụ hoàn tất; phân loại `DUE_SOON`/`OVERDUE`/`UPCOMING`. | MVP |
| CSAT | Customer đánh giá một lần sau Job Card `COMPLETED`; staff tra cứu. | MVP |
| Recall campaigns | Quản lý campaign/VIN, affected vehicles, invite; Job Card mới tự thêm task recall miễn phí. | MVP; chưa gửi email/SMS thật |
| Dashboard | Summary Job Card, bay, doanh thu và CSAT. | MVP |

### API mở rộng P2

| Method | Endpoint | Quyền |
|---|---|---|
| GET | `/api/v1/services/maintenance-packages?mileageMilestone=` | Authenticated |
| POST | `/api/v1/services/maintenance-packages` | `SERVICE_ADVISOR` |
| GET | `/api/v1/services/maintenance-reminders` | `SERVICE_ADVISOR`, `FOREMAN_QC` |
| GET | `/api/v1/services/maintenance-reminders/mine` | `CUSTOMER` |
| POST/GET | `/api/v1/services/job-cards/{id}/csat` | POST `CUSTOMER`; GET customer/staff |
| GET | `/api/v1/services/csat` | `SERVICE_ADVISOR`, `FOREMAN_QC` |
| GET/POST | `/api/v1/services/recalls/campaigns` | `SERVICE_ADVISOR`, `FOREMAN_QC` |
| GET | `/api/v1/services/recalls/campaigns/{id}/affected-vehicles` | `SERVICE_ADVISOR`, `FOREMAN_QC` |
| POST | `/api/v1/services/recalls/campaigns/{id}/invite` | `SERVICE_ADVISOR`, `FOREMAN_QC` |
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
| `POST` | `/appointments` | Tạo lịch; với `CUSTOMER`, `customerId` lấy từ identity đã xác thực và VIN phải thuộc khách | `200` |
| `GET` | `/appointments/mine?page=0&size=20` | Lịch của khách đang đăng nhập; mặc định 20 bản ghi, tối đa 100 | `200` |
| `PATCH` | `/appointments/{id}/cancel` | Khách hủy lịch của mình khi trạng thái là `BOOKED` | `200` |
| `GET` | `/appointments` | Lấy danh sách | `200` |
| `GET` | `/appointments?vin={vin}` | Lọc theo VIN | `200` |
| `PATCH` | `/appointments/{id}/status?status={CANCELLED\|RESCHEDULED}` | Nhân viên cập nhật trạng thái | `200` |

**Kiểm tra sức chứa khung giờ (`SLOT_FULL`)**: mỗi slot lịch là 30 phút, capacity = số `service_bays` đang `active`. Khi tạo Appointment, backend đếm số lịch đã BOOKED/ARRIVED trong cùng slot; vượt capacity → trả `409` với `code: "SLOT_FULL"` và message tiếng Việt `Khung giờ bạn chọn đã đầy, vui lòng chọn giờ khác.` Hủy 1 lịch (`CANCELLED`) thì slot được giải phóng; 2 request song song không vượt capacity (kiểm tra atomic trong transaction).

### Job Cards

| Method | Endpoint | Mô tả | Thành công |
| --- | --- | --- | --- |
| `POST` | `/job-cards` | Tạo Job Card | `201` |
| `POST` | `/job-cards/from-appointment/{appointmentId}` | Tạo Job Card từ Appointment; VIN và khách hàng lấy từ Appointment | `201` |
| `GET` | `/job-cards` | Lấy danh sách Job Card | `200` |
| `GET` | `/job-cards?vin={vin}` | Lọc Job Card theo VIN | `200` |
| `GET` | `/job-cards/{id}` | Lấy chi tiết Job Card | `200` |
| `PATCH` | `/job-cards/{id}/status?status={status}` | Cập nhật trạng thái | `200` |
| `PATCH` | `/job-cards/{id}/cancel?reason={reason}` | Hủy Job Card; ghi lý do và timeline | `200` |
| `PATCH` | `/job-cards/{id}/handover` hoặc `/complete` | Xác nhận thanh toán và bàn giao xe; chỉ chuyển `PAYMENT_PENDING` sang `COMPLETED` | `200` |
| `PATCH` | `/job-cards/{id}/assignment?serviceAdvisorId={id}&foremanId={id}` | Gán cố vấn dịch vụ và quản đốc | `200` |
| `POST` | `/job-cards/{id}/checkout` | Checkout Job Card; không cần request body | `200` |

**Polling 30s cho khách theo dõi job card**: endpoint `GET /job-cards/{id}` trả header `Cache-Control: no-store` để ngăn proxy/browser cache lại phản hồi quá 30s. Payload nên nhẹ (không join table nặng hay gọi parts-service trong mỗi đọc); FE quyết định polling chuỗi `IN_PROGRESS → QC_PENDING → COMPLETED` và tự dừng khi job kết thúc.

Các endpoint trả Job Card dùng `JobCardResponse`, gồm các trường dữ liệu Job Card hiện có và `promisedAt`, `bayNumber`, `advisorName`, `technicianNames`, `statusHistory`, `cancelledReason`. `bayNumber` lấy từ task đang chiếm khoang; nếu không có task đang hoạt động thì lấy khoang đầu tiên theo thứ tự tên task. Tên nhân sự được tra trong bảng tạm `workshop_personnel`. Nếu chưa có bản ghi nhân sự tương ứng, tên cố vấn là `null` và danh sách kỹ thuật viên chỉ gồm tên đã tra được.

Mỗi lần tạo Job Card ghi trạng thái khởi tạo; mỗi lần trạng thái thực sự đổi qua API cập nhật, checkout, hủy hoặc handover ghi thêm `job_card_status_history` với thời gian và tài khoản thực hiện. Gửi lại cùng trạng thái không tạo thêm dòng lịch sử.

#### Hủy Job Card

`PATCH /api/v1/services/job-cards/{id}/cancel?reason={reason}` dành cho `SERVICE_ADVISOR` và `FOREMAN_QC`. Backend chuyển Job Card sang `CANCELLED`, lưu `cancelledReason` và ghi timeline. Không cho phép hủy Job Card đã `COMPLETED`, `CLOSED` hoặc `CANCELLED`; trả `409`.

Alias tương thích: `PATCH /api/v1/job-cards/{id}/cancel?reason={reason}`.

Nếu Job Card có báo giá `APPROVED` chứa item phụ tùng, Workshop gọi Parts `POST /api/v1/parts/job-cards/{jobCardId}/release` trước khi lưu trạng thái `CANCELLED`. Payload gồm `quotationId`, `quotationVersion`, `reason=JOB_CARD_CANCELLED` và `notes`. Nếu Parts từ chối hoặc không kết nối được, trạng thái Job Card không bị chuyển sang `CANCELLED`; lỗi được trả về client.

#### Handover / Complete

`PATCH /api/v1/services/job-cards/{id}/handover` dành cho `SERVICE_ADVISOR`, với alias `/complete`. API chỉ chấp nhận Job Card ở trạng thái `PAYMENT_PENDING`, chuyển sang `COMPLETED`, cập nhật `endTime` và ghi `COMPLETED` vào `job_card_status_history`. Các trạng thái khác trả `409`. API cập nhật status thông thường không được dùng để bỏ qua bước handover.

### Service Bay và Technician

| Method | Endpoint | Mô tả | Thành công |
| --- | --- | --- | --- |
| `GET` | `/service-bays` | Danh sách Bay gồm `id`, `bayNumber`, `active`, `status` | `200` |
| `GET` | `/technicians` | Danh sách nhân sự role `TECHNICIAN` gồm `id`, `fullName`, `roleCode`, `status` | `200` |

Hai endpoint dành cho `SERVICE_ADVISOR`, `FOREMAN_QC` và `TECHNICIAN`. Task ở trạng thái `DISPATCHED`, `IN_PROGRESS` hoặc `PAUSED` chiếm dụng tài nguyên; Bay không hoạt động có trạng thái `INACTIVE`.

### Hồ sơ xe và lịch sử dịch vụ

| Method | Endpoint | Mô tả | Thành công |
| --- | --- | --- | --- |
| `GET` | `/vehicles/{vin}` | Hồ sơ xe và thông tin bảo hành; Customer chỉ xem xe thuộc mình | `200` |
| `GET` | `/vehicles/{vin}/service-history` | Job Card `COMPLETED`/`CLOSED` có báo giá `APPROVED`, tổng tiền và danh sách công việc | `200` |

`VehicleProfileDTO` trả VIN, hãng, dòng xe, phiên bản, biển số, năm sản xuất, màu, số km hiện tại, `warrantyEndDate` và `warrantyKmLimit`. Lịch sử chỉ gồm Job Card có ít nhất một báo giá được duyệt; nếu có nhiều báo giá được duyệt, lấy báo giá có `customerApprovedAt` mới nhất và dùng `grandTotal` làm `totalAmount`.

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
Authorization: Basic base64(advisor:password)
```

Không gửi request body. Response mẫu:

```json
{
  "invoiceNumber": "SRV-JC-20261113-ABC12345",
  "jobCardId": "11111111-1111-1111-1111-111111111111",
  "quotationId": "22222222-2222-2222-2222-222222222222",
  "customerId": "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",
  "subtotal": 150.00,
  "taxAmount": 15.00,
  "totalAmount": 165.00
}
```

**Lỗi dự kiến**

| Điều kiện | HTTP | `message` |
| --- | --- | --- |
| Không có báo giá `APPROVED` | `400` | `Checkout requires a customer-approved quotation` |
| Không có QC `PASSED` | `400` | `Checkout requires a PASSED QC inspection` |
| Job Card không ở `QC_PASSED`, `PAYMENT_PENDING` hoặc `COMPLETED` | `400` | `Job card must be QC_PASSED before checkout` |
| Chưa đăng nhập / không đủ quyền | `401` / `403` | Lỗi xác thực/phân quyền |

**Lệnh gọi mẫu** (thay `{jobCardId}` bằng UUID thực tế):

```powershell
curl.exe -i -u advisor:password -X POST "http://localhost:8084/api/v1/services/job-cards/{jobCardId}/checkout"
```

### Job Tasks

| Method | Endpoint | Mô tả | Thành công |
| --- | --- | --- | --- |
| `POST` | `/job-cards/{jobCardId}/tasks` | Thêm công việc | `201` |
| `GET` | `/job-cards/{jobCardId}/tasks` | Lấy danh sách; khách chỉ xem task thuộc Job Card của mình (không thuộc trả `404`) | `200` |
| `PATCH` | `/job-cards/{jobCardId}/tasks/{taskId}/status?status={status}` | Cập nhật trạng thái | `200` |
| `PATCH` | `/job-cards/{jobCardId}/tasks/{taskId}/complete` | Hoàn thành công việc | `200` |
| `PATCH` | `/job-cards/{jobCardId}/tasks/{taskId}/assignment?technicianId={id}&bayId={bay}` | Gán kỹ thuật viên và khoang sửa chữa | `200` |

### Service Quotations

| Method | Endpoint | Mô tả | Thành công |
| --- | --- | --- | --- |
| `POST` | `/job-cards/{jobCardId}/quotations?partsCost={amount}&taxRate={rate}` | Tạo báo giá từ tổng chi phí phụ tùng | `200` |
| `POST` | `/job-cards/{jobCardId}/quotations/details` | Tạo báo giá từ danh sách phụ tùng chi tiết | `200` |
| `GET` | `/job-cards/{jobCardId}/quotations` | Lấy báo giá của Job Card | `200` |
| `GET` | `/quotations/{quotationId}` | Lấy một báo giá, có kiểm tra ownership Customer | `200` |
| `PATCH` | `/quotations/{quotationId}/send` | Cố vấn gửi báo giá; chỉ chuyển `DRAFT` sang `SENT_TO_CUSTOMER` | `200` |
| `PATCH` | `/quotations/{quotationId}/approve` | Khách duyệt báo giá | `200` |
| `PATCH` | `/quotations/{quotationId}/reject?reason={reason}` | Khách từ chối báo giá | `200` |
| `GET` | `/vehicles/mine` | Danh sách xe của Customer đang đăng nhập | `200` |

**Thứ tự ổn định (stable sort)**: `/vehicles/mine` trả về sắp xếp theo `deliveredAt DESC, vin ASC` để khách không bị "nhảy xe" giữa các lần tải. FE coi phần tử đầu tiên là xe mặc định khi localStorage/URL không có VIN.

| `GET` | `/warranty-claims/mine` | Danh sách claim bảo hành của Customer | `200` |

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

API hiện chuẩn hóa VIN thành chữ hoa và kiểm tra đủ 17 ký tự; chưa kiểm tra tập ký tự VIN chuẩn. Mock OEM trả về một chiến dịch. Dùng VIN `RL4BZ3CDX00000001` cho kịch bản recall demo; một số VIN mẫu OEM còn lại trong fixture không đủ 17 ký tự và không dùng được qua API này.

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

Tài khoản Basic Auth `customer` chỉ được xem lịch hẹn, Job Card/task, báo giá và Warranty Claim thuộc `customer_id` được cấu hình trong `WORKSHOP_DEMO_CUSTOMER_ID` (mặc định trùng với khách hàng mẫu trong `workshop_seed.sql`). Tạo Appointment lấy customer ID từ identity; tạo Warranty Claim và các truy vấn xe phải xác minh quyền sở hữu VIN. Các tài khoản khách hàng không được liên kết với chủ xe sẽ bị từ chối, không được xem dữ liệu toàn hệ thống. Khi tích hợp xác thực với `identity-service`, cần thay ánh xạ demo này bằng `customer_id` lấy từ thông tin định danh đã xác thực.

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

Các trạng thái hợp lệ: `BOOKED`, `ARRIVED`, `RESCHEDULED`, `CANCELLED`.

API cập nhật chỉ cho phép chuyển sang `RESCHEDULED` hoặc `CANCELLED`. Một Appointment đã `CANCELLED` không thể thay đổi tiếp.

### Job Card

Các trạng thái hợp lệ:

```text
INTAKE -> QUOTED -> CUSTOMER_APPROVED -> IN_PROGRESS
       -> QC_PENDING -> QC_PASSED -> PAYMENT_PENDING
       -> COMPLETED -> CLOSED
```

Có thể hủy từ trạng thái chưa hoàn tất sang `CANCELLED`; không thể hủy `COMPLETED`, `CLOSED` hoặc `CANCELLED`. Trạng thái mặc định là `INTAKE`. API cập nhật trạng thái kiểm tra các chuyển tiếp hợp lệ và yêu cầu có QC `PASSED` khi chuyển sang `QC_PASSED` hoặc `PAYMENT_PENDING`. Chuyển sang `COMPLETED` phải dùng API handover từ `PAYMENT_PENDING`; khi chuyển sang `COMPLETED` hoặc `CLOSED`, backend tự cập nhật `endTime`.

`promisedAt` là thời điểm dự kiến hoàn tất do cố vấn nhập khi tạo Job Card. `statusHistory` giữ trạng thái khởi tạo và các lần đổi trạng thái được thực hiện qua API.

> **Giới hạn cần lưu ý khi QA:** API `PATCH /job-cards/{id}/status` vẫn cho phép người có quyền chuyển từ `QC_PASSED` sang `PAYMENT_PENDING` hoặc từ `PAYMENT_PENDING` sang `COMPLETED`, miễn là có QC đạt. API này hiện chưa kiểm tra báo giá đã duyệt hoặc xác nhận thanh toán. Vì vậy, dùng endpoint Checkout để kiểm tra đúng điều kiện báo giá; không xem việc đổi trạng thái trực tiếp là bằng chứng đã thanh toán.

### Job Task

Các trạng thái được chấp nhận:

```text
PENDING -> DISPATCHED -> IN_PROGRESS -> FINISHED
                              |
                              -> PAUSED -> IN_PROGRESS
```

`COMPLETED` từ phía client được backend ánh xạ thành `FINISHED`.

- Chuyển sang `IN_PROGRESS`: tự đặt `startedAt`.
- Chuyển sang `FINISHED`: tự đặt `finishedAt`.
- Khi `FINISHED`: tính lại tổng tiền công của các báo giá chưa duyệt/từ chối.
- Backend kiểm tra giá trị trạng thái hợp lệ; sơ đồ trên mô tả luồng nghiệp vụ thông thường, không phải mọi cạnh chuyển trạng thái đều được cưỡng chế.

#### Điều phối thông minh (MVP)

API gán tài nguyên:

```http
PATCH /api/v1/services/job-cards/{jobCardId}/tasks/{taskId}/assignment?technicianId={uuid}&bayId={short}
```

1. Chỉ tài nguyên có trong request mới được kiểm tra/cập nhật; có thể gán riêng technician, riêng bay hoặc cả hai.
2. Technician hoặc bay đang được task khác ở trạng thái `DISPATCHED`, `IN_PROGRESS` hoặc `PAUSED` sử dụng sẽ bị từ chối.
3. Task đang cập nhật được loại khỏi truy vấn xung đột để tránh tự xung đột.
4. Bay phải tồn tại trong `service_bays` và có `is_active=true`.
5. MVP chưa xác thực technician có tồn tại qua Identity Service.
6. Kiểm tra trùng được thực hiện trước khi lưu, chưa có khóa/constraint chống hai yêu cầu đồng thời cùng chiếm tài nguyên.

Thông báo lỗi:

| Điều kiện | HTTP | `message` |
| --- | --- | --- |
| Technician đang có task chiếm dụng | `400` | `Kỹ thuật viên đang bận` |
| Bay đang có task chiếm dụng | `400` | `Khoang sửa chữa đang bận` |
| Bay không tồn tại hoặc inactive | `400` | `Khoang sửa chữa không tồn tại hoặc không hoạt động` |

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
| `user` | `password` | `ROLE_USER` |
| `advisor` | `password` | `ROLE_SERVICE_ADVISOR` |
| `technician` | `password` | `ROLE_TECHNICIAN` |
| `customer` | `password` | `ROLE_CUSTOMER` |
| `foreman` | `password` | `ROLE_FOREMAN_QC` |

Tài khoản trên là tài khoản in-memory dành cho môi trường phát triển và demo. Khi triển khai production cần thay bằng nguồn người dùng/JWT của hệ thống identity.

### Quyền theo API

| Nhóm API | Quyền được cấp |
| --- | --- |
| Tạo Appointment | `CUSTOMER`, `USER`, `SERVICE_ADVISOR` |
| Xem lịch của tôi / hủy lịch `BOOKED` | `CUSTOMER` |
| Xem/lọc Appointment toàn cục, cập nhật trạng thái | `USER`, `SERVICE_ADVISOR`, `FOREMAN_QC` / `SERVICE_ADVISOR` |
| Tra cứu Recall | `CUSTOMER` (xe thuộc khách), `SERVICE_ADVISOR`, `FOREMAN_QC`; endpoint `/public/recalls/check/{vin}` không cần đăng nhập |
| Tạo Job Card | `SERVICE_ADVISOR` |
| Xem Job Card | `CUSTOMER`, `SERVICE_ADVISOR`, `TECHNICIAN`, `FOREMAN_QC` |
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
| Tạo Warranty Claim | `CUSTOMER` (VIN thuộc khách), `USER`, `SERVICE_ADVISOR` |
| Xem Warranty Claim | `USER`, `SERVICE_ADVISOR`; `CUSTOMER` chỉ xem claim gắn với xe thuộc tài khoản |
| Cập nhật Warranty Claim | `SERVICE_ADVISOR` |

Các API không nêu riêng ở bảng trên vẫn yêu cầu đăng nhập theo cấu hình mặc định; cần kiểm tra SecurityConfig nếu thêm endpoint mới.

## 6. Payload mẫu

Các ví dụ dưới đây dùng dữ liệu demo. Thay UUID mẫu bằng ID hợp lệ trong môi trường QA.

### Tạo Appointment

```http
POST /api/v1/services/appointments
```

```json
{
  "vin": "RL4BZ3CDX00000001",
  "serviceAdvisorId": "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb",
  "appointmentDate": "2026-11-20T09:30:00",
  "mileageMilestone": 15000,
  "serviceType": "GENERAL_REPAIR",
  "status": "BOOKED"
}
```

`CUSTOMER` không cần gửi `customerId`; backend lấy giá trị từ identity và bỏ qua giá trị khách gửi trong body. VIN phải thuộc khách đang đăng nhập. Tài khoản `USER`/nhân viên theo cấu hình demo cũ vẫn cần cung cấp `customerId`. `serviceType` hợp lệ: `PERIODIC_MAINTENANCE`, `RECALL`, `GENERAL_REPAIR`. `status` có thể bỏ qua để dùng mặc định `BOOKED`.

### Tạo Job Card từ Appointment

```http
POST /api/v1/services/job-cards/from-appointment/{appointmentId}
```

Body mẫu (VIN và khách hàng được lấy từ Appointment):

```json
{
  "serviceAdvisorId": "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb",
  "foremanId": "cccccccc-cccc-cccc-cccc-cccccccccccc",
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

### Tạo QC Inspection

```http
POST /api/v1/services/job-cards/{jobCardId}/qc-inspections
```

```json
{
  "inspectorId": "cccccccc-cccc-cccc-cccc-cccccccccccc",
  "testDriveRequired": false,
  "checklistItems": "[]",
  "result": "PASSED",
  "failureReason": null
}
```

`checklistItems` được gửi dưới dạng chuỗi JSON. `result` nhận `PASSED` hoặc `FAILED`.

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

Body lỗi chuẩn là `ApiError` record `(int status, String code, String message, LocalDateTime timestamp)` — field `code` là optional (nullable), backward-compatible với client cũ:

```json
{
  "status": 409,
  "code": "QUOTATION_INVALID_STATE",
  "message": "Báo giá vừa thay đổi trạng thái, vui lòng làm mới và thử lại.",
  "timestamp": "2026-11-13T10:49:31.585"
}
```

`timestamp` là thời điểm phát sinh lỗi theo giờ server (`Asia/Ho_Chi_Minh`). Các mã lỗi thường gặp:

| HTTP status | Ý nghĩa |
| --- | --- |
| `400` | VIN không hợp lệ, payload hoặc trạng thái không hợp lệ |
| `401` | Thiếu/chưa đúng thông tin đăng nhập |
| `403` | Không đủ quyền truy cập |
| `404` | Không tìm thấy tài nguyên hoặc tài nguyên không thuộc khách hàng hiện tại |
| `409` | Vi phạm chuyển trạng thái hoặc quy tắc duyệt |
| `422` | VIN hợp lệ nhưng ngoài thời hạn bảo hành |
| `502` | OEM không truy cập được hoặc trả dữ liệu không hợp lệ |
| `500` | Lỗi nội bộ máy chủ |
| `502` | Parts Service trả HTTP lỗi upstream ngoài xung đột tồn kho |
| `503` | Không kết nối được Parts Service |

### Danh sách `code` nghiệp vụ

Các `code` được gán tập trung qua `BusinessException` và `GlobalExceptionHandler`:

| code | HTTP | Khi nào | Message tiếng Việt |
| --- | --- | --- | --- |
| `QUOTATION_INVALID_STATE` | `409` | Duyệt/từ chối báo giá ở trạng thái không hợp lệ (`DRAFT`/`SENT_TO_CUSTOMER`/`PARTIALLY_APPROVED` mới được duyệt) | `Báo giá vừa thay đổi trạng thái, vui lòng làm mới và thử lại.` |
| `RESERVATION_VERSION_CONFLICT` | `409` | Parts trả `409` do `quotationVersion` lệch khi approve/sửa báo giá | `Phụ tùng vừa được x cập nhật, vui lòng làm mới báo giá và thử lại.` |
| `PARTS_RESERVATION_CONFLICT` | `409` | Parts trả `409` do xung đột giữ chỗ khác (không phải version) | `Phụ tùng vừa được giữ chỗ bởi yêu cầu khác, vui lòng thử lại sau.` |
| `PARTS_UNAVAILABLE` | `503` | Parts Service không kết nối được hoặc không giữ được hàng khi approve | `Phụ tùng đang tạm hết, vui lòng liên hệ cố vấn hoặc thử lại sau.` |
| `SLOT_FULL` | `409` | Tạo Appointment vượt sức chứa khung giờ (xem §3 Appointments) | `Khung giờ bạn chọn đã đầy, vui lòng chọn giờ khác.` |
| `CSAT_ALREADY_EXISTS` | `409` | Gửi CSAT lần hai cho cùng Job Card | `Bạn đã đánh giá lệnh sửa chữa này rồi.` |
| `VEHICLE_NOT_FOUND` | `404` | VIN không thuộc khách đang đăng nhập hoặc không tồn tại | `Không tìm thấy xe này trong tài khoản của bạn.` |

## 8. Kiểm tra và hướng dẫn QA

Lệnh chạy toàn bộ unit test Workshop:

```powershell
mvn -f backend\pom.xml -pl workshop-service -am clean test
```

Tại lần xác minh code ngày **2026-11-17**, lệnh `mvn -f backend\pom.xml -pl workshop-service -am test` chạy thành công với **76 tests, 0 failures, 0 errors, 0 skipped**. Ngoài các luồng Workshop, test bao phủ reserve thành công, Parts `409` chặn approve, backorder create/query, giữ nguyên ID/tăng version khi tạo revision, release trước khi hủy, P2 maintenance/CSAT/recall/dashboard và ánh xạ lỗi kết nối/HTTP của Parts client.

### Customer Portal response additions

- Quotation trả `quotationVersion`, `createdAt`, `updatedAt`, `customerRejectedAt`, `isCurrent`.
- Job Card trả `currentQuotationId`, `advisorPhone`, bay/technician và timestamp ISO-8601 có offset.
- Task trả `technicianName` và `bayNumber`; vehicle profile/history trả thông tin model, giao xe,
  số km dịch vụ, loại dịch vụ và đại lý.
- Public recall hợp nhất campaign nội bộ ACTIVE với OEM; nếu OEM lỗi nhưng nội bộ có dữ liệu,
  endpoint vẫn trả HTTP 200.

Runtime smoke check dùng Docker Compose ngày **2026-11-14**: `database-init` thoát `0`, gồm migration 008; Workshop khởi động và `/` với credentials `user:password` trả `200`. Customer đọc hồ sơ VIN `RL4BZ3CDX00000001` và lịch sử dịch vụ trả `200` (lịch sử hiện rỗng do chưa có Job Card hoàn tất với báo giá được duyệt); Job Card chi tiết trả thêm `bayNumber`, `advisorName`, `technicianNames` và `statusHistory`. Truy cập hồ sơ xe khi chưa đăng nhập trả `401`. Các kiểm tra trước đó cũng xác nhận Customer đọc `/appointments/mine` và task thuộc Job Card của mình trả `200`; anonymous `/appointments/mine` trả `401`; Recall public trả `200` khi không gửi credentials; CORS preflight origin cho phép trả `200` với đủ method, origin không khai báo trả `403`. Lệnh send quotation với Advisor và quotation ID không tồn tại trả `404` (`Quotation not found`), xác nhận route được cho qua phân quyền tới xử lý tài nguyên.

Đây là unit test dùng mock repository, không thay thế kiểm thử tích hợp HTTP + PostgreSQL. Khi QA kiểm thử thủ công, cần chuẩn bị dữ liệu Job Card, báo giá, phiếu QC và bay trong database.

#### Checklist QA

| # | Kịch bản | Kết quả mong đợi |
| --- | --- | --- |
| 1 | Checkout Job Card `QC_PASSED`, có báo giá `APPROVED` và QC `PASSED`. | HTTP `200`; trả Invoice DTO; trạng thái thành `PAYMENT_PENDING`. |
| 2 | Checkout thiếu báo giá duyệt hoặc thiếu QC đạt. | HTTP `400`; trạng thái Job Card không đổi. |
| 3 | Gọi Checkout lại khi Job Card ở `PAYMENT_PENDING`, rồi kiểm tra khi ở `COMPLETED`. | HTTP `200`; trả cùng dữ liệu invoice DTO. Không có invoice record để kiểm tra vì MVP chưa lưu hóa đơn. |
| 4 | Gửi thêm field `total_amount` không đúng trong body. | Backend không dùng giá trị client gửi; tổng tiền phản hồi vẫn lấy từ báo giá đã duyệt trong database. |
| 5 | Gán technician/bay đang được task khác ở trạng thái chiếm dụng. | HTTP `400` với thông báo tài nguyên đang bận. |
| 6 | Gán lại tài nguyên hiện có cho chính task đó. | Không tự phát hiện xung đột với chính task. |
| 7 | Gán bay không tồn tại hoặc `is_active=false`. | HTTP `400`. |
| 8 | Gọi API không đăng nhập hoặc bằng role không được cấp quyền. | HTTP `401` hoặc `403` tương ứng. |
| 9 | Customer tạo Appointment gửi `id`, `customerId`/status giả mạo hoặc VIN của người khác. | Tạo bản ghi mới; ID khách hàng lấy từ tài khoản; trạng thái luôn `BOOKED`; VIN ngoài quyền trả `404`. |
| 10 | Customer xem lịch, hủy lịch không thuộc mình hoặc lịch đã không còn `BOOKED`. | Chỉ trả lịch của mình; lịch khác trả `404`; trạng thái không hợp lệ trả `409`. |
| 11 | Customer xem tasks/claims của Job Card hoặc VIN không thuộc mình. | Không lộ dữ liệu; trả `404`. |
| 12 | Gửi báo giá `DRAFT` và gửi lại báo giá đã đổi trạng thái. | Lần đầu `SENT_TO_CUSTOMER`; lần sau trả `409`. |
| 13 | Gọi `/public/recalls/check/{vin}` không có credentials. | Endpoint public trả thông tin chiến dịch, không có dữ liệu chủ xe. |
| 14 | Gửi CORS preflight từ `localhost:5173`, `5174`, `5175` với các method được cấu hình. | Preflight được chấp nhận; origin khác không được cấp CORS. |
| 15 | Customer xem hồ sơ xe/lịch sử bằng VIN của mình và của khách khác. | VIN của mình trả `200`; VIN khác trả `404`. |
| 16 | Lịch sử xe có Job Card hoàn tất với báo giá duyệt, chưa duyệt, và nhiều báo giá duyệt. | Chỉ trả Job Card có `APPROVED`; `totalAmount` lấy từ báo giá duyệt mới nhất; `services` gồm tên task. |
| 17 | Tạo Job Card, chuyển trạng thái, gửi lại trạng thái cũ và checkout. | Ghi trạng thái khởi tạo; thêm đúng một history cho mỗi lần đổi thực tế; giữ `changedBy`/`changedAt`. |
| 18 | GET danh sách/chi tiết Job Card có bay và nhân sự đã khai báo trong `workshop_personnel`. | Response có `promisedAt`, `bayNumber`, `advisorName`, `technicianNames`, `statusHistory`. |
| 19 | Hủy Job Card đang hoạt động, hủy Job Card đã hoàn tất hoặc hủy lần hai. | Hủy thành công ghi `CANCELLED` và lý do; các trường hợp bị chặn trả `409`. |
| 20 | Handover Job Card `PAYMENT_PENDING`; thử handover từ trạng thái khác. | Thành công chuyển `COMPLETED` và ghi history; trạng thái khác trả `409`. |
| 21 | Lấy danh sách Service Bay và Technician khi có task chiếm dụng. | Trả đúng `BUSY`, `AVAILABLE`, `INACTIVE`; chỉ trả nhân sự role `TECHNICIAN`. |
| 22 | Duyệt quotation có item phụ tùng và thử thiếu tồn (Parts `409`). | Thành công chỉ khi reserve thành công; `409` không đổi trạng thái sang `APPROVED`, response hiển thị shortage. |
| 23 | Tạo revision từ quotation đã duyệt rồi approve lại. | Giữ `quotationId`, tăng `quotationVersion`; Parts thay reservation theo version mới. |
| 24 | Hủy Job Card có quotation đã reserve. | Workshop gọi release với đúng `quotationId`/version trước khi lưu `CANCELLED`; lỗi Parts thì không lưu hủy. |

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
GET /api/v1/services/maintenance-packages?mileageMilestone=10000
```

```json
[
  {
    "code": "MAINT-10000",
    "name": "Bảo dưỡng 10.000 km",
    "mileageMilestone": 10000,
    "estimatedCost": 1200000,
    "recommendedItems": "[\"Thay dầu động cơ\",\"Thay lọc dầu\"]",
    "active": true
  }
]
```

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

**Quy tắc làm tròn `nextServiceKm`**: mức tiếp theo được tính tròn theo mốc bảo dưỡng 5.000 km. Quy tắc: `(floor((currentMileage + delta)/5000) + 1) * 5000` với fallback `(floor(currentMileage/5000) + 1) * 5000`; mức không âm. Ví dụ: `currentMileage` 0 → `nextServiceKm` 5000; 6.000 → 10.000 (không là 11.000); 12.000 → 15.000; 15.000 → 20.000. `nextServiceKm` phải khớp `expectedMileage` của reminder (xem mục 2.2 trong `WORKSHOP_BE_FE_HANDOFF_2026-11-24.md`).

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

## Giới hạn MVP/P2

- Chưa có Finance/payment thật hoặc invoice lưu bền vững.
- Chưa gửi email/SMS cho recall invitation.
- Đã có Parts issue vật lý best-effort khi Job Card vào `IN_PROGRESS` với requestId idempotent;
- Đã có Parts backorder create/query theo Job Card; nhận hàng và auto-reserve vẫn phụ thuộc Parts Service.

### Ảnh tiếp nhận xe

`POST /api/v1/services/job-cards/{id}/intake-photos` nhận `multipart/form-data` với một hoặc
nhiều part tên `files`. Chỉ chấp nhận `image/jpeg`, `image/png` và `image/webp`; ảnh được lưu
trên MinIO tại `job-cards/{jobCardId}/intake/{uuid}.{ext}`. Endpoint dành cho
`SERVICE_ADVISOR` và `FOREMAN_QC`, trả về `JobCardResponse` có thêm mảng `intakePhotos`.

Ví dụ:

```bash
curl -u advisor:password -X POST \
  -F "files=@vehicle-front.jpg;type=image/jpeg" \
  http://localhost:8084/api/v1/services/job-cards/{id}/intake-photos
```

Workshop dùng `MINIO_ENDPOINT` để kết nối nội bộ và `MINIO_PUBLIC_URL` để tạo URL mà trình
duyệt có thể truy cập. Compose mặc định dùng bucket `mekong-workshop`, access key
`minioadmin`, secret key `minioadmin`.
- Chưa có JWT/identity production; Basic Auth hiện tại được giữ nguyên.
- Dashboard hiện là summary tổng hợp, chưa có báo cáo theo ngày hoặc utilization lịch sử từng bay.
- Các thay đổi trạng thái và tạo task chưa có cơ chế lock phân tán chống tranh chấp đồng thời.

Migration `008_workshop_vehicle_job_card_timeline.sql` bổ sung dữ liệu phiên bản/màu/giới hạn bảo hành km cho xe, `job_cards.promised_at`, bảng `job_card_status_history` và bảng nhân sự tạm `workshop_personnel`. Compose áp dụng migration này trước `workshop_seed.sql`.