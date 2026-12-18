# Workshop BE — TODO hợp nhất: phần BE chưa làm (11/12/2026)

Tài liệu gộp **toàn bộ yêu cầu dành cho BE workshop** đang còn mở, sau khi rà lại các file BE từ 01/12 đến 11/12 và đối chiếu code hiện tại.

## 0. Mốc đối chiếu & quy ước

- Nhánh `feature/sv07-staff-portal`, HEAD `fcdb045` (11/12, chỉ FE + tài liệu).
- **Commit BE cuối cùng: `2ead83e` (09/12 21:59)** — “hoàn thiện BE-P3-30,39,40,41,42,43,44 và luồng khách tại quầy”. Từ đó tới nay **không có commit backend nào**; working tree `backend/` sạch.
- Mọi kết luận “chưa làm / một phần” dưới đây là **đối chiếu code tại HEAD**, không phải chạy thử. Chưa build, chưa test, chưa kiểm DB/runtime trong đợt này.
- Mã `BE-P3-39…44` **bị dùng hai lần** trong tài liệu cũ: bản 09/12 (requestMode, nhắc khách, khách quầy, audit duyệt) đã xong ở `2ead83e`; bản 11/12 (điều độ, gói, ảnh, hiển thị) mới là các mục còn mở. Tài liệu này dùng mã mới `BE-WS-xx` và ghi kèm tham chiếu cũ để tránh nhầm.
- Bản cập nhật 11/12 bổ sung các mục bị thiếu sau khi rà thêm `WORKSHOP_BE_TASKS_RECEPTION_FLOW_2026-12-09.md`, `WORKSHOP_FLOW_BOOKING_TO_JOBCARD_2026-12-09.md` và mục 12.2/12.5 của tài liệu kiểm tra: xem BE-WS-27…30 và phần bổ sung trong BE-WS-13/17/21.
- Bổ sung cuối 11/12 (đợt bảo hành/triệu hồi): §5B BE-WS-31…35; kèm tài liệu mô tả 4 loại dịch vụ `WORKSHOP_SERVICE_TYPES_BE_2026-12-11.md`.
- Ưu tiên: **[P0]** FE đang dựng luồng và bị chặn/không đúng nghiệp vụ; **[P1]** cần cho đúng nghiệp vụ trước khi coi là hoàn thiện; **[P2]** báo cáo/hoàn thiện/không chặn.

## 1. Điều độ xưởng & hiển thị phiếu

### BE-WS-01 [P0] — Phân công cấp xe trong 1 call (`/dispatch`)

- **Hiện tại:** chỉ có `PATCH /job-cards/{jobCardId}/tasks/{taskId}/assignment` theo từng hạng mục (`JobTaskService.java:318-382`); `job_cards` không có cột khoang/KTV chính/phụ; FE phải gọi lặp N lần, không atomic.
- **Cần làm:**
  - `PATCH /api/v1/services/job-cards/{id}/dispatch` (không dùng lại `/assignment` — path đó đã dành cho gán cố vấn/quản đốc, `JobCardController.java:161`).
  - Body `{ bayId?: number, leadTechnicianId: uuid, helperTechnicianId?: uuid }`; thiếu `bayId` thì BE tự chọn khoang trống và trả khoang đã chọn; `helperTechnicianId` phải khác KTV chính.
  - Quyền `FOREMAN_QC`/manager (`JOB_CARD_ASSIGN`).
  - Validate: Job Card `INTAKE | CUSTOMER_APPROVED | IN_PROGRESS`; không có báo giá hiện hành `SENT_TO_CUSTOMER/PARTIALLY_APPROVED`; KTV active role `TECHNICIAN`; khoang active; không đụng hạng mục `IN_PROGRESS/FINISHED/CANCELLED`.
  - 1 transaction: gán `technician_id = lead`, `bay_id`, `status = DISPATCHED` cho mọi task `PENDING/DISPATCHED` có `approval_status ∈ {NOT_REQUIRED, APPROVED}`; task `PENDING_APPROVAL/REJECTED` bỏ qua, trả danh sách `skippedTasks`; phát `NEW_TASK_DISPATCHED` từng task.
  - Response kèm `bayNumber`, `leadTechnicianName`, `helperTechnicianName`, `dispatchedTaskCount`.
  - Migration: `job_cards.primary_bay_id SMALLINT NULL`, `lead_technician_id UUID NULL`, `helper_technician_id UUID NULL` (FK `service_bays`, `workshop_personnel`).
- **Nghiệm thu:** 3 hạng mục cùng xe gán 1 KTV + 1 khoang thành công liên tiếp; xe khác dùng cùng KTV/khoang vẫn 409; dropdown KTV không tự hiện “đang bận” do chính xe đang thao tác.
- **Tham chiếu:** `WORKSHOP_BE_TASKS_DISPATCH_2026-12-11.md` BE-P3-16.

### BE-WS-02 [P0] — Kiểm tra bận theo xe, không theo hạng mục

- **Hiện tại:** `JobTaskService.assign` vẫn chặn khi KTV/khoang đã có task khác ở `DISPATCHED/IN_PROGRESS/PAUSED` mà **không loại trừ cùng `job_card_id`** (`JobTaskService.java:356-358`, `366-368`); `ResourceAvailabilityService` suy ra `BUSY` cùng cách → KTV hiện “(đang bận)” ngay sau khi gán hạng mục đầu của chính xe đó.
- **Cần làm:** khi kiểm bận, bỏ qua các task thuộc cùng Job Card; áp cho cả per-task và `/dispatch`, cả trạng thái `BUSY` trong `GET /technicians`, `GET /service-bays`.
- **Tham chiếu:** BE-P3-39 (bản 11/12).

### BE-WS-03 [P1] — Gỡ phân công cấp xe

- **Cần làm:** `DELETE /job-cards/{id}/dispatch` (hoặc `{clear:true}`):
  - task `DISPATCHED` (chưa bắt đầu) → `PENDING`, xoá `technician_id/bay_id`;
  - xoá 3 cột phân công cấp xe;
  - 409 nếu còn task `IN_PROGRESS/PAUSED`.
- **Tham chiếu:** BE-P3-40 (11/12).

### BE-WS-04 [P0] — Chặn vào Thi công khi chưa phân công

- **Hiện tại:** `updateStatus` chỉ set `startTime`, không kiểm phân công (`JobCardService.java:676-678`); API gọi thẳng vẫn đưa Job Card sang `IN_PROGRESS` với 0 KTV/khoang.
- **Cần làm:** khi `CUSTOMER_APPROVED → IN_PROGRESS`, yêu cầu có ít nhất 1 task `DISPATCHED` hoặc tổ phân công cấp xe; nếu không trả 409 `DISPATCH_REQUIRED`.
- **Tham chiếu:** BE-P3-41 (11/12).

### BE-WS-05 [P0] — Quyền nhìn thấy phiếu: bàn giao → quản xưởng; phân công → KTV

- **Hiện tại:**
  - `GET /job-cards` trả **toàn bộ** cho staff, không lọc vai trò; `GET /job-cards/{id}` trả mọi phiếu (`JobCardController.java:79-119`).
  - Chưa có `handed_off_at/handed_off_by`; chưa phân biệt phiếu nháp tạo tay với phiếu đã bàn giao.
  - `GET /job-cards/technician-tasks` đã lọc theo KTV đăng nhập (`JobCardController.java:72-77`) nhưng KTV vẫn xem được mọi phiếu qua endpoint trên.
- **Cần làm:**
  1. Ghi nhận bàn giao: `job_cards.handed_off_at`, `handed_off_by`; chỉ luồng `from-reception/from-appointment` set; `POST /job-cards` tạo tay ở trạng thái nháp, không vào hàng đợi xưởng tới khi bàn giao.
  2. Lọc đọc theo vai trò ở mọi endpoint danh sách/chi tiết/change-logs/dropdown phiếu:
     - `SERVICE_ADVISOR`: phiếu mình tạo/bàn giao;
     - `FOREMAN_QC`: phiếu đã `handed_off_at`;
     - `TECHNICIAN`: chỉ phiếu mình là KTV chính/phụ của tổ phân công hoặc đang giữ ít nhất 1 task; ngoài phạm vi → 403/404;
     - `MANAGER/GM/Admin`: toàn bộ.
  3. `technician-tasks`: trả task `DISPATCHED` của cả KTV chính và phụ sau `/dispatch`; phiếu chưa bàn giao hoặc task chưa phân công không hiện.
  4. KTV bị gỡ phân công không còn thấy phiếu.
  5. (Tuỳ chọn) event/thông báo khi bàn giao và khi dispatch.
- **Tham chiếu:** BE-P3-45.

### BE-WS-06 [P0] — KTV ghi kết quả kiểm tra / ghi chú hạng mục

- **Hiện tại:** `POST /job-cards/*/tasks` và `PATCH /job-cards/*/tasks/*` (ghi `notes`) chỉ cho `SERVICE_ADVISOR/FOREMAN_QC`; KTV chỉ được `.../status|complete` (`SecurityConfig.java:170-180`) nên bấm “Lưu kết quả kiểm tra” sẽ 403. KTV cũng chưa có đường ghi kết quả có cấu trúc.
- **Cần làm:**
  - Cho `TECHNICIAN` cập nhật `notes` của task được gán cho chính họ (ownership), khi Job Card `INTAKE/IN_PROGRESS`; không mở sửa giờ công/đơn giá; hoặc endpoint chuyên dụng `PUT /job-cards/{id}/inspection-results`.
  - Checklist 9 nhóm đang lưu bằng 9 lần PATCH; cân nhắc endpoint gộp để tránh 9 round-trip và lưu nửa chừng.
- **Nghiệm thu:** KTV được giao mở checklist, lưu → 200; KTV khác → 403; quản đốc thấy kết quả và chuyển báo giá.
- **Tham chiếu:** BE-P3-42 (11/12), BE-P3-06 (03/12 — phần POST task cho KTV vẫn mở), BE-P3-51 (09/12).

### BE-WS-07 [P1] — Copy ảnh hiện trạng Reception → Job Card

- **Hiện tại:** `createFromReception` chỉ tạo Job Card với `intakeImages = "[]"` (`JobCardService.java:285`), không copy `reception_intake_photos`; FE đang tải lại từng ảnh rồi upload (best-effort).
- **Cần làm:** copy/tham chiếu object ảnh ngay trong transaction tạo Job Card; trả danh sách ảnh đã copy trong response.
- **Nghiệm thu:** phiếu có 3 ảnh → Job Card thấy đủ 3 ảnh, không cần upload lại.
- **Tham chiếu:** BE-P3-44 (11/12).

## 2. Sửa chữa chung (khách không biết trước cần sửa gì)

### BE-WS-08 [P0] — Chẩn đoán sơ bộ tại quầy

- **Hiện tại:** Reception chỉ có `check_in_note`, `safety_note`, chẩn đoán theo từng item (`diagnosis_status/note`), **không có** trường chẩn đoán sơ bộ cấp phiếu; FE đang mang tạm trong marker `[WORKSHOP-FLOW]` (`prediagSymptoms/prediagFindings/prediagChecks/prediagAt`).
- **Cần làm:** thêm `preliminary_symptoms`, `preliminary_findings`, `preliminary_checks TEXT[]`, `diagnosed_by`, `diagnosed_at`; cho cập nhật khi Reception `CHECKING/WAITING`; trả trong `GET /receptions/{id}` và dùng cho phiếu bàn giao.
- **Tham chiếu:** BE-P3-46 mục 1.

### BE-WS-09 [P0] — Bắt buộc chẩn đoán sơ bộ khi bàn giao + tự tạo task DIAGNOSIS

- **Cần làm:** với `service_type = GENERAL_REPAIR`, chặn `POST /job-cards/from-reception` (422) nếu thiếu chẩn đoán sơ bộ; tự tạo ≥1 task `DIAGNOSIS` 0đ, `NOT_REQUIRED`, mang triệu chứng/đánh giá/chỉ định; chặn chuyển `QUOTED` khi chưa có kết quả kiểm tra.
- **Hiện tại:** chỉ có fallback task `DIAGNOSIS` khi `check_in_note` chứa `[CHỈ KIỂM TRA]/INSPECTION` (`JobCardService.java:399-415`); FE tự tạo task DIAGNOSIS qua API.
- **Tham chiếu:** BE-P3-46 mục 2.

### BE-WS-10 [P0] — Từ kết quả kiểm tra sinh hạng mục sửa chờ duyệt

- **Cần làm:** mỗi phát hiện → task `REPAIR`, `PENDING_APPROVAL`, `source_type = DIAGNOSIS_FINDING`, chống trùng theo dòng kết quả (`report_item_id` unique); task `DIAGNOSIS` không vào tiền công báo giá.
- **Hiện tại:** đã có `task_type`, `source_type`, `approval_status`; FE tự tạo task từ findings. Chưa có ràng buộc chống trùng/idempotent ở BE.
- **Tham chiếu:** BE-P3-46 mục 4.

### BE-WS-11 [P0] — Duyệt theo từng mục & chặn thi công/checkout mục chưa duyệt

- **Hiện tại (đã có một phần):**
  - `assign` và `updateStatus` đã chặn task `PENDING_APPROVAL/REJECTED` (`JobTaskService.java:341-347`, `265-272`).
  - **Nhưng** tổng tiền báo giá vẫn cộng task `PENDING_APPROVAL` (chỉ loại `CANCELLED/REJECTED`, `ServiceQuotationService.java:71-77`) → báo giá phình phần chưa duyệt.
  - `JobTaskService.approve` chỉ cho `CUSTOMER` (`JobTaskService.java:481-487`); staff không ghi nhận đồng ý tại quầy.
  - Duyệt báo giá là duyệt **cả báo giá một lần** (`ServiceQuotationService.approve` set `APPROVED`), `PARTIALLY_APPROVED` chỉ là trạng thái đầu vào; chưa có quyết định từng dòng.
  - `checkout` bắt buộc có báo giá `APPROVED` toàn bộ (`JobCardService.java:834-840`).
  - Job Card vẫn chuyển `IN_PROGRESS` dù còn task chờ duyệt (không kiểm ở cấp phiếu).
- **Cần làm:**
  - API duyệt/từ chối từng mục gắn `report_item_id`/task, chống lệch dòng; trả `approvalReason`, `decidedAt`, `decidedBy`, `decisionSource (CUSTOMER_PORTAL/STAFF_ON_BEHALF)`.
  - Cho `SERVICE_ADVISOR` ghi nhận khách đồng ý trực tiếp tại quầy (audit), tôn trọng chốt 66: nếu báo giá đang `SENT_TO_CUSTOMER` và khách đã có portal → chỉ `CUSTOMER` được duyệt, trả 409 `CUSTOMER_ACTION_REQUIRED`.
  - Tổng báo giá/tiền công chỉ gồm mục `APPROVED/NOT_REQUIRED`; job card không sang `IN_PROGRESS`/checkout khi còn mục `PENDING_APPROVAL`.
  - Khoá sửa quyết định sau khi khách chốt (mở lại phải có quyền quản lý + audit).
- **Tham chiếu:** BE-P3-46 mục 5, BE-P3-43 mục 3/8, `WORKSHOP_BE_TASKS_INSPECTION_2026-12-11.md` 11.1.

### BE-WS-12 [P1] — Không áp giá gói/phí kiểm tra cho nhánh GENERAL_REPAIR

- **Cần làm:** không tạo dòng gói/phí kiểm tra trong báo giá nhánh sửa chữa chung; mọi hạng mục sinh từ kết quả kiểm tra.
- **Tham chiếu:** BE-P3-46 mục 6.

## 3. Gói bảo dưỡng / gói kiểm tra & duyệt theo gói

### BE-WS-13 [P0] — Phần trong gói coi như đã duyệt

- **Hiện tại:** `ReceptionService.createItem` để mọi item `PENDING_APPROVAL`, kể cả dòng `MAINTENANCE_PACKAGE`; `JobCardService.createTasksFromReception` map nguyên trạng thái (`resolveTaskApprovalStatus`, `JobCardService.java:429-437`). Không có cờ `packagePreapproved`/`packageExtras`.
- **Cần làm:**
  - Item/task thuộc gói → `NOT_REQUIRED` (đã duyệt theo booking), mọi item ngoài gói (kể cả kiểm tra/chẩn đoán phát sinh) → `PENDING_APPROVAL`.
  - Cho `INTAKE → CUSTOMER_APPROVED` (bỏ qua `QUOTED`) khi phiếu chỉ có hạng mục gói, hoặc tự sinh báo giá gói `APPROVED` với `customer_approved_at` = thời điểm đặt lịch và nguồn duyệt ghi rõ.
  - `checkout` chấp nhận consent gói khi không có báo giá (bỏ `QUOTATION_NOT_APPROVED` cho nhánh gói không phát sinh).
  - Trả `packagePreapproved`, `packageExtras`, `sourceBookingPackageId` trong DTO Reception/Job Card.
  - Thêm `service_request_items.approval_origin` (`IN_PACKAGE / RECEPTION_ADDON / INSPECTION_FINDING / EXTRA_WORK`); cho phép tạo mục `IN_PACKAGE` với `NOT_REQUIRED` — hiện BE gán mọi mục `PENDING_APPROVAL` và không nhận `NOT_REQUIRED`.
  - Danh sách chờ duyệt của khách loại mục `NOT_REQUIRED` (hoặc trả kèm cờ để FE không hiện nút duyệt); mục lẻ tại quầy trả `amount/estimated_amount` để khách thấy giá trước khi duyệt.
- **Nghiệm thu:** gói không phát sinh → 1 thao tác sang `CUSTOMER_APPROVED` và thanh toán được; có phát sinh → phần gói vẫn chạy, phần phát sinh chờ duyệt; không phiếu nào sang Thi công/thanh toán khi còn phần phát sinh chưa duyệt.
- **Tham chiếu:** BE-P3-43 mục 1/3/4/5/8; `WORKSHOP_BE_TASKS_INSPECTION_2026-12-11.md` 12.2.

### BE-WS-14 [P1] — Snapshot chi tiết gói trong DTO Reception

- **Hiện tại:** DTO chỉ có dòng gói (`MAINTENANCE_PACKAGE` + `itemCode`), không trả thao tác/phụ tùng/giá đã chốt; FE phải ghép từ `GET /maintenance-packages?model=` theo `modelCode` và bị lệch nếu catalog đổi.
- **Cần làm:** trả snapshot thao tác/mã/giờ/đơn giá (hoặc snapshot lúc đặt lịch) trong DTO Reception; thống nhất dòng gói `NOT_REQUIRED`.
- **Tham chiếu:** BE-P3-43 mục 2/7.

### BE-WS-15 [P1] — Cho thêm hạng mục sau khi Reception đã RECEIVED

- **Hiện tại:** `ReceptionService.requireMutable` chỉ nhận `CHECKING/WAITING` (`ReceptionService.java:897-900`); thêm item sau chốt trả 409 `RECEPTION_NOT_OPEN` (FE đã gặp khi bấm «Thêm & gửi khách duyệt»).
- **Cần làm:** nếu nghiệp vụ cần bổ sung sau chốt, cho `POST /receptions/{id}/items` khi `RECEIVED` (kèm audit/người thêm).
- **Tham chiếu:** BE-P3-43 mục 6.

### BE-WS-16 [P0] — Danh mục & báo giá gói kiểm tra (catalog + quote API)

- **Hiện tại:** không có bảng/endpoint gói kiểm tra; gói, phạm vi, giá, chính sách giảm đang hard-code trong FE.
- **Cần làm (theo `WORKSHOP_BE_TASKS_INSPECTION_2026-12-11.md`):**
  - Bảng `inspection_groups`, `inspection_group_items`, `inspection_packages`, `inspection_package_groups`, `inspection_package_prices`, `inspection_fee_rules` (có `active`, hiệu lực theo thời gian, không xoá cứng).
  - `GET /inspection-packages?active=true`, `GET /inspection-packages/{code}`, `GET /inspection-groups`.
  - `POST /inspection-packages/{code}/quote` trả `systemCount, base, extra, discount, payable, policy`; giá theo số hệ thống: `minSystems`, `includedSystems`, `extraSystemPrice`, **không trần** số hệ thống.
  - Gắn vào lịch hẹn/tiếp nhận: `inspection_package_id`, `inspection_system_codes`, `inspection_fee_quoted` (snapshot giá tại thời điểm).
  - Khi bàn giao Job Card của gói kiểm tra: tự tạo **mỗi nhóm hệ thống một task `DIAGNOSIS`** (`approval_status = NOT_REQUIRED`, source `INSPECTION_PACKAGE`), mang triệu chứng khách khai + dặn dò cố vấn; không tính tiền công và không đưa vào danh sách khách phải duyệt lại.
  - Đổi gói sau bàn giao: hủy task kiểm tra `PENDING` cũ và tạo lại theo gói mới trong cùng transaction (chi tiết BE-WS-20).
- **Xung đột cần chốt:** chốt 57 (09/12) dùng hạ tầng `service_operations` mã `INSPECTION_FEE`, không thêm bảng; tài liệu 11/12 lại yêu cầu bảng gói/giá theo hệ thống. Cần chọn một nguồn giá duy nhất trước khi code.
- **Tham chiếu:** inspection mục 2.1, 4.1, 12.1; BE-P3-39 (bản 09/12) — phần `requestMode` + `INSPECTION_FEE` đã có.

### BE-WS-17 [P0] — Trạng thái `INSPECTING` / `INSPECTION_COMPLETED` + `resolution`

- **Hiện tại:** whitelist trạng thái không có `INSPECTING/INSPECTION_COMPLETED` (`JobCardService.java:649-653`); transition chỉ `INTAKE→QUOTED→CUSTOMER_APPROVED→IN_PROGRESS→...` (`886-895`); `job_cards` không có `resolution`.
- **Cần làm:** thêm trạng thái + transition `INTAKE→INSPECTING→QUOTED` và **`QUOTED→INSPECTING`** (mở lại khi khách từ chối/duyệt một phần để sửa và báo giá lại); cho sửa/ghi kết quả task khi Job Card `INSPECTING` (bổ sung trạng thái này vào danh sách cho phép mutate); `INSPECTION_COMPLETED` chỉ khi có báo cáo kiểm tra, `resolution = INSPECTION_ONLY`, có `fee_payable`, không còn hạng mục sửa mở; không bắt QC/thanh toán như `COMPLETED` nhưng phải có chứng từ thu phí.
- **Tham chiếu:** inspection mục 3; BE-P3-50 (09/12).
- **FE tạm:** gọi `PATCH /status = INSPECTION_COMPLETED`; lỗi thì giữ `INTAKE` + marker.

### BE-WS-18 [P1] — Báo cáo kiểm tra có cấu trúc + quản đốc nghiệm thu

- **Cần làm:** `inspection_reports` (snapshot gói/giá/giảm/phí, `resolution`, người/thời điểm nghiệm thu) và `inspection_report_items` (nhóm, hạng mục, kết quả `PASS/NEEDS_WORK/NOT_CHECKED`, ghi chú, đề xuất tên/giờ/giá).
- API: tạo báo cáo idempotent; `PUT`/`PATCH` items; `POST .../foreman-accept` chỉ `FOREMAN_QC`; `POST .../inspection-resolution`; `POST .../repair-tasks` (idempotent theo `report_item_id`); `GET .../inspection-report`; `GET .../inspection-report.pdf`.
- Khoá sửa sau nghiệm thu/khách chốt; 409 khi hai người cùng sửa.
- **Tham chiếu:** inspection mục 2.3, 4.3, 11.6.

### BE-WS-19 [P1] — Uỷ quyền phát sinh giữa chừng

- **Cần làm:** `inspection_authorizations` + API tạo/duyệt/từ chối/đọc; trạng thái `PENDING/APPROVED/REJECTED/EXPIRED`; cố vấn tạo, khách quyết qua portal, staff chỉ ghi hộ khi có xác nhận; chặn thi công phần chưa được duyệt.
- **Tham chiếu:** inspection mục 2.3, 4.4, 11.1; BE-P3-09 (03/12) liên quan báo giá phát sinh.

### BE-WS-20 [P2] — Các phần hoàn thiện của luồng kiểm tra

- Hẹn sửa ngày khác: `deferred_repair`, `resolution_note`; API tra báo cáo gần nhất theo VIN và copy kết quả sang Job Card mới (`previous_report_id`).
- Phát hiện ngoài phạm vi gói: cờ `is_out_of_scope`/nhóm `OTHER`; báo cáo khách tách «trong gói» / «ngoài gói».
- Override phí kiểm tra: quyền `SERVICE_MANAGER/FOREMAN_QC`, lý do bắt buộc, audit giá cũ/mới; hoá đơn dòng `INSPECTION_FEE` giữ snapshot.
- Đổi gói sau bàn giao: `PATCH /job-cards/{id}/inspection-package` nguyên tử, chỉ khi chưa có kết quả/nghiệm thu, 409 nếu đã kiểm tra một phần.
- Cảnh báo an toàn chính thức trên Job Card: `safety_warning`, `customer_acknowledged_at`.
- Báo cáo doanh thu tách phí kiểm tra / tiền sửa chữa, dùng snapshot giá.
- **Tham chiếu:** inspection 11.2–11.9.

## 4. Dữ liệu bàn giao & phiếu in

### BE-WS-21 [P1] — Cột thật thay marker `[WORKSHOP-FLOW]` + endpoint phiếu bàn giao

- **Hiện tại:** FE dựng lại phiếu bàn giao từ `GET /receptions/{id}` + Job Card tìm theo VIN rồi đọc marker trong `initial_symptoms`. Job Card **đã có `reception_id`** (migration 026) và **`promised_at`** (04_workshop.sql) nhưng chưa có request nào ghi `promised_at`; các cột nghiệp vụ khác vẫn thiếu.
- **Cần làm (cột thật):**
  - `request_mode VARCHAR(24)` với 3 giá trị `INSPECTION / INSPECTION_WITH_REPAIR / REPAIR_ON_REQUEST`; nhận ở `from-reception`, `from-appointment`, `PATCH /job-cards/{id}`; kế thừa `appointment.requestMode` khi tạo; trả trong `JobCardResponse`; sai → 400 `INVALID_REQUEST_MODE`.
  - Ghi được `promised_at` ở các request trên: quá khứ → 422 `PROMISED_AT_IN_PAST`; gửi `null` để xoá.
  - `advisor_handoff_note TEXT` (≤2000) + `keys_received BOOLEAN DEFAULT FALSE`; nhận ở 3 request trên, trả trong response, ghi `job_card_change_logs`.
  - `handed_off_at`, `handed_off_by`; snapshot gói (`inspection_package_code`, `inspection_system_codes`, `inspection_fee`, ghi chú chính sách).
- **Reception:** thêm `HANDED_OFF/CLOSED` (hoặc endpoint đánh dấu) để chặn bàn giao trùng.
- **API:** `GET /job-cards/{id}/handover-sheet` (hoặc `/receptions/{id}/handover`) trả đúng dữ liệu đã chốt để in lại/PDF; lý tưởng render PDF server-side.
- **Tham chiếu:** inspection 12.5; BE-P3-47/48/49 (09/12).

## 5. Quầy khách, lịch hẹn & tra cứu (tồn đọng nhỏ)

### BE-WS-22 [P2] — Trả `reminderGraceMinutes` trong DTO lịch hẹn

- **Hiện tại:** property `workshop.appointment.reminder-grace-minutes` (`AppointmentService.java:84-85`) nhưng DTO chỉ có `noShowGraceMinutes`, `arrivalToleranceMinutes` (`AppointmentResponseDTO.java:33-34`); FE hard-code “60 phút”.
- **Tham chiếu:** `WORKSHOP_BE_TASKS_FE_CONSOLIDATION_2026-12-10.md` mục 2.2.

### BE-WS-23 [P1] — Validate `modelCode` khi tạo hồ sơ xe tại quầy

- **Hiện tại:** `VehicleService.create` chỉ kiểm brand/model/năm/km/biển số, **bỏ qua** `VehicleModelCodes.SUPPORTED` (`VehicleService.java:83-113`); gọi API trực tiếp có thể tạo mã lạ rồi đặt lịch trả 422.
- **Cần làm:** validate như `AppointmentService`, trả 422 `VEHICLE_MODEL_CODE_UNSUPPORTED`.
- **Tham chiếu:** 12-10 mục 2.1.

### BE-WS-24 [P2] — Tra khách tại quầy theo VIN/biển số

- **Hiện tại:** `GET /customers` chỉ nhận `phone/name` (`WorkshopCustomerDirectoryController.java:38-43`).
- **Cần làm:** thêm `vin/licensePlate` hoặc endpoint tra ngược xe → chủ xe.
- **Tham chiếu:** 12-10 mục 2.4.

### BE-WS-25 [P2] — Lý do duyệt/từ chối trên `job_tasks`

- **Hiện tại:** `JobTask` không có `approvalReason/approvalDecidedAt` (chỉ lưu change log); khách quay lại không thấy lý do mình đã nêu.
- **Cần làm:** thêm cột hoặc endpoint đọc change log riêng cho khách.
- **Tham chiếu:** 12-10 mục 2.3.

### BE-WS-26 [P1] — Tách xác thực hai chặng cho danh bạ khách

- **Hiện tại:** workshop xác thực Basic (dev) nhưng chuyển tiếp nguyên `Authorization` sang identity, nơi bắt buộc Bearer JWT (`RestIdentityCustomerClient` → `/api/v1/internal/customers/**`); Basic-only sẽ 401 ngay ở workshop.
- **Cần làm:** đọc token người dùng từ header riêng (vd `X-User-Authorization`) và chuyển tiếp, hoặc dùng service-to-service token cấu hình sẵn. Đây là hạn chế cấu hình dev, không phải lỗi FE, nhưng cần chốt để chạy Basic-only.
- **Tham chiếu:** 12-10 mục 2.5.

## 5A. Bổ sung sau rà soát luồng 09/12 (mới thêm 11/12)

### BE-WS-27 [P0] — Tự chuyển Job Card khi khách duyệt báo giá; mở lại khi từ chối

- **Hiện tại:** `ServiceQuotationService.approve` chỉ set quotation `APPROVED/PARTIALLY_APPROVED` (`ServiceQuotationService.java:233`), không đổi Job Card; `QUOTED→CUSTOMER_APPROVED` chỉ đi được bằng PATCH tay (`JobCardService.java:889`) nhưng FE không có màn hình chuyển → thẻ kẹt cột “Chờ phân công”, quản đốc không kéo sang Thi công.
- **Cần làm:**
  - Khi quotation `APPROVED/PARTIALLY_APPROVED` và Job Card `QUOTED` → set `CUSTOMER_APPROVED` **trong cùng transaction**, ghi status history `changed_by = CUSTOMER`.
  - Khi gửi báo giá (`DRAFT→SENT_TO_CUSTOMER`), set Job Card `INTAKE→QUOTED` cùng transaction (hiện FE gọi 2 API, lỗi giữa chừng để lại trạng thái lệch).
  - Khi quotation `REJECTED`, cho `QUOTED→INSPECTING/INTAKE` để sửa hạng mục và báo giá lại, mở khóa task đang bị `JOB_CARD_QUOTATION_LOCKED` (gắn BE-WS-17).
- **Nghiệm thu:** khách duyệt → Kanban kéo được sang Thi công ngay; khách từ chối → cố vấn sửa được hạng mục.
- **Tham chiếu:** BE-P3-52; `WORKSHOP_FLOW_BOOKING_TO_JOBCARD_2026-12-09.md` mục 5.1.

### BE-WS-28 [P0] — Giờ công/đơn giá task từ danh mục + dòng phí kiểm tra

- **Hiện tại:** `createTasksFromReception` luôn set `standardLaborHours = 0`, `hourlyRate = 0`, kể cả `OPERATION`/`MAINTENANCE_PACKAGE` có `itemCode` (`JobCardService.java:384-386`) → báo giá tiền công 0; làn chỉ kiểm tra không có dòng phí.
- **Cần làm:**
  - Task sinh từ reception `OPERATION`/`MAINTENANCE_PACKAGE` có `itemCode` khớp `service_operations` → tra và set `taskName/standardLaborHours/hourlyRate` theo danh mục (giống nhánh `operationCode` khi tạo task).
  - `REPAIR` không có mã giữ 0 để cố vấn nhập.
  - Làn `requestMode = INSPECTION` tự tạo task `DIAGNOSIS` gắn mã `INSPECTION_FEE` có giá (theo chốt 57) để báo giá không còn 0đ.
- **Nghiệm thu:** phiếu có thao tác dịch vụ → tiền công đúng danh mục; làn chỉ kiểm tra có dòng phí.
- **Tham chiếu:** BE-P3-53; FLOW doc mục 5.5; BE-WS-16 (nguồn giá).

### BE-WS-29 [P1] — Đồng bộ duyệt hạng mục → task khi Job Card đã tạo

- **Hiện tại:** `ReceptionService.approveItem` chỉ cập nhật item, không chạm `job_tasks` (`ReceptionService.java:470-501`); mapping `approval_status` chỉ chạy một lần lúc tạo Job Card (`JobCardService.java:429-437`) → khách duyệt sau khi tạo vẫn `PENDING_APPROVAL`, quản đốc không phân công được.
- **Cần làm:** khi item `ACCEPTED/REJECTED`, cập nhật task có `source_request_item_id = itemId`: `ACCEPTED→APPROVED`, `REJECTED→REJECTED` (hoặc `CANCELLED`), giải phóng/khóa phân công tương ứng; ghi change log.
- **Tham chiếu:** BE-P3-55; FLOW doc mục 5.8.

### BE-WS-30 [P2] — Giữ cả mô tả và ghi chú chẩn đoán khi sinh task

- **Hiện tại:** `task.notes = description ?? diagnosisNote`, nên nhập cả hai thì mất ghi chú chẩn đoán (`JobCardService.java:392`).
- **Cần làm:** ghép cả hai (mô tả + “Kết quả chẩn đoán: …”) hoặc tách trường riêng; không đổi dữ liệu cũ.
- **Tham chiếu:** FLOW doc mục 5.6.

## 5B. Bảo hành & triệu hồi — bổ sung 11/12 (FE đã dựng luồng, BE còn thiếu)

### BE-WS-31 [P0] — Nguồn chi trả theo từng hạng mục (`billing_party`)

- **Hiện tại:** `job_tasks` không có nguồn chi trả; mọi task đều vào báo giá/tiền công như nhau. FE đang đánh dấu việc bảo hành/triệu hồi bằng `task_type = RECALL` hoặc tiền tố `[BẢO HÀNH]`/`[TRIỆU HỒI]` và 0đ — chỉ là quy ước hiển thị, BE không hiểu.
- **Cần làm:**
  - `job_tasks.billing_party VARCHAR(16) NOT NULL DEFAULT 'CUSTOMER'` (`CUSTOMER / WARRANTY / RECALL`), nhận khi tạo/sửa task; task `WARRANTY/RECALL` bắt buộc 0đ và không chờ khách duyệt.
  - `job_cards.billing_mode` suy ra: `CUSTOMER_PAY` (có ít nhất 1 task khách trả), `WARRANTY_ONLY`, `RECALL_ONLY`, `MIXED` (chính sách + phát sinh khách trả).
  - Tổng báo giá/tiền công/hoá đơn chỉ cộng task `CUSTOMER`; task chính sách vẫn phân công/thi công/QC bình thường nhưng không xuất hiện trong danh sách khách duyệt.
  - `checkout` với Job Card `WARRANTY_ONLY/RECALL_ONLY` cho tổng 0đ hợp lệ; `MIXED` chỉ thu phần `CUSTOMER`.
  - Trả `billingParty` từng task + `billingMode` trong DTO Job Card.
- **Nghiệm thu:** Job Card triệu hồi chỉ có task 0đ ⇒ báo giá tổng 0đ, không có dòng khách duyệt; Job Card có phát sinh ⇒ khách chỉ thấy/duyệt dòng khách trả.

### BE-WS-32 [P0] — Gắn Job Card với chiến dịch triệu hồi + ghi nhận hoàn tất

- **Hiện tại:** `recall_campaign_vins` có trạng thái mời/hoàn tất nhưng **không liên kết Job Card**; `checkStaffRecallByVin` chỉ đọc; không có API ghi nhận đã xử lý xong. Bàn giao xong Job Card không cập nhật chiến dịch.
- **Cần làm:**
  - `job_cards.recall_campaign_id`, `job_cards.recall_campaign_vin_id` (nullable, FK); nhận ở `from-reception/from-appointment`; validate VIN thuộc chiến dịch, chiến dịch `ACTIVE` (hoặc cho phép chiến dịch đã đóng kèm cảnh báo).
  - Khi Job Card `COMPLETED` (bàn giao xong) và có `recall_campaign_vin_id` → cập nhật `recall_campaign_vins.completion_status = COMPLETED`, `completed_at`, `job_card_number` trong cùng transaction, idempotent (gọi lại không đổi dữ liệu).
  - `INSPECT_AND_REPLACE/REPLACE_ALL` cần liên kết phiếu xuất kho phụ tùng thu hồi (Parts service) trước khi cho hoàn tất; thiếu phụ tùng → chặn 409 kèm mã.
  - `GET /recalls/campaigns/{id}/affected-vehicles` bổ sung `jobCardNumber/completedAt`; trả `recallCampaign` trong DTO Job Card.
- **Nghiệm thu:** hoàn tất Job Card triệu hồi ⇒ VIN chuyển “Đã xử lý” trên trang chiến dịch; xử lý lặp không tạo trùng.

### BE-WS-33 [P0] — Gắn claim bảo hành với Job Card + kiểm hạn/KM phía server

- **Hiện tại:** `warranty_claims` không có `job_card_id`, không có luồng duyệt; FE tự gọi `POST /warranty-claims` rồi đánh dấu task `[BẢO HÀNH]`. Không có kiểm tra chính sách (hạn bảo hành/hạn mức km) ở server.
- **Cần làm:**
  - `job_cards.warranty_claim_id` (nullable, FK) + `warranty_claims.job_card_id`; nhận khi tạo Job Card hoặc gắn sau; một claim mở chỉ gắn một Job Card đang mở.
  - API xác định chính sách: `GET /vehicles/{vin}/warranty-policy` trả `eligible`, `endDate`, `kmLimit`, `currentMileage`, `kmRemaining`, `reason`; server kiểm lại khi tạo Job Card bảo hành — hết hạn/vượt km → 422 `WARRANTY_EXPIRED` (trừ khi có override quản lý + lý do).
  - Vòng đời claim: `OPEN → PENDING_APPROVAL → APPROVED/REJECTED → COMPLETED/CLOSED`; chỉ `WARRANTY_SPECIALIST` (hoặc manager) duyệt; task bảo hành chỉ thi công khi claim `APPROVED` (hoặc cho phép song song kèm cảnh báo — cần chốt).
  - Tái sử dụng claim đang mở theo VIN (idempotent) thay vì tạo trùng; snapshot `warranty_end_date` tại thời điểm tiếp nhận để phiếu in giữ đúng căn cứ.
  - Tổng tiền bảo hành chi trả trả riêng (không nằm trong số khách phải trả) để Finance đối soát công nợ với hãng.
- **Nghiệm thu:** xe hết hạn bảo hành → tạo Job Card `WARRANTY_CLAIM` trả 422; claim APPROVED → task bảo hành phân công được; claim REJECTED → task không vào thi công, cố vấn chuyển khách trả.

### BE-WS-34 [P0] — Báo giá/quyết toán 0đ và bàn giao cho Job Card chính sách

- **Hiện tại:** `checkout` bắt buộc quotation `APPROVED` (`JobCardService.java:834-840`); `handover` chỉ chạy từ `PAYMENT_PENDING`; FE phải gọi `INTAKE→QUOTED→CUSTOMER_APPROVED` thủ công rồi mô phỏng thu tiền. Với Job Card chỉ có việc bảo hành/triệu hồi, không có khoản khách trả nên không thể lập báo giá/thu tiền theo luồng thường.
- **Cần làm:**
  - Cho `INTAKE → CUSTOMER_APPROVED` (bỏ `QUOTED`) khi `billing_mode = WARRANTY_ONLY/RECALL_ONLY`, tương tự nhánh gói bảo dưỡng (BE-WS-13), ghi status history nguồn `POLICY_PREAPPROVED`.
  - `POST /job-cards/{id}/checkout` với job chính sách: không cần quotation khách duyệt; tạo hoá đơn tổng 0đ (hoặc chỉ phần `CUSTOMER` nếu `MIXED`) và chuyển `PAYMENT_PENDING`.
  - `handover` với hoá đơn 0đ: không yêu cầu `FINANCE_CASHIER` xác nhận thu tiền; cho `PAYMENT_PENDING → COMPLETED` trực tiếp, ghi audit “miễn thu theo chính sách”.
  - Giữ nguyên luồng cũ khi `billing_mode = CUSTOMER_PAY` hoặc `MIXED` có phần khách trả.
  - Áp quyền xem phiếu theo BE-WS-05 cho cả job chính sách (KTV chỉ thấy khi được phân công).
- **Nghiệm thu:** Job Card triệu hồi 0đ đi trọn `INTAKE → CUSTOMER_APPROVED → IN_PROGRESS → QC → PAYMENT_PENDING → COMPLETED` không cần báo giá khách; Job Card có phát sinh vẫn chặn checkout khi phần khách trả chưa duyệt/thanh toán.

### BE-WS-35 [P1] — DTO chính sách cho Reception/Job Card, thay marker FE

- **Hiện tại:** FE mang `verifyBranch`, `recallCampaignId/Name`, `recallRemedyType`, `warrantyClaimId`, `warrantyEndDate`, `verifiedAt`, `verifyNote`, `customerPayExtras` trong marker `[WORKSHOP-FLOW]`; dữ liệu chính sách không được BE lưu/kiểm.
- **Cần làm:**
  - `GET /receptions/{id}/service-policy?vin=` (hoặc gộp trong DTO Reception) trả: danh sách chiến dịch triệu hồi chứa VIN (ACTIVE trước), trạng thái bảo hành + hạn/km, claim đang mở; FE bỏ bước tự suy đoán.
  - `POST /job-cards/from-reception` nhận `policyBranch (WARRANTY/RECALL)`, `recallCampaignId`, `warrantyClaimId`, `customerPayExtras`; server validate và lưu cột thật (BE-WS-31/32/33), trả lại trong `JobCardResponse`.
  - Ghi `verified_by/verified_at` và lý do chọn nhánh vào change log; không nhận nhánh/claim từ body nếu không khớp chính sách server đã xác định (trừ quyền override).
  - Phiếu bàn giao/PDF dùng dữ liệu cột thật thay marker; bỏ parser marker khi BE đã trả đủ field.
- **Nghiệm thu:** tạo Job Card bảo hành/triệu hồi từ reception có DTO chính sách; reload trang vẫn giữ đúng nhánh/claim/chiến dịch mà không cần marker.

## 6. Tồn đọng cũ đã đối chiếu code (vẫn mở)

| Mã cũ | Nội dung | Trạng thái code hiện tại | Ưu tiên |
|---|---|---|---|
| BE-P3-01 | Công khai GET bảng giá | `GET /maintenance-packages`, `/service-operations` vẫn `authenticated()` (`SecurityConfig.java:135-138`) | P2 |
| BE-P3-02 | Trả phụ tùng của gói bảo dưỡng | Không có entity/API đọc `maintenance_package_model_parts` | P2 |
| BE-P3-03 | Chốt VAT/ý nghĩa giá | Chưa có field `vatIncluded`/quyết định | P2 (nghiệp vụ) |
| BE-P3-06 | KTV tạo hạng mục phát hiện | `POST .../tasks` vẫn chỉ advisor/foreman (`SecurityConfig.java:170`); `technician-tasks` đã có | P1 (gộp BE-WS-06) |
| BE-P3-07 | Sửa/xoá task; chặn DRAFT ở nguồn | PATCH task có cho advisor/foreman, chưa cho KTV; khách vẫn đọc được quotation DRAFT (`ServiceQuotationService.getByJobCard`) | P1/P2 |
| BE-P3-08 | Task nháp, quản đốc chốt | Chưa có trạng thái `DRAFT`/`confirmed_by` | P2 |
| BE-P3-09 | Báo giá phát sinh/điều chỉnh | Chưa có `quotation_type`/`parent_quotation_id`; báo giá vẫn tổng luỹ kế | P1 (gộp BE-WS-19) |
| BE-P3-11 | Chỉ KTV đổi trạng thái task | Advisor/foreman vẫn được `status/complete` (`SecurityConfig.java:178-180`) | P1 |
| BE-P3-12 | Danh sách cố vấn/quản đốc | Chưa có `GET /personnel`; FE không còn dùng | P3 |
| BE-P3-13 | QC fail quay lại thi công | Không có `QC_PENDING → IN_PROGRESS`, task `FINISHED` không mở lại | P1 |
| BE-P3-14 | Finance xác nhận thu tiền dịch vụ | Không có `POST /job-cards/{id}/payment-confirm`; `handover` chỉ kiểm trạng thái | P1 |
| BE-P3-15 | Gửi nhắc bảo dưỡng | Chỉ có GET reminders, không có POST/`remindedAt` | P2 |
| BE-P3-17 | Tải KTV theo ca | Không có `GET /technicians/workload` | P2 |
| BE-P3-18 | Trạng thái `WAITING_PARTS` | Không có | P2 |
| BE-P3-19 | Loại khoang & tay nghề KTV | Không có `bay_type`/skills | P2 |
| BE-P3-20 | Bảng điều độ khoang × giờ | Không có `dispatch-board`/`planned_start/end` | P2 |
| BE-P3-21 | Roster tuần + mapping tài khoản ↔ KTV | Không có API; FE lưu localStorage | P2 |
| Auto-assign | Gợi ý KTV/khoang tự động | Không có | P3 (tuỳ chọn) |

> Nhóm BE-P3-47…55 (09/12) đã đối chiếu: 47/48/49 → BE-WS-21; 50 → BE-WS-17; 51 → BE-WS-06; 52 → BE-WS-27; 53 → BE-WS-28; 54 → dòng BE-P3-12; 55 → BE-WS-29; 46 → BE-WS-08…12.

## 7. Không thuộc workshop-service

- **Parts service (P0/P1):** xem `PARTS_SERVICE_WORKSHOP_BE_NOTES.md` (Docker/migration/seed, `job_card_parts` vs `part_reservations`, contract lỗi 409, hoàn trả, backorder, catalog lookup, reservation hết hạn, service-to-service auth).
- **Identity:** xác thực danh bạ khách (BE-WS-26); chuẩn hoá `modelCode` trong `GET /vehicles/mine` (12.1b) nếu thuộc identity/vehicle-service.
- **Thông báo/realtime:** feed thông báo khách (`GET /customer/notifications`, read/read-all, badge theo menu, SSE/WebSocket) — 12.3, 11.8.

## 8. Câu hỏi cần chốt trước khi code

1. KTV phụ có giờ công riêng hay chia đôi giờ công hạng mục (ảnh hưởng lương)?
2. Thay KTV giữa chừng: chỉ task chưa bắt đầu đổi theo tổ mới, task `IN_PROGRESS` giữ người cũ?
3. `WAITING_PARTS` có xoá `primary_bay_id` hay chỉ đánh dấu khoang trống để giữ lịch sử?
4. Có phân biệt “thợ chính cố định theo khoang” với “KTV chính của xe”; BE có cảnh báo khi giao xe cho KTV ngoài khoang?
5. Sửa chữa chung: KTV ghi kết quả trực tiếp trên Job Card hay quản đốc nhập thay?
6. Khách duyệt một phần báo giá `GENERAL_REPAIR`: mục bị từ chối giữ ở version hiện tại hay tạo version mới?
7. **Nguồn giá kiểm tra:** dùng `service_operations` mã `INSPECTION_FEE` (chốt 57) hay bảng gói/giá theo hệ thống (tài liệu 11/12)? Cần chốt trước BE-WS-16.
8. Khi khách đã có portal và báo giá đang `SENT_TO_CUSTOMER`, staff có được ghi nhận duyệt hộ (`COUNTER`) không? (chốt 66 đang chặn → 409 `CUSTOMER_ACTION_REQUIRED`).
9. Reception sau bàn giao: thêm trạng thái `HANDED_OFF/CLOSED` hay giữ `RECEIVED` + cờ `handed_off_at`?

## 9. Bằng chứng & giới hạn

- Đối chiếu code tại HEAD `fcdb045`; commit BE cuối `2ead83e`; không có thay đổi backend trong working tree.
- Điểm code chính: `JobCardController.java:72-119`, `JobCardService.java:244-294/367-437/649-694/834-895`, `JobTaskService.java:250-382/481-521`, `SecurityConfig.java:170-180`, `ServiceQuotationService.java:68-122/202-259`, `ReceptionService.java:433-521/897-900`, `VehicleService.java:83-113`, `AppointmentResponseDTO.java`, `ReceptionItemDTO.java`, `ServiceRequestItem.java`.
- Không chạy Maven/test/build, không gọi DB, không khởi động service trong đợt này; các mục “nghiệm thu” là đề xuất kiểm thử, chưa có bằng chứng runtime.
- Tài liệu nguồn đã gộp: `WORKSHOP_BE_TASKS_2026-12-08.md`, `WORKSHOP_BE_TASKS_2026-12-09.md`, `WORKSHOP_BE_TASKS_BOOKING_RECEPTION_2026-12-09.md`, `WORKSHOP_BE_TASKS_RECEPTION_FLOW_2026-12-09.md`, `WORKSHOP_FLOW_BOOKING_TO_JOBCARD_2026-12-09.md`, `WORKSHOP_BE_TASKS_FE_CONSOLIDATION_2026-12-10.md`, `WORKSHOP_BE_TASKS_DISPATCH_2026-12-11.md`, `WORKSHOP_BE_TASKS_INSPECTION_2026-12-11.md`, `HUONG_DAN_QUY_TRINH_KIEM_TRA_THEO_GOI_2026-12-11.md`, `WORKSHOP_BE_TASKS_P3_2026-12-03.md`, `WORKSHOP_CUSTOMER_PORTAL_BE_NOTES.md`, `WORKSHOP_CUSTOMER_GAPS.md`, `PARTS_SERVICE_WORKSHOP_BE_NOTES.md` (chỉ giữ mục còn mở).
- Phụ lục D của `HUONG_DAN_QUY_TRINH_KIEM_TRA_THEO_GOI_2026-12-11.md` (9 mục “chờ hệ thống bổ sung”) đã map đủ: gói/giá → BE-WS-16; kết quả + nghiệm thu → BE-WS-18; trạng thái → BE-WS-17; duyệt hộ tại quầy → BE-WS-11; PDF → BE-WS-18; tra cứu VIN/doanh thu/quyền override → BE-WS-20; khoá & audit → BE-WS-18/20.
- Các tài liệu trước 08/12 (`WORKSHOP_BE_TASKS_P2_2026-12-01.md`, `WORKSHOP_TODO_2026-11-21.md`, ghi chú cổng khách 11/16) chỉ được rà các mục còn mở và gộp vào bảng §6; chưa kiểm lại từng dòng đã đóng.
