# Workshop Service — tài liệu tổng hợp Backend

> Phạm vi: đặt lịch, tiếp nhận, chẩn đoán, điều phối, báo giá, thi công, kiểm tra chất lượng, quyết toán, bảo hành/triệu hồi, phụ tùng thu hồi, phụ kiện trước bàn giao, chuyển chủ xe và đồng bộ xe bàn giao tại xưởng.
> Cập nhật lần cuối: **2026-12-19**.

Tài liệu này mô tả hành vi hiện có của `workshop-service`, API chính, các ranh giới tích hợp và bằng chứng kiểm thử. “Đã triển khai” nghĩa là logic/contract có trong source; không mặc định đồng nghĩa với đã nghiệm thu production.

## Thông tin module

| Thuộc tính | Giá trị |
| --- | --- |
| Module | `backend/workshop-service` |
| Nhánh / HEAD khi cập nhật | `feature/workshop-service` / `96a844109c1a160ce7f56353088d26bcfcba3192` (+ các thay đổi P2/tài liệu trên working tree) |
| Cổng | `8084` |
| Runtime | Java 21, Spring Boot 3.5.16 |
| Cơ sở dữ liệu | PostgreSQL 17, `mekong_workshop` |
| Múi giờ API | `Asia/Ho_Chi_Minh`; thời điểm trả theo ISO-8601 có offset `+07:00` |
| Migration Workshop mới nhất | `049_workshop_p2_operations_and_tech_uuid.sql` |

### Tình trạng và bằng chứng gần nhất

| Hạng mục | Kết quả | Phạm vi bằng chứng |
| --- | --- | --- |
| Unit & MockMvc test Workshop | `mvn -f backend/pom.xml -pl workshop-service -am test`: **477 tests run, 0 failures, 0 errors, 3 skipped (`BUILD SUCCESS`)** (2026-12-19) | Unit/MockMvc; không thay thế kiểm thử E2E/production |
| Kiểm tra diff | `git diff --check`: PASS | Kiểm tra whitespace |
| Migrations `036`–`049` | Đầy đủ DDL & seed idempotent cho phụ kiện trước bàn giao, đồng bộ xe bàn giao, quyết toán OEM, 5 loại dịch vụ, 8/8 dòng xe, `tax_rate`, chuyển chủ xe, Recall Claim, phụ tùng thu hồi, 300 VIN/50 VIN recall, 4 dòng `service_operations` & tách UUID `tech.staff02` | Có trong `Data Mekong-Auto/postgresql/migrations/`; cần áp dụng trên DB Docker/server trước khi chạy bản build mới |
| Khởi động ứng dụng & Gateway | `mekong-workshop-service` dùng Hibernate `ddl-auto: validate` | Cần chạy lại sau khi áp dụng migrations `036`–`049` |

**Phân biệt mức xác minh:** Maven suite (477 tests) xác minh unit/service/controller/security/client với dependency cô lập (kể cả `MockRestServiceServer` cho OEM, Parts, Sales, Finance). Các tích hợp end-to-end với container `sales-service`, `finance-service`, `parts-service`, `identity-service`, Mobile/WebSocket và production cần kiểm thử riêng trên môi trường ghép đầy đủ.

### Lịch sử các đợt Workshop Backend

| Mốc | Phạm vi đã triển khai | Migration chính |
| --- | --- | --- |
| Các đợt nền tảng | API đặt lịch, catalog thao tác/gói bảo dưỡng, Reception, Job Card/Task, báo giá, QC, Parts, CSAT, Recall, dashboard; xử lý review PR #95/#103/#106 và các lỗi P1/P2 liên quan | `019`–`027` |
| 2026-12-09 đến 14 | Request mode, nhắc lịch, khách tại quầy, audit duyệt báo giá, điều phối cấp xe, gói kiểm tra & báo cáo có cấu trúc, billing Warranty/Recall, audit trạng thái Warranty Claim | `028`–`035` |
| 2026-12-15 đến 18 | Phụ kiện trước bàn giao (`PUT/GET/cancel/reconcile-cancellation`, kiểm quyền `ownerSalesStaffId`), đồng bộ xe đã bàn giao từ Sales, quyết toán OEM Warranty (`submit-oem`/`payout-oem`), tra catalog `service_operations` cho `REPAIR`/`DIAGNOSTIC` | `036`, `038`–`040` |
| 2026-12-18 đến 19 — Chuẩn hóa & P0/P1/P2 | Chuẩn hóa 5 loại dịch vụ (`WorkshopServiceTypes`), phủ 8/8 dòng xe (`warranty_policies`, `maintenance_package_model_prices/parts`, `service_operations`), backfill `handed_off_at` & copy ảnh tiếp nhận sang Job Card (BE-WS-07), `taxRate` & `RestFinancePaymentVerifier`, chuyển chủ xe, sửa deadlock `WarrantyClaim` + lập Recall Claim từ Job Card, quản lý phụ tùng thu hồi (`warranty_returned_parts`), reserve/issue phụ tùng chính sách + nhả backorder khi hủy JC, seed DT16 300 VIN/50 VIN recall, tách UUID `tech.staff02` sang `...1113`, và `@Scheduled` đồng bộ Sales nền | `041`–`049` |

Các migration nằm trong `Data Mekong-Auto/postgresql/migrations/`. Migration Identity riêng không thuộc reactor Workshop.

## Mục lục

- [Phạm vi và trạng thái](#1-phạm-vi-và-trạng-thái)
- [Khởi chạy](#2-khởi-chạy)
- [Danh sách API](#3-danh-sách-api)
- [Luồng nghiệp vụ và trạng thái](#4-luồng-nghiệp-vụ-và-trạng-thái)
- [Phân quyền](#5-phân-quyền-basic-auth)
- [Payload mẫu](#6-payload-mẫu)
- [JSON lỗi](#7-json-lỗi-chuẩn)
- [Kiểm tra và QA](#8-kiểm-tra-và-hướng-dẫn-qa)
- [Giới hạn và việc còn mở](#giới-hạn-tích-hợp-và-việc-còn-mở)

## 1. Phạm vi và trạng thái

Các tính năng dưới đây mô tả phạm vi hiện có, không đồng nghĩa mọi luồng đã được tích hợp end-to-end hoặc sẵn sàng production.

### Dữ liệu xe mẫu (DT16)

VIN được kiểm tra theo độ dài 17 ký tự và phải có trong `customer_vehicles` ở các luồng tạo Job Card. Migration `048_workshop_dt16_seed_300_vins_and_recall.sql` (kết hợp `workshop_seed.sql`) seed đủ **300 VIN** (`RL4BZ3CDX00000001` đến `RL4BZ3CDX00000300`, `ON CONFLICT DO NOTHING`) trải đều **8/8 dòng xe chuẩn** (`VIOS`, `FORTUNER`, `HILUX`, `CAMRY`, `INNOVA-CROSS`, `COROLLA-CROSS`, `COROLLA-ALTIS`, `VELOZ-CROSS`), phân bổ giữa hai khách hàng demo `11111111-1111-4111-8111-111111111201` (`kh.nguyenvanan`, `0908111222`) và `11111111-1111-4111-8111-111111111202` (`kh.bichngoc`, `0919333444`). Chiến dịch triệu hồi `RC-2026-TAKATA-01` được seed sẵn với đúng **50 VIN** gồm 49 VIN `RL4BZ3CDX00000001`–`RL4BZ3CDX00000049` và VIN xe bàn giao mẫu từ Sales `MR2KUAAG2N0056519` (chỉ gắn trong `recall_campaign_vins`, không chèn trước vào `customer_vehicles` để giữ kịch bản test Sales Delivery Sync).

| Dòng xe (`model_code`) | Số lượng & phạm vi catalog |
| --- | --- |
| `VIOS`, `FORTUNER`, `HILUX`, `CAMRY`, `INNOVA-CROSS`, `COROLLA-CROSS`, `COROLLA-ALTIS`, `VELOZ-CROSS` | Đủ 8/8 trong `warranty_policies` (36 tháng / 100.000 km), `maintenance_package_model_prices`, `maintenance_package_model_parts`, `service_operations` (thao tác đặc thù + dùng chung) và 300 VIN `customer_vehicles` |

### Tính năng hiện có

| Phân hệ | Phạm vi hiện có | Trạng thái |
| --- | --- | --- |
| Appointment | Đặt lịch, kiểm tra slot/ngày, xác nhận, check-in, đổi/hủy, NO_SHOW, ghi audit và đúng giờ; hỗ trợ chuẩn hóa 5 loại dịch vụ (`WorkshopServiceTypes`), `requestMode` cho sửa chữa chung và log nhắc lịch. | Migrations `021`, `027`, `029`, `041`; không tự tạo Reception hoặc Job Card chỉ bằng thao tác đặt lịch |
| Reception | Check-in lịch hẹn/walk-in, tra cứu khách, nhận xe, checklist/ảnh (tự copy ảnh sang Job Card — BE-WS-07), hạng mục (tra catalog `service_operations` theo `itemCode` hoặc khớp tên không dấu duy nhất cho `REPAIR`/`DIAGNOSTIC`) và chẩn đoán sơ bộ. | Migrations `022`, `026`, `031`, `034`, `040` |
| Job Card | Tạo thủ công dạng `DRAFT`; tạo từ Appointment đã đến hoặc Reception đã `RECEIVED`; chuẩn hóa 5 loại dịch vụ (`PERIODIC_MAINTENANCE`, `GENERAL_REPAIR`, `INSPECTION_PACKAGE`, `WARRANTY_CLAIM`, `RECALL_SERVICE` + `BODY_PAINT`), copy ảnh tiếp nhận, dispatch cấp xe, timeline và liên kết claim/campaign. | Migrations `030`–`032`, `041`, `043` |
| Job Task | Quản lý trạng thái, approval, KTV/khoang, nguồn phát sinh và `billingParty`; KTV chỉ sửa ghi chú task được giao; nới truy vấn lịch sử `COMPLETED`/`CLOSED` trong khi giữ `handedOffAt IS NOT NULL` cho phiếu mở. | Migration `043` |
| Service Quotation | Báo giá theo labor/parts/inspection fee và lưu tường minh `taxRate` (scale 2); tổng khách chỉ tính hạng mục `CUSTOMER` đủ điều kiện trong khi `approve` giữ chỗ cả phụ tùng chính sách `WARRANTY`/`RECALL`. | Migration `044`; `QuotationLineEligibility.reservableParts` |
| Bảo dưỡng & Gói kiểm tra | Bảo dưỡng đủ 8/8 dòng xe (`packageInvoice` cộng đủ công + phụ tùng theo `maintenance_package_model_prices`); gói kiểm tra typed `inspectionPackageCode`/`systemCodes`, report nghiệm thu, `INSPECTION_ONLY` tính VAT theo `workshop.inspection.tax-rate` (mặc định `0.10`) và kiểm tra `FinancePaymentVerifier` khi > 0đ. | Migrations `031`, `033`, `034`, `042`, `049` |
| Warranty & Recall Claim | Tra `warranty_policies` 8/8 dòng xe; lập Claim trực tiếp từ `jobCardId` (`/from-job-card/{jobCardId}`, tự cộng `laborAmount`/`partsAmount`/`claimedAmount`, miễn hạn bảo hành cho `RECALL`); gửi hãng & nhận chi trả OEM (`submit-oem`, `payout-oem`); vòng đời mở khóa `APPROVED -> COMPLETED -> PAID -> CLOSED`; quản lý phụ tùng thu hồi (`warranty_returned_parts`). | Migrations `032`, `035`, `039`, `042`, `046`, `047`, `048` |
| Phụ kiện trước bàn giao (Sales) | `PUT`/`GET`/`POST .../cancel`, kiểm quyền `ownerSalesStaffId` cho `CAR_SALES_STAFF` (bypass với `SALES_MANAGER` & Workshop/Admin), và `POST .../reconcile-cancellation` đối soát hủy `CANCELLATION_PENDING_WORKSHOP`. | Migration `036` |
| Đồng bộ xe bàn giao & Chuyển chủ | Sync xe đã bàn giao từ Sales (`sync`/`reconcile`/`{handoverId}/sync`), hỗ trợ `@Scheduled` nền (tắt mặc định, dùng `service-token`); chuyển chủ xe tại xưởng (`transfer-ownership` & `ownership-history`), giữ nguyên `delivered_at`/bảo hành và không cho Sales ghi đè chủ mới (`CONFLICT_OWNERSHIP_DIFF`). | Migrations `038`, `045` |
| Checkout / Finance | Policy-only 0đ (Warranty/Recall) đi thẳng tới handover. Hóa đơn dương (bao gồm `INSPECTION_ONLY` > 0đ) xác minh qua `RestFinancePaymentVerifier` khi `workshop.finance.enabled=true` (mặc định `false` -> `UnavailableFinancePaymentVerifier` fail-closed `503`). | Migration `044`; `WorkshopFinanceClientConfig` |
| Parts / Backorder | Reserve/release/issue thật với `parts-service`, gồm cả phụ tùng chính sách (`/policy-parts/reserve`, `/policy-parts/issue`); `JobCardService.cancel` tự giải phóng reservation chính sách, hủy PO `DRAFT`/`ORDERED_FACTORY`, nhả backorder holds `RECEIVED`/`PARTIALLY_RECEIVED` và chặn hủy (`409 BACKORDER_IN_TRANSIT`) nếu PO đang vận chuyển. | `RestPartsClient`, `BackorderController`, `JobCardService` |
| QC, CSAT, Recall catalog, dashboard | QC theo Job Card, CSAT sau `COMPLETED`, chiến dịch Recall 50 VIN (`RC-2026-TAKATA-01`), 25 khoang và dashboard tổng hợp. | Migrations `011`, `013`, `048` |

### Dữ liệu seed và tài khoản kiểm thử

- Trong môi trường dev, Compose chạy `workshop_personnel_seed.sql`, `workshop_seed.sql`, `workshop_mobile_seed.sql` và `workshop_history_seed.sql` (cùng migrations `004`–`049`). History seed bổ sung đủ **3.000 Job Card**, không xóa dữ liệu nếu DB đã vượt ngưỡng.
- Migration `043` backfill `handed_off_at`/`handed_off_by` và seed phiếu mẫu `JC-DEMO-DISPATCH-001` cho `tech.staff01`; `workshop_mobile_seed.sql` cũng gán sẵn `handed_off_at`/`handed_off_by` cho `JC-DEMO-VIOS-001`.
- Tài khoản local dùng mật khẩu `password`: `service.advisor`, `foreman.qc`, `warranty`, `tech.staff01`, `tech.staff02`, `kh.nguyenvanan`, `kh.bichngoc` và `admin`; UUID/role liệt kê tại §5.
- **UUID `tech.staff02` đã tách khỏi xung đột `warranty`:** `01_identity.sql` dùng `11111111-1111-4111-8111-111111111112` cho `warranty` (`ROLE_WARRANTY_SPECIALIST`). Từ migration `049`, toàn bộ seed Workshop và DB hiện hữu chuyển `tech.staff02` sang UUID sạch **`11111111-1111-4111-8111-111111111113`**; không dùng `...1109` (`vehicle.wh`) hay `...1112` (`warranty`) làm KTV.

### API bổ sung đã triển khai

| Method | Endpoint | Quyền |
|---|---|---|
| GET | `/api/v1/services/maintenance-packages?mileageMilestone=&model=` | Authenticated |
| POST | `/api/v1/services/admin/maintenance-packages` | `ADMIN`, `SYSTEM_ADMIN`, `GENERAL_MANAGER` |
| GET | `/api/v1/services/service-operations?model=&category=` | Authenticated |
| GET | `/api/v1/services/inspection-packages`, `/inspection-groups` | Authenticated |
| POST | `/api/v1/services/inspection-packages/{code}/quote` | Authenticated |
| POST / GET | `/api/v1/services/customers/counter`, `/customers?phone=&name=&page=1&size=20` | `SERVICE_ADVISOR`, `FOREMAN_QC` |
| GET | `/api/v1/services/vehicles/{vin}/warranty-policy` | Customer sở hữu, staff, quản lý |
| POST / GET | `/api/v1/services/vehicles/{vin}/transfer-ownership`, `/vehicles/{vin}/ownership-history` | `SERVICE_ADVISOR`, `SERVICE_MANAGER`, `ADMIN`, `SYSTEM_ADMIN`, `GENERAL_MANAGER` |
| PUT / GET / POST | `/api/v1/services/pre-delivery-accessories/{salesRequestId}[/cancel]` | `CAR_SALES_STAFF` (ràng buộc `ownerSalesStaffId`), `SALES_MANAGER` (+ Workshop/Admin cho GET) |
| POST | `/api/v1/services/pre-delivery-accessories/{salesRequestId}/evaluate-pricing\|confirm\|request-revision\|reject\|sync-execution\|reconcile-cancellation` | `SERVICE_ADVISOR`, `FOREMAN_QC`, `SERVICE_MANAGER`, `ADMIN`, `SYSTEM_ADMIN`, `GENERAL_MANAGER`, `MANAGER`, `GM` |
| POST / GET | `/api/v1/services/integrations/sales-deliveries/sync\|reconcile\|{handoverId}/sync`, `/status` | POST: `SERVICE_ADVISOR`, `FOREMAN_QC`; GET `/status`: thêm quản lý/Admin |
| POST | `/api/v1/services/warranty-claims/from-job-card/{jobCardId}` | `SERVICE_ADVISOR`, `WARRANTY_SPECIALIST`, `SERVICE_MANAGER`, `ADMIN`, `SYSTEM_ADMIN`, `GENERAL_MANAGER`, `MANAGER`, `GM` |
| POST | `/api/v1/services/warranty-claims/{id}/submit-oem`, `/payout-oem` | `WARRANTY_SPECIALIST`, `SERVICE_MANAGER`, `ADMIN`, `SYSTEM_ADMIN`, `GENERAL_MANAGER`, `MANAGER`, `GM` |
| POST / GET / PATCH | `/api/v1/services/warranty-claims/{claimId}/returned-parts`, `/returned-parts`, `/returned-parts/{id}/status` | `WARRANTY_SPECIALIST`, `FOREMAN_QC`, `SERVICE_ADVISOR`, `SERVICE_MANAGER`, `ADMIN`, `SYSTEM_ADMIN`, `GENERAL_MANAGER` |
| POST | `/api/v1/services/job-cards/{id}/policy-parts/reserve`, `/policy-parts/issue` | `SERVICE_ADVISOR`, `FOREMAN_QC`, `WARRANTY_SPECIALIST`, `SERVICE_MANAGER`, `ADMIN`, `SYSTEM_ADMIN`, `GENERAL_MANAGER` |
| GET/POST/PUT/PATCH | `/api/v1/services/admin/warranty-policies[/{code}[/active]]` | `ADMIN`, `SYSTEM_ADMIN`, `GENERAL_MANAGER`, `WARRANTY_SPECIALIST` |
| GET/POST/PUT/DELETE | `/api/v1/services/admin/recall-campaigns[/{id}[/vins[/{vinId}]]]` | `ADMIN`, `SYSTEM_ADMIN`, `GENERAL_MANAGER`, `WARRANTY_SPECIALIST` |
| POST | `/api/v1/services/recalls/campaigns/sync-oem` | `SERVICE_ADVISOR`, `WARRANTY_SPECIALIST`, `SERVICE_MANAGER`, `ADMIN`, `SYSTEM_ADMIN`, `GENERAL_MANAGER`, `MANAGER`, `GM` |
| GET/POST/PATCH | `/api/v1/services/job-cards/{jobCardId}/inspection-reports[/{reportId}/items/{itemId}]` | `TECHNICIAN`, `FOREMAN_QC`, `SERVICE_ADVISOR`, quản lý theo thao tác |
| PATCH / POST | `/api/v1/services/job-cards/{jobCardId}/inspection-reports/{reportId}/foreman-accept`, `/generate-repair-tasks` | `FOREMAN_QC` (+ `SERVICE_ADVISOR` cho generate), `ADMIN`, `MANAGER`, `GM` |
| GET | `/api/v1/services/maintenance-reminders`, `/maintenance-reminders/mine` | Staff / `CUSTOMER` |
| POST / GET | `/api/v1/services/job-cards/{id}/csat`, `/csat` | POST `CUSTOMER`; GET customer/staff |
| GET / POST | `/api/v1/services/recalls/campaigns[/{id}/affected-vehicles\|invite]` | Staff / `WARRANTY_SPECIALIST` / Admin |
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

### Cấu hình biến môi trường triển khai (Server / Docker)

Khai báo đầy đủ trong `backend/workshop-service/src/main/resources/application.yml`:

| Biến môi trường | Mặc định local | Gợi ý Docker / Server | Ý nghĩa |
| --- | --- | --- | --- |
| `SALES_SERVICE_URL` | `http://localhost:8082` | `http://sales-service:8082` | Base URL gọi API giao xe `GET /api/v1/sales/integrations/workshop/deliveries` |
| `WORKSHOP_SALES_SYNC_ENABLED` | `false` | `true` (khi ghép Sales) | Bật/tắt đồng bộ xe đã bàn giao từ Sales |
| `WORKSHOP_SALES_SYNC_SCHEDULED_ENABLED` | `false` | `true` (khi cần đồng bộ nền) | Bật `@EnableScheduling` & `SalesDeliverySyncScheduler` chạy định kỳ |
| `WORKSHOP_SALES_SYNC_FIXED_DELAY_MS` | `300000` (5 phút) | `300000` | Chu kỳ chạy `syncIncremental()` của scheduler |
| `WORKSHOP_SALES_SYNC_SERVICE_TOKEN` | rỗng | Bearer JWT có quyền đọc deliveries | Token cho luồng `@Scheduled` nền (không có `SecurityContext`); thiếu token scheduler sẽ bỏ qua an toàn, không spam `401` |
| `FINANCE_SERVICE_URL` | `http://localhost:8086` | `http://finance-service:8086` | Base URL gọi `GET /api/v1/finance/invoices/by-source/payment-status` |
| `WORKSHOP_FINANCE_ENABLED` | `false` | `true` (khi ghép Finance) | Bật `RestFinancePaymentVerifier`; khi `false` dùng `UnavailableFinancePaymentVerifier` (fail-closed `503` cho hóa đơn > 0đ) |
| `WORKSHOP_INSPECTION_TAX_RATE` | `0.10` | `0.10` | Thuế suất VAT cho quyết toán `INSPECTION_ONLY` (`0..1`) |
| `PARTS_SERVICE_URL` | `http://localhost:8085` | `http://parts-service:8085` | Base URL `parts-service` (tra catalog, reserve/release/issue, backorder) |
| `OEM_MOCK_URL` | `http://localhost:3001` | `http://mockoon-oem:3001` | Base URL cổng giả lập OEM (Recall, Warranty Claim submit & payout) |
| `IDENTITY_SERVICE_BASE_URL` | `http://localhost:8081` | `http://identity-service:8081` | Base URL tra cứu/tạo khách tại quầy và kiểm tra tài khoản portal |
| `WORKSHOP_JWT_ISSUER`, `WORKSHOP_JWT_JWK_SET_URI`, `WORKSHOP_JWT_AUDIENCE` | rỗng / `mekong-workshop` | `http://identity-service:8081` / `.../.well-known/jwks.json` | Bắt buộc cấu hình trong profile `prod` |
| `MINIO_ENDPOINT`, `MINIO_PUBLIC_URL`, `MINIO_BUCKET`, `MINIO_ACCESS_KEY`, `MINIO_SECRET_KEY` | `http://localhost:9000` / `mekong-workshop` | `http://minio:9000` + origin LAN/HTTPS | Lưu ảnh tiếp nhận Reception & Job Card |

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
| `POST` | `/appointments/{id}/remind` | Advisor/Foreman ghi nhận lần nhắc khách qua PHONE/SMS/ZALO | `200`; nhắc quá sớm trả `409 REMINDER_RECENT` |
| `GET` | `/appointments` | Danh sách kèm `customerName`, `customerPhone`, `vehicleModel` | `200` |
| `GET` | `/appointments?vin={vin}` | Lọc theo VIN, cùng DTO hiển thị | `200` |
| `PATCH` | `/appointments/{id}/schedule` | Body `appointmentDate` + `reason`; giữ state hiện tại, lưu slot cũ/mới trong audit | `200` |
| `GET` | `/appointments/{id}/history` | Timeline trạng thái, lịch cũ/mới, actor, role, reason và thời điểm | `200` |

Trạng thái Appointment: `PENDING_CONFIRMATION`, `CONFIRMED`, `ARRIVED`, `CANCELLED`, `NO_SHOW`. Mã `APT-...` được sinh server-side và có unique index; record hủy được giữ lại nên code không được tái sử dụng. Reschedule không thêm trạng thái phụ mà giữ trạng thái hiện tại. `NO_SHOW` yêu cầu reason và chỉ được ghi sau `appointmentDate + noShowGraceMinutes`; mặc định `noShowGraceMinutes=15`.

Với `serviceType=GENERAL_REPAIR`, request phải có `requestMode=INSPECTION` hoặc `REPAIR_ON_REQUEST`; loại dịch vụ khác không được gửi `requestMode`. `INSPECTION` thêm operation `INSPECTION_FEE` vào danh sách hạng mục và thời lượng được tính từ catalog. Giá không lấy từ client. `AppointmentResponseDTO` trả `requestMode`, `noShowGraceMinutes` và `arrivalToleranceMinutes`.

**Nhắc lịch:** body gồm `channel` (`PHONE`, `SMS`, `ZALO`), `result` (`CONFIRMED`, `NO_ANSWER`, `CALLBACK_LATER`, `WRONG_NUMBER`) và `note` tùy chọn. Chỉ lịch `PENDING_CONFIRMATION`/`CONFIRMED` được nhắc. Backend lưu `appointment_reminders`, đồng thời ghi event `REMINDED` vào lịch sử Appointment. Mặc định cooldown là 60 phút (`workshop.appointment.reminder-grace-minutes`). API trả `409 REMINDER_RECENT` nếu lần nhắc gần nhất còn trong cooldown hoặc đã có lần nhắc kể từ lần đổi giờ gần nhất; response có `lastRemindedBy` và `lastRemindedAt`. DTO trả `lastRemindedAt`, `lastRemindedBy`, `lastReminderResult`, `reminderCount` và `reminderDue`.

**Batch availability theo ngày** nhận body gồm `vin`, `date` (`yyyy-MM-dd`) và `items` tùy chọn, mỗi item theo contract `AppointmentItemRequest`. Response gồm `date`, `slotIntervalMinutes` (30 phút) và `slots[]`; mỗi slot có `appointmentDate`, `estimatedDurationMinutes`, `capacity`, `occupiedCapacity`, `status` và `reason`. API dùng cùng quy tắc giờ hoạt động, ngày nghỉ, thời lượng và sức chứa như kiểm tra slot đơn. Việc FE sử dụng endpoint này cần xác minh riêng trên bản FE tương ứng. Ví dụ:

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
| `PATCH` | `/job-cards/{id}/dispatch` | Điều phối cấp xe: bay, KTV chính/phụ và task đủ điều kiện | `200` |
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

Các endpoint trả Job Card dùng `JobCardResponse`, gồm `promisedAt`, `bayNumber`, `advisorName`, `technicianNames`, `statusHistory`, `cancelledReason`, `primaryBayId`, `leadTechnicianId`, `helperTechnicianId`, `handedOffAt`, `billingMode`, `recallCampaignVinId` và `warrantyClaimId`. `bayNumber` lấy từ task đang chiếm khoang; nếu không có task đang hoạt động thì lấy khoang đầu tiên theo thứ tự tên task. Tên nhân sự được tra trong bảng `workshop_personnel`. Nếu chưa có bản ghi nhân sự tương ứng, tên cố vấn là `null` và danh sách kỹ thuật viên chỉ gồm tên đã tra được.

Mỗi lần tạo Job Card ghi trạng thái khởi tạo; mỗi lần trạng thái thực sự đổi qua API cập nhật, checkout, hủy hoặc handover ghi thêm `job_card_status_history` với thời gian và tài khoản thực hiện. Gửi lại cùng trạng thái không tạo thêm dòng lịch sử.

#### Hủy Job Card

`PATCH /api/v1/services/job-cards/{id}/cancel?reason={reason}` dành cho `SERVICE_ADVISOR` và `FOREMAN_QC`. Backend chuyển Job Card sang `CANCELLED`, lưu `cancelledReason` và ghi timeline. Không cho phép hủy Job Card đã `COMPLETED`, `CLOSED`, `CANCELLED` hoặc `PAYMENT_PENDING`; trả `409`.

Alias tương thích: `PATCH /api/v1/job-cards/{id}/cancel?reason={reason}`.

Nếu Job Card có báo giá `APPROVED` chứa item phụ tùng, Workshop gọi Parts `POST /api/v1/parts/job-cards/{jobCardId}/release` trước khi lưu trạng thái `CANCELLED`. Payload gồm `quotationId`, `quotationVersion`, `reason=JOB_CARD_CANCELLED` và `notes`. Nếu Parts từ chối hoặc không kết nối được, trạng thái Job Card không bị chuyển sang `CANCELLED`; lỗi được trả về client.

#### Handover / Complete

`PATCH /api/v1/services/job-cards/{id}/handover` dành cho `SERVICE_ADVISOR`, với alias `/complete`. API chỉ chấp nhận Job Card ở `PAYMENT_PENDING`, chuyển sang `COMPLETED`, cập nhật `endTime` và ghi status history. Hóa đơn 0đ không cần xác nhận thu tiền. Với hóa đơn dương, adapter hiện trả `503 FINANCE_PAYMENT_VERIFICATION_UNAVAILABLE` do Finance chưa cung cấp verifier; khi tích hợp xong, handover chỉ hoàn tất sau khi verifier xác nhận invoice đã thanh toán. Recall VIN và claim đã duyệt được cập nhật hoàn tất idempotent cùng transaction. Các trạng thái khác trả `409`; không thể bỏ qua handover qua API cập nhật status thường.

`PATCH /api/v1/services/job-cards/{id}` bổ sung thông tin RO gồm `foremanId`, `intakeOdometer`, `fuelLevel`, `initialSymptoms`; cập nhật chi tiết tạo change log. Không cho cập nhật khi Job Card `COMPLETED`, `CLOSED`, `CANCELLED` hoặc `PAYMENT_PENDING`. `GET /api/v1/services/job-cards/{id}/change-logs` trả lịch sử thay đổi.

#### Dispatch cấp xe và phạm vi nhìn thấy Job Card

`PATCH /api/v1/services/job-cards/{id}/dispatch` dành cho `FOREMAN_QC`, `MANAGER`, `GM`, `ADMIN` và `SERVICE_MANAGER`. Body cần `leadTechnicianId`; `helperTechnicianId` và `bayId` tùy chọn. Nếu thiếu `bayId`, backend chọn một bay active còn trống. KTV phải active, có role `TECHNICIAN`, và KTV chính/phụ phải khác nhau. Việc kiểm tra bận loại trừ các task của chính Job Card để xe không tự xung đột với mình.

Dispatch khóa Job Card, KTV, bay và các task trong transaction. Báo giá hiện hành `SENT_TO_CUSTOMER`/`PARTIALLY_APPROVED` chặn điều phối. Task `PENDING`/`DISPATCHED` có approval `NOT_REQUIRED`/`APPROVED` được gán KTV chính, bay và chuyển `DISPATCHED`; task chờ duyệt, bị từ chối hoặc task Warranty chưa có claim `APPROVED` được trả trong `skippedTasks`.

Quyền xem phiếu được lọc ở danh sách, chi tiết và change logs: `SERVICE_ADVISOR` xem phiếu mình tạo/bàn giao; `FOREMAN_QC` xem phiếu đã bàn giao; `TECHNICIAN` xem phiếu được gán cấp xe hoặc có task của mình; `MANAGER`, `GM`, `ADMIN` xem toàn bộ. Không thuộc phạm vi thì trả như tài nguyên không tồn tại/không được phép theo API. `GET /job-cards/technician-tasks` bao gồm task của KTV chính và phụ.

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

**Lưu ý tạo xe:** endpoint POST chỉ dành cho `SERVICE_ADVISOR`/`ADMIN`. Nếu body bỏ `customerId`, code hiện tại gán customer demo `11111111-1111-4111-8111-111111111201`; khi tạo xe cho khách khác phải gửi đúng `customerId`. Không dùng fallback demo này cho dữ liệu production.

#### Checkout (Invoice DTO)

**Endpoint:** `POST /api/v1/services/job-cards/{id}/checkout`

**Quyền:** `SERVICE_ADVISOR`, `FOREMAN_QC`

**Request body:** Không yêu cầu.

**Điều kiện lần gọi đầu**

1. Luồng customer-pay thông thường: Job Card đang `QC_PASSED`, có phiếu QC mới nhất `PASSED`, không còn task khách trả `PENDING_APPROVAL` và có báo giá hiện hành `APPROVED`/`PARTIALLY_APPROVED`.
2. Job Card chỉ có nội dung gói bảo dưỡng đã được xác nhận (`IN_PACKAGE`) có thể checkout không cần quotation; Invoice DTO tính từ task thuộc gói đủ điều kiện.
3. Job Card `WARRANTY_ONLY`/`RECALL_ONLY` không có task `CUSTOMER` có thể checkout sau QC với Invoice DTO 0đ.
4. Nhánh `INSPECTION_ONLY` có đường checkout phí kiểm tra riêng, cần diagnosis hoàn tất và không còn repair task mở.

Nếu có nhiều báo giá đã duyệt, backend chọn báo giá có `customerApprovedAt` mới nhất.

**Kết quả**

- Thành công trả HTTP `200`, chuyển Job Card sang `PAYMENT_PENDING` và trả Invoice DTO.
- Các giá trị tiền được lấy từ báo giá/catalog snapshot hoặc phí kiểm tra lưu trong Job Card; không nhận tổng tiền từ client.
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
| Không có báo giá khách duyệt trong luồng cần báo giá | `400` | `QUOTATION_NOT_APPROVED`; ngoại lệ là Job Card chỉ có gói đã xác nhận, policy-only hoặc nhánh inspection-only đủ điều kiện. |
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

KTV được cập nhật riêng `notes` của task gán cho chính mình khi Job Card ở `INTAKE`, `INSPECTING` hoặc `IN_PROGRESS`; request của KTV không được dùng để thay đổi giờ công hay đơn giá. `billingParty` nhận `CUSTOMER`, `WARRANTY` hoặc `RECALL`; task Warranty/Recall phải có đơn giá 0 và approval `NOT_REQUIRED`.

Với `GENERAL_REPAIR`, Reception phải có ít nhất một trong `preliminarySymptoms`, `preliminaryFindings` hoặc `preliminaryChecks` trước khi tạo Job Card. Job Card được tạo thêm task `DIAGNOSIS` 0đ/`NOT_REQUIRED`; phải hoàn tất và ghi notes của task chẩn đoán trước khi chuyển `QUOTED`. Findings có thể sinh task `REPAIR` nguồn `DIAGNOSIS_FINDING`; liên kết report item có unique guard để chống tạo trùng.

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

Tổng báo giá chỉ gồm task khách trả (`billingParty=CUSTOMER`) đủ điều kiện; bỏ task `DIAGNOSIS`, task `CANCELLED`/`REJECTED` và task chính sách Warranty/Recall. Task thuộc gói bảo dưỡng có `approvalOrigin=IN_PACKAGE`, `approvalStatus=NOT_REQUIRED`; hạng mục phát sinh ngoài gói chờ khách duyệt. Không cho bắt đầu thi công hoặc checkout khi còn task khách trả `PENDING_APPROVAL`.

Khi gửi báo giá, `INTAKE`/`INSPECTING` tự chuyển sang `QUOTED`. Khi duyệt, Job Card chuyển `QUOTED -> CUSTOMER_APPROVED`; báo giá lưu `approvedBy`, `approvalChannel` (`PORTAL`/`COUNTER`) và `approvedAt`. Cả `CUSTOMER` và `SERVICE_ADVISOR` có thể duyệt/từ chối theo quyền hiện có. Tuy nhiên, nhân viên không được duyệt/từ chối tại quầy báo giá `SENT_TO_CUSTOMER` nếu Identity xác nhận khách có portal; trả `409 CUSTOMER_ACTION_REQUIRED`. Khách cần tự quyết định trên portal. Khi từ chối toàn bộ, Job Card được mở lại `INSPECTING` cho sửa chữa chung/gói kiểm tra hoặc `INTAKE` cho luồng khác.

### Gói kiểm tra và quyết toán phí kiểm tra

| Method | Endpoint | Mô tả |
| --- | --- | --- |
| `GET` | `/api/v1/services/inspection-packages` | Danh mục gói đang hiệu lực |
| `GET` | `/api/v1/services/inspection-groups` | Nhóm/hạng mục kiểm tra đang hoạt động |
| `POST` | `/api/v1/services/inspection-packages/{code}/quote` | Báo giá theo gói, nhóm hệ thống và resolution |

Migration 031 seed 9 nhóm hệ thống và ba gói:

| Mã | Giá gốc | Số nhóm bao gồm | Phụ phí nhóm thêm | Giảm phí nếu `resolution=REPAIR` |
| --- | ---: | ---: | ---: | ---: |
| `GENERAL` | 300.000đ | 9 | 0đ | 100% |
| `TOPIC` | 600.000đ | 2 | 50.000đ/nhóm | 50% |
| `ADVANCED` | 1.000.000đ | 3 | 100.000đ/nhóm | 30% |

Tạo Job Card từ Reception có gói kiểm tra sẽ tạo một task `DIAGNOSIS`/`NOT_REQUIRED` cho mỗi nhóm được chọn (cũng áp dụng khi tạo từ Appointment có `inspectionPackageCode` mà không qua Reception). Trạng thái gồm `INSPECTING` và `INSPECTION_COMPLETED`; `resolution` là `PENDING`, `INSPECTION_ONLY` hoặc `REPAIR`. Nhánh `INSPECTION_ONLY` tính VAT theo `workshop.inspection.tax-rate` (mặc định `0.10`) và bắt buộc xác minh thanh toán qua `FinancePaymentVerifier` khi `totalAmount > 0` trước khi đánh dấu thu phí và chuyển `INSPECTION_COMPLETED`.

### Chuẩn hóa 5 loại dịch vụ (`WorkshopServiceTypes` & Migration `041`)

- **Appointment (`service_appointments_appointment_type_check`):** chuẩn hóa alias về bộ mã DB: `PERIODIC_MAINTENANCE` (`MAINTENANCE`), `GENERAL_REPAIR` (`REPAIR`), `INSPECTION_PACKAGE` (`INSPECTION`, `PACKAGE_INSPECTION`), `WARRANTY_CLAIM` (`WARRANTY`), `RECALL` (`RECALL_SERVICE` vẫn hợp lệ DB CHECK; mặc định giữ `RECALL`).
- **Job Card (`ck_job_cards_service_type`):** chuẩn hóa alias về `PERIODIC_MAINTENANCE`, `GENERAL_REPAIR`, `BODY_PAINT`, `INSPECTION_PACKAGE`, `WARRANTY_CLAIM`, `RECALL_SERVICE` (từ chối mã không hợp lệ bằng `400 INVALID_SERVICE_TYPE`). Walk-in có `inspectionPackageCode` tự nhận `INSPECTION_PACKAGE`; walk-in có hạng mục `MAINTENANCE_PACKAGE` tự nhận `PERIODIC_MAINTENANCE`.

### Billing chính sách: Warranty, Recall & Phụ tùng chính sách

`JobCard.billingMode`: `CUSTOMER_PAY`, `WARRANTY_ONLY`, `RECALL_ONLY`, `MIXED`. `JobTask.billingParty`: `CUSTOMER`, `WARRANTY`, `RECALL`. Chỉ task `CUSTOMER` được đưa vào tổng tiền khách chịu phí (`QuotationLineEligibility.eligibleParts`), còn khi duyệt báo giá hoặc xuất kho, hệ thống dùng `QuotationLineEligibility.reservableParts` để giữ chỗ/xuất kho cả phụ tùng gắn task `WARRANTY`/`RECALL`. Task `DIAGNOSIS` 0đ không làm sai điều kiện `isPolicyOnly` khi checkout 0đ.

Với Job Card bảo dưỡng gói không qua báo giá khách (`packageInvoice`), tổng tiền cộng đủ tiền công và tiền phụ tùng gói theo dòng xe từ `maintenance_package_model_prices` (+ 10% VAT).

Với Job Card `WARRANTY_ONLY` / `RECALL_ONLY` không có báo giá khách, nhân viên có thể giữ chỗ/xuất phụ tùng chính sách trực tiếp:

| Method | Endpoint | Mô tả | Thành công |
| --- | --- | --- | --- |
| `POST` | `/job-cards/{id}/policy-parts/reserve` | Giữ chỗ phụ tùng chính sách (`WARRANTY`/`RECALL`); tự lấy `requiredPartCode` từ chiến dịch Recall nếu body trống | `204` |
| `POST` | `/job-cards/{id}/policy-parts/issue` | Xuất kho phụ tùng chính sách trực tiếp (cũng được tự động xuất best-effort khi Job Card vào `IN_PROGRESS`) | `204` |

Khi hủy Job Card (`PATCH /job-cards/{id}/cancel`), ngoài nhả reservation báo giá, `JobCardService` tự nhả reservation phụ tùng chính sách chưa xuất, gọi `cancelBackorder` với PO `DRAFT`/`ORDERED_FACTORY`, gọi `releaseBackorderHolds` với PO `RECEIVED`/`PARTIALLY_RECEIVED`, và fail-closed `409 BACKORDER_IN_TRANSIT` nếu có PO đang vận chuyển từ hãng.

Warranty policy được tra qua `GET /api/v1/services/vehicles/{vin}/warranty-policy` (đủ 8/8 dòng xe từ migration `042`). Khi tạo liên kết claim, server kiểm tra lại hạn/ngưỡng km; hết hạn trả `422 WARRANTY_EXPIRED`, trừ override theo quyền quản lý. Task Warranty chỉ dispatch/thi công khi claim đã `APPROVED` (hoặc `COMPLETED`/`PAID`/`CLOSED`).

Job Card Recall phải liên kết đúng campaign VIN của chính chiếc xe. Khi handover chuyển Job Card sang `COMPLETED`, backend cập nhật `recall_campaign_vins` (`completion_status`, `completed_at`, `job_card_number`) idempotent trong cùng transaction; `completeWarrantyClaim` chấp nhận claim đã `APPROVED`/`COMPLETED`/`PAID`/`CLOSED` mà không chặn bàn giao hay hạ ngược trạng thái `PAID`.

### Chuyển chủ xe & Đồng bộ xe bàn giao từ Sales

| Method | Endpoint | Mô tả | Thành công |
| --- | --- | --- | --- |
| `POST` | `/vehicles/{vin}/transfer-ownership` | Ghi nhận chuyển chủ xe tại xưởng (lưu `vehicle_ownership_history`, cập nhật chủ mới trong `customer_vehicles`, giữ nguyên `delivered_at` & chính sách bảo hành theo VIN) | `200` |
| `GET` | `/vehicles/{vin}/ownership-history` | Lịch sử chuyển chủ theo VIN | `200` |
| `POST` | `/integrations/sales-deliveries/sync` | Đồng bộ tăng dần xe đã bàn giao từ Sales | `200` |
| `POST` | `/integrations/sales-deliveries/reconcile` | Đối soát toàn bộ xe đã bàn giao từ Sales | `200` |
| `POST` | `/integrations/sales-deliveries/{handoverId}/sync` | Đồng bộ 1 biên bản bàn giao cụ thể | `200` |
| `GET` | `/integrations/sales-deliveries/status` | Trạng thái checkpoint và thống kê kết quả đồng bộ | `200` |

Nếu xe đã chuyển chủ tại xưởng, các lần sync lại từ Sales với người mua ban đầu không ghi đè chủ hiện tại (`CONFLICT_OWNERSHIP_DIFF`). Khi bật `WORKSHOP_SALES_SYNC_SCHEDULED_ENABLED=true` và cấu hình `WORKSHOP_SALES_SYNC_SERVICE_TOKEN`, `SalesDeliverySyncScheduler` tự gọi `syncIncremental()` theo chu kỳ `WORKSHOP_SALES_SYNC_FIXED_DELAY_MS` (mặc định 5 phút).

### Phụ kiện trước bàn giao (Sales ↔ Workshop)

| Method | Endpoint | Quyền & ghi chú | Thành công |
| --- | --- | --- | --- |
| `PUT` | `/pre-delivery-accessories/{salesRequestId}` | `CAR_SALES_STAFF` (bắt buộc UUID caller khớp `ownerSalesStaffId`, sai trả `403 PRE_DELIVERY_ACCESSORY_FORBIDDEN`), `SALES_MANAGER`; idempotent qua `Idempotency-Key` (UUID) | `200` / `201` |
| `GET` | `/pre-delivery-accessories/{salesRequestId}` | `CAR_SALES_STAFF` (theo `ownerSalesStaffId`), `SALES_MANAGER`, Workshop/Admin | `200` |
| `POST` | `/pre-delivery-accessories/{salesRequestId}/cancel` | `CAR_SALES_STAFF` (theo `ownerSalesStaffId`), `SALES_MANAGER`; trả `CANCELLED`, `CANCELLATION_PENDING_WORKSHOP` hoặc `REJECTED_BY_WORKSHOP` | `200` |
| `POST` | `/pre-delivery-accessories/{salesRequestId}/reconcile-cancellation` | Workshop/Admin; đối soát lại yêu cầu đang ở `CANCELLATION_PENDING_WORKSHOP` (nhả phụ tùng/backorder -> `CANCELLED` hoặc `REJECTED_BY_WORKSHOP`), giữ nguyên `cancelOperationId` và tăng `eventSequence` | `200` |

### Lựa chọn gói và báo cáo kiểm tra typed

`inspectionPackageCode` và `inspectionSystemCodes` được lưu thành các trường có kiểu ở Appointment, Reception và Job Card; lựa chọn đi theo luồng đặt lịch/tiếp nhận/bàn giao, không dựa vào marker trong `note`. Báo cáo kiểm tra được lưu ở `inspection_reports`/`inspection_report_items`, dùng trạng thái item `PASS`, `NEEDS_WORK`, `NOT_CHECKED`, findings và measurements JSONB. KTV cập nhật item được phân công; Quản đốc nghiệm thu qua `foreman-accept`, sau đó report bị khóa. `generate-repair-tasks` chỉ sinh task `REPAIR` từ `NEEDS_WORK` sau nghiệm thu và idempotent theo `report_item_id`.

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

### Warranty / Recall Claims & Phụ tùng thu hồi

| Method | Endpoint | Mô tả | Thành công |
| --- | --- | --- | --- |
| `POST` | `/warranty-claims` | Tạo yêu cầu bảo hành; khách chỉ gửi `WARRANTY` cho VIN thuộc mình (cấm khách gửi `RECALL` trực tiếp — `403 RECALL_CLAIM_STAFF_ONLY`) | `201` |
| `POST` | `/warranty-claims/from-job-card/{jobCardId}` | Lập `WARRANTY` hoặc `RECALL` Claim trực tiếp từ Job Card đã đạt QC/hoàn tất; tự tính `laborAmount`, `partsAmount`, `claimedAmount`; miễn kiểm tra hạn bảo hành khi `claimType=RECALL` | `201` |
| `GET` | `/warranty-claims`, `/warranty-claims?vin={vin}`, `/warranty-claims/mine` | Lấy danh sách yêu cầu (trả thêm `claimType`, `laborAmount`, `partsAmount`, `claimedAmount`, `oemRef`, `approvedAmount`, `paidAt`) | `200` |
| `PATCH` | `/warranty-claims/{id}/status?status={status}&reason={reason}` | Cập nhật trạng thái theo vòng đời `SUBMITTED -> OPEN/PENDING_APPROVAL -> APPROVED/REJECTED`, `APPROVED -> COMPLETED/PAID`, `COMPLETED -> PAID/CLOSED`, `PAID -> CLOSED` | `200` |
| `POST` | `/warranty-claims/{id}/submit-oem` | Gửi Claim sang OEM Mock (`POST /api/v1/oem/warranty-claims`), tự lấy `claimedAmount` của claim nếu body trống; lưu `oemRef`, `approvedAmount`, `oemSubmittedAt` | `200` |
| `POST` | `/warranty-claims/{id}/payout-oem` | Yêu cầu hãng chi trả (`POST /api/v1/oem/warranty-claims/{claimId}/payout`); chạy được trên cả `APPROVED` và `COMPLETED`, chuyển `PAID` và lưu `paidAt` | `200` |
| `POST` | `/warranty-claims/{claimId}/returned-parts`, `/returned-parts` | Ghi nhận phụ tùng thu hồi (failed/returned parts) gắn với claim và/hoặc Job Card (`PENDING_RETURN`) | `201` |
| `GET` | `/warranty-claims/{claimId}/returned-parts`, `/returned-parts?warrantyClaimId=&jobCardId=` | Liệt kê danh sách phụ tùng thu hồi | `200` |
| `PATCH` | `/returned-parts/{id}/status` | Chuyển trạng thái phụ tùng thu hồi: `PENDING_RETURN -> RECEIVED_AT_WAREHOUSE -> SHIPPED_TO_OEM` hoặc `SCRAPPED` (lưu `trackingNumber`, `note`, `handledBy`) | `200` |

`WarrantyClaimResponseDTO` bổ sung thông tin khách/xe từ Workshop snapshot, phân loại `claimType` (`WARRANTY` / `RECALL`), `laborAmount`, `partsAmount`, `claimedAmount`, `jobCardId` và các trường quyết toán OEM (`oemRef`, `approvedAmount`, `paidAt`).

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

Luồng nghiệp vụ chính (các nhánh có thể bỏ qua hoặc thay đổi bước báo giá được mô tả ở các mục dưới):

```text
Appointment / Reception
  -> Job Card + Job Tasks
  -> Diagnosis / Dispatch / Quotation theo loại dịch vụ và bên chi trả
  -> Thi công
  -> QC Inspection (PASSED)
  -> Checkout (Invoice DTO)
  -> PAYMENT_PENDING -> Handover -> COMPLETED -> CLOSED
```

Khi tạo Job Card từ Appointment:

1. VIN và `customerId` được lấy từ Appointment.
2. Service Advisor tạo Job Task và báo giá.
3. Job Task có thể được gán kỹ thuật viên và khoang sửa chữa.
4. QC Inspection phải đạt `PASSED` trước các bước cuối quy trình.
5. Checkout tạo Invoice DTO và đưa Job Card sang `PAYMENT_PENDING`; hóa đơn 0đ handover được, hóa đơn dương đang fail-closed 503 đến khi có Finance verifier.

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

Các trạng thái Job Card hợp lệ:

```text
INTAKE / INSPECTING -> QUOTED -> CUSTOMER_APPROVED -> IN_PROGRESS
         |                 ^                             |
         |                 |                             v
         |                 +--- khách từ chối ---- QC_PENDING -> QC_PASSED
         |                                                        |
         +-> CUSTOMER_APPROVED (gói/chính sách đủ điều kiện)     v
                                                 PAYMENT_PENDING -> COMPLETED -> CLOSED

INSPECTING -> INSPECTION_COMPLETED (chỉ khi inspection-only đủ điều kiện)
```

Có thể hủy từ trạng thái chưa hoàn tất sang `CANCELLED`; không thể hủy `COMPLETED`, `CLOSED` hoặc `CANCELLED`. Trạng thái mặc định là `INTAKE`. API cập nhật trạng thái kiểm tra các chuyển tiếp hợp lệ và yêu cầu có QC `PASSED` khi chuyển sang `QC_PASSED` hoặc `PAYMENT_PENDING`. Chuyển sang `COMPLETED` phải dùng API handover từ `PAYMENT_PENDING`; khi chuyển sang `COMPLETED` hoặc `CLOSED`, backend tự cập nhật `endTime`.

`promisedAt` là thời điểm dự kiến hoàn tất do cố vấn nhập khi tạo Job Card. Job Card tạo thủ công qua `POST /job-cards` bắt đầu ở `DRAFT`; Job Card tạo từ Appointment đã `ARRIVED` hoặc Reception `RECEIVED` bắt đầu ở `INTAKE`. `status` phía client không quyết định trạng thái khởi tạo. `statusHistory` giữ trạng thái khởi tạo và các lần đổi trạng thái được thực hiện qua API.

`PATCH /job-cards/{id}/status` kiểm tra state machine, yêu cầu mọi task kết thúc và không còn task chờ duyệt trước `QC_PENDING`; yêu cầu QC mới nhất `PASSED` trước các bước quyết toán. Với `CUSTOMER_APPROVED -> IN_PROGRESS`, Job Card phải có phân công cấp xe hoặc ít nhất một task `DISPATCHED`, nếu không trả `409 DISPATCH_REQUIRED`. Endpoint chặn chuyển trực tiếp sang `COMPLETED`; phải dùng handover.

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
| `warranty` | `password` | `ROLE_WARRANTY_SPECIALIST` (Identity UUID `11111111-1111-4111-8111-111111111112`) |
| `tech.staff01` | `password` | `ROLE_TECHNICIAN`, personnel `11111111-1111-4111-8111-111111111108` |
| `tech.staff02` | `password` | `ROLE_TECHNICIAN`, personnel `11111111-1111-4111-8111-111111111113` (đã tách khỏi `...1112` của `warranty` từ migration `049`) |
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
| Tạo Job Card thủ công/từ Appointment/Reception | `SERVICE_ADVISOR`, `FOREMAN_QC`, `MANAGER`, `GM`, `ADMIN`, `SERVICE_MANAGER` |
| Xem Job Card | `CUSTOMER`, `SERVICE_ADVISOR`, `TECHNICIAN`, `FOREMAN_QC`, `WARRANTY_SPECIALIST` |
| Warranty claims | `CUSTOMER`, `SERVICE_ADVISOR`, `WARRANTY_SPECIALIST` (ownership áp dụng cho khách) |
| Cập nhật trạng thái/chi tiết Job Card | `SERVICE_ADVISOR`, `FOREMAN_QC` |
| Dispatch cấp xe | `FOREMAN_QC`, `MANAGER`, `GM`, `ADMIN`, `SERVICE_MANAGER` |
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
| Tạo Warranty Claim từ Job Card | `SERVICE_ADVISOR`, `WARRANTY_SPECIALIST`, `SERVICE_MANAGER`, `ADMIN`, `SYSTEM_ADMIN`, `GENERAL_MANAGER`, `MANAGER`, `GM` |
| Submit / Payout OEM Warranty Claim | `WARRANTY_SPECIALIST`, `SERVICE_MANAGER`, `ADMIN`, `SYSTEM_ADMIN`, `GENERAL_MANAGER`, `MANAGER`, `GM` |
| Phụ tùng thu hồi (`returned-parts`) | `WARRANTY_SPECIALIST`, `FOREMAN_QC`, `SERVICE_ADVISOR`, `SERVICE_MANAGER`, `ADMIN`, `SYSTEM_ADMIN`, `GENERAL_MANAGER` |
| Giữ chỗ / Xuất phụ tùng chính sách (`policy-parts`) | `SERVICE_ADVISOR`, `FOREMAN_QC`, `WARRANTY_SPECIALIST`, `SERVICE_MANAGER`, `ADMIN`, `SYSTEM_ADMIN`, `GENERAL_MANAGER` |
| Chuyển chủ xe / Lịch sử chuyển chủ | `SERVICE_ADVISOR`, `SERVICE_MANAGER`, `ADMIN`, `SYSTEM_ADMIN`, `GENERAL_MANAGER` |
| Phụ kiện trước bàn giao (Sales) | `CAR_SALES_STAFF` (theo `ownerSalesStaffId`), `SALES_MANAGER` (+ Workshop/Admin cho `GET` và các thao tác xử lý/reconcile) |
| Tạo Customer Vehicle | `SERVICE_ADVISOR`, `ADMIN`, `SYSTEM_ADMIN`, `GENERAL_MANAGER` |
| Tìm/tạo khách tại quầy | `SERVICE_ADVISOR`, `FOREMAN_QC` |
| Nhắc lịch Appointment | `SERVICE_ADVISOR`, `FOREMAN_QC` |
| Tra cứu gói/nhóm kiểm tra và báo giá gói | Authenticated theo security của catalog |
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
  "requestMode": "INSPECTION",
  "items": [
    { "type": "OPERATION", "code": "BRAKE_INSPECTION" }
  ]
}
```

`CUSTOMER` không cần gửi `customerId`; backend lấy giá trị từ identity và kiểm tra VIN thuộc khách đang đăng nhập. `serviceType` hợp lệ (chuẩn hóa qua `WorkshopServiceTypes`): `PERIODIC_MAINTENANCE`, `GENERAL_REPAIR`, `INSPECTION_PACKAGE`, `WARRANTY_CLAIM`, `RECALL` (và các alias tương thích như `MAINTENANCE`, `REPAIR`, `INSPECTION`, `WARRANTY`, `RECALL_SERVICE`). Với `GENERAL_REPAIR`, bắt buộc gửi `requestMode` là `INSPECTION` hoặc `REPAIR_ON_REQUEST`. Model code hỗ trợ đủ 8 dòng chuẩn (`COROLLA-CROSS`, `COROLLA-ALTIS`, `HILUX`, `CAMRY`, `VIOS`, `FORTUNER`, `INNOVA-CROSS`, `VELOZ-CROSS`); trạng thái, code, duration và giá không nhận từ client.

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
| `CUSTOMER_ACTION_REQUIRED` | `409` | Staff duyệt/từ chối counter báo giá đã gửi cho khách có portal | Khách cần tự quyết định qua portal |
| `REMINDER_RECENT` | `409` | Lịch đã được nhắc trong khoảng cooldown hoặc sau lần đổi giờ chưa được nhắc lại | Trả `lastRemindedBy`, `lastRemindedAt` |
| `DISPATCH_REQUIRED` | `409` | Bắt đầu thi công nhưng chưa có phân công cấp xe/task | Cần dispatch trước khi `IN_PROGRESS` |
| `TASK_APPROVAL_PENDING` | `409` | Thi công/checkout khi còn task khách trả chờ duyệt | Chỉ task Customer pending bị chặn |
| `PRELIMINARY_DIAGNOSIS_REQUIRED` | `422` | Tạo Job Card General Repair khi Reception chưa có dữ liệu chẩn đoán sơ bộ | Ghi ít nhất triệu chứng, phát hiện hoặc hướng kiểm tra |
| `INSPECTION_RESULT_REQUIRED` | `409` | Báo giá/quyết toán trước khi task diagnosis có kết quả | Hoàn tất và ghi notes chẩn đoán |
| `WARRANTY_EXPIRED` | `422` | Claim ngoài hạn ngày hoặc vượt ngưỡng km | Có thể dùng override nếu actor đủ quyền |
| `RESERVATION_VERSION_CONFLICT` | `409` | Parts trả `409` do version quotation không còn khớp | `Phụ tùng vừa được xưởng cập nhật hoặc phiên bản báo giá đã thay đổi. Vui lòng tải lại báo giá.` |
| `PARTS_RESERVATION_CONFLICT` | `409` | Parts trả `409` do conflict giữ chỗ khác | Message lấy từ response conflict của Parts; nội dung upstream có thể khác nhau. |
| `PARTS_UNAVAILABLE` | `503` | Workshop không kết nối được Parts Service | `Parts service is unavailable. Phụ tùng đang tạm gián đoạn. Vui lòng thử lại sau hoặc liên hệ cố vấn dịch vụ.` (message hiện còn phần tiếng Anh) |
| `SLOT_FULL` | `409` | Tạo Appointment vượt sức chứa khung giờ (xem §3 Appointments) | `Khung giờ bạn chọn đã đầy. Vui lòng chọn khung giờ khác.` |
| `CSAT_ALREADY_EXISTS` | `409` | Gửi CSAT lần hai cho cùng Job Card | `Bạn đã đánh giá lệnh sửa chữa này rồi.` |
| `VEHICLE_NOT_FOUND` | `404` | VIN không thuộc khách đang đăng nhập hoặc không tồn tại | `Không tìm thấy xe này trong tài khoản của bạn.` |

## 8. Kiểm tra và hướng dẫn QA

Lệnh chạy toàn bộ unit test Workshop:

```powershell
cd backend
mvn -B -ntp -pl workshop-service -am test
```

**Kết quả Maven mới nhất (2026-12-19): 477 tests run, 0 failures, 0 errors, 3 skipped (`BUILD SUCCESS`).** Đây là unit/MockMvc với dependency giả lập (gồm `MockRestServiceServer` cho OEM, Parts, Sales, Finance). Kiểm thử E2E trên container và Hibernate `ddl-auto=validate` trên PostgreSQL 17 với đầy đủ migrations `036`–`049` cần chạy riêng trên môi trường ghép đầy đủ.

Kết quả lịch sử: **126 test** ngày 2026-12-01, **151 test** ngày 2026-12-03, **211 test** ngày 2026-12-08. Số test tăng theo các đợt phát triển; chỉ kết quả mới nhất được xem là suite hiện hành.

### Customer Portal response additions

- Quotation trả `quotationVersion`, `createdAt`, `updatedAt`, `sentAt`, `partsReservedAt`,
  `customerRejectedAt`, `isCurrent`.
- Job Card trả `currentQuotationId`, `advisorPhone`, bay/technician và timestamp ISO-8601 có offset.
- Task trả `technicianName` và `bayNumber`; vehicle profile/history trả thông tin model, giao xe,
  số km dịch vụ, loại dịch vụ và đại lý.
- Public recall hợp nhất campaign nội bộ ACTIVE với OEM; nếu OEM lỗi nhưng nội bộ có dữ liệu,
  endpoint vẫn trả HTTP 200.

Smoke ngày **2026-12-01** là bằng chứng lịch sử cho image thời điểm đó: health/ownership, reminder, public recall và MinIO. Không dùng lượt smoke cũ để khẳng định trạng thái image hiện tại.

Smoke sau BE-WS-31–34 là bằng chứng lịch sử: `mekong-workshop-service` healthy, Gateway `/health` trả `UP`, và Hibernate validate trên schema 032 khởi động được; Warranty-only/Recall-only 0đ hoàn tất, VIN Recall được đánh dấu `COMPLETED` và fixture được dọn. Lượt đó không bao phủ migrations 033–035; đặc biệt migration 035 chưa áp dụng ở DB local theo lần đối chiếu ngày 2026-12-14.

Các smoke trên chỉ chứng minh các endpoint/luồng đã nêu trên môi trường local/dev. Chưa có bằng chứng end-to-end cho Mobile/WebSocket, Finance/payment thật hoặc production.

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

Khi truyền `model`, `estimatedCost` được thay bằng giá riêng của model, tính từ tổng tiền công thao tác và snapshot giá phụ tùng mẫu trong Parts catalog. Không truyền `model` thì `estimatedCost` là trung bình của 8 giá model chuẩn (đủ 8/8 dòng xe từ migration `042` và `049`). Các SKU mẫu có `fitment_verified=false`; không dùng làm giá/fitment production.

```http
GET /api/v1/services/service-operations?model=COROLLA-CROSS
```

`model` nhận đủ 8 mã chuẩn `COROLLA-CROSS`, `COROLLA-ALTIS`, `HILUX`, `CAMRY`, `VIOS`, `FORTUNER`, `INNOVA-CROSS`, `VELOZ-CROSS` (alias `HILUX-REVO` tự chuẩn hóa về `HILUX`). Khi có model, kết quả gồm thao tác dùng chung (`model IS NULL`) và thao tác riêng của model đó; thao tác của model khác bị loại. Bỏ `model` chỉ trả thao tác dùng chung. Migrations `019`, `020`, `029`, `040` và `049` seed đầy đủ thao tác dùng chung và thao tác đặc thù cho cả 8 dòng xe.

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

## Giới hạn tích hợp và việc còn mở

- Hóa đơn hiện là Invoice DTO, chưa lưu bền vững và chưa đồng bộ sổ giao dịch/thu tiền qua Finance.
- Recall invitation và nhắc Appointment chưa gửi SMS/Zalo/email thật; API nhắc lịch hiện lưu kết quả tác nghiệp.
- Parts issue là best-effort khi bắt đầu thi công; backorder nhận hàng/auto-reserve phụ thuộc API của Parts Service.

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

### Các điểm cần xác minh/hoàn thiện trước production

1. Cấu hình bật tích hợp liên service trong `devops/docker/docker-compose.yml` (`WORKSHOP_FINANCE_ENABLED=true`, `FINANCE_SERVICE_URL`, `WORKSHOP_SALES_SYNC_ENABLED=true`, `SALES_SERVICE_URL`, và khi cần chạy nền: `WORKSHOP_SALES_SYNC_SCHEDULED_ENABLED=true` + `WORKSHOP_SALES_SYNC_SERVICE_TOKEN`).
2. Phối hợp team Finance cập nhật `WorkshopFinanceSourceReader` đọc thêm `totalInspectionFee` vào `subtotal` khi báo giá có phí kiểm tra > 0đ; và phối hợp team Parts bổ sung SKU `AIRBAG-MODULE-01` để test trọn luồng backorder triệu hồi.
3. `PATCH /job-cards/{id}/status` không nên được dùng để đi vòng qua `checkout`; cần rà soát/chốt policy để `QC_PASSED -> PAYMENT_PENDING` luôn enforce báo giá, pending approvals và billing mode.
4. Loại bỏ fallback customer demo `11111111-1111-4111-8111-111111111201` khi tạo Customer Vehicle ở môi trường production; bắt buộc xác định owner hợp lệ từ Identity.
5. Nếu dùng tài khoản `tech.staff02` qua JWT Identity thật, tạo user tương ứng với UUID `11111111-1111-4111-8111-111111111113` (đã tách khỏi `...1112` của `warranty`).
6. Đối chiếu logic mileage/date giữa maintenance reminder và `nextServiceKm`; xác nhận ngày nghiệp vụ luôn theo `Asia/Ho_Chi_Minh`.
7. Mobile/WebSocket authenticated và các luồng Customer/Staff cần smoke end-to-end trên image Docker đầy đủ sau khi áp dụng migrations `036`–`049`.

### Migration và vận hành

Các migration Workshop sau nền tảng `008_workshop_vehicle_job_card_timeline.sql` gồm các mốc `009`–`027` (hủy Job Card, version báo giá, P2, ảnh, Recall, nhân sự, lịch sử, tiếp nhận, Appointment và các đợt Reception/Job Card), tiếp theo là:

| Migration | Nội dung |
| --- | --- |
| `028_workshop_quotation_approval_audit.sql` | Metadata actor/kênh/thời điểm duyệt báo giá |
| `029_workshop_request_mode_and_appointment_reminders.sql` | `request_mode`, bảng nhắc lịch và operation phí kiểm tra |
| `030_workshop_vehicle_dispatch_and_job_card_visibility.sql` | Phân công cấp xe và metadata bàn giao Job Card |
| `031_workshop_diagnosis_inspection_packages_and_item_approval.sql` | Chẩn đoán sơ bộ, gói kiểm tra, approval origin và trạng thái mới |
| `032_workshop_policy_billing_warranty_recall.sql` | Billing party/mode, liên kết Warranty/Recall và trạng thái hoàn tất chiến dịch |
| `033_workshop_admin_master_data.sql` | Skill tags, mã nhóm hệ thống trong gói kiểm tra, warranty policy catalog |
| `034_workshop_inspection_reports_typed_selection.sql` | Typed selection Appointment/Reception, inspection report/items |
| `035_workshop_warranty_claim_status_audit.sql` | Actor/time/reason audit cho chuyển trạng thái Warranty Claim |
| `036_workshop_pre_delivery_accessories.sql` | Yêu cầu lắp phụ kiện trước bàn giao (Sales ↔ Workshop), idempotency & parts links |
| `038_workshop_delivery_sync.sql` | Trạng thái checkpoint và bảng log đồng bộ xe đã bàn giao từ Sales |
| `039_workshop_warranty_oem_settlement.sql` | Các cột quyết toán OEM (`oem_ref`, `approved_amount`, `paid_at`, `oem_submitted_at`) trên `warranty_claims` |
| `040_workshop_catalog_repair_operations.sql` | Bổ sung thao tác sửa chữa catalog (`CABIN_AIR_FILTER_REPLACEMENT`, `FRONT_BRAKE_PAD_REPLACEMENT`) |
| `041_workshop_normalize_type_constraints.sql` | Chuẩn hóa CHECK constraint cho 5 loại dịch vụ trên `service_appointments` và `job_cards` |
| `042_workshop_model_codes_and_warranty_policies.sql` | Chuẩn hóa `model_code`, seed đủ 8/8 dòng xe cho `maintenance_package_model_prices/parts` và `warranty_policies` |
| `043_workshop_backfill_handoff_and_demo_dispatch.sql` | Backfill `handed_off_at`/`handed_off_by` và seed phiếu mẫu điều phối `JC-DEMO-DISPATCH-001` cho `tech.staff01` |
| `044_workshop_quotation_tax_rate.sql` | Bổ sung cột `tax_rate` tường minh trên `service_quotations` phục vụ tích hợp `finance-service` |
| `045_workshop_vehicle_ownership_history.sql` | Bảng `vehicle_ownership_history` phục vụ chuyển chủ xe tại xưởng |
| `046_workshop_warranty_recall_claim_fields.sql` | Bổ sung `claim_type` (`WARRANTY`/`RECALL`), `claimed_amount`, `labor_amount`, `parts_amount` trên `warranty_claims` |
| `047_workshop_warranty_returned_parts.sql` | Bảng `warranty_returned_parts` quản lý phụ tùng thu hồi (failed/returned parts) |
| `048_workshop_dt16_seed_300_vins_and_recall.sql` | Seed đủ 300 VIN phủ 8/8 dòng xe + chiến dịch triệu hồi 50 VIN `RC-2026-TAKATA-01` (49 VIN workshop + `MR2KUAAG2N0056519`) |
| `049_workshop_p2_operations_and_tech_uuid.sql` | Bổ sung thao tác đặc thù cho 4 dòng `CAMRY`/`FORTUNER`/`INNOVA-CROSS`/`VELOZ-CROSS` và tách UUID `tech.staff02` sang `...1113` |

`029_identity_customer_profiles.sql` là migration Identity riêng cho hồ sơ khách tại quầy. Môi trường triển khai cần áp dụng migration theo đúng thứ tự trước khi bật code tương ứng; Compose migration runner và seed dev không thay thế quy trình migration production.