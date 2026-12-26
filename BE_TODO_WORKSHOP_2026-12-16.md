# BE còn cần làm — Workshop Service (chốt theo code hiện tại, 19/12/2026)

- **Mốc đối chiếu:** nhánh `feature/sv07-staff-portal`, HEAD `b9cbacd6` (merge BE Workshop `274b72fb`). Trên nền `a1875c79`, BE Workshop đã bổ sung các commit `21d4ec11`, `f0bedf7f`, `b06583ac`, `4aaa56e5`, `96a84410`, `92fc26a1`, `1fe9ad05`, `ed14dd46`, `274b72fb` (migrations `046`–`049`, sửa `004_workshop.sql`). Các commit BE trước đó (`453e3aaf`, `c36d03e1`, `6bdfb236`, `a5a8e081`, `0220563b`, `ee109983`, `fd0660b2`, `b710b6ca`) vẫn là nền đã có.
- **Phạm vi:** chỉ đọc source hiện tại của `backend/workshop-service` và đối chiếu FE Staff Portal. Tài liệu **chỉ giữ việc BE còn thiếu/mới theo trạng thái hiện tại**, không lặp lại backlog cũ đã xử lý hoặc chưa còn phù hợp.
- **Đợt này:** chỉ sửa FE và cập nhật tài liệu; **không sửa `workshop-service`, database, migration, cấu hình backend**; không chạy Maven/DB/JAR, không commit/push.
- **Nhãn:** `[BE]` BE tự làm; `[BE + FE]` phải chốt hợp đồng rồi hai bên cùng đổi; `[CHỜ ...]` phụ thuộc bên khác; `[DEPLOY]` cấu hình/hạ tầng khi phát hành.
- **Ưu tiên:** `P0` chặn luồng chính; `P1` sai/lệch nghiệp vụ hoặc chặn FE bỏ workaround; `P2` hoàn thiện, không chặn.

## 1. Đã xử lý trên nền hiện tại — không làm lại

| Mục | Trạng thái hiện tại / bằng chứng source |
|---|---|
| Chuẩn hóa loại dịch vụ & validation tiếp nhận | `f0bedf7f`/`1fe9ad05` chuẩn hóa 5/6 loại dịch vụ canonical (thêm `INSPECTION_PACKAGE`), chống trùng hạng mục tiếp nhận, validate odometer tối thiểu, lọc phụ tùng bảo hành/triệu hồi 0đ, tự tra giờ công Reception→JobCard; `274b72fb` bổ sung `INSPECTION_PACKAGE` vào `CK_job_cards_service_type` trong `004_workshop.sql`. FE đã thêm nhãn `Gói kiểm tra` và xử lý error code tương ứng. |
| Gate báo giá/QC/checkout | `1fe9ad05` chốt gate `QUOTATION_NOT_APPROVED`, `JOB_CARD_INCOMPLETE`, `DISPATCH_REQUIRED`, `JOB_CARD_HAS_FINISHED_TASKS`, ràng buộc km; FE đã map lỗi hiển thị. |
| Phụ tùng chính sách (bảo hành/triệu hồi) | Endpoint `POST /job-cards/{id}/policy-parts/reserve|issue` (204; `{items?, notes?}`) cho `SERVICE_ADVISOR/FOREMAN_QC/WARRANTY_SPECIALIST/SERVICE_MANAGER/ADMIN/SYSTEM_ADMIN/GENERAL_MANAGER`; FE đã có panel giữ chỗ/xuất kho và nhãn change log. |
| Claim từ Job Card & phụ tùng thu hồi | `f0bedf7f`/`b06583ac` thêm `POST /warranty-claims/from-job-card/{jobCardId}` (201, claimType/issueDescription/oemLaborRate/evidenceImages), field `claimType/laborAmount/partsAmount/claimedAmount` (migration `046`), returned parts `GET/POST /warranty-claims/{claimId}/returned-parts`, `GET/POST /returned-parts`, `PATCH /returned-parts/{id}/status` (migration `047`, transition đã chốt); FE đã nối `PolicyJobCardPanel`, `ReturnedPartsPanel`, `WarrantyClaimsPage`. Có sửa deadlock WarrantyClaim và Recall Claim trong `b06583ac`. |
| Phụ kiện trước bàn giao — reconcile & owner scope | `21d4ec11` thêm `POST /pre-delivery-accessories/{salesRequestId}/reconcile-cancellation` (chỉ khi `CANCELLATION_PENDING_WORKSHOP`) và kiểm quyền owner `ownerSalesStaffId` cho `CAR_SALES_STAFF` (subject phải UUID, lỗi `SALES_STAFF_ID_INVALID`); `ed14dd46` flush bảng cha trước khi lưu items trong `put`. FE đã thêm nút `Đối soát hủy` và message lỗi. |
| Đồng bộ bàn giao từ Sales — scheduler & token | `96a84410` thêm `WorkshopSchedulingConfig` + `SalesDeliverySyncScheduler`; `WorkshopSalesClientConfig` hỗ trợ service token. Cấu hình mới: `WORKSHOP_SALES_SYNC_SCHEDULED_ENABLED` (mặc định `false`), `WORKSHOP_SALES_SYNC_FIXED_DELAY_MS` (mặc định `300000`), `WORKSHOP_SALES_SYNC_SERVICE_TOKEN`. BE có source test; chưa nghiệm thu runtime. |
| Seed & vận hành P2 | `4aaa56e5`/`96a84410` hoàn thiện đủ 8/8 dòng xe `service_operations`, sửa UUID `tech.staff02`, bổ sung seed 300 VIN + 50 VIN recall (`048`) và operations (`049`); chốt tiền gói/kiểm tra (mặc định `WORKSHOP_INSPECTION_TAX_RATE=0.10`). Source/docs workshop đã cập nhật tới migration `049` (`92fc26a1`). |
| Finance verifier thật (phần code) | `WorkshopFinanceClientConfig` chọn bean theo `workshop.finance.enabled` (`WORKSHOP_FINANCE_ENABLED`, mặc định `false`) và `workshop.finance.base-url` (`FINANCE_SERVICE_URL`, mặc định `http://localhost:8086`). Khi bật, `RestFinancePaymentVerifier` gọi `GET /api/v1/finance/invoices/by-source/payment-status?sourceType=SERVICE_REPAIR&sourceId=<jobCardId>`, forward header `Authorization`, so khớp `sourceId`, `isCleared`, `finalAmount`/`paidAmount`; trả `409 PAYMENT_NOT_CONFIRMED`, `409 PAYMENT_AMOUNT_MISMATCH`, `409 PAYMENT_SOURCE_MISMATCH`, `503 FINANCE_PAYMENT_VERIFICATION_UNAVAILABLE`; Finance 404 map thành `PAYMENT_NOT_CONFIRMED`. Khi tắt/thiếu bean dùng `UnavailableFinancePaymentVerifier` fail-closed `503`. Có source test `RestFinancePaymentVerifierTest` (chưa chạy trong đợt rà soát FE này). |
| Handover & checkout | `JobCardService.handover` chỉ nhận `PAYMENT_PENDING`, xây hóa đơn từ báo giá đã duyệt (`invoiceForHandover`), bỏ qua xác minh Finance khi tổng hóa đơn `0đ`, còn `>0đ` gọi `FinancePaymentVerifier`; thiếu hóa đơn trả `409 INVOICE_NOT_FOUND`. `POST /job-cards/{id}/checkout` chỉ từ `QC_PASSED` với báo giá APPROVED/QC PASSED và chuyển sang `PAYMENT_PENDING`, trả hóa đơn; `GET /job-cards/{id}/invoice` trả hóa đơn đã lập. FE `HandoverPage` đã bỏ mô phỏng thanh toán và gọi đúng luồng này. |
| Ảnh tiếp nhận sang Job Card | `6bdfb236` sao chép ảnh tiếp nhận sang Job Card (`BE-WS-07`); FE dùng ảnh Job Card hiện có, không cần API mới. |
| Catalog thao tác tự động | `ee109983` tự tra catalog khi hạng mục phát sinh thiếu mã; không đổi hợp đồng FE. |
| Báo giá `taxRate`, `taskId`, duyệt từng hạng mục | `c36d03e1` thêm `tax_rate` (migration 044) và `QuotationLineEligibility`; `JobTaskService` có `PATCH /job-cards/{jobCardId}/tasks/{taskId}/approval` với `CUSTOMER_ACTION_REQUIRED`, `STAFF_ON_BEHALF`/`CUSTOMER_PORTAL`, trạng thái `PARTIALLY_APPROVED`; FE đã nối ở `a1875c79`. |
| OEM warranty/recall | Migration `039_workshop_warranty_oem_settlement.sql`, API `sync-oem`, `submit-oem`, `payout-oem`, field `oemRef/approvedAmount/paidAt`; FE đã nối ở `a1875c79`. |
| Chuyển chủ sở hữu xe | `b710b6ca` thêm `GET /vehicles/{vin}/ownership-history`, `POST /vehicles/{vin}/transfer-ownership` (migration `045_workshop_vehicle_ownership_history.sql`, security tests/service tests trong source); FE đã nối ở `a1875c79`. |
| Model code/chính sách bảo hành & seed KTV | `0220563b`, `a5a8e081` chuẩn hóa model_code, seed chính sách 042/043; FE KTV đã có ở `06d6de88`. |
| BE-16-01/02/03/04/05/06/08/10/11/16 & migration 007 | Đã xử lý ở các commit trước; giữ nguyên, không mở lại. |

## 2. Bề mặt BE mới (đã nối FE, cần BE/Deploy lưu ý)

### 2.1. Phụ kiện trước bàn giao (`036_workshop_pre_delivery_accessories.sql`)

- Controller `/api/v1/services/pre-delivery-accessories` hiện có:
  - `GET /{salesRequestId}`: roles `CAR_SALES_STAFF/SALES_MANAGER/SERVICE_ADVISOR/FOREMAN_QC/ADMIN/SYSTEM_ADMIN/GENERAL_MANAGER/MANAGER/GM/SERVICE_MANAGER`; với `CAR_SALES_STAFF` kiểm tra `ownerSalesStaffId` khớp subject UUID (`SALES_STAFF_ID_INVALID` nếu không hợp lệ); trả `WorkshopSummarySnapshot`.
  - `PUT /{salesRequestId}` (Sales), `POST /{salesRequestId}/cancel` (Sales, body `{requestVersion, reason?}`): bắt buộc header `Idempotency-Key` dạng UUID.
  - Hành động xưởng: `POST /{salesRequestId}/evaluate-pricing` (không body), `confirm` (`{jobCardId?, estimatedStartAt, estimatedCompletionAt, reason?, advisorNotes?}`), `request-revision`/`reject` (`{reason @NotBlank, advisorNotes?}`), `sync-execution` (`{jobCardId}`), `reconcile-cancellation` (`21d4ec11`, chỉ khi cancellation outcome `CANCELLATION_PENDING_WORKSHOP`; vai trò như action xưởng).
- **Giới hạn hợp đồng hiện tại:** không có endpoint danh sách/tìm kiếm; `WorkshopSummarySnapshot` chỉ có header/tóm tắt (confirmation, sourcedPricing tổng, execution, QC, cancellation), **không có mảng items/hạng mục hay breakdown giá theo dòng**; trạng thái `requestVersion`/hash không đọc được chi tiết. FE chỉ tra cứu theo UUID `salesRequestId` đã biết và thao tác trên snapshot.
- **FE đã làm:** `PreDeliveryAccessoriesPage` (tra cứu UUID, hiển thị snapshot, gate role, gọi action gồm `Đối soát hủy`, tạo UUID idempotency, xử lý lỗi Việt hóa), route `/staff/service/pre-delivery-accessories` + menu.

### 2.2. Đồng bộ bàn giao từ Sales (`038_workshop_delivery_sync.sql`)

- Controller `/api/v1/services/integrations/sales-deliveries`:
  - `GET /status`: roles `SERVICE_ADVISOR/FOREMAN_QC/SERVICE_MANAGER/ADMIN/SYSTEM_ADMIN/GENERAL_MANAGER/MANAGER/GM`; trả checkpoint, last run, `countsByStatus`, lỗi gần nhất.
  - `POST /sync`, `POST /reconcile`, `POST /{handoverId}/sync`: chỉ `SERVICE_ADVISOR/FOREMAN_QC`; lỗi `503 SALES_SYNC_DISABLED`, `409 SALES_SYNC_ALREADY_RUNNING`, `502 SALES_SYNC_FAILED`.
- **Cấu hình:** `workshop.sales.base-url` (`SALES_SERVICE_URL`, default `http://localhost:8082`); `workshop.sales.sync.enabled` (`WORKSHOP_SALES_SYNC_ENABLED`, **mặc định `false`**), kèm lookback/page-size/default-brand. `96a84410` đã bổ sung scheduler nền (`WorkshopSchedulingConfig`, `SalesDeliverySyncScheduler`) và service token (`WORKSHOP_SALES_SYNC_SERVICE_TOKEN`); bật lịch bằng `WORKSHOP_SALES_SYNC_SCHEDULED_ENABLED` (mặc định `false`), chu kỳ `WORKSHOP_SALES_SYNC_FIXED_DELAY_MS` (mặc định `300000`). Chưa nghiệm thu runtime/scheduler thật.
- **FE đã làm:** `SalesDeliverySyncPage` (xem status, nút sync/reconcile/sync một handover theo role, validate UUID, hiển thị lỗi 503/409/502), route `/staff/service/sales-delivery-sync` + menu.

### 2.3. Hợp đồng KTV hiện tại (FE đã theo đúng source, BE cần tài liệu hóa/chốt)

- `GET /api/v1/services/job-cards/technician-tasks`: ở `technicianMode`, BE lọc `card.handedOffAt is not null`, `task.technicianId = authenticatedTechnicianId`, chỉ trả task `DISPATCHED/IN_PROGRESS/PAUSED/FINISHED` (`includeFinished=true` mới gồm `FINISHED`, tối đa `size=200`); `PENDING` không xuất hiện kể cả khi đã gán KTV. `fromDate`/`toDate` lọc theo `card.createdAt`.
- `GET /api/v1/services/job-cards/{id}` với KTV: `getVisibleToStaff` chỉ cho KTV xem Job Card khi `card.handedOffAt != null` và KTV là lead/helper hoặc có task trên card.
- `PATCH /job-cards/{jobCardId}/tasks/{taskId}`: KTV chỉ được sửa `notes` (`TECHNICIAN_NOTES_ONLY`), Job Card ở `INTAKE/INSPECTING/IN_PROGRESS`, task chưa `FINISHED/CANCELLED`, có kiểm tra `task.technicianId` khớp KTV. `POST /tasks` chỉ `SERVICE_ADVISOR/FOREMAN_QC`.

## 3. Việc BE còn phải làm

| Mã | P | Nhãn | Nội dung |
|---|---|---|---|
| BE-16-03b | P1 | BE + sản phẩm | Chốt KTV có được tạo task sửa chữa/phát hiện không; hiện `POST /job-cards/*/tasks` chỉ cho `SERVICE_ADVISOR/FOREMAN_QC` nên FE vẫn ẩn với KTV. |
| BE-16-04b | P2 | BE + FE | Dọn nốt ghi chú task `DIAGNOSIS` trùng cho Job Card có gói: BE đã report-driven nhưng vẫn nhận notes; FE vẫn ghi notes để hiển thị/legacy. Chỉ bỏ khi chốt không còn cần fallback legacy. |
| BE-16-07 | P1 | BE + FE | Đề xuất sửa theo item, lựa chọn khách (`APPROVED/REJECTED/DEFERRED/PENDING`), phát sinh ngoài gói, override phí, `workAuth`, phiên bản/PDF báo cáo. `generate-repair-tasks` hiện đã yêu cầu report `ACCEPTED` và idempotent theo `sourceReportItemId`, nhưng vẫn tạo **mọi** item `NEEDS_WORK` với giờ công/đơn giá `0`, `approvalStatus=PENDING_APPROVAL`, không nhận payload chọn/giá. |
| BE-16-09 | P1 | BE + DEPLOY | **Phần verifier code đã có** (`RestFinancePaymentVerifier` + config cờ). Còn lại: bổ sung `GET /job-cards/{id}/handover-sheet` structured (phí kiểm tra, quyết định sửa, đề xuất/lựa chọn khách, override, ghi chú, người/thời điểm) để FE bỏ `reconstructHandoverSheet`; bật `WORKSHOP_FINANCE_ENABLED=true` + `FINANCE_SERVICE_URL`; đối chiếu hợp đồng Finance thật và nghiệm thu end-to-end (hiện devops env example/compose chưa thấy biến Finance Workshop). |
| BE-16-12 | P2 | BE | Phân trang/lọc/meta server thống nhất: quotations vẫn trả `List`; warranty-claims chỉ filter `vin`; recall/affected và maintenance reminders trả toàn bộ; job-cards chưa có `keyword/serviceType/advisorId`. FE vẫn client-paginate. |
| BE-16-13 | P2 | BE | Audit reception: hiện chỉ ghi `CREATED/REOPENED/CHECKING_STARTED/RETURNED_TO_WAITING/RECEIVED/CANCELLED`; chưa có event thêm/sửa hạng mục, đổi selection, chẩn đoán sơ bộ, ảnh. Change log vẫn trả field thô và chứa marker `[WORKSHOP-FLOW]` trong diff symptoms. |
| BE-16-14 | P2 | BE | API điều phối còn thiếu: chi tiết khoang/phiên chiếm, lịch sử phân công, workload/capacity/roster KTV, endpoint gỡ/chuyển phân công, trạng thái `WAITING_PARTS`. `ResourceAvailabilityService` vẫn chỉ trả `AVAILABLE/BUSY/INACTIVE`. |
| BE-16-15 | P2 | CHỜ NHÀ CUNG CẤP | Gửi thật triệu hồi/nhắc bảo dưỡng: `RecallCampaignService.invite` chỉ set `invited/invitedAt`; maintenance chỉ có GET; chưa lưu trạng thái gửi `SENT/FAILED`. |
| BE-16-17 | P2 | BE + migration | Ủy quyền phát sinh, deferred repair, override/hoàn hủy phí và API customer-portal (nếu thuộc phase). Source/migration hiện chưa có bảng/API; cần chốt phạm vi trước khi thiết kế schema. |
| BE-17-01 | P1 | BE | Bổ sung danh sách/tìm kiếm yêu cầu phụ kiện trước bàn giao (`GET` list có filter trạng thái/ngày/VIN + phân trang) và chi tiết hạng mục/giá theo dòng cho màn xưởng; hiện FE chỉ tra cứu khi biết UUID và chỉ thấy snapshot tổng. |
| BE-17-02 | P1 | DEPLOY | Bật và cấu hình `WORKSHOP_SALES_SYNC_ENABLED=true`, `SALES_SERVICE_URL`; nếu dùng lịch tự động cấu hình thêm `WORKSHOP_SALES_SYNC_SCHEDULED_ENABLED`, `WORKSHOP_SALES_SYNC_FIXED_DELAY_MS`, `WORKSHOP_SALES_SYNC_SERVICE_TOKEN`; đối chiếu `WORKSHOP_FINANCE_ENABLED`/`FINANCE_SERVICE_URL`, `WORKSHOP_INSPECTION_TAX_RATE`; áp migration `036`–`049` phù hợp trên môi trường đích. Chưa bật Sales sync thì FE status page trả `503 SALES_SYNC_DISABLED`. |
| BE-17-03 | P2 | BE | Bổ sung lịch sử lượt đồng bộ/chi tiết conflict cho Sales delivery sync; hiện `/status` chỉ có lượt gần nhất và `countsByStatus`, chưa xem được từng bản ghi lỗi/xung đột. |
| BE-17-04 | P2 | BE + FE | Chốt/tài liệu hóa quyền KTV: tách permission advisor-only khỏi `JOB_CARD_UPDATE` (hiện FE tự gate theo role `TECHNICIAN`), chốt scope `handedOffAt != null` cho KTV xem Job Card, và thêm lỗi/DTO rõ ràng khi KTV không thấy task/card do chưa bàn giao. |

## 4. Chi tiết việc còn lại & hợp đồng cần chốt

### BE-16-07 [P1] — Đề xuất sửa/lựa chọn khách/override/workAuth/PDF

- **Hiện trạng:** `InspectionReportDTO`/`InspectionReportItemDTO` vẫn chỉ có header + item cơ bản; chưa có đề xuất sửa, lựa chọn khách, phát sinh ngoài gói, override phí, `workAuth`, phiên bản/PDF.
- **Việc cần làm:**
  1. Bổ sung DTO/entity/cột (migration được duyệt riêng) hoặc endpoint riêng `inspection-resolution`/`inspection-authorizations`; trả lại được sau reload.
  2. Sửa `generate-repair-tasks` nhận payload chọn item/đề xuất (hoặc lấy đề xuất đã lưu), gán giờ công/đơn giá/ghi chú, chỉ tạo mục được duyệt/chọn; giữ idempotent theo `sourceReportItemId`.
  3. Test: chỉ tạo task cho đề xuất được chọn, giá/giờ đúng, gọi lại không trùng; report trả đủ dữ liệu sau reload.
- **FE phụ thuộc:** bỏ marker `repairChoices/workAuth/feeOverrideReason/deferredRepair`, dùng `generate-repair-tasks` thay vòng `POST /tasks`.

### BE-16-09 [P1] — Hoàn thiện handover sheet & nghiệm thu Finance

- **Phần đã có:** verifier thật có điều kiện (`RestFinancePaymentVerifier`) + config `workshop.finance.*`; handover >0đ fail-closed khi Finance chưa xác nhận/không kết nối; 0đ policy-only bỏ qua Finance; FE `HandoverPage` đã bỏ mô phỏng.
- **Còn thiếu:**
  1. `GET /job-cards/{id}/handover-sheet` structured (phí kiểm tra, quyết định sửa, đề xuất/lựa chọn khách, override, ghi chú, người/thời điểm) để FE bỏ `reconstructHandoverSheet` ở `ReceptionPage`.
  2. Nghiệm thu hợp đồng Finance thật: payload `payment-status`, xác thực forward Authorization, xử lý 404/409/503, tiền `finalAmount/paidAmount` scale 2; test HTTP thật ngoài unit mock.
  3. Cấu hình deploy `WORKSHOP_FINANCE_ENABLED=true`, `FINANCE_SERVICE_URL` vào compose/env example đích; kiểm chứng hóa đơn 0đ, >0đ chưa thanh toán → 409, đã thanh toán → `COMPLETED`, idempotent.

### BE-17-01 [P1] — Danh sách/chi tiết phụ kiện trước bàn giao

- Hiện FE chỉ nhập UUID `salesRequestId`; không thể hiển thị hàng chờ xưởng cần xử lý hay nội dung từng phụ kiện.
- Cần tối thiểu: `GET /api/v1/services/pre-delivery-accessories?status=&vin=&page=&size=` (roles như GET hiện tại) trả DANH SÁCH tóm tắt + meta phân trang; bổ sung items/giá theo dòng trong snapshot hoặc endpoint `GET /{id}/items`. Giữ nguyên các field snapshot hiện có để không phá FE.

### BE-16-12/13/14/15/17 và BE-17-04

- Làm theo thứ tự ưu tiên sau khi chốt sản phẩm; không mở schema ngoài phạm vi được duyệt. Mọi thay đổi schema phải in SQL/rollback và được duyệt riêng trước khi áp dụng.

## 5. Triển khai & nghiệm thu còn thiếu

- **Ảnh Docker Workshop đang chạy bị cũ (phát hiện 19/12/2026):** container `mekong-workshop-service` dùng image `mekong-verify-workshop-service` build ngày 15/12/2026 21:53, không có thay đổi quyền đóng/mở khoang cho `FOREMAN_QC` (`485d26b8`/`efeb44a6`) và các thay đổi BE ngày 16–19/12 (`046`–`049`). Kiểm tra trực tiếp trong container: `SecurityConfig.class` không có rule `PATCH /api/v1/services/admin/service-bays/*/active` (chỉ còn rule `/api/v1/services/admin/**` giới hạn `ADMIN/SYSTEM_ADMIN/GENERAL_MANAGER/WARRANTY_SPECIALIST`), và `AdminMasterDataController.class` không có `FOREMAN_QC` trên `setBayActive`. Hậu quả: tài khoản `foreman.qc` (Quản đốc/QC) bị **403** khi bấm “Tạm đóng khoang” dù source HEAD `b9cbacd6` đã cho phép `FOREMAN_QC/SERVICE_MANAGER/ADMIN/SYSTEM_ADMIN/GENERAL_MANAGER` và FE đã mở nút đúng. **Việc cần làm:** build lại image `mekong-verify-workshop-service` từ source HEAD hiện tại, cập nhật/recreate container `mekong-workshop-service` (và áp migration `036`–`049` nếu DB container chưa có), rồi smoke lại `PATCH /api/v1/services/admin/service-bays/{id}/active` bằng tài khoản `foreman.qc`. Không sửa code workshop-service cho lỗi này. Lưu ý: đây cũng là lý do các API mới `046`–`049` (policy parts, claim from job card, returned parts, reconcile-cancellation, service type `INSPECTION_PACKAGE`) có thể chưa chạy được trên container hiện tại dù FE đã nối.
- **Migration:** DB đích cần có các migration Workshop hiện hành đến `049_workshop_p2_operations_and_tech_uuid.sql`, gồm nền `036_workshop_pre_delivery_accessories.sql`, `038_workshop_delivery_sync.sql`, `039_workshop_warranty_oem_settlement.sql`, `040_workshop_catalog_repair_operations.sql`, `041_workshop_normalize_type_constraints.sql`, `042_workshop_model_codes_and_warranty_policies.sql`, `043_workshop_backfill_handoff_and_demo_dispatch.sql`, `044_workshop_quotation_tax_rate.sql`, `045_workshop_vehicle_ownership_history.sql`, `046_workshop_warranty_recall_claim_fields.sql`, `047_workshop_warranty_returned_parts.sql`, `048_workshop_dt16_seed_300_vins_and_recall.sql`, `049_workshop_p2_operations_and_tech_uuid.sql`; đồng thời rà `004_workshop.sql` đã có `INSPECTION_PACKAGE` trong `CK_job_cards_service_type` (`274b72fb`). Migration `037_sales_pre_delivery_accessories.sql` thuộc Sales và `039_vehicle_pdi_sync_guard.sql` thuộc Vehicle — nếu triển khai tích hợp liên service phải đối chiếu riêng; kiểm tra migration `007_workshop_completion.sql` phiên bản đã gia cố. Chưa áp dụng/kiểm chứng trên DB thật trong đợt này.
- **Biến môi trường mới/cần đối chiếu:** `WORKSHOP_FINANCE_ENABLED`, `FINANCE_SERVICE_URL`, `SALES_SERVICE_URL`, `WORKSHOP_SALES_SYNC_ENABLED`, `WORKSHOP_SALES_SYNC_LOOKBACK_MINUTES`, `WORKSHOP_SALES_SYNC_PAGE_SIZE`, `WORKSHOP_SALES_SYNC_DEFAULT_BRAND`, `WORKSHOP_SALES_SYNC_SCHEDULED_ENABLED` (mặc định `false`), `WORKSHOP_SALES_SYNC_FIXED_DELAY_MS` (mặc định `300000`), `WORKSHOP_SALES_SYNC_SERVICE_TOKEN`, `WORKSHOP_INSPECTION_TAX_RATE` (mặc định `0.10`). Hiện `devops/docker/.env.example`/compose chưa thấy cấu hình Finance Workshop — cần bổ sung khi triển khai.
- **Kiểm thử BE tối thiểu cho phần còn lại:**
  - `InspectionReportService`: payload chọn/giá/giờ, idempotent `generateRepairTasks`, DTO đề xuất/lựa chọn sau reload.
  - Finance/handover: `RestFinancePaymentVerifierTest` đã có trong source nhưng **chưa được chạy/ghi nhận trong đợt rà soát này**; cần bổ sung handover-sheet khớp invoice/Job Card, test HTTP thật với Finance.
  - Pre-delivery: list/filter/paging, quyền từng role, snapshot items, owner scope `CAR_SALES_STAFF`, reconcile-cancellation; phần action/idempotency/migration `036`/`047` đã có test source nhưng chưa chạy/ghi nhận trong đợt này.
  - Sales sync: status/action/role, lỗi 503/409/502, scheduler + service token; integration Sales thật chưa được nghiệm thu.
  - Policy parts/claim từ Job Card/returned parts, chuẩn hóa service type, validation odometer/trùng hạng mục, gate báo giá/QC, deadlock WarrantyClaim, seed `048`/`049`: có source/test trong các commit `f0bedf7f`/`b06583ac`/`1fe9ad05`/`4aaa56e5`/`96a84410`, chưa chạy Maven trong đợt rà soát FE này.
  - Ownership/OEM/task approval/taxRate: có source test (`VehicleOwnershipTransferServiceTest`, `VehicleOwnershipControllerSecurityTest`, `WarrantyClaimOemServiceTest`, `RecallCampaignOemSyncTest`…), chưa chạy Maven trong đợt này.
- **Bằng chứng bàn giao:** commit/HEAD, lệnh test + log, migration đã áp, hash JAR, kết quả smoke HTTP; không coi unit/mock là nghiệm thu DB/runtime.

## 6. Bằng chứng & giới hạn đợt rà soát

- Chỉ đọc source tĩnh trên HEAD `b9cbacd6`; đối chiếu trực tiếp controller/DTO/service/config/scheduler/migration nêu trên.
- **Không chạy Maven/test BE, không build/chạy JAR, không chạy DB/migration/runtime; không sửa backend/DB/config; không commit/push.**
- Phía FE đã tích hợp các bề mặt BE mới (`policy-parts/reserve|issue`, `from-job-card`, returned parts, `reconcile-cancellation`, `INSPECTION_PACKAGE`, error code mới); bằng chứng FE: `tsc --noEmit` PASS cho `packages/api-client` + `apps/staff-portal`; Vitest `62 file / 380 test PASS` (unit/mock jsdom), chưa smoke runtime/browser/DB. Các thay đổi FE/tài liệu đang nằm trong working tree, chưa commit/push; xem chi tiết ở `FE_TODO_NEXT_2026-12-16.md`.
