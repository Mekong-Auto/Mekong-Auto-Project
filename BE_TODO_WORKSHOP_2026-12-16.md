# BE còn cần làm — Workshop Service (chốt theo code hiện tại, 17/12/2026)

- **Mốc đối chiếu:** nhánh `feature/sv07-staff-portal`, HEAD `75ea627` (merge `e8aaf6c`), gồm 3 commit BE mới: `cc44bb9`, `b1cba17`, `e8aaf6c`; `backend/` và `Data Mekong-Auto/` sạch tại thời điểm rà soát.
- **Phạm vi:** chỉ đọc source hiện tại của `backend/workshop-service` và đối chiếu FE Staff Portal. Tài liệu **chỉ giữ việc BE còn thiếu/mới**, không lặp lại việc đã xử lý hoặc backlog cũ chưa kiểm chứng.
- **Đợt này:** chỉ sửa FE và tài liệu; **không sửa `workshop-service`, database, migration, cấu hình backend**, không chạy Maven/DB/JAR, không commit/push.
- **Nhãn:** `[BE]` BE tự làm; `[BE + FE]` phải chốt hợp đồng rồi hai bên cùng đổi; `[CHỜ ...]` phụ thuộc bên khác; `[DEPLOY]` cấu hình/hạ tầng khi phát hành.
- **Ưu tiên:** `P0` chặn luồng chính; `P1` sai/lệch nghiệp vụ hoặc chặn FE bỏ workaround; `P2` hoàn thiện, không chặn.

## 1. Đã xử lý trong 3 commit BE gần nhất — không làm lại

| Mục cũ | Trạng thái hiện tại / bằng chứng source |
|---|---|
| BE-16-01 — bỏ qua `DIAGNOSIS` đã hủy | Đã lọc `CANCELLED` ở `JobCardService.hasInspectionResult` và `ServiceQuotationService.requireInspectionResults` (nhánh legacy); nếu không còn task chẩn đoán active trả `409 INSPECTION_DIAGNOSIS_TASKS_EMPTY`. |
| BE-16-02 — xóa gói/hệ thống kiểm tra qua HTTP | `InspectionSelectionRequest` đã bỏ `@NotBlank`; `PATCH /api/v1/services/receptions/{id}/inspection-selection` nhận `inspectionPackageCode: null` + `systemCodes: []` để xóa. FE đã gửi payload xóa khi người dùng bỏ chọn hết. |
| BE-16-03 — quyền report & cờ quyền trong DTO | `InspectionReportDTO` đã có `canUpdateItems`, `canForemanAccept`, `canGenerateRepairTasks`, `canCheckout`; `updateItem` cho phép thêm `ADMIN/SYSTEM_ADMIN/GENERAL_MANAGER/MANAGER/GM` và KTV được cập nhật item được phân công; `foremanAccept` vẫn không cho `SERVICE_ADVISOR`; `foremanAccept` tự chuyển task `DIAGNOSIS` chưa `FINISHED` sang `FINISHED`. FE đã gate theo cờ này. |
| BE-16-04 — report-driven cho Job Card có gói | `validateInspectionResult(JobCard)` dùng report `ACCEPTED` + không còn `NOT_CHECKED` cho Job Card có `inspectionPackageCode`; `checkout` nhánh `INSPECTION_ONLY`, `validateInspectionCompletion`, `updateStatus(QUOTED)` và gửi quotation cũng đọc report. FE `completeInspection` chỉ gọi `checkout` (không ghi notes task `DIAGNOSIS` trước checkout). |
| BE-16-05 — `inspectionSystemCodes` trong DTO Job Card | Đã thêm vào `JobCardResponse` và `JobCardListResponse`; FE ưu tiên `job.inspectionSystemCodes` trước reception/marker. |
| BE-16-06 — field xe/Job Card trong task DTO | `TechnicianTaskListResponse` đã có `vehicleModel`, `licensePlate`, `vin`, `jobCardNumber`, `customerName`; FE `TasksPage` đã bỏ join 200 Job Card. |
| BE-16-08 — đổi gói kiểm tra atomic | Đã có `PATCH /api/v1/services/job-cards/{id}/inspection-selection` (roles `SERVICE_ADVISOR/FOREMAN_QC`); reset report/task/phí trong một transaction, trả `409 INSPECTION_PACKAGE_LOCKED` khi đã nghiệm thu/đã thi công. FE đã gọi endpoint này, không còn tự hủy/tạo task `DIAGNOSIS`. |
| BE-16-10 — `INTAKE → INSPECTING` và không nhảy `QC_PENDING` | `advanceStatusFromTaskProgress` tự chuyển `INTAKE → INSPECTING` khi task `DIAGNOSIS` vào `IN_PROGRESS` với luồng kiểm tra; không tự nhảy `QC_PENDING` khi chỉ task `DIAGNOSIS` xong. FE đã bỏ PATCH `INSPECTING` thủ công. |
| BE-16-11 — ẩn quotation `DRAFT` với khách | `ServiceQuotationService.getByJobCard/getById` đã lọc `DRAFT` khi actor là customer. FE vẫn giữ lọc client theo `canQuote` cho staff/KTV; không còn phụ thuộc BE cho khách. |
| BE-16-16 — warranty `PAID`/`CLOSED` | `WarrantyClaimService` đã nhận `PAID`/`CLOSED`, có transition `APPROVED → PAID → CLOSED`, tách quyền cập nhật/quyết định và bắt buộc lý do từ chối; FE đã bổ sung nhãn/trạng thái `PAID`. |
| Migration 007 | `007_workshop_completion.sql` được gia cố trong `cc44bb9`; không cần xử lý thêm ở FE. |

## 2. Bề mặt BE mới (đã nối FE, cần BE/Deploy lưu ý)

### 2.1. Phụ kiện trước bàn giao (`b1cba17`, migration `036`)

- Controller `/api/v1/services/pre-delivery-accessories`:
  - `GET /{salesRequestId}`: roles `CAR_SALES_STAFF/SALES_MANAGER/SERVICE_ADVISOR/FOREMAN_QC/ADMIN/SYSTEM_ADMIN/GENERAL_MANAGER/MANAGER/GM/SERVICE_MANAGER`; trả `WorkshopSummarySnapshot`.
  - `PUT /{id}` (Sales), `POST /{id}/cancel` (Sales, body `{requestVersion, reason?}`): bắt buộc header `Idempotency-Key` dạng UUID.
  - Hành động xưởng: `POST /{id}/evaluate-pricing` (không body), `confirm` (`{jobCardId?, estimatedStartAt, estimatedCompletionAt, reason?, advisorNotes?}`), `request-revision`/`reject` (`{reason @NotBlank, advisorNotes?}`), `sync-execution` (`{jobCardId}`).
- **Giới hạn hợp đồng hiện tại:** không có endpoint danh sách/tìm kiếm; `WorkshopSummarySnapshot` chỉ có header/tóm tắt (confirmation, sourcedPricing tổng, execution, QC, cancellation), **không có mảng items/hạng mục hay breakdown giá theo dòng**; trạng thái `requestVersion`/hash không đọc được chi tiết. Vì vậy FE chỉ tra cứu theo UUID `salesRequestId` đã biết và thao tác trên snapshot.
- **FE đã làm:** `PreDeliveryAccessoriesPage` (tra cứu UUID, hiển thị snapshot, gate role, gọi các action, tạo UUID idempotency, xử lý lỗi Việt hóa), route `/staff/service/pre-delivery-accessories` + menu.

### 2.2. Đồng bộ bàn giao từ Sales (`e8aaf6c`, migration `038`)

- Controller `/api/v1/services/integrations/sales-deliveries`:
  - `GET /status`: roles `SERVICE_ADVISOR/FOREMAN_QC/SERVICE_MANAGER/ADMIN/SYSTEM_ADMIN/GENERAL_MANAGER/MANAGER/GM`; trả checkpoint, last run, `countsByStatus`, lỗi gần nhất.
  - `POST /sync`, `POST /reconcile`, `POST /{handoverId}/sync`: chỉ `SERVICE_ADVISOR/FOREMAN_QC`; lỗi `503 SALES_SYNC_DISABLED`, `409 SALES_SYNC_ALREADY_RUNNING`, `502 SALES_SYNC_FAILED`.
- **Cấu hình:** `workshop.sales.base-url` (`SALES_SERVICE_URL`, default `http://localhost:8082`); `workshop.sales.sync.enabled` (`WORKSHOP_SALES_SYNC_ENABLED`, **mặc định `false`**), kèm lookback/page-size/default-brand. Code hiện **không có `@Scheduled`** — chỉ chạy khi gọi endpoint thủ công.
- **FE đã làm:** `SalesDeliverySyncPage` (xem status, nút sync/reconcile/sync một handover theo role, validate UUID, hiển thị lỗi 503/409/502), route `/staff/service/sales-delivery-sync` + menu.
- **Còn thiếu để vận hành thật:** bật cờ + cấu hình Sales URL và áp migration `036`/`038` (và các migration nền trước đó) trên DB đích; chưa có bằng chứng runtime/DB cho các màn mới.

## 3. Việc BE còn phải làm

| Mã | P | Nhãn | Nội dung |
|---|---|---|---|
| BE-16-03b | P1 | BE + sản phẩm | Chốt KTV có được tạo task sửa chữa/phát hiện không; hiện `POST /job-cards/*/tasks` chỉ cho `SERVICE_ADVISOR/FOREMAN_QC` nên FE vẫn ẩn với KTV. |
| BE-16-04b | P2 | BE + FE | Dọn nốt ghi chú task `DIAGNOSIS` trùng cho Job Card có gói: BE đã report-driven nhưng vẫn nhận notes; FE vẫn ghi notes để hiển thị/legacy. Chỉ bỏ khi chốt không còn cần fallback legacy. |
| BE-16-07 | P1 | BE + FE | Đề xuất sửa theo item, lựa chọn khách (`APPROVED/REJECTED/DEFERRED/PENDING`), phát sinh ngoài gói, override phí, `workAuth`, phiên bản/PDF báo cáo. `generate-repair-tasks` hiện đã yêu cầu report `ACCEPTED` và idempotent theo `sourceReportItemId`, nhưng vẫn tạo **mọi** item `NEEDS_WORK` với giờ công/đơn giá `0`, `approvalStatus=PENDING_APPROVAL`, không nhận payload chọn/giá. |
| BE-16-09 | P1 | CHỜ FINANCE | Thay `UnavailableFinancePaymentVerifier` bằng adapter/verifier thật và bổ sung `GET /job-cards/{id}/handover-sheet` structured; hiện handover >0đ vẫn fail-closed `503`, chưa có phiếu bàn giao structured. FE vẫn giữ nút mô phỏng/reconstruct marker. |
| BE-16-12 | P2 | BE | Phân trang/lọc/meta server thống nhất: quotations vẫn trả `List`; warranty-claims chỉ filter `vin`; recall/affected và maintenance reminders trả toàn bộ; job-cards chưa có `keyword/serviceType/advisorId`. FE vẫn client-paginate. |
| BE-16-13 | P2 | BE | Audit reception: hiện chỉ ghi `CREATED/REOPENED/CHECKING_STARTED/RETURNED_TO_WAITING/RECEIVED/CANCELLED`; chưa có event thêm/sửa hạng mục, đổi selection, chẩn đoán sơ bộ, ảnh. Change log vẫn trả field thô và chứa marker `[WORKSHOP-FLOW]` trong diff symptoms. |
| BE-16-14 | P2 | BE | API điều phối còn thiếu: chi tiết khoang/phiên chiếm, lịch sử phân công, workload/capacity/roster KTV, endpoint gỡ/chuyển phân công, trạng thái `WAITING_PARTS`. `ResourceAvailabilityService` vẫn chỉ trả trạng thái `AVAILABLE/BUSY/INACTIVE`. |
| BE-16-15 | P2 | CHỜ NHÀ CUNG CẤP | Gửi thật triệu hồi/nhắc bảo dưỡng: `RecallCampaignService.invite` chỉ set `invited/invitedAt`; maintenance chỉ có GET; chưa lưu trạng thái gửi `SENT/FAILED`. |
| BE-16-17 | P2 | BE + migration | Ủy quyền phát sinh, deferred repair, override/hoàn hủy phí và API customer-portal (nếu thuộc phase). Source/migration hiện chưa có bảng/API; cần chốt phạm vi trước khi thiết kế schema. |
| BE-17-01 | P1 | BE | Bổ sung danh sách/tìm kiếm yêu cầu phụ kiện trước bàn giao (`GET` list có filter trạng thái/ngày/VIN + phân trang) và chi tiết hạng mục/giá theo dòng cho màn xưởng; hiện FE chỉ tra cứu được khi biết UUID và chỉ thấy snapshot tổng. |
| BE-17-02 | P1 | DEPLOY | Bật và cấu hình `WORKSHOP_SALES_SYNC_ENABLED=true`, `SALES_SERVICE_URL`, áp migration `036`/`038` (và migration nền) trên môi trường đích; xác nhận có cần lịch chạy tự động hay chỉ thao tác tay. Chưa bật thì FE status page trả `503 SALES_SYNC_DISABLED`. |
| BE-17-03 | P2 | BE | Bổ sung lịch sử lượt đồng bộ/chi tiết conflict cho Sales delivery sync; hiện `/status` chỉ có lượt gần nhất và `countsByStatus`, chưa xem được từng bản ghi lỗi/xung đột. |

## 4. Chi tiết việc còn lại & hợp đồng cần chốt

### BE-16-07 [P1] — Đề xuất sửa/lựa chọn khách/override/workAuth/PDF

- **Hiện trạng:** `InspectionReportDTO`/`InspectionReportItemDTO` vẫn chỉ có header + item cơ bản; chưa có đề xuất sửa, lựa chọn khách, phát sinh ngoài gói, override phí, `workAuth`, phiên bản/PDF.
- **Việc cần làm:**
  1. Bổ sung DTO/entity/cột (migration được duyệt riêng) hoặc endpoint riêng `inspection-resolution`/`inspection-authorizations`; trả lại được sau reload.
  2. Sửa `generate-repair-tasks` nhận payload chọn item/đề xuất (hoặc lấy đề xuất đã lưu), gán giờ công/đơn giá/ghi chú, chỉ tạo mục được duyệt/chọn; giữ idempotent theo `sourceReportItemId`.
  3. Test: chỉ tạo task cho đề xuất được chọn, giá/giờ đúng, gọi lại không trùng; report trả đủ dữ liệu sau reload.
- **FE phụ thuộc:** bỏ marker `repairChoices/workAuth/feeOverrideReason/deferredRepair`, dùng `generate-repair-tasks` thay vòng `POST /tasks`.

### BE-16-09 [P1] — Finance verifier thật + handover sheet

- Thay `UnavailableFinancePaymentVerifier` (`503 FINANCE_PAYMENT_VERIFICATION_UNAVAILABLE`) bằng adapter/webhook nội bộ có xác thực; chỉ nguồn Finance tin cậy/`FINANCE_CASHIER` được ghi nhận; giữ fail-closed khi chưa có adapter.
- Thêm `GET /job-cards/{id}/handover-sheet` structured (phí kiểm tra, quyết định sửa, đề xuất/lựa chọn khách, override, ghi chú, người/thời điểm) để FE bỏ `reconstructHandoverSheet` và nút mô phỏng.
- Test hóa đơn 0đ policy-only, >0đ chưa thanh toán → 409/503, đã thanh toán → `COMPLETED`, idempotent.

### BE-17-01 [P1] — Danh sách/chi tiết phụ kiện trước bàn giao

- Hiện FE chỉ nhập UUID `salesRequestId`; không thể hiển thị hàng chờ xưởng cần xử lý hay nội dung từng phụ kiện.
- Cần tối thiểu: `GET /api/v1/services/pre-delivery-accessories?status=&vin=&page=&size=` (roles như GET hiện tại) trả DANH SÁCH tóm tắt + meta phân trang; bổ sung items/giá theo dòng trong snapshot hoặc endpoint `GET /{id}/items`. Giữ nguyên các field snapshot hiện có để không phá FE.

### BE-16-12/13/14/15/17

- Làm theo thứ tự ưu tiên sau khi chốt sản phẩm; không mở schema ngoài phạm vi được duyệt. Mọi thay đổi schema phải in SQL/rollback và được duyệt riêng trước khi áp dụng.

## 5. Triển khai & nghiệm thu còn thiếu

- **Migration:** DB đích cần có tối thiểu các migration workshop hiện hành đến `035`, cộng `036_workshop_pre_delivery_accessories.sql` và `038_workshop_delivery_sync.sql`; kiểm tra migration `007_workshop_completion.sql` phiên bản đã gia cố. Chưa có migration `037` trong cây hiện tại.
- **Biến môi trường mới:** `SALES_SERVICE_URL`, `WORKSHOP_SALES_SYNC_ENABLED`, `WORKSHOP_SALES_SYNC_LOOKBACK_MINUTES`, `WORKSHOP_SALES_SYNC_PAGE_SIZE`, `WORKSHOP_SALES_SYNC_DEFAULT_BRAND`.
- **Kiểm thử BE tối thiểu cho phần còn lại:**
  - `InspectionReportService`: payload chọn/giá/giờ, idempotent `generateRepairTasks`, DTO đề xuất/lựa chọn sau reload.
  - Finance/handover: verifier thất bại/thành công, handover-sheet khớp invoice/Job Card.
  - Pre-delivery: list/filter/paging, quyền từng role, snapshot items; phần action/idempotency/migration 036 đã có test source nhưng **chưa được chạy/ghi nhận trong đợt rà soát này**.
  - Sales sync: status/action/role, lỗi 503/409/502; integration Sales thật và lịch chạy (nếu có) chưa được nghiệm thu.
- **Bằng chứng bàn giao:** commit/HEAD, lệnh test + log, migration đã áp, hash JAR, kết quả smoke HTTP; không coi unit/mock là nghiệm thu DB/runtime.

## 6. Bằng chứng & giới hạn đợt rà soát

- Chỉ đọc source tĩnh trên HEAD `75ea627` (gồm `cc44bb9`, `b1cba17`, `e8aaf6c`); đối chiếu trực tiếp controller/DTO/service nêu trên.
- **Không chạy Maven/test BE, không build/chạy JAR, không chạy DB/migration/runtime; không sửa backend/DB/config; không commit/push.**
- Các thay đổi FE/tài liệu đang nằm trong working tree, chưa commit/push; xem chi tiết ở `FE_TODO_NEXT_2026-12-16.md`.
