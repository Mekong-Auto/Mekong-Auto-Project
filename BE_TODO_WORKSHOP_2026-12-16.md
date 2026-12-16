# BE cần làm — Workshop Service (rà soát lại theo code hiện tại, 16/12/2026)

- **Mốc đối chiếu:** nhánh `feature/sv07-staff-portal`, HEAD `94df5de0f4c958afe083344cd9900de66178e875` (`94df5de`, merge `d3ea8cc`), working tree `backend/` và `Data Mekong-Auto/` sạch.
- **Phạm vi:** chỉ đọc source hiện tại của `backend/workshop-service` và đối chiếu cách FE đang gọi API; tài liệu này **chỉ ghi việc BE còn thiếu/mới**, không mang backlog cũ chưa kiểm chứng từ `WORKSHOP_BE_NOTES_FE_SYNC_2026-12-15.md` hay `BE_TODO.md`.
- **Đợt này chỉ sửa tài liệu:** không sửa `workshop-service`, database, migration, cấu hình, test; không build/chạy JAR, không ghi DB, không commit/push.
- **Nhãn:** `[BE]` BE tự làm; `[BE + FE]` phải chốt hợp đồng rồi hai bên cùng đổi; `[CHỜ ...]` phụ thuộc bên khác.
- **Ưu tiên:** `P0` chặn luồng chính; `P1` sai/lệch nghiệp vụ hoặc chặn FE bỏ workaround; `P2` hoàn thiện, không chặn.
- **Mã việc:** `BE-16-01..17` là danh sách chốt lại kỳ này; đã bỏ các mục cũ đã xử lý hoặc không còn là gap.

## 1. Đã xử lý trong code hiện tại — không làm lại

| Hạng mục | Bằng chứng hiện tại |
|---|---|
| Validate `partsCost`, `taxRate` khi tạo báo giá | `ServiceQuotationService.validateQuotationInputs` (`:144-153`), controller `:53-60` |
| Role `SYSTEM_ADMIN`/`GENERAL_MANAGER` ở admin; chặn ngừng khoang đang dùng (`409 SERVICE_BAY_IN_USE`) | `SecurityConfig:68-72`, `AdminMasterDataController:16-79`, `AdminMasterDataService:107-116` |
| Warranty claim kiểm tra nhiều role, bắt buộc lý do từ chối, lưu người/thời điểm/lý do đổi trạng thái | `WarrantyClaimService:149-184`, `WarrantyClaimController:51-59` (phần state legacy còn lại ở BE-16-16) |
| Chẩn đoán sơ bộ cho phép xóa rỗng | `ReceptionService.updatePreliminaryDiagnosis` (`:498-520`) |
| Lựa chọn kiểm tra cho phép xóa ở tầng service | `ReceptionService.applyInspectionSelection` (`:1068-1085`); chỉ còn annotation HTTP chặn, xử lý ở BE-16-02 |
| Lý do lịch sử `RECEIVED` đã là tiếng Việt | `ReceptionService:733-734` |
| Job Card list đã enrich khách/xe/cố vấn/KTV/khoang; change log đã có `taskName`, `changedByName`, `changedByRole` | `JobCardResponseMapper:204-248`, `:251-321` |
| Realtime tiến độ đã có STOMP `/ws/service-progress`, `/ws-workshop` và publish sau commit | `websocket/WorkshopWebSocketConfig`, `ServiceProgressEvents`, `JobCardService:1769`, `JobTaskService:1191`, `QcInspectionService:113` |
| Quote gói kiểm tra đã trả breakdown `base/extra/discount/payable/policy`; FE tự map `tier/deepScan/repairDiscount` từ catalog | `InspectionCatalogService.quote` (`:50-107`), `InspectionPackageQuoteResponse` — **đã bỏ mục này khỏi backlog BE** |
| Nhắc lịch hẹn đã có lịch sử/grace | `AppointmentService.remind` (`:437-475`, `:808-847`) — không nằm trong gap gửi nhắc bảo dưỡng |
| `GET /job-cards/{id}/invoice` đã có; handover đang fail-closed `503` khi chưa có Finance verifier | `JobCardController:164`, `UnavailableFinancePaymentVerifier`, `JobCardService:1976-1984` |

## 2. Bảng việc BE còn phải làm

| Mã | P | Nhãn | Nội dung |
|---|---|---|---|
| BE-16-01 | P0 | BE | Lọc task `DIAGNOSIS` đã `CANCELLED` khi kiểm tra kết quả/checkout và khi gửi báo giá |
| BE-16-02 | P1 | BE + FE | Mở đường xóa gói/hệ thống kiểm tra qua HTTP (PATCH cho rỗng hoặc DELETE) |
| BE-16-03 | P1 | BE | Thống nhất ma trận quyền inspection report, trả cờ quyền trong DTO, chốt quyền KTV tạo task |
| BE-16-04 | P1 | BE + FE | Hợp nhất nguồn kết quả giữa inspection report và task `DIAGNOSIS`/checkout |
| BE-16-05 | P1 | BE | Trả `inspectionSystemCodes` trong `JobCardResponse`/`JobCardListResponse` |
| BE-16-06 | P1 | BE | Bổ sung xe/VIN/mã Job Card vào `TechnicianTaskListResponse` |
| BE-16-07 | P1 | BE + FE | Bổ sung đề xuất sửa/lựa chọn khách/phát sinh/override phí/workAuth/PDF; sửa `generate-repair-tasks` dùng được |
| BE-16-08 | P1 | BE | Endpoint đổi gói kiểm tra atomic (cập nhật card, report, task, phí trong một transaction) |
| BE-16-09 | P1 | CHỜ FINANCE | Finance payment verifier thật + `GET handover-sheet` structured; bỏ nút mô phỏng ở FE |
| BE-16-10 | P1 | BE + FE | Chốt tự chuyển trạng thái `INTAKE → INSPECTING` và không tự nhảy `QC_PENDING` với `INSPECTION_ONLY` |
| BE-16-11 | P1 | BE | Không trả quotation `DRAFT` cho khách hàng ở GET |
| BE-16-12 | P2 | BE | Phân trang/lọc/meta server thống nhất cho các danh sách đang trả toàn bộ |
| BE-16-13 | P2 | BE | Bổ sung audit event reception và làm sạch change log khỏi marker `[WORKSHOP-FLOW]` |
| BE-16-14 | P2 | BE | API điều phối: chi tiết khoang/phiên chiếm, workload/roster, gỡ phân công, `WAITING_PARTS` nếu cần |
| BE-16-15 | P2 | CHỜ NHÀ CUNG CẤP | Gửi thật nhắc triệu hồi/bảo dưỡng và lưu trạng thái gửi |
| BE-16-16 | P2 | BE | Warranty: xử lý seed legacy `PAID` và chốt state machine sau `APPROVED/REJECTED` |
| BE-16-17 | P2 | BE + migration | Ủy quyền phát sinh, deferred repair, override phí/hoàn hủy phí và API customer-portal (nếu thuộc phase) |

## 3. P0 — Chặn luồng chính

### BE-16-01 [P0] [BE] — Bỏ qua `DIAGNOSIS` đã `CANCELLED`

- **Bằng chứng:**
  - `JobCardService.hasInspectionResult` (`JobCardService.java:2248-2254`) lấy mọi task `taskType=DIAGNOSIS`, không loại `CANCELLED`, rồi bắt tất cả `FINISHED` và có `notes`. Hàm này được `validateInspectionResult` (`:2256-2261`), `checkout` nhánh `INSPECTION_ONLY` (`:2057`) và `validateInspectionCompletion` (`:2269`) dùng.
  - `ServiceQuotationService.requireInspectionResults` nhánh không có package (`:616-623`) cũng lọc `DIAGNOSIS` mà không loại `CANCELLED`.
  - `advanceStatusFromTaskProgress` (`:1604-1606`) và `QcInspectionService` đã loại `CANCELLED`; đây là điểm lệch còn lại.
- **Hệ quả:** FE đổi gói bằng cách hủy task chẩn đoán cũ và tạo task mới; task cũ `CANCELLED` làm checkout `INSPECTION_ONLY` luôn trả `409 INSPECTION_RESULT_REQUIRED` dù báo cáo đã nghiệm thu/task mới đã xong.
- **Cần làm:**
  1. Lọc `!"CANCELLED".equals(task.getStatus())` trước khi kiểm rỗng/`FINISHED` ở cả 2 chỗ.
  2. Nếu không còn task chẩn đoán active, trả `409` với code rõ ràng (đề xuất `INSPECTION_DIAGNOSIS_TASKS_EMPTY`) thay vì fail chung.
  3. Grep các chỗ khác đang lọc `"DIAGNOSIS".equals(task.getTaskType())` để đảm bảo thống nhất.
  4. Test: task cũ `CANCELLED` + task mới `FINISHED` có notes → checkout/`INSPECTION_COMPLETED` đạt; chỉ còn task `CANCELLED` → lỗi rõ; nhánh gửi quotation không package cũng bỏ qua task hủy.
- **FE phụ thuộc:** chạy lại luồng đổi gói → lưu kết quả → nghiệm thu → checkout sau khi BE sửa.

## 4. P1 — Lệch hợp đồng, dữ liệu, phân quyền

### BE-16-02 [P1] [BE + FE] — Xóa gói/hệ thống kiểm tra qua HTTP

- **Bằng chứng:** `InspectionSelectionRequest` (`dto/InspectionSelectionRequest.java:8-11`) đặt `@NotBlank` cho `inspectionPackageCode`, nên payload rỗng bị validation chặn trước khi tới `ReceptionService.updateInspectionSelection` (`ReceptionService.java:524-537`). Trong khi `applyInspectionSelection` (`:1068-1085`) đã có nhánh `hasPackage == hasSystems` cả hai false để xóa về `null`/`"[]"`.
- **Cần chốt và làm (chọn 1):**
  - **A (khuyến nghị):** bỏ `@NotBlank` trên field, validate trong service: cho phép cả hai rỗng để xóa; nếu chỉ một bên có dữ liệu trả `400 INSPECTION_SELECTION_REQUIRED`; giữ các code `INSPECTION_SYSTEM_INVALID`, `INSPECTION_SYSTEMS_INCOMPLETE`, `INSPECTION_SYSTEMS_INSUFFICIENT` từ catalog.
  - **B:** giữ PATCH hiện tại, thêm `DELETE /api/v1/services/receptions/{id}/inspection-selection` (cùng quyền, chỉ `CHECKING/WAITING`, idempotent, trả DTO reception đã xóa).
- **Test:** xóa cả hai trường → response `inspectionPackageCode=null`, `inspectionSystemCodes=[]`; gửi gói thiếu systems hoặc systems thiếu gói → 400; reception đã `RECEIVED` → 409.
- **FE phụ thuộc:** sau khi chốt A/B, FE gửi request xóa khi người dùng bỏ chọn hết; hiện FE chưa gửi để tránh 400.

### BE-16-03 [P1] [BE] — Ma trận quyền report, cờ quyền trong DTO, KTV tạo task

- **Bằng chứng:**
  - `SecurityConfig` cho PATCH item/foreman-accept các role `TECHNICIAN, FOREMAN_QC, SERVICE_ADVISOR, ADMIN, SYSTEM_ADMIN, GENERAL_MANAGER, MANAGER, GM` (`:262-266`), nhưng `InspectionReportService.updateItem` chỉ nhận `TECHNICIAN/FOREMAN_QC/SERVICE_ADVISOR` (`:130`) → admin/manager qua security nhưng bị 403 ở service.
  - `foremanAccept` service chỉ nhận `FOREMAN_QC/ADMIN/SYSTEM_ADMIN/GENERAL_MANAGER/MANAGER/GM` (`:218-219`), không có `SERVICE_ADVISOR`; FE hiện bật nút nghiệm thu cho cả advisor → sẽ nhận 403.
  - `SecurityConfig:199` chỉ cho `SERVICE_ADVISOR/FOREMAN_QC` gọi `POST /job-cards/*/tasks`, trong khi `updateItem` cho KTV được gán cập nhật item (`:166-185`). FE đang tạo task phát hiện bằng quyền cố vấn/quản đốc lặp qua `POST /tasks`.
  - `InspectionReportDTO`/`InspectionReportItemDTO` chưa có cờ quyền (`dto/InspectionReportDTO.java:7-16`, `dto/InspectionReportItemDTO.java:6-16`).
- **Cần làm:**
  1. Chốt ma trận role theo hành động: xem report, sửa item, nghiệm thu, tạo task phát hiện, checkout. Khuyến nghị giữ `SERVICE_ADVISOR` không nghiệm thu (nếu đúng nghiệp vụ) và ghi rõ trong contract; hoặc nếu cho phép thì thêm role vào service.
  2. Đồng bộ `SecurityConfig` + `@PreAuthorize` + `requireRole` + FE. Thêm cờ vào `InspectionReportDTO` theo người gọi: `canUpdateItems`, `canForemanAccept`, `canGenerateRepairTasks`, `canCheckout` (hoặc `allowedActions`).
  3. Chốt KTV: nếu muốn KTV tạo task phát hiện, mở endpoint riêng hoặc mở `POST /tasks` có kiểm tra task gắn đúng Job Card/KTV; nếu không, trả `403` rõ và FE ẩn nút tạo task.
  4. Test từng role: advisor gọi foreman-accept, admin/manager gọi updateItem, KTV không được gán gọi updateItem, KTV tạo task (nếu mở).
- **FE phụ thuộc:** sau khi có cờ, FE gate nút theo `canForemanAccept`/`canUpdateItems` thay cho suy luận role tạm; nếu BE chốt không cho KTV tạo task thì FE giữ ẩn.

### BE-16-04 [P1] [BE + FE] — Hợp nhất report và task `DIAGNOSIS`/checkout

- **Bằng chứng:**
  - `InspectionReportService.updateItem` (`:186-212`) chỉ lưu report/item; không đồng bộ task `DIAGNOSIS`.
  - `checkout` nhánh `INSPECTION_ONLY` gọi `validateInspectionResult` (`JobCardService.java:2052-2057`), tức vẫn đọc task notes qua `hasInspectionResult`; `validateInspectionCompletion` cũng vậy (`:2263-2269`).
  - `JobCardService.updateStatus` với package đang đọc report `ACCEPTED` (`:1518-1531`); `ServiceQuotationService.requireInspectionResults` cũng đọc report khi có package (`:601-614`) nhưng đọc task notes khi không package (`:616-623`).
- **Hệ quả:** FE phải ghi kết quả hai nơi (report item + task notes) và tự chuyển task `IN_PROGRESS → FINISHED` trước checkout; dễ lệch trạng thái và còn giữ marker trong notes.
- **Cần chốt và làm:**
  - **A (khuyến nghị — report-driven):** với Job Card có package, `checkout`, `INSPECTION_COMPLETED` và gửi quotation kiểm tra điều kiện report `ACCEPTED` + không còn `NOT_CHECKED`; không yêu cầu notes task `DIAGNOSIS`. Nếu muốn giữ task như tiến độ hiển thị, PATCH item/foreman-accept tự đồng bộ trạng thái task (hoặc đánh dấu task không cần notes).
  - **B:** khi checkout nhận `reportId`/endpoint tổng hợp `POST /job-cards/{id}/inspection-submit`, thực hiện atomic trong 1 transaction: lưu report + task + checkout + hóa đơn/nhắc phí.
  - Nếu vẫn giữ 2 nguồn, ít nhất ghi rõ điều kiện nào là bắt buộc và đồng bộ 1 chiều khi nghiệm thu để FE bỏ ghi task notes.
- **Test:** report đủ item `ACCEPTED`, task notes rỗng/task cũ `CANCELLED` vẫn checkout đạt theo phương án A/B; report còn `NOT_CHECKED` → 409; đổi gói rồi checkout không lệch (phối hợp BE-16-01/08).
- **FE phụ thuộc:** sau khi chốt, FE bỏ ghi notes task `DIAGNOSIS` trùng và bỏ vòng tự chuyển task nếu BE làm thay.

### BE-16-05 [P1] [BE] — Trả `inspectionSystemCodes` trong DTO Job Card

- **Bằng chứng:** `JobCardResponse` (`dto/JobCardResponse.java:7-48`) và `JobCardListResponse` (`:8-49`) chỉ có `inspectionPackageCode`, không có `inspectionSystemCodes`. Entity/Job Card có dữ liệu này và `InspectionReportService.createReport` đọc `card.inspectionSystemCodes` (`:83`) để sinh item.
- **Hệ quả:** FE phải gọi thêm `GET /receptions/{id}` (N+1) hoặc fallback marker; nếu hai nguồn lệch, report sinh item khác nhóm FE hiển thị → `foremanAccept` trả `409 INSPECTION_REPORT_INCOMPLETE`.
- **Cần làm:** thêm `List<String> inspectionSystemCodes` vào cả 2 DTO và mapper; trả `[]` khi không có (không `null`/không lỗi); cập nhật đúng sau khi tạo Job Card từ reception và sau endpoint đổi gói (BE-16-08); giữ tương thích JSON (chỉ thêm field).
- **Test:** tạo từ reception có 2 nhóm → DTO trả đủ 2 mã; đổi gói/không chọn gói → trả đúng mảng/`[]`.
- **FE phụ thuộc:** FE bỏ query reception để lấy systems, dùng `job.inspectionSystemCodes` trước marker.

### BE-16-06 [P1] [BE] — Bổ sung thông tin xe/Job Card vào task DTO

- **Bằng chứng:** `TechnicianTaskListResponse` (`dto/TechnicianTaskListResponse.java:7-25`) chỉ có `id, jobCardId, bayId, technicianId, taskName, operationCode, standardLaborHours, hourlyRate, status, taskType, approvalStatus, sourceType, sourceRequestItemId, notes, startedAt, finishedAt, technicianName, bayNumber`; thiếu `vehicleModel`, `licensePlate`, `vin`, `jobCardNumber` (tùy chọn `customerName`). `JobCardListResponse` đã có các field này (`JobCardResponseMapper:228-246`).
- **Hệ quả:** FE `TasksPage` phải gọi thêm `GET /job-cards?page=0&size=200` rồi join theo `jobCardId`; Job Card ngoài 200 bản ghi/trang đầu hiển thị “Xe” và tìm kiếm theo xe/biển số sai.
- **Cần làm:** enrich task list bằng batch query/join hiện có (không N+1), thêm field vào DTO, giữ nguyên filter `status/fromDate/toDate/includeHistorical/includeFinished/page/size` và header phân trang; test dữ liệu trả về khi task thuộc nhiều Job Card.
- **FE phụ thuộc:** FE bỏ query join 200 Job Card, hiển thị field trực tiếp từ task DTO.

### BE-16-07 [P1] [BE + FE] — Mô hình đề xuất sửa/lựa chọn khách và sửa `generate-repair-tasks`

- **Hiện trạng:** `InspectionReportDTO` chỉ có header + items; `InspectionReportItemDTO` (`dto/InspectionReportItemDTO.java:6-16`) chỉ có `status/findings/measurements/assignedTechnicianId/submittedBy/submittedAt`. Entity report/item cũng chỉ các cột cơ bản.
- **Còn thiếu cho nghiệp vụ FE đang giữ trong marker:** đề xuất sửa theo item (tên việc/giờ công/đơn giá/ghi chú), lựa chọn khách (`APPROVED/REJECTED/DEFERRED/PENDING`), phát sinh ngoài gói (`OUT_OF_SCOPE`/`OTHER`), phí thu thực tế + lý do override, ủy quyền thi công (`workAuth`), phiên bản/PDF báo cáo. FE đang ghi `repairChoices`, `workAuth`, `feeOverrideReason`, `deferredRepair` vào `[WORKSHOP-FLOW]` (`InspectionFlowCard.tsx:434,498,535,613,639`).
- **`generate-repair-tasks` chưa dùng được:** controller không nhận body (`InspectionReportController.java:50-55`), service tạo task cho **mọi** item `NEEDS_WORK` với `standardLaborHours=0`, `hourlyRate=0` (`InspectionReportService.java:267-291`), không theo lựa chọn khách/đề xuất và không nhận giá. FE đang tự gọi `POST /tasks` lặp theo item.
- **Cần làm:**
  1. Bổ sung DTO/entity/cột (migration nếu cần, được duyệt riêng) cho đề xuất sửa + lựa chọn khách + phát sinh ngoài gói + override phí + workAuth + PDF/version; hoặc tách endpoint `inspection-resolution`/`inspection-authorizations` và ghi rõ contract.
  2. Sửa `generate-repair-tasks` nhận payload chọn item/đề xuất (hoặc lấy đề xuất đã lưu), gán giờ công/đơn giá/ghi chú, chỉ tạo mục được duyệt/chọn, trả `taskIds`/task; giữ idempotent theo `sourceReportItemId`. Nếu giữ body rỗng cũ, deprecate rõ để không ghi đè giá 0.
  3. Cập nhật DTO report/item để FE đọc lại sau reload.
- **Test:** tạo task chỉ cho đề xuất được chọn, giá/giờ đúng, gọi lại không tạo trùng; report trả đủ đề xuất/lựa chọn sau reload.
- **FE phụ thuộc:** FE bỏ marker `repairChoices/workAuth/feeOverrideReason/deferredRepair`, gọi API mới và dùng `generate-repair-tasks` thay cho `POST /tasks` lặp.

### BE-16-08 [P1] [BE] — Endpoint đổi gói kiểm tra atomic

- **Bằng chứng:** `JobCardUpdateRequest` (`dto/JobCardUpdateRequest.java:9-27`) chỉ có `foremanId, intakeOdometer, fuelLevel, initialSymptoms, resolution, promisedAt`; không có `inspectionPackageCode/systemCodes`. FE `JobCardDetailPage.changeInspectionPackageMutation` đang tự hủy task `DIAGNOSIS` cũ, tạo task mới và ghi marker; phí `updateDetails` (`JobCardService.java:1453-1459`) tính theo systems cũ trên card, report vẫn sinh theo dữ liệu cũ.
- **Cần làm:** thêm endpoint (đề xuất `PATCH /api/v1/services/job-cards/{id}/inspection-selection`) body `{ inspectionPackageCode, systemCodes }`:
  - Quyền `SERVICE_ADVISOR/FOREMAN_QC`; chỉ cho Job Card `INTAKE/INSPECTING` (chưa thi công); idempotent khi gửi lại cùng lựa chọn.
  - Validate bằng `InspectionCatalogService.quote` (gói active, systems active, min systems, gói `ALL` đủ systems).
  - Trong 1 transaction: cập nhật `inspectionPackageCode`, `inspectionSystemCodes`; tính lại `inspectionFeeQuoted/Payable`; xử lý report `DRAFT/SUBMITTED` (reset/tạo lại item theo nhóm mới hoặc khóa nếu đã `ACCEPTED`); hủy task `DIAGNOSIS` cũ chưa bắt đầu và tạo/cập nhật task theo nhóm mới.
  - Trả DTO Job Card (có `inspectionSystemCodes` — BE-16-05); mã lỗi rõ: `INSPECTION_PACKAGE_LOCKED` (report đã nghiệm thu/đã thi công), `INSPECTION_SYSTEM_INVALID`, `INSPECTION_SYSTEMS_INCOMPLETE`, `INSPECTION_SYSTEMS_INSUFFICIENT`.
- **Test:** rollback khi validate lỗi giữa chừng; report/task/phí đồng bộ sau đổi; đổi khi report đã `ACCEPTED` trả 409; phối hợp BE-16-01 để task cũ `CANCELLED` không chặn checkout.
- **FE phụ thuộc:** FE gọi 1 endpoint thay cho chuỗi PATCH/hủy-tạo task/marker.

### BE-16-09 [P1] [CHỜ FINANCE/IDENTITY] — Thanh toán Finance thật + phiếu bàn giao structured

- **Hiện trạng:** `JobCardService.handover` (`:1976-1984`) gọi `FinancePaymentVerifier.requirePaid`; bean hiện tại `UnavailableFinancePaymentVerifier` luôn trả `503 FINANCE_PAYMENT_VERIFICATION_UNAVAILABLE`. `GET /job-cards/{id}/invoice` đã có (`JobCardController:164`), nhưng chưa có `GET /job-cards/{id}/handover-sheet` hay snapshot structured; grep source/migrations không có `handover-sheet`, `feeOverride`, `deferred_repair`.
- **Hệ quả:** FE Handover đang phải giữ nút mô phỏng thu tiền/state phiên và dựng lại phiếu bàn giao từ reception/form/marker; reload/deep-link không có trạng thái xác nhận thật.
- **Cần phối hợp Finance/Identity:**
  1. Chốt API/verifier xác nhận thanh toán thật (tiền mặt/chuyển khoản/cọc) và trạng thái trả về trong invoice/Job Card (đã thu/chưa thu, phương thức, thời điểm, người/hệ thống xác nhận). Chỉ nguồn Finance tin cậy hoặc `FINANCE_CASHIER` được ghi nhận; không nhận actor từ body client.
  2. Thay `UnavailableFinancePaymentVerifier` bằng adapter/webhook nội bộ có xác thực; khi hóa đơn = 0 giữ luồng policy-only hiện tại; trước khi có adapter tiếp tục fail-closed 503.
  3. Thêm endpoint/DTO phiếu bàn giao structured từ dữ liệu BE (phí kiểm tra, quyết định sửa, đề xuất/lựa chọn khách, override phí, ghi chú, chữ ký/người lập) để FE đọc lại sau reload.
- **Test:** hóa đơn 0đ đi handover không gọi Finance; >0đ chưa thanh toán → 409/503 đúng contract; đã thanh toán → `COMPLETED`; gọi lại `handover` idempotent; handover-sheet khớp hóa đơn/Job Card.
- **FE phụ thuộc:** bỏ nút mô phỏng, hiển thị trạng thái thật và bỏ `reconstructHandoverSheet` fallback marker.

### BE-16-10 [P1] [BE + FE] — Chốt luồng `INTAKE → INSPECTING → checkout INSPECTION_ONLY`

- **Bằng chứng:** transition `INTAKE → INSPECTING` hợp lệ (`JobCardService.java:2304-2314`); `checkout` `INSPECTION_ONLY` bắt buộc card đang `INSPECTING` (`:2052-2055`). Trong khi `JobTaskService.updateStatus` gọi `advanceStatusFromTaskProgress` (`:1600-1638`): card `INTAKE` + task `IN_PROGRESS` bị đẩy sang `IN_PROGRESS`, tất cả task active `FINISHED` bị đẩy sang `QC_PENDING` (`:1611-1617`). FE hiện không PATCH `INSPECTING` trước khi cập nhật task; checkout sẽ 409 trên runtime.
- **Cần chốt/hỗ trợ BE:**
  1. Xác nhận `INTAKE → INSPECTING` không có điều kiện ẩn ngoài quyền `SERVICE_ADVISOR/FOREMAN_QC` + trạng thái card.
  2. Khuyến nghị phòng vệ ở BE: với card có gói kiểm tra/`resolution=INSPECTION_ONLY`, khi task chẩn đoán bắt đầu thì auto `INTAKE → INSPECTING` (không nhảy `IN_PROGRESS`), và khi task chẩn đoán xong không tự nhảy `QC_PENDING` trước checkout — tránh 409 cho mọi client.
  3. Nếu BE không auto, ghi rõ trong tài liệu API rằng client phải PATCH `INSPECTING` trước khi chạy task; bổ sung test cho chuỗi `createFromReception → PATCH INSPECTING → task → checkout` và chuỗi client quên PATCH.
- **FE phụ thuộc:** FE-16-01 vẫn chủ động PATCH `INSPECTING`; sau khi BE chốt auto thì cập nhật test/order cho phù hợp.

### BE-16-11 [P1] [BE] — Không trả quotation `DRAFT` cho khách hàng

- **Bằng chứng:** `ServiceQuotationService.getByJobCard` (`:155-158`) và `getById` (`:160-165`) chỉ validate quyền sở hữu customer rồi trả toàn bộ quotation, gồm `DRAFT`. `SecurityConfig:194-197` cho `CUSTOMER` gọi GET quotation. Trong khi approve/reject đã chặn customer thao tác trên `DRAFT` (`:244-245`, `:480-481`).
- **Cần làm:** lọc `DRAFT` với actor `CUSTOMER` ở tầng service/query (không chỉ ẩn ở FE); quyết định trả rỗng/404 hay ẩn khỏi danh sách nhưng phải thống nhất cho cả `getByJobCard`, `getById`; staff/warranty specialist giữ quyền xem theo product. Test customer không đọc được bản nháp qua cả 2 endpoint, advisor/foreman vẫn xem được.
- **FE phụ thuộc:** sau khi BE lọc, FE bỏ lọc `DRAFT` phía client ở `QuotationsPage` (hiện đang tự ẩn theo `canQuote`).

## 5. P2 — Hoàn thiện, không chặn luồng chính

### BE-16-12 [P2] [BE] — Phân trang/lọc/meta server thống nhất

- **Bằng chứng:** `GET /quotations` (`ServiceQuotationController:38-51`) trả `List` không có `page/size`; `GET /job-cards` (`JobCardController:108-117`) chỉ có `vin/status/fromDate/toDate/includeHistorical/page/size`, thiếu `keyword/serviceType/advisorId`; `GET /warranty-claims` (`WarrantyClaimController:38-43`) chỉ có `vin`; recall list/affected và maintenance reminders (`RecallCampaignController:17-20`, `MaintenanceReminderController:16-20`) trả toàn bộ; appointments cũng chưa paginate. FE đang client-paginate ở `QuotationsPage`, `AppointmentsPage`, `WarrantyClaimsPage`, `RecallCampaignsPage`, `MaintenancePage`.
- **Cần làm:** chọn một kiểu meta thống nhất (header `X-Total-Count/X-Page/X-Page-Size/X-Total-Pages` như `/job-cards` hoặc envelope `meta`, ghi rõ `page` 0/1-based); thêm `page/size` + filter cơ bản (`status/keyword/fromDate/toDate` tùy màn) cho các endpoint trên; giữ tương thích field hiện có, test page rỗng trả `200 []` không 404/500.
- **FE phụ thuộc:** chuyển các màn sang server page/filter khi API sẵn sàng; không làm lại phần quote/catalog.

### BE-16-13 [P2] [BE] — Audit reception và làm sạch change log khỏi marker

- **Bằng chứng:** `ReceptionService.recordHistory` chỉ được gọi tại `:340,423,663,678,733,766` (CREATED/REOPENED/CHECKING_STARTED/RETURNED_TO_WAITING/RECEIVED/CANCELLED), không có event khi thêm/sửa/xóa hạng mục, đổi gói kiểm tra, lưu chẩn đoán sơ bộ, thêm ảnh. `JobCardChangeLogDTO` (`dto/JobCardChangeLogDTO.java:6-19`) đã được enrich actor/task nhưng vẫn trả `actionType/fieldName/oldValue/newValue` thô; `JobCardService.updateDetails` ghi nguyên `initial_symptoms` vào change log (`:1427-1435`), nên marker `[WORKSHOP-FLOW]` FE đang chèn vẫn tạo diff rác.
- **Cần làm:** bổ sung event audit cho các thao tác reception quan trọng (tối thiểu thêm/sửa hạng mục, đổi selection, chẩn đoán sơ bộ, ảnh) hoặc ghi rõ danh sách event được hỗ trợ; thêm `reasonCode`/`displayMessage` nếu FE cần hiển thị thân thiện; khi ghi diff `initial_symptoms` loại/tách marker `[WORKSHOP-FLOW]` để không tính là thay đổi triệu chứng nghiệp vụ (hoặc chuẩn hóa sau khi BE-16-07/08 có field structured). Giữ field raw cho debug.
- **FE phụ thuộc:** FE rút gọn map tạm trong `job-card-change-log.ts`, bỏ tách marker thủ công sau khi BE xử lý.

### BE-16-14 [P2] [BE] — API điều phối khoang/KTV còn thiếu

- **Bằng chứng:** `ResourceAvailabilityService` (`:42-107`) chỉ trả `ServiceBayAvailabilityDTO(id, bayNumber, active, status)` và `TechnicianAvailabilityDTO(id, fullName, roleCode, status)`; `ServiceBay` chỉ có `id/bayNumber/active` (`entity/ServiceBay.java`). Chưa có chi tiết khoang/phiên chiếm (giờ vào-ra, Job Card, KTV), lịch sử phân công, workload (`activeTaskCount/activeLaborHours/capacity/shift/roster`), API gỡ/chia lại phân công, và `WAITING_PARTS` (grep source/migration không có). FE Kanban đang tự ghép từ list Job Card và lưu vị trí/roster localStorage.
- **Cần làm (chỉ phần còn thiếu, không làm lại phần đã có):**
  1. DTO chi tiết khoang/phiên chiếm + lịch sử phân công khoang/KTV; API gỡ/chuyển phân công nhanh nếu cần (hiện `dispatch` chỉ gán, chưa có unassign).
  2. Enrich hoặc endpoint workload KTV: số task active, giờ active, ca/capacity, trạng thái quá tải; roster là dữ liệu nghiệp vụ nếu cần (hiện không có bảng/API).
  3. Nếu nghiệp vụ cần trạng thái chờ phụ tùng, bổ sung `WAITING_PARTS` vào state machine task/card + UI mapping (cần chốt schema và quyền trước).
  4. DTO admin trả object rõ thay vì entity thô nếu có bổ sung field.
- **Không làm lại:** chặn đóng khoang đang dùng (`AdminMasterDataService:107-116`), đồng bộ role admin, realtime STOMP (đã có). Test DTO mới + migration nếu thêm cột/bảng.

### BE-16-15 [P2] [CHỜ NHÀ CUNG CẤP] — Gửi thật triệu hồi/nhắc bảo dưỡng

- **Bằng chứng:** `RecallCampaignService.invite` (`:53-63`) chỉ set `invited=true`, `invitedAt`, chưa gửi email/SMS và không lưu trạng thái gửi. `MaintenanceReminderController` (`:16-20`) chỉ có GET list/mine, chưa có POST gửi/`remindedAt`/lịch sử gửi. (Appointment reminder đã có lịch sử/grace — không thuộc mục này.)
- **Cần làm:** chốt kênh gửi (EMAIL/SMS/ZALO) và adapter nhà cung cấp; lưu trạng thái từng đích gửi `PENDING/SENT/FAILED`, thời điểm, lỗi, người gửi; thêm API gửi nhắc bảo dưỡng và cập nhật response recall để FE hiển thị đúng; nếu chưa có nhà cung cấp, giữ rõ chế độ đánh dấu “chưa gửi” và không báo thành công giả. Test mock adapter thành công/thất bại/idempotent theo kênh-thời điểm.

### BE-16-16 [P2] [BE] — Warranty claim legacy `PAID` và state machine sau quyết định

- **Bằng chứng:** `WarrantyClaimService.normalizeStatus` (`:186-194`) chỉ nhận `SUBMITTED/OPEN/PENDING_APPROVAL/APPROVED/REJECTED/COMPLETED/CLOSED/CANCELLED`; `validTransition` (`:196-203`) không có transition từ `APPROVED/REJECTED/COMPLETED/CLOSED` nên các trạng thái đó bị kẹt. Seed legacy có claim `10003` status `PAID` (`Data Mekong-Auto/postgresql/workshop_seed.sql:387`), không thuộc tập trên.
- **Cần chốt/làm:** xác nhận nghiệp vụ chỉ cần tới `APPROVED/REJECTED` hay có bước hoàn tất/chi trả; nếu chỉ tới quyết định thì sửa seed/mapping `PAID` legacy để không trả trạng thái ngoài contract; nếu cần thêm bước thì mở rộng `normalizeStatus`/`validTransition` + migration/test. Giữ role/rejection hiện tại; phân trang list nằm ở BE-16-12.
- **Test:** claim seed `PAID` đọc/PATCH không gây lỗi không rõ; transition hợp lệ sau `APPROVED` (nếu có) và chặn transition sai trả 409 đúng code.

### BE-16-17 [P2] [BE — cần duyệt migration nếu làm] — Ủy quyền phát sinh, deferred repair, override phí/hoàn hủy phí

- **Bằng chứng:** grep `backend/workshop-service/src/main` và `Data Mekong-Auto/postgresql/migrations` hiện không có `inspection_authorization`, `deferred_repair`, `feeOverride`/`credit_note`/refund phí kiểm tra; migrations hiện dừng ở `035_workshop_warranty_claim_status_audit.sql`. FE đang lưu `deferredRepair`, `feeOverrideReason`, `workAuth` trong marker (`InspectionFlowCard.tsx:535,613,639`).
- **Cần chốt phạm vi với sản phẩm trước khi code:**
  1. Nếu thuộc phase hiện tại: thiết kế bảng/API ủy quyền phát sinh giữa chừng (tạo/duyệt/từ chối/đọc, chặn thi công phần chưa duyệt), lưu deferred repair và chuyển tiếp sang báo giá/bàn giao, audit override phí + chính sách hoàn/hủy phí; bổ sung endpoint customer-portal tương ứng nếu khách duyệt trên cổng khách.
  2. Nếu chưa thuộc phase: ghi rõ out-of-scope trong tài liệu contract để FE tiếp tục giữ marker/fallback, không hứa bỏ marker.
- **Phụ thuộc:** nên làm sau khi chốt mô hình report BE-16-07 và đổi gói BE-16-08; mọi thay đổi schema cần in SQL/rollback và được duyệt riêng trước khi áp dụng.

## 6. Hợp đồng cần chốt sớm để FE bỏ workaround

1. **Report/item & quyền:** chốt BE-16-03 (advisor có nghiệm thu không, KTV có tạo task không, cờ quyền trong DTO) và BE-16-07 (field đề xuất/lựa chọn khách/override/workAuth/PDF + payload `generate-repair-tasks`).
2. **Checkout/kiểm tra:** chốt BE-16-04 (report-driven hay atomic submit), BE-16-10 (`INTAKE → INSPECTING` auto hay client PATCH), giữ bộ error code hiện có (`INSPECTION_RESULT_REQUIRED`, `INSPECTION_FEE_REQUIRED`, `INSPECTION_REPAIR_TASKS_EXIST`, `JOB_CARD_INVALID_STATE`, `INSPECTION_REPORT_INCOMPLETE`...).
3. **Lựa chọn gói:** chốt BE-16-02 (PATCH rỗng hay DELETE) và BE-16-08 endpoint đổi gói atomic; thống nhất trả `inspectionSystemCodes` trong Job Card DTO (BE-16-05).
4. **Task DTO:** thêm field xe/mã Job Card (BE-16-06), giữ nguyên filter/paging hiện hữu.
5. **Quotation khách:** BE-16-11 lọc `DRAFT`; BE-16-12 chọn kiểu meta phân trang thống nhất.
6. **Finance/handover:** BE-16-09 chốt ai ghi nhận thanh toán, DTO trạng thái thanh toán và `handover-sheet`; chưa có adapter tiếp tục `503` fail-closed.
7. **Audit/error:** lỗi trả `{status, code, message, details, timestamp, path}`; danh sách rỗng trả `200 []`; không đưa marker `[WORKSHOP-FLOW]` vào diff hiển thị.

## 7. Việc FE tự sửa (không phải việc BE)

- FE tự PATCH `status=INSPECTING` trước khi chạy task/checkout (FE-16-01) và tự sync xóa chẩn đoán sơ bộ (FE-16-02) — BE đã cho phép clear.
- FE tự đảo ưu tiên dữ liệu BE trước marker (FE-16-03), gate nút nghiệm thu theo role/cờ (FE-16-04), giảm ghi marker trùng (FE-16-05), sửa flake test và bổ sung test (FE-16-06).
- Chi tiết ở `FE_TODO_NEXT_2026-12-16.md`.

## 8. Kiểm thử/nghiệm thu BE tối thiểu

- **Unit/controller tests bắt buộc:**
  - `JobCardService`: `hasInspectionResult` bỏ task `CANCELLED`; checkout `INSPECTION_ONLY` với task cũ hủy + task mới xong; chỉ còn task hủy trả code rõ.
  - `ServiceQuotationService.requireInspectionResults`: nhánh package đọc report `ACCEPTED`; nhánh legacy bỏ task `CANCELLED`; customer không đọc được `DRAFT`.
  - `ReceptionService`: xóa gói/hệ thống qua HTTP; validate selection; event audit mới (nếu làm BE-16-13).
  - `InspectionReportService`: ma trận role từng hành động; cờ quyền DTO; đồng bộ report ↔ task theo phương án chốt; `generateRepairTasks` nhận payload chọn/giá/giờ + idempotent.
  - `JobCardService`: đổi gói atomic rollback/rollback lỗi giữa chừng, report/task/phí đồng bộ; transition `INTAKE → INSPECTING` theo contract.
  - DTO: `JobCardResponse/ListResponse.inspectionSystemCodes`, `TechnicianTaskListResponse` đủ field xe/Job Card; pagination/meta các list mới sửa.
- **Integration/runtime:** bổ sung test cho luồng `createFromReception → INSPECTING → report → foreman-accept → checkout INSPECTION_ONLY → handover` (0đ và >0đ/Finance fail-closed) chạy trên PostgreSQL 17 cô lập nếu có điều kiện.
- **Bằng chứng bàn giao:** commit/HEAD, lệnh test + log kết quả, migration mới (nếu có) và ảnh hưởng dữ liệu cũ; **không coi unit/mock là nghiệm thu DB thật/JAR thật**.

## 9. Bằng chứng & giới hạn đợt rà soát này

- Chỉ đọc source tĩnh trên HEAD `94df5de`; đã đối chiếu trực tiếp các file/dòng nêu trên. **Không chạy Maven/test, không build/kiểm hash JAR, không chạy DB/migration/runtime; không sửa backend/DB/config; không commit/push.**
- Vì vậy các mục trong tài liệu này là **kết quả đọc code**, chưa phải PASS/FAIL runtime; BE cần tự chạy test và ghi log khi triển khai.
- Working tree `backend/` và `Data Mekong-Auto/` sạch tại thời điểm rà soát; các thay đổi FE/tài liệu đang có trong working tree là của đợt trước, không thuộc phạm vi tài liệu BE này.
