# Workshop — Phân công cấp xe: 1 khoang + 1–2 KTV (11/12/2026)

## Bối cảnh

- Ngày 11/12/2026 chủ dự án chốt: sau khi bàn giao Job Card cho quản xưởng, quản đốc phân **1 khoang + 1–2 KTV cho cả Job Card** (KTV chính bắt buộc, KTV phụ tuỳ chọn), không phân từng hạng mục.
- BE hiện tại chỉ có phân công ở cấp hạng mục `PATCH /job-cards/{jobCardId}/tasks/{taskId}/assignment`; Job Card không có cột khoang/KTV chính/phụ. Khối "Phân công xe" của FE phải gọi lặp từng hạng mục — không atomic.
- Luật bận hiện tại chặn mô hình này ngay từ hạng mục thứ 2, kể cả cùng một xe (chi tiết BE-P3-39 bên dưới).
- Lưu ý đường dẫn: `PATCH /api/v1/services/job-cards/{id}/assignment` **đã dùng** để gán cố vấn/quản đốc (`JobCardController` dòng 161). Đề xuất ban đầu của BE-P3-16 dùng lại path này sẽ xung đột — dùng `/dispatch` cho phân công khoang/KTV.
- FE 11/12: panel "Phân công xe · 1 khoang · 1–2 KTV" đã dựng đúng mô hình nhưng **khoá ghi** (form disabled + nút "Phân công cả xe" disabled) chờ API; tạm phân công từng hạng mục bên dưới (đã lọc hạng mục `PENDING_APPROVAL/REJECTED`); Kanban chặn kéo `CUSTOMER_APPROVED → IN_PROGRESS` khi xe chưa có khoang/KTV.

## BE-P3-16 (bổ sung 11/12/2026) — Phân công cấp xe atomic, có KTV phụ

Thay phần "Đề nghị" ngày 04/12 bằng hợp đồng dưới đây:

- **Endpoint mới:** `PATCH /api/v1/services/job-cards/{id}/dispatch`
- **Body:** `{ "bayId": number?, "leadTechnicianId": uuid, "helperTechnicianId": uuid? }`
  - `bayId` để trống: BE tự chọn khoang trống đầu tiên (giữ đề xuất 04/12) và trả khoang đã chọn; quản đốc chỉ định thì giữ đúng khoang đó.
  - `leadTechnicianId` bắt buộc; `helperTechnicianId` tuỳ chọn, phải khác KTV chính.
- **Quyền:** người gọi có `JOB_CARD_ASSIGN` (`FOREMAN_QC` hoặc manager).
- **Validate:**
  - Job Card ở `INTAKE`, `CUSTOMER_APPROVED` hoặc `IN_PROGRESS`; không có báo giá hiện hành `SENT_TO_CUSTOMER`/`PARTIALLY_APPROVED`.
  - KTV chính/phụ active, role `TECHNICIAN`; khoang active.
  - Không đụng hạng mục đã `IN_PROGRESS`/`FINISHED`/`CANCELLED`.
- **Hiệu ứng (1 transaction):**
  - Gán `technician_id = leadTechnicianId`, `bay_id = bayId`, `status = DISPATCHED` cho mọi hạng mục `PENDING/DISPATCHED` có `approval_status ∈ {NOT_REQUIRED, APPROVED}`.
  - Lưu tổ phân công ở cấp Job Card; hạng mục `PENDING_APPROVAL/REJECTED` **bỏ qua, không lỗi**, trả kèm danh sách.
  - Phát event `NEW_TASK_DISPATCHED` cho từng hạng mục như endpoint per-task hiện tại.
- **Response:** Job Card kèm `bayNumber`, `leadTechnicianName`, `helperTechnicianName`, `dispatchedTaskCount`, `skippedTasks[{taskId, taskName, approvalStatus}]`.
- **Schema (migration mới):** thêm trên `job_cards` — `primary_bay_id SMALLINT NULL`, `lead_technician_id UUID NULL`, `helper_technician_id UUID NULL` (FK tới `service_bays.id` / `workshop_personnel.id`, index theo `primary_bay_id`). Endpoint per-task giữ nguyên cho ngoại lệ chia việc và ghi đè cùng hàng.

## BE-P3-39 — Kiểm tra bận theo xe, không theo hạng mục

- Hiện `JobTaskService.assign` báo 409 ngay hạng mục thứ 2 của cùng xe:
  - `existsByTechnicianIdAndStatusInAndIdNot(technicianId, ["DISPATCHED","IN_PROGRESS","PAUSED"], taskId)` — task 1 vừa `DISPATCHED` đã chặn KTV ở task 2.
  - `existsByBayIdAndStatusInAndIdNot(bayId, [...], taskId)` — tương tự với khoang.
  - `ResourceAvailabilityService` cũng suy ra `BUSY` theo cách này nên FE thấy KTV "(đang bận)" ngay sau khi gán hạng mục đầu của chính xe đó.
- **Đề nghị:** khi kiểm tra bận, **bỏ qua các hạng mục thuộc cùng `job_card_id`** (KTV bận khi đang giữ **xe khác**). Áp dụng cho cả endpoint per-task lẫn `/dispatch`, và cho trạng thái `BUSY` trong `GET /technicians`, `GET /service-bays`.
- **Nghiệm thu:** lệnh có 3 hạng mục gán cùng 1 KTV + 1 khoang thành công liên tiếp; xe khác dùng cùng KTV/khoang vẫn 409; dropdown KTV không tự hiện "(đang bận)" do chính xe đang thao tác.

## BE-P3-40 — Gỡ phân công cấp xe

- FE chưa có thao tác gỡ; hiện PATCH per-task bỏ qua field null nên không xoá được KTV/khoang.
- **Đề nghị:** `DELETE /api/v1/services/job-cards/{id}/dispatch` (hoặc body `clear: true`):
  - Hạng mục `DISPATCHED` (chưa bắt đầu) → `PENDING`, xoá `technician_id`/`bay_id`.
  - Xoá `primary_bay_id`/`lead_technician_id`/`helper_technician_id` trên Job Card.
  - Chặn 409 nếu còn hạng mục `IN_PROGRESS`/`PAUSED`.

## BE-P3-41 — Chặn vào Thi công khi chưa phân công

- Hiện `updateStatus` không kiểm tra phân công: Job Card có thể sang `IN_PROGRESS` với 0 KTV/khoang. FE đã chặn mềm trên Kanban, nhưng API vẫn gọi thẳng được.
- **Đề nghị:** khi chuyển `CUSTOMER_APPROVED → IN_PROGRESS`, yêu cầu tồn tại ít nhất 1 hạng mục `DISPATCHED` hoặc tổ phân công cấp xe; nếu không trả 409 `DISPATCH_REQUIRED` với message hướng dẫn.

## BE-P3-42 — KTV nhận lệnh kiểm tra và tự ghi kết quả checklist

- Bối cảnh 11/12: chủ dự án yêu cầu phân khoang/KTV ngay ở bước "Kiểm tra xe", sau đó KTV thực hiện checklist 40 mục và ghi kết quả. Hiện luồng này bị chặn ở BE:
  - `SecurityConfig` dòng 170–175: `POST /job-cards/*/tasks` và `PATCH /job-cards/*/tasks/*` (ghi `notes`) chỉ cho `SERVICE_ADVISOR`/`FOREMAN_QC` → KTV bấm "Lưu kết quả kiểm tra" sẽ 403; chỉ cố vấn/quản đốc nhập được.
  - `PATCH /tasks/{taskId}/status|complete` đã cho `TECHNICIAN` nhưng không ghi được `notes`.
- **Đề nghị:**
  - Cho `TECHNICIAN` cập nhật `notes` của hạng mục được gán cho chính họ (ownership), khi Job Card ở `INTAKE`/`IN_PROGRESS`; không mở sửa giờ công/đơn giá. Hoặc endpoint chuyên dụng `PUT /api/v1/services/job-cards/{id}/inspection-results`.
  - Sau khi có `/dispatch` cấp xe: `GET /job-cards/technician-tasks` phải trả hạng mục `DISPATCHED` của tổ phân công (kể cả KTV phụ) để lệnh hiện trong "Việc của tôi".
  - Checklist lưu 9 nhóm = 9 lần PATCH mỗi lần bấm lưu; cân nhắc endpoint gộp để tránh 9 round-trip và lưu nửa chừng.
- **Nghiệm thu:** KTV được giao lệnh mở checklist, đánh 40 mục, bấm lưu → 200; KTV khác sửa lệnh đó → 403; quản đốc thấy kết quả, nghiệm thu và chuyển báo giá.

## BE-P3-43 — Gói bảo dưỡng: duyệt theo gói, không chờ khách duyệt lại phần trong gói

- Bối cảnh 11/12: khách đã chọn gói bảo dưỡng khi đặt lịch; chủ dự án chốt phần trong gói coi như khách đã duyệt phạm vi/giá, chỉ hạng mục phát sinh ngoài gói mới cần khách duyệt.
- Hiện BE:
  - `ReceptionService.createItem` để `ServiceRequestItem.approvalStatus` mặc định `PENDING_APPROVAL`, áp cho cả hạng mục `MAINTENANCE_PACKAGE` lẫn hạng mục phát sinh; `JobCardService.createTasksFromReception` map `PENDING_APPROVAL → PENDING_APPROVAL`. Vì vậy task gói cũng đang "chờ khách duyệt" như việc phát sinh, BE không phân biệt được phần nào đã duyệt theo gói.
  - `JobCardService.validateTransition` vẫn bắt buộc `INTAKE → QUOTED → CUSTOMER_APPROVED → IN_PROGRESS`, không có đường "duyệt theo gói"; FE phải PATCH trạng thái 2 lần.
  - Hạng mục gói đang là task 0 giờ/0đ, chưa bung thao tác có giá từ catalog, nên cổng gửi báo giá phía FE chặn (`Hạng mục chưa có giờ công`); muốn có báo giá gói để thu tiền phải nhập tay.
  - Chặn phân công/thi công phần phát sinh hiện chỉ nằm ở FE (panel phân công tự lọc task `PENDING_APPROVAL`); BE không chặn `IN_PROGRESS` hay thanh toán theo task chưa duyệt.
  - `checkout` yêu cầu báo giá `APPROVED` (`QUOTATION_NOT_APPROVED`) — phiếu gói không có bước khách duyệt báo giá sẽ vướng ở quyết toán.
  - DTO Reception/Reception Item chỉ có dòng gói (`MAINTENANCE_PACKAGE` + `itemCode`), không trả hạng mục chi tiết trong gói; FE phải ghép thêm từ `GET /maintenance-packages?model=` theo `modelCode` của VIN. Danh mục đổi về sau thì chi tiết hiển thị lệch so với gói khách đã đặt.
- **Đề nghị:**
  1. Cho phép `INTAKE → CUSTOMER_APPROVED` (bỏ qua `QUOTED`) khi Job Card chỉ có hạng mục gói và không có hạng mục phát sinh; hoặc tự sinh báo giá gói ở `APPROVED` ghi nhận consent từ lúc khách đặt gói (`customer_approved_at` = thời điểm đặt lịch/tiếp nhận, nguồn duyệt ghi rõ là đặt lịch).
  2. Bung gói thành các thao tác có mã/giờ/đơn giá từ catalog khi tạo Job Card, thay vì 1 task 0 giờ/0đ, để báo giá gói có số tiền thật.
  3. Hạng mục phát sinh ngoài gói giữ `approval_status = PENDING_APPROVAL`; BE chặn phân công và chặn sang `IN_PROGRESS`/thanh toán khi còn hạng mục phát sinh chưa duyệt.
  4. `checkout` chấp nhận báo giá gói đã duyệt theo consent đặt lịch để không vướng `QUOTATION_NOT_APPROVED`; giữ audit người/thời điểm duyệt cho thanh toán.
  5. Trả cờ `packagePreapproved`/`packageExtras` (hoặc `sourceBookingPackageId`) trong DTO Job Card/Reception thay vì FE đọc marker `[WORKSHOP-FLOW]` trong `initial_symptoms`.
  6. (Tuỳ chọn) Nếu nghiệp vụ cần bổ sung hạng mục sau khi đã chốt tiếp nhận, cho phép `POST /receptions/{id}/items` khi `RECEIVED` — hiện `ReceptionService.requireMutable` chỉ nhận `CHECKING`/`WAITING`, trả 409 `RECEPTION_NOT_OPEN` (FE đã gặp khi bấm «Thêm & gửi khách duyệt» sau chốt).
  7. Trả chi tiết gói (thao tác/mã/giờ công hoặc snapshot lúc đặt lịch) trong DTO Reception để khách và cố vấn thấy đúng hạng mục gói đã mua, không phụ thuộc danh mục hiện tại; đồng thời thống nhất cờ duyệt: hạng mục gói nên `NOT_REQUIRED`/đã duyệt theo booking, **mọi** hạng mục ngoài gói giữ `PENDING_APPROVAL` (kể cả kiểm tra/chẩn đoán phát sinh) — hiện BE mặc định `PENDING_APPROVAL` cho cả hai và FE đang tự bỏ qua trạng thái của dòng gói.
  8. (11/12 chốt nghiệp vụ) Giá gói kiểm tra/bảo dưỡng khách chọn khi đặt lịch coi như đã duyệt, gồm cả phí kiểm tra — không tạo báo giá riêng cho phần gói và không duyệt lại phí. Khi khách chọn sửa, báo giá chỉ dành cho hạng mục sửa/phát sinh mới; phần gói và phát sinh đã duyệt trước đó phải giữ nguyên, không đưa vào phần cần duyệt lại. Hiện BE tính tiền công từ toàn bộ `job_tasks` và duyệt cả báo giá một lần nên FE không tách được — đề nghị BE duyệt theo từng dòng (`PARTIALLY_APPROVED`) hoặc loại trừ task `APPROVED`/gói khỏi phần cần duyệt, và chấp nhận `checkout` theo consent gói khi không có báo giá.
- **Nghiệm thu:** gói không phát sinh → 1 thao tác sang `CUSTOMER_APPROVED` (hoặc báo giá gói tự duyệt) và thanh toán được; có phát sinh → phần gói vẫn chạy, phần phát sinh chờ khách duyệt trước khi thi công; không phiếu nào sang Thi công/thanh toán khi còn phần phát sinh chưa duyệt.

## BE-P3-44 — Ảnh hiện trạng không được chép từ Reception sang Job Card

- Hiện BE: `createStaffJobCardFromReception` chỉ tạo Job Card, không copy `reception_intake_photos` vào `job_card_intake_photos`; trang chi tiết Job Card đọc riêng bộ ảnh Job Card nên hiện "0 ảnh" dù phiếu tiếp nhận đã có ảnh.
- FE tạm xử lý 11/12: khi bàn giao, tải lại từng ảnh từ `photoUrl` của Reception và upload qua `POST /job-cards/{id}/intake-images` (best-effort, lỗi ảnh không chặn bàn giao); Job Card cũ chưa có ảnh thì trang chi tiết tạm hiển thị ảnh của phiếu tiếp nhận cùng VIN.
- **Đề nghị:** BE copy ảnh (hoặc tham chiếu cùng object MinIO) ngay trong `createStaffJobCardFromReception` để không phụ thuộc CORS/trình duyệt; trả về danh sách ảnh đã copy trong response Job Card.
- **Nghiệm thu:** phiếu tiếp nhận có 3 ảnh → mở Job Card từ phiếu đó thấy đủ 3 ảnh ở "Ảnh hiện trạng", không cần upload lại.

## BE-P3-45 — Quyền nhìn thấy Job Card: bàn giao → quản xưởng; phân công → KTV

Yêu cầu chủ dự án 11/12/2026:
- Cố vấn **bàn giao** phiếu thì quản xưởng mới thấy phiếu trong hàng đợi/Kanban.
- Quản đốc **phân công KTV** cho phiếu thì đúng KTV đó (chính hoặc phụ) mới thấy phiếu trong "Việc của tôi" và mở được chi tiết; KTV khác không thấy, gọi thẳng API cũng bị chặn.

Hiện BE:
- `JobCardController` dòng 79–106: `GET /job-cards` với staff (không phải customer) trả **toàn bộ** job card, không lọc vai trò → TECHNICIAN thấy mọi phiếu; `GET /job-cards/{id}` (dòng 112) cũng trả mọi phiếu cho staff.
- `GET /job-cards/technician-tasks` (dòng 72) đã lọc theo KTV đăng nhập nhưng KTV vẫn xem được toàn bộ danh sách phiếu qua endpoint trên; FE đang cấp `JOB_CARD_VIEW` cho TECHNICIAN nên hiện cả Kanban và danh sách lệnh.
- Bàn giao xưởng hiện là tạo Job Card từ Reception (`POST /job-cards/from-reception/{receptionId}`); chưa có cờ `handed_off_at` riêng, và `POST /job-cards` vẫn tạo phiếu trực tiếp không qua bàn giao.

Đề nghị:
1. Ghi nhận bàn giao: thêm `handed_off_at`, `handed_off_by` trên `job_cards` (giữ `foreman_id`); chỉ luồng bàn giao từ Reception/lịch hẹn được set. Nếu còn `POST /job-cards` tạo tay, phiếu ở trạng thái nháp và không xuất hiện trong hàng đợi xưởng cho tới khi bàn giao.
2. Lọc đọc theo vai trò ở mọi endpoint danh sách/chi tiết (`GET /job-cards`, lọc theo `status`, `GET /job-cards/{id}`, change-logs, dropdown chọn phiếu, Kanban dùng chung):
   - `SERVICE_ADVISOR`: phiếu mình tạo/bàn giao (mở rộng nếu cần theo chi nhánh).
   - `FOREMAN_QC`: phiếu đã `handed_off_at` (và/hoặc được gán `foreman_id`).
   - `TECHNICIAN`: chỉ phiếu mà mình là KTV chính/phụ của tổ phân công cấp xe (BE-P3-16) hoặc đang giữ ít nhất 1 hạng mục; không thuộc → 403/404 khi gọi chi tiết và không có trong danh sách.
   - `MANAGER`/`GM`/Admin: toàn bộ.
3. `GET /job-cards/technician-tasks`: giữ lọc theo người đăng nhập; sau `/dispatch` trả hạng mục `DISPATCHED` của cả KTV chính và KTV phụ; phiếu chưa bàn giao hoặc hạng mục chưa phân công không hiện.
4. Gỡ phân công (BE-P3-40): KTV bị gỡ không còn thấy phiếu trong danh sách/chi tiết (lịch sử đã hoàn thành có thể giữ riêng nếu nghiệp vụ cần).
5. (Tuỳ chọn) Phát event/thông báo khi bàn giao (tới quản đốc) và khi dispatch (tới KTV chính/phụ).

Nghiệm thu:
- Trước bàn giao: quản xưởng không thấy phiếu ở Kanban/hàng đợi; sau khi cố vấn bàn giao → thấy đúng phiếu đó.
- Quản đốc phân KTV A (chính) + B (phụ): cả A và B thấy phiếu trong "Việc của tôi" và mở được chi tiết; KTV C không thấy, gọi thẳng `GET /job-cards/{id}` và `GET /job-cards` → 403/không có dữ liệu.
- Gỡ phân công KTV A → A không còn thấy phiếu; quản đốc vẫn thấy.

## BE-P3-46 — Sửa chữa chung: chẩn đoán sơ bộ tại quầy → KTV kiểm tra → báo giá theo phát hiện

Yêu cầu chủ dự án 11/12/2026:
- Khách đặt **sửa chữa chung** không biết chính xác cần sửa gì; cố vấn chẩn đoán/kiểm tra sơ bộ tại quầy và ghi kết quả **cụ thể hơn** các luồng bảo dưỡng/gói kiểm tra vào phiếu, rồi bàn giao xưởng.
- Quản đốc phân KTV; KTV kiểm tra lại, ghi kết quả; cố vấn báo giá theo đúng phát hiện.
- Khách duyệt mục nào xưởng làm mục đó; mục không duyệt/không đồng ý thì không thi công, không tính tiền.
- Khác luồng bảo dưỡng/gói kiểm tra: **không có hạng mục/giá chốt trước**; mọi hạng mục sinh ra từ kết quả kiểm tra.

Hiện BE:
- `serviceType=GENERAL_REPAIR` đã có trên lịch hẹn/Job Card; `job_tasks.task_type` có `DIAGNOSIS`; `source_type=DIAGNOSIS_FINDING`; `approval_status` theo từng hạng mục; quotation có `PARTIALLY_APPROVED`.
- Reception chưa có trường chẩn đoán sơ bộ — chỉ có `check_in_note`, `safety_note`, mục `DIAGNOSTIC` + `diagnosis_note` theo từng mục.
- `POST /job-cards/{id}/tasks` cho tạo hạng mục `DIAGNOSIS` 0đ nhưng quyền ghi kết quả kiểm tra cho KTV còn hạn chế (xem BE-P3-42).
- Chưa có ràng buộc tầng trạng thái "chỉ thi công hạng mục khách đã duyệt" — mới chặn phân công hạng mục `PENDING_APPROVAL`.

Đề nghị:
1. Reception: thêm `preliminary_symptoms`, `preliminary_findings`, `preliminary_checks` (text[]), `diagnosed_by`, `diagnosed_at`; cho cập nhật khi phiếu `CHECKING/WAITING`; trả trong `GET /receptions/{id}` và in trên phiếu bàn giao (FE đang mang tạm trong marker `[WORKSHOP-FLOW]`).
2. Bàn giao phiếu `GENERAL_REPAIR`: BE bắt buộc có chẩn đoán sơ bộ, tự tạo ≥1 hạng mục `DIAGNOSIS` (0đ, `NOT_REQUIRED`) mang triệu chứng/đánh giá/chỉ định kiểm tra; chặn chuyển `QUOTED` khi chưa có kết quả kiểm tra.
3. KTV ghi kết quả: mở `PATCH /job-cards/{id}/tasks/{taskId}` cho KTV được phân công (chỉ hạng mục của mình, chỉ khi `DISPATCHED/IN_PROGRESS`), hoặc endpoint `PATCH .../diagnosis-result` trả kết quả có cấu trúc.
4. Kết quả kiểm tra → hạng mục: mỗi phát hiện thành task `REPAIR`, `PENDING_APPROVAL`, `source_type=DIAGNOSIS_FINDING`; hạng mục `DIAGNOSIS` không tính tiền công vào báo giá.
5. Duyệt theo mục: quotation `PARTIALLY_APPROVED` phải đánh dấu từng task `APPROVED/REJECTED`; BE chặn phân công/thi công/checkout với task `REJECTED` hoặc còn `PENDING_APPROVAL`; tổng tiền báo giá chỉ gồm mục khách duyệt.
6. Không áp giá gói/phí kiểm tra vào nhánh `GENERAL_REPAIR` (khác luồng gói bảo dưỡng/gói kiểm tra).

Nghiệm thu:
- Phiếu `GENERAL_REPAIR` chưa có chẩn đoán sơ bộ → BE chặn bàn giao (422) và không mở việc kiểm tra.
- Bàn giao → Job Card có hạng mục `DIAGNOSIS` chứa triệu chứng/đánh giá/chỉ định; quản đốc thấy và phân KTV.
- KTV ghi kết quả → cố vấn tạo hạng mục `REPAIR` và báo giá; khách duyệt 2/3 mục → chỉ 2 mục được phân công/thi công/checkout, mục còn lại giữ `REJECTED`/`PENDING_APPROVAL` và không vào tổng tiền.

## Câu hỏi cần chốt

1. KTV phụ có được ghi nhận giờ công riêng không, hay chia đôi giờ công của hạng mục (ảnh hưởng BE-P3-17 và tính lương)?
2. Khi thay KTV giữa chừng: chỉ hạng mục chưa bắt đầu đổi theo tổ mới, hạng mục `IN_PROGRESS` giữ người cũ — đúng chưa?
3. Khi `WAITING_PARTS` (BE-P3-18) nhả khoang: có xoá `primary_bay_id` luôn không, hay chỉ đánh dấu khoang trống để giữ lịch sử phân công?
4. Có cần phân biệt "thợ chính cố định theo khoang cả tuần" (roster BE-P3-21) với "KTV chính của xe" — BE có tự cảnh báo khi giao xe cho KTV không thuộc khoang đó không?
5. Sửa chữa chung: KTV ghi kết quả trực tiếp trên Job Card hay quản đốc nhập thay? (liên quan quyền ghi BE-P3-42)
6. Khách duyệt một phần báo giá `GENERAL_REPAIR`: mục bị từ chối giữ trong version hiện tại hay phải tạo version báo giá mới?

## Phía FE (đã làm 11/12/2026)

- Panel "Phân công xe · 1 khoang · 1–2 KTV" là card riêng, hiện ngay dưới tiến trình ở bước `INSPECTING` (Kiểm tra xe), `QUOTED`, `CUSTOMER_APPROVED`, `IN_PROGRESS`; form và nút khoá chờ API `/dispatch`. Trước đây panel nằm trong card hạng mục chỉ mở từ bước Báo giá nên bước Kiểm tra xe không thấy.
- Checklist kiểm tra chuyển sang chỉ đọc với tài khoản `TECHNICIAN` kèm banner giải thích (BE-P3-42), tránh KTV đánh 40 mục rồi 403 khi lưu.
- Hiển thị thẻ hạng mục và khu phân công ở cả bước `CUSTOMER_APPROVED`; bước `QUOTED` và `QC` chỉ đọc kèm ghi chú khoá của BE.
- Per-task: loại hạng mục `PENDING_APPROVAL/REJECTED` khỏi điều khiển phân công (tránh 409 giữa danh sách).
- (11/12, bổ sung) FE mặc định **ẩn** phân công từng hạng mục — quản đốc giao khoang/KTV cho cả xe qua panel «Phân công xe»; chỉ mở lại bằng nút «Chia việc từng hạng mục (ngoại lệ)» trong panel (cần thiết vì BE chưa có `/dispatch` và đang chặn 1 KTV/khoang giữ nhiều hạng mục). Khi mọi hạng mục chờ phân đã chung 1 khoang + 1 KTV (tức đã phân công cả xe, kể cả sau khi BE mở `/dispatch`), bảng phân công từng hạng mục tiếp tục ẩn và panel ghi chú «dùng chung tổ phân công».
- Kanban: chặn kéo sang Thi công khi xe chưa có khoang lẫn KTV.
- (11/12, sửa chữa chung) Bước «Gói & hạng mục» có card **«Chẩn đoán sơ bộ (sửa chữa chung)»**: triệu chứng khách khai, checklist hạng mục cần kiểm tra (OBD, gầm, phanh, lái/treo, điện, điều hoà…), đánh giá sơ bộ của cố vấn. Bắt buộc đủ trước khi bàn giao; in trên phiếu bàn giao và chuyển thành chỉ dẫn cho KTV (marker `prediagSymptoms/prediagChecks/prediagFindings`).
- `GENERAL_REPAIR` luôn dùng làn **kiểm tra trước rồi báo giá** (`deriveLane`/`suggestRequestMode`): không có làn nhanh, không hiện lựa chọn hình thức ở bước bàn giao; bàn giao luôn tạo hạng mục `DIAGNOSIS` 0đ.
- Job Card hiển thị card «Chẩn đoán sơ bộ từ quầy tiếp nhận» ở bước Kiểm tra xe để KTV/QL đối chiếu trước khi ghi kết quả.
- Khi BE xong: đổi panel sang 1 call `PATCH /job-cards/{id}/dispatch`, đọc `helperTechnicianName` để hiển thị tổ 2 người.
- Tiếp nhận: tách "Trong gói" (badge «Đã duyệt theo gói») khỏi danh sách hạng mục phát sinh; form Chốt tiếp nhận và Bàn giao xưởng hiện trực tiếp, bỏ modal mở form.
- Đổi trình tự wizard thành «Xe & khách → Gói & hạng mục → Chốt tiếp nhận → Bàn giao xưởng» vì BE chỉ cho thêm/huỷ hạng mục khi Reception còn `CHECKING`/`WAITING`; sau `RECEIVED` form thêm ẩn kèm ghi chú bổ sung ở Job Card (BE-P3-43 mục 6).
- Marker `[WORKSHOP-FLOW]` lưu thêm `packagePreapproved`/`packageName`/`packageExtras` khi bàn giao phiếu gói bảo dưỡng.
- Job Card: nút «Xác nhận gói · chuyển thi công» (PATCH 2 lần khi còn `INTAKE`), nhãn bước «Duyệt theo gói», banner vàng khi có hạng mục phát sinh ngoài gói; vẫn giữ bước báo giá vì BE `checkout` cần báo giá `APPROVED` (chờ BE-P3-43).
- (11/12, bổ sung) Khối "Trong gói" của tiếp nhận gói bảo dưỡng hiện chi tiết thao tác gói: FE đọc `modelCode` từ hồ sơ xe rồi gọi `GET /maintenance-packages?model=` và ghép theo `itemCode`; `listStaffMaintenancePackages` nhận thêm `model`, `StaffMaintenancePackage` khai báo `operations`.
- (11/12, bổ sung) Phiếu gói bảo dưỡng: mọi hạng mục ngoài dòng gói (kể cả `DIAGNOSTIC`) hiển thị «Chờ khách duyệt» thay vì «Trong gói kiểm tra» — cổng khách và trang tiếp nhận dùng chung quy tắc này (`needsCustomerApproval(item, reception)`).
- (11/12, bổ sung) Form phát sinh của phiếu gói ẩn loại `MAINTENANCE_PACKAGE` (không thêm gói thứ hai); phiếu kiểm tra vẫn giữ đủ 6 loại. Bảng bàn giao và cổng khách phân biệt nhãn «Trong gói bảo dưỡng» / «Trong gói kiểm tra».
- (11/12, bổ sung) Bàn giao xưởng chép ảnh hiện trạng Reception → Job Card (tải theo `photoUrl` rồi upload lại), kèm thông báo số ảnh đã chép; Job Card không có ảnh thì trang chi tiết hiển thị tạm ảnh từ phiếu tiếp nhận cùng VIN (BE-P3-44).
- (11/12, sửa lại theo nghiệp vụ chốt) Phần gói khách chọn khi đặt lịch được coi là đã duyệt: phiếu bảo dưỡng không phát sinh không tạo báo giá, chỉ «Xác nhận gói · chuyển thi công»; phiếu kiểm tra cuối buổi chọn «Chỉ kiểm tra» (không báo giá, phí gói ghi trong marker) hoặc «Đồng ý sửa» (báo giá chỉ cho hạng mục sửa — FE không chèn phí kiểm tra vào báo giá). Hạng mục khách yêu cầu thêm ngoài gói giữ `PENDING_APPROVAL`, không phân công/thi công được tới khi khách duyệt. Job Card đang Thi công có thêm nút «Báo giá phát sinh» để gửi khách duyệt ngay phần phát sinh giữa chừng (BE hiện duyệt cả báo giá một lần — xem BE-P3-43 mục 8).
