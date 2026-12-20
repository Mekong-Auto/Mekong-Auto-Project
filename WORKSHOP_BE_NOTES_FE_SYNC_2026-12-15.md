# Ghi chú cho BE — đợt FE đồng bộ Workshop Service (FE-WS-01..06 + nghiệp vụ bảo hành/triệu hồi)

- Ngày: 15/12/2026
- Nhánh FE làm việc: `feature/sv07-staff-portal`
- Phạm vi đợt này: chỉ sửa `frontend/` (staff-portal + api-client), thêm test FE; **không sửa backend, schema, migration, cấu hình BE**; không commit/push.
- Tài liệu này chỉ ghi việc **BE workshop (`backend/workshop-service`)**. Các việc thuộc **API Gateway / Identity (SV01)** đã tách sang `API_GATEWAY_BE_NOTES_FE_SYNC_2026-12-15.md`.
- **Cập nhật runtime 15/12/2026:** đã dựng lại Docker Compose từ source hiện tại (HEAD `728821f`) trên project/volume cô lập và kiểm API thật; xem `WORKSHOP_BE_FE_ALIGNMENT_VERIFICATION_2026-12-15.md`. Một số số liệu/điểm dự đoán cũ đã được đính chính tại mục 14 bên dưới; backlog chưa xử lý vẫn giữ nguyên.
- Tài liệu yêu cầu đối chiếu: `WORKSHOP_FE_API_SYNC_PERIODIC_MAINTENANCE_2026-12-12.md` (file ngoài repo do người dùng cung cấp) + ghi chú nghiệp vụ người dùng ngày 15/12/2026.
- Mã BE tham chiếu: PR #151 (`feature/workshop_service`, base `develop`) đã có dispatch, availability, pagination task, checkout/handover, billingMode/warrantyPolicy, `completeRecallCampaign`, chặn bảo hành quá hạn/km và ghi đè của quản lý.

## 1. Việc FE đã làm trong đợt này

| Mã | Nội dung FE | File chính |
|---|---|---|
| FE-WS-01 | Bật phân công cấp xe (`PATCH /job-cards/{id}/dispatch`) cho trạng thái hợp lệ, khóa double-submit, hiển thị `dispatchedTaskCount`/`skippedTasks` kèm lý do, refresh cache Job Card/task; bỏ text cũ “BE chưa có API phân công cấp xe”. | `frontend/apps/staff-portal/src/pages/service/JobCardDetailPage.tsx`, `frontend/packages/api-client/src/staff-workshop.ts` |
| FE-WS-02 | Query availability kèm `jobCardId` (query key riêng), disable KTV/khoang `BUSY`/`INACTIVE`, phân công từng hạng mục chỉ gửi khi có đủ `technicianId` + `bayId`; 409 giữ form + refresh availability. | `JobCardDetailPage.tsx`, `staff-workshop.ts` |
| FE-WS-03 | `listStaffJobCardsPage` / `listStaffTechnicianTasksPage` đọc header phân trang, TasksPage có lọc ngày/lịch sử/phân trang, cập nhật task trả về vào cache, khóa theo từng task; ghi rõ API kỹ thuật viên chỉ trả trạng thái đang mở. | `frontend/apps/staff-portal/src/pages/service/TasksPage.tsx`, `staff-workshop.ts` |
| FE-WS-04 | QC loại hạng mục `CANCELLED` khỏi tử/mẫu số và điều kiện pass; hiển thị badge đã hủy; chặn QC nếu không còn hạng mục active hoặc checklist chưa đủ 6/6. | `frontend/apps/staff-portal/src/pages/service/QcPage.tsx` |
| FE-WS-05 | `stageIndex` map `QC_PENDING`, `QC_PASSED`, `PAYMENT_PENDING`, `COMPLETED`, `CLOSED`, `INSPECTION_COMPLETED`; luồng chính sách không có bước thanh toán. | `frontend/apps/staff-portal/src/features/service/workflow/reception-flow.ts` |
| FE-WS-06 | Deep-link `?jobCardId=` tới `/staff/service/handover`; checkout hiển thị đúng hóa đơn BE trả về, cập nhật cache/list; chỉ bàn giao từ `PAYMENT_PENDING`; khóa thao tác sau bàn giao; thu tiền chỉ là **mô phỏng trong phiên**, ghi rõ phụ thuộc Finance và nhãn sau reload. | `frontend/apps/staff-portal/src/pages/service/HandoverPage.tsx` |
| Nghiệp vụ bảo hành/triệu hồi | Tách pure helper cho `billingMode` (`CUSTOMER_PAY`/`WARRANTY_ONLY`/`RECALL_ONLY`/`MIXED`), kiểm tra điều kiện ghi đè bảo hành, chặn VIN triệu hồi đã resolved, validate bàn giao theo nhánh; gửi payload policy links/`warrantyOverride` lên BE, không tự tạo hạng mục 0đ (BE tự tạo). | `frontend/apps/staff-portal/src/features/service/workflow/warranty-recall.ts`, `frontend/apps/staff-portal/src/pages/service/ReceptionPage.tsx` |

### Kết quả kiểm thử FE (mock/unit — chưa phải nghiệm thu runtime thật)

- `npm run type-check`: PASS toàn bộ workspace.
- `npm run test -- --run`: **29 file / 219 test PASS** (gồm test mới cho API client, warranty-recall, QC, handover, dispatch/availability, TasksPage).
- `npm run build`: PASS cả `customer-portal`, `staff-portal`, `admin-portal`.
  - Lưu ý môi trường Windows: gọi `npm run build` mặc định lần đầu lỗi `esbuild ... remove %TEMP%... Access is denied`; chạy lại với `TEMP/TMP/TMPDIR` trỏ thư mục tạm trong workspace thì build PASS. Không phải lỗi source.
- Chưa chạy runtime thật/JAR/DB nên **chưa có bằng chứng 4xx/5xx runtime**; các hành vi 409/503 dưới đây là kỳ vọng hợp đồng BE cần xác nhận.

## 2. Việc BE còn cần xử lý / xác nhận

### P0 — chặn luồng QC khi có hạng mục đã hủy

- `QcInspectionService.create` (`backend/workshop-service/src/main/java/com/mekong/workshop/service/QcInspectionService.java:59-63`) đang kiểm tra:
  `tasks.isEmpty() || tasks.stream().anyMatch(task -> !"FINISHED".equals(task.getStatus()))`
  mà **không loại `CANCELLED`**.
- Hệ quả: FE-WS-04 hiển thị đúng 4/4 và cho phép bấm QC, nhưng BE vẫn trả 409 nếu Job Card còn hạng mục `CANCELLED`.
- Trong khi đó `JobCardService.updateStatus` cho `QC_PENDING` (`JobCardService.java:1553-1561`) đã lọc `!CANCELLED` → BE đang không nhất quán giữa 2 chỗ.
- Đề nghị BE: lọc `!CANCELLED` trước khi check `isEmpty`/`FINISHED`, và trả mã lỗi rõ nếu chỉ toàn task đã hủy (không có hạng mục active).

### P0 — QC PASSED không tự chuyển trạng thái Job Card

- `QcInspectionService.create` chỉ lưu `QcInspection`, chưa thấy cập nhật `JobCard.status` sang `QC_PASSED` khi kết quả `PASSED`.
- Hiện FE phải gọi nối tiếp `PATCH /job-cards/{id}/status?status=QC_PASSED` sau khi tạo QC. Nếu request thứ hai lỗi/timeout, phiếu bị kẹt `QC_PENDING` dù đã có QC `PASSED` (hoặc gọi lại có thể lệch trạng thái).
- Đề nghị BE chốt một trong hai hướng:
  1. BE tự chuyển `QC_PASSED` trong cùng transaction khi lưu kết quả `PASSED` (và trả trạng thái Job Card mới), hoặc
  2. Giữ FE gọi status PATCH nhưng xác nhận thứ tự/idempotent và bổ sung test contract.
- FE hiện vẫn giữ lời gọi status PATCH trong `QcPage`; khi BE tự chuyển cần thông báo để FE bỏ bước gọi kép.

### P1 — Lịch sử hạng mục của kỹ thuật viên (tab “Hoàn thành”)

- `JobTaskService.getTechnicianTasks` (`JobTaskService.java:410-419`) chỉ trả task có trạng thái `DISPATCHED`, `IN_PROGRESS`, `PAUSED` và chỉ với Job Card đã `handedOffAt != null`.
- Vì vậy FE-WS-03 không thể hiển thị lịch sử `FINISHED` thật cho kỹ thuật viên; tab “Hoàn thành” hiện chỉ là tập rỗng có chủ đích, có ghi chú trên UI.
- Đề nghị BE: bổ sung tham số lọc trạng thái/lịch sử (ví dụ `includeFinished`/`status=FINISHED` hoặc endpoint lịch sử riêng) kèm phân trang, hoặc xác nhận API khác phục vụ lịch sử KTV.

### P1 — Availability dùng trạng thái Job Card không hợp lệ

- `ResourceAvailabilityService.OCCUPYING_JOB_CARD_STATUSES` (`ResourceAvailabilityService.java:24-25`) đang gồm `DISPATCHED`, `IN_PROGRESS`, `QC_PENDING`.
- `DISPATCHED` là trạng thái của `JobTask`, không nằm trong danh sách trạng thái Job Card (`JobCardService.java:82-84`: `DRAFT`, `INTAKE`, `INSPECTING`, `QUOTED`, `CUSTOMER_APPROVED`, `IN_PROGRESS`, `QC_PENDING`, `QC_PASSED`, `PAYMENT_PENDING`).
- Cần BE xác nhận danh sách trạng thái Job Card thực sự giữ khoang/KTV (ví dụ có cần `QC_PASSED`/`PAYMENT_PENDING` không) và sửa bỏ `DISPATCHED` để tránh tính bận sai hoặc bỏ sót.

### P1 — Chưa có API đọc lại hóa đơn sau reload/deep-link

- `JobCardController` chỉ có `POST /{id}/checkout` trả `InvoiceDTO` và `PATCH /{id}/handover` (`JobCardController.java:157-174`); chưa có `GET` hóa đơn/invoice snapshot.
- FE-WS-06 giữ hóa đơn vừa checkout trong state phiên; khi reload/deep-link ở `PAYMENT_PENDING` FE ghi rõ “BE chưa có API đọc lại hóa đơn sau reload”.
- Đề nghị BE: bổ sung `GET /api/v1/services/job-cards/{id}/invoice` (hoặc đưa snapshot hóa đơn vào `JobCardResponse`) để màn hình bàn giao hiển thị đúng số tiền/mã hóa đơn sau tải lại.

### P1 — Xác nhận thanh toán Finance và trạng thái thu tiền thực

- `JobCardService.handover` (`JobCardService.java:1935-1943`) với hóa đơn > 0đ gọi `financePaymentVerifier.requirePaid(...)`; implementation hiện tại là `UnavailableFinancePaymentVerifier` trả 503 `FINANCE_PAYMENT_VERIFICATION_UNAVAILABLE`.
- FE không gọi Finance và **không coi thao tác “Ghi nhận đã thu tiền (mô phỏng)” là thanh toán thật**; nhãn UI ghi rõ mô phỏng trong phiên. Nút bàn giao thật phụ thuộc cờ xác nhận phiên + BE/Finance.
- Đề nghị BE/Finance chốt:
  - Endpoint/callback xác nhận thanh toán thực và cách FE đọc trạng thái đã thanh toán (không dựa vào state phiên).
  - Mã lỗi cụ thể khi chưa thanh toán/chưa kết nối Finance để FE hiển thị đúng (409/422/503).

### P2 — Trường `promisedAt` và metadata luồng tiếp nhận chưa ghi trực tiếp được

- `JobCardResponse`/`JobCardListResponse` có `promisedAt`, nhưng `JobCardUpdateRequest` (`JobCardUpdateRequest.java:8-13`) không có `promisedAt` (cũng chưa có `requestMode`, ghi chú bàn giao).
- FE phải lưu tạm trong marker `[WORKSHOP-FLOW]` ở `initialSymptoms` (xem `reception-flow.ts:15-20`, `ReceptionPage.tsx:266`, `reception-flow.ts:776-778`).
- Đề nghị BE: bổ sung field vào DTO create/update hoặc xác nhận giải pháp lưu trữ chính thức; khi có cột thật FE sẽ bỏ marker.

### P2 — Kết quả kiểm tra theo gói: API cấu trúc BE vs marker của FE

- BE đã có `InspectionReportService` và các route `/job-cards/{id}/inspection-reports...` (xem `SecurityConfig.java:239-246`).
- FE hiện vẫn lưu kết quả/quyết định kiểm tra trong marker `[WORKSHOP-FLOW]` và notes hạng mục `DIAGNOSIS` (`InspectionFlowCard.tsx:61-62`, `inspection.ts:414`), không gọi inspection-reports.
- Đề nghị BE xác nhận hướng tích hợp: (a) FE chuyển sang API inspection-reports ở đợt sau, hay (b) BE hỗ trợ/đọc marker hiện tại. Cần thống nhất trước khi khóa schema báo cáo kiểm tra.

### P2 — QC FAILED chưa có luồng trả Job Card về IN_PROGRESS

- `QcInspectionService.create` không đổi trạng thái Job Card khi kết quả `FAILED`; FE vẫn hiển thị ghi chú BE chưa có luồng trả phiếu về `IN_PROGRESS` (`QcPage.tsx:134`, BE-P3-13).
- Đề nghị BE bổ sung transition và mã lỗi tương ứng nếu nghiệp vụ cần sửa lại sau QC không đạt.

### P2 — Xác nhận các nghiệp vụ BE đã có để FE khớp hợp đồng

- **Chặn bảo hành quá hạn/lố km trừ khi quản lý duyệt**: BE đã validate trong `JobCardService.resolvePolicyLinks`/`validateWarrantyEligibility` (`JobCardService.java:305-319, 407-427`) với role `ROLE_MANAGER`/`ROLE_GM`/`ROLE_ADMIN`/`ROLE_SERVICE_MANAGER` và bắt buộc lý do; FE gửi `warrantyOverride`, `warrantyOverrideReason`, `reason`. Cần BE xác nhận FE map đúng danh sách role “quản lý” và trả mã 403/400/422 như trên để FE hiển thị đúng.
- **Khách làm thêm ngoài gói/chính sách**: BE tự tạo task bảo hành/triệu hồi `billingParty=WARRANTY/RECALL`, `billingMode=MIXED` khi có hạng mục khách trả; checkout `isPolicyOnly` trả hóa đơn 0đ nếu chỉ có task chính sách. FE gửi `billingMode`, policy links và không tự tạo task 0đ; cần BE xác nhận task CUSTOMER có `approvalStatus` đúng để FE hiển thị báo giá/thu phần ngoài.
- **Hoàn tất VIN triệu hồi khi bàn giao**: BE đã có `completeRecallCampaign` (`JobCardService.java:2137-2161`) set `completionStatus=COMPLETED`, `resolved=true`, `completedAt`, `jobCardNumber` khi handover. Cần BE xác nhận thêm: chiến dịch (`recall_campaigns.status`) có tự chuyển `COMPLETED/CLOSED` khi toàn bộ VIN resolved không, hay chỉ chốt từng VIN; FE hiện chỉ chặn VIN đã `resolved` trước khi tạo phiếu 0đ.
- **Phân công & availability**: BE đã có `PATCH /job-cards/{id}/dispatch`, `PATCH /job-cards/{cardId}/tasks/{taskId}/assignment`, `GET /technicians?jobCardId=`, `GET /service-bays?jobCardId=` với `skippedTasks`; FE đã map payload và lỗi 409. Cần BE xác nhận mã lỗi 409/4xx và cấu trúc `details` để FE hiển thị nguyên văn thông báo nghiệp vụ.

### P2 — Text FE cũ còn nhắc API BE chưa có (ngoài phạm vi FE-WS đợt này)

Các màn hình ngoài đợt FE-WS vẫn còn ghi chú chờ BE, cần BE xác nhận hoặc bổ sung ở đợt sau:

- `RecallCampaignsPage.tsx:133` — chưa gửi email/SMS mời khách.
- `MaintenancePage.tsx:308` — chưa có API gửi nhắc khách.
- `JobCardDetailPage.tsx` / `QcPage.tsx` / `HandoverPage.tsx` — còn các ghi chú về marker/API tạm đã nêu ở trên.
- Các màn hình lịch hẹn/Kanban có thể còn text cũ; nếu cần FE dọn tiếp, vui lòng giao phạm vi riêng.

## 3. Tồn đọng BE cũ còn mở/partial (đối chiếu `BE_TODO.md` và `WORKSHOP_BE_TODO_CONSOLIDATED_2026-12-11.md` với mã hiện tại)

Đối chiếu tĩnh trên working tree ngày 15/12/2026 (chỉ đọc source/DTO/controller/entity/SecurityConfig/migration, không chạy runtime/DB). Danh sách dưới đây là các mục **cũ vẫn còn mở hoặc mới làm một phần**, bổ sung vào ghi chú FE; mục nào trùng với mục 2 được ghi rõ. Trước khi làm lại, BE nên đối chiếu nhánh hiện tại vì một số mục cũ đã xong (xem cuối mục).

### P0/P1 — còn thiếu endpoint/entity hoặc chặn luồng nghiệp vụ

- **BE-WS-03 (partial) — chưa có cách gỡ phân công cấp xe.** `JobCardController` chỉ có `PATCH /{id}/dispatch`, không có `DELETE /{id}/dispatch` (hoặc field clear technician/bay trong PATCH) để trả Job Card về chưa phân công.
- **BE-WS-07 — chưa đính ảnh tiếp nhận sang Job Card.** `JobCardService.createWithStatus` (`JobCardService.java:244`) và `createFromReception` (`JobCardService.java:645`) đang set `intakeImages = "[]"`; chưa copy/đính `reception_intake_photos` sang Job Card.
- **BE-WS-14 — Reception response chưa trả snapshot gói chi tiết.** `ReceptionResponseDTO` (`ReceptionResponseDTO.java:10-47`) hiện chỉ có `inspectionPackageCode`, `inspectionSystemCodes`, `warrantyPolicy`; chưa trả snapshot chi tiết thao tác/phụ tùng/giá của gói để FE hiển thị/đối chiếu.
- **BE-WS-15 — không thêm được hạng mục sau khi Reception `RECEIVED`.** `ReceptionService.requireMutable` (`ReceptionService.java:983-985`) chỉ cho `CHECKING`/`WAITING`; `addItem` sau `RECEIVED` vẫn bị 409.
- **BE-WS-18 (partial) — inspection report còn thiếu các phần.** Đã có `InspectionReportService` (getOrCreate, `updateItem` từng item, `foremanAccept`, `generateRepairTasks` idempotent theo `sourceReportItemId`) nhưng chưa thấy: `GET .../inspection-report.pdf`, `POST .../inspection-resolution`, snapshot phí/giảm/resolution trên `InspectionReport`, cập nhật bulk nhiều item (hiện chỉ `PATCH` 1 item); quyền `foremanAccept` đang mở thêm `ADMIN`/`MANAGER`/`GM` (`InspectionReportService.java:217`), cần BE xác nhận có đúng nghiệp vụ “quản đốc” không.
- **BE-WS-19 — chưa có `inspection_authorizations`.** Không thấy entity/controller/migration/API tạo–duyệt–từ chối–đọc phát sinh giữa chừng và chưa có chặn thi công phần chưa được duyệt.
- **BE-WS-20 — các phần nâng cao kiểm tra chưa có.** Chưa thấy `deferred_repair`, `resolution_note`, `previous_report_id`, `is_out_of_scope`/`OTHER`, cơ chế override phí kiểm tra + audit, `PATCH /job-cards/{id}/inspection-package`, các trường `safety_warning`/`customer_acknowledged_at` trên Job Card, báo cáo doanh thu tách phí kiểm tra/sửa chữa.
- **BE-WS-21 (partial) — metadata luồng tiếp nhận/bàn giao chưa ghi được.** Chưa có `requestMode`, `promisedAt`, `advisor_handoff_note`, `keys_received` trong DTO create/update Job Card (trùng mục 2 — `promisedAt`/metadata); entity `JobCard` có `promisedAt` nhưng chưa thấy nơi set; chưa có `GET /job-cards/{id}/handover-sheet`; Reception chưa có trạng thái `HANDED_OFF`/`CLOSED` hoặc cờ chống bàn giao trùng.
- **BE-WS-26 — Identity client chưa tách token service-to-service.** `RestIdentityCustomerClient` vẫn chuyển nguyên header `Authorization` của caller; cần tách/kiểm soát token service-to-service (đặc biệt với Basic auth dev) thay vì forward nguyên token.
- **BE-WS-29 — duyệt `ServiceRequestItem` chưa đồng bộ `job_tasks`.** `ReceptionService.approveItem` (`ReceptionService.java:541-572`) chỉ cập nhật item, không sync task theo `source_request_item_id`; hiện task có endpoint approval riêng — cần BE chốt luồng nào là chuẩn hoặc đồng bộ hai nơi.
- **BE-WS-30 — mất diagnosis note khi tạo task tiếp nhận.** `JobCardService.createReceptionTask` (`JobCardService.java:858-886`) dùng `description == null ? diagnosisNote : description`; nếu có cả hai thì `diagnosisNote` bị mất khỏi notes.
- **BE-WS-38 — chưa có chính sách/API hoàn–hủy phí kiểm tra/credit note.** Không thấy trường/endpoint xử lý hoàn hủy phí kiểm tra.
- **BE-WS-40 — chưa có E2E bốn luồng dịch vụ.** Chưa thấy `WorkshopFourFlowsEndToEndTest.java` hoặc test E2E bao gồm `MIXED`; hiện mới có unit/MockMvc (~37 file test trong workshop-service).
- **BE-P3-14 — Finance verifier/thanh toán thật** trùng mục 2 P1 (`UnavailableFinancePaymentVerifier` trả 503); BE-P3-13 QC `FAILED` không về `IN_PROGRESS` trùng mục 2 P2.
- **Migration 035 và nghiệm thu DB** (theo “Còn mở” trong `BE_TODO.md`): `035_workshop_warranty_claim_status_audit.sql` đã có trong repo nhưng chưa được xác nhận áp dụng/validate PostgreSQL 17 đầy đủ, chưa có Hibernate `ddl-auto=validate` đầy đủ trên DB thật; chưa thấy backfill marker `[WORKSHOP-FLOW]` trong migration 030–035 (liên quan mục 2 P2 marker FE).

### P2 — tồn đọng nhỏ/partial hoặc cần BE chốt

- **BE-WS-22 (partial) — thiếu `reminderGraceMinutes`.** `AppointmentResponseDTO` đã có `reminderCount`/`reminderDue` và các trường grace khác nhưng chưa có `reminderGraceMinutes`.
- **BE-WS-23 / BE-WS-42 (partial) — validate modelCode chưa đồng bộ.** `AppointmentService` đã validate `VehicleModelCodes.SUPPORTED` và trả 422 `UNSUPPORTED_VEHICLE_MODEL` ở create/reschedule; `VehicleService.create` (`VehicleService.java:99-131`) vẫn chưa validate modelCode; chưa kiểm seed demo/thực tế khớp danh sách model hỗ trợ.
- **BE-WS-24 — tìm khách hàng thiếu VIN/biển số.** `GET /api/v1/services/customers` (`WorkshopCustomerDirectoryController`) chỉ nhận `phone`/`name`, chưa tìm theo VIN hoặc biển số.
- **BE-WS-39 (verify) — migration 030–035 và marker.** Đã có migration 030–035; cần BE xác nhận backfill marker `[WORKSHOP-FLOW]`/tương thích dữ liệu cũ trước khi FE bỏ marker.
- **BE-WS-41 — endpoint cổng khách phía workshop-service chưa thấy đủ.** Chưa thấy controller/endpoint `/api/v1/customer/job-cards/{id}/inspection-report`, `/inspection-resolution`, `/authorizations/{authId}/decision`, `/receptions/{id}/items/{itemId}/approval` trong workshop-service; một số thao tác hiện đi qua `/api/v1/services/...` với role `CUSTOMER`. Cần BE workshop xác nhận hợp đồng endpoint (và prefix cuối cùng với Gateway); cấu hình route `/api/v1/customer/**` tại API Gateway được ghi riêng ở `FE→API-02` trong `API_GATEWAY_BE_NOTES_FE_SYNC_2026-12-15.md`.
- **Auto-assign KTV (mục cũ còn mở, P3 tuỳ chọn).** `JobCardService.dispatch` (`JobCardService.java:1634-1733`) đã auto chọn bay trống khi thiếu `bayId` và trả `skippedTasks`, nhưng chưa có gợi ý/auto-assign KTV theo tay nghề/tải.
- **BE-P3-02 — chưa có phụ tùng gắn gói bảo dưỡng.** Chưa có entity/API `maintenance_package_model_parts`.
- **BE-P3-03 — chưa chốt VAT/ý nghĩa giá.** Chưa có `vatIncluded`/quy ước giá đã gồm VAT hay chưa (cần quyết định nghiệp vụ).
- **BE-P3-06 — KTV chưa tạo được task phát hiện qua POST.** `POST /job-cards/*/tasks` vẫn chỉ `SERVICE_ADVISOR`/`FOREMAN_QC`; `TECHNICIAN` hiện chỉ `PATCH` task/complete.
- **BE-P3-07 — chưa có DELETE task; cần rà quyền khách đọc quotation `DRAFT`.** `JobTaskController` không có DELETE; `ServiceQuotationService.getByJobCard` (`ServiceQuotationService.java:142-145`) trả toàn bộ quotation của Job Card cho chủ xe (chưa lọc loại `DRAFT`), cần BE xác nhận có được phép không.
- **BE-P3-08 — thiếu trạng thái task cho quản đốc chốt.** Chưa có `DRAFT`/`confirmed_by` cho task (hiện chỉ JobCard/quotation/report có DRAFT).
- **BE-P3-09 — chưa phân loại báo giá phát sinh/điều chỉnh.** Chưa có `quotation_type`/`parent_quotation_id`.
- **BE-P3-11 — quyền đổi trạng thái/complete task còn mở cho advisor/foreman.** `SecurityConfig` (`SecurityConfig.java` quanh dòng 195-200) vẫn cho `SERVICE_ADVISOR`/`FOREMAN_QC` đổi status/complete, không chỉ `TECHNICIAN`.
- **BE-P3-12 — thiếu `GET /personnel` chung.** Hiện chỉ có `/admin/technicians`; FE không còn dùng nên ưu tiên thấp.
- **BE-P3-15 — maintenance reminder chưa gửi được.** `MaintenanceReminderService`/controller chỉ có `GET` list/mine tính nhắc, chưa có `POST` gửi nhắc/`remindedAt` (khác với `POST /appointments/{id}/remind`).
- **BE-P3-17 — chưa có workload kỹ thuật viên.** Chưa có `GET /technicians/workload`/tải theo ca.
- **BE-P3-18 — chưa có trạng thái `WAITING_PARTS`** cho task/Job Card.
- **BE-P3-19 (partial) — lọc theo tay nghề/bay chưa có.** `WorkshopPersonnel.skillTags` đã có nhưng `ServiceBay` chưa có `bayType`, chưa có logic lọc theo tay nghề.
- **BE-P3-20 — chưa có dispatch board.** Chưa có board bay × giờ/`planned_start`/`planned_end`.
- **BE-P3-21 — chưa có roster tuần + mapping tài khoản↔KTV.** Hiện FE lưu localStorage cho phần này.
- **BE-P3-01 — quyền đọc maintenance/inspection packages.** Các route GET `/maintenance-packages`, `/inspection-packages`, `/service-operations`, `/inspection-groups` đang yêu cầu role (`SecurityConfig`), chưa `permitAll`; cần chốt nếu nghiệp vụ cần công khai.
- **Phần ngoài `workshop-service` trong `BE_TODO.md` §7 (chưa rà sâu trong đợt này):**
  - Parts service: Docker/migration/seed, `job_card_parts` vs `part_reservations`, mã lỗi 409 hợp đồng, hoàn trả, backorder, lookup catalog, hạn reservation, service-to-service auth (tham chiếu `PARTS_SERVICE_WORKSHOP_BE_NOTES.md`).
  - Thông báo/realtime cổng khách: chưa thấy feed `GET /customer/notifications`, read/read-all, badge, SSE/WebSocket trong phạm vi workshop-service đã rà; cần BE xác nhận service/endpoint.
- **Warranty claim vận hành thật.** `WarrantyClaimService` đã có state machine cơ bản và `JobCardService` tìm claim theo VIN trạng thái `SUBMITTED/OPEN/PENDING_APPROVAL/APPROVED`, chặn `WARRANTY_CLAIM_NOT_APPROVED`; cần BE xác nhận luồng claim mở/tái sử dụng/hoàn tất trên vận hành thật (chưa phải lỗi code rõ ràng).
- **`BE_TODO.md` §8 — các câu hỏi nghiệp vụ còn cần BE chốt** (VAT, quyền công khai catalog, luồng duyệt phát sinh, phí kiểm tra, báo cáo doanh thu...) chưa có quyết định cuối trong source.

### Mục cũ đã đối chiếu là đã có (không note trùng để tránh làm lại)

- Phân công cấp xe + per-task assignment + availability + `skippedTasks` + auto chọn bay khi thiếu `bayId` (`JobCardService.dispatch`, các controller tương ứng); pagination task và header phân trang; `billingMode`/`warrantyPolicy`/`warrantyOverride` + preapproval policy; `completeRecallCampaign` khi bàn giao; preliminary diagnosis + `PATCH /inspection-selection` + inspection catalog/quote; inspection report cơ bản (getOrCreate/updateItem/foremanAccept/generateRepairTasks); admin master data/RBAC; auto transition `DISPATCH_REQUIRED`/`TASK_APPROVAL_PENDING`/`QUOTATION_NOT_APPROVED` và sync trạng thái quotation; các cột approval trên task (`approvalReason/decidedBy/decidedAt/decisionSource`); `ServiceRequestItem` có `approvalReason`; `WorkshopPersonnel.skillTags` đã có.
- Các mục trong `WORKSHOP_BE_TODO_CONSOLIDATED_2026-12-11.md` như BE-WS-01/02/04/05 (phần tạo task còn mở ở BE-WS-06/07), 08/09/10/11 (phần lớn)/12/13/16/17/27/28/31/32/34 (policy-only)/35/36/37 và BE-WS-25/33 phần lớn đã triển khai; nếu cần biết chi tiết từng mục, BE đối chiếu lại trên nhánh hiện tại.

## 4. Bằng chứng & giới hạn

- Thay đổi chỉ nằm trong `frontend/` và tài liệu ghi chú này; không sửa `backend/`, SQL, migration, cấu hình BE; không commit/push.
- Test FE chạy bằng mock API (Vitest/Testing Library), không phải nghiệm thu DB thật/HTTP thật.
- Khi có môi trường runtime, đề nghị BE cung cấp/kiểm thêm các mã 4xx/5xx thực tế (với Job Card ID/VIN đã che) cho các luồng: QC có task CANCELLED, dispatch 409, per-task assignment 409, checkout 400/409, handover 503 Finance, recall VIN đã resolved, warranty expired/km override.

## 5. Bổ sung sau rà soát phân trang/luồng FE (15/12/2026)

Phần này liệt kê các việc FE đang tạm làm ở client nhưng bản chất thuộc BE (đề nghị BE làm/chốt), và các chỗ BE đã có endpoint nhưng FE chưa nối (ghi chi tiết ở `MY_TO_DO.md` phía FE). Các mục đã có mã trong §2/§3 giữ nguyên, không tạo mã trùng.

### [BE] Phân trang/lọc phía server cho các danh sách đang trả toàn bộ

Hiện FE phải tải hết danh sách rồi lọc/sắp xếp/chia trang ở trình duyệt (`useClientPagination` trong `frontend/apps/staff-portal/src/shared/components/pagination.tsx`) cho các màn:

| API hiện tại | Hiện trạng | Đề nghị BE |
|---|---|---|
| `GET /api/v1/services/appointments` | Trả `List`, chỉ nhận `vin` | Thêm `page/size/status/serviceType/fromDate/toDate/keyword` + meta phân trang |
| `GET /api/v1/services/quotations` | Trả `List`, đã có `status/jobCardId/vin/from/to` nhưng chưa `page/size` | Thêm `page/size` + meta; FE đang gọi không tham số rồi lọc client |
| `GET /api/v1/services/warranty-claims` | Trả `List`, chỉ nhận `vin` | Thêm `page/size/status/keyword/fromDate/toDate` + meta |
| `GET /api/v1/services/recalls/campaigns/{id}/affected-vehicles` | Trả `List` toàn bộ VIN | Thêm `page/size/status/keyword` + meta |
| `GET /api/v1/services/maintenance-reminders`, `GET /api/v1/services/maintenance-packages` | Trả `List` | Thêm `page/size/keyword` hoặc xác nhận dữ liệu luôn nhỏ; FE đang chia trang client 2 bảng |
| `GET /api/v1/parts/customer-orders` | Trả `List` trong `ApiResponse`, đã có `status/orderType/keyword`, thiếu phân trang | Thêm `page/size` + meta (FE client chia trang) |
| `GET /api/v1/parts/backorders` | Trả `List`, chỉ nhận `status` | Thêm `page/size/keyword/jobCardId` + meta (FE client chia trang) |

- Mẫu đang có trong BE: `GET /receptions` dùng `page` 1-based + `totalElements/...`; `GET /job-cards` dùng `page` 0-based + header `X-Total-Count`, `X-Page`, `X-Page-Size`, `X-Total-Pages`. Đề nghị chốt một kiểu meta thống nhất (Page hoặc header + envelope) cho các API mới để FE đọc ổn định.
- `GET /job-cards` đã có phân trang/lọc (`page/size/status/fromDate/toDate/vin/includeHistorical`) nhưng thiếu lọc `keyword` (mã lệnh/VIN/khách/cố vấn), `serviceType`, `advisorId` để FE bỏ hoàn toàn lọc client; xem `MY_TO_DO.md` MY-FE-01.
- Với `GET /quotations`: cần chốt có trả bản `DRAFT` cho quản đốc/role khác hay không (FE hiện tự lọc client theo quyền `canQuote`).

### [BE] Bổ sung dữ liệu danh sách Job Card để bỏ N+1 ở FE

- `JobCardListResponse` hiện có `advisorName`, `technicianNames` nhưng thiếu tên khách và model/biển số xe; `JobCardsPage` đang gọi `GET /vehicles/{vin}` cho từng dòng. Đề nghị BE trả kèm `customerName`, `customerPhone`, `vehicleModel`, `licensePlate` (hoặc batch lookup) trong list DTO.

### [BE] Thay tiền tố/marker chuỗi bằng field thật

- Tiền tố trong note lịch hẹn/tiếp nhận đang là nguồn dữ liệu nghiệp vụ: `[CHỈ KIỂM TRA]`, `[SỬA CHỮA THEO YÊU CẦU]`, `[KIỂM TRA:CODE]`, `[HỆ THỐNG:...]`. FE ghi và parse các chuỗi này để phân biệt hình thức dịch vụ/gói kiểm tra. Đề nghị BE có trường structured (`requestMode`, `inspectionPackageCode`, `inspectionSystemCodes`) trên appointment/reception/Job Card và trả trong DTO (trùng hướng BE-WS-21/35/37, ghi nhận để ưu tiên vì FE đang phụ thuộc chuỗi note).
- Toàn bộ metadata `[WORKSHOP-FLOW]` trong `initial_symptoms`/notes (requestMode, promisedAt, advisorNote, keyReceived, handedOffAt, inspectionPackage/systems/fee, resolution, foremanAccepted, repairChoices, workAuth, prediag, verifyBranch/recall/warranty...) vẫn là nơi FE lưu tạm (`reception-flow.ts`, `ReceptionPage.tsx`, `InspectionFlowCard.tsx`, `JobCardDetailPage.tsx`). Đã có các mã BE-WS-08/18/19/20/21/35/36/37/39; BE cần cung cấp cột/DTO thật + migration/backfill để FE bỏ marker.

### [BE] Nghiệp vụ/trạng thái FE đang mô phỏng hoặc tự suy

- **QC PASSED**: FE gọi 2 request (tạo QC rồi PATCH status); cần BE tự chuyển trạng thái trong cùng transaction (đã nêu §2 P0).
- **Handover/thu tiền**: nút “Ghi nhận đã thu tiền (mô phỏng)” chỉ lưu state phiên, chưa phải giao dịch Finance; cần Finance xác nhận thanh toán thật và API đọc lại hóa đơn sau reload (đã nêu §2 P1, BE-P3-14).
- **Gửi thông báo**: lời mời triệu hồi mới chỉ đánh dấu `invited` (chưa gửi email/SMS); nhắc bảo dưỡng chưa có API gửi (đã nêu §2 P2, BE-P3-15).
- **Suy luận chính sách/nguồn trả**: FE tự suy `billingMode`, nhánh bảo hành/triệu hồi, `isZeroCostTask` từ task/note để hiển thị và gửi payload policy; cần BE là nguồn chuẩn và trả đủ field/validate (đã nêu §2 P2).
- **Phiếu bàn giao in/PDF**: FE dựng lại snapshot từ reception + Job Card (đọc marker) sau reload vì chưa có `GET /job-cards/{id}/handover-sheet` (đã nêu BE-WS-21).

### [BE + FE] Chưa cần BE làm ngay nhưng nên biết FE đang chờ

- Các phần UI thuần FE (DropdownSelect, DatePicker, Modal, PaginationBar, SearchableSelect) không thuộc BE.
- BE đã có sẵn nhưng FE chưa nối (InspectionCatalog, InspectionReport, Reception preliminary-diagnosis/inspection-selection, phân trang `GET /job-cards`...): theo dõi ở `MY_TO_DO.md` phía FE; khi BE đổi contract các mục này cần thông báo để FE cập nhật cùng đợt.

## 6. Tham chiếu chéo

- Việc FE tự làm nốt khi BE đã có API hoặc khi BE bổ sung API mới: `MY_TO_DO.md` tại thư mục gốc repo (không phải backlog BE).

## 7. Checklist đầy đủ các phần FE đang gánh thay BE (rà soát toàn bộ đợt FE, 15/12/2026)

Đây là danh sách tổng hợp để BE làm/chốt một lần; các mục đã có mã ở §2/§3/§5 được giữ nguyên mã, không tạo việc trùng. Nguyên tắc sau khi BE xong: FE cập nhật theo đúng field/API mới và xóa workaround tương ứng (theo dõi ở `MY_TO_DO.md`).

| Mã | Phần FE đang tự xử lý | Vị trí FE chính | Hiện trạng BE / mã liên quan | Việc BE cần làm để FE bỏ workaround |
|---|---|---|---|---|
| FE→BE-01 | Phân trang/lọc/sắp xếp client cho danh sách (Appointments, Job Cards, Quotations, Warranty Claims, Recall VIN, Maintenance reminders/packages, Customer Part Orders, Backorders) | `shared/components/pagination.tsx`, các trang service/parts | Trả `List`; chỉ `GET /receptions` và `GET /job-cards`/`technician-tasks` có phân trang | Thêm `page/size` + filter + meta thống nhất; `GET /job-cards` thêm `keyword/serviceType/advisorId` (chi tiết §5) |
| FE→BE-02 | N+1 `GET /vehicles/{vin}` cho từng dòng Job Card; tính filter/đếm trạng thái từ toàn bộ list | `JobCardsPage.tsx` và các bảng danh sách | `JobCardListResponse` thiếu khách/model/biển số; chưa có summary counts | Trả kèm `customerName/customerPhone/vehicleModel/licensePlate`; trả `total`/summary theo filter nếu FE cần badge đếm |
| FE→BE-03 | Hard-code danh mục gói/hệ thống kiểm tra, phí, phụ phí, giảm phí, tính tiền kiểm tra ở client | `features/service/workflow/inspection.ts:63-345` | Đã có `InspectionCatalogController` (`GET /inspection-packages`, `/inspection-groups`, `POST /inspection-packages/{code}/quote`) nhưng FE chưa nối; cần chốt quyền đọc BE-P3-01; snapshot gói BE-WS-14 | Chốt quyền/catalog công khai và trả đủ snapshot gói + quote server; FE nối thay bảng tĩnh (MY-FE-02) |
| FE→BE-04 | Tiền tố chuỗi trong note lịch hẹn/tiếp nhận: `[CHỈ KIỂM TRA]`, `[SỬA CHỮA THEO YÊU CẦU]`, `[KIỂM TRA:CODE]`, `[HỆ THỐNG:...]` | `AppointmentsPage.tsx:67,83`, `inspection.ts:352-410` | Chưa có field structured trên appointment/reception/job card | Thêm `requestMode`, `inspectionPackageCode`, `inspectionSystemCodes` vào DTO + cột DB + migration/backfill note cũ (BE-WS-21/36/37/39) |
| FE→BE-05 | Marker `[WORKSHOP-FLOW]` trong `initial_symptoms` chứa gần như toàn bộ trạng thái nghiệp vụ: `requestMode`, `lane`, `promisedAt`, `advisorNote`, `keyReceived`, `handedOffAt`, `resolution`, `inspectionPackage/systems/fee`, `foremanAccepted`, `repairChoices`, `workAuth`, `packagePreapproved`, `prediag*`, `verifyBranch`, `recall*`, `warranty*` | `reception-flow.ts:123-403`, `ReceptionPage.tsx:266,891,1305`, `JobCardDetailPage.tsx:876`, `InspectionFlowCard.tsx:52-62` | Chưa có cột/DTO tương ứng; `JobCardUpdateRequest` thiếu `promisedAt` | Cung cấp cột/DTO/API thật cho từng nhóm dữ liệu + migration/backfill; xác nhận `GET /job-cards/{id}/handover-sheet` (BE-WS-08/18/19/20/21/35/36/37/39) |
| FE→BE-06 | Mã hóa/đọc lại kết quả kiểm tra, nhóm kiểm tra, quyết định sửa của khách, ủy quyền phát sinh trong ghi chú task `DIAGNOSIS` (`[KIỂM TRA:<group>]`, `encodeInspectionResults`, `REPAIR_CHOICE`, `WORK_AUTH`) và tự tạo task sửa | `inspection.ts:414-650`, `InspectionFlowCard.tsx` | `InspectionReportController` cơ bản đã có nhưng thiếu PDF/bulk/`inspection-resolution`/`inspection_authorizations` (BE-WS-18/19/20) | Hoàn thiện report/authorization API + `generate-repair-tasks` idempotent; FE chuyển từ marker/ghi chú sang API |
| FE→BE-07 | Gắn nhãn nguồn bảo hành/triệu hồi bằng tiền tố task `[BẢO HÀNH]`, `[TRIỆU HỒI]`; suy `isZeroCostTask`, nhánh verify, tên task/lòi công triệu hồi từ catalog FE | `warranty-recall.ts:17-119`, `HandoverPage.tsx`, `JobCardDetailPage.tsx` | BE có `billingParty`, `billingMode`, policy links nhưng chưa trả đủ/không phải nguồn chuẩn cho mọi màn; BE-WS-31/32/33/35 | Trả đủ `billingMode`/`billingParty`/policy/claim/campaign summary trong DTO và field structured cho task; FE bỏ parse tiền tố (MY-FE-12) |
| FE→BE-08 | Tự tính/kiểm tra nghiệp vụ ở client: `deriveLane`, `suggestRequestMode`, `evaluateWarrantyPolicy`, `findOpenWarrantyClaim`, `suggestVerifyBranch`, `resolveWarrantyOverride`, `isRecallVinReadyForHandoff` | `reception-flow.ts:86-120`, `warranty-recall.ts:119-280` | BE đã validate một phần warranty/override nhưng FE vẫn là nơi tính/hiển thị chính; BE-WS-31/32/33/35 | BE trả kết quả đánh giá chính sách/điều kiện ghi đè/claim gợi ý trong DTO và tự validate server (không tin payload/hidden fields từ FE) |
| FE→BE-09 | Tự kiểm tra gửi báo giá (`quotationSendGuard`, thiếu giờ công/đơn giá 0/khách chưa duyệt) và tự dựng checklist bàn giao/gate bàn giao (`handoffChecklist`, `verifyHandoffValidationError`, checklist 5 mục) | `reception-flow.ts:630-760`, `HandoverPage.tsx`, `ReceptionPage.tsx` | Một phần BE đã chặn khi `checkout`/`handover`, nhưng FE đang giữ logic hiển thị/khóa nút | BE chốt và enforce đầy đủ ở server, trả structured warning/blocking codes cho từng mục để FE chỉ hiển thị; tránh lệch điều kiện FE/BE |
| FE→BE-10 | Trạng thái `INSPECTION_COMPLETED` không có ở BE: FE thử `PATCH status` rồi fallback giữ quyết định trong marker; đổi gói tại quầy FE tự hủy task chờ và tạo lại task | `JobCardDetailPage.tsx:887-925` | Chưa có trạng thái `INSPECTION_COMPLETED`; chưa có `PATCH /job-cards/{id}/inspection-package` (BE-WS-20) | Bổ sung trạng thái/chuyển trạng thái hợp lệ và endpoint đổi gói atomic phía BE; FE bỏ fallback |
| FE→BE-11 | QC: FE gọi 2 request tạo QC + `PATCH status=QC_PASSED`; QC FAILED không có luồng trả Job Card về `IN_PROGRESS`; FE tự lọc task `CANCELLED` khỏi 6/6 | `QcPage.tsx:70-150` | BE chưa tự chuyển `QC_PASSED`, check `CANCELLED` chưa đồng bộ, chưa có transition `FAILED` | Sửa trong cùng transaction + trả trạng thái mới; thống nhất lọc `CANCELLED`; bổ sung transition FAILED (đã nêu §2 P0/P2, BE-P3-13) |
| FE→BE-12 | Khung giờ hẹn hard-code 08:00–18:00, bước 30 phút; FE chỉ ghép danh sách slot BE trả về với nhãn `TIME_SLOTS` và bỏ slot ngoài khung | `packages/ui/src/form.tsx:89`, `AppointmentsPage.tsx:618-627` | BE có `checkDayAvailability` trả `slots` nhưng FE vẫn sở hữu danh sách giờ/khung hoạt động | BE trả đầy đủ slot khả dụng theo ngày/ca (gồm giờ mở/đóng, nghỉ lễ, quá khứ) và validate khi create/reschedule; FE chỉ render theo response |
| FE→BE-13 | Kanban tự tính tải KTV (số task, tổng giờ công, cảnh báo vượt ca 8 giờ) từ task đang mở; đếm khoang/KTV bận và việc gấp từ list client | `KanbanPage.tsx:124-151,262,318-338` | Chưa có workload/capacity API (BE-P3-17); đã có availability cơ bản | Bổ sung API tải theo KTV/ca (giờ đã gán, quỹ giờ, còn lại, task gấp/quá hạn) và summary cho Kanban; FE bỏ tính toán tạm (MY-FE-13) |
| FE→BE-14 | Hóa đơn/phiếu bàn giao và thanh toán: hóa đơn chỉ giữ trong state phiên; thu tiền “mô phỏng”; phiếu bàn giao dựng lại từ reception + form + marker sau reload | `HandoverPage.tsx:82,233,325,389`, `ReceptionPage.tsx:254-420` | Chưa có `GET /invoice`, `GET /handover-sheet`, Finance verifier thật (BE-WS-21/34, BE-P3-14) | Bổ sung API đọc hóa đơn/phiếu bàn giao, trạng thái thanh toán/xác nhận Finance thật và lưu snapshot phiếu ở BE; FE bỏ mô phỏng và snapshot client |
| FE→BE-15 | Gửi thông báo: mời triệu hồi chỉ đánh dấu `invited` (chưa gửi email/SMS), nhắc bảo dưỡng chưa có API gửi | `RecallCampaignsPage.tsx:124`, `MaintenancePage.tsx:310` | BE-P3-15 và chưa có delivery log recall | Bổ sung API gửi thật + trạng thái/thời điểm gửi/lỗi để FE hiển thị và không báo thành công giả |
| FE→BE-16 | Ẩn `DRAFT` quotation ở client theo quyền (`canQuote`) cho staff và customer-portal; lọc trạng thái/ngày/từ khóa ở client | `QuotationsPage.tsx`, `JobCardDetailPage.tsx:368-373`, customer portal `toJobCardView` | `ServiceQuotationService.getByJobCard` trả toàn bộ cho chủ xe; BE-P3-07 | BE lọc `DRAFT` theo role/vai trò ở nguồn và chốt quyền; FE bỏ lọc bù |
| FE→BE-17 | Tab “Hoàn thành” của KTV để trống vì API chỉ trả task mở; mapping tài khoản↔KTV/roster lưu localStorage | `TasksPage.tsx`, phần roster hiện có | `getTechnicianTasks` chỉ trả `DISPATCHED/IN_PROGRESS/PAUSED`; chưa có roster API (BE-P3-21) | Bổ sung query lịch sử/phân trang và API roster/mapping; FE bỏ localStorage/ghi chú giới hạn |
| FE→BE-18 | Phần tử thuần UI FE (DropdownSelect, DatePicker, SearchableSelect, Modal, PaginationBar, DatePicker) | `packages/ui`, `shared/components` | Không thuộc BE | Giữ nguyên phía FE; chỉ cần BE thông báo khi đổi contract API để FE cập nhật đồng bộ |

### Thứ tự đề nghị cho BE

1. Chốt 3 hạng mục gốc để FE bỏ phần lớn workaround: field structured thay tiền tố/marker (`FE→BE-04/05/06/07`), inspection catalog/quote + report API hoàn chỉnh (`FE→BE-03/06`, BE-WS-18/19/20), và policy/eligibility server-side (`FE→BE-08`, BE-WS-31..35).
2. Sửa các lỗi chặn/lệch luồng: QC `CANCELLED`/`QC_PASSED`/`FAILED`, `INSPECTION_COMPLETED`, đổi gói kiểm tra, handover/Finance và hóa đơn/phiếu bàn giao (`FE→BE-10/11/14`, §2 P0/P1).
3. Bổ sung phân trang/filter/meta thống nhất + enrich danh sách Job Card (`FE→BE-01/02`, §5).
4. Sau cùng: availability/slot, workload Kanban, thông báo gửi khách, roster/lịch sử KTV (`FE→BE-12/13/15/17`).

Khi BE hoàn tất từng nhóm, cập nhật `MY_TO_DO.md` phía FE để nối API/field mới, xóa marker/tiền tố/workaround tương ứng và chạy lại type-check + test + build FE trước khi báo hoàn thành đối chiếu hai bên.

## 8. Bổ sung 15/12/2026 — Audit lịch sử phiếu tiếp nhận (`GET /receptions/{id}/history`)

FE đã sửa hiển thị phía staff: dịch `eventType`/status/`actorRole` sang tiếng Việt (gồm `REOPENED`, `RETURNED_TO_WAITING`), đổi nhãn `reason` theo ngữ cảnh (`CREATED`/`REOPENED` → “Ghi chú check-in”, `CANCELLED` → “Lý do huỷ”, `RECEIVED` → “Xác nhận”) và tạm map chuỗi `"Customer handover acknowledged"` thành “Khách đã ký xác nhận bàn giao”. BE cần xử lý các điểm gốc sau để FE bỏ map tạm:

- **FE→BE-19 — `RECEIVED` đang hard-code reason tiếng Anh:** `ReceptionService.receive` ghi audit `reason = "Customer handover acknowledged"` (`ReceptionService.java:733-734`). Đề nghị đổi sang reason tiếng Việt rõ nghĩa (“Khách đã ký xác nhận bàn giao”) hoặc trả `reasonCode`/field structured (`customerAcknowledged`, người/thời điểm ký) thay vì chuỗi hệ thống trộn vào `reason`; nếu giữ chuỗi cũ, FE vẫn map nhưng các client khác sẽ hiển thị thô tiếng Anh.
- **FE→BE-20 — `reason` của `CREATED`/`REOPENED` thực chất là ghi chú check-in:** `ReceptionService.checkIn`/`walkIn` ghi `reason = checkInNote/request.note()` (`ReceptionService.java:340,423`), trong khi `CANCELLED` dùng `reason` là lý do huỷ thật. Đề nghị BE tách field (`note` cho ghi chú tạo phiếu, `reason` cho lý do huỷ) hoặc trả `reasonKind` để các client hiển thị đúng ngữ cảnh. Trường hợp ghi chú là chuỗi vô nghĩa như `"0"` là dữ liệu người dùng nhập khi lịch chưa xác nhận bắt buộc ghi chú; BE có thể cân nhắc rule tối thiểu nếu muốn tránh dữ liệu rác.
- **FE→BE-21 — Phạm vi audit của lịch sử phiếu:** hiện bảng chỉ có các event trạng thái (`CREATED`, `REOPENED`, `CHECKING_STARTED`, `RETURNED_TO_WAITING`, `RECEIVED`, `CANCELLED`), chưa có audit thêm/xoá hạng mục, chẩn đoán, ảnh, cập nhật xe. Nếu “Lịch sử phiếu” cần phản ánh đủ thao tác thì BE bổ sung event/audit tương ứng; nếu chỉ là lịch sử trạng thái thì thống nhất giữ nguyên (FE có thể đổi tiêu đề thành “Lịch sử trạng thái phiếu” khi có yêu cầu).
- **Hợp đồng enum:** nếu BE thêm `eventType`/status/role mới, cần thông báo để FE bổ sung nhãn; FE hiện fallback in raw giá trị khi gặp enum lạ.

## 9. Bổ sung 15/12/2026 — Audit thay đổi lệnh sửa chữa (`GET /job-cards/{id}/change-logs`)

FE đã sửa cách hiển thị phía staff (`JobCardDetailPage.tsx`, helper `job-card-change-log.ts`): dịch `actionType`/`fieldName`/giá trị enum sang tiếng Việt (bao gồm `WARRANTY_POLICY_OVERRIDE`, `POLICY_TASK_CREATED`, `POLICY_PREAPPROVED`), map tài khoản quen như `advisor`/`foreman`/`system`, hiển thị tên hạng mục theo `jobTaskId`, ẩn diff kỹ thuật chỉ chứa UUID (`reception_id`, `source_request_item_id`, `foreman_id`, `technician_id`, `bay_id`) và tách marker `[WORKSHOP-FLOW]` khỏi `initial_symptoms` (chỉ còn thông báo “Cập nhật thông tin bàn giao xưởng” nếu nội dung không đổi). BE cần xử lý gốc:

- **FE→BE-22 — Change log trả dữ liệu kỹ thuật thô cho người dùng:** `JobCardService.recordChange`/`JobTaskService.recordChange` ghi trực tiếp `fieldName`, UUID và giá trị nội bộ vào bản ghi mà API `GET /job-cards/{id}/change-logs` trả nguyên trạng (`source_request_item_id`, `reception_id`, `billing_party`…). Đề nghị BE trả DTO thân thiện hoặc thêm `reasonCode`/`displayMessage`/`fieldLabel` đã cấu trúc hóa; các log liên kết kỹ thuật (UUID) nên bỏ hoặc gộp thành một message nghiệp vụ thay vì bắt client tự ẩn.
- **FE→BE-23 — Log `TASK_CREATED`/`CREATED_FROM_RECEPTION` thiếu ngữ cảnh hạng mục:** nhiều bản ghi liên tiếp chỉ khác UUID (`Tạo task từ hạng mục Reception.`, `Tạo Job Card từ Reception RECEIVED.`) và trộn tiếng Việt/tiếng Anh. Đề nghị trả kèm `taskName`/`jobCardNumber` và thống nhất chuỗi `reason` tiếng Việt (hoặc `reasonCode`) để không phải suy ra từ `jobTaskId`.
- **FE→BE-24 — `changedBy` là username/role thô:** API chỉ trả `changedBy` (`advisor`, `system`, …), FE phải map tạm tên vai trò. Đề nghị BE trả thêm `changedByName`/`changedByRole` (hoặc `actor` structured) để hiển thị đúng người thao tác trên mọi role.
- **FE→BE-25 — Marker `[WORKSHOP-FLOW]` lọt vào log `initial_symptoms`:** mỗi lần FE cập nhật marker (mở bàn giao, đổi gói, ghi chẩn đoán…) BE ghi một bản `RO_UPDATED` với old/new là toàn bộ chuỗi marker khổng lồ. Khi BE có field structured thay marker (FE→BE-05, BE-WS-21/35/36/37/39), đề nghị không ghi diff marker vào change log người dùng; nếu vẫn giữ, nên chuẩn hóa/bỏ phần marker trước khi trả hoặc chỉ ghi khi phần nội dung nghiệp vụ thay đổi.
- **Hợp đồng:** khi BE thêm `actionType`/`fieldName` mới (đặc biệt các field kỹ thuật hoặc enum trạng thái), cần thông báo để FE bổ sung bảng nhãn; FE hiện fallback về nhãn tiếng Việt hoặc raw khi chưa map.

## 10. Bổ sung 15/12/2026 — Thông tin chi tiết khi bấm khoang ở “Điều phối khoang”

FE đã bổ sung drawer khoang (`KanbanPage.tsx` → `BayDetailPanel`) để hiển thị nhiều thông tin hữu ích từ các API hiện có: hồ sơ xe/khách (`GET /vehicles/{vin}`), trạng thái/hạn hứa trả, km/nhiên liệu tiếp nhận, loại dịch vụ/gói kiểm tra/chính sách bảo hành–triệu hồi, tiến độ hạng mục và giờ công (`GET /job-cards/{id}/tasks`), báo giá hiện tại (`GET /job-cards/{id}/quotations`), ghi chú tiếp nhận. Phần dữ liệu dưới đây FE chưa thể hiển thị vì BE chưa có API/field, đề nghị BE bổ sung hoặc xác nhận:

- **FE→BE-26 — Chưa có API chi tiết khoang / phiên chiếm khoang.** Drawer phải tự ghép dữ liệu ở client: tìm Job Card theo `bayNumber` trong list Job Card, rồi gọi thêm vehicle/tasks/quotations (N+1 request mỗi lần bấm khoang). Đề nghị BE có `GET /service-bays/{id}/current` (hoặc enrich list Job Card như FE→BE-02 với `customerName/customerPhone/vehicleModel/licensePlate`) trả gói thông tin khoang + Job Card + khách/xe + tóm tắt task/báo giá; nếu không có xe thì trả rõ khoang trống.
- **FE→BE-27 — Thiếu mốc thời gian trong khoang / dự kiến hoàn tất.** `JobCardResponse` chỉ có `startTime`, `promisedAt`, `statusHistory` theo trạng thái; chưa có `bayAssignedAt`/`enteredBayAt`, `plannedStart`, `plannedEnd`, thời lượng dự kiến theo giờ công còn lại hay thời điểm rời khoang. Drawer hiện chỉ hiển thị giờ tiếp nhận và hạn hứa trả; chưa tính được “đã ở khoang bao lâu / còn bao lâu” hoặc nguy cơ trễ. Liên quan `BE-P3-20` (dispatch board bay × giờ).
- **FE→BE-28 — Thiếu lịch sử phân công khoang/KTV.** `statusHistory` chỉ ghi trạng thái Job Card, không có event vào khoang, đổi khoang, đổi KTV chính/phụ, giải phóng khoang. Drawer chưa thể hiển thị dòng thời gian điều phối của khoang; đề nghị BE ghi audit/trả lịch sử bay–technician assignment (hoặc bổ sung vào change-log có cấu trúc như FE→BE-22).
- **FE→BE-29 — Chưa có lý do chặn/trễ và trạng thái chờ phụ tùng.** Drawer chưa hiển thị được vì sao xe đang đứng ở khoang (chờ phụ tùng, chờ khách duyệt phát sinh, tạm dừng, KTV vắng…) một cách có cấu trúc; FE chỉ suy được từ trạng thái task/báo giá. Đề nghị BE bổ sung `blockingReason`/cờ waiting-parts (trùng `BE-P3-18` trạng thái `WAITING_PARTS`) và lý do tạm dừng task để drawer/Kanban cảnh báo đúng.
- **FE→BE-30 — Chưa có thao tác chuyển/trả khoang ngay trong drawer.** Drawer chỉ có nút “Mở Job Card”; chưa có API đổi khoang/KTV nhanh hoặc gỡ phân công (trùng `BE-WS-03` thiếu `DELETE /job-cards/{id}/dispatch`; `PATCH /job-cards/{id}/dispatch` hiện có thể dùng nếu BE xác nhận cho phép đổi khoang trực tiếp khi Job Card đang `IN_PROGRESS` và trả mã lỗi rõ khi khoang đích bận).
- **FE→BE-31 — Bảng điều phối chưa có cập nhật thời gian thực / phân trang trạng thái.** `GET /job-cards` mặc định giới hạn 50 bản ghi, FE cache 15 giây và phải bấm “Làm mới”; nếu xưởng có nhiều Job Card mở đồng thời, một số khoang có thể không có trong list dẫn tới drawer hiển thị “khoang trống” sai. Đề nghị BE xác nhận list mặc định trả đủ Job Card đang chiếm khoang (hoặc thêm filter `bayNumber`/`activeOnly`), và cân nhắc SSE/WebSocket hoặc endpoint summary cho sơ đồ khoang.

## 11. Bổ sung 15/12/2026 — Đóng/mở khoang từ “Điều phối khoang”

BE đã có sẵn API đóng/mở khoang trong `AdminMasterDataController`:
`PATCH /api/v1/services/admin/service-bays/{id}/active` body `{ "active": true|false }` (trả `ServiceBay`), nhưng chỉ `@PreAuthorize("hasRole('ADMIN')")`.

FE đã bổ sung `setStaffServiceBayActive` trong `staff-workshop.ts` và nút **Tạm đóng khoang / Mở lại khoang** trong drawer khoang của `KanbanPage.tsx` (invalidate danh sách khoang + Job Card, hiển thị lỗi BE trả về). Vì quyền BE quá hẹp nên nút chỉ hiện với role `ADMIN`/`SYSTEM_ADMIN`, và FE chủ động chặn đóng khoang đang `BUSY`. Các điểm thuộc BE cần xử lý/chốt:

- **FE→BE-32 — Quyền đóng/mở khoang chưa phù hợp vận hành và chưa khớp role Identity.** Endpoint đang yêu cầu `ROLE_ADMIN`, trong khi tài khoản Identity thật dùng `ROLE_SYSTEM_ADMIN` (không có `ROLE_ADMIN`) và quản đốc xưởng (`FOREMAN_QC`) / `SERVICE_MANAGER` không gọi được; dev proxy staff cũng dùng Basic `advisor:password`. Vì vậy quản đốc bấm sẽ 403. Đề nghị BE mở quyền cho `FOREMAN_QC` và/hoặc `SERVICE_MANAGER` (hoặc thêm permission `BAY_MANAGE` và trả trong JWT/permissions để FE bật nút theo đúng quyền), đồng thời xác nhận role `SYSTEM_ADMIN` có được phép quản lý khoang không. Khi BE chốt, FE đổi điều kiện `canManageBays` từ role sang permission tương ứng.
- **FE→BE-33 — Chưa chặn đóng khoang đang sử dụng/chưa xử lý Job Card gắn khoang.** `AdminMasterDataService.setBayActive` chỉ `bay.setActive(active); bays.save(bay)` (`AdminMasterDataService.java:88-92`), không kiểm tra khoang đang `BUSY`, còn Job Card/task chưa xong hay lịch hẹn sắp tới. FE chỉ chặn phía UI; gọi API trực tiếp vẫn đóng được khoang có xe, dễ làm Job Card mồ côi khoang và ảnh hưởng `AppointmentService` (chỉ tính `activeBays`). Đề nghị BE validate phía server: trả 409 `SERVICE_BAY_IN_USE` khi còn Job Card/task active hoặc lịch hẹn đang chiếm khoang, hoặc chốt nghiệp vụ tự giải phóng/chuyển khoang khi đóng.
- **FE→BE-34 — Thiếu audit/người–thời điểm và lý do đóng/mở khoang.** `setBayActive` không lưu ai bật/tắt, lúc nào, lý do bảo trì hay thời điểm dự kiến mở lại; không có lịch sử thay đổi trạng thái khoang. Đề nghị BE bổ sung cột/audit (`inactiveReason`, `inactiveFrom/Until`, `updatedBy`, `updatedAt`) hoặc event audit để màn điều phối/tra soát hiển thị được vì sao khoang ngừng và ai thao tác.
- **FE→BE-35 — Response/contract admin còn thô và thiếu quy tắc đóng hàng loạt.** Endpoint trả entity `ServiceBay` trực tiếp (`id`, `bayNumber`, `active`) thay vì DTO có trạng thái tính toán; chưa có đóng/mở nhiều khoang cùng lúc hay lịch bảo trì khoang. Hiện FE tạm định nghĩa `StaffServiceBayRecord` và tự refetch `GET /service-bays` sau khi đổi; nếu BE chuẩn hóa DTO/trả trạng thái mới thì báo để FE cập nhật.

## 12. Bổ sung 15/12/2026 — Bảng “Tải kỹ thuật viên” có tìm kiếm/lọc/sắp xếp và xem việc

FE đã chuyển lưới thẻ KTV ở `KanbanPage.tsx` thành bảng đầy đủ: tìm theo tên KTV/hạng mục/số lệnh, lọc `Tất cả / Đang làm / Rảnh / Vượt 8 giờ`, sắp xếp theo tên/hạng mục/giờ công, mở rộng từng dòng để xem hạng mục đang giữ (Job Card, khoang, trạng thái, giờ, bắt đầu) và mở thẳng Job Card. Do xưởng có thể 50+ KTV, bảng đã phân trang client-side (10/20/50 dòng mỗi trang, mặc định 10) và giới hạn chiều cao vùng bảng có đầu bảng dính. Bảng không còn chiếm chỗ trong luồng Kanban: FE gom vào bong bóng nổi cố định kéo được (lưu vị trí trong `localStorage` phía trình duyệt, không cần BE), bấm bong bóng mở bảng chi tiết dạng modal lớn, đóng bằng nút X/backdrop/Escape. Để bảng dùng được khi xưởng đông nhân sự, BE cần bổ sung/chốt:

- **FE→BE-36 — Thiếu API workload/danh sách KTV có phân trang & lọc phía server.** `GET /technicians` trả toàn bộ nhân sự TECHNICIAN nhưng chỉ có `id/fullName/roleCode/status`, chưa có tìm kiếm, phân trang, tổ/ca, kỹ năng hay số liệu tải; `GET /job-cards/technician-tasks` mặc định `size=50` (FE đang xin `size=200` để giảm rủi ro thiếu task khi đông việc) và không trả tổng hợp theo KTV. Khi xưởng có nhiều KTV/task, FE sẽ tính thiếu giờ công hoặc không tải hết danh sách. Đề nghị BE có `GET /technicians/workload` (hoặc enrich `GET /technicians` kèm `activeTaskCount`, `activeLaborHours`, `shiftCapacityHours`, `overloaded`, ca/tổ, phân trang/lọc/tìm kiếm) trả đủ cả KTV chưa có việc, kèm danh sách task đang giữ gọn (jobCardNumber, biển số, khoang, trạng thái, giờ) để FE bỏ tính toán tạm (trùng `BE-P3-17`).
- **FE→BE-37 — Chưa có thao tác quản lý KTV ngay trên bảng và trạng thái bận không thời gian thực.** Bảng hiện chỉ mở được Job Card; chưa có API gán/chia lại/gỡ việc hoặc đổi KTV hàng loạt từ màn điều phối (`PATCH /job-cards/{id}/dispatch` chỉ theo Job Card, trùng FE→BE-30), chưa có bật/tắt nhận việc cho KTV ngoài `PATCH /admin/technicians/{id}/active` (ADMIN-only, giống vấn đề quyền khoang FE→BE-32), và `status` BUSY/AVAILABLE không kèm mốc cập nhật nên có thể lệch với task thực tế. Đề nghị BE xác nhận quyền + phạm vi các API trên và trả lý do/trạng thái nghỉ–ca để bảng điều phối phản ánh đúng.

## 13. Bổ sung 15/12/2026 — Đồng bộ role `WARRANTY_SPECIALIST`/`SYSTEM_ADMIN` và hợp đồng Warranty Claim sau merge `develop`

Đợt này FE dịch vụ chỉ sửa phía frontend (`frontend/apps/staff-portal`, `frontend/packages/api-client`, `frontend/.env.example`), không sửa backend/API. Các thay đổi FE:
- `WarrantyPage.tsx` dùng chung API client `staff-workshop.ts` (`listStaffWarrantyClaims`, `listStaffRecallCampaigns`, `getStaffVehicle`, `checkStaffRecallByVin`, `updateStaffWarrantyClaimStatus`, `inviteStaffRecallVins`) thay cho fetch/endpoint tự ghép; bổ sung link sang trang quản lý hồ sơ bảo hành (`/staff/service/warranty-claims`) và chiến dịch triệu hồi (`/staff/service/recalls`) theo permission `WARRANTY_VIEW`/`RECALL_VIEW`.
- `staff-workshop.ts` bổ sung metadata `statusReason/statusUpdatedBy/statusUpdatedAt` trên `StaffWarrantyClaim`; `updateStaffWarrantyClaimStatus(claimId, status, reason?)` gửi `reason` đã trim dạng query param khi có.
- `shared/lib/warranty-status.ts` mapping nhãn/màu theo đúng tập trạng thái backend chấp nhận; `WarrantyPage`, `WarrantyClaimsPage` dùng mapping này.
- `WarrantyClaimsPage.tsx` bỏ các trạng thái không tồn tại ở BE (`UNDER_REVIEW`, `PAID`), bám luồng `SUBMITTED → OPEN → PENDING_APPROVAL → APPROVED/REJECTED`, bắt buộc nhập lý do khi từ chối, hiển thị lý do/người/thời điểm xử lý nếu BE trả về, và khóa thao tác với hồ sơ ở trạng thái cuối.
- `nav.ts` gom mục bảo hành/triệu hồi về một lối vào duy nhất `/staff/service/warranty`; các trang `/staff/service/warranty-claims`, `/staff/service/recalls` vẫn giữ route và truy cập qua link trong `WarrantyPage`.
- `TasksPage.tsx`/`DashboardPage.tsx` chuẩn hóa tiền tố `ROLE_` khi kiểm tra role `TECHNICIAN`/`FOREMAN_QC`/`SERVICE_ADVISOR` (phòng trường hợp token/session trả role có tiền tố).
- `frontend/.env.example` bổ sung `VITE_CUSTOMER_PORTAL_URL`, `VITE_STAFF_PORTAL_URL`, `VITE_ADMIN_PORTAL_URL` (mặc định localhost 5173/5174/5175) mà `packages/config/src/env.ts` đã đọc.

Các điểm thuộc **BE workshop (`workshop-service`)** cần xử lý hoặc xác nhận (FE không sửa). Các điểm về migration Identity/route Gateway đã tách sang `API_GATEWAY_BE_NOTES_FE_SYNC_2026-12-15.md`:

- **FE→BE-38 — `SYSTEM_ADMIN` bị loại khỏi `AdminMasterDataController` dù `SecurityConfig` và admin-portal cho phép.** Class đang `@PreAuthorize("hasAnyRole('ADMIN','WARRANTY_SPECIALIST')")`; trong 40 method có 29 method `hasRole('ADMIN')` và 11 method `hasAnyRole('ADMIN','WARRANTY_SPECIALIST')` (gồm `warranty-policies`, `recall-campaigns`, service bays, maintenance/inspection packages...). Trong khi `SecurityConfig` mở `/api/v1/services/admin/**` cho `ADMIN`, `SYSTEM_ADMIN`, `WARRANTY_SPECIALIST`, và admin-portal bảo vệ `/admin/warranty`, `/admin/workshop-catalog` bằng role `SYSTEM_ADMIN`, nên tài khoản `admin.system` (`ROLE_SYSTEM_ADMIN`, không có `ROLE_ADMIN`) sẽ bị từ chối khi gọi các API này (runtime 15/12 trả **500** `code:null` do method-level `AuthorizationDeniedException` bị `GlobalExceptionHandler.handleUnexpected` bắt — xem mục 14). Đề nghị BE thêm `SYSTEM_ADMIN` vào các `@PreAuthorize` tương ứng (ví dụ `hasAnyRole('ADMIN','SYSTEM_ADMIN')` / `hasAnyRole('ADMIN','SYSTEM_ADMIN','WARRANTY_SPECIALIST')`) và bổ sung test `AdminMasterDataControllerSecurityTest` cho `SYSTEM_ADMIN`; đồng thời xác nhận phạm vi role cho các nhóm endpoint catalog. Liên quan trực tiếp `FE→BE-32` (quyền đóng/mở khoang).
- **FE→BE-39 — Quyền cập nhật trạng thái Warranty Claim lệch giữa `SecurityConfig`, controller và service; user đa role bị `findFirst()` chặn oan.** `WarrantyClaimController.updateStatus` chỉ cho `SERVICE_ADVISOR, WARRANTY_SPECIALIST, SERVICE_MANAGER, ADMIN`; `SecurityConfig` cho thêm `SYSTEM_ADMIN, MANAGER, GM`; còn `WarrantyClaimService.updateStatus` chỉ nhận role đầu tiên khớp trong tập `{SERVICE_ADVISOR, WARRANTY_SPECIALIST, SERVICE_MANAGER, ADMIN}` (`role()` dùng `.findFirst()`). Hệ quả: `SYSTEM_ADMIN`/`MANAGER`/`GM` qua được security nhưng bị service trả 403 `WARRANTY_CLAIM_STATUS_FORBIDDEN`; user nhiều role (ví dụ `SERVICE_ADVISOR` + `WARRANTY_SPECIALIST`) có thể bị lấy nhầm role đầu tiên và bị 403 `WARRANTY_CLAIM_DECISION_FORBIDDEN` khi duyệt/từ chối. Đề nghị BE thống nhất tập role được xem/duyệt và kiểm tra toàn bộ authorities thay vì `findFirst()`, kèm test multi-role và `SYSTEM_ADMIN`.
- **FE→BE-40 — Từ chối Warranty Claim bắt buộc `reason`.** `WarrantyClaimService.updateStatus` trả 400 `WARRANTY_CLAIM_REJECTION_REASON_REQUIRED` khi `status=REJECTED` mà `reason` null/rỗng. FE đã đổi sang prompt bắt buộc nhập lý do và gửi `reason` đã trim qua query param; lỗi 400/403 từ BE được hiển thị lại bằng `describeWorkshopError`. Nếu BE muốn `reason` nằm trong body PATCH hoặc đổi thông báo lỗi, cần thông báo để FE cập nhật hợp đồng.
- **FE→BE-41 — Tập trạng thái/luồng chuyển Warranty Claim còn hẹp so với nghiệp vụ.** `normalizeStatus` chỉ nhận `SUBMITTED, OPEN, PENDING_APPROVAL, APPROVED, REJECTED, COMPLETED, CLOSED, CANCELLED`; `validTransition` chỉ cho chuyển từ `SUBMITTED → OPEN/PENDING_APPROVAL/APPROVED/REJECTED`, `OPEN → PENDING_APPROVAL/APPROVED/REJECTED`, `PENDING_APPROVAL → APPROVED/REJECTED`; các trạng thái `APPROVED/COMPLETED/CLOSED/CANCELLED/REJECTED` không có transition tiếp theo, còn `UNDER_REVIEW`/`PAID` trả 400 `WARRANTY_CLAIM_STATUS_INVALID`. FE đã bám đúng hợp đồng hiện tại. Nếu nghiệp vụ cần `UNDER_REVIEW`/`PAID` hoặc bước đóng hồ sơ sau `APPROVED`, BE cần mở rộng `normalizeStatus`/`validTransition`, bổ sung test và kiểm tra ràng buộc DB/migration (`035_workshop_warranty_claim_status_audit.sql`). Ngoài ra quyền duyệt/từ chối chỉ dành cho `WARRANTY_SPECIALIST/SERVICE_MANAGER/ADMIN` (xem FE→BE-39); FE hiện vẫn hiển thị nút duyệt/từ chối theo trạng thái và để BE trả 403, nếu BE muốn ẩn nút theo role/permission thì cần trả permission hoặc chốt danh sách role hiển thị.

## 14. Đính chính & kết quả chạy mới ngày 15/12/2026 (runtime thật)

Chi tiết đầy đủ, ma trận API, bằng chứng/log ở `WORKSHOP_BE_FE_ALIGNMENT_VERIFICATION_2026-12-15.md`. Tóm tắt các điểm khác/cũ so với các mục trên:

| Nội dung cũ trong tài liệu này | Thực tế runtime mới (HEAD `728821f`, build/DB cô lập) | Trạng thái |
|---|---|---|
| Kết quả FE: "29 file / 219 test PASS", build cả 3 portal PASS | `npm run type-check` PASS; `npm run test -- --run`: **44 file / 292 test → 291 pass, 1 fail** (test `apps/staff-portal/src/features/parts/__tests__/qa-fixes.test.tsx` > `hides PartSubstitutesTab create/edit/delete controls for GENERAL_MANAGER` tại `PT-ALT-001`; chạy riêng file 11/11 PASS); `npm run build --workspace=apps/staff-portal` FAIL do `vite:esbuild-transpile remove ... Access is denied` trên Windows (cả khi đổi TEMP/TMP), không phải lỗi compile source | Số liệu cũ đã lỗi thời, xem tài liệu kiểm chứng |
| `FE→BE-38`: `admin.system` nhận 403 | Runtime: **500** `{"status":500,"code":null,"message":"Hệ thống đang gặp sự cố..."}` cho `/admin/warranty-policies`, `/admin/recall-campaigns`, `/admin/service-bays`, `/admin/maintenance-packages`, `/admin/technicians`; nguyên nhân `AuthorizationDeniedException` từ method-level `@PreAuthorize` bị `GlobalExceptionHandler.handleUnexpected(Exception)` bắt. `warranty` gọi `warranty-policies`/`recall-campaigns` được 200 nhưng `service-bays`/`maintenance-packages`/`technicians` cũng **500** do method `hasRole('ADMIN')`; `service.advisor` nhận 403 qua filter. | Cần sửa ở BE (exception handler + `@PreAuthorize`), không chỉ thêm role |
| `FE→BE-39`: `SYSTEM_ADMIN/MANAGER/GM` qua security nhưng service trả 403 | Runtime: `service.advisor` PATCH claim `10001` `status=OPEN` → 200; `APPROVED`/`REJECTED` → 403 `WARRANTY_CLAIM_DECISION_FORBIDDEN`; `warranty` từ chối không lý do → 400 `WARRANTY_CLAIM_REJECTION_REASON_REQUIRED`, có lý do → 200 (DB lưu `status_reason/status_updated_by/status_updated_at`); mở lại `REJECTED→OPEN` → 409 `WARRANTY_CLAIM_INVALID_TRANSITION`; `UNDER_REVIEW`/`PAID` → 400 `WARRANTY_CLAIM_STATUS_INVALID`. `admin.system` PATCH claim `10002` → **500** (chưa tới service vì controller `@PreAuthorize` loại `SYSTEM_ADMIN` + lỗi handler); `gm.director` → 403 (xem mục dưới). | Bổ sung bằng chứng; vẫn cần BE thống nhất role/authority |
| Chưa có ghi chú seed claim legacy | Fresh seed có 3 claim: `10001 SUBMITTED`, `10002 APPROVED`, `10003 PAID`. PATCH `10003` sang `OPEN` → 400 `WARRANTY_CLAIM_STATUS_INVALID` vì `PAID` không nằm trong `normalizeStatus`; list vẫn trả `10003 PAID`. | Cần BE sửa seed/dữ liệu legacy hoặc hỗ trợ trạng thái cũ |
| Chưa có ghi chú role GM | Identity trả role `GENERAL_MANAGER` cho `gm.director`; workshop JWT converter chỉ nhận `MANAGER`/`GM` (không có `GENERAL_MANAGER`), nên `gm.director` bị 403 trên `/api/v1/services/recalls/campaigns` và `/warranty-claims`. Chi tiết ở `API_GATEWAY_BE_NOTES_FE_SYNC_2026-12-15.md` (`FE→API-01`). | Cần phối hợp Identity/Workshop |
| Các mục khác (QC, handover/Finance, marker `[WORKSHOP-FLOW]`, phân trang server...) | Backend không đổi từ `728821f`; chưa xử lý trong đợt này. | Vẫn là backlog hợp lệ |

## 15. Bổ sung 16/12/2026 — Đồng bộ FE theo bàn giao BE Workshop `cfeb44a`

Đợt này chỉ sửa frontend (`frontend/apps/staff-portal`, `frontend/packages/api-client`, `frontend/packages/auth`, `frontend/packages/ui`) và tài liệu ghi chú này; **không sửa `workshop-service`, database, migration hoặc cấu hình backend; không commit/push**. Các thay đổi FE đã thực hiện:

- **Lịch hẹn:** payload tạo lịch gửi `requestMode` cho `GENERAL_REPAIR` (không gửi cho loại khác), bỏ nhét lựa chọn kiểm tra vào `note`, gửi cấu trúc `inspectionPackageCode` + `systemCodes`; `StaffServiceType` mở rộng; form gói kiểm tra lấy từ API catalog. Danh sách/chi tiết đọc thêm `requestMode`, `inspectionPackageCode`, `inspectionSystemCodes`, `arrivedAt`, `punctuality`; chấp nhận cả dữ liệu cũ trong `note`.
- **Khung giờ theo ngày:** hiển thị trực tiếp slot BE trả từ `POST /appointments/availability/day` (nhãn suy ra từ giờ bắt đầu + `slotIntervalMinutes`, chỉ nhận slot `AVAILABLE`), bỏ lọc cứng `TIME_SLOTS` và không làm mất slot mặc định.
- **Phân quyền/bảo hành:** `WARRANTY_VIEW` thêm cho `SYSTEM_ADMIN`/`GENERAL_MANAGER`; route/nav bảo hành mở cho GM; override bảo hành ở tiếp nhận chỉ `SYSTEM_ADMIN`/`GENERAL_MANAGER`; nút duyệt/từ chối Warranty Claim chỉ `WARRANTY_SPECIALIST`/`SYSTEM_ADMIN`/`GENERAL_MANAGER`; nút đóng/mở khoang Kanban gồm `FOREMAN_QC`/`SERVICE_MANAGER`/`ADMIN`/`SYSTEM_ADMIN`/`GENERAL_MANAGER`, bỏ comment cũ.
- **API client & nghiệp vụ:** bổ sung type/wrapper cho `GET /job-cards/{id}/invoice`, `PATCH /receptions/{id}/preliminary-diagnosis`, `PATCH /receptions/{id}/inspection-selection`, `GET /inspection-packages`, `GET /inspection-groups`, `POST /inspection-packages/{code}/quote`; `completeInspection` hiển thị lỗi thay vì nuốt lỗi; bỏ PATCH `QC_PASSED` thừa sau khi BE tự chuyển trạng thái; danh mục kiểm tra chuyển từ hằng số tĩnh sang API; bỏ fallback đơn giá `200000`.
- **Phân trang & dữ liệu:** `JobCardsPage` và `HandoverPage` dùng danh sách Job Card có phân trang server (`GET /job-cards` + header `X-Total-*`); `HandoverPage` gọi lại hóa đơn qua API khi cần; `LoginPage` có đủ 11 tài khoản demo; test API client/bảo hành/inspection/Kanban/Handover/JobCard đã cập nhật.
- **Kiểm thử FE:** `npm test` **45 file / 298 test PASS**; `npm run type-check` toàn workspace PASS (chạy 16/12/2026). Không kiểm thử runtime UI/cùng JAR BE thật trong đợt này.

Các điểm thuộc **BE workshop** FE phát hiện lệch giữa bàn giao và code/contract thực tế, đề nghị BE xử lý hoặc xác nhận (FE không sửa backend):

- **FE→BE-42 — Tên field tạo lịch hẹn lệch giữa request và response/tài liệu.** Bàn giao ghi `inspectionSystemCodes`, nhưng `AppointmentCreateRequest` nhận `systemCodes` (response `AppointmentResponseDTO` trả `inspectionSystemCodes`). FE đang gửi `systemCodes` đúng theo code BE; đề nghị BE xác nhận tên chính thức hoặc hỗ trợ alias để tránh lỗi khi client khác làm theo tài liệu.
- **FE→BE-43 — `BODY_PAINT` không được BE chấp nhận.** Bàn giao liệt kê `BODY_PAINT` trong tập loại dịch vụ, nhưng `normalizeServiceType` của BE không nhận giá trị này (Trả 400 khi tạo lịch). FE giữ `BODY_PAINT` trong type để hiển thị dữ liệu cũ nhưng không đưa vào lựa chọn tạo mới; đề nghị BE chốt có hỗ trợ `BODY_PAINT` hay bỏ khỏi hợp đồng/tài liệu.
- **FE→BE-44 — `GET /quotations` chưa hỗ trợ phân trang server.** Endpoint chỉ trả mảng phẳng, chỉ nhận filter `status/jobCardId/vin/from/to`, không có param `page/size` hay header `X-Total-*`, nên `QuotationsPage` vẫn phân trang phía client. Đề nghị BE bổ sung phân trang + meta như `/job-cards` nếu muốn FE chuyển server-side.
- **FE→BE-45 — Bộ lọc `GET /job-cards` còn hạn chế so với bàn giao.** BE chỉ hỗ trợ `vin,status,fromDate,toDate,includeHistorical,page,size` (một `status` đơn, không có keyword/multi-status/serviceType/advisor). FE đã chuyển sang server pagination nhưng chỉ giữ tìm VIN + chọn một trạng thái; `HandoverPage` lọc một trạng thái; đề nghị BE bổ sung các filter còn thiếu nếu nghiệp vụ cần.
- **FE→BE-46 — Hợp đồng catalog kiểm tra chưa đủ field/lệch quy ước.** `GET /inspection-packages` chưa trả các field tier/deepScan/free/amount discount (FE đang suy tier/deepScan theo code, map giảm 100% thành FREE); `selectionMode` thực tế là `ALL`/`SELECT` (FE map `ALL`/còn lại → chọn nhiều); `InspectionGroup.items` có thể là JSONB dạng chuỗi JSON (FE đã parse); `POST /inspection-packages/{code}/quote` bắt buộc `systemCodes` không rỗng ngay cả với gói `ALL` (FE gửi toàn bộ nhóm active). Đề nghị BE chuẩn hóa DTO và xác nhận có cần endpoint quote gọi thật khi tạo lịch/báo giá hay không (FE hiện tính preview cục bộ, BE vẫn validate khi ghi).
- **FE→BE-47 — Wrapper PATCH hồ sơ tiếp nhận đã có nhưng màn tiếp nhận chưa gọi.** FE bổ sung API `updateStaffReceptionPreliminaryDiagnosis` và `updateStaffReceptionInspectionSelection`, nhưng `ReceptionPage` hiện vẫn dùng luồng lưu cục bộ/marker cũ (đọc ưu tiên field cấu trúc mới). Cần BE xác nhận hai PATCH này là nguồn ghi chính thức/độc lập với luồng hiện tại trước khi FE chuyển hẳn sang gọi API.
- **FE→BE-48 — Tự chuyển `QC_PASSED` cần được giữ ổn định và ghi rõ trong hợp đồng.** FE đã bỏ PATCH trạng thái QC thừa, dựa trên bàn giao BE tự chuyển Job Card sau khi tạo QC pass. Đề nghị BE bổ sung test/ghi chú API để tránh regression; nếu có trường hợp BE không tự chuyển, FE sẽ hiển thị sai trạng thái cho tới khi refetch.

## 16. Bổ sung 16/12/2026 — Rà soát phần FE làm thay BE và đồng bộ theo workshop-service hiện tại

Đợt này chỉ sửa FE (`frontend/apps/staff-portal`, `frontend/packages/api-client`) và hai tài liệu ghi chú; **không sửa `workshop-service`, database, migration hoặc cấu hình backend; không commit/push**. Mục tiêu: chuyển các phần FE tự lưu trong marker `[WORKSHOP-FLOW]`/ghi chú task sang API/field structured BE đã có, giữ fallback marker cho dữ liệu cũ.

### 16.1. FE đã chuyển sang dùng BE

- **Tiếp nhận (`ReceptionPage.tsx`):** trước khi gọi `receiveStaffReception` (khi phiếu `CHECKING/WAITING`), FE gọi `PATCH /receptions/{id}/inspection-selection` khi gói/hệ thống thay đổi (gói `ALL` gửi đủ mã nhóm) và `PATCH /receptions/{id}/preliminary-diagnosis` khi symptoms/findings/checks thay đổi; dùng reception BE trả về cập nhật cache. Luồng nhận xe mới không còn ghi `promisedAt`, gói/hệ thống/phí, `resolution`, chẩn đoán sơ bộ vào marker; form bàn giao đọc ưu tiên `promisedAt`, `inspectionPackageCode`, `inspectionFeePayable`, chẩn đoán/gói từ reception.
- **Job Card (`JobCardDetailPage.tsx`):** `promisedAt` ghi qua `PATCH /job-cards/{id}`; đổi `resolution` ghi qua field structured khi Job Card đã có `inspectionPackageCode`; đọc ưu tiên `job.inspectionPackageCode`, `job.resolution`, `job.inspectionFeePayable`, `job.promisedAt` và reception detail trước marker. `completeInspection` chuyển các task `DIAGNOSIS` sang `IN_PROGRESS` → `FINISHED` rồi gọi `POST /job-cards/{id}/checkout` thay cho PATCH `INSPECTION_COMPLETED` thủ công; bỏ qua bước này nếu chưa có task/ghi chú và báo lỗi rõ.
- **Báo cáo kiểm tra (`InspectionFlowCard.tsx`):** đọc `GET /job-cards/{id}/inspection-reports`, overlay trạng thái/hiện trạng từng mục lên hàng nhập; lưu kết quả PATCH từng item (`status`, `findings`); nghiệm thu quản đốc gọi PATCH `foreman-accept`; tạo hạng mục sửa sau nghiệm thu gửi `sourceType=DIAGNOSIS_FINDING`, `reportItemId`, `approvalOrigin=INSPECTION_FINDING`, `taskType=REPAIR`, `approvalStatus=PENDING_APPROVAL`; phát sinh ngoài báo cáo dùng `ADVISOR_ADDED`/`EXTRA_WORK`. Nếu chưa có report (dữ liệu cũ) vẫn fallback marker.
- **Hạng mục KTV (`TasksPage.tsx`):** tab “Hoàn thành” gửi `status=FINISHED`, kèm `includeFinished`/`includeHistorical`; hiển thị `vehicleModel` BE trả thay cho gọi `GET /vehicles/{vin}` từng dòng.
- **Kanban (`KanbanPage.tsx`):** gói kiểm tra lấy từ `job.inspectionPackageCode` → reception → marker; chẩn đoán sơ bộ ở drawer ưu tiên field reception; nhãn “chỉ kiểm tra” đọc `job.resolution`.
- **API client (`staff-workshop.ts`):** bổ sung type/wrapper inspection report (`getStaffInspectionReport`, `updateStaffInspectionReportItem`, `foremanAcceptStaffInspectionReport`, `generateStaffInspectionRepairTasks`) và mở rộng payload tạo task (`sourceType`, `notes`, `reportItemId`, `approvalOrigin`).
- **Kiểm thử FE:** cập nhật/bổ sung test `InspectionFlowCard.test.tsx` (ghi item BE, nghiệm thu BE, tạo task kèm `reportItemId`), `reception-flow.test.ts` (ưu tiên `job.promisedAt`), `TasksPage.test.tsx` (params lịch sử, không N+1 vehicle). Kết quả chạy ghi ở mục 16.4.

### 16.2. Điểm BE còn thiếu/lệch cần xử lý (FE ghi nhận, không sửa backend)

- **FE→BE-49 — `JobCardResponse` chưa trả `inspectionSystemCodes`.** FE phải gọi thêm `GET /receptions/{id}` để lấy hệ thống đã chọn (hoặc fallback marker/reception cũ), gây N+1 ở `JobCardDetailPage`/`KanbanPage`. Đề nghị BE bổ sung `inspectionSystemCodes` (và có thể `inspectionPackageCode` đồng bộ từ reception) trong `JobCardResponse`.
- **FE→BE-50 — Báo cáo kiểm tra thiếu dữ liệu ngoài kết quả từng mục.** `InspectionReport`/item hiện chỉ lưu `status`, `findings`, `measurements`, `assignedTechnicianId`; chưa có đề xuất sửa (tên hạng mục, giờ công, đơn giá), lựa chọn khách theo mục, phát sinh ngoài gói, phí thu thực tế + lý do override, xin ý khách (`workAuth`), PDF/export. FE vẫn phải giữ các phần này trong marker `[WORKSHOP-FLOW]`. Đề nghị BE bổ sung field/DTO tương ứng hoặc endpoint `inspection-resolution`/authorization (BE-WS-18/19/20).
- **FE→BE-51 — Tách đôi nguồn kết quả giữa Inspection Report và task `DIAGNOSIS`.** PATCH report item không cập nhật ghi chú/trạng thái task, trong khi `checkout` yêu cầu mọi task `DIAGNOSIS` ở `FINISHED` và có `notes` không rỗng (và `INSPECTION_COMPLETED` cũng vậy). FE đang ghi kết quả vào cả task notes (`[NHÓM:...]`, `[KẾT QUẢ KIỂM TRA]`) lẫn PATCH report, rồi tự chuyển task sang `FINISHED` trước checkout. Đề nghị BE thống nhất: hoặc report item PATCH tự đồng bộ task/cho checkout đọc report, hoặc có endpoint tổng hợp `submit inspection` atomic (lưu report + hoàn tất task + checkout).
- **FE→BE-52 — `generate-repair-tasks` chưa dùng được cho luồng khách chọn.** Endpoint tạo task cho mọi item `NEEDS_WORK` với giờ công/đơn giá 0 và bỏ qua lựa chọn khách/đề xuất của kỹ thuật viên; FE chưa gọi. Đề nghị BE bổ sung payload chọn mục + giờ/đơn giá (hoặc trả `taskId` sau khi tạo) và chỉ tạo mục khách duyệt, tiêu chí idempotent rõ ràng.
- **FE→BE-53 — Báo cáo chỉ cho sửa/nghiệm thu trong cửa sổ hẹp và chưa phân quyền theo người được gán.** `GET/PATCH inspection-reports` chỉ cho Job Card `INTAKE/INSPECTING` và report chưa `ACCEPTED`; PATCH item với kỹ thuật viên yêu cầu đúng người được gán; `foreman-accept` giới hạn role. Trong khi `JobCardService.updateDetails` chỉ cho đổi `resolution` ở `INTAKE/INSPECTING/QUOTED`. FE vẫn để BE trả lỗi và hiển thị; đề nghị BE xác nhận trạng thái nào khách được xem lại report đã nghiệm thu và trả cờ quyền trong DTO để FE ẩn/hiện nút chính xác thay vì dựa `canRecordInspection`.
- **FE→BE-54 — Chưa có endpoint đổi gói kiểm tra atomic.** Đổi gói giữa luồng ở FE vẫn hủy/tạo lại task `DIAGNOSIS` và ghi marker; Job Card `inspectionPackageCode`/report/fee snapshot của BE vẫn theo gói cũ sau khi đổi (dễ lệch khi quote/checkout). Đề nghị BE bổ sung `PATCH /job-cards/{id}/inspection-selection` (hoặc tương tự) cập nhật gói + hệ thống + report items + phí trong một transaction (trùng FE→BE-10, BE-WS-20, MY-FE-15).
- **FE→BE-55 — Chưa có API xác nhận thanh toán Finance trong bàn giao.** `HandoverPage.tsx` vẫn dùng nút “Ghi nhận đã thu tiền (mô phỏng)” lưu state phiên và đọc hóa đơn qua `GET /job-cards/{id}/invoice`; BE handover có thể trả 503 nếu hóa đơn > 0 khi chưa có Finance verifier. Cần API/hợp đồng xác nhận thanh toán thật (Finance) gắn với checkout/handover để FE bỏ mô phỏng (trùng MY-FE-06, BE-WS-34).
- **FE→BE-56 — Preview phí gói ở FE vẫn là tính cục bộ.** Catalog BE chưa trả tier/deepScan/discount amount và quote bắt buộc `systemCodes` không rỗng; FE tiếp tục tính preview cục bộ cho đến khi catalog/quote đủ field (trùng FE→BE-46).
- **FE→BE-57 — Xóa trắng chẩn đoán sơ bộ/gói có thể không đồng bộ.** `syncReceptionDraftsToBe` chỉ gửi PATCH khi có giá trị khác rỗng đã đổi, nên thao tác xóa hết nội dung trên UI chưa ghi đè BE (BE vẫn giữ dữ liệu cũ). Đề nghị BE xác nhận có chấp nhận payload rỗng/`null` để xóa không, hoặc FE cần gửi chuỗi rỗng khi người dùng xóa.

### 16.3. Việc chưa làm trong đợt này (giữ trong `MY_TO_DO.md`)

- MY-FE-05 (phân trang quotations), MY-FE-06 (thanh toán Finance thật), MY-FE-07 (gửi thật recall/reminder), MY-FE-10/17 (server pagination/filter/summary các API còn lại), MY-FE-12/13/18 (billingMode/workload/change-log chuẩn hóa) — chờ BE bổ sung contract.

### 16.4. Bằng chứng & giới hạn

- Chỉ kiểm thử FE bằng Vitest/RTL mock contract + type-check; **chưa smoke runtime UI cùng JAR workshop-service/DB thật** trong đợt này. Các luồng mới (reception PATCH trước nhận xe, checkout, report PATCH) cần được chạy thử trên runtime khi có lệnh riêng.
