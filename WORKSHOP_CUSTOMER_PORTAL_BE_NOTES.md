# Workshop ↔ Customer Portal — ghi chú cho BE

Ngày kiểm tra: 2026-11-16  
Phạm vi: Customer Portal, các màn workshop (`/customer/repair-tracking`, `/customer/warranty`, `/customer/vin-lookup`, `/customer/service-bookings`).  
Mục tiêu: FE đang hiển thị theo các field dưới đây; BE bổ sung/sửa để UI không phải dùng dữ liệu demo hoặc placeholder.

## 0. Phạm vi Customer / Staff / Admin

- Tài liệu này **chỉ** dành cho Customer Portal (`frontend/apps/customer-portal`). Các màn Staff Portal (`frontend/apps/staff-portal`) và Admin Portal (`frontend/apps/admin-portal`) là app riêng, có luồng nghiệp vụ, quyền và yêu cầu hiển thị khác; không dùng note này để thay đổi UI staff/admin.
- Workshop-service vẫn là backend dùng chung. Khi bổ sung field cho customer, ưu tiên thay đổi **additive** (thêm field optional) để không phá staff/admin. Nếu thay đổi semantics dùng chung (đặc biệt là timezone, trạng thái quotation, status history), BE cần regression lại staff/admin.
- Phạm vi tra cứu VIN của customer chỉ là kiểm tra xe có thuộc diện triệu hồi hay không; không trả hồ sơ chủ xe, không thay thế màn tra cứu nội bộ của staff.
- Các kết luận trong note dựa trên code FE hiện tại và lần chạy Docker ngày 2026-11-16.

## 1. FE đang gọi những API nào

| Màn hình | API | Ghi chú |
|---|---|---|
| Theo dõi sửa chữa | `GET /api/v1/services/job-cards?vin={vin}` | Lấy job card mới nhất của VIN |
| Theo dõi sửa chữa | `GET /api/v1/services/job-cards/{id}` | Chi tiết, `promisedAt`, `bayNumber`, `advisorName`, `technicianNames`, `statusHistory`, `cancelledReason` |
| Theo dõi sửa chữa | `GET /api/v1/services/job-cards/{id}/tasks` | Hạng mục, trạng thái, giờ công |
| Theo dõi sửa chữa | `GET /api/v1/services/job-cards/{id}/quotations` | Báo giá, trạng thái duyệt |
| Theo dõi sửa chữa | `PATCH /api/v1/services/quotations/{id}/approve` / `reject` | Chỉ hiện nút khi báo giá `SENT_TO_CUSTOMER` hoặc `PARTIALLY_APPROVED` |
| Sổ bảo hành | `GET /api/v1/services/vehicles/{vin}` | Hồ sơ xe |
| Sổ bảo hành | `GET /api/v1/services/vehicles/{vin}/service-history` | Lịch sử dịch vụ |
| Sổ bảo hành / tra cứu | `GET /api/v1/services/public/recalls/check/{vin}` | Công khai, không cần đăng nhập |
| Đặt lịch | `POST /api/v1/services/appointments` | BE tự lấy `customerId` từ tài khoản đăng nhập |

Vite proxy của FE đã đổi `/api/public/recall/*` sang `/api/v1/services/public/recalls/check/*` và bỏ Basic Auth. Phần `/api/workshop/*` vẫn dùng tài khoản customer ở phía proxy.

---

## 2. Các gap cần BE xử lý

### P0 — Ảnh hưởng trực tiếp đến luồng chính

#### 2.1. Appointment chưa lưu `note` và `plate` của form đặt lịch

**FE hiện tại** (`ServiceBookingPage.tsx`) có:
- `note`: mô tả tình trạng, ví dụ “xe kêu khi phanh”.
- `plate`: biển số để cố vấn nhận diện.
- Gửi `appointmentDate` dạng `yyyy-MM-dd'T'HH:mm:ss` (LocalDateTime), `serviceType` enum, `mileageMilestone` nếu là bảo dưỡng.

**BE hiện tại**:
- `Appointment` chỉ có `id`, `vin`, `customerId`, `serviceAdvisorId`, `appointmentDate`, `mileageMilestone`, `serviceType`, `status`.
- Không có cột `note`, `license_plate`, `appointment_code`.
- `AppointmentService.createAppointment` bỏ qua các field lạ trong request.

**Cần**:
- Thêm `note` (nullable) và `license_plate` (nullable) vào entity/table/request/response.
- Trả lại các field này để màn đặt lịch/chi tiết lịch hẹn có thể hiển thị lại.
- Nếu không muốn lưu `plate` riêng, có thể join `customer_vehicles.license_plate` theo VIN và trả trong response.
- Nên trả thêm `appointmentCode` (ví dụ `APT-20261116-001`) để UI không phải cắt UUID; nếu chưa có, FE đang tạm hiển thị `APT-<8 ký tự UUID>`.

**Ví dụ request mong muốn**:

```json
{
  "vin": "RL4BZ3CDX00000001",
  "appointmentDate": "2026-11-20T09:00:00",
  "serviceType": "PERIODIC_MAINTENANCE",
  "mileageMilestone": 20000,
  "licensePlate": "51A-TEST01",
  "note": "Xe kêu khi phanh ở tốc độ thấp"
}
```

#### 2.2. parts-service chưa build/chạy được, luồng duyệt báo giá luôn thất bại

**Hiện trạng khi chạy Docker ngày 2026-11-16**:
- `backend/parts-service/Dockerfile` không tồn tại. `docker compose build workshop-service parts-service` dừng ở parts-service.
- Không có container parts-service; workshop-service gọi `http://parts-service:8085` và nhận lỗi kết nối.
- Khi khách bấm “Duyệt báo giá”, `RestPartsClient` trả `503` với message “Parts service is unavailable; please try again later”; UI hiển thị đúng lỗi và giữ báo giá ở `SENT_TO_CUSTOMER`.
- Ngay cả khi bổ sung Dockerfile, DB/catalog parts đang trống nên reserve vẫn có thể thất bại.

**Ngoài ra**:
- Seed quotation `51000001-1000-4000-8000-000000000002` dùng part `PT-000001`.
- Catalog `backend/parts-service/src/main/resources/data/mekong_parts_6000sp.sql` có `PT-000001` và tồn kho dương.

**Cần**:
- Thêm `Dockerfile` cho parts-service, khai báo service trong `docker-compose.yml` và bảo đảm DB parts được migrate/seed khi khởi động.
- Đồng bộ mã part trong quotation seed với catalog parts bằng các mã chuẩn `PT-...`; không thêm alias vào parts seed.
- Smoke test lại luồng approve end-to-end sau khi parts-service chạy; hiện FE chỉ có thể xác minh nhánh lỗi 503.

#### 2.3. Public recall chỉ đọc OEM, bỏ qua campaign nội bộ

**Hiện trạng**:
- `RecallService.checkByVin` chỉ gọi `GET /api/v1/oem/recalls` và trả tối đa một campaign từ OEM.
- Bảng nội bộ `recall_campaigns` / `recall_campaign_vins` (migration 011) có campaign `RECALL-DEMO-001` cho `RL4BZ3CDX00000001` và `RL4BZ3CDX00000002`, nhưng endpoint public không đọc bảng này.
- Vì vậy:
  - VIN `...0002` có thể không thấy triệu hồi dù nằm trong campaign nội bộ.
  - Không thể trả nhiều campaign cùng lúc.
  - Nếu OEM lỗi, endpoint trả `502`; FE hiển thị “Không tra cứu được” thay vì kết quả nội bộ.

**Cần**:
- Hợp nhất kết quả OEM + `recall_campaigns` nội bộ theo VIN.
- Trả `campaigns[]` cho tất cả campaign đang active, không chỉ một.
- Với VIN hợp lệ nhưng không thuộc campaign nào: trả `200` + `recallFound: false` (hiện đã đúng).
- Khi OEM không sẵn sàng: ưu tiên trả dữ liệu nội bộ nếu có; nếu không có dữ liệu, trả lỗi có message rõ ràng (503) thay vì 502 khó hiểu.
- Bổ sung `issuedAt`/ngày hiệu lực nếu có để UI hiển thị (hiện FE để trống).

**Ví dụ response mong muốn**:

```json
{
  "vin": "RL4BZ3CDX00000002",
  "recallFound": true,
  "campaigns": [
    {
      "campaignId": "RECALL-DEMO-001",
      "campaignName": "Kiểm tra an toàn hệ thống phanh",
      "requiredPartCode": "PT-000001",
      "laborHours": 1.5,
      "issuedAt": "2026-10-01"
    }
  ]
}
```

#### 2.4. Thiếu số điện thoại cố vấn

**FE hiện tại**:
- Có nút “Gọi cố vấn” ở header và thẻ “Cố vấn dịch vụ”.
- Khi `advisorPhone` không có, FE ẩn nút gọi và hiển thị hotline `1900 6868`.

**BE hiện tại**:
- `workshop_personnel` chỉ có `personnel_id`, `full_name`, `role_code`.
- `JobCardResponse` có `advisorName` nhưng không có `advisorPhone`.

**Cần**:
- Thêm `phone` vào `workshop_personnel` (hoặc bảng liên hệ riêng) và trả `advisorPhone` trong `JobCardResponse`.
- Không cần trả toàn bộ danh bạ; chỉ phone của service advisor được gán cho job card.

#### 2.5. Task chưa trả tên kỹ thuật viên và số khoang thực tế

**FE hiện tại**:
- Mỗi task hiển thị `technician · bay · giờ công`.
- `GET /job-cards/{id}/tasks` hiện trả `technicianId`, `bayId`; FE chỉ hiển thị chung “Kỹ thuật viên” và `K{bayId}`.

**BE hiện tại**:
- `JobTask` có `technician_id`, `bay_id`.
- `JobCardResponse.technicianNames` là danh sách phẳng, không map được chính xác task nào của ai.
- `bayNumber` có trong `JobCardResponse` nhưng task chưa có.

**Cần**:
- Trả task DTO có thêm `technicianName`, `bayNumber` (hoặc ít nhất `bayNumber`; `technicianName` có thể lấy từ personnel).
- Nếu muốn giữ endpoint cũ, có thể thêm field mới mà không phá contract.

**Ví dụ task mong muốn**:

```json
{
  "id": "task-uuid",
  "jobCardId": "job-uuid",
  "taskName": "Kiểm tra và thay má phanh trước",
  "status": "IN_PROGRESS",
  "standardLaborHours": 2.0,
  "technicianId": "tech-uuid",
  "technicianName": "Trần Văn Lâm",
  "bayId": 7,
  "bayNumber": "BAY-07"
}
```

#### 2.6. Lịch sử dịch vụ thiếu số km và loại dịch vụ

**FE hiện tại**:
- Sổ bảo hành hiển thị `km · đại lý` cho từng lần vào xưởng.
- Đang join `service-history` với danh sách job card để lấy `intakeOdometer` và `serviceType`; nếu job card không còn trong danh sách (hoặc bị lọc), dòng lịch sử sẽ không có km/loại chính xác.

**BE hiện tại**:
- `VehicleServiceHistoryDTO` chỉ có `jobCardId`, `jobCardNumber`, `status`, `completedAt`, `totalAmount`, `services`.
- Không có `intakeOdometer`, `serviceType`, `dealerName`.

**Cần**:
- Thêm `intakeOdometer` (hoặc `mileage`), `serviceType`, `dealerName` vào DTO.
- Nếu muốn giữ FE hiện tại, có thể thêm các field optional; FE sẽ hiển thị km khi có.
- Lưu ý: `getServiceHistory` hiện chỉ trả job `COMPLETED`/`CLOSED` và phải có quotation `APPROVED`. Job hoàn tất không có quotation sẽ không xuất hiện; nếu đây là chủ ý, cần ghi rõ để FE/khách hiểu.

#### 2.7. Hồ sơ xe thiếu field cho sổ bảo hành

**FE hiện tại**:
- Hiển thị: model, variant, plate, color, năm, ngày bàn giao, số km, hạn bảo hành theo km/ngày, mốc bảo dưỡng tiếp theo.
- Với field BE chưa trả, FE đang hiển thị “Chưa cập nhật” hoặc tự tính mốc 5.000 km gần nhất.

**BE hiện tại**:
- `VehicleProfileDTO`: `vin`, `brand`, `model`, `variant`, `licensePlate`, `productionYear`, `color`, `currentMileage`, `warrantyEndDate`, `warrantyKmLimit`.
- Thiếu `deliveredAt`/`warrantyStartDate`, `modelCode`/`imageUrl`, `nextServiceKm`, `warrantyCoverage`.

**Cần**:
- Thêm `deliveredAt` (hoặc `warrantyStartDate`) để UI không hiện “Chưa cập nhật”.
- Thêm `modelCode` (map với catalog FE: `camry`, `corolla-cross`, `hilux`, …) hoặc `imageUrl` để ảnh xe không fallback sai model.
- Thêm `nextServiceKm` hoặc endpoint maintenance reminder; FE đang tự tính `ceil((mileage+1)/5000)*5000`, có thể lệch chính sách hãng.
- Nếu có gói bảo hành chi tiết, trả `warrantyCoverage[]` thay vì FE dùng nội dung demo.

#### 2.8. Chưa có API danh sách xe của khách

**FE hiện tại**:
- Sidebar `CustomerLayout` vẫn hiển thị xe demo vì chưa có endpoint lấy danh sách xe thuộc tài khoản.
- Các trang workshop dùng VIN từ query/localStorage, mặc định VIN seed `RL4BZ3CDX00000001` khi chưa có.

**Cần**:
- Thêm `GET /api/v1/services/vehicles/mine` (hoặc `/customers/mine/vehicles`) trả danh sách profile rút gọn của các xe thuộc customer đang đăng nhập.
- FE có thể dùng API này để bỏ dữ liệu demo ở sidebar và cho khách chọn xe.

### P1 — Cần thống nhất contract để tránh sai lệch

#### 2.9. Quote `DRAFT` vẫn được duyệt qua API

- `ServiceQuotationService.approve` cho phép `DRAFT`, `SENT_TO_CUSTOMER`, `PARTIALLY_APPROVED`.
- UI hiện chỉ hiện nút duyệt khi `SENT_TO_CUSTOMER`/`PARTIALLY_APPROVED`; `DRAFT` hiển thị “Cố vấn đang hoàn thiện báo giá”.
- Đề xuất: với role `CUSTOMER`, chỉ cho approve `SENT_TO_CUSTOMER`/`PARTIALLY_APPROVED`; `DRAFT` chỉ advisor được thao tác (hoặc trả 409 kèm message rõ).
- Tương tự `reject`: hiện cho phép reject mọi trạng thái trừ `APPROVED`; nên chặn `DRAFT` nếu nghiệp vụ yêu cầu khách chỉ phản hồi báo giá đã gửi.

#### 2.10. Appointment: thời gian và ràng buộc

- `appointmentDate` là `LocalDateTime`, không có timezone. FE gửi giờ local của trình duyệt; cần thống nhất BE hiểu là giờ Việt Nam hay UTC.
- `AppointmentService` yêu cầu thời điểm trong tương lai và VIN thuộc customer. FE đã validate 17 ký tự nhưng không thể biết ownership; cần giữ message lỗi rõ để UI hiển thị (FE đang hiển thị `error.message`).
- Chưa có kiểm tra sức chứa khung giờ; nếu muốn chặn double-booking cần bổ sung sau.

#### 2.11. Warranty claims / invoice / CSAT

- Các màn hiện tại chưa hiển thị warranty claim, hóa đơn và CSAT theo job card.
- Nếu Customer Portal sẽ mở các mục này, cần API tương ứng; nếu chưa, không cần thay đổi trong đợt này.

#### 2.12. Migration 011 làm hỏng database-init trên DB mới

**Hiện trạng**:
- `docker compose up -d postgres database-init redis mockoon-oem` dừng tại `011_workshop_p2_features.sql` với lỗi:
  `ERROR: column "code" of relation "maintenance_packages" does not exist`.
- Nguyên nhân: `004_workshop.sql` đã tạo `maintenance_packages` theo schema cũ (`package_id`, `model_id`, …). Migration 011 dùng `CREATE TABLE IF NOT EXISTS` với schema mới (`code`, `name`, `active`, `estimated_cost`, `recommended_items`) rồi `INSERT` ngay. Vì bảng đã tồn tại, lệnh CREATE bị bỏ qua và INSERT thất bại.
- Hệ quả: các migration/seed phía sau không chạy, gồm `workshop_seed.sql`. Trên volume cũ dữ liệu vẫn còn nên dễ tưởng là ổn; workshop-service khởi động được vì `ddl-auto=update` tự thêm cột, che mất lỗi migration.

**Cần**:
- Sửa 011 theo hướng idempotent: `ALTER TABLE ... ADD COLUMN IF NOT EXISTS` cho schema cũ, hoặc tạo bảng mới với tên khác rồi migrate dữ liệu.
- Test lại trên volume sạch (`docker compose down -v` rồi up) để chắc chắn database-init + seed chạy hết.
- Không dựa vào `ddl-auto=update` để bù migration; production nên chạy migration tường minh.

#### 2.13. Timestamp trả về là UTC nhưng không kèm offset

**Hiện trạng**:
- DB và workshop-service trong Docker dùng timezone UTC. Các field `createdAt`, `startTime`, `endTime`, `promisedAt`, `statusHistory.changedAt`, `customerApprovedAt` là `LocalDateTime`, ví dụ `2026-11-16T04:32:09.999`.
- FE parse trực tiếp nên trước đây hiển thị 04:32 thay vì 11:32 (lệch 7 giờ). Đã xác minh bằng dữ liệu thật: raw 04:32 UTC → giờ Việt Nam 11:32.
- FE đã bù bằng cách thêm `Z` cho timestamp dạng ISO không có offset trước khi format. Cách này giữ tương thích nếu BE sau này trả offset đầy đủ nhưng vẫn là workaround.

**Cần**:
- Trả timestamp theo ISO 8601 có offset (`2026-11-16T11:32:09+07:00` hoặc `...Z`) bằng `Instant`/`OffsetDateTime`, áp dụng cho job card, status history, quotation và service history.
- Ghi rõ contract: `appointmentDate` là giờ địa phương của khách (hiện FE gửi `yyyy-MM-dd'T'HH:mm:ss` không offset); các timestamp còn lại là UTC hoặc có offset.
- Seed/demo data nên dùng cùng quy ước để tránh lệch giờ giữa các màn.

#### 2.14. Seed job card có báo giá và timeline không nhất quán

**Hiện trạng**:
- Job card `JC-DEMO-VIOS-001` có quotation 001 `APPROVED` lúc seed và quotation 002 ban đầu `SENT_TO_CUSTOMER` (cùng tổng tiền).
- Status history đã có bước `CUSTOMER_APPROVED` từ quotation 001, nên UI hiển thị đồng thời “Khách duyệt báo giá” hoàn tất và một báo giá “CHỜ DUYỆT”.
- Ngày 2026-11-16 lúc 14:43, khách bấm “Từ chối” quotation 002. API trả `REJECTED` + `rejectionReason = "Rejected by customer"` nhưng **không có mốc thời gian từ chối**; status history của job card vẫn giữ `CUSTOMER_APPROVED` cũ. Trước khi sửa, FE rơi về quotation 001 và hiển thị “Bạn đã phê duyệt lúc 10:32”, gây hiểu nhầm là thời điểm từ chối.

**Cần**:
- Seed một kịch bản nhất quán:
  - Nếu muốn demo duyệt báo giá: chỉ để quotation hiện tại `SENT_TO_CUSTOMER`, timeline dừng trước `CUSTOMER_APPROVED`.
  - Nếu muốn demo đã duyệt: quotation hiện tại `APPROVED`, timeline có `CUSTOMER_APPROVED`.
  - Nếu muốn demo đã từ chối: quotation hiện tại `REJECTED`, timeline có sự kiện từ chối tương ứng (hoặc không có bước duyệt của quotation hiện tại).
- Không seed nhiều quotation cùng job card ở các trạng thái mâu thuẫn nếu FE chỉ hiển thị một quotation.
- Khi khách reject, cập nhật status history/trạng thái hiện tại để timeline không tiếp tục hiển thị “Khách duyệt báo giá” của báo giá cũ.
- Xem thêm 2.16 về việc thiếu `rejectedAt` và cờ xác định quotation hiện tại.

#### 2.15. Task trả bay dạng số và tên kỹ thuật viên chưa map được

**Hiện trạng thực tế**:
- Job card trả `bayNumber: "BAY-01"`, nhưng 5 task trả `bayId` 1–5; FE hiển thị `K1`…`K5`.
- Task chỉ có `technicianId`; FE hiển thị chung “Kỹ thuật viên”.
- Tên task trong seed là tiếng Anh (`Brake system diagnosis`, `Inspect front brake pads`, …), trong khi UI customer là tiếng Việt.

**Cần**:
- Trả `bayNumber` và `technicianName` trong task DTO như mục 2.5.
- Đồng bộ `bayId`/`bayNumber` giữa job card và task; nếu `K1` là mã khoang thật thì job card cũng nên dùng cùng hệ mã.
- Seed tên task tiếng Việt nếu đây là dữ liệu demo cho khách.

#### 2.16. Quotation thiếu mốc từ chối và cờ xác định báo giá hiện tại

**Hiện trạng**:
- `GET /job-cards/{id}/quotations` trả nhiều quotation nhưng DTO không có `createdAt`, `updatedAt`, `customerRejectedAt` hay `isCurrent`.
- Khi khách bấm từ chối lúc 14:43, quotation 002 chuyển `REJECTED`, có `rejectionReason`, nhưng không có thời điểm từ chối. API trả quotation này ở cuối mảng; FE phải dựa vào thứ tự mảng để chọn báo giá hiện tại.
- Job card vẫn giữ status history `CUSTOMER_APPROVED` của quotation cũ, nên timeline và trạng thái quotation hiện tại có thể mâu thuẫn.
- FE đã sửa để không rơi về quotation đã duyệt cũ khi quotation mới nhất bị từ chối, nhưng đây vẫn là suy luận từ thứ tự API, không phải contract rõ ràng.

**Cần**:
- Bổ sung vào quotation DTO:
  - `createdAt`, `updatedAt` (ISO 8601 có offset).
  - `customerRejectedAt` nullable (đặt khi reject).
  - `isCurrent: true` cho quotation đang có hiệu lực, hoặc trả `currentQuotationId` ở job card.
- Hoặc cung cấp endpoint riêng `GET /job-cards/{id}/quotations/current`.
- Tăng `quotationVersion` khi tạo báo giá mới; hiện các quotation demo đều là version `1`.
- Cập nhật status history khi khách reject (ví dụ `QUOTE_REJECTED`) để timeline customer phản ánh đúng.

**Ví dụ response mong muốn**:

```json
{
  "id": "51000001-1000-4000-8000-000000000002",
  "jobCardId": "33333333-3333-3333-3333-333333333333",
  "status": "REJECTED",
  "quotationVersion": 2,
  "createdAt": "2026-11-16T07:30:00Z",
  "updatedAt": "2026-11-16T07:43:00Z",
  "customerApprovedAt": null,
  "customerRejectedAt": "2026-11-16T07:43:00Z",
  "rejectionReason": "Rejected by customer",
  "isCurrent": true
}
```

---

## 3. Thứ tự ưu tiên đề xuất cho BE

1. Sửa migration 011 để database-init + seed chạy được trên volume sạch (blocker).
2. Bổ sung Dockerfile/seed cho parts-service để duyệt báo giá chạy end-to-end (blocker).
3. Trả timestamp có offset và thống nhất quy ước thời gian.
4. Bổ sung `customerRejectedAt`/`updatedAt`/`isCurrent` cho quotation, cập nhật status history khi reject và sửa seed nhất quán.
5. Bổ sung `advisorPhone`.
6. Bổ sung `note`, `license_plate`, `appointmentCode` cho appointment.
7. Bổ sung `technicianName`/`bayNumber` cho task; đồng bộ mã khoang.
8. Hợp nhất recall OEM + campaign nội bộ.
9. Bổ sung mileage/serviceType/dealer cho service history và các field còn thiếu của vehicle profile.
10. Thêm `/vehicles/mine`.
11. Siết điều kiện approve/reject cho customer.

## 4. Kết quả test thật với Docker (2026-11-16)

### Môi trường

- Chạy được: `mekong-postgres-17`, `mekong-redis`, `mekong-mockoon-oem`, `mekong-workshop-service` (`localhost:8084`).
- Không chạy được `parts-service`: thiếu Dockerfile (xem 2.2).
- `database-init` thất bại tại migration 011; `workshop_seed.sql` không tự chạy. Đã seed thủ công vào DB local để test (xem 2.12).
- Vite dev tạm chạy tại `http://localhost:5174` (5173 đang bị process khác chiếm) và đã dừng sau khi test.

### Kết quả Playwright với BE thật

- **Theo dõi sửa chữa** (`VIN RL4BZ3CDX00000001`): pass. Hiển thị `JC-DEMO-VIOS-001`, `IN_PROGRESS`, `BAY-01`, cố vấn demo, 15.000 km, 5 task, báo giá 3.135.000 ₫.
- **Duyệt báo giá**: gọi API thật, BE trả `503` do parts-service không chạy. UI hiển thị “Parts service is unavailable; please try again later”, giữ báo giá `SENT_TO_CUSTOMER`, không đánh dấu duyệt sai. Đây là hành vi đúng ở phía FE; luồng approve thành công chưa test được.
- **Từ chối báo giá**: ngày 2026-11-16 lúc 14:43, khách bấm từ chối quotation `51000001-...002`; API trả `REJECTED`, `rejectionReason = "Rejected by customer"`. Trước khi sửa, FE rơi về quotation `...001` đã duyệt từ seed và hiện “Bạn đã phê duyệt lúc 10:32”. Sau khi sửa mapping, UI hiển thị đúng badge “ĐÃ TỪ CHỐI”, thông báo “Bạn đã từ chối báo giá này…”, không còn hiện mốc duyệt cũ; đã xác minh bằng Playwright.
- **Sổ bảo hành** (`VIN RL4BZ3CDX00000003`): pass. Hiển thị Toyota Hilux 2.4E 4x2, biển `51A-TEST03`, 12.000 km, lịch sử sửa chữa 12.000 km · Mekong Auto, 4.372.500 ₫. Ngày bàn giao vẫn “Chưa cập nhật” và gói bảo hành vẫn dùng nội dung demo.
- **Tra cứu VIN** (`VIN RL4BZ3CDX00000001`): pass. Trả campaign `RC-2026-TAKATA-01` / `AIRBAG-MODULE-01`, chỉ hiển thị thông tin triệu hồi, không trả hồ sơ chủ xe.
- **Đặt lịch**: pass. Tạo appointment thật trong `service_appointments` với VIN, `2026-11-17 10:00:00`, `5000 km`, `PERIODIC_MAINTENANCE`, `BOOKED`; UI hiển thị mã `APT-<8 ký tự UUID>` và ngày 17/11/2026. Các appointment do test tạo đã được xoá sau khi xác minh.
- Console chỉ có một lỗi `503` đúng như kịch bản approve; không có lỗi runtime khác.

### Ghi chú kỹ thuật phía FE

- Đã bổ sung quy đổi UTC → giờ local cho timestamp workshop không kèm offset. Trước khi sửa, UI hiển thị 04:32/07:32; sau khi sửa hiển thị đúng 11:32/14:32. Workaround nằm trong `frontend/apps/customer-portal/src/services/workshop.ts`; vẫn nên sửa contract BE theo 2.13.
- Đã sửa mapping quotation để không rơi về báo giá đã duyệt cũ khi báo giá mới nhất bị từ chối. Với dữ liệu hiện tại, UI chọn quotation `REJECTED` ở cuối danh sách; đây vẫn là suy luận theo thứ tự API, cần contract rõ ràng theo 2.16.
- Không sửa backend/package dùng chung. Thay đổi chỉ nằm trong Customer Portal workshop và file note này.
- Khi BE lỗi kết nối (status `0`, `401`, `502`, `503`), màn theo dõi/sổ bảo hành rơi về dữ liệu demo và hiển thị nhãn “Dữ liệu demo”. Với lỗi `403`/`404`/`500`, FE hiển thị màn lỗi để tránh che giấu lỗi contract.
- Tra cứu VIN công khai không dùng demo và không trả hồ sơ chủ xe; nếu BE lỗi, FE hiển thị thông báo tra cứu thất bại.
- Form đặt lịch không tạo mã giả; mã hiển thị lấy từ `appointment.id` cho tới khi BE có `appointmentCode`.
- `GET /appointments` trả `403` với role customer; FE không dùng endpoint này nên không ảnh hưởng luồng hiện tại.
- Sau test, quotation `51000001-...002` vẫn ở `REJECTED` đúng như thao tác của khách; DB local đang ở trạng thái này, không phải seed mặc định. Khi cần demo lại luồng approve, BE nên tạo quotation mới hoặc reset DB theo seed đã sửa.

## 5. Checklist nghiệm thu cho BE

Đánh dấu pass khi chạy trên **volume sạch** và Customer Portal thật, không dùng mock:

- [ ] `docker compose down -v && docker compose up -d` chạy hết migration, gồm `011_workshop_p2_features.sql`, không có lỗi `maintenance_packages`.
- [ ] `workshop_seed.sql` tự chạy; job card, task, quotation, vehicle, appointment demo đầy đủ.
- [ ] `parts-service` build và chạy được, có catalog `PT-000001`; approve quotation reserve part thành công.
- [ ] Approve: quotation chuyển `APPROVED`, `customerApprovedAt` đúng giờ Việt Nam, timeline không còn “chờ duyệt”, UI ẩn nút duyệt.
- [ ] Reject: quotation chuyển `REJECTED`, có `customerRejectedAt` + `rejectionReason`, UI hiện đúng thời điểm từ chối, timeline không còn bước duyệt của quotation hiện tại.
- [ ] Mỗi job card có một quotation hiện tại rõ ràng (`isCurrent` hoặc `currentQuotationId`), không phụ thuộc thứ tự mảng.
- [ ] Tất cả timestamp (`createdAt`, `startTime`, `endTime`, `promisedAt`, history, approve/reject, service history) trả offset; UI không lệch giờ.
- [ ] Task trả `technicianName` + `bayNumber`; mã khoang thống nhất với job card.
- [ ] Service history trả mileage/serviceType/dealer; vehicle profile trả delivery date và dữ liệu bảo hành thật.
- [ ] Recall public hợp nhất OEM + campaign nội bộ, trả nhiều campaign, `recallFound: false` khi không có, không lỗi 502 khó hiểu.
- [ ] Appointment lưu `note`, `licensePlate`, có `appointmentCode`; thời gian đặt lịch đúng múi giờ Việt Nam.
- [ ] `GET /vehicles/mine` trả đúng xe của customer đang đăng nhập; sidebar customer không còn xe demo.
- [ ] Customer chỉ approve/reject quotation ở trạng thái được phép; `DRAFT` trả lỗi rõ ràng.
- [ ] Staff/Admin Portal vẫn build và các luồng hiện tại không bị ảnh hưởng bởi field/thời gian mới.
- [ ] Playwright customer pass 4 luồng: theo dõi, bảo hành, tra cứu recall-only, đặt lịch; approve/reject chạy thành công với parts-service.
