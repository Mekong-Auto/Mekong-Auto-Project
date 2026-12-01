# Workshop Staff Portal — Checklist triển khai & luồng nghiệp vụ

> Ngày: 2026-12-01 · Nhánh: `feature/sv07-staff-portal`
> Phạm vi: 6 màn hình dịch vụ của Staff Portal + role `WARRANTY_SPECIALIST`.
> Tài liệu chỉ mô tả kế hoạch và luồng; **không** thay đổi code backend.
> Liên quan: [WORKSHOP_SERVICE_SPEC.md](WORKSHOP_SERVICE_SPEC.md) (đặc tả BE 2026-11-14), [WORKSHOP_BE_FE_HANDOFF_2026-11-24.md](WORKSHOP_BE_FE_HANDOFF_2026-11-24.md).

---

## 1. Bối cảnh hiện tại

- 6 màn hình đã có khung UI + dữ liệu mock:
  - Lịch hẹn — `/staff/service/appointments`
  - Báo giá dịch vụ — `/staff/service/quotations`
  - Bảo dưỡng mốc km — `/staff/service/maintenance`
  - Quyết toán & giao xe — `/staff/service/handover`
  - Hồ sơ bảo hành — `/staff/service/warranty-claims`
  - Chiến dịch triệu hồi — `/staff/service/recalls`
- Role `WARRANTY_SPECIALIST` đã có quyền `WARRANTY_VIEW/MANAGE`, `RECALL_VIEW/MANAGE`.
- BE `workshop-service` đã có API cho cả 6 nhóm, nhưng nhiều chỗ chỉ đủ cho luồng Customer; phần Staff còn thiếu endpoint danh sách/lọc, upload minh chứng, xác nhận thanh toán, cập nhật hoàn thành triệu hồi.
- Mục tiêu bước tiếp theo: thay mock bằng API thật, bổ sung các phần thiếu, làm từ nhỏ đến lớn theo thứ tự dưới đây.

### Nguyên tắc thực hiện

1. Ưu tiên từ trên xuống: P0 → P1 → … Mỗi mục chỉ làm khi mục phụ thuộc đã xong.
2. Mỗi mục chia 2 bước: **A. khảo sát/chốt hợp đồng API** → **B. code + test**. Dừng ở mốc người dùng yêu cầu.
3. Chỉ sửa `frontend/apps/staff-portal`, `frontend/packages/*`. Phần BE ghi thành yêu cầu trong tài liệu, không tự sửa.
4. Không đổi schema/DB trực tiếp. Nếu cần cột mới (ví dụ `reminded_at`, `approved_amount`), ghi rõ cho BE.
5. Definition of Done chung: `tsc --noEmit` sạch, test liên quan pass, smoke 2 role (Cố vấn + Chuyên viên bảo hành), không còn mock trong màn đã chuyển, lỗi API hiển thị tiếng Việt, có loading/empty state, console không lỗi.

---

## 2. Checklist công việc (ưu tiên từ trên xuống)

### P0 — Nền tảng API cho Staff (làm trước tiên)

| ID | Việc | Owner | Phụ thuộc | DoD |
|---|---|---|---|---|
| P0-1 | Tạo lớp API staff cho workshop (dùng `http-client`, tách khỏi lớp customer) | FE | — | Có module `staffWorkshopApi` + types; gọi được 1 endpoint thật |
| P0-2 | Chuẩn hoá type dùng chung với DTO BE (appointment, job card, quotation, reminder, warranty, recall) | FE | P0-1 | Không còn type mock lệch field với BE |
| P0-3 | Xác nhận identity-service map role `WARRANTY_SPECIALIST` + security URL cho 6 nhóm endpoint | BE | — | Token staff gọi được endpoint; 403 đúng vai trò |
| P0-4 | Map lỗi workshop sang tiếng Việt (SLOT_FULL, WORKSHOP_NOT_READY, QUOTATION_INVALID_STATE, VEHICLE_NOT_FOUND…) | FE | P0-1 | Có bảng mã lỗi → message dùng chung |

### P1 — Lịch hẹn & tiếp nhận

| ID | Việc | Owner | Phụ thuộc | DoD |
|---|---|---|---|---|
| P1-1 | Danh sách lịch hẹn thật: `GET /appointments` + lọc ngày/trạng thái/tìm kiếm | FE + BE | P0 | BE bổ sung query `from/to/status/page/size`; FE bỏ mock |
| P1-2 | Tạo lịch hẹn: chọn slot 30 phút, hiển thị lỗi đầy slot / xưởng chưa sẵn sàng | FE | P0, P1-1 | Tạo thành công, lỗi 409/503 hiển thị đúng |
| P1-3 | Đổi lịch / hủy lịch (PATCH status RESCHEDULED/CANCELLED) | FE | P1-1 | Nút ẩn khi lịch đã hủy; lỗi 409 hiển thị |
| P1-4 | Chốt phương án khách đến: hoặc BE thêm `ARRIVED` + `checked_in_at`, hoặc bỏ trạng thái này và chuyển thẳng sang tạo Job Card | BE + FE | P1-1 | Có quyết định ghi trong tài liệu/PR; UI khớp |
| P1-5 | Tạo Job Card từ lịch hẹn (`POST /job-cards/from-appointment/{id}`) + điều hướng sang tiếp nhận | FE | P1-4 | Bấm 1 nút tạo được Job Card thật |

### P2 — Báo giá dịch vụ

| ID | Việc | Owner | Phụ thuộc | DoD |
|---|---|---|---|---|
| P2-1 | Endpoint danh sách báo giá cho staff (lọc trạng thái/ngày/job card) | BE | P0 | Có `GET /quotations` cho staff; FE bỏ mock |
| P2-2 | Tạo báo giá thật: lấy hạng mục + giờ công từ Job Task, phụ tùng có đơn giá | FE + BE | P2-1, P0 | Báo giá tạo ra khớp công thức BE |
| P2-3 | Gửi khách (`PATCH /quotations/{id}/send`) | FE | P2-2 | Trạng thái chuyển `SENT_TO_CUSTOMER`, ẩn nút gửi |
| P2-4 | Đồng bộ khách duyệt/từ chối + hiển thị giữ phụ tùng | FE + BE | P2-3 | Hiện `APPROVED/REJECTED/PARTIALLY_APPROVED`; BE trả trạng thái reserve |
| P2-5 | Quy tắc phiên bản: chỉ 1 bản `current`, cấm sửa bản đã gửi/duyệt | BE + FE | P2-2 | Tạo bản mới tự hạ bản cũ; UI khoá sửa |

### P3 — Bảo dưỡng mốc km

| ID | Việc | Owner | Phụ thuộc | DoD |
|---|---|---|---|---|
| P3-1 | Dùng API nhắc bảo dưỡng thật (`GET /maintenance-reminders`) | FE | P0 | Trạng thái `OVERDUE/DUE_SOON/UPCOMING` khớp BE |
| P3-2 | Ghi nhận "đã nhắc khách" (BE thêm cột `reminded_at` + endpoint hoặc audit) | BE + FE | P3-1 | Nút nhắc lưu thật, có người/thời điểm |
| P3-3 | Hoàn thiện gói bảo dưỡng: sửa/ngừng dùng (`PUT/DELETE` hoặc `active=false`) | BE + FE | P3-1 | CRUD đủ; danh sách lọc theo dòng xe/mốc |
| P3-4 | Đặt lịch từ nhắc (mở form lịch hẹn điền sẵn VIN/dịch vụ) | FE | P1-2, P3-1 | Tạo được lịch từ màn bảo dưỡng |

### P4 — Quyết toán & giao xe

| ID | Việc | Owner | Phụ thuộc | DoD |
|---|---|---|---|---|
| P4-1 | Gọi checkout thật (`POST /job-cards/{id}/checkout`): hiển thị hoá đơn, chuyển `PAYMENT_PENDING` | FE | P2 | Số tiền khớp `labor + parts + tax` |
| P4-2 | Xác nhận thu tiền qua finance-service (blocked) | BE | — | Finance có API tạo payment + trạng thái; workshop trả trạng thái thanh toán |
| P4-3 | Bàn giao thật (`PATCH /job-cards/{id}/handover`) | FE | P4-1, P4-2 | Chỉ bật khi đã thu tiền + checklist xong |
| P4-4 | Đóng hồ sơ `COMPLETED → CLOSED` | FE | P4-3 | Nút đóng hồ sơ hoạt động |
| P4-5 | Lưu checklist bàn giao + người/thời điểm (BE thêm bảng/field) | BE | P4-3 | Checklist không chỉ nằm trên FE |

### P5 — Hồ sơ bảo hành (WARRANTY_SPECIALIST)

| ID | Việc | Owner | Phụ thuộc | DoD |
|---|---|---|---|---|
| P5-1 | Danh sách hồ sơ thật: `GET /warranty-claims` + lọc trạng thái/ngày/VIN, phân trang | FE + BE | P0 | Bỏ mock; lọc server-side |
| P5-2 | Tạo hồ sơ: validate VIN, chủ xe, hạn bảo hành (BE đã có) | FE | P5-1 | Lỗi 422 hết hạn hiển thị rõ |
| P5-3 | Upload ảnh minh chứng (BE thêm endpoint + lưu storage) | BE + FE | P5-2 | `evidenceImages` có URL thật, xem được trong hồ sơ |
| P5-4 | State machine trạng thái + OEM mock: `SUBMITTED → UNDER_REVIEW → APPROVED/REJECTED → PAID → CLOSED`, lưu `approved_amount`, `paid_at`, `oem_ref` | BE + FE | P5-2 | BE validate chuyển trạng thái; UI không cho nhảy bước |
| P5-5 | Liên kết Job Card (`job_card_id`) + tạo claim từ Job Card hoàn tất | BE + FE | P5-4 | Claim mở được từ lệnh sửa chữa |

### P6 — Chiến dịch triệu hồi

| ID | Việc | Owner | Phụ thuộc | DoD |
|---|---|---|---|---|
| P6-1 | Danh sách/chi tiết chiến dịch + VIN bị ảnh hưởng dùng API thật | FE | P0 | Bỏ mock; đếm đúng invited/completed |
| P6-2 | Mời khách thật: lưu người gửi, kênh (email/SMS), chống gửi trùng | BE | P6-1 | API mời có channel + idempotent |
| P6-3 | Hiển thị task triệu hồi được BE gắn khi tạo Job Card | FE | P1-5 | Task xuất hiện trong Job Card, có nhãn triệu hồi |
| P6-4 | Cập nhật hoàn thành VIN (`completionStatus`, `resolved`) khi Job Card COMPLETED | BE | P6-3 | VIN không còn bị coi là chưa xử lý |
| P6-5 | Đặt phụ tùng thu hồi qua parts-service khi thiếu (`required_part_code`) | BE | P6-1 | Có đơn đặt hãng + ngày dự kiến |
| P6-6 | Tạo warranty claim sau khi sửa xong theo chiến dịch | BE + FE | P5-5, P6-4 | Claim gắn campaign/VIN |

### P7 — Hoàn thiện chất lượng

| ID | Việc | Owner | Phụ thuộc | DoD |
|---|---|---|---|---|
| P7-1 | Loading/empty/error state + phân trang cho 6 màn | FE | P1–P6 | Không màn nào trắng khi API lỗi |
| P7-2 | E2E Playwright cho 6 luồng chính, 2 role | FE | P7-1 | CI chạy được, có ảnh chụp |
| P7-3 | Test phân quyền BE (URL + `@PreAuthorize`) cho 6 nhóm endpoint | BE | P0-3 | Bảng role × endpoint pass |
| P7-4 | Cập nhật tài liệu này + PROGRESS sau mỗi mục | Cả hai | — | Tài liệu khớp code |

---

## 3. Luồng & logic hoạt động

### 3.1. Phân quyền theo màn

| Màn | SERVICE_ADVISOR | FOREMAN_QC | TECHNICIAN | WARRANTY_SPECIALIST |
|---|---|---|---|---|
| Lịch hẹn | xem + tạo/đổi/hủy | xem | — | — |
| Tiếp nhận / Job Card | tạo, báo giá | xem, phân công, QC | cập nhật việc | xem |
| Báo giá dịch vụ | tạo/gửi/duyệt hộ | xem | — | — |
| Bảo dưỡng mốc km | xem, nhắc khách | — | — | — |
| Quyết toán & giao xe | thu tiền (mô phỏng), bàn giao | xem | — | — |
| Hồ sơ bảo hành | xem | — | — | tạo/xử lý |
| Chiến dịch triệu hồi | — | — | — | tạo/mời/theo dõi |

### 3.2. Lịch hẹn

```
[tạo] BOOKED ──(đổi lịch)──> RESCHEDULED
           └──(hủy)────────> CANCELLED (không đổi được nữa)
[khách đến] (BE chưa có ARRIVED) ──> tạo Job Card từ lịch hẹn
```

Quy tắc BE đang áp dụng khi tạo:

1. Thời điểm hẹn phải ở tương lai (múi giờ `Asia/Ho_Chi_Minh`).
2. `serviceType` chỉ nhận `PERIODIC_MAINTENANCE | RECALL | GENERAL_REPAIR`.
3. VIN đúng 17 ký tự `[A-HJ-NPR-Z0-9]` và phải tồn tại trong `customer_vehicles`.
4. Slot làm tròn 30 phút; sức chứa = số khoang `active`.
   - Không có khoang active → 503 `WORKSHOP_NOT_READY`.
   - Slot đầy (đếm lịch không `CANCELLED`) → 409 `SLOT_FULL`.
5. Chỉ `BOOKED` mới được hủy qua API cancel của khách; staff đổi/hủy qua `PATCH /status` với `RESCHEDULED|CANCELLED`.
6. Tạo Job Card từ lịch hẹn **không** tự đổi trạng thái appointment (cần BE bổ sung nếu muốn).

### 3.3. Job Card (xương sống của xưởng)

```
INTAKE → QUOTED → CUSTOMER_APPROVED → IN_PROGRESS → QC_PENDING → QC_PASSED
      → PAYMENT_PENDING → COMPLETED → CLOSED
 (mọi trạng thái trước COMPLETED/CLOSED có thể CANCELLED)
```

- Chỉ chuyển theo cạnh trên; nhảy bước bị 409.
- `QC_PASSED`, `PAYMENT_PENDING`, `COMPLETED` yêu cầu có ít nhất 1 QC `PASSED`.
- `COMPLETED` **không** đặt qua API đổi trạng thái; phải gọi handover từ `PAYMENT_PENDING`.
- Checkout (`POST /checkout`): cần báo giá `APPROVED` + QC `PASSED`; chuyển `PAYMENT_PENDING` và trả `InvoiceDTO` (chưa lưu DB). Gọi lại khi đã `PAYMENT_PENDING/COMPLETED` thì trả lại hoá đơn.
- Hủy Job Card: trả phụ tùng đã giữ (nếu báo giá APPROVED có danh sách phụ tùng) qua parts-service.
- Tạo Job Card: nếu VIN thuộc chiến dịch `ACTIVE` chưa resolved → tự gắn 1 task triệu hồi (`defaultTaskName`, giờ công 0).

### 3.4. Báo giá dịch vụ

```
DRAFT ──send──> SENT_TO_CUSTOMER ──approve──> APPROVED (giữ phụ tùng)
  │                     │
  └──approve (staff)────┘        └──reject──> REJECTED (lý do)
```

- Công thức: `labor = Σ(standardLaborHours × hourlyRate)`; `tax = (labor + parts) × taxRate`; `grandTotal = labor + parts + tax` (HALF_UP, 2 chữ số).
- Mỗi lần tạo mới: version +1, mọi bản cũ `current=false`, bản mới `current=true`, `DRAFT`.
- Gửi khách chỉ từ `DRAFT`; duyệt được từ `DRAFT/SENT_TO_CUSTOMER/PARTIALLY_APPROVED`; có phụ tùng thì bắt buộc danh sách phụ tùng chi tiết.
- Duyệt → gọi parts-service `reserveParts` (idempotent theo quotation+version); nếu lưu DB lỗi thì release bù.
- Hủy Job Card sau khi duyệt → `releaseParts`.
- Từ chối trước khi duyệt nên không có reservation.

### 3.5. Bảo dưỡng mốc km

BE tính tại thời điểm gọi (không lưu bảng nhắc):

1. Mốc gốc: Job Card `COMPLETED/CLOSED` gần nhất (odometer lúc tiếp nhận, ngày kết thúc); nếu chưa có thì `vehicle.current_mileage` + hôm nay.
2. Mốc km kế tiếp: milestone đầu tiên của gói active lớn hơn mốc gốc; nếu không có thì làm tròn lên bội số 5.000.
3. Hạn thời gian: mốc gốc + 6 tháng.
4. Trạng thái:
   - `OVERDUE`: km hiện tại ≥ mốc hoặc quá hạn ngày.
   - `DUE_SOON`: còn ≤ 500 km hoặc ≤ 30 ngày.
   - `UPCOMING`: còn lại.
5. FE hiện có nút "Nhắc khách" và cột "Đã nhắc" dạng mock — cần BE thêm dấu vết nhắc (người, thời điểm, kênh).

### 3.6. Quyết toán & giao xe

```
QC_PASSED ──checkout──> PAYMENT_PENDING ──(thu đủ tiền)──> handover ──> COMPLETED ──> CLOSED
```

- Hoá đơn: `SRV-{jobCardNumber}`, tiền công + phụ tùng, thuế, tổng; hiện **không lưu DB**.
- Xác nhận thu tiền thuộc finance-service (hiện chưa có API) → FE đang mô phỏng.
- Handover chỉ từ `PAYMENT_PENDING`, không có checklist/người nhận trong BE.
- Đóng hồ sơ qua đổi trạng thái `COMPLETED → CLOSED`.
- Điều kiện bật nút bàn giao trên FE: đã thu tiền + đủ 5 mục checklist + trạng thái `PAYMENT_PENDING`.

### 3.7. Hồ sơ bảo hành

```
SUBMITTED → UNDER_REVIEW → APPROVED ─→ PAID ─→ CLOSED
                        └→ REJECTED ─→ CLOSED
```

- BE hiện chỉ: tạo claim (validate VIN, chủ xe, còn hạn bảo hành), đọc theo VIN/mine, và `PATCH /{id}/status` **không validate trạng thái**.
- Chưa có: upload minh chứng, mã hãng, số tiền hãng duyệt, ngày chi trả, liên kết Job Card.
- FE phải giữ luồng trên và chặn nhảy bước; khi BE bổ sung state machine thì bỏ chặn phía FE.

### 3.8. Chiến dịch triệu hồi

1. Tạo chiến dịch: mã, tiêu đề, hạng mục mặc định, remedy (`REPLACE_ALL | INSPECT_AND_REPLACE | SOFTWARE_UPDATE | INSPECT_ONLY`), danh sách VIN → lưu `NOT_STARTED`.
2. Mời khách: đánh dấu `invited/invitedAt` (chưa gửi email/SMS).
3. Xe vào xưởng → tạo Job Card → BE tự gắn task triệu hồi (nếu chiến dịch ACTIVE và VIN chưa resolved).
4. Thiếu phụ tùng (`requiredPartCode`) → cần đặt hãng, giữ chỗ cho đúng Job Card (chưa có tích hợp).
5. Sửa xong → cập nhật VIN hoàn tất (BE chưa có endpoint), tạo claim gửi hãng.

### 3.9. Tích hợp liên service

| Luồng | workshop-service | parts-service | finance-service | identity-service | OEM mock |
|---|---|---|---|---|---|
| Duyệt báo giá | reserve | reserveParts | — | — | — |
| Hủy Job Card | release | releaseParts | — | — | — |
| Trước khi sửa | issue | issueParts | — | — | — |
| Quyết toán | InvoiceDTO | — | **thiếu** xác nhận thu tiền | — | — |
| Bảo hành | claim + status | — | — | — | **thiếu** API hãng |
| Triệu hồi | campaign + invite | **thiếu** đặt phụ tùng | — | — | — |

---

## 4. Ma trận API hiện có (workshop-service)

| Nhóm | Endpoint | Ghi chú cho Staff |
|---|---|---|
| Lịch hẹn | `POST /api/v1/services/appointments` | Cần `customerId` trong body khi tạo hộ khách |
| | `GET /api/v1/services/appointments?vin=` | Chưa lọc ngày/trạng thái, chưa phân trang |
| | `PATCH /api/v1/services/appointments/{id}/status?status=` | Chỉ RESCHEDULED/CANCELLED |
| | `PATCH .../{id}/cancel` | Chỉ dành cho khách, chỉ khi BOOKED |
| Job Card | `GET /job-cards`, `GET /job-cards/{id}` | Lọc theo VIN; staff nhận toàn bộ |
| | `POST /job-cards`, `POST /job-cards/from-appointment/{id}` | Tạo mới gắn task triệu hồi |
| | `PATCH /job-cards/{id}/status` | Validate transition, chặn COMPLETED |
| | `POST /job-cards/{id}/checkout` | Trả InvoiceDTO không lưu |
| | `PATCH /job-cards/{id}/handover` | Chỉ từ PAYMENT_PENDING |
| | `PATCH /job-cards/{id}/cancel` | Trả phụ tùng đã giữ |
| Báo giá | `POST /job-cards/{id}/quotations` (+ `/details`) | details chứa danh sách phụ tùng |
| | `GET /job-cards/{id}/quotations`, `GET /quotations/{id}` | Thiếu list toàn cục theo trạng thái/ngày |
| | `PATCH /quotations/{id}/send` | Chỉ DRAFT |
| | `PATCH /quotations/{id}/approve`, `/reject` | Approve gọi reserve; reject cần lý do |
| Bảo dưỡng | `GET /maintenance-reminders`, `/mine` | Tính động, không lưu nhắc |
| | `GET/POST /maintenance-packages` | Thiếu sửa/ngừng dùng |
| Bảo hành | `POST /warranty-claims` | Validate VIN/hạn bảo hành |
| | `GET /warranty-claims?vin=`, `/mine` | Thiếu lọc trạng thái/ngày |
| | `PATCH /warranty-claims/{id}/status` | Không validate trạng thái |
| Triệu hồi | `GET/POST /recalls/campaigns` | Tạo kèm danh sách VIN |
| | `GET /recalls/campaigns/{id}/affected-vehicles` | |
| | `POST /recalls/campaigns/{id}/invite` | Chỉ đánh dấu invited |
| | `GET /recalls/check/{vin}` | Dùng cho cổng khách |

---

## 5. Thứ tự thực hiện đề xuất

1. **Đợt 1 (nền + đọc thật):** P0-1 → P0-2 → P0-4 → P1-1 (chỉ đọc) → P3-1 → P6-1. Kết quả: 4 màn đọc dữ liệu thật, chưa ghi.
2. **Đợt 2 (ghi lịch hẹn + báo giá):** P1-2 → P1-3 → P1-5 → P2-2 → P2-3. Kết quả: luồng tiếp nhận chạy thật.
3. **Đợt 3 (bảo dưỡng + giao xe):** P3-2 → P3-4 → P4-1 → P4-3 → P4-4. Kết quả: khép kín tới CLOSED (thu tiền vẫn mô phỏng).
4. **Đợt 4 (bảo hành + triệu hồi):** P5-2 → P6-2 → P6-4 → P5-3/P5-4 (chờ BE). Kết quả: 2 màn warranty/recall chạy thật.
5. **Đợt 5:** P7-1 → P7-2 + các mục blocked (P4-2, P5-3/4, P6-5) khi BE sẵn sàng.

---

## 6. Việc BE cần làm trước (chặn FE)

| Ưu tiên | Việc | Vì sao chặn |
|---|---|---|
| 1 | `GET /quotations` list cho staff (trạng thái/ngày/job card) | Màn Báo giá không thể bỏ mock |
| 2 | Query lọc/ngày + phân trang cho `GET /appointments`, `GET /warranty-claims` | Danh sách lớn, lọc server-side |
| 3 | State machine + field cho warranty (`oem_ref`, `approved_amount`, `paid_at`, `job_card_id`) | Không thể hiển thị tiến trình thật |
| 4 | Upload minh chứng bảo hành | Cột "minh chứng" đang mô phỏng |
| 5 | finance-service API xác nhận thu tiền (idempotent) | Không thể mở khoá bàn giao thật |
| 6 | Cập nhật `completionStatus/resolved` của VIN triệu hồi khi Job Card xong | Tiến độ chiến dịch đứng yên |
| 7 | Gửi email/SMS + log mời khách | Nút "Mời khách" chỉ đánh dấu DB |
| 8 | Đặt phụ tùng thu hồi qua parts-service | Thiếu phụ tùng chiến dịch |

---

## 7. Nhật ký tiến độ

| Ngày | Mục | Kết quả |
|---|---|---|
| 2026-12-01 | P0-1, P0-2, P0-4 (FE) | Thêm `staffWorkshopHttp` + `staff-workshop.ts` (type khớp DTO/entity BE), `workshop-errors.ts` (map mã lỗi), proxy dev `/api/staff-workshop`; test map lỗi 4/4 pass; type-check sạch. |
| 2026-12-01 | P0-3, P0 dữ liệu trả về (BE) | Ghi yêu cầu tại [WORKSHOP_BE_TASKS_2026-12-01.md](WORKSHOP_BE_TASKS_2026-12-01.md): role `WARRANTY_SPECIALIST` + quyền URL, bổ sung `code` cho lỗi nghiệp vụ, chốt auth staff, xác nhận DTO trả về. |
| 2026-12-01 | P1-1 (FE) | `AppointmentsPage` nối dữ liệu thật: thống kê, tìm kiếm, lọc trạng thái/ngày, bảng lịch, drawer chi tiết. Smoke `GET /api/staff-workshop/appointments` qua proxy trả 6 dòng thật. |
| 2026-12-01 | P1-2, P1-3 (FE) | Đặt lịch hộ (validate UUID/VIN 17 ký tự/thời gian tương lai, tra cứu VIN) và hủy lịch có xác nhận; gate theo `APPOINTMENT_MANAGE`. Playwright E2E tạo → drawer → hủy pass, dữ liệu test đã xóa. |
| 2026-12-01 | P1 (BE) | Bổ sung BE-P1-01…06: enrich danh sách, tra cứu customerId, đổi giờ, chốt ARRIVED, tạo Job Card từ lịch hẹn, ghi chú CORS/proxy. |
| 2026-12-01 | P1-4, P1-5 (FE) | Màn **Tiếp nhận xe** dùng dữ liệu thật: danh sách lịch chờ tiếp nhận, form km/xăng/triệu chứng/cố vấn/quản đốc, tạo Job Card qua `POST /job-cards/from-appointment/{id}`; nút Tiếp nhận từ drawer lịch hẹn deep-link `?appointmentId=`. Playwright E2E 201 → `INTAKE` pass; Job Card test đã xóa. BE còn 6 điểm tại BE-P1-05. |

Ghi chú: P0-1 DoD “gọi được 1 endpoint thật” đã smoke được khi workshop-service chạy Docker (8084): proxy dev trả 200 cho `GET /api/staff-workshop/appointments`. Proxy dev cần bỏ header `Origin` để POST/PATCH không bị workshop-service từ chối CORS.
