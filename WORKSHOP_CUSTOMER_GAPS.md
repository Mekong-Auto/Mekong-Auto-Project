# Workshop Service ↔ Customer Portal — Gaps & Yêu cầu chỉnh BE

> **Trạng thái:** FE đã nối xong phần có thể; **không sửa bất kỳ dòng code nào trong `backend/`** theo yêu cầu.
> Tài liệu này liệt kê chính xác những gì BE cần bổ sung/sửa để Customer Portal dùng được dữ liệu thật.
>
> Ngày ghi: 2026-11-14 · Người ghi: FE team · Đối tượng: BE Workshop (SV04) + Identity/Finance
>
> **Bản đầy đủ (khuyến nghị đọc trước):** [WORKSHOP_SERVICE_SPEC.md](WORKSHOP_SERVICE_SPEC.md) — bao phủ toàn bộ yêu cầu DT16 cho workshop, không chỉ phần Customer.

---

## 0. Bối cảnh & hợp đồng FE đang dùng

FE đã triển khai:

| Thành phần | File |
|---|---|
| HTTP client + type DTO | `frontend/packages/api-client/src/workshop.ts` |
| Mapping BE → UI, fallback demo | `frontend/apps/customer-portal/src/services/workshop.ts` |
| Service công khai cho page | `frontend/apps/customer-portal/src/services/account.ts` |
| Dev proxy + Basic Auth | `frontend/apps/customer-portal/vite.config.ts` |

**Cách FE gọi BE (dev):**

```text
Trình duyệt → /api/workshop/*  (same-origin)
Vite proxy → http://localhost:8084/api/v1/services/*
            + header Authorization: Basic customer:password
```

- Credential nằm ở **Vite config phía Node**, không có trong bundle.
- Có thể override bằng env khi chạy dev: `WORKSHOP_PROXY_TARGET`, `WORKSHOP_BASIC_AUTH`.
- FE fallback dữ liệu demo khi BE tắt / 401 / 403 / 404 / 5xx và hiển thị nhãn
  “Dữ liệu demo — backend chưa kết nối”. Khi BE chạy đúng, trang tự chuyển sang dữ liệu thật.

**Đã nối thật (khi BE bật):**

1. `GET /job-cards?vin=` + `GET /job-cards/{id}` → trang Theo dõi sửa chữa
2. `GET /job-cards/{id}/quotations` + `PATCH /quotations/{id}/approve|reject` → khách duyệt báo giá
3. `GET /recalls/check/{vin}` → cảnh báo triệu hồi ở Tra cứu VIN
4. `GET /warranty-claims?vin=` → sổ bảo hành (phần claim)

**Chưa nối được vì BE chặn/thiếu:** đặt lịch, xem hạng mục, lịch sử bảo dưỡng, gửi yêu cầu bảo hành (xem mục 1).

---

## 1. Tóm tắt gap theo mức ưu tiên

| # | Mức | Hạng mục | File BE liên quan | Ảnh hưởng FE |
|---|---|---|---|---|
| G1 | **P0** | Thiếu CORS | `config/SecurityConfig.java` | Mọi call từ browser bị chặn nếu không dùng proxy |
| G2 | **P0** | `CUSTOMER` không được `POST /appointments` | `config/SecurityConfig.java` | Trang Đặt lịch dịch vụ không gọi được API |
| G3 | **P0** | `CUSTOMER` không được `POST /warranty-claims` | `config/SecurityConfig.java` | Khách không tự gửi yêu cầu bảo hành |
| G4 | **P0** | `CUSTOMER` không đọc được `GET /job-cards/{id}/tasks` | `SecurityConfig` + `JobTaskController/Service` | Trang theo dõi không có hạng mục |
| G5 | **P0** | Không có endpoint “gửi báo giá cho khách” | `ServiceQuotationController/Service` | Quote luôn `DRAFT`, khách không thấy để duyệt |
| G6 | **P1** | Không kiểm tra `customerId` khớp chủ VIN khi tạo appointment | `AppointmentService` | Lỗ hổng đặt lịch hộ xe người khác |
| G7 | **P1** | Không có API lịch sử bảo dưỡng | `JobCardController` | Sổ bảo hành/lịch sử đang dùng demo, `cost = 0` |
| G8 | **P1** | Seed thiếu task/quote/QC/claim | `Data Mekong-Auto/postgresql/workshop_seed.sql` | Trang thật sẽ trống dữ liệu |
| G9 | **P1** | Không trả thông tin xe (model, plate, màu, hạn bảo hành) | JobCard DTO / vehicle | FE phải mượn dữ liệu demo |
| G10 | **P2** | Thiếu `promisedAt` (ETA), `bay`, tên KTV/cố vấn | `JobCard`, `JobTask` | FE đang ước lượng ETA +4h, hiển thị “—” |
| G11 | **P2** | Invoice không lưu; chưa có thanh toán | `JobCardService.checkout` + finance-service | Không làm được màn hoá đơn/thanh toán |
| G12 | **P2** | Realtime chưa publish | `websocket/WorkshopWebSocketConfig` | FE chưa subscribe được, đang dùng nút “Làm mới” |
| G13 | **P3** | Báo giá chưa lấy giá từ parts-service | `ServiceQuotationService` | Giá phụ tùng nhập tay, không đối chiếu tồn/giá |
| G14 | **P3** | Auth Basic in-memory thay vì JWT/identity | `SecurityConfig` | Production không dùng được; customer_id đang hardcode demo |

---

## 2. Chi tiết từng gap

### G1 — Thiếu CORS (P0)

**Hiện tại:** `SecurityConfig` không cấu hình CORS; `parts-service` đã có `config/CorsConfig.java` làm mẫu.

**Cần:** thêm `CorsConfigurationSource` hoặc `WebMvcConfigurer` cho các origin dev:

```text
http://localhost:5173, http://127.0.0.1:5173
```

Cho phép `GET, POST, PATCH, OPTIONS`, header `Authorization`, `Content-Type`, `allowCredentials` nếu dùng cookie sau này.

**Lưu ý:** FE hiện dùng proxy nên **không bắt buộc** để chạy dev, nhưng nếu muốn gọi thẳng `http://localhost:8084` (Postman/browser) thì cần.

**Nghiệm thu:** từ DevTools console của `localhost:5173` gọi `fetch('http://localhost:8084/api/v1/services/job-cards?vin=RL4BZ3CDX00000001', {headers:{Authorization:'Basic ...'}})` không bị CORS.

---

### G2 — CUSTOMER không tạo được appointment (P0)

**Hiện tại:**

```java
.requestMatchers(HttpMethod.POST, "/api/v1/services/appointments").hasAnyRole("USER", "SERVICE_ADVISOR")
```

Tài khoản `customer` chỉ có `ROLE_CUSTOMER` → **403**.

**Cần:** thêm `"CUSTOMER"` vào rule trên, và gán `customerId` từ danh tính đã xác thực thay vì tin body.

**Nghiệm thu:**

```bash
curl -i -u customer:password -X POST http://localhost:8084/api/v1/services/appointments \
  -H "Content-Type: application/json" \
  -d '{"vin":"RL4BZ3CDX00000001","customerId":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","appointmentDate":"2026-12-01T09:30:00","mileageMilestone":15000,"serviceType":"PERIODIC_MAINTENANCE"}'
```

Kỳ vọng `200` + body appointment có `id`.

---

### G3 — CUSTOMER không tạo được warranty claim (P0)

**Hiện tại:** `POST /warranty-claims` chỉ cho `USER`, `SERVICE_ADVISOR`.

**Cần:** thêm `CUSTOMER`; kiểm tra VIN thuộc khách đang đăng nhập (xem G6).

**Nghiệm thu:** `curl -u customer:password -X POST .../warranty-claims` với VIN `RL4BZ3CDX00000001` → `201`; VIN người khác → `404`.

---

### G4 — CUSTOMER không đọc được job tasks (P0)

**Hiện tại:**

```java
.requestMatchers(HttpMethod.GET, "/api/v1/services/job-cards/*/tasks/**")
  .hasAnyRole("SERVICE_ADVISOR", "TECHNICIAN", "FOREMAN_QC")
```

→ Khách chỉ thấy trạng thái job card, không thấy hạng mục.

**Cần:** thêm `CUSTOMER` **kèm kiểm tra sở hữu**. `JobTaskService.getByJobCard` hiện chỉ nhận `jobCardId`, không có `customerId`.
Đề xuất: thêm tham số `UUID customerId` (null với staff) và kiểm tra job card thuộc khách — giống `JobCardService.get(id, customerId)`.

**Quan trọng:** chỉ mở role mà không kiểm tra sở hữu thì khách đọc được task của xe người khác.

**Nghiệm thu:** customer gọi task của job card mình → `200`; job card người khác → `404/403`.

---

### G5 — Thiếu endpoint gửi báo giá (P0)

**Hiện tại:** báo giá tạo ra luôn `DRAFT`; chỉ có `approve`/`reject`. Không có API chuyển `DRAFT → SENT_TO_CUSTOMER`.

**Cần:** `PATCH /api/v1/services/quotations/{id}/send` (role `SERVICE_ADVISOR`), set status `SENT_TO_CUSTOMER`.
Hoặc cho phép khách duyệt cả `DRAFT` (hiện đã cho) và FE coi quote mới nhất là “chờ duyệt” — nhưng không đúng nghiệp vụ.

**Nghiệm thu:** advisor gọi `send` → status `SENT_TO_CUSTOMER`; customer `PATCH approve` → `APPROVED` + `customer_approved_at`.

---

### G6 — Thiếu kiểm tra chủ sở hữu VIN khi tạo appointment (P1, bảo mật)

**Hiện tại:** `AppointmentService.createAppointment` chỉ kiểm tra VIN tồn tại, **không** so `appointment.customerId` với `customer_vehicles.customer_id`.

**Cần:** nếu role là `CUSTOMER`, lấy `customerId` từ token/authority và so với chủ VIN; nếu khác → `403/404`.
Với staff, cho phép chỉ định `customerId` nhưng vẫn nên validate tồn tại.

---

### G7 — Thiếu API lịch sử bảo dưỡng (P1)

**Hiện tại:** chỉ có `GET /job-cards?vin=` và `GET /warranty-claims?vin=`. FE tự ghép job card `COMPLETED/CLOSED` thành lịch sử, nhưng **không có chi phí** (quote không nằm trong job card) nên đang để `cost = 0`.

**Cần (chọn 1):**

- `GET /api/v1/services/vehicles/{vin}/service-history` trả `{ jobCardId, date, km, serviceType, totalAmount, status }`.
- Hoặc trả kèm `grandTotal` của quote đã duyệt trong DTO job card.

**Nghiệm thu:** khách gọi history → danh sách có `totalAmount > 0` cho job card đã có quote.

---

### G8 — Seed dữ liệu chưa đủ để demo (P1)

**Hiện tại:** `workshop_seed.sql` chỉ có 3 xe, 3 appointment, 3 job card (`IN_PROGRESS`, `INTAKE`, `INTAKE`), **không có** `job_tasks`, `service_quotations`, `qc_inspections`, `warranty_claims`.

**Cần bổ sung cho job card `33333333-…` (Vios, IN_PROGRESS):**

- 3 job task (1 `FINISHED`, 1 `IN_PROGRESS`, 1 `PENDING`) — có `technicianId`, `bayId`.
- 1 quotation `SENT_TO_CUSTOMER` có `parts_items` (JSONB) + `total_labor_cost`, `tax_amount`, `grand_total`.
- 1 QC `PASSED` (để test checkout).
- 1 warranty claim cho VIN `…0002`.
- 1 appointment `BOOKED` cho ngày tương lai.

**Lý do:** không có các bản ghi này thì trang khách (và cả Kanban/Job Card của staff) trống, không demo được.

---

### G9 — Thiếu API thông tin xe (P1)

**Hiện tại:** `customer_vehicles` có `license_plate`, `brand`, `model`, `production_year`, `current_mileage`, `warranty_end_date` nhưng **không expose API**.

FE đang mượn dữ liệu demo (`Toyota Camry 2.0Q · 60A-123.45`) cho mọi VIN, chỉ số km lấy từ `intakeOdometer`.

**Cần:** `GET /api/v1/services/vehicles/{vin}` (scope theo khách) trả các trường trên; hoặc nhúng `vehicleSummary` vào DTO job card.

---

### G10 — Thiếu ETA / khoang / tên nhân sự (P2)

- `JobCard` không có `promisedAt` → FE ước lượng `startTime + 4h`. Cần cột `promised_at`.
- `JobTask` chỉ có `technicianId` (UUID), không có tên; `bayId` là số, không có `bayNumber`. FE hiển thị “—” hoặc “K{bayId}”.
- `JobCard` có `serviceAdvisorId`/`foremanId` nhưng không có tên/phone. FE đang dùng tên demo.

**Cần:** enrich DTO (join identity) hoặc trả kèm `advisorName`, `advisorPhone`, `bayNumber`, `technicianName`; thêm `promisedAt`.

---

### G11 — Invoice & thanh toán (P2)

**Hiện tại:** `checkout` trả `InvoiceDTO` nhưng **không lưu**; không có `GET` invoice cho khách; `finance-service` chưa có API.

**Cần:** bảng `invoices` + `GET /invoices/{id}` (scope khách) + tích hợp finance xác nhận thanh toán. Khi có, FE mới làm màn “Hoá đơn & thanh toán”.

---

### G12 — Realtime chưa publish (P2)

`WorkshopWebSocketConfig` mở `/ws-workshop` (SockJS) nhưng **không có** `SimpMessagingTemplate`/`@MessageMapping` nào.

**Cần:** publish khi job card/task đổi trạng thái, ví dụ `/topic/job-cards/{jobCardId}` hoặc `/topic/customers/{customerId}`.
Kèm payload tối thiểu: `{ jobCardId, vin, status, updatedAt }`. Khi có, FE thay nút “Làm mới” bằng subscribe.

---

### G13 — Báo giá chưa dùng parts-service (P3)

`ServiceQuotationService` nhận `partsCost`/`partsItems` từ client; không kiểm tra mã/giá tồn kho.

**Cần (khi làm phần phụ tùng):** gọi `parts-service` (`/api/v1/parts/code/{partNumber}`) để lấy giá bán và tồn, chặn mã không tồn tại.

---

### G14 — Auth Basic in-memory (P3)

`customer` được gán cứng `CUSTOMER_ID_aaaaaaaa-…`. Khi có `identity-service`:

- Thay Basic bằng JWT (hoặc gateway xác thực).
- Lấy `customerId` từ token, bỏ `workshop.demo.customer-id`.
- Đồng bộ `customerId` giữa sales/vehicle/workshop.

---

## 2.1. Hợp đồng dữ liệu để **giữ nguyên giao diện Customer**

Mục tiêu: BE trả đủ field mà UI hiện tại đang hiển thị, để khi bật API **không phải sửa layout**.
Bảng dưới là từng phần tử trên trang Theo dõi sửa chữa / Tra cứu VIN / Sổ bảo hành.

### 2.1.1. Trang Theo dõi sửa chữa (`/customer/repair-tracking`)

| Thành phần UI | Nguồn hiện tại | BE cần trả | Ghi chú |
|---|---|---|---|
| Badge “Đang sửa chữa” + màu | `JobCard.status` | ✅ đã có (9 giá trị enum) | FE map sang nhãn tiếng Việt |
| Mã `JC-…` | `jobCardNumber` | ✅ đã có | |
| `Toyota Camry 2.0Q` | **demo** (BE không trả model) | `brand + model + variant` hoặc endpoint `GET /vehicles/{vin}` | G9 |
| Biển số `60A-123.45` | **demo** | `license_plate` từ `customer_vehicles` | G9 |
| `18.420 km` | `intakeOdometer` | ✅ đã có | |
| Thanh tiến độ % | suy ra từ vị trí status trong 9 bước | ✅ chỉ cần status | |
| Khoang `BAY-07` | **demo** | `bayNumber` (join `service_bays`) hoặc trả kèm task | G10 |
| “Dự kiến xong 15:30” | **FE tự ước lượng** `startTime + 4h` | thêm cột `promised_at` và trả `promisedAt` | G10 — quan trọng, ước lượng hiện tại có thể sai |
| “2/4 hoàn thành” | đếm tasks | cần G4 (quyền đọc tasks cho CUSTOMER) | |
| Cố vấn: tên + SĐT | **demo** | `advisorName`, `advisorPhone` (enrich từ identity) | G10 |
| Timeline 9 bước + mốc giờ | `createdAt`, `startTime`, `endTime` | đủ cho INTAKE/IN_PROGRESS/COMPLETED; **thiếu mốc QUOTED, CUSTOMER_APPROVED, QC_PENDING, QC_PASSED, PAYMENT_PENDING** | nếu muốn timeline có giờ từng bước: thêm `job_card_status_history(job_card_id, status, changed_at)` hoặc trả `statusHistory[]` |
| Khối Báo giá: công / phụ tùng / VAT / tổng | `ServiceQuotation` | ✅ đã có (`totalLaborCost`, `totalPartsCost`, `taxAmount`, `grandTotal`) | |
| Badge “Đã duyệt” + giờ duyệt | `status`, `customerApprovedAt` | ✅ đã có | |
| Nút Duyệt / Từ chối | `PATCH approve/reject` | ✅ đã có | chỉ hiện khi quote chưa duyệt |
| “Cố vấn chưa gửi báo giá” | không có quote | ✅ suy ra từ danh sách rỗng | cần G5 để có quote `SENT_TO_CUSTOMER` |
| Danh sách hạng mục: tên, trạng thái | `GET tasks` | ⚠️ **CUSTOMER đang bị 403** | G4 |
| KTV + khoang + giờ công mỗi hạng mục | `technicianId`, `bayId`, `standardLaborHours` | cần `technicianName`, `bayNumber` (hiện chỉ có UUID/số) | G10 |

### 2.1.2. Trang Tra cứu VIN (`/customer/vin-lookup`)

| Thành phần UI | BE cần trả | Trạng thái |
|---|---|---|
| Trạng thái bảo hành “Còn bảo hành” | `warranty_end_date` của xe | **thiếu API xe** (G9) |
| Ảnh + tên dòng xe | `brand/model/variant` | G9 |
| “Lệnh sửa chữa đang mở” + mã JC + khoang + km | job card mới nhất chưa đóng | ✅ đã có (khoang đang “—”, G10) |
| Banner triệu hồi: mã chiến dịch, mô tả, phụ tùng, giờ công | `GET /recalls/check/{vin}` | ✅ đã có |
| Lịch sử bảo dưỡng: ngày, km, nội dung, chi phí | job card đã đóng + tổng tiền | **thiếu chi phí** → G7 |

### 2.1.3. Sổ bảo hành (`/customer/warranty`)

| Thành phần UI | BE cần trả | Trạng thái |
|---|---|---|
| Thẻ xe: model, VIN, biển số, màu, ngày giao, số km | `customer_vehicles` | **thiếu API** (G9) |
| “Còn bảo hành” + thanh km/100.000 | `warranty_end_date` + hạn km | hạn km **chưa có cột** → thêm `warranty_km_limit` hoặc trả hằng số cấu hình |
| 3 thẻ chính sách (3 năm/100.000 km, hybrid 5 năm, cứu hộ) | hiện hardcode theo dòng xe | nếu muốn động: thêm bảng `warranty_policies` |
| Banner triệu hồi | recall check | ✅ |
| Lịch sử dịch vụ + tổng chi phí | job card đã đóng + quote | **thiếu tổng tiền** → G7 |
| Claim bảo hành (nếu có) | `GET warranty-claims?vin=` | ✅ đã có |

### 2.1.4. Trang Đặt lịch dịch vụ (`/customer/service-bookings`)

| Trường UI | BE nhận | Ghi chú |
|---|---|---|
| `serviceType` | `serviceType` (`PERIODIC_MAINTENANCE` / `RECALL` / `GENERAL_REPAIR`) | ✅ khớp enum |
| Ngày + giờ hẹn | `appointmentDate` (LocalDateTime) | FE ghép `date + timeSlot` thành ISO |
| VIN | `vin` | ✅ |
| Số km mốc | `mileageMilestone` | ✅ |
| Ghi chú của khách | **không có cột** | nếu muốn giữ: thêm `note` vào `service_appointments` |
| Khách hàng | `customerId` | **phải lấy từ token**, không tin body (G6) |

### 2.1.5. Quy ước định dạng để FE không phải sửa

- **Enum**: giữ đúng chuỗi như hiện tại (`IN_PROGRESS`, `QC_PENDING`, `SENT_TO_CUSTOMER`…), không đổi sang số.
- **Ngày giờ**: ISO-8601 có timezone (`2026-11-14T10:49:31+07:00`); nếu chỉ trả `LocalDateTime`, FE hiểu là giờ VN nhưng không đổi được múi giờ.
- **Tiền**: number (`4103000`), không trả chuỗi format.
- **Mảng lồng**: `partsItems`, `checklistItems`, `evidenceImages` nên trả **mảng object/URL thật** thay vì chuỗi JSON (hiện FE đang `JSON.parse` khi cần).
- **Lỗi**: giữ `{ status, message, timestamp }`; FE phân biệt 401/403/404 để hiện đúng thông báo.

### 2.1.6. Giao diện có đổi gì không?

- **Layout, màu, component, bố cục: giữ nguyên 100%.**
- Chỉ khác 3 điểm nhỏ, đều là trạng thái dữ liệu chứ không phải thiết kế:
  1. Khi **BE chưa bật**, có thêm 1 dòng nhỏ “Dữ liệu demo — backend chưa kết nối”. Khi API chạy, dòng này **tự mất**.
  2. Bỏ panel “Hạng mục phát sinh” hardcode (dữ liệu giả) — thay bằng nút Duyệt/Từ chối thật trên khối báo giá.
  3. Thêm empty-state “Cố vấn chưa gửi báo giá” / “Xưởng chưa cập nhật hạng mục” khi BE trả rỗng.

Vì vậy BE chỉ cần trả đủ field ở mục 2.1 là giao diện giữ nguyên như bản khách đang xem.

### G15 — Chưa có endpoint tra cứu triệu hồi công khai (P0)

**Hiện tại:** `GET /recalls/check/{vin}` yêu cầu đăng nhập (`CUSTOMER`/`SERVICE_ADVISOR`/`FOREMAN_QC`).
Khách chưa đăng nhập không tra được; khách đăng nhập nhưng VIN không thuộc sở hữu bị `404`.

**Cần:** endpoint public, không cần token, **chỉ trả kết quả triệu hồi** (không trả chủ xe, biển số, lịch sử):

```text
GET /api/v1/public/recalls/check/{vin}
→ { vin, recallFound, campaigns[] }
```

Quy ước: VIN sai định dạng → `400`; VIN hợp lệ nhưng không tra được → `200` với `recallFound=false`
(hoặc `404` nếu muốn ẩn sự tồn tại — FE đã xử lý cả hai).

**Tạm thời ở FE:** dev proxy `/api/public/recall/*` dùng tài khoản dịch vụ (`advisor:password`) để gọi
endpoint hiện có; **production không được dùng cách này**.

---

## 3. Vấn đề hợp đồng dữ liệu (FE đã xử lý nhưng nên chuẩn hoá)

| Vấn đề | Hiện tại | Đề xuất |
|---|---|---|
| Ngày giờ | `LocalDateTime` không timezone (`2026-11-13T10:49:31.585`) | Trả ISO-8601 có offset (`+07:00`) hoặc UTC |
| `partsItems` | Chuỗi JSON lồng trong JSON | Trả mảng object thật |
| `evidenceImages` | Chuỗi JSON | Trả mảng URL |
| `checklistItems` | Chuỗi JSON | Trả mảng object |
| Số tiền | `BigDecimal` → number | Giữ number, không format chuỗi |
| 403 vs 404 | Thiếu quyền trả 403, không thuộc sở hữu trả 404 | Giữ nguyên nhưng ghi rõ trong tài liệu |
| Lỗi | `{status,message,timestamp}` | Giữ; FE map theo `status` |

---

## 4. Việc FE đã làm (để BE đối chiếu)

1. `packages/api-client` có `workshopHttp` (axios) + toàn bộ hàm workshop + `ApiError`.
2. Dev proxy `/api/workshop` → `8084/api/v1/services`, gắn Basic `customer:password` phía Node.
3. `services/workshop.ts` map BE → UI:
   - 9 `JobCardStatus` → timeline 9 bước.
   - Quote mới nhất → khối “Báo giá dịch vụ”; nút **Duyệt / Từ chối** gọi API thật.
   - Tasks từ BE (khi được mở quyền), hiện fallback rỗng kèm thông báo.
   - Recall campaign → danh sách cảnh báo.
   - Warranty claims → sổ bảo hành (phần claim).
4. Fallback demo khi BE không sẵn sàng, có nhãn phân biệt nguồn dữ liệu.
5. Trang **Đặt lịch dịch vụ** vẫn dùng mock vì G2 — sẽ chuyển sang API ngay khi BE mở quyền.

---

## 5. Thứ tự đề xuất cho BE

1. **G1 + G2 + G3 + G4** (cấu hình quyền + CORS) — 0,5 ngày.
2. **G5** (send quotation) — 0,5 ngày.
3. **G6** (validate chủ VIN) — 0,5 ngày.
4. **G8** (seed) — 0,5 ngày.
5. **G9 + G10** (vehicle summary, ETA, tên) — 1 ngày.
6. **G7** (history) — 0,5 ngày.
7. **G11, G12, G13, G14** — giai đoạn sau.

**Definition of Done:** 4 endpoint ở mục 1 chạy được bằng `curl -u customer:password`, có ít nhất 1 test integration cho mỗi endpoint, seed đủ dữ liệu để mở Customer Portal thấy job card + báo giá + hạng mục + triệu hồi.

---

## 6. Ghi chú

- Tài liệu này **không sửa code BE**; mọi thay đổi chờ BE team thực hiện.
- Khi BE xong G2/G5/G8, FE chỉ cần bật cờ gọi API cho trang Đặt lịch (đã có hàm `createAppointment` trong `@mekong/api-client`).
- Nếu BE đổi contract, cập nhật `packages/api-client/src/workshop.ts` là đủ cho toàn bộ FE.
