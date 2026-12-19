# Việc FE Staff Portal & phối hợp BE — trạng thái cập nhật 19/12/2026

- **Mốc đối chiếu:** nhánh `feature/sv07-staff-portal`, HEAD `34599c89ddab88a03f5ff470dd213d94283d3b2f` (merge `b710b6ca` vào nhánh; đợt KTV trước đó ở `06d6de88`). Working tree hiện có **13 file FE sửa + 7 file test mới chưa commit** (`quotation/__tests__/` 3 file và 4 file `*.oem/ownership/task-approval/ownership-oem*.test.tsx`); `backend/` và `Data Mekong-Auto/` không bị sửa bởi đợt này.
- **Phạm vi đợt 19/12/2026:** chỉ sửa FE (`frontend/`) và cập nhật tài liệu; **không sửa `workshop-service`, database, migration hoặc cấu hình backend; không commit/push**.
- **Mã tham chiếu:** việc BE còn lại xem `BE_TODO_WORKSHOP_2026-12-16.md` (đã viết lại theo HEAD hiện tại, gồm các mã mới `BE-17-xx`).

## 0. Đợt 19/12/2026 — nối BE mới (working tree, chưa commit)

Đối chiếu các commit BE đã có trên HEAD: OEM warranty/recall (`sync-oem`, `submit-oem`, `payout-oem`, field `oemRef/approvedAmount/paidAt`), duyệt từng hạng mục thay khách (`PATCH /job-cards/{jobCardId}/tasks/{taskId}/approval`), `taxRate` dạng thập phân + `taskId` cho phụ tùng báo giá + trạng thái `PARTIALLY_APPROVED`, mã lỗi xác minh thanh toán Finance, và chuyển chủ sở hữu xe (`POST /vehicles/{vin}/transfer-ownership`, `GET /vehicles/{vin}/ownership-history`).

| Khu vực | Thay đổi chính |
|---|---|
| `frontend/packages/api-client/src/staff-workshop.ts` | Thêm field `StaffJobTask.approvalReason/decidedBy/decidedAt/decisionSource`, `StaffQuotationPart.taskId`, `CreateStaffQuotationPart.taskId`, `StaffQuotation.taxRate/totalInspectionFee`, `StaffWarrantyClaim` (`oemRef/approvedAmount/paidAt/jobCardId/customerPhone/licensePlate/vehicleModel/soldAt`). Thêm wrapper/types: `decideStaffJobTaskApproval`, `listStaffVehicleOwnershipHistory`, `transferStaffVehicleOwnership`, `syncStaffRecallCampaignsFromOem`, `submitStaffWarrantyClaimToOem`, `payoutStaffWarrantyClaimFromOem` (validate client-side: reason bắt buộc khi reject task, `newCustomerId` bắt buộc/trim field rỗng trước khi gửi). |
| `frontend/packages/api-client/src/workshop-errors.ts` | Map message tiếng Việt cho mã mới: `OEM_WARRANTY_UNAVAILABLE`, `WARRANTY_CLAIM_ALREADY_SUBMITTED_TO_OEM`, `WARRANTY_CLAIM_NOT_SUBMITTED_TO_OEM`, `CUSTOMER_ACTION_REQUIRED`, `CUSTOMER_PORTAL_LOOKUP_UNAVAILABLE`, `JOB_TASK_REJECTION_REASON_REQUIRED`, `JOB_TASK_ALREADY_DECIDED`, `TASK_APPROVAL_PENDING`, `QUOTATION_TAX_RATE_INVALID`, `PAYMENT_NOT_CONFIRMED`, `FINANCE_PAYMENT_VERIFICATION_UNAVAILABLE`, `SAME_VEHICLE_OWNER`, `NEW_CUSTOMER_ID_REQUIRED`, `INVALID_VIN_FORMAT` (cùng các mã liên quan khác đã thêm trong đợt). |
| `WarrantyClaimsPage.tsx` | Hiển thị `oemRef/approvedAmount/paidAt`, khách/SĐT, xe/biển số, ngày bán, Job Card; tìm cả `oemRef`. Modal `Gửi hãng (OEM)` gửi `{claimedAmount?, notes?}` (amount không âm, trim notes). `APPROVED` có `oemRef` gọi `payout-oem`; `APPROVED` legacy thiếu `oemRef` giữ fallback `PATCH /status` → `PAID`. Gate quyền theo đúng `@PreAuthorize`; lỗi qua `describeWorkshopError`. |
| `RecallCampaignsPage.tsx` | Nút `Đồng bộ từ hãng` cho đúng tập role `@PreAuthorize` (`SERVICE_ADVISOR`, `WARRANTY_SPECIALIST`, `SERVICE_MANAGER`, `ADMIN`, `SYSTEM_ADMIN`, `GENERAL_MANAGER`, `MANAGER`, `GM`); gọi `syncStaffRecallCampaignsFromOem`, thông báo `vinsAdded/totalVins`, invalidate campaign + VIN; lỗi 502 OEM báo thông điệp thân thiện, giữ nguyên chiến dịch. |
| `JobCardDetailPage.tsx` | Với `SERVICE_ADVISOR`, card chưa khóa và task `PENDING_APPROVAL` (không `FINISHED/CANCELLED`): nút `Duyệt thay khách`/`Từ chối` mở modal; reject bắt buộc lý do; gọi `PATCH .../approval` với `{status, reason?}`. Hiển thị badge quyết định và dòng `decisionSource/decidedAt/approvalReason` (`STAFF_ON_BEHALF`/`CUSTOMER_PORTAL`); lỗi `CUSTOMER_ACTION_REQUIRED` hiện inline trong modal và giữ modal mở. |
| `quotation-utils.ts` | `parseQuotationParts` giữ `taskId`; `isEligibleQuotationTask` khớp `QuotationLineEligibility` của BE (`CUSTOMER`, không `CANCELLED`, không `DIAGNOSIS`, `APPROVED|NOT_REQUIRED`); `laborOfTasks` chỉ cộng task đủ điều kiện; `quotationTaxRatePercent` ưu tiên `taxRate` (0..1) và fallback suy ngược từ `taxAmount / (labor + parts + inspectionFee)`. |
| `QuotationComposer.tsx` | Mỗi phụ tùng chọn hạng mục (`taskId`, có option fallback nếu task không còn trong phiếu); ô thuế nhập theo `%` (0–100), gửi `taxRate=percent/100` (làm tròn 4 số); preview tính công task đủ điều kiện + `totalInspectionFee` + thuế. |
| `QuotationDetailContent.tsx`, `QuotationsPage.tsx`, `status.ts` | Chi tiết báo giá hiển thị tên/ID hạng mục cho từng phụ tùng, phí kiểm tra, `%` thuế, ghi chú lọc phụ tùng; `QuotationsPage` tải task của Job Card cho chi tiết và thêm filter `PARTIALLY_APPROVED`; nhãn `Khách duyệt một phần`. |
| `WarrantyPage.tsx` | Bổ sung nút `Gửi hãng (OEM)`/`Hãng đã chi trả (OEM)` (và fallback `APPROVED` không `oemRef` → `PATCH /status`), hiển thị `oemRef/approvedAmount/paidAt`; thêm khối chuyển chủ sở hữu sau tra cứu VIN: tải lịch sử, form `newCustomerId` bắt buộc + tên/SĐT/lý do/chứng từ (không gửi `effectiveAt`), gọi `transferStaffVehicleOwnership`, cập nhật lịch sử + feedback/lỗi. Gate quyền đúng role BE cho cả OEM và ownership. |
| Test mới/cập nhật | `packages/api-client/src/staff-workshop.test.ts` (18) + `workshop-errors.test.ts` (5); `features/service/quotation/__tests__/` 3 file (11: utils 6, Composer 3, Detail 2); `pages/service/__tests__/` 4 file mới (17: WarrantyClaimsPage.oem 5, RecallCampaignsPage.oem 3, JobCardDetailPage.task-approval 4, WarrantyPage.ownership-oem 5). |

**Chưa xác minh / giới hạn đợt 19/12/2026:**
- Chưa xác minh migration `039`/`044`/`045` (và các migration liên quan) đã áp dụng trên DB/container thật; không tự chạy migration.
- Chưa package JAR, chưa chạy runtime local/HTTP/OEM mock hay smoke FE thật cho các endpoint mới; toàn bộ bằng chứng bên dưới là **unit/mock Vitest (jsdom)** và `tsc --noEmit`.
- Chưa kiểm chứng backend xử lý đúng dữ liệu thật cho `taxRate`/`taskId`/duyệt task/ownership/OEM; mới đối chiếu source BE và mock contract.
- Luồng `Gửi hãng (OEM)`/reject legacy trên `WarrantyPage` vẫn dùng `window.prompt` như hiện có, chưa có test UI riêng cho prompt hủy/amount âm.

## 1. Đã hoàn thành và commit ở đợt trước (mốc nền `c808184`, commit `06d6de88`)

### 1.1. Các mục FE-16 cũ (đã đối chiếu BE mới)

| Mục | Trạng thái / thay đổi chính |
|---|---|
| FE-16-01 — `INSPECTING` trước khi checkout | **Không cần PATCH thủ công nữa:** BE tự chuyển `INTAKE → INSPECTING` khi task `DIAGNOSIS` bắt đầu và `foremanAccept` tự đóng task `DIAGNOSIS`; `JobCardDetailPage.completeInspection` chỉ gọi `checkoutStaffJobCard` rồi invalidate cache. Đã sửa comment thời sự ở `reception-flow.ts` (bỏ mô tả “BE chưa có INSPECTING”). |
| FE-16-02 — sync xóa chẩn đoán/gói | `ReceptionPage.syncReceptionDraftsToBe`: khi có bản ghi chẩn đoán cũ mà người dùng xóa hết, gửi `PATCH preliminary-diagnosis` với chuỗi rỗng/`checks: []`; chỉ chạy ở `CHECKING/WAITING`; bỏ chọn hết gói/hệ thống gửi `PATCH inspection-selection` với `inspectionPackageCode: null, systemCodes: []`; gói `ALL` gửi đủ nhóm. |
| FE-16-03 — ưu tiên dữ liệu BE | `JobCardDetailPage`: hệ thống kiểm tra theo thứ tự `job.inspectionSystemCodes` → `receptionDetail.inspectionSystemCodes` → marker → note; chẩn đoán sơ bộ dùng dữ liệu structured của reception khi có bản ghi (kể cả đã xóa rỗng), chỉ fallback marker cho reception legacy. `InspectionFlowCard`: khi có report thì `foremanAccepted` ưu tiên `report.foremanAcceptedAt/status=ACCEPTED`, chỉ fallback marker khi chưa có report. |
| FE-16-04 — gate nghiệm thu & điều kiện đủ | `InspectionFlowCard` nhận `viewerRoles`, dùng cờ BE `canUpdateItems/canForemanAccept/canGenerateRepairTasks/canCheckout` (fallback role không gồm `SERVICE_ADVISOR`); disable/lý do khi còn hạng mục `NOT_CHECKED`; disable checkout khi thiếu phí/hạng mục sửa; không ghi marker `foremanAccepted` khi report đã xử lý. Có test capability và incomplete. |
| FE-16-05 — giảm marker trùng | `JobCardDetailPage` đọc `resolution`/`inspectionFeePayable` từ BE trước marker; đổi gói dùng endpoint atomic `PATCH /job-cards/{id}/inspection-selection` và dọn key marker cũ (`inspectionPackage/Systems/Fee/foremanAccepted/repairChoices/...`). Marker vẫn giữ cho phần BE chưa có (`repairChoices`, `workAuth`, `feeOverrideReason`, `deferredRepair`, chẩn đoán legacy). |
| FE-16-06 — ổn định test | `TestDriveManagerDashboard.test.tsx` dùng fake timers cố định `2026-12-16T09:00:00+07:00`, cleanup `vi.useRealTimers()`. Đã bổ sung/ cập nhật test cho `InspectionFlowCard`, `TasksPage`, `JobCardDetailPage.dispatch`, `staff-workshop`, 2 trang mới. |

### 1.2. Nối các tính năng BE mới

- **API client (`frontend/packages/api-client/src/staff-workshop.ts`, `workshop-errors.ts`):**
  - Thêm type/wrapper cho inspection selection atomic, inspection report flags, Sales delivery sync (`GET status`, `POST sync/reconcile/{handoverId}/sync`), pre-delivery accessories (`GET`, `evaluate-pricing`, `confirm`, `request-revision`, `reject`, `sync-execution`, `cancel` có `Idempotency-Key`), field `inspectionSystemCodes` và task DTO giàu thông tin xe.
  - Bổ sung message tiếng Việt cho mã lỗi mới (`INSPECTION_PACKAGE_LOCKED`, `INSPECTION_REPORT_INCOMPLETE`, `SALES_SYNC_*`, `PRE_DELIVERY_ACCESSORY_*`, `IDEMPOTENCY_KEY_*`, `REQUEST_VERSION_CONFLICT`, warranty...).
- **`TasksPage`:** bỏ join `listStaffJobCards(size=200)`, hiển thị/ tìm kiếm theo field task DTO (`vehicleModel`, `licensePlate`, `vin`, `jobCardNumber`, `customerName`).
- **`WarrantyClaimsPage` + `warranty-status.ts`:** bổ sung trạng thái `PAID`/`CLOSED`, gate quyền cập nhật/quyết định theo BE; lý do từ chối bắt buộc khi reject.
- **Trang mới `/staff/service/sales-delivery-sync` (`SalesDeliverySyncPage.tsx`):** xem status/checkpoint/counts/last error; nút sync/reconcile/sync một handover cho `SERVICE_ADVISOR/FOREMAN_QC`; role khác chỉ đọc; hiển thị lỗi `503 SALES_SYNC_DISABLED` và ghi chú cấu hình cờ.
- **Trang mới `/staff/service/pre-delivery-accessories` (`PreDeliveryAccessoriesPage.tsx`):** tra cứu theo UUID `salesRequestId`, hiển thị `WorkshopSummarySnapshot`; action xưởng theo role; Sales hủy với UUID `Idempotency-Key` mới; validate UUID/lý do; ghi chú BE chưa có list/items array.
- **Route/menu:** thêm 2 mục vào nhóm service trong `service-routes.tsx` và `nav.ts` với đúng tập role BE.

### 1.3. Vai trò kỹ thuật viên (TECHNICIAN) — bổ sung 19/12/2026

Đã triển khai đề xuất A+B+C+D+E trong FE; giữ phong cách UI hiện có, không đổi backend/SQL:

| Mục | Thay đổi chính |
|---|---|
| A — `TasksPage.tsx` (workspace KTV) | Thẻ hạng mục hiển thị khoang, giờ ước tính, thời gian bắt đầu/kết thúc, link mở checklist kiểm tra (`...job-cards/:id#inspection-flow`), nút Bắt đầu/Tạm dừng/Hoàn thành và ô “Ghi chú kết quả” lưu qua `PATCH /job-cards/{jobCardId}/tasks/{taskId}` chỉ với `{ notes }`. Tự làm mới danh sách; lỗi nghiệp vụ từ BE hiển thị nguyên message. |
| B — `DashboardPage.tsx` | Dashboard riêng KTV: 4 thẻ cá nhân (Đang làm, Chờ bắt đầu, Ước tính giờ, Hoàn thành hôm nay) + danh sách “Hạng mục được giao” đang mở, gọi `listStaffTechnicianTasks({ includeFinished: true, size: 200 })`, tự làm mới 30 giây; không gọi widget/bảng dữ liệu toàn xưởng (`listStaffJobCards`, khoang, nhắc bảo dưỡng, summary). Trạng thái `FINISHED` chỉ tính “hôm nay” theo `finishedAt`. |
| C — `JobCardDetailPage.tsx`, `InspectionFlowCard.tsx`, `TechnicianTaskNotes.tsx` | Chế độ KTV: ẩn các nút/thao tác cố vấn – quản đốc (sửa tiếp nhận/bàn giao, đổi gói, tạo task, tạo hạng mục từ kết quả, báo giá, huỷ…), hiển thị task được giao cùng ô ghi chú kết quả và neo `#inspection-flow`. `InspectionFlowCard` nhận `viewerRoles`; khi chỉ có `TECHNICIAN` thì ẩn khối quản đốc nghiệm thu (“Nghiệm thu kết quả”), “Quyết định của khách sau kiểm tra”, “Uỷ quyền phát sinh giữa chừng”, nút tạo hạng mục sửa/mở lại quyết định; lưu kết quả kiểm tra vào report BE, đồng bộ notes task `DIAGNOSIS` có sẵn nếu có (không gọi `POST /tasks`; bỏ qua lỗi sync notes khi report đã tồn tại). |
| D — `nav.ts`, `StaffSidebar.tsx`, `CommandPalette.tsx`, `shared/lib/roles.ts` | Thêm nhóm “Kỹ thuật viên” chỉ cho `TECHNICIAN` gồm “Việc của tôi” (`/staff/service/tasks`, `JOB_CARD_UPDATE`) và “Lệnh sửa chữa” (`/staff/service/job-cards`, `JOB_CARD_VIEW`); ẩn 3 mục trùng trong nhóm “Xưởng dịch vụ” với KTV; giữ “Tổng quan → Bảng điều khiển”. Sidebar/CommandPalette lọc theo `group.roles` / `item.roles` / `item.excludeRoles` sau khi chuẩn hoá role. `RoleHomeRedirect` cho KTV render `DashboardPage` tại `/staff` thay vì chuyển hướng về `/staff/service/tasks`, để mục “Bảng điều khiển” mở được dashboard KTV. |
| E — dev auth proxy | `http-client.ts` gắn header `X-Staff-Dev-User` (chỉ `import.meta.env.DEV`) theo tài khoản đăng nhập; `session.tsx` gọi `setStaffWorkshopDevUser(username)` khi restore/signIn/signOut; `vite.config.ts` đọc header, xoá trước khi forward và map tài khoản dev hợp lệ sang Basic Auth của hồ sơ seed local (`tech.staff01`, `tech.staff02`, `service.advisor`, `advisor`, `warranty`, `foreman.qc`, `admin`); `WORKSHOP_STAFF_BASIC_AUTH` ưu tiên, fallback `advisor:password`. Chỉ phục vụ dev local, không áp dụng production. |

## 2. Việc FE còn lại / chờ BE

| Việc FE | Phụ thuộc | Hiện trạng / cần làm |
|---|---|---|
| Bỏ marker đề xuất sửa/lựa chọn khách/phát sinh/override/workAuth/PDF; dùng `generate-repair-tasks` thay vòng `POST /tasks` | BE-16-07 | Chưa làm; BE chưa có field/payload. Tiếp tục giữ marker/fallback. |
| Thanh toán Finance thật + phiếu bàn giao structured | BE-16-09 | Chưa làm; `HandoverPage` vẫn mô phỏng + reconstruct marker. |
| Danh sách/chi tiết hạng mục phụ kiện trước bàn giao | BE-17-01 | Hiện chỉ tra cứu UUID + snapshot tổng; bổ sung UI danh sách/filter và chi tiết dòng khi BE có API. |
| Lịch sử/conflict đồng bộ Sales | BE-17-03 | Trang hiện chỉ hiển thị lượt gần nhất + `countsByStatus`. |
| Phân trang/lọc server cho quotations/appointments/warranty/recall/maintenance | BE-16-12 | Giữ client-paginate đến khi BE có API. |
| Change log thân thiện, bỏ tách marker thủ công | BE-16-13 | Giữ map tạm hiện có; cập nhật khi BE làm sạch diff. |
| Khoang/KTV workload/roster/gỡ phân công | BE-16-14 | Giữ tính client/localStorage hiện tại. |
| Gửi triệu hồi/nhắc bảo dưỡng thật | BE-16-15 | Giữ đánh dấu cục bộ. |
| Ủy quyền phát sinh/deferred/override/hoàn phí | BE-16-17 | Giữ marker; chờ chốt phạm vi. |
| Bỏ ghi notes task `DIAGNOSIS` trùng cho Job Card có gói | BE-16-04b | BE đã report-driven nhưng FE vẫn ghi notes để hiển thị/legacy; chỉ bỏ khi chốt không cần fallback. `JobCardDetailPage` vẫn còn khối nhập “Kết quả kiểm tra” cho legacy. |
| Gate tạo task phát hiện cho KTV | BE-16-03b | Chưa mở; FE giữ ẩn theo role hiện tại. |
| Bổ sung test riêng cho `ReceptionPage` sync xóa/không gọi khi `RECEIVED` và `JobCardDetailPage.completeInspection` | Không chờ BE | Chưa có file test riêng cho 2 luồng này trong working tree; cần bổ sung để phủ hồi quy. |
| Nghiệm thu runtime/DB cho đợt 19/12 (OEM, duyệt task thay khách, chuyển chủ sở hữu, `taxRate`/`taskId` báo giá) | Cần DB/container đã áp migration `039/044/045` và JAR mới | Chưa chạy; hiện chỉ có type-check + unit/mock Vitest. Cần smoke HTTP/FE thật và xác minh dữ liệu ghi trước khi kết luận hoàn tất. |
| Build production trên Windows | Môi trường | `npm run build` lỗi `vite:esbuild-transpile ... Access is denied` ở `customer-portal` (lỗi đã biết trên Windows); type-check và Vitest đạt. |

### 2.1. Ghi chú / đề nghị phía BE cho luồng kỹ thuật viên (chưa sửa BE)

1. **Tách quyền advisor-only khỏi `JOB_CARD_UPDATE`:** FE dùng chung permission `JOB_CARD_UPDATE` cho cả cố vấn và KTV (permission set của KTV: `JOB_CARD_VIEW`, `JOB_CARD_UPDATE`), nên UI phải tự gate theo role `TECHNICIAN`. Đề nghị BE cân nhắc permission riêng hoặc tài liệu hoá rõ các endpoint mà KTV được/không được gọi để FE bỏ dần điều kiện theo role.
2. **`GET /api/v1/services/job-cards/technician-tasks`:** ở `technicianMode`, BE lọc `card.handedOffAt is not null` + `task.technicianId = authenticatedTechnicianId` và chỉ trả task status `DISPATCHED/IN_PROGRESS/PAUSED/FINISHED` (`includeFinished=true` mới gồm `FINISHED`, tối đa `size=200`); `PENDING` không xuất hiện kể cả khi đã gán KTV. `fromDate`/`toDate` lọc theo `card.createdAt`. FE tuân theo đúng hợp đồng này, không tự lọc client theo `technicianId`.
3. **`GET /api/v1/services/job-cards/{id}` với KTV:** `getVisibleToStaff` chỉ cho KTV xem Job Card khi `card.handedOffAt != null` và KTV là lead/helper hoặc có task trên card. Vì vậy danh sách `job-cards` và chi tiết Job Card của KTV đều phụ thuộc dữ liệu đã handed-off; nếu muốn KTV mở chi tiết/checklist trước khi handed-off thì cần BE chốt nới scope hoặc seed dữ liệu handed-off cho môi trường local/demo.
4. **`PATCH .../tasks/{taskId}`:** KTV chỉ được sửa `notes` (`TECHNICIAN_NOTES_ONLY`), Job Card ở `INTAKE/INSPECTING/IN_PROGRESS`, task chưa `FINISHED/CANCELLED`, có kiểm tra `task.technicianId` khớp KTV. `POST /tasks` chỉ `SERVICE_ADVISOR/FOREMAN_QC`. FE ẩn nút tạo task với KTV và chỉ gửi `{ notes }`.
5. **Lưu kết quả kiểm tra:** KTV dùng `PATCH` inspection report item theo BE; phần đồng bộ notes task `DIAGNOSIS` là best-effort, không chặn lưu report khi BE từ chối sync notes.
6. **Chưa có API list/trạng thái handed-off cho KTV:** không có endpoint riêng để KTV biết vì sao không thấy task/card; FE hiển thị empty state. Nếu cần thông báo “chưa bàn giao” nên bổ sung trong DTO hoặc lỗi rõ nghĩa.

## 3. Quyết định cần chốt trước khi làm tiếp

1. **KTV:** có mở ghi kết quả/tạo task phát hiện trên UI không (BE-16-03b)? Nếu không, giữ ẩn và ghi rõ hợp đồng.
2. **Nguồn kết quả kiểm tra legacy:** còn cần notes task `DIAGNOSIS` cho Job Card không gói/đang hiển thị không (BE-16-04b)?
3. **Pre-delivery:** chấp nhận tra cứu UUID tạm thời hay chờ BE-17-01 list/items rồi mới nghiệm thu màn xưởng?
4. **Finance/handover:** ai làm adapter/verifier và endpoint handover-sheet, thời điểm nào (BE-16-09)?
5. **Hợp đồng lỗi/enum mới:** tiếp tục đối chiếu `workshop-errors.ts` khi BE bổ sung mã lỗi cho BE-16-07/09/17.
6. **Phạm vi KTV xem Job Card/task:** có giữ điều kiện `card.handedOffAt != null` cho KTV và seed dữ liệu handed-off local/demo không (mục 2.1)? Hiện KTV chỉ thấy task/Job Card sau bàn giao nên khó nghiệm thu UI thao tác tại khoang nếu dữ liệu chưa handed-off.

## 4. Bằng chứng kiểm thử (local, không phải CI/deploy)

### 4.1. Đợt 19/12/2026 — OEM/quotation/task-approval/ownership (working tree chưa commit)

- **Mốc:** nhánh `feature/sv07-staff-portal`, HEAD `34599c89`; 13 file FE sửa + 7 file test mới chưa commit; `backend/` và `Data Mekong-Auto/` không đổi.
- **Type-check:** `cd frontend && npm run type-check` → **EXIT 0**, toàn bộ workspace `tsc --noEmit` PASS (log `%TEMP%\mekong-fe-type-check-20261219.log`, SHA-256 `0259B390BC1E87FE11AA5C98B0C57571621197AEAC2630A3C4F2A9C2A4EE0600`).
- **Vitest toàn bộ (tuần tự):** `cd frontend && npx vitest run --maxWorkers=1` → **56/56 file, 356/356 test PASS**, 0 fail (log `%TEMP%\mekong-fe-full-test-20261219.log`, SHA-256 `E54B392B11C2EEDADCC8E2A7EABBABBA7098FF62B6CB3A287D1F54B322D7958D`, thời lượng 203,09s).
- **Targeted mới:**
  - `packages/api-client/src/staff-workshop.test.ts` 18/18 + `workshop-errors.test.ts` 5/5 = 23 PASS (wrapper mới + map 14 mã lỗi mới).
  - `apps/staff-portal/src/features/service/quotation/__tests__/` 3 file 11/11 PASS (`quotation-utils` 6, `QuotationComposer` 3, `QuotationDetailContent` 2).
  - `apps/staff-portal/src/pages/service/__tests__/` 4 file mới 17/17 PASS (`WarrantyClaimsPage.oem` 5, `RecallCampaignsPage.oem` 3, `JobCardDetailPage.task-approval` 4, `WarrantyPage.ownership-oem` 5).
- **Phạm vi bằng chứng:** chỉ unit/mock Vitest jsdom + type-check; **không** package JAR, không chạy Maven/BE, không chạy runtime local/HTTP/OEM thật, không chạy DB/migration, không xác nhận cấu hình MinIO/HTTPS/JWT thật. Cần chạy lại test trên máy đích sau khi áp migration `039/044/045` nếu muốn kết luận tích hợp.

### 4.2. Bằng chứng lịch sử đợt KTV (đã commit `06d6de88`; không phải bằng chứng đợt 19/12)

- **Type-check:** `cd frontend && npm run type-check` → PASS toàn bộ workspace (`tsc --noEmit`), đã chạy lại sau thay đổi route KTV.
- **Vitest toàn bộ (tuần tự, sau đợt KTV):** `npm test -- --run --maxWorkers=1` → **49/49 file, 323/323 test PASS** (log lượt chạy lại sau sửa route: `%TEMP%\mekong-workshop-verify\vitest-full-run2.log`). Lượt chạy lại đầu tiên có 1 timeout ở `features/parts/__tests__/qa-fixes.test.tsx` (không liên quan thay đổi KTV); chạy riêng file đó **11/11 PASS**, chạy lại toàn bộ PASS như trên.
- **Targeted đợt KTV:** `TasksPage.test.tsx` 7/7 (thêm 3 test khoang/giờ/link checklist, lưu notes đúng payload, lỗi nghiệp vụ); `DashboardPage.technician.test.tsx` 2/2 (4 thẻ cá nhân + danh sách mở, không gọi widget toàn xưởng; lỗi tải vẫn giữ dashboard); `JobCardDetailPage.technician.test.tsx` 1/1 (ẩn nút cố vấn, hiện task/ghi chú/checklist/banner, `#inspection-flow`, nút lưu kết quả); `InspectionFlowCard.test.tsx` 18/18 (thêm 3 test KTV: ẩn khối nghiệm thu/khách/uỷ quyền và không tạo task, lưu notes task có sẵn không POST, không chặn report BE khi sync notes lỗi).
- **Runtime local (Playwright headless, `http://localhost:5174`, tài khoản `tech.staff01`):** đăng nhập thành công vào `/staff/service/tasks`; sidebar hiển thị “Tổng quan → Bảng điều khiển” và nhóm “Kỹ thuật viên” gồm “Việc của tôi”, “Lệnh sửa chữa”. Mở `/staff` hiển thị Dashboard KTV: 4 thẻ cá nhân (Đang làm/Chờ bắt đầu/Ước tính giờ/Hoàn thành hôm nay) + “Hạng mục được giao”, không có widget toàn xưởng, không lỗi console/pageerror. Ảnh/chứng cứ ngoài repo tại `%TEMP%\mekong-workshop-verify\` (`01-dashboard-ktv.png`, `02-tasks-ktv.png`, `03-job-cards-ktv.png`, `result.json`). Do dữ liệu seed local chưa có Job Card `handedOffAt != null` nên `technician-tasks` của `tech.staff01`/`tech.staff02` trả `[]`, danh sách Job Card KTV rỗng và không có Job Card hợp lệ để chụp chi tiết runtime; các màn thao tác task/notes được kiểm bằng unit/mock, không phải nghiệm thu runtime thật.
- **Kiểm chứng dev proxy E (HTTP):** gọi `localhost:5174/api/staff-workshop/job-cards/technician-tasks?includeFinished=true&size=200` với header `X-Staff-Dev-User: tech.staff01` trả `[]` (Basic `tech.staff01:password`); không có header/`foreman.qc` trả 70 task toàn xưởng (fallback `advisor:password`/`foreman.qc`). Đây chỉ là runtime local dev, không đại diện JWT/Gateway/Identity production.
- **Giới hạn:** không chạy BE Maven/test, không chạy JAR/DB/migration, không smoke HTTP/Sales sync/pre-delivery/runtime thật; kết quả trên chỉ là static + unit/mock (Vitest jsdom) và runtime local headless với dữ liệu seed hạn chế. **Không commit/push.**
- **Lượt song song:** `npm test -- --run` có 1 lỗi timeout ở `features/parts/__tests__/qa-fixes.test.tsx` (không liên quan thay đổi đợt này); chạy riêng file đó **11/11 PASS**, chạy tuần tự toàn bộ PASS như trên.
- **Targeted đã chạy trong đợt:** `packages/api-client/src/staff-workshop.test.ts` 14/14; `InspectionFlowCard.test.tsx` 15/15; `SalesDeliverySyncPage.test.tsx` 4/4; `PreDeliveryAccessoriesPage.test.tsx` 4/4; `TasksPage.test.tsx` 4/4; `JobCardDetailPage.dispatch.test.tsx` 6/6; `TestDriveManagerDashboard.test.tsx` 2/2.
- **Build:** `npm run build` FAIL ở `vite:esbuild-transpile Access is denied` khi build `customer-portal` trên Windows; `tsc --noEmit` đã PASS trước bước vite. Chưa có bundle production mới để smoke.
- **Giới hạn:** không chạy BE Maven/test, không chạy JAR/DB/migration, không smoke HTTP/Sales sync/pre-delivery trên runtime thật; kết quả trên chỉ là static + unit/mock (Vitest jsdom). **Không commit/push.**
