# Workshop Service — Đặc tả đầy đủ & Khoảng trống

> **Mục đích:** tài liệu chuẩn cho BE làm phần **dịch vụ xưởng** đáp ứng đề tài DT16 và khớp với giao diện Customer Portal hiện có.
> **Phạm vi:** `backend/workshop-service` + tích hợp `parts-service`, `finance-service`, `identity-service`, OEM mock.
> **Trạng thái:** tài liệu yêu cầu — **không sửa code BE**; BE đọc và triển khai.
> **Liên quan:** [WORKSHOP_CUSTOMER_GAPS.md](WORKSHOP_CUSTOMER_GAPS.md) (bản rút gọn cho tích hợp Customer).
>
> Ngày: 2026-11-14 · Nguồn yêu cầu: DT16 (PDF đề tài) + UI Customer Portal + code hiện tại của workshop-service.

---

## 1. Bối cảnh & phạm vi

### 1.1. DT16 yêu cầu gì cho phần workshop

Trích đề tài (mục 3 — Phân hệ và chức năng):

- **Dịch vụ xưởng:** đặt hẹn, tiếp nhận xe (ảnh, tình trạng), lệnh sửa chữa, **bảo dưỡng theo mốc km**, báo giá cho khách duyệt, phân công kỹ thuật viên, **theo dõi tiến độ khoang**, **quyết toán và giao xe**.
- **Bảo hành hãng và triệu hồi:** lập hồ sơ claim gửi hãng (API giả lập), theo dõi duyệt và thanh toán, **phụ tùng thu hồi**; nhận **danh sách VIN triệu hồi**, **lọc xe đã bán**, **mời khách**, **tự gắn hạng mục triệu hồi khi xe vào xưởng**.
- **Phụ tùng:** xuất cho lệnh sửa chữa, đặt hàng hãng, backorder, giữ hàng cho lệnh đang chờ, tồn tối thiểu.
- **Chăm sóc vòng đời:** hồ sơ xe–chủ xe theo VIN; **nhắc bảo dưỡng theo km và thời gian**; **khảo sát hài lòng sau dịch vụ**.
- **Dashboard:** lượt xe xưởng, doanh thu phụ tùng/dịch vụ, tỷ lệ khách quay lại xưởng.

**Kịch bản nghiệm thu liên quan workshop** (mục 6):

> Xe được bán, giao, rồi quay lại xưởng bảo dưỡng lần đầu, hồ sơ VIN hiển thị liền mạch. Sau đó hãng phát hành triệu hồi cho một dải VIN: hệ thống lọc ra **37 xe đã bán**, gửi lời mời, **tự thêm hạng mục triệu hồi khi xe vào xưởng**; phụ tùng chưa có thì tạo **đơn đặt hãng**, **giữ chỗ cho đúng lệnh**, báo khách ngày dự kiến và **lập claim gửi hãng** sau khi sửa xong.

**Chỉ tiêu dữ liệu (mục 7):** 3 dòng xe / 12 phiên bản; **300 VIN**; **3.000 lệnh sửa chữa**; **6.000 mã phụ tùng**; **1 chiến dịch triệu hồi 50 VIN**; không VIN nào bị giữ/bán trùng.

### 1.2. Vai trò sử dụng

| Role | Dùng workshop để |
|---|---|
| `CUSTOMER` | Đặt lịch, theo dõi tiến độ, duyệt/từ chối báo giá, xem sổ bảo hành, tra triệu hồi |
| `SERVICE_ADVISOR` | Tiếp nhận, tạo job card, báo giá, gửi khách, giao xe |
| `FOREMAN_QC` | Phân công KTV/khoang, giám sát, QC |
| `TECHNICIAN` | Nhận việc, cập nhật trạng thái hạng mục |
| `WAREHOUSE_STAFF` | Cấp phát vật tư theo job card (parts-service) |
| `FINANCE_CASHIER` | Thu tiền, quyết toán (finance-service) |

### 1.3. Phạm vi theo từng portal

Tài liệu này đặc tả **miền nghiệp vụ workshop ở tầng backend**, nên API phục vụ cả 3 portal.
Mức độ chi tiết khác nhau:

| Portal | Mức bao phủ trong tài liệu | Còn thiếu |
|---|---|---|
| **Customer** | Đầy đủ: API + ánh xạ UI từng màn + test + seed | — |
| **Staff** (Cố vấn, Quản đốc, KTV, Thủ kho) | API mức nghiệp vụ: job card, task, phân công, QC, báo giá, khoang/KTV, triệu hồi, warranty | Chưa có ánh xạ màn hình (Kanban 25 khoang, tiếp nhận, QC checklist, cấp phát vật tư); luồng parts-service chưa đặc tả chi tiết |
| **Admin / Quản lý** | Báo cáo workshop, audit, quản lý chiến dịch triệu hồi, đối soát warranty | Chưa có: quản trị user/role (thuộc identity-service), KPI định nghĩa chi tiết, dashboard đa chi nhánh, báo cáo tài chính (finance-service) |

**Kết luận phạm vi:** nếu mục tiêu hiện tại là **Customer Portal** thì tài liệu đã đủ để BE làm.
Nếu cần bàn giao cho **Staff/Admin** thì cần bổ sung 3 mục: ánh xạ màn hình staff, đặc tả liên service (parts/finance/identity), và tiêu chí nghiệm thu theo portal.

---

## 2. Hiện trạng BE (snapshot 2026-11-14)

### 2.1. Endpoint đang có

Base: `/api/v1/services` · cổng `8084`.

| Nhóm | Endpoint | Quyền hiện tại |
|---|---|---|
| Appointment | `POST /appointments` | `USER`, `SERVICE_ADVISOR` |
| | `GET /appointments?vin=` | `USER`, `SERVICE_ADVISOR`, `FOREMAN_QC` |
| | `PATCH /appointments/{id}/status` | `SERVICE_ADVISOR` |
| Job Card | `POST /job-cards`, `POST /job-cards/from-appointment/{id}` | `SERVICE_ADVISOR` |
| | `GET /job-cards`, `GET /job-cards?vin=`, `GET /job-cards/{id}` | `CUSTOMER`, `SERVICE_ADVISOR`, `TECHNICIAN`, `FOREMAN_QC` |
| | `PATCH /job-cards/{id}/status`, `/assignment` | `SERVICE_ADVISOR`, `FOREMAN_QC` |
| | `POST /job-cards/{id}/checkout` | `SERVICE_ADVISOR`, `FOREMAN_QC` |
| | `PATCH /job-cards/{id}/handover` hoặc `/complete` | `SERVICE_ADVISOR` |
| | `PATCH /job-cards/{id}/cancel` | `SERVICE_ADVISOR`, `FOREMAN_QC` |
| Resource | `GET /service-bays` | `SERVICE_ADVISOR`, `FOREMAN_QC`, `TECHNICIAN` |
| | `GET /technicians` | `SERVICE_ADVISOR`, `FOREMAN_QC`, `TECHNICIAN` |
| Job Task | `POST /job-cards/{id}/tasks` | `SERVICE_ADVISOR`, `FOREMAN_QC` |
| | `GET /job-cards/{id}/tasks` | `SERVICE_ADVISOR`, `TECHNICIAN`, `FOREMAN_QC` |
| | `PATCH .../tasks/{taskId}/status|complete|assignment` | `TECHNICIAN`, `SERVICE_ADVISOR`, `FOREMAN_QC` |
| Quotation | `POST /job-cards/{id}/quotations`, `/details` | `SERVICE_ADVISOR` |
| | `GET /job-cards/{id}/quotations` | `CUSTOMER`, `SERVICE_ADVISOR`, `FOREMAN_QC` |
| | `PATCH /quotations/{id}/approve|reject` | `CUSTOMER`, `SERVICE_ADVISOR` |
| QC | `POST/GET /job-cards/{id}/qc-inspections` | `FOREMAN_QC`, `SERVICE_ADVISOR` (+`TECHNICIAN` đọc) |
| Warranty | `POST /warranty-claims` | `USER`, `SERVICE_ADVISOR` |
| | `GET /warranty-claims?vin=` | `USER`, `CUSTOMER`, `SERVICE_ADVISOR` |
| | `PATCH /warranty-claims/{id}/status` | `SERVICE_ADVISOR` |
| Recall | `GET /recalls/check/{vin}` | `CUSTOMER`, `SERVICE_ADVISOR`, `FOREMAN_QC` |
| Realtime | STOMP `/ws-workshop` | Chưa publish event |

### 2.2. Trạng thái nghiệp vụ

```text
Appointment: BOOKED → ARRIVED | RESCHEDULED | CANCELLED   (API chỉ cho RESCHEDULED/CANCELLED)
JobCard:     INTAKE → QUOTED → CUSTOMER_APPROVED → IN_PROGRESS
             → QC_PENDING → QC_PASSED → PAYMENT_PENDING → COMPLETED → CLOSED
             Hủy từ trạng thái chưa hoàn tất → CANCELLED
JobTask:     PENDING → DISPATCHED → IN_PROGRESS → FINISHED
                        IN_PROGRESS ↔ PAUSED
Quotation:   DRAFT → SENT_TO_CUSTOMER → PARTIALLY_APPROVED → APPROVED / REJECTED
```

### 2.3. Bảo mật & dữ liệu

- Basic Auth in-memory: `customer`, `advisor`, `technician`, `foreman`, `user` (mật khẩu `password`).
- Customer bị giới hạn theo `WORKSHOP_DEMO_CUSTOMER_ID = aaaaaaaa-…`; quote có kiểm tra sở hữu.
- CORS cho `http://localhost:5173`, `5174`, `5175` với GET/POST/PUT/PATCH/DELETE/OPTIONS.
- Seed có 3 xe (`RL4BZ3CDX00000001/2/3`), appointment, job card, task, quotation, QC, warranty claim và status history.
- 58 unit test hiện tại, dùng mock repository.

### 2.4. Các hành vi đã triển khai

- Mỗi lần Job Card được tạo hoặc đổi trạng thái đều ghi `job_card_status_history` gồm trạng thái, thời điểm và actor.
- `CANCELLED` lưu thêm `cancelled_reason`; không cho hủy Job Card đã `COMPLETED`, `CLOSED` hoặc `CANCELLED`.
- `PATCH /job-cards/{id}/handover` và alias `/complete` chỉ cho phép `PAYMENT_PENDING → COMPLETED`.
- Endpoint cập nhật status không được dùng để bỏ qua bước handover; chuyển sang `COMPLETED` phải qua handover.
- `GET /service-bays` trả `id`, `bayNumber`, `active`, `status` (`AVAILABLE`, `BUSY`, `INACTIVE`).
- `GET /technicians` chỉ trả nhân sự role `TECHNICIAN`, gồm `id`, `fullName`, `roleCode`, `status` (`AVAILABLE`, `BUSY`). Task ở `DISPATCHED`, `IN_PROGRESS`, `PAUSED` được xem là chiếm dụng.

---

## 3. Đánh giá mức đáp ứng DT16

Ký hiệu: ✅ đủ · 🟡 một phần · ❌ thiếu.

| # | Yêu cầu DT16 | Hiện tại | Đánh giá |
|---|---|---|---|
| W1 | Đặt hẹn dịch vụ | Có API tạo lịch; `CUSTOMER` được tạo lịch, xem `/appointments/mine` và tự hủy lịch của mình khi `BOOKED`; nhân viên có API quản lý trạng thái | 🟡 |
| W2 | Tiếp nhận xe (ảnh, tình trạng) | Job card có `intakeImages` (chuỗi), `initialSymptoms`, `fuelLevel`; **không có API upload ảnh** | 🟡 |
| W3 | Bảo dưỡng theo mốc km | Có bảng/seed 4 gói 5k/10k/20k/40k; API list theo `mileageMilestone` và tạo gói | 🟡 |
| W4 | Báo giá cho khách duyệt | Có tạo, gửi khách (`PATCH /quotations/{id}/send` → `SENT_TO_CUSTOMER`), duyệt và từ chối | ✅ |
| W5 | Phân công KTV + khoang | Có assign + chống trùng; có API danh sách Bay/KTV kèm trạng thái; chưa chống race | 🟡 |
| W6 | Theo dõi tiến độ khoang | Có ETA, status history và dữ liệu Bay/KTV; realtime chưa publish | 🟡 |
| W7 | Quyết toán & giao xe | Checkout MVP trả Invoice DTO; handover chuyển `PAYMENT_PENDING → COMPLETED`; chưa lưu invoice/payment thật | 🟡 |
| W8 | Warranty claim gửi hãng | Có tạo/list/đổi trạng thái; **không gọi OEM**, không theo dõi duyệt/thanh toán/phụ tùng thu hồi | 🟡 |
| W9 | Triệu hồi: danh sách VIN, lọc xe bán, mời khách | Có campaign CRUD tối thiểu, affected VIN và invite; chưa có kênh gửi email/SMS thật | 🟡 |
| W10 | Tự gắn hạng mục triệu hồi khi xe vào xưởng | Job Card mới tự thêm task miễn phí cho campaign `ACTIVE`, VIN chưa `resolved` | ✅ |
| W11 | Phụ tùng: xuất kho, backorder, giữ hàng | Đã gọi Parts reserve khi duyệt báo giá và release khi hủy Job Card; chưa triển khai issue vật lý, requisition/backorder | 🟡 |
| W12 | Nhắc bảo dưỡng theo km/thời gian | Có endpoint staff/customer; tính mốc +5.000 km hoặc +6 tháng từ lần COMPLETED/CLOSED gần nhất | 🟡 |
| W13 | CSAT sau dịch vụ | Customer gửi một đánh giá sau `COMPLETED`; có API tra cứu và điểm trung bình dashboard | 🟡 |
| W14 | Dashboard xưởng | Có summary trạng thái Job Card, bay, doanh thu APPROVED của Job Card COMPLETED và CSAT | 🟡 |
| W15 | 25 khoang | Có bảng `service_bays` và API `GET /service-bays` trả danh sách kèm trạng thái `AVAILABLE`/`BUSY`/`INACTIVE` | 🟡 |
| W16 | Chống tranh chấp đồng thời | Chỉ kiểm tra trước khi lưu, chưa có lock/constraint | 🟡 |
| W17 | Auth thật (JWT/identity) | Basic in-memory | ❌ |

---

## 4. Đặc tả API cần bổ sung

> Tất cả endpoint dưới đây **chưa có** (trừ khi ghi chú). Định dạng lỗi giữ chuẩn hiện tại `{status,message,timestamp}`.
> Quyền ghi theo role; `CUSTOMER` luôn bị giới hạn theo `customerId` từ token.

### 4.1. Appointment cho khách (W1)

| Method | Endpoint | Quyền | Mô tả |
|---|---|---|---|
| `POST` | `/appointments` | +`CUSTOMER` | Tạo lịch; `customerId` lấy từ token, **không nhận từ body** |
| `GET` | `/appointments/mine` | `CUSTOMER` | Lịch của tôi (phân trang) |
| `PATCH` | `/appointments/{id}/cancel` | `CUSTOMER` | Huỷ lịch của mình (chỉ khi `BOOKED`) |
| `PATCH` | `/appointments/{id}/reschedule` | `CUSTOMER` | Đổi giờ, tối đa N lần/trước 2h |
| `GET` | `/appointments/slots?date=&serviceType=` | `CUSTOMER` | Slot còn trống (dùng `service_bays` + capacity) |

**Bổ sung dữ liệu:** `note` (ghi chú khách), `created_at`, `updated_at`, `cancelled_reason`.

**Kiểm tra:** `appointmentDate` phải ở tương lai; VIN thuộc khách; `serviceType` ∈ enum.

### 4.2. Gói bảo dưỡng theo mốc km (W3)

| Method | Endpoint | Quyền | Mô tả |
|---|---|---|---|
| `GET` | `/api/v1/services/maintenance-packages?mileageMilestone=` | mọi role đã xác thực | Danh sách gói active theo mốc (5k/10k/20k/40k…) |
| `POST` | `/api/v1/services/maintenance-packages` | `SERVICE_ADVISOR` | Tạo gói bảo dưỡng |

**Dữ liệu:** bảng `maintenance_packages` với `recommended_items` JSONB và seed 4 gói chuẩn.

**UI dùng:** trang Đặt lịch (chọn mốc km), Job card (áp gói), Báo giá.

### 4.3. Upload ảnh hiện trạng (W2)

| Method | Endpoint | Quyền |
|---|---|---|
| `POST` | `/job-cards/{id}/images` (multipart) | `SERVICE_ADVISOR` |
| `GET` | `/job-cards/{id}/images` | `CUSTOMER` (scope), staff |

Trả `[{id,url,type,uploadedAt}]`; giới hạn 5 MB/ảnh, jpg/png/webp; lưu S3/MinIO hoặc filesystem có URL tĩnh.
Thay `intakeImages` (chuỗi JSON) bằng bảng `job_card_images`.

### 4.4. Hồ sơ xe & lịch sử (W6)

| Method | Endpoint | Quyền | Mô tả |
|---|---|---|---|
| `GET` | `/vehicles/{vin}` | `CUSTOMER` (scope), staff | brand, model, variant, plate, year, color, mileage, `warrantyEndDate`, `warrantyKmLimit` |
| `GET` | `/vehicles/{vin}/service-history` | `CUSTOMER` | Các job card `COMPLETED/CLOSED` + `totalAmount` + `services[]` |

`service-history` **phải có tiền** (join quotation `APPROVED`) — hiện FE để `cost = 0`.

### 4.5. Job card: ETA, timeline, tên nhân sự (W6)

Bổ sung vào DTO job card (hoặc endpoint enrichment):

```json
{
  "promisedAt": "2026-11-14T16:30:00+07:00",
  "bayNumber": "BAY-07",
  "advisorName": "Lê Thu Hà",
  "advisorPhone": "0912 345 678",
  "technicianNames": ["Trần Tuấn Vũ"],
  "statusHistory": [
    { "status": "INTAKE", "changedAt": "..." },
    { "status": "QUOTED", "changedAt": "..." }
  ]
}
```

- Thêm cột `promised_at` vào `job_cards`.
- Thêm bảng `job_card_status_history(job_card_id, status, changed_at, changed_by)` — ghi mỗi lần đổi trạng thái.
- Enrich tên từ identity-service (hoặc bảng nhân sự tạm).

### 4.6. Task cho khách (W5, W6)

| Method | Endpoint | Quyền | Ghi chú |
|---|---|---|---|
| `GET` | `/job-cards/{id}/tasks` | +`CUSTOMER` | **Phải kiểm tra job card thuộc khách**; nếu không → 404 |
| `GET` | `/job-cards/{id}/tasks/{taskId}` | +`CUSTOMER` | Chi tiết task |

DTO task cần thêm `technicianName`, `bayNumber`, `standardLaborHours`, `startedAt`, `finishedAt`.

### 4.7. Báo giá: gửi khách & phụ tùng thật (W4, W11)

| Method | Endpoint | Quyền | Mô tả |
|---|---|---|---|
| `PATCH` | `/quotations/{id}/send` | `SERVICE_ADVISOR` | `DRAFT → SENT_TO_CUSTOMER` |
| `POST` | `/job-cards/{id}/quotations/from-parts` | `SERVICE_ADVISOR` | Đề xuất tiếp theo: nhận danh sách `partNumber + qty`, tra giá/tồn từ Parts; endpoint này chưa triển khai |
| `GET` | `/quotations/{id}` | `CUSTOMER` (scope), staff | Chi tiết + `partsItems` dạng **mảng** |

**Reserve/Release đã tích hợp trong Workshop:** Khi approve quotation, Workshop gọi `POST /api/v1/parts/job-cards/{jobCardId}/reserve` với `quotationId`, `quotationVersion`, `items[{partNumber, quantity}]` và `notes`. Parts xử lý All-or-Nothing; HTTP `409` (shortages) chặn approve, giữ quotation chưa `APPROVED`. Nếu Job Card bị hủy sau khi đã duyệt báo giá có phụ tùng, Workshop gọi `POST /api/v1/parts/job-cards/{jobCardId}/release` với `quotationId`, `quotationVersion`, `reason`, `notes` trước khi lưu `CANCELLED`. Reserve/release dùng contract trong `backend/parts-service/README.md`; README không quy định Authorization header nên Workshop không tự gửi header này. Cấu hình URL qua `PARTS_SERVICE_URL` (mặc định local `http://localhost:8085`; Compose đặt hostname nội bộ `http://parts-service:8085`). Parts `409` được chuyển tiếp với thông tin thiếu hàng; lỗi kết nối trả `503`, lỗi HTTP upstream khác trả `502`.

Workshop lưu `service_quotations.quotation_version` (mặc định `1`). Khi tạo revision cho cùng Job Card,
các bản cũ được đánh dấu `isCurrent=false`, bản mới tăng version và là current; Parts nhận đúng
`quotationId`/version của bản mới. Chỉ gửi itemized parts; quotation có `totalPartsCost > 0` nhưng không
có `partsItems` bị từ chối khi approve. Khi vào `IN_PROGRESS`, Workshop best-effort gọi Parts `issue`
với `requestId` ổn định; Parts unavailable chỉ ghi cảnh báo, không chặn trạng thái xưởng.

### 4.7.1. Customer Portal vehicle APIs

| Method | Endpoint | Quyền | Mô tả |
|---|---|---|---|
| `GET` | `/vehicles/mine` | `CUSTOMER` | Xe thuộc customer đang đăng nhập |
| `GET` | `/vehicles/{vin}` | customer sở hữu/staff | Hồ sơ xe, hạn bảo hành, model code và mốc dịch vụ tiếp theo |
| `GET` | `/vehicles/{vin}/service-history` | customer sở hữu/staff | Lịch sử COMPLETED/CLOSED, quotation APPROVED, intake odometer và service type |

### 4.8. Checkout, hoá đơn & giao xe (W7)

| Method | Endpoint | Quyền | Mô tả |
|---|---|---|---|
| `POST` | `/job-cards/{id}/checkout` | `SERVICE_ADVISOR`, `FOREMAN_QC` | Kiểm tra quotation/QC, chuyển `QC_PASSED → PAYMENT_PENDING`, trả Invoice DTO MVP |
| `GET` | `/invoices/{invoiceNumber}` | `CUSTOMER` (scope), staff | Hoá đơn: số, ngày, hạng mục, thuế, tổng, trạng thái |
| `PATCH` | `/invoices/{id}/confirm-payment` | `FINANCE_CASHIER` (qua finance-service) | Xác nhận thanh toán → job card `COMPLETED` |
| `PATCH` | `/job-cards/{id}/handover` hoặc `/complete` | `SERVICE_ADVISOR` | Chỉ nhận `PAYMENT_PENDING`, chuyển `COMPLETED`, ghi status history |

**Idempotency MVP:** checkout gọi lại ở `PAYMENT_PENDING` hoặc `COMPLETED` trả lại cùng Invoice DTO, chưa tạo invoice record bền vững.

### 4.9. Warranty claim vòng đời đầy đủ (W8)

| Method | Endpoint | Quyền | Mô tả |
|---|---|---|---|
| `POST` | `/warranty-claims` | +`CUSTOMER` | Khách tự gửi; validate VIN thuộc khách + còn hạn |
| `GET` | `/warranty-claims/mine` | `CUSTOMER` | Claim của tôi |
| `POST` | `/warranty-claims/{id}/submit-oem` | `SERVICE_ADVISOR` | Gọi OEM mock, lưu `oem_claim_code`, `submitted_at` |
| `GET` | `/warranty-claims/{id}/oem-status` | staff | Poll trạng thái duyệt/thanh toán từ OEM (mock) |
| `PATCH` | `/warranty-claims/{id}/status` | staff | `DRAFT → SUBMITTED → APPROVED/REJECTED → PAID` |
| `POST` | `/warranty-claims/{id}/returned-parts` | `WAREHOUSE_STAFF` | Ghi nhận phụ tùng thu hồi |

**Trạng thái mới:** `DRAFT | SUBMITTED | APPROVED | REJECTED | PAID | CLOSED`.
**Dữ liệu:** `oem_claim_code`, `approved_amount`, `paid_at`, `returned_parts JSONB`.

### 4.10. Triệu hồi (W9, W10)

| Method | Endpoint | Quyền | Mô tả |
|---|---|---|---|
| `GET` | `/api/v1/services/recalls/campaigns` | `SERVICE_ADVISOR`, `FOREMAN_QC` | Danh sách campaign |
| `POST` | `/api/v1/services/recalls/campaigns` | `SERVICE_ADVISOR`, `FOREMAN_QC` | Tạo campaign và danh sách VIN |
| `GET` | `/api/v1/services/recalls/campaigns/{id}/affected-vehicles` | staff | Danh sách VIN bị ảnh hưởng |
| `POST` | `/api/v1/services/recalls/campaigns/{id}/invite` | staff | Mời toàn bộ VIN chưa mời hoặc danh sách chỉ định |
| `GET` | `/api/v1/services/recalls/check/{vin}` | `CUSTOMER`, staff | Tra cứu OEM như hiện tại |
| `GET` | `/api/v1/services/public/recalls/check/{vin}` | **không cần auth** | Chỉ trả campaign; không trả dữ liệu chủ xe |

**Dữ liệu:** `recall_campaigns`, `recall_campaign_vins(campaign_id, vin, invited, invited_at, resolved)`.
**Nghiệm thu:** campaign có VIN mẫu, mời được, Job Card mới của VIN active chưa resolved tự thêm task miễn phí.

### 4.11. Nhắc bảo dưỡng & CSAT (W12, W13)

| Method | Endpoint | Quyền | Mô tả |
|---|---|---|---|
| `GET` | `/api/v1/services/maintenance-reminders` | `SERVICE_ADVISOR`, `FOREMAN_QC` | Xe với `DUE_SOON`, `OVERDUE`, `UPCOMING` |
| `GET` | `/api/v1/services/maintenance-reminders/mine` | `CUSTOMER` | Chỉ xe của customer đăng nhập |
| `POST` | `/api/v1/services/job-cards/{id}/csat` | `CUSTOMER` | CSAT 1–5 sau Job Card `COMPLETED`, mỗi Job Card một lần |
| `GET` | `/api/v1/services/job-cards/{id}/csat` | customer/staff | Tra cứu đánh giá |
| `GET` | `/api/v1/services/csat` | staff | Danh sách đánh giá |

### 4.12. Dashboard xưởng (W14)

| Method | Endpoint | Quyền | Số liệu |
|---|---|---|---|
| `GET` | `/api/v1/services/dashboard/summary` | `SERVICE_ADVISOR`, `FOREMAN_QC` | Job Card theo trạng thái, bay, doanh thu và CSAT |

### 4.13. Realtime (W6)

Publish khi đổi trạng thái job card/task:

```text
/topic/job-cards/{jobCardId}   → { jobCardId, vin, status, updatedAt }
/topic/customers/{customerId}  → { jobCardId, status }
```

Dùng `SimpMessagingTemplate` trong service; FE subscribe qua SockJS `/ws-workshop`.

### 4.14. Danh mục & tìm kiếm (W5, W15)

| Method | Endpoint | Quyền | Mô tả |
|---|---|---|---|
| `GET` | `/bays` | staff, customer (ẩn) | 25 khoang: id, number, type, active |
| `GET` | `/technicians` | staff | Danh sách KTV (từ identity hoặc bảng tạm) |
| `GET` | `/job-cards?status=&page=&size=` | staff | Phân trang + lọc (hiện trả toàn bộ) |
| `GET` | `/audit-logs?entity=&from=` | manager | Nhật ký thao tác workshop |

### 4.15. Phi chức năng bắt buộc

| Hạng mục | Yêu cầu |
|---|---|
| **CORS** | Cho `http://localhost:5173` (và 5174/5175 nếu dùng chung) |
| **Auth** | JWT từ identity-service; bỏ Basic in-memory; `customerId` lấy từ token |
| **Concurrency** | Gán khoang/KTV phải có unique constraint hoặc `SELECT … FOR UPDATE`; chống 2 request đồng thời |
| **Idempotency** | Checkout, tạo invoice, submit OEM: dùng `Idempotency-Key` hoặc unique business key |
| **Parts Service** | Reserve/release theo contract; cấu hình URL qua `PARTS_SERVICE_URL`; lỗi upstream phải thể hiện rõ, không giả định thao tác thành công |
| **Validation** | VIN 17 ký tự + regex; ngày tương lai; enum hợp lệ; số tiền ≥ 0 |
| **Upload** | Giới hạn size/type; virus scan nếu có |
| **Audit** | Ghi ai đổi trạng thái nào, khi nào |
| **Pagination** | Mặc định 20, tối đa 100 |
| **Time format** | ISO-8601 có offset |
| **Money** | `BigDecimal` → JSON number |
| **Error** | 400/401/403/404/409/422/502 như hiện tại |

---

## 5. Mô hình dữ liệu cần thêm (đề xuất)

| Bảng/cột | Mục đích |
|---|---|
| `job_cards.promised_at` | ETA hứa trả khách |
| `job_card_status_history` | Timeline có giờ từng bước |
| `service_quotations.quotation_version` | Version quotation gửi sang Parts để thay reservation nguyên tử |
| `job_card_images` | Ảnh hiện trạng (thay chuỗi JSON) |
| `maintenance_packages` | Gói bảo dưỡng theo mốc km |
| `service_appointments.note`, `created_at`, `updated_at`, `cancelled_reason` | Lịch hẹn đầy đủ |
| `invoices` | Lưu hoá đơn checkout |
| `warranty_claims.oem_claim_code`, `approved_amount`, `paid_at`, `returned_parts` | Vòng đời claim |
| `recall_campaigns`, `recall_campaign_vehicles` | Chiến dịch triệu hồi + VIN ảnh hưởng/mời |
| `service_surveys` | CSAT |
| `service_reminders` | Nhắc bảo dưỡng |
| `audit_logs` | Nhật ký |
| `customer_vehicles.warranty_km_limit`, `color` | Hồ sơ xe cho customer |

---

## 6. Luồng end-to-end

### 6.1. Dịch vụ thường

```text
Khách đặt lịch (WEB) → Advisor tiếp nhận (ảnh, km, tình trạng)
→ Tạo Job Card (INTAKE) → Áp gói bảo dưỡng theo km + phụ tùng
→ Gửi báo giá (SENT_TO_CUSTOMER) → Khách duyệt (APPROVED)
→ Phân công KTV + khoang (IN_PROGRESS) → KTV cập nhật task
→ QC (QC_PASSED) → Checkout → Invoice → Thu tiền (PAYMENT_PENDING → COMPLETED)
→ Giao xe + CSAT → Lịch sử vào sổ bảo hành
```

### 6.2. Triệu hồi

```text
OEM phát hành campaign (50 VIN) → Lọc xe đã bán (37 VIN)
→ Mời khách → Khách đặt lịch (serviceType=RECALL)
→ Xe vào xưởng: tự gắn hạng mục triệu hồi
→ Thiếu phụ tùng → requisition → backorder → giữ hàng cho job
→ Sửa xong → QC → Claim gửi hãng (OEM mock) → theo dõi duyệt/thanh toán
→ Ghi nhận phụ tùng thu hồi
```

### 6.3. Bảo hành

```text
Khách gửi claim (hoặc advisor tạo) → Validate VIN + hạn bảo hành
→ Submit OEM (mock) → APPROVED/REJECTED → PAID → CLOSED
```

---

## 7. Ánh xạ UI Customer ↔ dữ liệu

Chi tiết đầy đủ ở [WORKSHOP_CUSTOMER_GAPS.md §2.1](WORKSHOP_CUSTOMER_GAPS.md). Tóm tắt:

| Màn | API chính | Field bắt buộc |
|---|---|---|
| Theo dõi sửa chữa | `GET /job-cards?vin=`, detail, tasks, quotations | number, status, promisedAt, bayNumber, advisor, tasks, quote |
| Duyệt báo giá | `GET quotations`, `PATCH approve/reject` | labor/parts/tax/total, status, customerApprovedAt |
| Tra cứu VIN (chưa đăng nhập / không sở hữu) | `GET /public/recalls/check/{vin}` | chỉ VIN + campaigns |
| Tra cứu VIN (chủ xe) | `GET /vehicles/{vin}`, job cards, recalls | vehicle profile, active job card, campaigns |
| Sổ bảo hành | `GET /vehicles/{vin}`, `service-history`, warranty-claims | warranty dates, history + cost |
| Đặt lịch | `POST /appointments`, `/slots` | serviceType, date, vin, note |

---

## 8. Dữ liệu seed/demo cần có

| Dữ liệu | Số lượng tối thiểu | Ghi chú |
|---|---|---|
| Customer vehicles | 10 VIN (demo) — 300 VIN theo DT16 nếu test tải | 3 VIN hiện có, thêm VIN cho Camry/Cross/Hilux |
| Service bays | 25 (đã có bảng) | `is_active` |
| Appointments | 5 (BOOKED/ARRIVED/CANCELLED) | Có 1 của khách demo |
| Job cards | 10 ở các trạng thái khác nhau | Có 1 `IN_PROGRESS`, 1 `QC_PASSED`, 1 `COMPLETED` |
| Job tasks | 15 | Có technicianId + bayId |
| Quotations | 6 | 2 `SENT_TO_CUSTOMER`, 2 `APPROVED`, 1 `REJECTED` |
| QC | 3 | 2 `PASSED`, 1 `FAILED` |
| Warranty claims | 3 | `SUBMITTED`, `APPROVED`, `PAID` |
| Recall campaign | 1 (50 VIN, 37 đã bán) | Theo kịch bản DT16 |
| Maintenance packages | 3 dòng × 4 mốc | 5k/10k/20k/40k |
| Surveys | 5 | Điểm 4–5 |

Seed phải **idempotent** (`ON CONFLICT DO UPDATE`) như hiện tại.

---

## 9. Nghiệm thu & test

### 9.1. API (curl)

```powershell
# CUSTOMER đặt lịch
curl.exe -u customer:password -X POST http://localhost:8084/api/v1/services/appointments `
  -H "Content-Type: application/json" -d '{"vin":"RL4BZ3CDX00000001","appointmentDate":"2026-12-01T09:30:00","serviceType":"PERIODIC_MAINTENANCE"}'

# CUSTOMER xem tasks (sau khi mở quyền)
curl.exe -u customer:password http://localhost:8084/api/v1/services/job-cards/{id}/tasks

# Advisor gửi báo giá
curl.exe -u advisor:password -X PATCH http://localhost:8084/api/v1/services/quotations/{id}/send

# Customer duyệt
curl.exe -u customer:password -X PATCH http://localhost:8084/api/v1/services/quotations/{id}/approve

# Recall campaign
curl.exe -u advisor:password http://localhost:8084/api/v1/services/recall-campaigns/{id}/affected-vehicles
```

### 9.2. UI

1. `/customer/vin-lookup?vin=RL4BZ3CDX00000001` → có job card + banner triệu hồi.
2. `/login` → `/customer/repair-tracking?vin=RL4BZ3CDX00000001` → thấy số JC, trạng thái, ETA, khoang, cố vấn.
3. Advisor tạo quote + send → khách thấy số tiền → bấm **Duyệt** → badge “Đã duyệt”.
4. `/customer/warranty` → lịch sử có chi phí, banner triệu hồi.
5. `/customer/service-bookings` → đặt lịch thật, nhận mã appointment (khi W1 xong).

### 9.3. Checklist chất lượng

- [ ] Không endpoint nào trả toàn bộ dữ liệu không phân trang.
- [ ] Mọi endpoint `CUSTOMER` đều kiểm tra sở hữu (VIN/job card).
- [ ] Gán khoang/KTV đồng thời không trùng (test 2 request song song).
- [ ] Checkout gọi 2 lần không tạo 2 invoice.
- [ ] Upload ảnh chặn file > 5 MB/sai định dạng.
- [ ] Mọi chuyển trạng thái sai → 409 kèm message rõ.
- [ ] Audit ghi đủ ai/khi nào.

---

## 10. Lộ trình & ước lượng

| Ưu tiên | Hạng mục | Ước lượng |
|---|---|---|
| **P0** | CORS, quyền CUSTOMER cho booking/warranty/tasks, validate sở hữu, `send` quotation, seed đầy đủ | 1,5 ngày |
| **P0** | Hồ sơ xe + lịch sử có chi phí, ETA + status history, tên KTV/cố vấn | 1,5 ngày |
| **P1** | Upload ảnh, gói bảo dưỡng theo km, invoice + xác nhận thanh toán | 2–3 ngày |
| **P1** | Warranty claim vòng đời + OEM mock, recall campaign + auto-attach | 3 ngày |
| **P2** | Parts issue vật lý/requisition/backorder, nhắc bảo dưỡng, CSAT | 3 ngày |
| **P2** | Realtime publish, dashboard báo cáo, audit, phân trang | 2 ngày |
| **P3** | JWT/identity, chống race bằng lock/constraint, idempotency toàn diện | 2 ngày |

**Definition of Done:** 4 luồng chính (dịch vụ thường, duyệt báo giá, triệu hồi, bảo hành) chạy được end-to-end qua UI; có test integration; dữ liệu seed đủ demo; tài liệu OpenAPI cập nhật.

---

## 11. Phụ lục

### 11.1. Enum chuẩn

- `JobCardStatus`: `INTAKE|QUOTED|CUSTOMER_APPROVED|IN_PROGRESS|QC_PENDING|QC_PASSED|PAYMENT_PENDING|COMPLETED|CLOSED|CANCELLED`
- `JobTaskStatus`: `PENDING|DISPATCHED|IN_PROGRESS|PAUSED|FINISHED`
- `QuotationStatus`: `DRAFT|SENT_TO_CUSTOMER|PARTIALLY_APPROVED|APPROVED|REJECTED`
- `AppointmentStatus`: `BOOKED|ARRIVED|RESCHEDULED|CANCELLED`
- `WarrantyStatus`: `DRAFT|SUBMITTED|APPROVED|REJECTED|PAID|CLOSED`
- `RecallVehicleStatus`: `NOT_INVITED|INVITED|SCHEDULED|COMPLETED`

### 11.2. Lỗi chuẩn

| HTTP | Dùng khi |
|---|---|
| 400 | Dữ liệu sai, thiếu trường, enum sai |
| 401 | Chưa xác thực |
| 403 | Sai role |
| 404 | Không tồn tại **hoặc không thuộc khách** |
| 409 | Chuyển trạng thái không hợp lệ, trùng tài nguyên |
| 422 | VIN ngoài hạn bảo hành |
| 502 | OEM không truy cập được |

### 11.3. Tài liệu tham chiếu

- [appointment-feature.md](backend/workshop-service/appointment-feature.md) — API hiện tại
- [WORKSHOP_CUSTOMER_GAPS.md](WORKSHOP_CUSTOMER_GAPS.md) — gap tích hợp Customer (G1–G14)
- PDF DT16 mục 3, 6, 7.
