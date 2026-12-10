# Workshop Staff Portal — Checklist triển khai & luồng nghiệp vụ

> Ngày: 2026-12-01 · Nhánh: `feature/sv07-staff-portal`
> Phạm vi: 6 màn hình dịch vụ của Staff Portal + role `WARRANTY_SPECIALIST`.
> Tài liệu chỉ mô tả kế hoạch và luồng; **không** thay đổi code backend.
> Liên quan: [WORKSHOP_SERVICE_SPEC.md](WORKSHOP_SERVICE_SPEC.md) (đặc tả BE 2026-11-14), [WORKSHOP_BE_FE_HANDOFF_2026-11-24.md](WORKSHOP_BE_FE_HANDOFF_2026-11-24.md).

---

## 1. Bối cảnh hiện tại

> Cập nhật 2026-12-01 (cuối đợt P2). Chi tiết từng mục ở phần 2 và Nhật ký tiến độ (phần 7).

**Đã chạy dữ liệu thật (FE):**
- **Lịch hẹn** — danh sách/lọc/tìm kiếm, tạo hộ, đổi giờ, huỷ, tự điền khách theo VIN, hiện `ARRIVED` + giờ vào xưởng.
- **Tiếp nhận xe** — tạo Job Card từ lịch hẹn, upload + đọc lại ảnh hiện trạng.
- **Lệnh sửa chữa** (danh sách + chi tiết) — tình trạng tiếp nhận, xe & khách, lịch sử dịch vụ theo VIN, ghi nhận hạng mục (quản đốc), tạo/gửi báo giá, tự chuyển `INTAKE → QUOTED`.
- **Báo giá dịch vụ** — tạm gom báo giá từ tối đa 25 Job Card đang mở (chờ `GET /quotations` của BE).

**Cập nhật 2026-12-04 (bỏ mock toàn bộ màn dịch vụ):** theo yêu cầu người dùng, không còn seed trong `data/mock` cho bất kỳ màn Workshop nào. Đã nối thật: **Kanban** (kéo-thả đúng 1 bước kế tiếp, sơ đồ 25 khoang + KTV bận), **Việc của tôi** (`GET /job-cards/technician-tasks`, nút tiến độ chỉ KTV), **QC** (tạo phiếu + PATCH `QC_PASSED`, chặn khi task chưa xong/checklist chưa đủ), **Quyết toán & giao xe** (checkout → handover → đóng hồ sơ; bước thu tiền vẫn mô phỏng vì thiếu API Finance — BE-P3-14), **Bảo dưỡng** (nhắc + gói thật, bỏ nút nhắc chờ BE-P3-15), **Hồ sơ bảo hành** (tạo + chuyển trạng thái), **Chiến dịch triệu hồi** (tạo chiến dịch + mời khách + theo dõi VIN), **Dashboard** (KPI, sơ đồ khoang, việc theo vai trò, nhắc bảo dưỡng đều từ workshop-service), **phân công task** (chọn KTV + khoang trong Job Card detail). Còn phụ thuộc BE: picker cố vấn/quản đốc ở Tiếp nhận (hằng số UUID seed, BE-P3-12), QC không đạt chưa có đường rework (BE-P3-13), thu tiền Finance (BE-P3-14), nhắc bảo dưỡng (BE-P3-15). Phiên demo đăng nhập + Sales/Parts/Finance pages vẫn mock (ngoài phạm vi dịch vụ).

**Nền tảng:**
- Role `WARRANTY_SPECIALIST` và phân quyền FE đã có; identity-service chưa map role thật (P0-3).
- API client staff: `staff-workshop.ts` + `workshop-errors.ts`; proxy dev `/api/staff-workshop` → workshop-service 8084 với Basic `advisor:password`. Gateway/JWT defer theo quyết định 2026-12-01 — dev dùng proxy, RBAC thật chưa test.
- Yêu cầu BE đợt P2 nằm ở [WORKSHOP_BE_TASKS_P2_2026-12-01.md](WORKSHOP_BE_TASKS_P2_2026-12-01.md) (file P1 đã đóng).

### Nguyên tắc thực hiện

1. Ưu tiên từ trên xuống: P0 → P1 → … Mỗi mục chỉ làm khi mục phụ thuộc đã xong.
2. Mỗi mục chia 2 bước: **A. khảo sát/chốt hợp đồng API** → **B. code + test**. Dừng ở mốc người dùng yêu cầu.
3. Chỉ sửa `frontend/apps/staff-portal`, `frontend/packages/*`. Phần BE ghi thành yêu cầu trong tài liệu, không tự sửa.
4. Không đổi schema/DB trực tiếp. Nếu cần cột mới (ví dụ `reminded_at`, `approved_amount`), ghi rõ cho BE.
5. Definition of Done chung: `tsc --noEmit` sạch, test liên quan pass, smoke 2 role (Cố vấn + Chuyên viên bảo hành), không còn mock trong màn đã chuyển, lỗi API hiển thị tiếng Việt, có loading/empty state, console không lỗi.

---

## 2. Checklist công việc (ưu tiên từ trên xuống)

### Trạng thái từng mục (2026-12-01)

| Mục | Trạng thái | Ghi chú |
|---|---|---|
| P0-1, P0-2, P0-4 | ✅ FE xong | `staff-workshop.ts`, `workshop-errors.ts`, proxy dev |
| P0-3 | ⏳ BE | identity chưa có `WARRANTY_SPECIALIST`; dev dùng Basic advisor |
| P1-1…P1-3 | ✅ FE xong | danh sách/lọc (client-side; BE chưa có query `from/to/status`), đặt lịch 30 phút, đổi giờ, huỷ |
| P1-4 | ✅ | BE đã có `ARRIVED` + `checked_in_at`, tự set khi tạo Job Card từ lịch hẹn |
| P1-5 | ✅ FE xong | Tiếp nhận → `POST /job-cards/from-appointment/{id}` + nút "Mở Job Card" |
| P2-1 | ✅ BE đã có, FE chưa nối | BE giao `GET /quotations` (`32bc02c`); FE vẫn gom tạm ≤25 Job Card → việc P2-FE-1 |
| P2-2, P2-3, P2-5 | ✅ FE xong | composer phụ tùng, gửi khách, version, tự `INTAKE→QUOTED`, phân vai quản đốc ghi hạng mục; BE đã trả `sentAt`/`partsReservedAt` |
| P2-4 | 🔶 chờ nối | Dữ liệu BE đủ; FE cần hiện "Ngày gửi" + badge giữ phụ tùng (P2-FE-2) |
| P3-1, P5-1, P6-1 | ✅ FE xong (2026-12-04) | Bảo dưỡng, Bảo hành, Triệu hồi nối API thật; bỏ toàn bộ mock. P3-2 chờ BE-P3-15 |
| P4-1, P4-3, P4-4 | ✅ FE xong (2026-12-04) | checkout/handover/close thật; thu tiền vẫn mô phỏng (P4-2 = BE-P3-14) |
| P7 | 🔶 | loading/empty/error đã có ở các màn real; E2E mới phủ P1, chưa phủ P2 |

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

### P2 — Việc FE còn lại (sau đợt 2026-12-01)

| ID | Việc | Điều kiện | Ghi chú |
|---|---|---|---|
| P2-FE-1 | `QuotationsPage` gọi `GET /quotations` thật, bỏ tạm gom 25 Job Card | ✅ BE đã có | lưu ý DTO dùng `isCurrent`; xoá ghi chú cuối trang |
| P2-FE-2 | Hiện "Ngày gửi" + badge "Đã giữ phụ tùng" | ✅ BE đã có | danh sách + drawer |
| P2-FE-3 | Bỏ N+1 `GET /vehicles/{vin}` mỗi dòng, dùng `customerName/vehicleModel/foremanName` | BE-P2-07 (chưa) | `JobCardsPage` |
| P2-FE-4 | Form hạng mục: chọn thao tác từ danh mục, autofill giờ công/đơn giá | ✅ BE đã có | gửi `operationCode`; vẫn cho sửa tay |
| P2-FE-5 | Prefill hạng mục theo gói bảo dưỡng (`operations[]` + `model`) | ✅ BE đã có | gợi ý nhanh cho lệnh `PERIODIC_MAINTENANCE` |
| P2-FE-8 | Composer báo giá: bỏ nhập đơn giá tay (BE lấy giá Parts catalog), map lỗi mới `PART_NOT_ACTIVE`/`QUOTATION_PARTS_INVALID` | ✅ BE đã có | preview FE có thể lệch giá đến khi lưu |
| P2-FE-6 | E2E ghi thật: tạo hạng mục → tạo báo giá → gửi khách | Không | kèm manifest cleanup vì đụng seed demo |
| P2-FE-7 | Cập nhật timeline/lọc/empty state nếu BE thêm `INSPECTING` | BE-P2-06 | phải cùng release với BE |

### Đợt kế tiếp (đề xuất: P3 — Bảo dưỡng mốc km)

| Màn | API đã có? | Việc FE | Còn chờ BE |
|---|---|---|---|
| Bảo dưỡng mốc km | `GET /maintenance-reminders`, `GET /maintenance-packages` (client đã có) | nối danh sách + gói, trạng thái `OVERDUE/DUE_SOON/UPCOMING` | P3-2 `reminded_at`, P3-3 sửa/ngừng gói |
| Hồ sơ bảo hành | `GET /warranty-claims?vin=` (client đã có) | danh sách + tạo hồ sơ + state machine FE | P5-1 lọc server, P5-3 upload, P5-4 field |
| Chiến dịch triệu hồi | `GET /recalls/campaigns`, affected VINs (client đã có) | danh sách + chi tiết + đếm invited/completed | P6-2 kênh mời, P6-4 hoàn thành VIN |
| Quyết toán & giao xe | checkout/handover **chưa có** trong client | thêm hàm + nối UI | P4-2 finance thu tiền (tiếp tục mô phỏng) |

---

## 3. Luồng & logic hoạt động

### 3.1. Phân quyền theo màn

| Màn | SERVICE_ADVISOR | FOREMAN_QC | TECHNICIAN | WARRANTY_SPECIALIST |
|---|---|---|---|---|
| Lịch hẹn | xem + tạo/đổi/hủy | xem | — | — |
| Tiếp nhận / Job Card | tạo, báo giá | xem, ghi hạng mục, phân công, QC | cập nhật việc được giao | xem |
| Báo giá dịch vụ | tạo/gửi (duyệt thuộc Customer Portal; FE staff ẩn nút duyệt) | xem | — | — |
| Bảo dưỡng mốc km | xem, nhắc khách | — | — | — |
| Quyết toán & giao xe | thu tiền (mô phỏng), bàn giao | xem | — | — |
| Hồ sơ bảo hành | xem | — | — | tạo/xử lý |
| Chiến dịch triệu hồi | — | — | — | tạo/mời/theo dõi |

### 3.2. Lịch hẹn

```
[tạo] BOOKED ──(đổi lịch)──> RESCHEDULED ──(xe chưa đến)──> CANCELLED
           └──(hủy)──────────────────────────────────────> CANCELLED
[khách đến] tạo Job Card từ lịch hẹn ──> ARRIVED (BE tự set, lưu checked_in_at)
```

Quy tắc BE đang áp dụng khi tạo:

1. Thời điểm hẹn phải ở tương lai (múi giờ `Asia/Ho_Chi_Minh`).
2. `serviceType` chỉ nhận `PERIODIC_MAINTENANCE | RECALL | GENERAL_REPAIR`.
3. VIN đúng 17 ký tự `[A-HJ-NPR-Z0-9]` và phải tồn tại trong `customer_vehicles`.
4. Slot làm tròn 30 phút; sức chứa = số khoang `active`.
   - Không có khoang active → 503 `WORKSHOP_NOT_READY`.
   - Slot đầy (đếm lịch không `CANCELLED`) → 409 `SLOT_FULL`.
5. Chỉ `BOOKED` mới được hủy qua API cancel của khách; staff đổi/hủy qua `PATCH /status` với `RESCHEDULED|CANCELLED`.
6. Tạo Job Card từ lịch hẹn tự chuyển appointment sang `ARRIVED` và lưu `checked_in_at` (BE đã làm); lịch `ARRIVED` không huỷ/đổi được.
7. Kỹ thuật viên chỉ xem task được giao cho mình; ghi hạng mục kiểm tra hiện chỉ `SERVICE_ADVISOR`/`FOREMAN_QC` làm được (BE-P2-06).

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
- Duyệt → gọi parts-service `reserveParts` (idempotent theo quotation+version); nếu lưu DB lỗi thì release bù; lưu `parts_reserved_at`, huỷ Job Card thì reset.
- Tạo báo giá có phụ tùng: BE tra Parts catalog theo `partNumber` và **ghi đè** tên + đơn giá client gửi (`af47690`); phụ tùng không ACTIVE → 422 `PART_NOT_ACTIVE`, catalog lỗi → 502.
- Hủy Job Card sau khi duyệt → `releaseParts`.
- Từ chối trước khi duyệt nên không có reservation.
- FE staff: sau khi gửi, tự gọi `PATCH /job-cards/{id}/status?status=QUOTED` nếu lệnh còn `INTAKE` (chờ BE xác nhận có tự chuyển hay không); nút duyệt hộ bị ẩn — chỉ Customer Portal duyệt.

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
| | `PATCH /job-cards/{id}/status` | Validate transition dạng chuỗi; chặn COMPLETED |
| | `POST /job-cards/{id}/tasks` | SERVICE_ADVISOR/FOREMAN_QC; KTV chưa ghi được (BE-P2-06) |
| | `GET /vehicles/{vin}/service-history` | Lịch sử dịch vụ theo VIN (chi tiết Job Card) |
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

| Đợt | Nội dung | Trạng thái 2026-12-01 |
|---|---|---|
| 1 | Nền API + đọc thật (P0-1/2/4 → P1-1 → P3-1 → P6-1) | 🔶 P0 + P1-1 xong; P3-1/P6-1 chưa nối |
| 2 | Ghi lịch hẹn + báo giá (P1-2/3/5 → P2-2/3/5) | ✅ FE xong (P2-1 chờ BE) |
| 3 | Bảo dưỡng + giao xe (P3-2/4 → P4-1/3/4) | 🔜 đề xuất đợt kế (API bảo dưỡng đã có) |
| 4 | Bảo hành + triệu hồi (P5-2 → P6-2/4 → P5-3/4) | ⏳ chờ BE (upload/state machine/kênh mời) |
| 5 | Hoàn thiện P7 + mục blocked (P4-2, P5-3/4, P6-5) | ⏳ |

Trước đợt 3, chốt nốt các việc P2 còn lại: P2-FE-5/P2-FE-6 làm ngay được; P2-FE-1/2/3/4/7 khi BE xong mục tương ứng.

---

## 6. Việc BE cần làm trước (chặn FE)

> Cập nhật 2026-12-01. Chi tiết hợp đồng từng mục: [WORKSHOP_BE_TASKS_P2_2026-12-01.md](WORKSHOP_BE_TASKS_P2_2026-12-01.md).

| Ưu tiên | Việc | Vì sao chặn |
|---|---|---|
| 1 | Tên khách/quản đốc + model/biển số trong `JobCardResponse` (BE-P2-07) | Danh sách phải gọi N+1 `GET /vehicles/{vin}` |
| 2 | `reject` bắt buộc lý do (BE-P2-04) | Hiện lý do optional |
| 3 | Cho `TECHNICIAN` ghi hạng mục (BE-P2-06) | KTV kiểm tra xe chưa tự ghi được |
| 4 | Lọc/ngày/phân trang cho `GET /appointments`, `GET /warranty-claims` | Danh sách lớn phải lọc client-side |
| 5 | identity-service map role `WARRANTY_SPECIALIST` (P0-3) | Dev dùng Basic advisor, RBAC thật chưa test |
| 6 | `reminded_at` + sửa/ngừng gói bảo dưỡng (P3-2/3) | Nút "Nhắc khách" còn mô phỏng |
| 7 | finance-service xác nhận thu tiền (P4-2) | Không mở khoá bàn giao thật |
| 8 | Upload minh chứng + state machine/field bảo hành (P5-3/4) | Hồ sơ bảo hành chưa lên thật đủ |
| 9 | Email/SMS mời khách, hoàn thành VIN, đặt phụ tùng thu hồi (P6-2/4/5) | Triệu hồi chỉ đánh dấu DB |

Đã gỡ khỏi danh sách chặn (BE giao 2026-12-01): `GET /quotations` (P2-01), `sent_at` (P2-02), `parts_reserved_at` (P2-03), danh mục thao tác/giờ công (P2-08).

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
| 2026-12-01 | P2 khảo sát (A) | Đã đọc controller/DTO/entity/service báo giá. Có: tạo bản nháp có danh sách phụ tùng, gửi, duyệt (reserve), từ chối, đọc theo Job Card. Thiếu: list toàn cục, `sent_at`, dấu giữ phụ tùng. Ghi yêu cầu mới tại [WORKSHOP_BE_TASKS_P2_2026-12-01.md](WORKSHOP_BE_TASKS_P2_2026-12-01.md). |
| 2026-12-01 | P2-2, P2-3, P2-5 (FE) | **Lệnh sửa chữa** và **chi tiết Job Card** dùng dữ liệu thật: tình trạng tiếp nhận (km/xăng/triệu chứng/ảnh), xe & khách, lịch sử dịch vụ theo VIN, danh sách hạng mục; ghi nhận hạng mục; tạo báo giá có phụ tùng (map `partsItems`), gửi khách và tự chuyển Job Card `INTAKE → QUOTED`; drawer xem báo giá theo phiên bản. Thẻ thành công ở Tiếp nhận có nút **Mở Job Card**. |
| 2026-12-01 | P2-1 (FE tạm) | **Báo giá dịch vụ** tổng hợp báo giá của tối đa 25 Job Card đang mở (BE chưa có `GET /quotations`): thống kê, lọc trạng thái, tìm kiếm, gửi khách, tạo báo giá. Khi BE xong BE-P2-01 chỉ đổi 1 lời gọi API. |
| 2026-12-01 | P2 nghiệm thu (FE) | `tsc --noEmit` + eslint sạch; Playwright smoke 2 vai trò: danh sách 19 lệnh, chi tiết có/không hạng mục, composer tính đúng công 1.050.000 + thuế 10%, danh sách + drawer báo giá 7 dòng thật; console không lỗi. Chưa bấm ghi dữ liệu thật (tạo/gửi) để tránh bẩn DB demo. |
| 2026-12-01 | P2 phân vai (FE) | Form **Ghi nhận hạng mục** chuyển sang quyền `JOB_CARD_ASSIGN` (quản đốc) — cố vấn chỉ xem và báo giá, không tự ghi phát hiện; Playwright xác nhận quản đốc thấy form, cố vấn không. Kỹ thuật viên chưa ghi được vì BE chặn `POST /tasks` (BE-P2-06). |
| 2026-12-01 | Rà soát tài liệu (BE + FE) | Đối chiếu [WORKSHOP_BE_TASKS_P2_2026-12-01.md](WORKSHOP_BE_TASKS_P2_2026-12-01.md) với code BE: chặn quyền `POST /tasks` chỉ ở URL (`JobTaskService.create` không kiểm), migration 018 còn trống, lỗi theo `GlobalExceptionHandler` (`status/code/message/timestamp`), `ARRIVED` tự set khi tạo Job Card, `validateTransition` chuỗi `INTAKE → QUOTED`. Bổ sung cho BE: thứ tự ưu tiên, chi tiết triển khai, ảnh hưởng FE, câu hỏi mở. Cập nhật tài liệu này: bối cảnh thật, trạng thái P0–P2, việc FE còn lại (P2-FE-1…7), đề xuất đợt kế P3, bảng chặn BE mới. |
| 2026-12-01 | BE P2 đợt 1 (kiểm tra) | BE merge `14038d3`: `GET /quotations` (`32bc02c`, DTO có `sentAt/partsReservedAt/customerName`, sort `created_at DESC`, quyền advisor/foreman), `sent_at` + `parts_reserved_at` (migration 018), catalog repricing khi tạo báo giá (`af47690`), `service_operations` + `GET /service-operations` + gói bảo dưỡng trả `operations[]`/giá theo model + `operationCode` cho task (019/020). `mvn -pl workshop-service -am test`: 158/158 pass. Còn mở: reject lý do bắt buộc, seed DRAFT, `JobCardResponse` fields, KTV ghi task. FE giờ nối được P2-FE-1/2/4/5 + P2-FE-8. |
| 2026-12-03 | Smoke runtime BE P2 (thật) | Rebuild `workshop-service` từ code mới + áp migration 018–020 tay (compose `database-init` chết ở seed identity, drift `ck_users_department`). Kết quả: `GET /quotations` 7 dòng, filter/`isCurrent`/`sentAt` OK, chưa có DRAFT, `customerName` null; `service-operations` lọc model/category OK; gói bảo dưỡng có `operations[]` + giá theo model; parts repricing chặn đúng (`QUOTATION_PARTS_INVALID`, 404 part lạ); customer/KTV 403. Chi tiết ở [WORKSHOP_BE_TASKS_P2_2026-12-01.md](WORKSHOP_BE_TASKS_P2_2026-12-01.md). Phát hiện FE: `QuotationComposer` vẫn cho nhập `unitPrice` tay nhưng BE bỏ qua và tính lại theo catalog → cần P2-FE-8. |
| 2026-12-04 | P2-FE hoàn tất (FE) | `QuotationsPage` gọi 1 request `GET /quotations` (bỏ gom 25 Job Card), thêm cột **Gửi lúc** + badge **Đã giữ phụ tùng**; composer bỏ nhập đơn giá/tên phụ tùng (chỉ mã + SL, giá theo catalog) và thêm chọn **danh mục thao tác** autofill giờ/giá, gửi `operationCode`; JobCardDetail hiện `sentAt`/badge và chi tiết có timeline gửi/giữ phụ tùng; api-client thêm `listAllStaffQuotations`, `listStaffServiceOperations`, `operationCode`, 6 mã lỗi mới. Kiểm thật Docker (7 báo giá, Vios có 8 thao tác gồm mã riêng model, autofill 0.5h × 350.000 ₫); `tsc` + eslint pass. KTV ghi hạng mục chờ BE-P3-06 (đã note vào [WORKSHOP_BE_TASKS_P3_2026-12-03.md](WORKSHOP_BE_TASKS_P3_2026-12-03.md)). |
| 2026-12-04 | Quy tắc bản nháp báo giá (FE) | DRAFT chỉ cố vấn thấy: `QuotationsPage` + chi tiết Job Card lọc DRAFT khi thiếu `QUOTE_CREATE` (quản đốc/KTV), ẩn tab "Nháp"; cổng khách hàng (`customer-portal/src/services/workshop.ts`) lọc DRAFT trước `mapQuote`/`hasQuote`. Thêm **Chỉnh sửa nháp**: composer nhận `initialQuotation`, điền lại phụ tùng + suy thuế suất từ `taxAmount/(labor+parts)`, lưu = tạo phiên bản mới; nút Sửa ở card/ drawer Job Card và drawer Báo giá. BE cần PATCH task + chặn DRAFT nguồn → BE-P3-07. |
| 2026-12-04 | Hạng mục nháp chờ BE | Người dùng chốt quy trình: quản đốc thêm/sửa/xoá hạng mục tự do, cố vấn **chưa thấy** cho tới khi quản đốc bấm chốt. Hiện BE gán thẳng `PENDING`, không có cờ nháp/người chốt, DTO không phân biệt được → FE chưa code. Đã ghi **BE-P3-08** (status DRAFT + confirm, PATCH/DELETE theo mốc DRAFT, ẩn DRAFT khỏi cố vấn, báo giá chỉ tính task đã chốt) kèm câu hỏi 8–11. |
| 2026-12-04 | Báo giá phát sinh/điều chỉnh (FE + BE) | Chốt hướng thực tế: bản đã duyệt bất biến; thay đổi sau duyệt là vòng mới `SUPPLEMENT` (thêm) hoặc `ADJUSTMENT` (sửa/huỷ dòng, chênh lệch âm được), chặn theo task `PENDING`/đã thi công. Ghi **BE-P3-09** + bảng tình huống + câu hỏi 12–15. FE làm tạm: `quoteHistory` ở cổng khách + banner "đã duyệt bản gốc vN, chênh lệch +/−" khi vòng mới chờ duyệt; composer staff đổi ghi chú sang "phát sinh/điều chỉnh, bản gốc giữ nguyên" khi Job Card đã có báo giá duyệt. `tsc` + eslint 2 app sạch. |
| 2026-12-04 | BUG BE: tạo v2 báo giá 409 | Bấm "Chỉnh sửa nháp" → lưu bị 409; log xác nhận `duplicate key ... ux_service_quotations_one_current`. Nguyên nhân: `generate` hạ `current` bản cũ bằng `saveAll` rồi insert bản mới chưa flush → INSERT chạy trước UPDATE. Ghi **BE-P3-10** kèm cách sửa; chặn toàn bộ v2+/phát sinh/điều chỉnh. FE map thêm mã `DATA_CONFLICT` để không báo nhầm "dữ liệu vừa thay đổi". |

Ghi chú: P0-1 DoD “gọi được 1 endpoint thật” đã smoke được khi workshop-service chạy Docker (8084): proxy dev trả 200 cho `GET /api/staff-workshop/appointments`. Proxy dev cần bỏ header `Origin` để POST/PATCH không bị workshop-service từ chối CORS.
| 2026-12-04 | Bỏ mock toàn bộ màn dịch vụ (FE) | Nối thật + viết lại: Dashboard (KPI/sơ đồ 25 khoang/việc theo vai trò/nhắc bảo dưỡng — bỏ doanh thu/lead/phụ tùng mock), TasksPage (`technician-tasks` + join Job Card, nút tiến độ chỉ KTV), Kanban (kéo-thả đúng bước kế tiếp, khoang/KTV bận thật), QC (phiếu QC + PATCH `QC_PASSED`), Handover (checkout/handover/close, thu tiền mô phỏng có nhãn), Maintenance (nhắc + gói thật), Warranty (tạo/chuyển trạng thái), Recall (tạo chiến dịch/mời VIN/theo dõi), phân công KTV + khoang trong Job Card detail; api-client thêm checkout/handover/bays/technicians/technician-tasks/QC/recall/warranty-create. Picker cố vấn/quản đốc dùng hằng số UUID seed (`reception-personnel.ts`, BE-P3-12). Smoke 4 vai trò (quản đốc/cố vấn/KTV/bảo hành) trên Docker: mọi màn dữ liệu thật, `GET /job-cards?status=QC_PENDING` đúng 0 (Fortuner đang QC_PASSED), console không lỗi; `tsc` + eslint sạch. Ghi BE-P3-12…15 + sửa BE-P3-11 (ownership đã có ở service; lỗ hổng là advisor/foreman vẫn được phép). |
| 2026-12-04 | Điều độ xưởng: chốt mô hình + sửa FE | Chốt mô hình **xe – khoang chính – KTV chính – giờ hứa trả**, điều độ theo công suất giờ; Kanban chỉ theo dõi. FE: Job Card thêm khối **Phân công xe** (1 khoang + 1 KTV chính áp cho hạng mục chưa bắt đầu, giữ chọn từng dòng cho chia việc); Kanban chỉ kéo `CUSTOMER_APPROVED → IN_PROGRESS` và `IN_PROGRESS → QC_PENDING`, các bước báo giá/khách duyệt/QC/thu tiền/bàn giao báo "làm ở màn chuyên trách"; thêm thẻ **Tải kỹ thuật viên** (tự cộng giờ công đang giữ, cảnh báo >8h). Ghi **BE-P3-16…20** (khoang/KTV chính cấp Job Card, công suất ca, chờ phụ tùng, loại khoang + tay nghề, bảng điều độ theo giờ) + câu hỏi 21–24. Smoke Docker: Kanban 3/25 khoang bận, tải KTV hiển thị đúng, Job Card có khối phân công "Áp dụng cho 2 hạng mục", console sạch; `tsc` + eslint pass. |
| 2026-12-04 | Gộp lại màn xếp lịch KTV (FE) | Theo phản hồi: bỏ tab *Gán xe & KTV* (trùng với Điều phối 25 khoang / Job Card) — màn **Xếp lịch KTV** (`/staff/service/dispatch`) giờ chỉ còn lịch tuần: thanh *Thêm phân công* (khoang + block + vai trò + KTV) thay cho 100 dropdown, lưới 25 khoang × 2 block hiển thị chip thợ chính/thợ phụ (× để gỡ, + để điền sẵn ô), cảnh báo mềm khi trùng người trong cùng block, đếm "N/25 khoang đã xếp người". Đổi nhãn menu/lối tắt "Phân công KTV" → "Xếp lịch KTV"; footer màn Lịch của tôi cập nhật theo. BE-P3-21 giữ nguyên. Smoke: thêm/gỡ phân công ghi localStorage đúng, nút + điền đúng khoang/block, console sạch; `tsc` + eslint pass. |
| 2026-12-04 | Quản đốc phân công + KTV xem lịch (FE) | Mô hình chốt: khoang đồng nhất → quản đốc xếp **lịch tuần** (thợ chính đổi khoang mỗi tuần; thợ phụ theo block T2–T4 / T5–T7, giữ theo xe nếu xe làm dài ngày), hằng ngày chỉ gán Job Card vào khoang. Thêm màn **Phân công KTV** (`/staff/service/dispatch`, `JOB_CARD_ASSIGN`): tab *Gán xe & KTV* (8 lệnh chưa gán đủ, gán cả xe = KTV + khoang cho task PENDING/DISPATCHED, invalidate 4 query) và tab *Lịch tuần* (25 khoang × 2 block, chọn thợ chính/thợ phụ, lưu localStorage `mekong.workshop.roster.v1`). Thêm màn **Lịch của tôi** (`/staff/service/my-schedule`, `JOB_CARD_UPDATE`): chọn KTV (lưu `mekong.workshop.myTechId`), xem khoang/vai trò theo block + đánh dấu block hôm nay, liệt kê việc thật từ `technician-tasks` link sang Job Card. Route + menu + lối tắt Dashboard. Ghi **BE-P3-21** (API roster tuần GET/PUT + mapping tài khoản ↔ KTV) + câu hỏi 25–28; bổ sung P3-16 (`bayId` optional tự chọn khoang trống), P3-18 (nhả khoang khi chờ hàng), P3-19 (khoang đồng nhất → ưu tiên tay nghề). Smoke thật: roster lưu/đọc đúng (BAY-01 B1, "HÔM NAY" đúng block thứ Sáu), 5 việc thật hiển thị, console sạch, đã xoá dữ liệu test; `tsc` + eslint pass. |
| 2026-12-04 | Mô hình lịch tuần v2: chính cả tuần + Chủ nhật 1 tổ (FE) | Theo phản hồi: thợ chính **cố định cả tuần** mỗi khoang (tuần sau mới đổi), chỉ thợ phụ đổi theo block; Chủ nhật **trực mỏng 1 tổ** (1 thợ chính + 1 thợ phụ xoay vòng), không mở 25 khoang. Màn Xếp lịch KTV thêm **Danh sách KTV** gắn nhãn Thợ chính/Thợ phụ (bấm lại để bỏ), ô *Thêm phân công* có block **Chủ nhật (trực)** (ẩn khoang), thẻ **Trực Chủ nhật**, lưới khoang đổi thành ô *Chính · cả tuần* + *Phụ* từng block. Lịch của tôi thành 4 thẻ: chính cả tuần, phụ T2–T4, phụ T5–T7 (badge hôm nay), trực Chủ nhật. Lưu `mekong.workshop.roster.v2` + `mekong.workshop.techLevels.v1` (localStorage). Cập nhật **BE-P3-21** shape v2 (`leadTechnicianId` cấp khoang, `helpers` theo block, `sunday` cấp tuần) + câu hỏi 29–30. Smoke: gắn cấp bậc, gán chính BAY-01 + phụ B1/B2 + tổ Chủ nhật ghi đúng JSON; cảnh báo mềm trùng thợ chính vẫn lưu; Lịch của tôi hiện đúng 4 thẻ cho từng KTV; console sạch, đã xoá dữ liệu test; `tsc` + eslint pass. |
| 2026-12-04 | Tách phân công chính/phụ + phân loại KTV cố định (FE) | Theo phản hồi: phân công thợ chính và thợ phụ **tách riêng**, KTV được **phân loại cố định** thợ chính / thợ phụ. Màn Xếp lịch KTV bỏ form chung (block + vai trò + KTV), thay bằng 2 thẻ form riêng: *Phân thợ chính · cả tuần* (chọn từ nhóm Thợ chính) và *Phân thợ phụ · theo block* (block + khoang + chọn từ nhóm Thợ phụ); danh sách KTV chia 3 khối Thợ chính / Thợ phụ / Chưa phân loại (chuyển nhóm 1 nút, gỡ phân loại ×, đếm số lượng); Chủ nhật chọn trực tiếp 2 dropdown, gỡ bằng nút "Gỡ khỏi tổ trực"; ô khoang ghi chú "đã có chính/đã có phụ"; nút + ở lưới điền sẵn đúng form. Smoke: phân loại 1 chính + 1 phụ, gán chính BAY-01, phụ BAY-02 B1, tổ Chủ nhật ghi đúng `roster.v2` + `techLevels.v1`; ô "đã có chính" hiển thị, + điền đúng khoang/block; console sạch, đã xoá dữ liệu test; `tsc` + eslint pass. Cập nhật mô tả FE trong BE-P3-21. |
| 2026-12-04 | Lịch của tôi → thời khóa biểu tuần (FE) | Theo mẫu TKB trường học nhưng bỏ chia sáng–chiều–tối (xưởng làm ca liền): màn `my-schedule` thành lưới 7 cột Thứ 2 → Chủ nhật, mỗi dòng một phân công thực của KTV (Khoang X · Chính cả tuần / Khoang X · Phụ T2–T4 / Phụ T5–T7 / Trực Chủ nhật), dải ô tô màu theo vai trò (brand = chính, sky = phụ, amber = trực), cột hôm nay tô đậm; ô trong ngày hiện job card hẹn trả (join `technician-tasks` × `job-cards.promisedAt` theo khoang + ngày, tối đa 2 + "+N", bấm mở Job Card). Có legend, chuyển tuần, chọn KTV; giữ danh sách "Việc đang giao cho tôi" bên dưới. Smoke: seed roster 1 chính + 1 phụ B1 + trực CN → đúng 3 dòng, đúng dải ngày; KTV chưa có lịch hiện empty state; console sạch, đã xoá dữ liệu test; `tsc` + eslint pass. |
| 2026-12-04 | Block T2–T4 / T5–CN + lịch dạng thẻ từng ngày (FE) | Theo phản hồi: đổi block thợ phụ thành **B1 = T2–T4**, **B2 = T5–CN** (Chủ nhật thuộc block 2 → bỏ tổ trực Chủ nhật riêng khỏi màn Xếp lịch, dữ liệu lên `roster.v3`). Màn **Lịch của tôi** đổi từ dải-dòng sang **bảng tuần kiểu TKB**: 7 cột ngày, trong mỗi cột là thẻ phân công — thẻ **Thợ chính** chỉ ghi khoang (giữ cả tuần, hiện đủ T2–CN), thẻ **Thợ phụ** ghi khoang + tên **thợ chính của khoang**, kèm chip job card hẹn trả trong ngày; cột hôm nay tô đậm, ô trống ghi "Nghỉ / không xếp". Cập nhật BE-P3-21 (shape v3 bỏ `sunday`, block T5–CN) + câu hỏi 25/29. Smoke: seed chính BAY-01 (7 ngày), phụ B2 BAY-02 (T5–CN có tên thợ chính B), phụ B1 BAY-03 (T2–T4) → thẻ đúng từng ngày; Xếp lịch không còn thẻ Chủ nhật, block "T5 – CN", badge hôm nay đúng B2; console sạch, đã xoá dữ liệu test; `tsc` + eslint pass. |
| 2026-12-04 | Đơn giản thẻ lịch KTV (FE) | Theo phản hồi: bỏ toàn bộ thông tin vai trò khỏi thẻ lịch (nhãn Chính/Phụ, dòng "Thợ chính · cả tuần", "Thợ chính: …", legend) vì cấp bậc sẽ theo tài khoản KTV. Thẻ giờ chỉ ghi **Khoang XX** + job card hẹn trả trong ngày; gộp trùng khoang nếu cùng ngày; styling lại thẻ trắng viền mảnh, accent trái brand, bỏ nền màu theo vai trò. Smoke: T2–T4 hiện khoang 01+03, T5–CN hiện khoang 01+02, không còn chữ chính/phụ trong lưới; console sạch, đã xoá dữ liệu test; `tsc` + eslint pass. |

| 2026-12-04 | Làm lại giao diện Lịch của tôi (FE) | Theo phản hồi "quá xấu, quá đơn giản": thêm 4 ô số liệu tuần (khoang được phân, việc chưa xong, giờ công đang giữ, ngày có lịch); đầu mỗi cột ngày có số việc; thẻ khoang đổi sang badge số khoang + mã job card + tên hạng mục + giờ hẹn + chấm trạng thái (đang làm/tạm dừng/chờ), hover đổi nền, link sang Job Card, gộp task cùng job; việc ở khoang ngoài roster gom thành thẻ riêng theo khoang (không còn thẻ "Việc khác" dấu ?); ngày xếp việc ưu tiên `promisedAt`, thiếu thì rơi về `startTime`/`createdAt` (job demo không có hẹn trả trước đây bị ẩn). Vẫn không hiện nhãn chính/phụ. Smoke: seed roster 1 chính + phụ B1/B2 cho KTV A → đúng 7 ngày / T2–T4 / T5–CN, job JC-20261201-2E2E9294 rơi vào thứ 3 ở khoang 16, đầu cột báo "1 việc", ô số liệu 3 khoang · 1 việc · 0,6h · 7/7 ngày; console sạch, đã xoá dữ liệu test; `tsc` + eslint pass. |
| 2026-12-04 | Đổi màu Lịch của tôi + bộ chọn theme (FE) | Theo phản hồi "màu quá xấu": bỏ nền đen `bg-ink` ở hàng thứ/ngày, chuyển mặc định sang theme **Sáng** (header trắng, chữ ink, hôm nay brand-600, thẻ trắng viền mảnh, bỏ chấm treo `?` ở thẻ việc khác). Thêm bộ chọn **Màu lịch (thử)** cố định góc phải dưới, chỉ hiện ở `import.meta.env.DEV`, 4 phương án: **Sáng** (trung tính), **Pastel** (thẻ tô màu pastel theo từng thứ, giống mẫu TKB), **Navy** (header xanh navy, ô nền xanh nhạt), **Tối** (board tối, thẻ slate, chữ sáng). Lựa chọn lưu `mekong.workshop.scheduleTheme.v1`. Thẻ khoang dùng token theme (viền/nền/số khoang/chip job/chữ) nên đổi theme áp cho cả bảng. Smoke: 4 theme đổi đúng class header/ô/thẻ, Pastel tô sky-50 cho thứ 3, Tối ra nền `#0e1626` + thẻ `#16213a`, lưu/đọc localStorage đúng, console sạch, đã xoá dữ liệu test; `tsc` + eslint pass. |
| 2026-12-08 | Đồng bộ FE theo hợp đồng workshop mới — Lịch hẹn (FE) | `staff-workshop.ts`: trạng thái mới `PENDING_CONFIRMATION/CONFIRMED/ARRIVED/CANCELLED/NO_SHOW`, thêm `items`/`estimatedDurationMinutes`/history; **bỏ** `updateStaffAppointmentStatus` (endpoint `PATCH /status` chết) và `serviceAdvisorId` khỏi payload tạo; thêm `checkStaffAppointmentAvailability`, `confirmStaffAppointment`, `markStaffAppointmentArrived`, `markStaffAppointmentNoShow(reason bắt buộc)`, `cancelStaffAppointment(reason?)`, `rescheduleStaffAppointment`, `getStaffAppointmentHistory`. `AppointmentsPage` viết lại: tab theo trạng thái mới, modal xác nhận/không đến (nhắc mốc ≥15 phút sau giờ hẹn)/huỷ/đổi lịch có kiểm tra khung giờ (`SLOT_FULL`, `VEHICLE_ALREADY_BOOKED`, ngoài giờ/lễ/lead time) và khoá nút gửi khi khung kín; drawer có thời lượng, hạng mục, timeline lịch sử; nút **Tiếp nhận xe** deep-link `?appointmentId=` cho mọi trạng thái chờ/đã đến. Cổng khách: `bookings.ts` kiểm tra availability trước khi tạo lịch (báo lỗi tiếng Việt thay vì 409), huỷ kèm lý do tuỳ chọn; `MyBookingsPage` nhãn **Chờ xưởng xác nhận/Đã xác nhận/Đã đến/Không đến**; `ServiceBookingPage` báo "Chờ xưởng xác nhận". `tsc` + eslint sạch 3 package. |
| 2026-12-08 | Đồng bộ FE theo hợp đồng workshop mới — Tiếp nhận xe (FE) | `staff-workshop.ts` thêm toàn bộ module receptions (check-in theo lịch hẹn, walk-in, chi tiết, lịch sử, hạng mục + chẩn đoán + huỷ hạng mục, sửa xe, bắt đầu kiểm tra, RECEIVED kèm checklist ngoại thất + xăng + km + người bàn giao + khách xác nhận, huỷ phiếu, ảnh hiện trạng ≤10 ảnh JPEG/PNG ≤5 MiB). `ReceptionPage` viết lại hoàn toàn: tra cứu theo mã lịch hẹn/SĐT/biển số, check-in idempotent (phiếu `PENDING_CONFIRMATION` bắt buộc ghi chú), tab walk-in, bàn làm việc phiếu tiếp nhận (trạng thái, sửa xe, hạng mục + chẩn đoán sửa được tới RECEIVED, ảnh, lịch sử), form RECEIVED chặn khi thiếu checklist/khách xác nhận. Xoá `reception-personnel.ts` (không còn picker nhân sự). Ghi **BE-P3-22** (thiếu API liệt kê phiếu đang mở cho staff) và **BE-P3-23** (thiếu tạo Job Card từ reception RECEIVED, walk-in không mở được Job Card) + câu hỏi 31–34. Smoke runtime chưa chạy: PostgreSQL/workshop-service chưa bật và migration 021/022 phải áp tay; `tsc` + eslint sạch. |
| 2026-12-08 | Smoke runtime thật trên Docker — Lịch hẹn + Tiếp nhận (FE) | Đã áp migration 021/022 tay, build lại image workshop-service, bật minio. API: availability/đặt lịch/xác nhận/đến/huỷ chạy đúng trên :8084; dữ liệu test dùng xe riêng `RL4BZ3CDXSMK30011` (modelCode `HILUX-REVO`) vì seed cũ vướng BE-P3-26. UI khách (`localhost:5173`): đặt lịch 3 bước có pre-check khung giờ → thẻ thành công `APT-…` PENDING; MyBookings hiện lịch + drawer; huỷ lịch chạy đúng sau 2 fix. UI staff (`localhost:5175`, vai trò Cố vấn): danh sách/tab/lọc, drawer chi tiết + timeline, huỷ lịch PENDING/CONFIRMED → 200, DB `CANCELLED`, `appointment_history.reason` đúng lý do mặc định. **Bug FE phát hiện & đã sửa:** (1) axios PATCH body `null` gửi `application/x-www-form-urlencoded` → BE 500 `HttpMediaTypeNotSupportedException`; (2) BE `AppointmentActionRequest.reason` `@NotBlank` dù body optional → 400 khi bỏ trống lý do; FE giờ luôn gửi lý do mặc định (`cancelAppointment`, `cancelStaffAppointment`). **Phát hiện BE:** BE-P3-25 (phiếu huỷ kẹt check-in), BE-P3-26 (`VEHICLE_MODELS` hardcode lệch seed), **BE-P3-27** (reason bắt buộc + mapping 415→500) + câu hỏi 37–38; CORS dev chỉ allowlist `localhost:5173–5175/8081/19006` nên chạy `127.0.0.1:5176` bị 403. 3 gate cảnh báo ở `ReceptionPage` (check-in lịch đã huỷ, huỷ hạng mục / thêm hạng mục chỉ khi CHECKING/WAITING) đã có trong code nhưng chưa smoke lại. `tsc` 3 package pass; eslint không thêm lỗi mới (các lỗi còn lại ở file ngoài phạm vi: ApprovalsPage, TestDrivePage, VehicleDetailPage, account.ts). |

| 2026-12-08 | Hoàn thiện cổng khách theo tài liệu chuẩn hoá Mục 1 (FE) | Đối chiếu spec đặt lịch + tiếp nhận (TN01–TN60). FE đã bổ sung: `RequireAuth` chặn `/customer/service-bookings` khi chưa đăng nhập (Login quay lại trang đích); `TimeSlotPicker` dừng ở 17:30 và tô xám khung không khả dụng theo kết quả availability từng khung (kèm ghi chú); `ServiceBookingPage` chọn nhanh xe từ `/vehicles/mine` và gửi `items` gói bảo dưỡng (`MAINT-<km>`, tự bỏ hạng mục nếu BE báo gói không áp dụng do BE-P3-26); `MyBookingsPage` thêm **Đổi giờ** (`PATCH /appointments/{id}/schedule`, chặn Chủ nhật) và khối **Xe đang trong xưởng** duyệt/từ chối hạng mục `PENDING_APPROVAL` (`GET /receptions/mine` + `PATCH .../approval`, từ chối bắt buộc lý do); form staff thêm chọn **Gói bảo dưỡng** (`listStaffMaintenancePackages`) và gửi `items` kèm kiểm tra availability. Ghi **BE-P3-29…38** + câu hỏi 40–49 vào `WORKSHOP_BE_TASKS_P3_2026-12-03.md` (PENDING→NO_SHOW, grace cấu hình, early/late, CHECKING↔WAITING, ≥1 hạng mục trước RECEIVED, WEBP, dedupe RECEIVED, walk-in khách mới, VIN optional + item REPAIR/DIAGNOSTIC, endpoint khung giờ theo ngày). `tsc` sạch `@mekong/ui`, customer-portal, staff-portal. Chưa smoke runtime; SQL dọn fixture cũ vẫn chờ duyệt. |
| 2026-12-08 | Smoke runtime cổng khách sau khi hoàn thiện Mục 1 (FE) | Chạy `customer-portal` dev trên `localhost:5176` (Docker portal :5173 đang serve bản build cũ) trỏ workshop-service :8084 thật. Xác nhận: `RequireAuth` redirect `/login` rồi quay lại `/customer/service-bookings` sau đăng nhập; chip "Chọn nhanh xe trong garage" lấy `/vehicles/mine` (3 xe) và tự điền VIN + biển số; khung giờ dừng ở `17:00 – 17:30`; tô xám theo availability thật — Chủ nhật 13/12 toàn bộ 19 khung bị khoá kèm lý do `OUTSIDE_BUSINESS_HOURS`, ngày 09/12 các khung 09:30–11:00 bị khoá `VEHICLE_ALREADY_BOOKED` do lịch 10:30 hiện hữu (gói 90 phút); đặt lịch 3 bước gửi `items: [MAINT-5000]` → tạo thành công `APT-20261208-56CC5786-7FFA-4A` PENDING và hiện đúng trên staff :5174; **Đổi giờ** trong MyBookings PATCH `/schedule` 11:00–11:30 → API trả `11:00` PENDING; khối **Xe đang trong xưởng** hiện 3 phiếu thật, nút Đồng ý/Từ chối chỉ ở hạng mục `PENDING_APPROVAL`, modal từ chối chặn khi thiếu lý do (không gọi API). **Bug FE phát hiện & đã sửa:** (1) nút chuyển trang khung giờ `hidden sm:flex` → mobile (<640px) không chọn được 15:30–17:30, đổi sang luôn hiện; (2) proxy dev `/api/workshop` forward `Origin` của trình duyệt → service CORS 403 mọi POST khi chạy cổng ngoài allowlist, thêm `removeHeader('origin')` vào `proxyReq` (khớp ghi chú Origin ở dòng P0-1). Fixture mới từ smoke cần đưa vào SQL dọn: appointment `6ffdc5a8-ff79-4cc1-b68f-a5527e2bfc5d` (`APT-20261208-56CC5786-7FFA-4A`, PENDING, 11:00 09/12); phần duyệt/từ chối hạng mục chưa ghi trạng thái (chỉ mở modal). `tsc` customer-portal sạch sau sửa. |
| 2026-12-08 | Đổi thẻ dịch vụ "Đồng sơn & thân vỏ" → "Kiểm tra – sửa chữa theo yêu cầu" (FE, chỉ giao diện) | Theo yêu cầu: thay thẻ thứ 4 ở bước chọn dịch vụ của trang đặt lịch khách. Khi chọn, hiện khối **Chọn hình thức** với 2 lựa chọn: **Chỉ kiểm tra** (xưởng kiểm tra, báo lỗi, báo giá; chỉ thu phí kiểm tra) và **Sửa chữa theo yêu cầu** (xưởng chỉ làm đúng hạng mục khách nêu). Ô mô tả đổi nhãn/placeholder theo hình thức ("Mô tả lỗi cần kiểm tra" / "Yêu cầu sửa chữa cụ thể"); cột tóm tắt + bước xác nhận + màn thành công thêm dòng **Hình thức**, thời lượng lấy theo hình thức; badge cạnh phí đổi thành **Phí kiểm tra** khi chọn Chỉ kiểm tra; ô yêu cầu là **bắt buộc** (`*`, chặn ở nút Tiếp tục với lỗi "Vui lòng nêu các hạng mục…") khi chọn Sửa chữa theo yêu cầu, không bắt buộc ở Chỉ kiểm tra. Payload vẫn gửi `GENERAL_REPAIR` cho cả 2 hình thức — logic/BE để sau theo yêu cầu, đã ghi **BE-P3-39** + câu hỏi 50–51. Smoke trên dev :5176: cả 2 hình thức render đúng, sang bước 2/3 đúng nhãn và dòng Hình thức, không gửi lịch mới; `tsc` customer-portal sạch. |
| 2026-12-08 | Tab "Cần nhắc" báo lịch gần trễ (FE) | Theo yêu cầu: tab **Cần nhắc** trên thanh lọc màn Lịch hẹn staff, chấm đỏ hiện số lịch cần gọi khách. Phạm vi đã chốt: chỉ lịch **trong hôm nay** ở trạng thái `PENDING_CONFIRMATION` hoặc `CONFIRMED`, tính khi còn **≤ 60 phút** tới giờ hẹn hoặc **đã qua giờ hẹn** mà chưa đến; sắp theo trạng thái/giờ như danh sách cũ. UI: banner đỏ đầu trang khi có lịch (số sắp tới giờ / đã trễ / chưa xác nhận, tối đa 3 dòng gồm chip "Còn/Trễ N phút", giờ, khách + VIN, nút gọi `tel:` và **Mở lịch**), cột Thời gian thêm dòng "Còn/Trễ N phút", badge **Chưa xác nhận** cho lịch PENDING trong ngưỡng. Đồng hồ tick mỗi 30 giây (trang không poll) và dùng `now` cho mốc NO_SHOW ≥15 phút. `Segmented` (@mekong/ui) thêm `tone: 'danger'` cho chấm đếm đỏ; số tự ẩn khi 0 để không cảnh báo giả. Thuần FE, không cần đổi BE. Smoke thật Docker :8084 + staff dev :5174: tạo tạm lịch `e4664386-28cf-4af6-9294-a9ce612939ca` (12:30 hôm nay) → banner "1 lịch cần nhắc", chip đỏ tab = 1, dòng "Còn 58 phút", bấm tab chỉ còn đúng lịch đó, bấm **Mở lịch** mở drawer, link gọi hiện `tel:0909000111`; huỷ lịch → banner mất, tab còn nhãn không chấm. Nhánh "đã trễ" và badge "Chưa xác nhận" chưa có dữ liệu để smoke (chờ lịch tự quá giờ). Fixture `e4664386-28cf-4af6-9294-a9ce612939ca` (CANCELLED) đưa vào SQL dọn cùng danh sách cũ (kèm `appointment_history` của nó, gồm CREATED + CANCELLED). `tsc` staff-portal + @mekong/ui sạch. |
| 2026-12-08 | Check-in 409 "dữ liệu vừa thay đổi" + không có chỗ mở lại phiếu (FE) | Người dùng báo check-in trên màn Tiếp nhận xe lỗi chung chung và "không có chỗ xem phiếu check-in". Truy DB + curl: lịch `APT-20261208-FDBD6521-8205-4D` (`9f830dec…`, ARRIVED) bị chặn 409 `OPEN_RECEPTION_EXISTS` vì cùng VIN `RL4BZ3CDXSMK30011` đang mở phiếu `REC-20261208-00000004` (`8603f309…`, CHECKING) của lịch khác `APT-20261208-6BEA4700-7D0B-47` (`28a155e3…`); quy tắc một VIN chỉ một phiếu mở, và FE không có đường mở lại phiếu đó (BE-P3-22 chưa có API liệt kê). Sửa FE: (1) `workshop-errors.ts` map 10 mã reception (`OPEN_RECEPTION_EXISTS`, `RECEPTION_NOT_FOUND/CLOSED/INVALID_STATE/NOT_OPEN/NOT_WAITING/ODOMETER/DIAGNOSIS_NOT_ALLOWED/HANDOVER_REQUIRED/FORBIDDEN`) thay cho câu 409 chung; (2) `ReceptionPage` thêm sổ cục bộ **"Phiếu tiếp nhận gần đây trên máy này"** (`localStorage` `mekong.workshop.recentReceptions.v1`, tối đa 8, upsert khi tạo/mở phiếu) hiển thị trạng thái live bằng `useQueries` (`['staff-reception', id]`), nút **Mở phiếu** (deep-link `?receptionId=`) và **Ẩn**; (3) footer ghi rõ BE-P3-22 và cách mở lại (check-in lại đúng lịch cũ trả phiếu idempotent). Smoke Docker :8084 + staff dev :5174 (Cố vấn Lê Thu Hà): mở deep-link phiếu `8603f309…` → phiếu REC-20261208-00000004 hiện đúng, tự vào sổ gần đây với badge **Đang kiểm tra**; check-in lại lịch `9f830dec…` → banner hiện đúng câu "Xe này đang có phiếu tiếp nhận mở…" (thay câu 409 chung); **Mở phiếu** điều hướng đúng `?receptionId=8603f309…`. `tsc` staff-portal sạch. BE nên bổ sung `receptionId`/`receptionCode` vào `details` lỗi `OPEN_RECEPTION_EXISTS` (đã ghi kèm BE-P3-22) để FE deep-link ngay. |
| 2026-12-08 | Nhãn hạng mục "Ngoài phạm vi" bị hiện nhầm "Khách từ chối" (FE) | Người dùng thắc mắc hạng mục **Ngoài phạm vi báo giá** tự hiện "KHÁCH TỪ CHỐI". Nguyên nhân: BE `ReceptionService` tự set `approvalStatus=REJECTED` + lý do cố định "Hạng mục ngoài phạm vi dịch vụ Workshop." ngay khi tạo item `OUT_OF_SCOPE` (không qua khách duyệt), còn FE map mọi `REJECTED` → "Khách từ chối". Sửa: `ReceptionPage` (staff) và `MyBookingsPage` (khách) hiển thị badge **Ngoài phạm vi** (tone neutral) cho item `OUT_OF_SCOPE`, ẩn dòng lý do duyệt hệ thống. Smoke staff :5174: item "sfsdf" giờ hiện "NGOÀI PHẠM VI", không còn dòng "Lý do duyệt"; các item kiểm tra/chẩn đoán giữ "CHỜ KHÁCH DUYỆT". `tsc` staff-portal + customer-portal sạch; cổng khách chưa smoke runtime (dev :5176 không chạy, Docker :5173 là build cũ). Khách duyệt hạng mục ở cổng khách → Lịch hẹn của tôi → khối "Xe đang trong xưởng" (chỉ chủ xe, chỉ item `PENDING_APPROVAL`). |
| 2026-12-08 | Gỡ rối khối duyệt hạng mục trong "Lịch hẹn của tôi" (FE, cổng khách) | Theo phản hồi "một đống lộn xộn rối": khối cũ hiện mọi phiếu (kể cả ĐÃ TIẾP NHẬN) với toàn bộ hạng mục thô, lẫn hạng mục đã huỷ + lý do hệ thống, nút duyệt chen giữa dữ liệu chỉ để xem. Thiết kế lại theo hướng đã chốt với người dùng (**giữ chỗ, làm gọn**): (1) mục **Cần bạn duyệt (N)** chỉ khi có hạng mục `PENDING_APPROVAL`, card riêng theo phiếu (mã phiếu + VIN), mỗi dòng chỉ hạng mục chờ duyệt với nút Đồng ý/Từ chối; (2) mục **Xe đang trong xưởng** dạng dòng thu gọn (VIN + mã phiếu + giờ + badge trạng thái + chip "N chờ duyệt"), bấm để mở hạng mục read-only, có link **Theo dõi sửa chữa**; (3) ẩn hạng mục `CANCELLED` khỏi mọi chỗ hiển thị; (4) hạng mục `OUT_OF_SCOPE` hiện "Ngoài phạm vi". Giữ nút duyệt trên phiếu RECEIVED vì BE `approveItem` chỉ chặn reception `CANCELLED`. Smoke dev :5176 trỏ workshop-service thật: mục "Cần bạn duyệt (5)" đúng 2 nhóm phiếu, dòng thu gọn 3 phiếu có chip 3/2 chờ duyệt, mở rộng hiện hạng mục + "CHỜ BẠN DUYỆT"/"NGOÀI PHẠM VI", hạng mục đã huỷ biến mất, console sạch; `tsc` customer-portal sạch. Docker :5173 đang serve build cũ nên phải chạy dev :5176 hoặc rebuild mới thấy. |
| 2026-12-08 | Tách khối tiếp nhận khỏi "Lịch hẹn của tôi" thành trang riêng **Xe trong xưởng** (FE, cổng khách) | Người dùng: khối duyệt hạng mục "không liên quan lắm" tới lịch hẹn → tách trang. Thêm route `/customer/in-workshop` (`InWorkshopPage`), mục sidebar "Xe trong xưởng" (icon Wrench) giữa "Theo dõi sửa chữa" và "Sổ bảo hành". Chuyển nguyên: `receptionsQuery` (`[my-receptions]`), mục **Cần bạn duyệt (N)** nhóm theo phiếu với Đồng ý/Từ chối, danh sách phiếu thu gọn mở rộng được (chip "N chờ duyệt", badge trạng thái, hạng mục read-only, `OUT_OF_SCOPE` → "Ngoài phạm vi", ẩn item CANCELLED), modal từ chối bắt buộc lý do, link "Theo dõi sửa chữa". `MyBookingsPage` gỡ toàn bộ code/UI tiếp nhận, chỉ còn lịch tháng + huỷ/đổi giờ. Smoke dev :5176 (workshop-service thật): `/customer/appointments` không còn khối tiếp nhận/nút duyệt, lịch tháng 12/2026 vẫn chạy; tạo item DIAGNOSTIC "Kiểm tra hệ thống treo (smoke)" từ staff :5175 → trang mới hiện "Cần bạn duyệt (1)" + chip "1 chờ duyệt", bấm Đồng ý → DB `ACCEPTED`, mục duyệt và chip biến mất; tạo item thứ hai → mở modal từ chối, bấm Từ chối khi chưa nhập lý do báo "Cần ghi lý do từ chối…", nhập lý do → DB `REJECTED` đúng lý do, modal đóng, mục duyệt ẩn; mở rộng dòng phiếu hiện hạng mục kèm "Ngoài phạm vi"; console sạch; `tsc` customer-portal sạch. Docker :5173 vẫn là build cũ, xem bằng dev :5176 hoặc rebuild. Fixture smoke (item ACCEPTED/REJECTED dưới REC-20261208-00000004) sẽ dọn chung với đợt cleanup phiếu ngày 08/12. |
| 2026-12-08 | Tách tài liệu BE ngày 2026-12-08 sang file riêng | Theo yêu cầu người dùng ("tài liệu md hôm nay cho BE tách ra một file mới, không ghi vào file cũ"): toàn bộ nội dung BE phát sinh hôm nay (BE-P3-22…39 + câu hỏi 31–51 + ghi chú FE ngày 08/12) chuyển sang `WORKSHOP_BE_TASKS_2026-12-08.md`; `WORKSHOP_BE_TASKS_P3_2026-12-03.md` trả về đúng bản đã commit (BE-P3-01…21, câu 1–30), không còn chứa nội dung 08/12. Giữ nguyên mã BE-P3-xx và số câu hỏi để tham chiếu không lệch. |
| 2026-12-09 | Đối chiếu BE workshop với tài liệu 08/12 | Rà code HEAD `b40e31e`: **12 mục đạt** (BE-P3-22, 23, 25, 26, 27, 28, 29, 31, 32, 33, 34, 38), **một phần** 30 (ngưỡng NO_SHOW cấu hình được nhưng chưa trả DTO) và 35 (guard code đủ nhưng unique index 026 chưa áp), **chưa đạt** 24, 36, 37, 39. Ghi tại [WORKSHOP_BE_TASKS_2026-12-09.md](WORKSHOP_BE_TASKS_2026-12-09.md) kèm câu hỏi 52–60. Runtime chưa nghiệm thu: image workshop build 08/12 08:46, DB thiếu migration 026/027; đã diễn tập ROLLBACK dedupe 13 Job Card mở trùng VIN + áp 026/027 (đủ cột/index, hoàn nguyên sạch, DB không đổi). SQL dedupe in nguyên văn, chờ người dùng duyệt trước khi chạy thật. **Đã chạy thật cùng ngày:** dọn 13 Job Card (`UPDATE 13`, card mở 24→11), áp 026+027 COMMIT thành công, rebuild image workshop-service healthy (12.3s startup), smoke 200 các endpoint 22/28/38, 415 mapping đúng, `RECEPTION_NOT_RECEIVED` 409, waiting 200→409 lần hai, `RECEPTION_ITEM_REQUIRED` 422 không ghi dở. Chi tiết mục 7 của tài liệu 09/12. |
| 2026-12-09 | Nhắc khách lịch hẹn: đề nghị BE + dấu "Đã nhắc" tạm trên FE | Người dùng: "sau khi đã điện nhắc khách thì giờ làm gì để tránh nhầm lại với mấy cần nhắc khác" → chốt "Ghi BE + tạm FE". **BE**: thêm mục 8 / **BE-P3-40** vào `WORKSHOP_BE_TASKS_2026-12-09.md`: bảng `appointment_reminders` (channel/result/note/reminded_by/at), `POST /appointments/{id}/remind` (SERVICE_ADVISOR/FOREMAN_QC, event `REMINDED`), DTO trả `lastRemindedAt/By/Result`, `reminderCount`, cờ `reminderDue`; banner loại lịch đã nhắc trong N phút (mặc định 60) hoặc sau lần đổi giờ, chống nhắc trùng bằng 409 `REMINDER_RECENT`. **FE tạm**: file mới `appointment-reminders.ts` (store `localStorage` `staff-appointment-reminders`, prune 3 ngày, mark gắn `appointmentDate` để đổi giờ là hết hiệu lực, nghe `storage` giữa tab); `AppointmentsPage` thêm nút **Đã nhắc** ở banner và drawer, chip "Đã nhắc HH:mm · người nhắc" ở cột Thời gian + dòng "Nhắc khách" trong drawer, nút **Bỏ đánh dấu nhắc**, lịch đã đánh dấu bị loại khỏi banner/tab "Cần nhắc" (thêm `reminderMarks` vào deps của `visible`/`reminderRows`). `npm run type-check --workspace @mekong/staff-portal` sạch. Smoke UI mới xác nhận nút hiện và click chạy; chưa xác nhận được banner/chip sau click vì dev server bị dừng giữa lượt — cần chạy lại dev :5174 và kiểm tra thủ công (banner biến mất, chip "Đã nhắc", bấm "Bỏ đánh dấu" hiện lại). Hạn chế: dấu lưu theo trình duyệt, không đồng bộ giữa máy/cố vấn. |
| 2026-12-09 | Giữ hình thức "Chỉ kiểm tra"/"Sửa chữa theo yêu cầu" + bộ lọc dịch vụ cho cố vấn | Người dùng báo đặt lịch "Chỉ kiểm tra" nhưng staff hiện "Sửa chữa chung". Truy code: form khách chỉ dùng `requestMode` trong UI rồi gửi `serviceType='GENERAL_REPAIR'` cho cả hai hình thức (`ServiceBookingPage.tsx:64/80/237`); BE chỉ nhận 3 mã (`AppointmentService.java:586`) và không có trường hình thức (BE-P3-39 chưa đáp ứng); staff map GENERAL_REPAIR → "Sửa chữa chung". **FE tạm (không sửa BE):** form khách ghi tiền tố `[Chỉ kiểm tra]`/`[Sửa chữa theo yêu cầu]` vào `note` — trùng heuristic sẵn có `ReceptionService.isInspectionRequest` (`ReceptionService.java:1014-1020`, không phân biệt hoa/thường) nên check-in vẫn tự sinh item `CUSTOMER_INSPECTION`; staff `AppointmentsPage` đọc tiền tố (hoa/thường đều được), hiện đúng nhãn ở cột Dịch vụ/drawer, ẩn tiền tố khỏi khung ghi chú, thêm **bộ lọc dịch vụ** (Tất cả / Bảo dưỡng định kỳ / Sửa chữa chung / Chỉ kiểm tra / Sửa chữa theo yêu cầu / Xử lý triệu hồi) và reset trong "Bỏ lọc"; ô tìm kiếm đã gồm `note`. Ghi chi tiết + câu hỏi 61 (backfill từ note khi BE thêm field) vào mục 9 của `WORKSHOP_BE_TASKS_2026-12-09.md`. `tsc` staff + customer sạch; lint staff không thêm lỗi (customer còn 1 lỗi cũ `PartOrderModal.tsx`). **Chưa smoke runtime** luồng đặt lịch→check-in; chưa commit. |
| 2026-12-09 | Gộp bộ lọc thành một thanh gọn cho các trang danh sách staff (FE) | Người dùng: "ở những mục menu khác cũng thêm bộ lọc nhưng cần gọn và đẹp, bên Lịch hẹn cho lịch với bộ lọc gộp vô, 2 thanh nhìn xấu quá". Thêm component dùng chung `shared/components/filter-bar.tsx` (`FilterBar` một khung viền nhẹ, `min-h-14`, tự xuống dòng; kèm `FilterBarTrailing`, `FilterClearButton` để dùng sau). Áp cho: **Lịch hẹn** (một FilterBar: hàng 1 tìm kiếm + lọc dịch vụ + ô ngày + "Bỏ lọc", hàng 2 phân cách `border-t` chứa Segmented trạng thái — thay 2 thanh rời; ô ngày bọc `div w-40` vì `cn()` ở `@mekong/ui` chỉ nối chuỗi, không tailwind-merge nên `w-full` nền của `Input` không bị `w-40` ghi đè); **Lệnh sửa chữa** (thêm lọc Dịch vụ + Cố vấn lấy option động từ dữ liệu, tìm số lệnh/VIN/cố vấn, kèm nhãn tiếng Việt cho `serviceType`); **Báo giá** (thêm khoảng ngày theo `createdAt`); **Hồ sơ bảo hành** (thêm khoảng ngày theo `claimDate`); **Việc của tôi** (thêm tìm theo tên hạng mục/KTV/khoang/số lệnh/VIN, tra Job Card qua `jobById`); **Bảo dưỡng mốc km** (gộp tìm kiếm + tab vào thanh, ô tìm đổi placeholder theo tab, tìm được cả gói theo tên/mã/mốc km). Giữ nguyên toolbar trong Card của **Chiến dịch triệu hồi** (đã là một hàng sẵn); **Tiếp nhận xe** là form tra cứu, **QC/Bàn giao** chọn từ Job Card nên không thêm lọc danh sách. Kiểm: `npm run type-check --workspace @mekong/staff-portal` sạch; `npm run lint` 0 error, còn đúng 8 warning `react-hooks/exhaustive-deps` kiểu cũ ở Kanban/Maintenance/Recall/Tasks/Warranty (không phát sinh lỗi mới). **Chưa smoke UI** (dev server không chạy; lần trước bị dừng giữa lượt kiểm) — cần mở :5174 xem lại bố cục thanh lọc; chưa commit. |
| 2026-12-09 | Hiện yêu cầu khách viết ngay trên danh sách Lịch hẹn | Người dùng: đặt "Sửa chữa theo yêu cầu" nhưng staff "không thấy yêu cầu khách viết". Nguyên nhân: `note` khách gửi vẫn về DTO (`StaffAppointment.note`) nhưng bảng lịch hẹn không hiển thị, chỉ drawer mới có khối chú thích không nhãn. Sửa `AppointmentsPage`: cột Dịch vụ đổi thành **"Dịch vụ · Yêu cầu khách"**, dưới nhãn dịch vụ hiện nội dung khách ghi (đã bỏ tiền tố `[Chỉ kiểm tra]`/`[Sửa chữa theo yêu cầu]`), tối đa 2 dòng + tooltip đầy đủ; drawer đổi khối không nhãn thành **"Yêu cầu của khách"**, khi trống hiện "Khách không ghi chú thêm.". Chưa chạy test/lint theo yêu cầu người dùng; chưa commit. |
| 2026-12-09 | Phủ hết API workshop-service còn thiếu trên staff portal (FE) | Người dùng: "bây giờ bên BE có gì mà bên FE tôi chưa thể hiện thì làm hết cho tôi". Rà toàn bộ controller workshop-service so với `staff-workshop.ts`, bổ sung api-client: `listStaffReceptions` (GET `/receptions`), `returnStaffReceptionToWaiting` (POST `/{id}/waiting`), `createStaffJobCardFromReception` (POST `/job-cards/from-reception/{id}`), `updateStaffJobCard` (PATCH `/job-cards/{id}`), `cancelStaffJobCard`, `listStaffJobCardChangeLogs`, `updateStaffJobCardTask`/`cancelStaffJobCardTask`, `listStaffJobCardBackorders`, `listStaffCsat`, `createStaffMaintenancePackage` (POST), `checkStaffRecallByVin` (GET `/recalls/check/{vin}`), `checkStaffAppointmentDayAvailability` (POST `/appointments/availability/day`), `getStaffDashboardSummary` (GET `/dashboard/summary`); mở rộng `StaffJobTask` thêm `operationCode`/`notes`. UI: **ReceptionPage** thay danh sách "gần đây" localStorage bằng danh sách máy chủ có lọc trạng thái/ngày/VIN + phân trang, thêm "Trả về chờ khoang" (CHECKING→WAITING) và "Mở lệnh sửa chữa" (RECEIVED→Job Card, 409 `OPEN_JOB_CARD_EXISTS` mở lệnh đang mở); **JobCardDetailPage** thêm sửa tiếp nhận (km/nhiên liệu/triệu chứng), huỷ lệnh, nhật ký thay đổi, sửa/huỷ hạng mục (lý do bắt buộc khi huỷ), card phụ tùng chờ về, điểm CSAT (chỉ cố vấn/quản đốc); **MaintenancePage** tạo gói bảo dưỡng; **RecallCampaignsPage** tra VIN theo chiến dịch; **DashboardPage** card "Hiệu quả dịch vụ" (doanh thu, CSAT trung bình, tổng lệnh) cho cố vấn/quản đốc; **AppointmentsPage** gợi ý khung giờ còn trống cả ngày khi đặt lịch. Sửa copy JobCardsPage hết nói BE thiếu API. Không làm (có lý do): gán cố vấn/quản đốc cho Job Card (PATCH `/{id}/assignment`) vì BE chưa có API danh sách cố vấn/quản đốc (`/technicians` chỉ trả TECHNICIAN); duyệt hạng mục tiếp nhận và duyệt hạng mục Job Card là quyền CUSTOMER; tạo backorder ở module Parts. Theo yêu cầu người dùng **không chạy test/lint/type-check**; chưa smoke UI; chưa commit. |
| 2026-12-09 | Thêm "Hình thức" Chỉ kiểm tra / Sửa chữa theo yêu cầu vào đặt lịch staff + test thật đặt lịch và khách vãng lai | Người dùng: "chỗ đặt lịch bên staff chưa có kiểm tra và sửa theo yêu cầu, test giúp tôi phần đặt lịch bên staff, và phần tiếp nhận khách vãng lai". Sửa `AppointmentsPage`: khi dịch vụ = Sửa chữa chung hiện thêm trường **Hình thức** (Chỉ kiểm tra / Sửa chữa theo yêu cầu); ghi tiền tố `[Chỉ kiểm tra]`/`[Sửa chữa theo yêu cầu]` vào `note` đúng heuristic BE-P3-39 và `ReceptionService.isInspectionRequest`; chọn "Sửa chữa theo yêu cầu" thì bắt buộc nhập hạng mục (nút Đặt lịch tắt + báo lỗi), nhãn đổi thành "Hạng mục khách yêu cầu". **Test thật** trên dev server 5175 + workshop-service container (Basic `service.advisor`): đặt lịch VIN `RL4BZ3CDX00000006`, 17:00 10/12, hình thức Sửa chữa theo yêu cầu, note `P1-TEST 09/12 thay má phanh trước` → tạo `APT-20261209-97DF3873-1FAF-45`, bảng và drawer hiện đúng "Sửa chữa theo yêu cầu" + yêu cầu khách; đã huỷ qua UI (ĐÃ HUỶ, slot giải phóng). Khách vãng lai: submit VIN có Job Card mở `RL4BZ3CDX00000006` bị chặn đúng 409 `OPEN_RECEPTION_EXISTS` (hiện câu tiếng Việt); chuyển VIN trống `RL4BZ3CDX00000003`/51A-TEST03, KH `aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa`, tên `Test P1 Walkin`, note `P1-TEST 09/12 khách vãng lai kiểm tra gầm` → tạo `REC-20261209-00000006` loại WALK_IN, trạng thái Đang kiểm tra; bấm **Trả về chờ khoang** → CHỜ KHOANG; huỷ phiếu kèm lý do `P1-TEST cleanup` → CANCELLED. Dữ liệu test còn lại 1 lịch hẹn ĐÃ HUỶ và 1 phiếu CANCELLED có marker P1-TEST (không xoá dòng vì cần duyệt SQL riêng). Dev server đã dừng sau test; chưa commit. |
| 2026-12-09 | Tách "Sửa chữa chung" khỏi "Kiểm tra – sửa chữa theo yêu cầu" trong đặt lịch staff (FE) | Người dùng: "sửa chữa chung và 2 cái kia là khác nhau mà". Dòng tiến độ phía trên dùng mô hình 2 lựa chọn (dịch vụ = Sửa chữa chung mới hiện Hình thức) → sai vì gộp. Sửa `AppointmentsPage` theo đúng 4 lựa chọn của cổng khách (`ServiceChoice`): Bảo dưỡng định kỳ / **Sửa chữa chung** / **Kiểm tra – sửa chữa theo yêu cầu** / Triệu hồi. Chỉ "Kiểm tra – sửa chữa theo yêu cầu" mới hiện trường **Hình thức** (Chỉ kiểm tra / Sửa chữa theo yêu cầu) và ghi tiền tố vào `note`; chọn "Sửa chữa theo yêu cầu" bắt buộc nhập hạng mục; "Sửa chữa chung" ghi `note` trơn, `serviceType=GENERAL_REPAIR`. `tsc --noEmit` staff PASS. **Chưa smoke lại UI** bản sửa (phiên test bị dừng giữa chừng); bằng chứng đặt lịch/vãng lai phía trên thuộc bản trước khi sửa. |
| 2026-12-09 | Định hướng phục vụ khách hoàn toàn mới (chưa có hồ sơ) — ghi BE | Người dùng: "cả 2 đều thuộc kiểu không có tài khoản thì quản lý, báo giá thế nào" → "ghi hướng giải quyết cho khách hoàn toàn mới cho BE". Đối chiếu code: lịch hẹn bắt buộc `customerId` + VIN đã thuộc khách; walk-in bắt buộc `customerId` ("Cần chọn khách hàng đã có tài khoản") nhưng cho VIN mới; không có API tra khách theo SĐT; duyệt báo giá tại quầy đã có sẵn cho advisor. Thêm **mục 10** vào [WORKSHOP_BE_TASKS_2026-12-09.md](WORKSHOP_BE_TASKS_2026-12-09.md): BE-P3-41 tạo khách tại quầy, 42 tra khách theo SĐT/tên, 43 walk-in nhận khách mới (1 hay 2 bước), 44 audit duyệt tại quầy, 45 link SMS/Zalo (sau) + câu hỏi 62–66. FE chưa sửa, chờ BE chốt contract. |
| 2026-12-09 | Gom việc BE cho đặt lịch + tiếp nhận (customer & staff) vào file riêng | Người dùng: "tóm lại phần tiếp nhận và đặt xe của cả customer và staff hiện tại cần BE làm gì viết hết vào file mới". Tạo [WORKSHOP_BE_TASKS_BOOKING_RECEPTION_2026-12-09.md](WORKSHOP_BE_TASKS_BOOKING_RECEPTION_2026-12-09.md) chỉ gồm việc còn thiếu: nền khách mới (BE-P3-41 tạo khách quầy, 42 tra khách, 43 walk-in khách mới), đặt lịch (39 `requestMode`, 46 đặt lịch cho xe chưa có hồ sơ, 37 item REPAIR/DIAGNOSTIC chờ chốt, 30 ngưỡng giờ trong DTO), tiếp nhận dùng chung 43/39; câu hỏi 67–70. Mục 10 file 09/12 giữ nguyên, trỏ chéo. |
| 2026-12-09 | Đóng việc FE còn lại + chốt hướng BE cho đặt lịch/tiếp nhận | Người dùng: "bên tôi nếu làm rồi thì bỏ ra còn chưa làm thì hãy làm, còn bên BE cần chốt, cứ chốt cách tốt nhất thực tế nhất vào tài liệu đó". **FE (sửa xong, `npx tsc --noEmit` staff-portal sạch):** `ReceptionPage` thêm banner 409 `OPEN_RECEPTION_EXISTS` có nút **Mở phiếu đang có** (kèm mã phiếu) và **Tới Job Card đang mở** khi `details.jobCardId`; bỏ nhánh phiếu `CANCELLED` khi check-in (điều hướng theo `response.id`); thêm tiêu chí tra cứu **Số VIN** (tự viết hoa, 17 ký tự) với `vin?` trong `StaffReceptionLookupParams`; cho phép `image/webp` khi tải ảnh hiện trạng. Giữ lý do bắt buộc khi huỷ phiếu tại quầy. **Tài liệu:** mục 4 file 09/12 chuyển thành "đã xong / chờ BE"; mục 5 (52–60) và câu 62–66 thành bảng quyết định (DTO ngưỡng phút; PENDING_APPROVAL vẫn tạo task; dedupe chạy tay + 026 guard; làm cả 41+42, walk-in hướng B; `reopenedFromReceptionCode`; `requestMode` + phí `INSPECTION_FEE` theo model; sửa tiếp trong cùng Job Card, chặn ngoài danh sách ở bước báo giá; chưa thêm bayId/technicianId; không mở thêm CORS; khách tạo ở identity-service; SĐT trùng idempotent 200; đăng ký portal gắn cùng customerId; chặn COUNTER khi SENT + có portal). File booking/reception: chốt tương tự 67–70, BE-P3-37 REPAIR/DIAGNOSTIC, VIN vẫn bắt buộc, BE-P3-30 tên field/đơn vị phút. Chưa chạy test/lint, chưa smoke UI, chưa commit. |
| 2026-12-09 | Fix lỗi FE thuộc mình theo audit DevOps (`Mekong_Auto_3S_Docker_To_Live_Web_Full_Audit.md`) | Người dùng: "devop ghi lỗi của từng người, tìm phần thuộc về tôi và fix". **ENV-FE-03**: thêm `setWorkshopAccessToken()` + request interceptor gắn `Authorization: Bearer` vào `workshopHttp` (`packages/api-client/src/http-client.ts`), `AuthProvider` gắn token đồng bộ ngay khi restore/signIn và xoá khi signOut/signOutAll (tránh request trang con chạy trước interceptor) — hết 401 trang Gara/Đặt lịch/Bảo hành/Theo dõi sửa chữa trên domain thật; token `demo*` bị bỏ qua để dev proxy Basic vẫn chạy. **ENV-FE-01**: `packages/config/src/env.ts` đổi sang truy cập tĩnh `import.meta.env.VITE_*` (bỏ `read()` động) để `vite build` thay biến đúng, không rơi về `localhost`; shim trong `devops/docker/frontend.server.Dockerfile` tự bỏ qua. **ENV-FE-04 (phần của mình)**: bỏ cổng nội bộ khỏi text UI — `customer-portal/src/services/parts.ts` (2 chỗ), `VehicleDetailPage.tsx` (gợi ý phụ tùng), `staff-portal/src/pages/LoginPage.tsx` (API Gateway :8080). Không đụng `parts-api.ts`/tab kho staff (ENV-FE-02, phần của `ngocthai254`) và 3 trang parts staff trong ENV-FE-04. `npx tsc --noEmit` customer-portal + staff-portal sạch; chưa chạy test/build Docker, chưa commit. |
| 2026-12-09 | Tài liệu tổng hợp luồng đặt lịch → tiếp nhận → Job Card | Người dùng: "viết tài liệu mô tả toàn bộ phần của tôi và workshop hiện tại từ đặt lịch tới tiếp nhận xe, và hướng làm phần jobcard". Tạo [WORKSHOP_FLOW_BOOKING_TO_JOBCARD_2026-12-09.md](WORKSHOP_FLOW_BOOKING_TO_JOBCARD_2026-12-09.md): phạm vi sở hữu (cổng khách + staff service + packages, loại trừ parts/BE/mobile), bản đồ route–quyền, luồng 4 lựa chọn đặt lịch + tiền tố note, tiếp nhận (check-in idempotent, walk-in, tra cứu VIN, 409 `OPEN_RECEPTION_EXISTS`/`OPEN_JOB_CARD_EXISTS`, trạng thái phiếu/hạng mục/chẩn đoán, ảnh WEBP, nhận xe), chuỗi trạng thái Job Card + báo giá 2 bước, bảng đã chốt (BE-P3-30/37/39/41/42/43/46) và còn chờ (BE-P3-06/08/21, API nhân sự, Finance, realtime); kế hoạch Job Card 6 phase JC-1..JC-6 kèm điều kiện nghiệm thu. Chỉ đọc code, không sửa source; không chạy test/build; chưa commit. |
| 2026-12-09 | Viết lại tài liệu luồng đặt lịch → tiếp nhận → Job Card theo yêu cầu | Người dùng: "thứ tôi cần là tài liệu mô tả đặt lịch, tiếp nhận, tạo job card, và cho biết từ tiếp nhận xe, cố vấn ghi nhận chẩn đoán rồi làm gì nữa". Viết lại [WORKSHOP_FLOW_BOOKING_TO_JOBCARD_2026-12-09.md](WORKSHOP_FLOW_BOOKING_TO_JOBCARD_2026-12-09.md): luồng tổng quát; đặt lịch khách (`PENDING_CONFIRMATION`) vs staff (`CONFIRMED`), 4 lựa chọn dịch vụ + tiền tố note; tiếp nhận (2 nguồn, trạng thái phiếu, hạng mục + chẩn đoán từng dòng, ảnh, điều kiện chốt RECEIVED theo `ReceptionService` dòng 613-643, khách duyệt hạng mục); tạo Job Card (3 đường, mapping hạng mục→task, approval, dữ liệu copy, chuỗi trạng thái, quyền vai trò). Mục 4 trả lời trực tiếp 11 bước sau chẩn đoán: chốt hạng mục → khách duyệt → RECEIVED → mở Job Card → lập/gửi báo giá → khách duyệt (giữ phụ tùng) → **ghi nhận CUSTOMER_APPROVED** → phân công + IN_PROGRESS (xuất phụ tùng) → thi công → QC → checkout `PAYMENT_PENDING` → bàn giao `COMPLETED` → `CLOSED`. Phát hiện mới: **không có FE/BE nào chuyển Job Card `QUOTED→CUSTOMER_APPROVED`** nên quản đốc kẹt ở Kanban (đề xuất BE tự chuyển khi quotation APPROVED, fallback nút FE); ảnh phiếu không sang Job Card (`intakeImages="[]"`); ghi chú chẩn đoán bị bỏ khi hạng mục có mô tả; khách duyệt muộn không cập nhật task. Chỉ đọc code; không chạy test/build; chưa commit. |
