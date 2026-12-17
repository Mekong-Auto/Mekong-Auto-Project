# Việc FE Staff Portal & phối hợp BE — trạng thái sau cập nhật BE (17/12/2026)

- **Mốc đối chiếu:** nhánh `feature/sv07-staff-portal`, HEAD `75ea627` (merge `e8aaf6c`; BE commits `cc44bb9`, `b1cba17`, `e8aaf6c`). Working tree FE/tài liệu có thay đổi chưa commit; `backend/` và `Data Mekong-Auto/` không bị sửa.
- **Phạm vi đợt này:** chỉ sửa FE (`frontend/`) và cập nhật tài liệu; **không sửa `workshop-service`, database, migration hoặc cấu hình backend; không commit/push**.
- **Mã tham chiếu:** việc BE còn lại xem `BE_TODO_WORKSHOP_2026-12-16.md` (đã viết lại theo HEAD hiện tại, gồm các mã mới `BE-17-xx`).

## 1. Đã hoàn thành trong working tree hiện tại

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
| Build production trên Windows | Môi trường | `npm run build` lỗi `vite:esbuild-transpile ... Access is denied` ở `customer-portal` (lỗi đã biết trên Windows); type-check và Vitest đạt. |

## 3. Quyết định cần chốt trước khi làm tiếp

1. **KTV:** có mở ghi kết quả/tạo task phát hiện trên UI không (BE-16-03b)? Nếu không, giữ ẩn và ghi rõ hợp đồng.
2. **Nguồn kết quả kiểm tra legacy:** còn cần notes task `DIAGNOSIS` cho Job Card không gói/đang hiển thị không (BE-16-04b)?
3. **Pre-delivery:** chấp nhận tra cứu UUID tạm thời hay chờ BE-17-01 list/items rồi mới nghiệm thu màn xưởng?
4. **Finance/handover:** ai làm adapter/verifier và endpoint handover-sheet, thời điểm nào (BE-16-09)?
5. **Hợp đồng lỗi/enum mới:** tiếp tục đối chiếu `workshop-errors.ts` khi BE bổ sung mã lỗi cho BE-16-07/09/17.

## 4. Bằng chứng kiểm thử đợt này (local, không phải CI/deploy)

- **Type-check:** `cd frontend && npm run type-check` → PASS toàn bộ workspace (`tsc --noEmit`).
- **Vitest toàn bộ (tuần tự):** `npm test -- --run --maxWorkers=1` → **47/47 file, 313/313 test PASS**.
- **Lượt song song:** `npm test -- --run` có 1 lỗi timeout ở `features/parts/__tests__/qa-fixes.test.tsx` (không liên quan thay đổi đợt này); chạy riêng file đó **11/11 PASS**, chạy tuần tự toàn bộ PASS như trên.
- **Targeted đã chạy trong đợt:** `packages/api-client/src/staff-workshop.test.ts` 14/14; `InspectionFlowCard.test.tsx` 15/15; `SalesDeliverySyncPage.test.tsx` 4/4; `PreDeliveryAccessoriesPage.test.tsx` 4/4; `TasksPage.test.tsx` 4/4; `JobCardDetailPage.dispatch.test.tsx` 6/6; `TestDriveManagerDashboard.test.tsx` 2/2.
- **Build:** `npm run build` FAIL ở `vite:esbuild-transpile Access is denied` khi build `customer-portal` trên Windows; `tsc --noEmit` đã PASS trước bước vite. Chưa có bundle production mới để smoke.
- **Giới hạn:** không chạy BE Maven/test, không chạy JAR/DB/migration, không smoke HTTP/Sales sync/pre-delivery trên runtime thật; kết quả trên chỉ là static + unit/mock (Vitest jsdom). **Không commit/push.**
