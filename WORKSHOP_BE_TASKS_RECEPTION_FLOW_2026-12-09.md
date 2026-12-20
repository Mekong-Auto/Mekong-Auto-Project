# Workshop BE — Luồng cố vấn sau tiếp nhận → bàn giao xưởng (2026-12-09)

Phạm vi: **từ lúc phiếu tiếp nhận `RECEIVED` → mở Job Card → kiểm tra → báo giá → khách duyệt → bàn giao quản đốc**. Base path `/api/v1/services`. Chỉ liệt kê việc BE còn thiếu; phần FE đang tự xử lý tạm được ghi rõ ở mục 7 để BE thay thế dần.

Tài liệu liên quan:
- Đặt lịch & tiếp nhận: [WORKSHOP_BE_TASKS_BOOKING_RECEPTION_2026-12-09.md](WORKSHOP_BE_TASKS_BOOKING_RECEPTION_2026-12-09.md) (BE-P3-39/41/42/46…).
- Luồng đặt lịch đầy đủ + điểm thiếu: [WORKSHOP_FLOW_BOOKING_TO_JOBCARD_2026-12-09.md](WORKSHOP_FLOW_BOOKING_TO_JOBCARD_2026-12-09.md).

Đánh số tiếp nối: **BE-P3-47 → BE-P3-55**.

---

## 0. Bối cảnh

Cố vấn cần chốt 3 thứ ngay sau khi nhận xe: **hình thức xử lý** (khách muốn gì), **giờ hẹn trả**, và **thông tin bàn giao xưởng** (chìa khóa, dặn dò), rồi mở đúng việc cho xưởng. Hiện BE chỉ có:

- `job_cards.promised_at` **đã có** ở DB/entity/DTO (`JobCardResponse.promisedAt`, `JobCard.java:80-82`, `04_workshop.sql:37`) nhưng **chưa có request nào ghi được** → luôn `NULL`.
- Chưa có trường hình thức xử lý chính thức trên Job Card (chỉ có `serviceType` và heuristic tiền tố `note`).
- Chưa có trạng thái `INSPECTING`; task kiểm tra phải "ẩn" trong `INTAKE`.
- KTV không tạo/sửa được task, nên kết quả kiểm tra chưa có chỗ ghi chuẩn.
- Khách duyệt báo giá xong Job Card **không tự chuyển** `QUOTED → CUSTOMER_APPROVED`.

---

## 1. Ba làn xử lý (FE đang dùng) và map 4 loại đặt lịch

| Loại đặt lịch | `serviceType` | Làn FE | Hành vi |
|---|---|---|---|
| Bảo dưỡng định kỳ | `PERIODIC_MAINTENANCE` | `FAST_LANE` | Đã rõ gói + giá → chốt hạng mục, báo giá ngay |
| Sửa chữa chung (đã rõ việc) | `GENERAL_REPAIR` | `FAST_LANE` | Báo giá ngay theo hạng mục khách chỉ định |
| Kiểm tra – sửa chữa theo yêu cầu | `GENERAL_REPAIR` + hình thức | `INSPECT_FIRST` | Xưởng kiểm tra trước, cố vấn báo giá theo kết quả |
| Triệu hồi / Bảo hành | `RECALL` / `RECALL_SERVICE` | `VERIFY_FIRST` | Đối chiếu VIN/chiến dịch, KTV xác nhận lỗi rồi báo giá 0đ/theo bảo hành |

Cố vấn được **đổi làn tại bước bàn giao** (dropdown hình thức). BE chỉ cần lưu hình thức; việc suy ra làn giữ ở FE.

---

## 2. Việc BE cần làm

### BE-P3-47 — `requestMode` chính thức, mở rộng 3 giá trị + lưu trên Job Card

Hiện BE-P3-39 mới có `INSPECTION | REPAIR_ON_REQUEST` cho đặt lịch. Thực tế cần 3 giá trị để phân biệt "chỉ kiểm tra" với "kiểm tra rồi sửa":

- `INSPECTION` — chỉ kiểm tra, báo phí kiểm tra, không sửa (map FE `INSPECT_ONLY`).
- `INSPECTION_WITH_REPAIR` — kiểm tra rồi báo giá sửa (map FE `INSPECT_THEN_REPAIR`), mặc định của "Kiểm tra – sửa chữa theo yêu cầu".
- `REPAIR_ON_REQUEST` — phạm vi + giá đã rõ (map FE `REPAIR_ON_REQUEST`).

Yêu cầu:
- Thêm cột `job_cards.request_mode VARCHAR(24) NULL` + CHECK các giá trị trên (xem migration mục 4).
- Nhận `requestMode` ở:
  - `POST /job-cards/from-reception/{receptionId}` (body `JobCardFromReceptionRequest`).
  - `PATCH /job-cards/{id}` (`JobCardUpdateRequest`) — cho phép đổi hình thức tại bước bàn giao.
- Nếu phiếu/lịch đã có `appointment.requestMode` (BE-P3-39) thì Job Card kế thừa khi tạo; request gửi lên được quyền ghi đè.
- Trả `requestMode` trong `JobCardResponse` và trong danh sách Job Card.
- Validate: thiếu → `NULL` (không chặn); sai giá trị → `400 INVALID_REQUEST_MODE`.
- Task sinh từ hạng mục tiếp nhận vẫn theo `serviceType`/`itemType` như hiện tại; **không** đổi mapping vì `requestMode`.

> Vì sao tách `INSPECTION` và `INSPECTION_WITH_REPAIR`: cùng cần kiểm tra, nhưng "chỉ kiểm tra" trả xe sau báo cáo, còn "kiểm tra rồi sửa" mới sinh báo giá sửa. FE hiển thị/khóa nút báo giá khác nhau.

### BE-P3-48 — Ghi được `promisedAt` (đã có field, chỉ thiếu request)

- Thêm `promisedAt` (ISO-8601 có offset, map `LocalDateTime` giờ VN) vào:
  - `JobCardFromReceptionRequest` (+ `from-appointment`).
  - `JobCardUpdateRequest`.
- `JobCardService` set `jobCard.setPromisedAt(...)` khi tạo/sửa; validate **không ở quá khứ** (`422 PROMISED_AT_IN_PAST`), cho phép `NULL` để xóa.
- Không cần migration — `promised_at` đã có (`04_workshop.sql:37`).
- `JobCardResponse.promisedAt` đã trả sẵn (`JobCardResponse.java:25`).

### BE-P3-49 — Lưu ghi chú bàn giao + đã nhận chìa khóa

Thêm 2 cột trên `job_cards` (hoặc bảng `job_card_handoffs` nếu muốn audit nhiều lần):
- `advisor_handoff_note TEXT NULL` (≤2000 ký tự).
- `keys_received BOOLEAN NOT NULL DEFAULT FALSE`.

Nhận ở `from-reception`, `from-appointment`, `PATCH /job-cards/{id}`; trả trong `JobCardResponse`. Ghi `job_card_change_logs` khi thay đổi.

### BE-P3-50 — Trạng thái `INSPECTING` + transition

Thêm trạng thái thật thay cho bước kiểm tra ảo của FE:

```
INTAKE → INSPECTING → QUOTED → CUSTOMER_APPROVED → IN_PROGRESS → QC_PENDING → QC_PASSED → PAYMENT_PENDING → COMPLETED → CLOSED
```

- `JobCardService.validateTransition` (`JobCardService.java:886-900`) thêm cạnh `INTAKE → INSPECTING`, `INSPECTING → QUOTED`, và **`QUOTED → INSPECTING`** (mở lại khi khách từ chối/duyệt một phần để kiểm tra/khảo sát lại — hiện thiếu).
- Migration cập nhật `job_cards_status_check` (xem mục 4).
- Vào `INSPECTING` tự động khi tạo task `DIAGNOSIS` đầu tiên? **Đề xuất**: để FE gọi `PATCH /status?status=INSPECTING` tường minh sau khi tạo task kiểm tra, tránh BE tự đổi ngoài ý muốn. Chấp nhận cả hai nếu team thống nhất.
- `JobTaskService.ensureTaskMutationAllowed` (`JobTaskService.java:539-554`) thêm `INSPECTING` vào `EDITABLE_JOB_CARD_STATUSES` để sửa/ghi kết quả trong lúc kiểm tra.
- Kanban FE đã có cột hiển thị `INSPECTING`; khi BE trả trạng thái thật, FE bỏ suy luận ảo.

### BE-P3-51 — KTV/quản đốc ghi kết quả kiểm tra

Hiện `TECHNICIAN` không tạo/sửa task (`SecurityConfig.java:164`, BE-P3-06). Cần một trong hai (đề xuất cách A):

- **A. Cho TECHNICIAN cập nhật `notes` của task được giao**: mở `PATCH /job-cards/{id}/tasks/{taskId}` cho `TECHNICIAN` nhưng **chỉ** khi task `technicianId = actor` và chỉ nhận `notes` + `status` (không đổi tên/giờ/giá). `JobTaskService.authorizeTaskUpdate` kiểm tra ownership.
- **B. Endpoint riêng** `POST /job-cards/{id}/tasks/{taskId}/findings` body `{ "notes": "..." }` cho `TECHNICIAN`/`FOREMAN_QC`, cập nhật `job_tasks.notes` + ghi change log.

Kết quả kiểm tra hiện FE đang đọc/ghi vào `notes` của task `taskType = DIAGNOSIS`. Khi có endpoint chuẩn, FE chuyển sang dùng, không đổi cấu trúc dữ liệu.

### BE-P3-52 — Khách duyệt báo giá → tự chuyển Job Card; và mở khóa khi bị từ chối

- Khi quotation chuyển `APPROVED` hoặc `PARTIALLY_APPROVED` (`ServiceQuotationService.approve`, dòng ~189): nếu Job Card đang `QUOTED` thì set `CUSTOMER_APPROVED` **trong cùng transaction**, ghi `job_card_status_history` (`changed_by = "CUSTOMER"`).
- Khi quotation `REJECTED` (`ServiceQuotationService` dòng ~344): nếu Job Card `QUOTED` → **cho phép mở lại** `INSPECTING`/`INTAKE` để sửa hạng mục và báo giá lại (liên quan BE-P3-50). Hiện `QUOTED` khóa mọi thao tác task (`JOB_CARD_QUOTATION_LOCKED`).
- Trong lúc chờ, task vẫn bị khóa (`ensureTaskMutationAllowed`) — giữ nguyên.

> FE đã có nút dự phòng "Ghi nhận khách đã duyệt" (chỉ bật khi báo giá hiện hành `APPROVED/PARTIALLY_APPROVED`) để chuyển tay. BE làm tự động thì FE giữ nút này làm fallback.

### BE-P3-53 — Task sinh từ hạng mục tiếp nhận lấy giờ/đơn giá theo danh mục

`JobCardService.createTasksFromReception` (`JobCardService.java:381-398`) tạo task với `standardLaborHours = 0`, `hourlyRate = 0` cho **mọi** hạng mục, kể cả `OPERATION` có `operationCode`. Hệ quả: báo giá ra tiền công = 0.

Đề xuất: khi `itemType = OPERATION`/`MAINTENANCE_PACKAGE` có `itemCode` khớp `service_operations`, BE tra và set `taskName/standardLaborHours/hourlyRate` theo danh mục (giống nhánh `operationCode` trong `JobTaskService.create/update`). Hạng mục `REPAIR` không có mã thì giữ 0 và để cố vấn nhập.

FE đã có nút "Đồng bộ giá N hạng mục" (PATCH lại `operationCode`) để chữa tạm; BE sửa gốc thì nút này thành dự phòng.

Riêng làn **chỉ kiểm tra** (`requestMode = INSPECTION`): cần một dòng phí kiểm tra có giá. Đề xuất BE tự tạo task `DIAGNOSIS` gắn mã `INSPECTION_FEE` (lấy từ `service_operations` như BE-P3-39) khi tạo Job Card ở làn này, để báo giá 0đ không còn (hiện FE tạo task `DIAGNOSIS` 0h/0đ).

### BE-P3-54 — API danh sách quản đốc + cho chọn `foremanId`

`from-reception` đã nhận `foremanId` (`JobCardFromReceptionRequest`) nhưng FE không có danh sách để chọn; BE tự lấy quản đốc đầu tiên đang hoạt động (`JobCardService.resolveReceptionForeman`). Thêm:

- `GET /workshop-personnel?role=FOREMAN_QC` → `[{ "id", "fullName", "roleCode", "active" }]`, quyền `SERVICE_ADVISOR`/`FOREMAN_QC`.
- (Tuỳ chọn) trả kèm trong `/technicians` một cờ `roleCode`.

### BE-P3-55 — Đồng bộ `job_tasks.approval_status` khi khách duyệt hạng mục sau khi tạo Job Card

Hiện khách duyệt hạng mục tiếp nhận **sau** khi Job Card đã tạo thì task vẫn giữ `PENDING_APPROVAL` (mapping chỉ chạy 1 lần lúc tạo — `JobCardService.java:429-437`), khiến quản đốc không phân công được và FE phải tạo task với `approvalStatus = NOT_REQUIRED` để né.

- Khi `PATCH /receptions/{id}/items/{itemId}/approval` chuyển `ACCEPTED/REJECTED`, cập nhật task tương ứng (`source_request_item_id = itemId`): `ACCEPTED → APPROVED`, `REJECTED → REJECTED`, và giải phóng/khóa phân công theo trạng thái.
- Nếu hạng mục bị từ chối sau khi đã tạo task → cho phép cố vấn hủy task (đã có `cancel`), hoặc BE tự set `CANCELLED`.

---

## 3. Hợp đồng API chi tiết (đề xuất)

### 3.1 Tạo Job Card từ phiếu — `POST /job-cards/from-reception/{receptionId}`

Body mở rộng (giữ tương thích: mọi field mới optional):

```json
{
  "foremanId": "uuid | null",
  "reason": "string ≤2000 | null",
  "promisedAt": "2026-12-10T17:30:00+07:00 | null",
  "requestMode": "INSPECTION | INSPECTION_WITH_REPAIR | REPAIR_ON_REQUEST | null",
  "advisorHandoffNote": "string ≤2000 | null",
  "keysReceived": true
}
```

- 201 trả `JobCardResponse` (đã có `promisedAt`; thêm `requestMode`, `advisorHandoffNote`, `keysReceived`).
- Lỗi: `409 RECEPTION_NOT_RECEIVED`, `409 OPEN_JOB_CARD_EXISTS` (kèm `details.jobCardId`), `422 PROMISED_AT_IN_PAST`, `400 INVALID_REQUEST_MODE`.

### 3.2 Sửa Job Card — `PATCH /job-cards/{id}`

`JobCardUpdateRequest` thêm:

```json
{
  "promisedAt": "… | null",
  "requestMode": "… | null",
  "advisorHandoffNote": "… | null",
  "keysReceived": false
}
```

Giữ rule hiện tại: cần ≥1 trường; chặn khi `COMPLETED/CLOSED/CANCELLED/PAYMENT_PENDING` (`JobCardService.java:570-577`).

### 3.3 Trạng thái — `PATCH /job-cards/{id}/status?status=INSPECTING`

Chỉ thêm cạnh mới vào `validateTransition`; không đổi format response.

### 3.4 Kết quả kiểm tra

```http
PATCH /job-cards/{id}/tasks/{taskId}       (cách A)
{ "notes": "Kết quả kiểm tra…" }
```

hoặc

```http
POST /job-cards/{id}/tasks/{taskId}/findings   (cách B)
{ "notes": "Kết quả kiểm tra…" }
```

Quyền: `TECHNICIAN` (task của mình), `FOREMAN_QC`, `SERVICE_ADVISOR`.

---

## 4. Migration đề xuất

Tạo file mới `Data Mekong-Auto/postgresql/migrations/0xx_workshop_reception_flow.sql` (đánh số theo bộ hiện có; migration gần nhất đang dùng là `009`):

```sql
ALTER TABLE public.job_cards
    ADD COLUMN IF NOT EXISTS request_mode VARCHAR(24) NULL,
    ADD COLUMN IF NOT EXISTS advisor_handoff_note TEXT NULL,
    ADD COLUMN IF NOT EXISTS keys_received BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE public.job_cards
    DROP CONSTRAINT IF EXISTS job_cards_request_mode_check;
ALTER TABLE public.job_cards
    ADD CONSTRAINT job_cards_request_mode_check
    CHECK (request_mode IS NULL
           OR request_mode IN ('INSPECTION','INSPECTION_WITH_REPAIR','REPAIR_ON_REQUEST'));

ALTER TABLE public.job_cards
    DROP CONSTRAINT IF EXISTS job_cards_status_check;
ALTER TABLE public.job_cards
    ADD CONSTRAINT job_cards_status_check
    CHECK (status IN ('INTAKE','INSPECTING','QUOTED','CUSTOMER_APPROVED','IN_PROGRESS',
                      'QC_PENDING','QC_PASSED','PAYMENT_PENDING','COMPLETED','CLOSED','CANCELLED'));
```

- `promised_at` **không** cần thêm (đã có).
- Bổ sung cập nhật `Data Mekong-Auto/postgresql/04_workshop.sql` (bootstrap) cho 3 cột trên + CHECK mới, để DB mới và DB cũ hội tụ.
- Backfill `request_mode` từ lịch hẹn/tiền tố `note` (song song BE-P3-39) nếu muốn; không bắt buộc.

---

## 5. Test bắt buộc

- Tạo Job Card from-reception với đủ `promisedAt/requestMode/advisorHandoffNote/keysReceived` → đọc lại thấy đủ; thiếu field vẫn 201 và `NULL/false`.
- `promisedAt` quá khứ → 422; `null` khi PATCH → xóa được.
- `requestMode` sai → 400; 3 giá trị hợp lệ lưu đúng.
- Transition: `INTAKE→INSPECTING→QUOTED→CUSTOMER_APPROVED` cho phép; `QUOTED→INSPECTING` cho phép; cạnh cũ vẫn đúng; `CANCELLED` không phá.
- Quotation `APPROVED` khi Job Card `QUOTED` → tự `CUSTOMER_APPROVED` + 1 dòng status history. `REJECTED` → Job Card mở lại được.
- TECHNICIAN cập nhật `notes` task của mình → 200; task người khác → 403; sửa tên/giờ/giá → 403.
- Task sinh từ reception `OPERATION` có giờ/đơn giá ≠ 0 theo `service_operations`.
- Khách duyệt hạng mục sau khi tạo Job Card → task `PENDING_APPROVAL → APPROVED`.
- `GET /workshop-personnel?role=FOREMAN_QC` trả đúng danh sách, đúng quyền (staff khác 403).

---

## 6. Thứ tự ưu tiên

1. **BE-P3-48** (`promisedAt` ghi được) — rẻ nhất, gỡ ngay cảnh "hẹn trả luôn NULL".
2. **BE-P3-52** (tự chuyển khi duyệt báo giá) — gỡ kẹt Kanban.
3. **BE-P3-53** (giờ/đơn giá task từ danh mục) — gỡ báo giá 0đ.
4. **BE-P3-47 / 49** (hình thức + bàn giao) — dữ liệu chuẩn thay marker.
5. **BE-P3-50 / 51** (INSPECTING + KTV ghi kết quả) — đúng quy trình kiểm tra.
6. **BE-P3-54 / 55** (roster + đồng bộ duyệt hạng mục) — hoàn thiện.

---

## 7. Hợp đồng tạm thời FE đang dùng (để BE thay thế)

Cho tới khi các mục trên xong, FE đang mang dữ liệu bằng 2 chỗ:

### 7.1 Marker trong `job_cards.initial_symptoms`

```
[WORKSHOP-FLOW]
requestMode=INSPECT_THEN_REPAIR
lane=INSPECT_FIRST
promisedAt=2026-12-10T17:30
advisorNote=Khách lấy gấp; không rửa xe
keyReceived=true
handedOffAt=2026-12-09T09:12:00Z
extraChecks=Đọc lỗi OBD,Chạy thử
[/WORKSHOP-FLOW]
```

- `key=value` mỗi dòng; giá trị nhiều dòng bị gộp bằng ` / `; `extraChecks` phân tách bằng `,`.
- FE parse bỏ khối này khi hiển thị "triệu chứng khách khai" và giữ lại khi cố vấn sửa triệu chứng.
- Khi BE có `requestMode/promisedAt/advisorHandoffNote/keysReceived` thật, FE bỏ marker và đọc field chuẩn.

### 7.2 Kết quả kiểm tra trong `job_tasks.notes` của task `DIAGNOSIS`

FE tạo task `DIAGNOSIS` (approval `NOT_REQUIRED`, source `ADVISOR_ADDED`) để mở việc kiểm tra, đọc/ghi kết quả vào `notes`, rồi tạo task `REPAIR` (`sourceType = DIAGNOSIS_FINDING`) từ kết quả. Khi có endpoint findings chuẩn (BE-P3-51), FE đổi nguồn đọc/ghi.

> Lưu ý: FE **buộc** gửi `approvalStatus` rõ ràng (`NOT_REQUIRED`) khi tạo task, vì BE mặc định `PENDING_APPROVAL` cho `DIAGNOSIS_FINDING/ADVISOR_ADDED` (`JobTaskService.java:115-122`) → nếu để mặc định, quản đốc bị chặn phân công.

---

## 8. Rủi ro / giới hạn

- `JobTaskUpdateRequest` **không có** `approvalStatus`; muốn đổi duyệt phải tạo task mới hoặc dùng BE-P3-55.
- Ở `QUOTED`, mọi thao tác task bị khóa (`ensureTaskMutationAllowed`); nếu khách từ chối/duyệt một phần mà BE chưa mở lại (BE-P3-52) thì không sửa được hạng mục để báo giá lại.
- BE chưa phân biệt "kiểm tra" và "kiểm tra rồi sửa" ở mức dữ liệu; FE đang tự suy ra làn từ `requestMode`.
- FE chưa kiểm chứng runtime các thay đổi này; tài liệu lập bằng đọc code FE + BE ngày 09/12/2026.
- Hạng mục tiếp nhận luôn bị BE gán `PENDING_APPROVAL` khi tạo, nhưng **cổng khách hàng chưa có màn duyệt hạng mục** (chỉ có `PATCH /receptions/{receptionId}/items/{itemId}/approval` phía BE). Vì vậy badge "Chờ khách duyệt" đứng nguyên và không chặn bước nào; FE đã ẩn trạng thái này, chỉ hiện `ACCEPTED / REJECTED / CANCELLED`. Cần một màn duyệt hạng mục ở customer portal nếu muốn dùng thật.
