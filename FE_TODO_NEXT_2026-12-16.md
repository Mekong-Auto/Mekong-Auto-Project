# Việc FE Staff Portal & phối hợp BE — trạng thái cập nhật 19/12/2026

- **Mốc đối chiếu:** nhánh `feature/sv07-staff-portal`, HEAD `b9cbacd6` (merge BE Workshop `274b72fb`; các commit BE mới trên `a1875c79`: `21d4ec11`, `f0bedf7f`, `b06583ac`, `4aaa56e5`, `96a84410`, `92fc26a1`, `1fe9ad05`, `ed14dd46`, `274b72fb`). Nền cũ `a1875c79` (`feat(staff-portal): nối API BE mới cho OEM, báo giá, duyệt hạng mục và chuyển chủ xe`) vẫn giữ nguyên.
- **Working tree hiện tại (chưa commit/push):** **18 file FE sửa + 7 file FE test/màn mới** (chưa kể 2 tài liệu TODO):
  - Sửa: `frontend/packages/api-client/src/staff-workshop.ts`, `staff-workshop.test.ts`, `workshop-errors.ts`, `workshop-errors.test.ts`; `frontend/packages/auth/src/session.tsx`; `apps/staff-portal/src/features/service/quotation/quotation-utils.ts`; `apps/staff-portal/src/features/service/workflow/job-card-change-log.ts`; `apps/staff-portal/src/pages/service/HandoverPage.tsx`, `JobCardDetailPage.tsx`, `KanbanPage.tsx`, `PreDeliveryAccessoriesPage.tsx`, `WarrantyClaimsPage.tsx`; `apps/staff-portal/src/routes/staff-routes.tsx`; các test `HandoverPage.test.tsx`, `PreDeliveryAccessoriesPage.test.tsx`, `WarrantyClaimsPage.oem.test.tsx`.
  - Mới: `apps/staff-portal/src/features/service/components/PolicyJobCardPanel.tsx`, `ReturnedPartsPanel.tsx`, `PolicyJobCardPanel.test.tsx`; các test `JobCardDetailPage.completeInspection.test.tsx`, `ReceptionPage.sync.test.tsx`, `WarrantyClaimsPage.policy.test.tsx`, `routes/__tests__/staff-routes.dashboard.test.tsx`.
- **Phạm vi đợt này:** chỉ sửa FE (`frontend/`) và cập nhật tài liệu; **không sửa `workshop-service`, database, migration hoặc cấu hình backend; không commit/push**.
- **Mã tham chiếu:** việc BE còn lại xem `BE_TODO_WORKSHOP_2026-12-16.md` (đã cập nhật theo HEAD `b9cbacd6`, migrations `046`–`049` và `BE-16-xx`, `BE-17-xx`).

## 0. Đợt BE 046–049 — hoàn thiện FE Staff Portal (working tree, chưa commit)

| Khu vực | Thay đổi chính |
|---|---|
| `staff-workshop.ts` | Thêm types/wrapper cho: `reserveStaffPolicyParts`/`issueStaffPolicyParts` (`POST /job-cards/{id}/policy-parts/reserve|issue`, body tuỳ chọn `{items:[{partNumber,quantity}], notes}`); `createStaffWarrantyClaimFromJobCard` (`POST /warranty-claims/from-job-card/{jobCardId}` với `claimType`, `issueDescription`, `oemLaborRate`, `evidenceImages`); returned parts `listStaffWarrantyReturnedParts`, `listStaffWarrantyReturnedPartsByClaim`, `createStaffWarrantyReturnedPartForClaim`, `createStaffWarrantyReturnedPart`, `updateStaffWarrantyReturnedPartStatus`; `reconcileStaffPreDeliveryCancellation`; field claim mới `claimType/laborAmount/partsAmount/claimedAmount`; service type `INSPECTION_PACKAGE`. |
| `workshop-errors.ts` | Bổ sung message tiếng Việt cho toàn bộ error code mới: chuẩn hóa loại dịch vụ/tiếp nhận, gate báo giá/QC/checkout, backorder, policy parts, phụ kiện trước giao (`PRE_DELIVERY_ACCESSORY_FORBIDDEN`, `PRE_DELIVERY_ACCESSORY_NOT_PENDING_CANCELLATION`, `SALES_STAFF_ID_INVALID`), claim từ Job Card, returned parts (`RETURNED_PART_*`), và các mã hiện có liên quan. |
| `PolicyJobCardPanel.tsx` (mới) | Panel trên Job Card chính sách (bảo hành/triệu hồi): giữ chỗ/xuất kho phụ tùng chính sách với nhiều dòng part/quantity, cho phép gửi rỗng để BE tự lấy `requiredPartCode` của chiến dịch; modal lập claim từ Job Card (mặc định `RECALL` cho card recall, `WARRANTY` còn lại; validate UUID, số km/đơn giá công theo BE); nhúng `ReturnedPartsPanel` theo `jobCardId`. |
| `ReturnedPartsPanel.tsx` (mới) | Danh sách/tạo/cập nhật trạng thái phụ tùng thu hồi theo claim hoặc Job Card; modal thêm phụ tùng (`partNumber/partName/quantity/tracking/note`) và đổi trạng thái đúng transition BE (`PENDING_RETURN → RECEIVED_AT_WAREHOUSE|SHIPPED_TO_OEM|SCRAPPED`, `RECEIVED_AT_WAREHOUSE → SHIPPED_TO_OEM|SCRAPPED`); chỉ query/hiện thao tác với role có quyền, role khác thấy thông báo quyền thay vì danh sách rỗng/403. |
| `JobCardDetailPage.tsx` | Nhận diện Job Card chính sách theo `billingMode`/`serviceType`/`recallCampaignId`/warranty và render `PolicyJobCardPanel` sau `WarrantyRecallPanel`. |
| `WarrantyClaimsPage.tsx` | Nút/modal lập claim từ Job Card (`UPDATE_ROLES` khớp BE, validate UUID); hiển thị `claimType` và khối `laborAmount/partsAmount/claimedAmount`; nhúng `ReturnedPartsPanel` theo claim/Job Card với gate role `RETURNED_PART_ROLES` khớp BE. |
| `PreDeliveryAccessoriesPage.tsx` | Thêm nút/khu vực `Đối soát hủy` khi `snapshot.cancellation?.outcome === 'CANCELLATION_PENDING_WORKSHOP'`, gọi `reconcileStaffPreDeliveryCancellation` và refresh snapshot; lỗi qua `describeWorkshopError`. |
| Nhãn hiển thị | `quotation-utils.ts` và `KanbanPage.tsx` thêm `INSPECTION_PACKAGE = 'Gói kiểm tra'`; `job-card-change-log.ts` thêm nhãn `POLICY_PARTS_RESERVED/POLICY_PARTS_ISSUED` và field `policy_parts`. |
| `staff-routes.tsx` | Sửa lỗi mục “Bảng điều khiển” của quản đốc/cố vấn bị chuyển sang route mặc định (Điều phối khoang): route index `/staff` luôn render `DashboardPage` theo đúng menu; việc phân luồng sau đăng nhập vẫn do `defaultRoute` ở LoginPage đảm nhiệm. Thêm test hồi quy `staff-routes.dashboard.test.tsx`. |
| Test | `staff-workshop.test.ts` 21 test, `workshop-errors.test.ts` 5 test; test mới `PolicyJobCardPanel.test.tsx` 7, `WarrantyClaimsPage.policy.test.tsx` 4; cập nhật `WarrantyClaimsPage.oem.test.tsx` 5, `PreDeliveryAccessoriesPage.test.tsx` 5. |

**Bằng chứng kiểm thử đợt này (FE local):**
- `npm run type-check --workspace=packages/api-client` và `--workspace=apps/staff-portal`: `tsc --noEmit` PASS.
- `cd frontend && npx vitest run --maxWorkers=1`: **62/62 file, 380/380 test PASS**, 0 failure/skip (jsdom/unit/mock; stderr cảnh báo trùng key `lead-1`/`new-lead` có sẵn ở `lead-integration.test.tsx`, không phải lỗi test). Sau khi sửa route `/staff`, chạy targeted `staff-routes.dashboard.test.tsx` + `DashboardPage.technician.test.tsx`: **2/2 file, 4/4 test PASS** và `tsc --noEmit` PASS; chưa chạy lại toàn bộ suite lần nữa.
- Chưa chạy build production (lỗi môi trường Windows `vite:esbuild-transpile` đã biết), chưa smoke trình duyệt/HTTP/DB/container thật, chưa áp migration `046`–`049`, chưa package/chạy JAR BE.

**Chưa xác minh / giới hạn đợt BE 046–049:**
- Chưa xác minh migration `046_workshop_warranty_recall_claim_fields.sql`, `047_workshop_warranty_returned_parts.sql`, `048_workshop_dt16_seed_300_vins_and_recall.sql`, `049_workshop_p2_operations_and_tech_uuid.sql` (và `004_workshop.sql` sửa `CK_job_cards_service_type`) trên DB/container thật; không tự chạy migration.
- Chưa nghiệm thu runtime: scheduler `SalesDeliverySyncScheduler`, service token Sales sync, `WORKSHOP_SALES_SYNC_SCHEDULED_ENABLED`/`WORKSHOP_SALES_SYNC_FIXED_DELAY_MS`/`WORKSHOP_SALES_SYNC_SERVICE_TOKEN`, `WORKSHOP_INSPECTION_TAX_RATE`, owner scope `CAR_SALES_STAFF` (`SALES_STAFF_ID_INVALID`), reconcile cancellation và returned parts/policy parts/claim từ Job Card chỉ mới đối chiếu source BE + mock contract FE.
- Chưa kiểm chứng backend xử lý đúng dữ liệu thật cho deadlock fix WarrantyClaim, seed `048`/`049`, auto-fill giờ công/tra catalog khi Reception→JobCard và ràng buộc số km; mới đối chiếu source/mock.
- Luồng `Gửi hãng (OEM)`/reject legacy trên `WarrantyPage` vẫn dùng `window.prompt` như hiện có, chưa có test UI riêng cho prompt hủy/amount âm (mục hoàn thiện nhỏ, không chặn luồng chính).

## 0.1. Đợt 19/12/2026 — đồng bộ Finance/handover và test hồi quy (working tree, chưa commit)

| Khu vực | Thay đổi chính |
|---|---|
| `HandoverPage.tsx` | Bỏ hoàn toàn mô phỏng thanh toán cục bộ (`PaymentState`, `payments`, `invoices`, nút “Ghi nhận đã thu tiền (mô phỏng)”). Hóa đơn đọc từ `GET /job-cards/{id}/invoice` cho `PAYMENT_PENDING/COMPLETED/CLOSED`; checkout lưu response hóa đơn vào cache và cập nhật Job Card sang `PAYMENT_PENDING` (không invalidate đè hóa đơn vừa trả). Nút “Xác nhận bàn giao” chỉ phụ thuộc trạng thái `PAYMENT_PENDING` + đủ checklist; hóa đơn `>0đ` để workshop-service xác minh Finance khi bàn giao, lỗi 409/503 hiện message Việt hóa và giữ nguyên `PAYMENT_PENDING`; hóa đơn `0đ`/policy-only bỏ qua xác nhận thanh toán. Cập nhật toàn bộ nhãn/sub sang “FE không tự ghi nhận thanh toán / Finance xác minh khi bàn giao”. |
| `workshop-errors.ts` | Thêm message cho `INVOICE_NOT_FOUND`; giữ message đã có cho `PAYMENT_NOT_CONFIRMED`, `PAYMENT_AMOUNT_MISMATCH`, `PAYMENT_SOURCE_MISMATCH`, `FINANCE_PAYMENT_VERIFICATION_UNAVAILABLE`. |
| `HandoverPage.test.tsx` | Cập nhật 6 test cũ sang luồng không mô phỏng; thêm test handover thất bại khi Finance chưa xác nhận/không kết nối được thì giữ `PAYMENT_PENDING`, hiện lỗi, không mở “Đóng Job Card”; test 0đ policy-only đồng bộ mock `getStaffJobCardInvoice` trả `INV-000`/0đ (tổng 7 test). |
| `workshop-errors.test.ts` | Bổ sung 3 case `PAYMENT_AMOUNT_MISMATCH`, `PAYMENT_SOURCE_MISMATCH`, `INVOICE_NOT_FOUND` (tổng 5 test). |
| `ReceptionPage.sync.test.tsx` (mới) | 3 test hồi quy: xóa chẩn đoán sơ bộ cũ trên BE bằng payload rỗng trước khi chốt tiếp nhận; xóa gói kiểm tra cũ bằng payload rỗng hợp lệ; reception `RECEIVED` chỉ đọc, không hiện input/không PATCH hay receive lại. |
| `JobCardDetailPage.completeInspection.test.tsx` (mới) | 2 test hồi quy: “Chốt chỉ kiểm tra” lưu quyết định rồi gọi `checkoutStaffJobCard`; checkout BE từ chối thì hiện lỗi và không báo hoàn tất kiểm tra. |
| `session.tsx` | Dọn import/call `setStaffWorkshopDevUser` không còn tồn tại sau merge QA; giữ `setWorkshopAccessToken`. Đây là dọn build/source FE, không đổi hành vi nghiệp vụ. |

**Chưa xác minh / giới hạn đợt 19/12/2026:**
- Chưa xác minh migration `036`–`045` (và `037` Sales/`039` Vehicle liên quan) đã áp dụng trên DB/container thật; không tự chạy migration.
- Chưa package JAR, chưa chạy runtime local/HTTP/Finance thật/OEM mock hay smoke FE thật cho các endpoint mới; toàn bộ bằng chứng bên dưới là **unit/mock Vitest (jsdom)** và `tsc --noEmit`.
- Chưa kiểm chứng backend xử lý đúng dữ liệu thật cho Finance payment-status, `taxRate`/`taskId`, duyệt task, ownership, OEM, pre-delivery, Sales sync; mới đối chiếu source BE và mock contract.
- Luồng `Gửi hãng (OEM)`/reject legacy trên `WarrantyPage` vẫn dùng `window.prompt` như hiện có, chưa có test UI riêng cho prompt hủy/amount âm (mục hoàn thiện nhỏ, không chặn luồng chính).

## 1. Đã commit gần nhất — `a1875c79` (OEM, báo giá, duyệt hạng mục, chuyển chủ xe)

Commit `a1875c79` đã nối các API BE mới vào FE:

| Khu vực | Thay đổi chính |
|---|---|
| `frontend/packages/api-client/src/staff-workshop.ts` | Thêm field `StaffJobTask.approvalReason/decidedBy/decidedAt/decisionSource`, `StaffQuotationPart.taskId`, `CreateStaffQuotationPart.taskId`, `StaffQuotation.taxRate/totalInspectionFee`, `StaffWarrantyClaim` (`oemRef/approvedAmount/paidAt/jobCardId/customerPhone/licensePlate/vehicleModel/soldAt`). Wrapper/types: `decideStaffJobTaskApproval`, `listStaffVehicleOwnershipHistory`, `transferStaffVehicleOwnership`, `syncStaffRecallCampaignsFromOem`, `submitStaffWarrantyClaimToOem`, `payoutStaffWarrantyClaimFromOem` (validate client-side: lý do bắt buộc khi reject task, `newCustomerId` bắt buộc/trim field rỗng). |
| `workshop-errors.ts` | Map message tiếng Việt cho `OEM_WARRANTY_UNAVAILABLE`, `WARRANTY_CLAIM_ALREADY_SUBMITTED_TO_OEM`, `WARRANTY_CLAIM_NOT_SUBMITTED_TO_OEM`, `CUSTOMER_ACTION_REQUIRED`, `CUSTOMER_PORTAL_LOOKUP_UNAVAILABLE`, `JOB_TASK_REJECTION_REASON_REQUIRED`, `JOB_TASK_ALREADY_DECIDED`, `TASK_APPROVAL_PENDING`, `QUOTATION_TAX_RATE_INVALID`, `PAYMENT_NOT_CONFIRMED`, `FINANCE_PAYMENT_VERIFICATION_UNAVAILABLE`, `SAME_VEHICLE_OWNER`, `NEW_CUSTOMER_ID_REQUIRED`, `INVALID_VIN_FORMAT`… |
| `WarrantyClaimsPage.tsx` | Hiển thị `oemRef/approvedAmount/paidAt`, khách/SĐT, xe/biển số, ngày bán, Job Card; tìm cả `oemRef`. Modal `Gửi hãng (OEM)` gửi `{claimedAmount?, notes?}`; `APPROVED` có `oemRef` gọi `payout-oem`; `APPROVED` legacy thiếu `oemRef` fallback `PATCH /status` → `PAID`; gate quyền theo `@PreAuthorize`; lỗi qua `describeWorkshopError`. |
| `RecallCampaignsPage.tsx` | Nút `Đồng bộ từ hãng` cho đúng tập role BE; gọi `syncStaffRecallCampaignsFromOem`, thông báo `vinsAdded/totalVins`, invalidate campaign + VIN; lỗi 502 OEM báo thân thiện, giữ nguyên chiến dịch. |
| `JobCardDetailPage.tsx` | Với `SERVICE_ADVISOR`, card chưa khóa và task `PENDING_APPROVAL`: nút `Duyệt thay khách`/`Từ chối` mở modal; reject bắt buộc lý do; gọi `PATCH .../approval`. Hiển thị badge quyết định, `decisionSource/decidedAt/approvalReason` (`STAFF_ON_BEHALF`/`CUSTOMER_PORTAL`); lỗi `CUSTOMER_ACTION_REQUIRED` hiện inline trong modal. |
| `quotation-utils.ts`, `QuotationComposer.tsx`, `QuotationDetailContent.tsx`, `QuotationsPage.tsx`, `status.ts` | Giữ `taskId` phụ tùng; eligibility khớp `QuotationLineEligibility`; thuế nhập `%` (0–100) gửi `taxRate=percent/100`; preview tính công task đủ điều kiện + `totalInspectionFee` + thuế; chi tiết hiển thị tên/ID hạng mục, phí kiểm tra, `%` thuế; thêm filter/nhãn `PARTIALLY_APPROVED`. |
| `WarrantyPage.tsx` | Bổ sung nút `Gửi hãng (OEM)`/`Hãng đã chi trả (OEM)` (fallback `APPROVED` không `oemRef` → `PATCH /status`), hiển thị `oemRef/approvedAmount/paidAt`; thêm khối chuyển chủ sở hữu sau tra cứu VIN: tải lịch sử, form `newCustomerId` bắt buộc + tên/SĐT/lý do/chứng từ (không gửi `effectiveAt`), gọi `transferStaffVehicleOwnership`, cập nhật lịch sử + feedback/lỗi. Gate quyền đúng role BE. |
| Test kèm commit | `staff-workshop.test.ts` 18 + `workshop-errors.test.ts` 5; `quotation/__tests__/` 3 file 11 test; 4 file mới `WarrantyClaimsPage.oem` 5, `RecallCampaignsPage.oem` 3, `JobCardDetailPage.task-approval` 4, `WarrantyPage.ownership-oem` 5. |

## 2. Các phần đã có từ trước (không làm lại)

### 2.1. Commit `06d6de88` — luồng kỹ thuật viên (TECHNICIAN)

- `TasksPage`: thẻ hạng mục có khoang, giờ ước tính, thời gian bắt đầu/kết thúc, link `#inspection-flow`, nút Bắt đầu/Tạm dừng/Hoàn thành, ô ghi chú lưu `{ notes }` qua `PATCH .../tasks/{taskId}`; tự làm mới; hiển thị lỗi BE.
- `DashboardPage`: dashboard riêng KTV (4 thẻ cá nhân + danh sách hạng mục đang mở), không gọi widget toàn xưởng; tự làm mới 30 giây; `FINISHED` tính “hôm nay” theo `finishedAt`.
- `JobCardDetailPage`/`InspectionFlowCard`/`TechnicianTaskNotes`: ẩn thao tác cố vấn/quản đốc với KTV; hiển thị task được giao, ghi chú, checklist; lưu kết quả vào report BE; đồng bộ notes task `DIAGNOSIS` là best-effort, không chặn report.
- `nav.ts`/sidebar/CommandPalette/roles/redirect: nhóm “Kỹ thuật viên” đúng quyền; dev auth proxy `X-Staff-Dev-User` trong `http-client.ts`/`vite.config.ts` chỉ dùng local dev.

### 2.2. FE-16 và các màn tích hợp BE nền

- **FE-16-01…06:** completeInspection gọi `checkoutStaffJobCard` (BE tự chuyển `INTAKE → INSPECTING`); `ReceptionPage` sync xóa chẩn đoán/gói bằng payload rỗng; ưu tiên dữ liệu BE (`inspectionSystemCodes`, reception detail, report flags); gate nghiệm thu dùng cờ BE; đổi gói qua `PATCH /job-cards/{id}/inspection-selection`; test ổn định.
- **Pre-delivery accessories:** `PreDeliveryAccessoriesPage` tra cứu UUID, snapshot tổng, action xưởng, cancel Sales với `Idempotency-Key` UUID, gate role; route `/staff/service/pre-delivery-accessories`.
- **Sales delivery sync:** `SalesDeliverySyncPage` xem status/checkpoint/counts/last error; nút sync/reconcile/sync một handover theo role; hiển thị `503 SALES_SYNC_DISABLED`; route `/staff/service/sales-delivery-sync`.
- **Warranty `PAID/CLOSED`, `TasksPage` bỏ join Job Card, API client wrappers** cho inspection selection/report flags/sales sync/pre-delivery và error map tương ứng.

## 3. Việc FE còn lại / chờ BE

| Việc FE | Phụ thuộc | Hiện trạng / cần làm |
|---|---|---|
| Bỏ marker đề xuất sửa/lựa chọn khách/phát sinh/override/workAuth/PDF; dùng `generate-repair-tasks` thay vòng `POST /tasks` | BE-16-07 | Chưa làm; BE chưa có field/payload. Tiếp tục giữ marker/fallback. |
| Phiếu bàn giao structured (`GET /job-cards/{id}/handover-sheet`) để bỏ `reconstructHandoverSheet` ở `ReceptionPage` | BE-16-09 | **Thanh toán Finance đã xong phía FE:** `HandoverPage` đã bỏ mô phỏng, dùng hóa đơn BE + handover để workshop-service xác minh Finance. Còn chờ BE bổ sung endpoint handover-sheet. |
| Danh sách/chi tiết hạng mục phụ kiện trước bàn giao | BE-17-01 | Hiện chỉ tra cứu UUID + snapshot tổng; bổ sung UI danh sách/filter và chi tiết dòng khi BE có API. |
| Lịch sử/conflict đồng bộ Sales | BE-17-03 | Trang hiện chỉ hiển thị lượt gần nhất + `countsByStatus`. |
| Phân trang/lọc server cho quotations/appointments/warranty/recall/maintenance | BE-16-12 | Giữ client-paginate đến khi BE có API. |
| Change log thân thiện, bỏ tách marker thủ công | BE-16-13 | Giữ map tạm hiện có; cập nhật khi BE làm sạch diff. |
| Khoang/KTV workload/roster/gỡ phân công | BE-16-14 | Giữ tính client/localStorage hiện tại. |
| Gửi triệu hồi/nhắc bảo dưỡng thật | BE-16-15 | Giữ đánh dấu cục bộ. |
| Ủy quyền phát sinh/deferred/override/hoàn phí | BE-16-17 | Giữ marker; chờ chốt phạm vi. |
| Bỏ ghi notes task `DIAGNOSIS` trùng cho Job Card có gói | BE-16-04b | BE đã report-driven nhưng FE vẫn ghi notes để hiển thị/legacy; chỉ bỏ khi chốt không cần fallback. |
| Gate tạo task phát hiện cho KTV | BE-16-03b | Chưa mở; FE giữ ẩn theo role hiện tại. |
| Tài liệu hóa/tách quyền KTV và scope `handedOffAt` | BE-17-04 | FE tự gate theo role `TECHNICIAN`, đúng hợp đồng hiện tại; cập nhật khi BE chốt/tách permission. |
| Nghiệm thu runtime/DB cho các đợt 19/12 (Finance handover, OEM, duyệt task thay khách, chuyển chủ sở hữu, `taxRate`/`taskId` báo giá, policy parts/claim từ Job Card/returned parts/reconcile hủy/đồng bộ Sales) | Cần DB/container đã áp migration `036`–`049` (và `037`/`039` liên quan), cấu hình Finance/Sales sync/service token mới + JAR mới | Chưa chạy; hiện chỉ có type-check + unit/mock Vitest (62 file/380 test PASS). Cần smoke HTTP/FE thật và xác minh dữ liệu ghi trước khi kết luận hoàn tất. |
| Build production trên Windows | Môi trường | `npm run build` lỗi `vite:esbuild-transpile remove ... Access is denied` ở `customer-portal` (lỗi đã biết trên Windows); `tsc --noEmit` và Vitest đạt. Chưa có bundle production mới để smoke. |

### 3.1. Ghi chú / đề nghị phía BE cho luồng kỹ thuật viên (chưa sửa BE)

1. **Tách quyền advisor-only khỏi `JOB_CARD_UPDATE`:** FE dùng chung permission `JOB_CARD_UPDATE` cho cả cố vấn và KTV (permission set KTV: `JOB_CARD_VIEW`, `JOB_CARD_UPDATE`), nên UI phải tự gate theo role `TECHNICIAN`. Đề nghị BE cân nhắc permission riêng hoặc tài liệu hóa rõ endpoint KTV được/không được gọi.
2. **`GET /api/v1/services/job-cards/technician-tasks`:** ở `technicianMode`, BE lọc `card.handedOffAt is not null` + `task.technicianId = authenticatedTechnicianId` và chỉ trả task `DISPATCHED/IN_PROGRESS/PAUSED/FINISHED` (`includeFinished=true` mới gồm `FINISHED`, tối đa `size=200`); `PENDING` không xuất hiện kể cả khi đã gán KTV. `fromDate`/`toDate` lọc theo `card.createdAt`. FE tuân theo đúng hợp đồng này.
3. **`GET /api/v1/services/job-cards/{id}` với KTV:** `getVisibleToStaff` chỉ cho KTV xem Job Card khi `card.handedOffAt != null` và KTV là lead/helper hoặc có task trên card.
4. **`PATCH .../tasks/{taskId}`:** KTV chỉ được sửa `notes` (`TECHNICIAN_NOTES_ONLY`), Job Card ở `INTAKE/INSPECTING/IN_PROGRESS`, task chưa `FINISHED/CANCELLED`, kiểm tra `task.technicianId` khớp KTV. `POST /tasks` chỉ `SERVICE_ADVISOR/FOREMAN_QC`.
5. **Chưa có API list/trạng thái handed-off cho KTV:** FE hiển thị empty state; nếu cần thông báo “chưa bàn giao” nên bổ sung DTO/lỗi rõ nghĩa (BE-17-04).

## 4. Quyết định cần chốt trước khi làm tiếp

1. **KTV:** có mở ghi kết quả/tạo task phát hiện trên UI không (BE-16-03b)? Nếu không, giữ ẩn và ghi rõ hợp đồng.
2. **Nguồn kết quả kiểm tra legacy:** còn cần notes task `DIAGNOSIS` cho Job Card không gói/đang hiển thị không (BE-16-04b)?
3. **Pre-delivery:** chấp nhận tra cứu UUID tạm thời hay chờ BE-17-01 list/items rồi mới nghiệm thu màn xưởng?
4. **Handover:** chấp nhận dùng `InvoiceDTO` + xác minh Finance khi handover (FE hiện tại) hay chờ thêm `handover-sheet` structured (BE-16-09)? Đồng thời chốt ai bật `WORKSHOP_FINANCE_ENABLED`/`FINANCE_SERVICE_URL` và nghiệm thu Finance thật.
5. **Hợp đồng lỗi/enum mới:** tiếp tục đối chiếu `workshop-errors.ts` khi BE bổ sung mã lỗi cho BE-16-07/09/17.
6. **Phạm vi KTV xem Job Card/task:** có giữ điều kiện `card.handedOffAt != null` cho KTV và seed dữ liệu handed-off local/demo không (mục 3.1)? Hiện KTV chỉ thấy task/Job Card sau bàn giao nên khó nghiệm thu UI thao tác tại khoang nếu dữ liệu chưa handed-off.

## 5. Bằng chứng kiểm thử (local, không phải CI/deploy)

### 5.1. Đợt 19/12/2026 — Finance/handover + hồi quy (working tree chưa commit)

- **Mốc:** nhánh `feature/sv07-staff-portal`, HEAD `a1875c79`; 5 file FE sửa + 2 file test mới chưa commit; `backend/` và `Data Mekong-Auto/` không đổi.
- **Type-check:** `cd frontend && npm run type-check` → **EXIT 0**, toàn bộ workspace `tsc --noEmit` PASS.
- **Targeted:** `npx vitest run --maxWorkers=1 HandoverPage.test.tsx ReceptionPage.sync.test.tsx JobCardDetailPage.completeInspection.test.tsx workshop-errors.test.ts` → **4/4 file, 17/17 test PASS** (HandoverPage 7, ReceptionPage.sync 3, JobCardDetailPage.completeInspection 2, workshop-errors 5).
- **Vitest toàn bộ (tuần tự):** `cd frontend && npx vitest run --maxWorkers=1` → **60/60 file, 365/365 test PASS**, 0 fail (thời lượng 225,48s; có stderr cảnh báo key trùng `lead-1`/`new-lead` từ test lead-integration có sẵn, không làm fail test).
- **Build:** `npm run build` → **FAIL** ở `customer-portal`: `vite:esbuild-transpile remove C:\Users\LENOVO\AppData\Local\Temp\esbuild-...: Access is denied` (lỗi môi trường Windows đã biết); `tsc --noEmit` PASS trước bước vite.
- **Phạm vi bằng chứng:** chỉ unit/mock Vitest jsdom + type-check; **không** package JAR, không chạy Maven/BE, không chạy runtime local/HTTP/Finance/OEM thật, không chạy DB/migration, không xác nhận cấu hình MinIO/HTTPS/JWT thật.

### 5.2. Bằng chứng commit `a1875c79` (đã commit; không phải bằng chứng working tree hiện tại)

- Trước khi commit, đã chạy type-check PASS và Vitest toàn bộ **56/56 file, 356/356 test PASS**; targeted 18 + 5 + 11 + 17 test PASS cho OEM/quotation/task-approval/ownership. Sau commit `a1875c79`, working tree hiện tại tiếp tục chạy lại type-check + 365 test PASS như mục 5.1.

### 5.3. Bằng chứng lịch sử đợt KTV (`06d6de88`; không phải bằng chứng đợt 19/12)

- Type-check PASS; Vitest toàn bộ tuần tự **49/49 file, 323/323 test PASS**; targeted KTV (`TasksPage` 7, `DashboardPage.technician` 2, `JobCardDetailPage.technician` 1, `InspectionFlowCard` 18) PASS.
- Runtime local Playwright headless (`http://localhost:5174`, `tech.staff01`): đăng nhập, sidebar nhóm KTV, Dashboard KTV không lỗi console/pageerror; dữ liệu seed local chưa có Job Card `handedOffAt != null` nên `technician-tasks` trả `[]`, không có Job Card để chụp chi tiết runtime; màn thao tác task/notes chỉ kiểm bằng unit/mock.
- Dev proxy E kiểm HTTP local: header `X-Staff-Dev-User: tech.staff01` trả `[]`; không header/`foreman.qc` trả 70 task toàn xưởng. Chỉ local dev, không đại diện JWT/Gateway/Identity production.
- Lượt chạy song song từng có 1 timeout ở `features/parts/__tests__/qa-fixes.test.tsx`; chạy riêng 11/11 PASS và chạy tuần tự toàn bộ PASS.
