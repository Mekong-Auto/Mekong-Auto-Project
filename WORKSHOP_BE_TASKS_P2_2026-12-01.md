# Workshop BE — P2 Báo giá dịch vụ (2026-12-01)

Tài liệu mới cho phase **P2 — Báo giá dịch vụ** (Staff Portal), thay cho `WORKSHOP_BE_TASKS_2026-12-01.md` (đã đóng P0/P1).
Mọi mục dưới đây FE đã khảo sát code BE hiện tại; mục nào ghi "Đã chốt" thì BE làm theo, không cần hỏi lại.

## Bối cảnh FE

- **Cập nhật 2026-12-01 (cuối đợt P2):** FE đã chạy thật cả hai màn — `JobCardsPage`, `JobCardDetailPage` (tình trạng tiếp nhận, xe & khách, lịch sử dịch vụ, hạng mục, tạo/gửi báo giá) và `QuotationsPage` (tạm gom báo giá từ ≤25 Job Card đang mở vì chưa có `GET /quotations`).
- API client đã có: `GET /job-cards/{jobCardId}/quotations`, `GET /job-cards/{jobCardId}/tasks`, `POST /job-cards/{id}/tasks`, `POST /job-cards/{id}/quotations/details`, `PATCH /quotations/{id}/send`, `GET /vehicles/{vin}/service-history`; type `StaffQuotation` khớp entity `ServiceQuotation`.
- **BE đã giao 2026-12-01 (`32bc02c`, `af47690`, `39cad3a`, `5ab3153`):** `GET /quotations` + `sentAt` + `partsReservedAt` (migration 018); giá/tên phụ tùng lấy từ Parts catalog khi tạo báo giá; `service_operations` + `GET /service-operations` + gói bảo dưỡng trả `operations[]`/lọc model/giá theo model (019/020); `POST /tasks` nhận `operationCode`.
- **Còn mở:** reject bắt buộc lý do, seed báo giá `DRAFT`, tên khách/quản đốc trong `JobCardResponse`, quyền kỹ thuật viên ghi hạng mục.

## Việc BE cần làm

### Thứ tự ưu tiên (đề xuất)

| Thứ tự | Mục | Vì sao trước |
|---|---|---|
| 1 | BE-P2-02 + BE-P2-04 | Nhỏ, cùng migration 018 + 1 rule; FE hiện "—" ngày gửi và chưa validate lý do |
| 2 | BE-P2-01 | Lớn nhất, mở khoá màn Báo giá (FE đang gom tạm 25 Job Card) |
| 3 | BE-P2-07 | DTO nhỏ, FE bỏ được N+1 `GET /vehicles/{vin}` từng dòng |
| 4 | BE-P2-03 | Cột + badge, phụ thuộc cùng migration 018 |
| 5 | BE-P2-06 | Đổi quyền + (hoãn) trạng thái; cần quyết định ở câu hỏi mở |
| 6 | BE-P2-08 | Bảng danh mục thao tác (chờ người dùng chốt bảng giá) |
| 7 | BE-P2-05 | Seed cuối để test tổng thể |

### BE-P2-01 — `GET /quotations` list cho staff (✅ đã giao `32bc02c`)

- **Hiện tại:** chỉ có `GET /job-cards/{id}/quotations` và `GET /quotations/{id}` → màn danh sách không bỏ mock được.
- **Đề nghị:** `GET /api/v1/services/quotations` trả **mảng** (giữ kiểu trả về các API workshop hiện tại), filter:
  `?status=DRAFT|SENT_TO_CUSTOMER|PARTIALLY_APPROVED|APPROVED|REJECTED`, `?jobCardId=`, `?vin=`, `?from=`, `?to=` (theo `created_at`).
- **Chốt 2026-12-01:** chưa phân trang server-side (FE phân trang client-side); khi dữ liệu lớn mới thêm `page/size` + `meta`.
- **DTO summary** (join từ job card + xe để FE không gọi N+1):
  `quotationId, jobCardId, jobCardNumber, vin, customerName, status, quotationVersion, isCurrent, totalLaborCost, totalPartsCost, taxAmount, grandTotal, createdAt, sentAt, customerApprovedAt, customerRejectedAt, rejectionReason`.
- **Security:** GET cho `SERVICE_ADVISOR`, `FOREMAN_QC`; **không** cấp cho `CUSTOMER`.
- **Chi tiết triển khai:** trả mảng, sắp xếp `created_at DESC`; thêm `requestMatchers(GET, "/api/v1/services/quotations")` trong `SecurityConfig` và kiểm role ở service như các controller khác (URL-level một mình chưa đủ theo pattern hiện tại).

### BE-P2-02 — Lưu thời điểm gửi khách (`sent_at`) (✅ đã giao `32bc02c`, migration 018)

- `PATCH /quotations/{id}/send` hiện chỉ đổi `status = SENT_TO_CUSTOMER`, **không lưu thời điểm gửi** → FE phải hiện "—" ở cột Ngày gửi.
- **Đề nghị:** migration mới `018_workshop_quotation_sent_at.sql` thêm `service_quotations.sent_at TIMESTAMP(3)`; set `sent_at = now()` khi send; backfill `sent_at = updated_at` cho bản đã `SENT_TO_CUSTOMER`/`APPROVED`/`REJECTED` đang có dữ liệu demo (bản `DRAFT` để NULL).
- Trả `sentAt` trong `ServiceQuotation` JSON (cùng kiểu serializer giờ VN như các field khác).
- Có thể gộp chung file 018 với cột `parts_reserved_at` của BE-P2-03.

### BE-P2-03 — Trạng thái giữ phụ tùng sau duyệt (✅ đã giao `32bc02c`)

- `approve()` gọi `parts-service` reserve nhưng kết quả không lưu lại → FE không biết đã giữ phụ tùng hay chưa (P2-4).
- **Chốt 2026-12-01:** thêm cột `parts_reserved_at TIMESTAMP(3)` (cùng migration 018), set khi reserve thành công, reset `NULL` khi rollback hoặc khi `releaseParts` (huỷ Job Card / tạo bản mới sau duyệt nếu có).
- DTO trả `partsReservedAt`; FE hiển thị badge "Đã giữ phụ tùng".

### BE-P2-04 — Rule ghi báo giá (chốt)

| Rule | Chốt |
|---|---|
| Tạo bản mới | Mỗi lần `POST /job-cards/{id}/quotations/details` tạo **version mới**, mọi bản cũ `is_current = false` (BE đã làm — giữ nguyên). |
| Sửa bản đã gửi/duyệt | Không có endpoint sửa — FE chỉ cho tạo bản mới. BE không cần thêm. |
| Gửi khách | Chỉ `DRAFT` được gửi (BE đã làm). |
| Staff duyệt hộ | Endpoint `approve` hiện cho `SERVICE_ADVISOR` duyệt khi `DRAFT` — **FE staff sẽ không hiện nút duyệt**; duyệt thuộc Customer Portal. Giữ endpoint nhưng ghi rõ đây là duyệt hộ tại quầy (audit sau này). |
| Từ chối | `PATCH /quotations/{id}/reject` hiện `reason` optional. **Chốt:** bắt buộc `reason` (không rỗng, ≤1000 ký tự) → 400 `QUOTATION_REJECT_REASON_REQUIRED`. FE staff + customer đều gửi lý do. |
| Contract `partsItems` | Giữ **string JSON** như hiện tại (2 portal đang parse); không đổi sang array để tránh phá contract. |
| Lỗi mã | Thêm vào bảng mã lỗi chung: `QUOTATION_PARTS_INVALID`, `QUOTATION_PARTS_REQUIRED`, `QUOTATION_INVALID_STATE` (đã có message FE). |
| Định dạng lỗi | Giữ `GlobalExceptionHandler` hiện tại: `{status, code, message, timestamp}` (không có `details/path`); lỗi nghiệp vụ dùng `BusinessException(status, CODE, message)`. |
| Lý do từ chối | Trim trước khi kiểm; rỗng/không gửi → 400 `QUOTATION_REJECT_REASON_REQUIRED`; >1000 ký tự → 400 `INVALID_REQUEST` (hoặc mã riêng nếu BE muốn). FE Customer Portal cũng phải gửi `reason` — đổi cùng đợt. |

### BE-P2-06 — Thiếu bước kiểm tra/chẩn đoán trước khi báo giá

- **Hiện trạng BE:** Job Card `INTAKE` chỉ có km, mức xăng, `initialSymptoms`, ảnh hiện trạng. Không có bảng phiếu kiểm tra/chẩn đoán. `qc_inspections` là nghiệm thu **sau** sửa (chỉ tạo khi `QC_PENDING`, mọi task `FINISHED`) → không dùng làm kết quả kiểm tra ban đầu. Cố vấn không có chỗ ghi "xe bị gì" ngoài triệu chứng khách khai.
- **Chốt hướng làm:** dùng chính `job_tasks` làm kết quả kiểm tra ban đầu; **không** thêm bảng `job_card_findings`. Kỹ thuật viên/quản đốc ghi hạng mục phát hiện (task name, giờ công, phụ tùng đề xuất) → cố vấn chỉ báo giá từ task, không tự bịa hạng mục.
- **Việc BE cần làm:**
  1. Cho `TECHNICIAN` được `POST /job-cards/{id}/tasks`. Lưu ý code hiện tại: chặn chỉ nằm ở `SecurityConfig` (`POST /job-cards/*/tasks` = `SERVICE_ADVISOR|FOREMAN_QC`); `JobTaskService.create()` **không** kiểm tra quyền. Cần thêm TECHNICIAN vào URL rule **và** thêm authorize trong service (defense-in-depth), cho phép KTV chỉ ghi task vào Job Card có task đang giao cho mình (hoặc theo chính sách BE chọn).
  2. Trạng thái `INSPECTING`: **hoãn**. FE chưa có UI cho trạng thái này; `JobCardService#validateTransition` đang là `INTAKE → QUOTED`. Khi FE lên UI kiểm tra (đợt sau) BE thêm `INSPECTING` + đường `INTAKE → INSPECTING → QUOTED` **và giữ** đường tắt `INTAKE → QUOTED` để tương thích.
  3. Không cần endpoint `findings` riêng.
- **FE sẽ làm ngay được:** màn chi tiết Job Card hiển thị đầu trang: triệu chứng, km, xăng, ảnh hiện trạng, lịch sử dịch vụ của VIN (`GET /vehicles/{vin}/service-history` — BE đã có) để cố vấn nắm tình trạng xe.

### BE-P2-07 — Bổ sung tên khách/quản đốc vào `JobCardResponse`

- FE danh sách + chi tiết Job Card cần hiển thị khách và quản đốc nhưng DTO chỉ có `customerId`, `foremanId` → FE phải gọi `GET /vehicles/{vin}` cho từng dòng (N+1) và vẫn không có tên quản đốc, tên khách có thể null.
- **Đề nghị** thêm vào `JobCardResponse`: `customerName`, `customerPhone`, `vehicleModel`, `licensePlate`, `foremanName` (join `customer_vehicles` + `workshop_personnel`).
- Ghi chú: sau khi `PATCH /quotations/{id}/send`, FE đang tự gọi `PATCH /job-cards/{id}/status?status=QUOTED` khi lệnh còn `INTAKE`. Nếu BE muốn tự chuyển trạng thái khi gửi báo giá thì báo lại để FE bỏ lời gọi này (xem câu hỏi mở #1).
- Khi có field mới, FE bỏ N+1: hiện `JobCardsPage` gọi `GET /vehicles/{vin}` cho từng dòng để hiện model/biển số.

### BE-P2-08 — Danh mục thao tác có giờ công chuẩn (nguồn dữ liệu cho báo giá) (✅ đã giao `39cad3a`, migration 019/020)

- **Hiện trạng:** mỗi `job_task` phải nhập tay `taskName + standardLaborHours + hourlyRate`; BE không có bảng thao tác/giờ công chuẩn. Cố vấn không có nguồn hợp lệ để điền → dễ sai giá và lệch giữa các cố vấn.
- **Đề nghị:**
  1. Bảng `service_operations(code, name, category, standard_labor_hours, default_hourly_rate, applies_to_model?)` + `GET /service-operations?model=&category=` để FE cho chọn thay vì gõ.
  2. `GET /maintenance-packages` trả thêm danh sách thao tác chi tiết (`operations[]` gồm code/name/hours) thay vì chỉ `recommendedItems` dạng text, để cố vấn bấm gói 20.000 km là sinh đủ task.
  3. Khi tạo task từ danh mục, BE tự điền giờ công/đơn giá; chỉ task phát sinh (từ kiểm tra) mới cho nhập tay.
- **Triển khai gợi ý:** migration 019 (sau 018) tạo `service_operations` + seed 15–20 thao tác mẫu; `GET /service-operations` cho `SERVICE_ADVISOR`, `FOREMAN_QC`; thêm rule trong `SecurityConfig`.
- **FE làm được ngay:** hiện gợi ý từ `maintenance-packages.recommendedItems` (tách chuỗi) để chốt nhanh tên hạng mục; chưa suy ra được giờ công chuẩn nên vẫn phải nhập tay giờ.

### BE-P2-05 — Dữ liệu seed để test P2

- Cần tối thiểu: 1 Job Card `INTAKE`/`IN_PROGRESS` có ≥2 job tasks (có `standard_labor_hours`, `hourly_rate`), và báo giá ở đủ 4 trạng thái `DRAFT / SENT_TO_CUSTOMER / APPROVED / REJECTED` để test danh sách + bộ lọc.
- Báo giá seed nên có `partsItems` mẫu (2–3 phụ tùng) để FE test parse + hiển thị, và `sent_at`/`parts_reserved_at` theo trạng thái.

## Ảnh hưởng FE khi BE xong từng mục

| BE xong | FE đổi gì |
|---|---|
| BE-P2-01 | `QuotationsPage` gọi 1 API, xoá tạm gom 25 Job Card + ghi chú cuối trang |
| BE-P2-02 | Cột "Ngày gửi" + timeline có `sentAt` |
| BE-P2-03 | Badge "Đã giữ phụ tùng" trong drawer báo giá |
| BE-P2-04 | Màn staff không đổi (nút duyệt đã ẩn); Customer Portal thêm lý do từ chối |
| BE-P2-06 | Chỉ đổi UI khi có `INSPECTING` (timeline/lọc/empty state) |
| BE-P2-07 | Bỏ N+1 `GET /vehicles/{vin}` trong `JobCardsPage` |
| BE-P2-08 | Form hạng mục thành select thao tác + autofill giờ công/đơn giá |
| BE-P2-05 | FE smoke lại danh sách/drawer với seed mới |
| `af47690` (catalog repricing) | Composer: bỏ nhập đơn giá tay hoặc ghi rõ "giá theo catalog"; xử lý `PART_NOT_ACTIVE` (422), `PARTS_CATALOG_INVALID_RESPONSE` (502), `QUOTATION_PARTS_INVALID`/`QUOTATION_PARTS_REQUIRED` (400) |
| Đã giao 2026-12-01 | `QuotationsPage` có thể bỏ tạm gom 25 Job Card; hiện ngay `sentAt`/`partsReservedAt`; task gửi thêm `operationCode` để BE tự điền giờ/giá |

## Ngoài phạm vi đợt này (không chặn FE)

- Phân trang server-side cho `GET /job-cards` và `GET /appointments` (demo đủ nhỏ, FE lọc client-side).
- Đổi `partsItems` từ JSON string sang array.
- Audit người duyệt hộ tại quầy (ghi nhận sau).
- Thông báo realtime khi khách duyệt/từ chối (chưa có kênh WebSocket/notification).

## Câu hỏi BE cần trả lời (chặn FE ở mức nhỏ)

1. `PATCH /quotations/{id}/send` có tự chuyển Job Card `INTAKE → QUOTED` không? FE đang tự gọi thêm `PATCH /job-cards/{id}/status?status=QUOTED`; nếu BE tự làm thì FE bỏ lời gọi.
2. Khi thêm `INSPECTING`, có giữ đường `INTAKE → QUOTED` trực tiếp không? (FE đề nghị giữ để không phải deploy đồng thời.)
3. `GET /quotations` có trả thêm `customerPhone`/`vehicleModel` như BE-P2-07 không? Nếu không FE tự ghép từ `GET /vehicles/{vin}`.

## Mang theo từ đợt P1 (chưa xong, xem file cũ)

1. **BE-P1-09:** `AppointmentService#cancel` chỉ nhận `BOOKED`; cần cho phép cả `RESCHEDULED` (khách đã dời lịch vẫn phải huỷ được). FE Customer Portal đã hiện nút Huỷ cho cả 2 trạng thái.
2. **Seed dữ liệu:** DB demo cũ cần chạy lại `workshop_personnel_seed.sql` (điền `login_username`, nếu không `POST /job-cards/from-appointment` trả 403 `SERVICE_ADVISOR_REQUIRED`); seed nên có xe cho tài khoản khách demo `111…201/202` để `GET /vehicles/mine` không rỗng.

## Checklist nghiệm thu P2 (BE)

Cập nhật 2026-12-01 sau khi BE merge `32bc02c`, `af47690`, `39cad3a`, `5ab3153` (merge `14038d3`):

- [x] `GET /quotations` trả list kèm Job Card/VIN/khách, lọc trạng thái/jobCard/vin/from/to; sắp `created_at DESC`; security advisor/foreman.
- [x] `send` lưu `sent_at`; migration 018 backfill bản đã gửi/duyệt/từ chối.
- [x] `approve` lưu `parts_reserved_at` khi reserve thành công; rollback và huỷ Job Card reset NULL.
- [ ] `reject` thiếu `reason` trả 400 `QUOTATION_REJECT_REASON_REQUIRED` — **chưa làm**, hiện vẫn fallback "Rejected by customer".
- [x] Danh mục thao tác `service_operations` + `GET /service-operations?model=&category=`; `POST /tasks` nhận `operationCode` tự điền tên/giờ/giá; gói bảo dưỡng trả `operations[]`, lọc theo model, giá theo model (019/020).
- [x] `POST /job-cards/{id}/quotations/details` lấy giá/tên phụ tùng từ Parts catalog (`af47690`) — đổi hành vi, xem mục Ảnh hưởng FE.
- [ ] Seed đủ 4 trạng thái báo giá: có APPROVED/REJECTED/SENT_TO_CUSTOMER, **thiếu DRAFT**.
- [ ] `JobCardResponse` thêm tên khách/quản đốc/model/biển số (BE-P2-07) — chưa làm.
- [ ] Kỹ thuật viên `POST /job-cards/{id}/tasks` (BE-P2-06) — chưa làm, vẫn chỉ advisor/foreman.
- [x] `mvn -pl workshop-service -am test`: **158 test pass** (2026-12-01, FE kiểm tra).

### Smoke runtime 2026-12-03 (FE chạy thật trên Docker)

Đã rebuild `workshop-service` từ code mới, áp migration 018–020 tay vào `mekong_workshop` (compose `database-init` chết ở seed identity do drift `ck_users_department` — lỗi ngoài workshop), rồi gọi API Basic `advisor:password`:

- `GET /quotations`: 200, 7 dòng, đủ key DTO; `sentAt` có dữ liệu sau backfill; `customerName` = `null` (BE-P2-07 chưa làm); không có dòng `DRAFT`.
- Lọc `status/jobCardId/vin/from/to` chạy đúng; `status=BOGUS` → 400 `INVALID_QUOTATION_STATUS`; `from > to` → 400 `INVALID_DATE_RANGE`. **Lưu ý FE:** `from/to` là `LocalDateTime`, phải gửi `2026-12-01T00:00:00`, gửi `2026-12-01` bị 400 `INVALID_REQUEST`.
- `GET /service-operations`: 6 thao tác chung; `?model=COROLLA-CROSS` → 8 (thêm 2 thao tác riêng model); `?category=BRAKE` → 1.
- `GET /maintenance-packages?model=COROLLA-CROSS`: trả `operations[]`; `estimatedCost` đổi theo model (MAINT-5000: 843.333,33 → **860.000**; MAINT-40000: 2.777.666,67 → **2.573.000**).
- `POST /quotations/details` với `partNumber` không tồn tại → 404 `RESOURCE_NOT_FOUND` (Parts service 404); thiếu `quantity` → 400 `QUOTATION_PARTS_INVALID`. Cả hai fail trước khi tạo bản ghi (đã đối chiếu count bảng giữ nguyên 7).
- Quyền: `customer` và `tech.staff01` gọi `GET /quotations` đều 403 `FORBIDDEN` (chặn ở URL, không tới `QUOTATION_LIST_FORBIDDEN`); `tech.staff01` `POST /tasks` vẫn 403 — xác nhận BE-P2-06 còn mở.
- `GET /job-cards` (22), `GET /job-cards/{id}`, `GET /job-cards/{id}/tasks`, `GET /vehicles/{vin}/service-history` vẫn 200 như FE đang dùng.
