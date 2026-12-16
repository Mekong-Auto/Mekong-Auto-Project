# Việc cần làm tiếp theo — FE Staff Portal & phối hợp BE (16/12/2026)

- **Bối cảnh:** sau rà soát BE–FE ngày 16/12, FE đã nối phần lớn API structured BE (reception prediag/inspection-selection, inspection report, task status/checkout, invoice...) nhưng còn lỗi luồng `checkout INSPECTION_ONLY` và vài lệch ưu tiên dữ liệu/phân quyền ở FE; BE còn các gap được tổng hợp trong `BE_TODO_WORKSHOP_2026-12-16.md`.
- **Phạm vi đợt tiếp theo:** chỉ sửa FE (`frontend/`), **không sửa `workshop-service`, database, migration hoặc cấu hình backend**; không commit/push khi chưa được giao riêng. Các việc phụ thuộc BE chỉ thực hiện sau khi BE xong/chốt contract.
- **Mã tham chiếu BE:** `BE-16-xx` nằm trong `BE_TODO_WORKSHOP_2026-12-16.md` (bản chốt lại theo HEAD `94df5de` ngày 16/12; đã bỏ mục catalog/quote cũ, các mục từ 12 trở đi được đánh số lại). Mã FE `FE-16-xx` dùng trong file này.

## 1. P0 — Sửa FE ngay (không cần chờ BE)

### FE-16-01 [P0] — Chuyển Job Card sang `INSPECTING` trước khi hoàn tất task `DIAGNOSIS`/checkout
- **Vấn đề:** BE tạo Job Card từ reception ở `INTAKE`; `checkout` nhánh `INSPECTION_ONLY` yêu cầu card đang `INSPECTING` (`JobCardService.java:2052`), còn `JobTaskService.updateStatus` tự đẩy card `INTAKE → IN_PROGRESS → QC_PENDING` qua `advanceStatusFromTaskProgress` (`JobCardService.java:1600`). FE `completeInspection` hiện chuyển task `DIAGNOSIS` rồi gọi `checkoutStaffJobCard` (`frontend/apps/staff-portal/src/pages/service/JobCardDetailPage.tsx:899-923`) → nguy cơ `409 JOB_CARD_INVALID_STATE`.
- **Cần làm:**
  - Trong `completeInspection`, trước vòng lặp cập nhật task: nếu `jobQuery.data?.status === 'INTAKE'` gọi `updateStaffJobCardStatus(id, 'INSPECTING')`, cập nhật cache `['staff-job-card', id]` (và invalidate nếu cần) trước khi chuyển task `DIAGNOSIS` `IN_PROGRESS → FINISHED` rồi `checkoutStaffJobCard(id)`.
  - Chỉ gọi khi `editable`/role được phép (hiện `canRecordInspection` đã giới hạn `SERVICE_ADVISOR/FOREMAN_QC`, khớp quyền PATCH status BE).
  - Cập nhật comment lỗi thời “bước kiểm tra ảo khi BE chưa có INSPECTING” ở `frontend/apps/staff-portal/src/features/service/workflow/reception-flow.ts:15,499`.
  - Bổ sung/ cập nhật test `JobCardDetailPage` (hoặc test hiện có): mock `updateStaffJobCardStatus` và kiểm thứ tự gọi `PATCH status=INSPECTING` → `updateStaffJobTaskStatus` → `checkoutStaffJobCard`; kiểm trường hợp card đã `INSPECTING` thì không gọi lại status.
  - Lưu ý BE-16-10: nếu BE bổ sung auto-transition/endpoint mới, cập nhật FE theo contract cuối.

### FE-16-02 [P0] — Sync xóa trắng chẩn đoán sơ bộ lên BE
- **Vấn đề:** `ReceptionPage.syncReceptionDraftsToBe` chỉ gọi `PATCH /receptions/{id}/preliminary-diagnosis` khi `(symptoms || findings || checks.length > 0)` (`frontend/apps/staff-portal/src/pages/service/ReceptionPage.tsx:1199-1238`); khi người dùng xóa hết, BE vẫn giữ giá trị cũ. BE `updatePreliminaryDiagnosis` đã cho phép payload rỗng để clear.
- **Cần làm:**
  - Nếu `diagnosisChanged` (kể cả khi cả 3 rỗng) thì gửi `updateStaffReceptionPreliminaryDiagnosis(receptionId, { symptoms, findings, checks })` với chuỗi rỗng/`checks: []` (không dùng spread bỏ field rỗng nữa) và `applyReception(next)`.
  - Chỉ sync khi reception `CHECKING|WAITING` như hiện tại; không ghi đè khi reception đã `RECEIVED`.
  - Bổ sung test `ReceptionPage`: xóa hết symptoms/findings/checks rồi nhận xe vẫn gọi PATCH với giá trị rỗng/`[]`.
- **Phần gói kiểm tra:** chưa sửa được cho tới khi BE-16-02 chốt (BE đang `@NotBlank inspectionPackageCode`). Tạm thời nếu UI cho bỏ chọn gói, cần cảnh báo/không giả định đã xóa trên BE; sau khi BE xong mới gửi PATCH xóa (`inspectionPackageCode` rỗng + `systemCodes: []` hoặc `DELETE`) và thêm test.

## 2. P1 — Sửa FE ngay (không cần chờ BE)

### FE-16-03 [P1] — Đảo ưu tiên dữ liệu BE trước marker cũ
- **Hệ thống kiểm tra:** `JobCardDetailPage.tsx:1140-1149` đang `flowMeta.inspectionSystems ?? receptionDetail?.inspectionSystemCodes ?? inspectionFromNote.systems` — marker cũ thắng reception BE mới, lệch với nhóm BE tạo report. Đổi thứ tự: `job.inspectionSystemCodes` (khi BE-16-05 có) → `receptionDetail?.inspectionSystemCodes` → `flowMeta.inspectionSystems` → note.
- **Chẩn đoán sơ bộ:** `reconstructHandoverSheet`/drawer đang fallback `reception.preliminary... || marker`; nếu BE đã có dữ liệu structured (kể cả đã xóa rỗng) không được để marker cũ làm sống lại. Quy tắc đề xuất: nếu reception có `inspectionPackageCode` hoặc có bất kỳ field prediag structured nào được set → dùng BE; chỉ fallback marker/note cho reception legacy hoàn toàn chưa có field structured.
- **Nghiệm thu báo cáo:** `InspectionFlowCard.tsx:256-258` đang `foremanAccepted = meta.foremanAccepted || reportAccepted`; khi `report` tồn tại phải ưu tiên `reportAccepted` (và `report.foremanAcceptedAt`), chỉ fallback `meta.foremanAccepted` khi không có report (dữ liệu cũ).
- **Cần làm:** sửa logic, thêm test đơn vị cho thứ tự ưu tiên (marker cũ có systems khác reception → reception thắng; marker cũ có `foremanAccepted:true` nhưng report chưa accepted → chưa accepted).

### FE-16-04 [P1] — Gate nút “Nghiệm thu kết quả” và điều kiện đủ hạng mục
- **Role:** BE `foremanAccept` chỉ cho `FOREMAN_QC/ADMIN/SYSTEM_ADMIN/GENERAL_MANAGER/MANAGER/GM`, không cho `SERVICE_ADVISOR` (`InspectionReportService.java:216-218`). Hiện FE bật nút cho cả advisor (`InspectionFlowCard.tsx:938`, `JobCardDetailPage.tsx:198`) → advisor bấm bị 403.
- **Cần làm:**
  - Truyền quyền vào `InspectionFlowCard` (hoặc tính từ `useAuth`/props): ẩn/disable nút “Nghiệm thu kết quả” với role không được phép; ưu tiên dùng cờ quyền BE trả trong report DTO (BE-16-03), nếu chưa có cờ thì gate tạm theo role `FOREMAN_QC`/`ADMIN`/`SYSTEM_ADMIN`/`GENERAL_MANAGER`/`MANAGER`/`GM` (bỏ `SERVICE_ADVISOR`).
  - Không chỉ dựa `resultsSaved` (`progress.checked > 0`): nếu còn hạng mục `NOT_CHECKED` (hoặc chưa lưu) thì disable nút/nêu rõ lý do để tránh BE trả `409 INSPECTION_REPORT_INCOMPLETE`; hiển thị thông báo khi click bị chặn (nếu vẫn cho click để test lỗi BE thì giữ nhưng nên disable).
  - Cập nhật test `InspectionFlowCard.test.tsx`: advisor không thấy nút nghiệm thu; thiếu item chưa check thì nút disable; foreman đủ item thì gọi `foremanAcceptStaffInspectionReport`.

### FE-16-05 [P1] — Dọn ghi marker trùng lặp & phủ nhận dữ liệu cũ (chuẩn bị bỏ marker)
- **Hiện trạng:** `patchFlowMeta`/`completeInspectionMutation` vẫn ghi `inspectionPackage/inspectionSystems/inspectionFee/resolution/foremanAccepted/repairChoices/...` vào marker `[WORKSHOP-FLOW]` song song BE; khi BE đã có field thật (resolution, inspectionPackageCode, promisedAt, inspectionFeePayable, report accepted), việc ghi trùng dễ gây lệch và log diff rác (BE-16-13).
- **Cần làm (không chờ BE):**
  - Với các field BE đã có (`resolution`, `inspectionPackageCode`, `promisedAt`, `inspectionFeePayable`): không ghi lại vào marker khi đã gửi BE thành công; hoặc khi đọc/normalize bỏ các key đã có nguồn BE để tránh stale.
  - Khi `onPatchMeta` cập nhật `resolution`/`inspectionFee` lên BE thành công, không dựa vào marker cho `effectiveResolution`/fee; giữ fallback chỉ cho Job Card legacy không có field BE.
  - Chưa bỏ hẳn `[WORKSHOP-FLOW]` cho các phần BE chưa có (`repairChoices`, `workAuth`, `feeOverrideReason`, `deferredRepair`, `prediag` hoàn toàn chưa sync) — chờ BE-16-07/09/17.
  - Thêm test cho precedence và đảm bảo không gửi lại marker không cần thiết.

### FE-16-06 [P1] — Ổn định test và bổ sung regression test cho luồng kiểm tra/tiếp nhận
- **Flake hiện có:** `frontend/apps/staff-portal/src/pages/sales/TestDriveManagerDashboard.test.tsx` dùng `new Date()` + fixture `now + 60 phút` nên fail khi chạy gần nửa đêm (`Lịch hôm nay` expected 1 received 0). Sửa bằng `vi.useFakeTimers(); vi.setSystemTime(new Date('2026-12-16T09:00:00+07:00'))` hoặc tính ngày local cố định; đảm bảo cleanup `vi.useRealTimers()`.
- **Test cần bổ sung/sửa cùng các mục trên:**
  - `JobCardDetailPage` completeInspection: order `INSPECTING` → task status → checkout; trường hợp đã `INSPECTING`; lỗi BE hiển thị đúng.
  - `ReceptionPage`: sync prediag khi xóa rỗng; khi reception đã `RECEIVED` không gọi PATCH; gói `ALL` gửi đủ groups.
  - `InspectionFlowCard`: role gate nghiệm thu; ưu tiên report acceptance; disable nghiệm thu khi còn `NOT_CHECKED`; lưu item gọi PATCH từng item thay đổi.
  - Các test hiện có liên quan `JobCardDetailPage.dispatch.test.tsx`, `KanbanPage` test nếu đổi precedence.

## 3. P1/P2 — Việc FE làm sau khi BE hoàn tất (bảng phụ thuộc)

| Việc FE | Mã BE chờ | Hiện trạng FE / việc cần làm |
|---|---|---|
| Bỏ N+1 gọi `GET /receptions/{id}` để lấy systems; dùng `job.inspectionSystemCodes` | BE-16-05 | `JobCardDetailPage`/`KanbanPage` bỏ query reception khi field có sẵn; receipt/select ưu tiên field Job Card |
| Bỏ join `listStaffJobCards(size=200)` ở TasksPage; dùng field task DTO | BE-16-06 | Hiển thị `vehicleModel/licensePlate/vin/jobCardNumber` trực tiếp; bỏ map 200 dòng, bỏ fallback “Xe” |
| Bỏ marker cho đề xuất sửa/lựa chọn khách/phát sinh/override phí/workAuth/PDF; dùng report API mới | BE-16-07 | Sửa `InspectionFlowCard`, `job-card-change-log`/Handover; dùng `generate-repair-tasks` payload mới nếu BE chốt thay `POST /tasks` lặp |
| Đổi gói atomic bằng endpoint BE thay vì hủy/tạo task + marker | BE-16-08 | `JobCardDetailPage.changeInspectionPackageMutation` gọi 1 endpoint; xóa workaround marker; cập nhật test |
| Đồng bộ report ↔ task/checkout theo contract mới | BE-16-04, BE-16-10 | Nếu BE auto sync/đặt checkout đọc report: bỏ ghi notes task `DIAGNOSIS` trùng (MY-FE-16) và bỏ vòng tự chuyển task nếu BE làm thay; nếu giữ, giữ nguyên và ghi chú; cập nhật thứ tự PATCH `INSPECTING` theo contract chốt |
| Thanh toán Finance thật + phiếu bàn giao | BE-16-09 | `HandoverPage` bỏ nút mô phỏng thu tiền, đọc trạng thái thanh toán/phiếu bàn giao từ BE (MY-FE-06/11); giữ invoice GET hiện có |
| Ẩn quotation `DRAFT` với khách hàng ở server | BE-16-11 | `QuotationsPage` bỏ lọc `DRAFT` client (theo `canQuote`) sau khi BE lọc ở cả `getByJobCard`/`getById`; staff vẫn xem theo quyền |
| Phân trang/lọc/meta server cho các danh sách | BE-16-12 | Chuyển `QuotationsPage`, `AppointmentsPage`, `WarrantyClaimsPage`, `RecallCampaignsPage`, `MaintenancePage`, parts tabs sang server page/filter khi API sẵn sàng (MY-FE-05/10/16/17) |
| Change log/reception history thân thiện | BE-16-13 | Rút gọn `job-card-change-log.ts` map tạm, bỏ tách marker `[WORKSHOP-FLOW]` khỏi diff sau khi BE xử lý (MY-FE-18) |
| Drawer khoang/Kanban chi tiết + workload/KTV, roster, thao tác nhanh | BE-16-14 | Dùng API chi tiết khoang/phiên chiếm/lịch sử phân công/workload/roster; bỏ tính từ list client + localStorage roster; thêm nút gỡ/đổi phân công khi BE có (MY-FE-13) |
| Gửi triệu hồi/nhắc bảo dưỡng thật | BE-16-15 | `RecallCampaignsPage`/`MaintenancePage` gọi API gửi, hiển thị trạng thái SENT/FAILED thay vì chỉ đánh dấu (MY-FE-07) |
| Warranty claim legacy `PAID`/state machine | BE-16-16 | Cập nhật state mapping/nhãn UI theo contract chốt; bỏ thông báo tạm khi BE xử lý seed legacy |
| Ủy quyền phát sinh/deferred/override phí/hoàn phí | BE-16-17 | Chỉ nối API mới nếu BE chốt thuộc phase hiện tại; nếu out-of-scope thì tiếp tục giữ marker/fallback, không tự bỏ trước contract |
| Preview phí kiểm tra | Không chờ BE | Catalog/quote hiện tại đã đủ breakdown `base/extra/discount/payable`; công thức preview local ở FE chỉ là tối ưu UI, có thể chuyển sang gọi `POST /inspection-packages/{code}/quote` nhưng không phải gap BE |
| Các mục còn lại trong `MY_TO_DO.md` | Rà theo BE-16-12..17 | Chỉ làm khi BE xác nhận API/contract tương ứng; giữ fallback dữ liệu cũ đến khi có bằng chứng BE hoàn tất, không dùng lại backlog cũ/§5 của bản tài liệu trước đã bỏ |

## 4. Việc cần chốt/quyết định trước khi code tiếp

1. **Sản phẩm/quyền KTV:** có mở cho `TECHNICIAN` ghi kết quả kiểm tra và tạo task phát hiện trên UI không? Nếu có, chờ BE-16-03 (và cập nhật `canRecordInspection`, nút tạo task); nếu không, giữ UI hiện tại và ghi rõ trong hợp đồng.
2. **Xóa gói kiểm tra:** chọn `PATCH` cho phép rỗng hay `DELETE` (BE-16-02) — ảnh hưởng trực tiếp FE-16-02 phần gói.
3. **Nguồn kết quả kiểm tra:** chọn report-driven/atomic submit (BE-16-04 A/B) để biết FE có tiếp tục ghi task notes hay không.
4. **Phạm vi vai trò nghiệm thu:** chốt `SERVICE_ADVISOR` có được nghiệm thu hay không (BE-16-03); nếu không, FE gate nút.
5. **Finance owner:** ai làm adapter/endpoint xác nhận thanh toán và thời điểm bàn giao? FE giữ mô phỏng đến khi contract có.
6. **Hợp đồng lỗi/enum:** thống nhất `code` lỗi mới (mục 6 file BE) để `workshop-errors.ts` map thông báo tiếng Việt.

## 5. Kế hoạch kiểm thử & nghiệm thu tiếp theo

- **Sau mỗi cụm sửa FE:**
  1. `cd frontend && npm run type-check`
  2. Chạy targeted Vitest cho các file đã sửa: `InspectionFlowCard.test.tsx`, `reception-flow.test.ts`, `TasksPage.test.tsx`, test `JobCardDetailPage*`, `TestDriveManagerDashboard.test.tsx`.
  3. `npm test -- --run` toàn workspace, mục tiêu không còn fail lẻ (hiện 300/301 do flake giờ).
  4. `npm run build` các workspace liên quan nếu môi trường cho phép (lưu ý lỗi `vite:esbuild-transpile Access is denied` trên Windows từng gặp, ghi rõ nếu tái hiện).
- **Runtime smoke khi có lệnh chạy JAR/DB riêng (người dùng/người được giao chạy):**
  1. Tạo reception có gói kiểm tra (chọn hệ thống) → nhận xe/bàn giao tạo Job Card `INTAKE`.
  2. Mở Job Card, lưu kết quả kiểm tra (report item PATCH), quản đốc nghiệm thu (`foreman-accept`), bấm “Chốt chỉ kiểm tra” → xác nhận card chuyển `INSPECTING` trước task, `checkout` trả thành công, trạng thái `INSPECTION_COMPLETED`, phí thu được ghi nhận.
  3. Kiểm tra case xóa trắng prediag trước khi nhận xe; kiểm tra role advisor không bấm được nghiệm thu; kiểm tra card có 2 hệ thống/nhiều nhóm hiển thị đúng nhóm từ reception.
  4. Kiểm tra đổi gói (sau BE-16-08/16-01) và checkout không còn 409 do task `CANCELLED`.
  5. Ghi lại log/curl, hash JAR (nếu có), kết quả trước/sau; không coi unit/mock là nghiệm thu runtime.
- **Cập nhật tài liệu khi hoàn thành:** cập nhật trạng thái vào `MY_TO_DO.md` (mục 5) và ghi chú kết quả vào file việc tiếp theo mới nếu phát sinh; **không sửa `WORKSHOP_BE_NOTES_FE_SYNC_2026-12-15.md` cũ** theo quy ước ghi chú theo đợt; không commit/push nếu chưa được giao.

## 6. Thứ tự thực hiện đề xuất

1. **Đợt A (ngay, FE thuần):** FE-16-01 → FE-16-02 → FE-16-03 → FE-16-04 → FE-16-05 → FE-16-06; chạy type-check + targeted tests + full test; báo cáo bằng chứng.
2. **Đợt B (sau khi BE xong các mục P0/P1):** nối theo bảng §3 ưu tiên BE-16-05/06 (bỏ N+1), BE-16-04/10 (thống nhất report/task/INSPECTING), BE-16-08 (đổi gói), BE-16-02 (xóa gói), BE-16-11 (ẩn DRAFT), BE-16-07 (báo cáo đầy đủ), BE-16-09 (Finance).
3. **Đợt C:** các API danh sách/audit/kanban/notifications/warranty/authorization (BE-16-12..17) và dọn workaround còn lại; nghiệm thu runtime đầy đủ.
