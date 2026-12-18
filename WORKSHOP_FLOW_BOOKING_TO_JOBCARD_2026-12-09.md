# Workshop — Đặt lịch → Tiếp nhận xe → Tạo Job Card

Ngày: 09/12/2026 · FE: minhtoan3 · Nhánh: `feature/sv07-staff-portal`

Tài liệu mô tả 3 phần của module Workshop theo đúng thứ tự vận hành: **đặt lịch**, **tiếp nhận xe** (gồm ghi nhận chẩn đoán) và **tạo Job Card**, sau đó trả lời câu hỏi: *từ lúc tiếp nhận xe, cố vấn ghi nhận chẩn đoán xong thì làm gì tiếp?* Nội dung đối chiếu trực tiếp code FE (staff/customer portal) và BE (`workshop-service`) tại thời điểm 09/12/2026.

> Quy ước trong tài liệu:
> - **Ai làm**: vai trò chịu trách nhiệm chính ở bước đó.
> - **Màn hình**: trang FE tương ứng.
> - **BE**: hành vi/điều kiện do backend quyết định (không phải FE tự đặt).
> - Đánh dấu ⚠️ ở chỗ đang thiếu hoặc có rủi ro chưa xử lý được ở FE.

---

## 0. Luồng tổng quát

```
KHÁCH ĐẶT LỊCH / STAFF ĐẶT HỘ
        │  (lịch hẹn: PENDING_CONFIRMATION hoặc CONFIRMED)
        ▼
TIẾP NHẬN XE (ReceptionPage)
        │  1. Check-in từ lịch hẹn  hoặc  tạo phiếu khách vãng lai
        │  2. Thêm/duyệt hạng mục, ghi chẩn đoán, chụp ảnh hiện trạng
        │  3. Khách duyệt hạng mục trên cổng khách (InWorkshopPage)
        │  4. Chốt tiếp nhận → RECEIVED
        ▼
TẠO JOB CARD (INTAKE)
        │  Hạng mục tiếp nhận → tự sinh thành task trong Job Card
        │
        ▼
[SAU CHẨN ĐOÁN — xem mục 5]
Báo giá → Khách duyệt → Phân công → Thi công → QC → Quyết toán → Bàn giao → Đóng hồ sơ
```

---

## 1. Phần 1 — Đặt lịch

### 1.1 Khách tự đặt (`ServiceBookingPage`)

- Bắt buộc đăng nhập, chọn xe trong gara (VIN thuộc khách).
- Chọn 1 trong 4 dịch vụ:

| Lựa chọn trên UI | Gửi xuống BE | Ghi chú |
|---|---|---|
| Bảo dưỡng định kỳ | `serviceType = PERIODIC_MAINTENANCE` | |
| Sửa chữa chung | `serviceType = GENERAL_REPAIR` | `note` ghi tự do |
| Kiểm tra – sửa chữa theo yêu cầu | `serviceType = GENERAL_REPAIR` + trường **Hình thức** | *Chỉ kiểm tra* → note có tiền tố `[Chỉ kiểm tra]`; *Sửa chữa theo yêu cầu* → tiền tố `[Sửa chữa theo yêu cầu]` và **bắt buộc nhập hạng mục khách yêu cầu** |
| Triệu hồi | `serviceType = RECALL` | |

- Lịch khách tự đặt có trạng thái **`PENDING_CONFIRMATION`** (`AppointmentService.java:156` — khách tạo luôn chờ xác nhận).
- Khách hủy/đổi giờ trong `MyBookingsPage` (chỉ khi lịch còn `PENDING_CONFIRMATION`/`CONFIRMED`).

> Tiền tố trong `note` là **thỏa hiệp FE** trong lúc chờ BE-P3-39 (`requestMode = INSPECTION | REPAIR_ON_REQUEST`). BE hiện đọc heuristic này ở `ReceptionService.isInspectionRequest` để tự sinh task "Kiểm tra, chẩn đoán" khi phiếu không có hạng mục nào.

### 1.2 Staff đặt hộ (`AppointmentsPage`)

- Bắt buộc khách đã có hồ sơ (`customerId`) + VIN thuộc khách.
- Dùng cùng 4 lựa chọn như trên; có gợi ý khung giờ trống cả ngày (`POST /appointments/availability/day`).
- Lịch staff tạo có trạng thái **`CONFIRMED`** ngay (`AppointmentService.java:156`).
- Danh sách hiển thị **yêu cầu khách viết** ngay trên dòng (cột "Dịch vụ · Yêu cầu khách", đã bỏ tiền tố).

### 1.3 Quy tắc trạng thái lịch hẹn

| Trạng thái | Ý nghĩa | Chuyển tiếp |
|---|---|---|
| `PENDING_CONFIRMATION` | Khách tự đặt, chờ xác nhận | Staff xác nhận → `CONFIRMED`; check-in được nhưng **bắt buộc ghi chú** (`ReceptionService.java:283-284`) |
| `CONFIRMED` | Đã xác nhận | Check-in → `ARRIVED` |
| `ARRIVED` | Khách đã đến (gắn `checked_in_at`) | Hủy bị chặn 409 `APPOINTMENT_INVALID_STATE` |
| `CANCELLED` / `NO_SHOW` | Hủy / không đến | — |

Đặt lịch thành công chưa phải tiếp nhận xe — chỉ khi khách đến và staff check-in thì phiếu tiếp nhận mới mở.

---

## 2. Phần 2 — Tiếp nhận xe (`ReceptionPage`)

### 2.1 Hai nguồn tạo phiếu

| Nguồn | API | Điều kiện |
|---|---|---|
| Từ lịch hẹn | `POST /receptions/check-in { appointmentId, note? }` | Lịch chưa đi; idempotent (check-in lại trả phiếu đang mở). `PENDING_CONFIRMATION` phải có `note`. Lịch chuyển `ARRIVED` cùng giao dịch |
| Khách vãng lai | `POST /receptions/walk-ins` | Bắt buộc `customerId` (khách đã có tài khoản), VIN (có thể là xe mới), biển số, mô tả yêu cầu |

Ràng buộc toàn cục: **mỗi VIN chỉ có 1 phiếu mở** và **1 Job Card mở** tại một thời điểm.

- Đã có phiếu mở: BE trả 409 `OPEN_RECEPTION_EXISTS` kèm `details { receptionId, receptionNumber, jobCardId }` → FE hiện banner có nút **Mở phiếu đang có** và **Tới Job Card đang mở**.
- Đã có Job Card mở khi mở lệnh: 409 `OPEN_JOB_CARD_EXISTS` kèm `jobCardId`.

### 2.2 Trạng thái phiếu

`WAITING` (chờ khoang) ⇄ `CHECKING` (đang kiểm tra) → `RECEIVED` (đã nhận xe), nhánh `CANCELLED` (bắt buộc lý do).

- Tạo phiếu mới → `CHECKING` (hoặc `WAITING` tùy luồng; FE có nút **Bắt đầu kiểm tra** và **Trả về chờ khoang**).
- Hủy phiếu được khi còn `CHECKING`/`WAITING`.

### 2.3 Hạng mục & ghi nhận chẩn đoán

Đây là phần trả lời trực tiếp câu hỏi của bạn — **cố vấn ghi nhận chẩn đoán trên từng hạng mục**, không phải một ô chung của phiếu.

Mỗi hạng mục (`ServiceRequestItem`) gồm:

| Trường | Giá trị | Ai nhập |
|---|---|---|
| Loại | `MAINTENANCE_PACKAGE`, `OPERATION`, `REPAIR`, `DIAGNOSTIC`, `PARTS`, `OUT_OF_SCOPE` | Cố vấn |
| Tên / mã / mô tả | text | Cố vấn |
| Trạng thái duyệt | `PENDING_APPROVAL` (mặc định) → khách `ACCEPTED` / `REJECTED`; hoặc `CANCELLED` do staff hủy | Khách duyệt; staff hủy |
| Trạng thái chẩn đoán | `NOT_STARTED` → `IN_PROGRESS` → `COMPLETED` | Cố vấn (chỉ sửa được khi phiếu `CHECKING` hoặc `RECEIVED` — `ReceptionService.java:453`) |
| Ghi chú chẩn đoán | text tự do (kết quả kiểm tra) | Cố vấn |

Quy tắc BE đáng lưu ý:

- Hạng mục `OUT_OF_SCOPE` bị BE tự đánh `REJECTED` khi tạo (FE hiển thị "Ngoài phạm vi", không phải khách từ chối).
- Khách chỉ được duyệt hạng mục khi vai trò `CUSTOMER` và đúng chủ xe; từ chối bắt buộc lý do; hạng mục đã quyết định thì không đổi được (`ReceptionService.java:470-501`).
- Khách duyệt được cả khi phiếu đã `RECEIVED` — nhưng xem ⚠️ ở mục 5.1.

### 2.4 Ảnh hiện trạng

- Upload JPEG/PNG/WEBP (tối đa 10 ảnh, ≤5 MB/ảnh theo BE), hiển thị trong phiếu.
- ⚠️ Ảnh này **không được BE copy sang Job Card** khi tạo từ phiếu (`JobCardService.java:285` đặt `intakeImages = "[]"`). Job Card chỉ có ảnh riêng của nó (`intakePhotos`). Hiện FE chưa có cách hiển thị ảnh phiếu trong Job Card trừ khi BE bổ sung hoặc FE gọi lại API phiếu theo `receptionId`.

### 2.5 Chốt tiếp nhận — điều kiện BE (`ReceptionService.receive`, dòng 613-643)

Để chuyển `CHECKING → RECEIVED`, BE bắt buộc:

1. Tên người bàn giao xe (`handedOverBy`).
2. Số km tiếp nhận ≥ 0.
3. Khách đã xác nhận/ký (`customerAcknowledged = true`); khách không ký thì phải hủy phiếu kèm lý do.
4. Mức nhiên liệu hợp lệ (`FULL/THREE_QUARTER/HALF/QUARTER/EMPTY`).
5. Nếu bật cảnh báo an toàn thì phải có ghi chú.
6. Checklist ngoại thất ≥ 1 mục.
7. **Ít nhất 1 hạng mục chưa bị hủy** — nếu không, 422 `RECEPTION_ITEM_REQUIRED`.

Lưu ý: BE **không bắt buộc** mọi hạng mục phải được khách duyệt hay chẩn đoán phải `COMPLETED` mới cho chốt. Vì vậy quy trình thực tế nên chốt duyệt hạng mục trước, nhưng đó là quy ước vận hành chứ không phải ràng buộc kỹ thuật.

### 2.6 Khách duyệt hạng mục (`InWorkshopPage`)

- Khách thấy danh sách xe đang trong xưởng, từng hạng mục `PENDING_APPROVAL` có nút Duyệt / Từ chối (từ chối bắt buộc lý do).
- API: `PATCH /receptions/{id}/items/{itemId}/approval { status, reason? }` — chỉ chủ xe.

---

## 3. Phần 3 — Tạo Job Card

### 3.1 Ba đường tạo

| Đường | API | Điều kiện / hành vi |
|---|---|---|
| Từ phiếu tiếp nhận | `POST /job-cards/from-reception/{id}` | Phiếu phải `RECEIVED` (409 `RECEPTION_NOT_RECEIVED` nếu chưa); 201 tạo mới, 409 `OPEN_JOB_CARD_EXISTS` nếu đã có lệnh mở cho phiếu/VIN |
| Từ lịch hẹn | `POST /job-cards/from-appointment/{id}` | Idempotent: 201 lần đầu, 200 trả lại lệnh cũ khi retry; lịch chuyển `ARRIVED` cùng giao dịch |
| Tạo tay | `POST /job-cards` | Cho trường hợp đặc biệt |

- Job Card mới luôn bắt đầu ở **`INTAKE`**.
- Khi tạo từ phiếu, BE tự xác định cố vấn (người thao tác, fallback người tạo phiếu) và quản đốc (bắt buộc có `FOREMAN_QC` đang hoạt động).

### 3.2 Dữ liệu được copy từ phiếu sang Job Card

| Job Card | Lấy từ phiếu / lịch | Ghi chú |
|---|---|---|
| VIN, khách | Phiếu | |
| Km tiếp nhận, mức nhiên liệu | Phiếu | |
| Triệu chứng ban đầu (`initialSymptoms`) | Ghép từ các ghi chú: check-in, hư hỏng bổ sung, nội thất, cảnh báo an toàn | `JobCardService.appendReceptionNotes` |
| Loại dịch vụ | Từ lịch hẹn; walk-in mặc định `GENERAL_REPAIR` | |
| Hạng mục → **task** | Mỗi hạng mục chưa `CANCELLED`/`REJECTED` sinh 1 task `PENDING` | Bảng dưới |

Mapping hạng mục → task (`JobCardService.java:367-437`):

| Hạng mục tiếp nhận | Task type | Task approval |
|---|---|---|
| `MAINTENANCE_PACKAGE`, `OPERATION` | `MAINTENANCE` (OPERATION giữ `operationCode`) | `ACCEPTED` → `APPROVED`; `PENDING_APPROVAL` → giữ nguyên |
| `DIAGNOSTIC` | `DIAGNOSIS` | như trên |
| `REPAIR`, `PARTS`, còn lại | `REPAIR` | như trên |
| Dịch vụ `RECALL` | `RECALL` | — |
| `CANCELLED` / `REJECTED` | **Không sinh task** | |

- Ghi chú task = **mô tả hạng mục**, chỉ khi mô tả trống mới lấy **ghi chú chẩn đoán** (`JobCardService.java:392`). ⚠️ Nếu cố vấn nhập cả mô tả lẫn ghi chú chẩn đoán thì ghi chú chẩn đoán không sang Job Card — cần thống nhất nhập vào mô tả hoặc đề xuất BE giữ cả hai.
- Nếu phiếu không có hạng mục nào mà `note` check-in chứa `[CHỈ KIỂM TRA]`/`INSPECTION`, BE tự tạo task `DIAGNOSIS` "Kiểm tra, chẩn đoán theo yêu cầu khách hàng".

### 3.3 Trạng thái Job Card và ai được làm gì

Chuỗi trạng thái (`JobCardService.validateTransition`, dòng 886-900):

```
INTAKE → QUOTED → CUSTOMER_APPROVED → IN_PROGRESS → QC_PENDING → QC_PASSED → PAYMENT_PENDING → COMPLETED → CLOSED
```

Nhánh `CANCELLED` (không hủy được khi đã có task `FINISHED` hoặc đã `PAYMENT_PENDING`/`COMPLETED`/`CLOSED`).

| Vai trò | Quyền chính |
|---|---|
| `SERVICE_ADVISOR` | Tiếp nhận, sửa thông tin tiếp nhận, hạng mục, **lập/gửi báo giá**, quyết toán, bàn giao |
| `FOREMAN_QC` | Phân công KTV/khoang, kéo Kanban 2 bước vận hành, QC (`QC_PASSED`) — không báo giá |
| `TECHNICIAN` | Cập nhật tiến độ task của mình (`/technician-tasks`) — ⚠️ chưa tạo được task (BE-P3-06 chặn `POST /job-cards/*/tasks`, `SecurityConfig.java:164`) |
| `CUSTOMER` | Duyệt/từ chối hạng mục tiếp nhận và báo giá |

---

## 4. Trả lời trực tiếp: sau khi cố vấn ghi nhận chẩn đoán thì làm gì?

Thứ tự thực tế (đánh số theo thao tác trên hệ thống):

### Bước 1 — Hoàn tất hạng mục và chẩn đoán trên phiếu

- Với mỗi hạng mục: đặt trạng thái chẩn đoán (`Đang kiểm tra` → `Hoàn tất`) + ghi chú kết quả.
- Thêm hạng mục phát sinh (nếu kiểm tra ra thêm lỗi) — vẫn trong phiếu, khách sẽ duyệt sau.
- Hủy hạng mục không làm (bắt buộc lý do); hạng mục khách từ chối cũng không sang Job Card.

### Bước 2 — Khách duyệt hạng mục (cổng khách)

- Cố vấn thông báo khách vào mục "Xe đang trong xưởng" để duyệt/từ chối từng hạng mục.
- Hạng mục khách chưa duyệt vẫn có thể sang Job Card với trạng thái `PENDING_APPROVAL` — nhưng báo giá gửi khách vẫn tính các task chưa được duyệt (BE chỉ loại `CANCELLED`/`REJECTED`, `ServiceQuotationService.java:63-69`). ⚠️ Vì vậy nên chốt duyệt hạng mục trước khi lập báo giá.

### Bước 3 — Chốt tiếp nhận (RECEIVED)

- Mở **Chốt tiếp nhận**, nhập người bàn giao, km, nhiên liệu, checklist ngoại thất, xác nhận khách ký → phiếu `RECEIVED`.
- Chỉ từ bước này mới mở được Job Card từ phiếu.

### Bước 4 — Mở Job Card

- Bấm **Mở lệnh sửa chữa** trên phiếu (hoặc từ lịch hẹn) → Job Card `INTAKE`, các hạng mục thành task `PENDING`, thông tin tiếp nhận (km, nhiên liệu, triệu chứng) đã có sẵn trong tab "Tình trạng tiếp nhận".

### Bước 5 — Lập báo giá (Job Card → tab Báo giá dịch vụ)

- `QuotationComposer` cho phép bổ sung công lao động + phụ tùng từ danh mục.
- BE tính tiền công từ **các task** (giờ công × đơn giá, loại task bị hủy/từ chối); tiền phụ tùng lấy từ giá catalog Parts; thuế theo tỷ lệ nhập.
- Báo giá lưu ở `DRAFT`, mỗi lần tạo là một phiên bản mới (bản cũ giữ nguyên, đánh dấu không còn hiệu lực).

### Bước 6 — Gửi khách

- **Gửi khách**: quotation `DRAFT → SENT_TO_CUSTOMER`, đồng thời Job Card `INTAKE → QUOTED` (FE gọi 2 API liên tiếp).
- ⚠️ Nếu bước đổi trạng thái Job Card lỗi sau khi gửi, báo giá đã gửi nhưng Job Card còn `INTAKE` — cần tải lại và chuyển tay.

### Bước 7 — Khách duyệt báo giá (cổng khách, `RepairTrackingPage`)

- Khách duyệt → quotation `APPROVED`, BE **giữ phụ tùng** bên Parts service trong cùng giao dịch (rollback nếu lỗi lưu).
- Khách từ chối → quotation `REJECTED` kèm lý do (bắt buộc).
- Duyệt một phần → `PARTIALLY_APPROVED` (bản mới cho phần phát sinh).

### Bước 8 — Ghi nhận khách đã duyệt và bắt đầu thi công

- ⚠️ **Điểm đang thiếu**: hiện **không có màn hình FE nào chuyển Job Card `QUOTED → CUSTOMER_APPROVED`**. Kanban ghi bước này "làm ở cổng khách hàng", nhưng cổng khách chỉ duyệt quotation, không đổi trạng thái Job Card; BE cũng không tự chuyển khi quotation `APPROVED`. Hệ quả: sau khi khách duyệt, thẻ vẫn nằm cột "Chờ phân công" ở trạng thái `QUOTED`, quản đốc **không kéo được** sang "Đang thi công" (`KanbanPage.tsx:41-44` chỉ cho kéo `CUSTOMER_APPROVED → IN_PROGRESS` và `IN_PROGRESS → QC_PENDING`).
- Đề xuất xử lý (1 trong 2):
  1. **BE**: khi quotation chuyển `APPROVED` thì set Job Card `CUSTOMER_APPROVED` trong cùng giao dịch (sạch nhất, FE không phải làm gì). Cần ghi vào file BE tasks.
  2. **FE**: thêm nút "Ghi nhận khách đã duyệt" trên Job Card khi bản báo giá hiện hành `APPROVED/PARTIALLY_APPROVED`, gọi `PATCH /job-cards/{id}/status`.
- Sau khi Job Card `CUSTOMER_APPROVED`: quản đốc phân công KTV + khoang (tab **Phân công xe** — 1 KTV chính + 1 khoang áp cho các task chưa bắt đầu) và kéo Kanban sang **`IN_PROGRESS`**. Lúc này BE **xuất phụ tùng đã giữ** (best-effort) cho Job Card.

### Bước 9 — Thi công

- Task đi `PENDING → DISPATCHED → IN_PROGRESS → (PAUSED) → FINISHED`.
- KTV cập nhật qua `TasksPage`/`MySchedulePage` (chỉ task của mình). Cố vấn/quản đốc theo dõi ở Job Card + Kanban.
- Phát sinh giữa chừng: quay lại vòng hạng mục → báo giá bổ sung → khách duyệt (bản mới) — lặp bước 5-8.

### Bước 10 — QC

- Khi **mọi task `FINISHED`**, chuyển `IN_PROGRESS → QC_PENDING` (Kanban kéo thả hoặc nút).
- Quản đốc kiểm tra ở `QcPage`, ghi inspection:
  - Đạt → `QC_PASSED`.
  - Không đạt → ⚠️ BE chưa có đường trả về `IN_PROGRESS` (đã ghi BE-P3-13); hiện chỉ ghi nhận kết quả fail, phiếu vẫn ở `QC_PENDING`.
- BE chặn `QC_PASSED/PAYMENT_PENDING/COMPLETED` nếu lần QC mới nhất không `PASSED` (`JobCardService.java:659-666`).

### Bước 11 — Quyết toán & giao xe (`HandoverPage`)

- **Lập hóa đơn quyết toán** (`POST /job-cards/{id}/checkout`): BE yêu cầu báo giá `APPROVED` + QC mới nhất `PASSED`; tạo hóa đơn `SRV-<số Job Card>` và chuyển `QC_PASSED → PAYMENT_PENDING` (`JobCardService.java:816-861`).
- **Thu tiền**: thuộc Finance; ⚠️ hiện chưa có API xác nhận thu tiền thật (Finance 500/503 — ENV-INFO-01), `HandoverPage` đang **mô phỏng** trạng thái "Đã thu tiền" trong phiên.
- **Bàn giao** (`PATCH /job-cards/{id}/handover`): FE chỉ mở khi Job Card `PAYMENT_PENDING` + đã xác nhận đủ tiền + tick đủ 5 mục checklist (`HandoverPage.tsx:78-80`); BE kiểm tra thanh toán đã xác nhận → `COMPLETED`.
- **Đóng hồ sơ**: `COMPLETED → CLOSED`.
- Sau bàn giao, khách có thể gửi CSAT; cố vấn/quản đốc xem ở Job Card.

---

## 5. Tổng hợp điểm thiếu / rủi ro trong 3 phần

| # | Điểm | Ảnh hưởng | Hướng |
|---|---|---|---|
| 1 | Không có bước FE/BE chuyển Job Card `QUOTED → CUSTOMER_APPROVED` sau khi khách duyệt báo giá | Quản đốc không bắt đầu thi công được trên Kanban | Ưu tiên BE tự chuyển khi quotation `APPROVED`; FE thêm nút dự phòng |
| 2 | BE-P3-06: TECHNICIAN không tạo/sửa task được (`SecurityConfig.java:164`) | KTV không ghi nhận hạng mục phát hiện tại xe; phải qua cố vấn/quản đốc | BE mở quyền; sau đó FE đổi guard form hạng mục sang `JOB_CARD_UPDATE` |
| 3 | BE-P3-08: chưa có task nháp + "chốt" của quản đốc | Cố vấn thấy ngay mọi hạng mục KTV/quản đốc nhập, chưa đúng quy trình duyệt nội bộ | BE thêm trạng thái `DRAFT` + endpoint chốt; FE tách khối "Nháp"/"Đã chốt" |
| 4 | BE-P3-13: QC fail không trả về `IN_PROGRESS` | Xe fail QC bị kẹt ở `QC_PENDING` | BE thêm transition ngược |
| 5 | Ảnh hiện trạng của phiếu không sang Job Card | Cố vấn/KTV mở Job Card không thấy ảnh lúc nhận xe | BE copy ảnh khi tạo từ phiếu, hoặc FE đọc lại phiếu theo `receptionId` |
| 6 | Ghi chú chẩn đoán bị bỏ khi hạng mục có mô tả | Mất kết quả kiểm tra trên task | Thống nhất nhập vào mô tả; hoặc đề xuất BE ghép cả hai |
| 7 | Task `PENDING_APPROVAL` vẫn được tính vào báo giá | Có thể báo giá phần khách chưa duyệt | Quy ước chốt duyệt hạng mục trước; BE có thể chặn tính tiền task chưa duyệt (cần chốt) |
| 8 | Khách duyệt hạng mục sau khi Job Card đã tạo không cập nhật task | Task giữ `PENDING_APPROVAL` dù khách đã duyệt | BE đồng bộ task khi item được duyệt (đề xuất) |
| 9 | Thu tiền chưa có API thật (Finance) | Không thể hoàn tất chuỗi `PAYMENT_PENDING → COMPLETED` thật | Chờ Finance; FE đang mô phỏng |
| 10 | BE-P3-21: thiếu API roster điều phối | `DispatchPage` lưu localStorage, không chia sẻ liên máy | BE cung cấp API; FE thay store |

---

## 6. Bảng API theo phần

### Đặt lịch
- `GET/POST /api/v1/services/appointments`, `POST /appointments/availability/day`, `PATCH /appointments/{id}/schedule`, `PATCH /appointments/{id}/cancel|confirm`
- Khách: đặt lịch qua `workshopHttp` (`/api/workshop`), hủy/đổi giờ trong `MyBookingsPage`.

### Tiếp nhận
- `POST /receptions/check-in`, `POST /receptions/walk-ins`, `GET /receptions`, `GET /receptions/lookup` (hỗ trợ `vin`), `GET /receptions/{id}`, lịch sử phiếu.
- Hạng mục: thêm/hủy; `PATCH /receptions/{id}/items/{itemId}/diagnosis` (staff), `PATCH /receptions/{id}/items/{itemId}/approval` (customer).
- Trạng thái: `POST /{id}/checking`, `POST /{id}/waiting`, `POST /{id}/received`, `POST /{id}/cancel`.
- Ảnh: upload/list ảnh hiện trạng.
- Khách: `GET` xe đang xưởng + duyệt hạng mục (`InWorkshopPage`).

### Job Card
- `POST /job-cards`, `POST /job-cards/from-appointment/{id}`, `POST /job-cards/from-reception/{id}`
- `GET /job-cards`, `GET /job-cards/{id}`, `GET /job-cards?vin=`, `GET /job-cards/{id}/change-logs`
- `PATCH /job-cards/{id}`, `PATCH /job-cards/{id}/status`, `PATCH /job-cards/{id}/assignment`, `PATCH /job-cards/{id}/cancel`
- Task: `POST /job-cards/{id}/tasks`, `PATCH .../tasks/{taskId}` (status/assign/cancel), `GET /job-cards/technician-tasks`
- Báo giá: `POST /job-cards/{id}/quotations`, gửi, duyệt (customer), `GET /quotations`
- QC: inspection; Quyết toán: `POST /job-cards/{id}/checkout`; giao xe: `PATCH /job-cards/{id}/handover`; đóng: status `CLOSED`.

---

## 7. Bằng chứng & giới hạn

- Tài liệu lập bằng **đọc code** (FE staff/customer, `JobCardService`, `ReceptionService`, `ServiceQuotationService`, `AppointmentService`) ngày 09/12/2026 — không có thay đổi source kèm theo.
- Đã chạy thật trước đó (09/12): đặt lịch staff "Sửa chữa theo yêu cầu", khách vãng lai VIN mới, tạo/chuyển/hủy phiếu trên dev server + workshop-service (chi tiết ở dòng tiến độ 09/12 trong `WORKSHOP_STAFF_PORTAL_PLAN_2026-12-01.md`).
- **Chưa nghiệm thu runtime** chuỗi đầy đủ: khách duyệt hạng mục trên portal → Job Card → báo giá → khách duyệt → phân công → QC → quyết toán → bàn giao. Các kết luận ở mục 4-5 dựa trên code BE đọc trực tiếp.
- Không chạy test/build/commit trong đợt viết tài liệu này.
