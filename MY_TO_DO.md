# MY_TO_DO — Việc FE cần làm với các phần BE đã có (15/12/2026)

- Phạm vi: chỉ FE `frontend/` (staff-portal + api-client); **không sửa backend/DB/migration**. Các việc BE phải làm hoặc xác nhận nằm trong `WORKSHOP_BE_NOTES_FE_SYNC_2026-12-15.md` (§2–§7, checklist tổng hợp ở §7).
- Nguyên tắc: BE đã có API/field thì FE ưu tiên nối vào và bỏ phần tự xử lý ở client (marker, dữ liệu tĩnh, client-side pagination); khi BE còn thiếu mới giữ workaround tạm và chờ BE.
- Trạng thái hiện tại: đã hoàn tất một phần trong đợt đồng bộ FE–BE ngày 16/12 (xem mục 5); các mục chưa xong vẫn giữ làm nợ kỹ thuật chờ BE.

## 1. Ưu tiên cao — FE đang dùng sai/thiếu API BE đã có

### MY-FE-01 — Chuyển Job Cards sang phân trang/lọc BE (BE đã có)
- **BE đã có:** `GET /api/v1/services/job-cards` nhận `page` (0-based, mặc định 0), `size` (mặc định 50, tối đa 100), `status`, `fromDate`, `toDate`, `vin`, `includeHistorical`; trả danh sách trang + header `X-Total-Count`, `X-Page`, `X-Page-Size`, `X-Total-Pages`. FE đã có `listStaffJobCardsPage` đọc các header này (`frontend/packages/api-client/src/staff-workshop.ts`).
- **Hiện trạng FE:** `frontend/apps/staff-portal/src/pages/service/JobCardsPage.tsx` gọi `listStaffJobCards()` không tham số → chỉ nhận tối đa 50 dòng đầu theo mặc định BE, sau đó lọc/sắp xếp/chia trang client. `QuotationsPage.tsx` và `HandoverPage.tsx` cũng gọi `listStaffJobCards()` không tham số.
- **Cần làm:** dùng `listStaffJobCardsPage({ page: 0, size, status, fromDate, toDate, vin, includeHistorical, ... })`, đẩy filter lên query; `PaginationBar` dùng server page thay `useClientPagination`. Đề nghị BE bổ sung `keyword/serviceType/advisorId` (đã ghi BE note §5) nếu muốn giữ đủ bộ lọc hiện tại.
- **Kiểm thử:** >50 Job Card vẫn xem được trang 2; lọc trạng thái/ngày/VIN trả đúng tổng; không gọi `GET /vehicles/{vin}` cho từng dòng sau khi BE enrich DTO.

### MY-FE-02 — Dùng Inspection Catalog + Quote API thay catalog tĩnh trong FE (BE đã có)
- **BE đã có:** `GET /api/v1/services/inspection-packages`, `GET /api/v1/services/inspection-groups`, `POST /api/v1/services/inspection-packages/{code}/quote` (`InspectionCatalogController`).
- **Hiện trạng FE:** `frontend/apps/staff-portal/src/features/service/workflow/inspection.ts` hard-code `INSPECTION_PACKAGES` (gói, hệ thống, phí, giảm giá) và parse/ghi token `[KIỂM TRA:...]`, `[HỆ THỐNG:...]` trong note.
- **Cần làm:** đọc danh mục gói/hệ thống từ BE, gọi quote API khi chọn gói/số hệ thống; bỏ bảng giá tĩnh; gửi mã gói/hệ thống qua field/param BE (chờ BE xác nhận route công khai/quyền — BE-P3-01 — và field structured theo BE-WS-36/37).
- **Trạng thái 16/12:** phần lớn đã làm — catalog gói/nhóm lấy từ API (`useInspectionCatalog`), tiền tố `[KIỂM TRA:...]`/`[HỆ THỐNG:...]` đã bỏ khỏi ghi mới, reception lưu `inspectionPackageCode`/`inspectionSystemCodes` qua PATCH; chọn gói ở tiếp nhận ghi BE. Còn tồn: preview phí cục bộ trong `InspectionFlowCard`/form vì catalog chưa trả tier/deepScan/discount amount và endpoint quote còn cứng (FE→BE-46); đổi gói giữa luồng vẫn là workaround marker (xem MY-FE-15).

### MY-FE-03 — Nối Inspection Report API thay marker/ghi chú task (BE đã có một phần)
- **BE đã có:** `GET/POST /api/v1/services/job-cards/{id}/inspection-reports`, `PATCH .../{reportId}/items/{itemId}`, `PATCH .../{reportId}/foreman-accept`, `POST .../{reportId}/generate-repair-tasks` (`InspectionReportController`).
- **Hiện trạng FE:** `InspectionFlowCard.tsx`, `reception-flow.ts` vẫn lưu kết quả kiểm tra, nghiệm thu quản đốc, quyết định khách trong marker `[WORKSHOP-FLOW]` và ghi chú task `DIAGNOSIS`; tự tạo task sửa bằng `createStaffJobTask`.
- **Trạng thái 16/12 (một phần):** `InspectionFlowCard` đã đọc báo cáo BE (`GET /job-cards/{id}/inspection-reports`), ghi kết quả từng mục bằng PATCH report item, nghiệm thu quản đốc bằng PATCH `foreman-accept` (dữ liệu cũ fallback marker); tạo hạng mục sửa gửi `reportItemId` + `approvalOrigin=INSPECTION_FINDING`, phát sinh ngoài báo cáo dùng `ADVISOR_ADDED`/`EXTRA_WORK`. Vẫn còn: marker giữ lựa chọn khách, đề xuất giờ/đơn giá, phí thu thực tế/lý do override, xin ý khách; không dùng `generate-repair-tasks` vì BE tạo mọi việc `NEEDS_WORK` với giờ/đơn giá 0 và bỏ qua lựa chọn khách; task `DIAGNOSIS` vẫn được ghi chú kết quả trùng vì checkout BE yêu cầu task `FINISHED` có ghi chú (xem note §16 FE→BE-49..53). Chờ BE thống nhất report/task rồi mới bỏ hẳn marker.

### MY-FE-04 — Dùng field/API preliminary diagnosis & inspection selection của Reception (BE đã có)
- **BE đã có:** `ReceptionResponseDTO` trả `preliminarySymptoms`, `preliminaryFindings`, `preliminaryChecks`, `diagnosedBy`, `diagnosedAt`, `inspectionPackageCode`, `inspectionSystemCodes`; các endpoint `PATCH /api/v1/services/receptions/{id}/preliminary-diagnosis`, `PATCH .../{id}/inspection-selection`, `PATCH .../{id}/items/{itemId}/approval`, `PATCH .../{id}/items/{itemId}/diagnosis`.
- **Hiện trạng FE:** type `StaffReception` (`frontend/packages/api-client/src/staff-workshop.ts`) chưa khai báo các field trên; `ReceptionPage.tsx` vẫn ghi chẩn đoán sơ bộ/gói vào marker `[WORKSHOP-FLOW]` và đọc lại từ note.
- **Trạng thái 16/12:** đã làm — `ReceptionPage` gọi `PATCH /receptions/{id}/preliminary-diagnosis` và `PATCH /receptions/{id}/inspection-selection` trước khi nhận xe (chỉ khi phiếu `CHECKING/WAITING`), đọc ưu tiên field cấu trúc của reception; marker chỉ còn fallback dữ liệu cũ. `JobCardDetailPage`/`KanbanPage` đọc `inspectionPackageCode` từ Job Card/reception trước marker. Lưu ý BE: PATCH selection xóa trắng danh sách hệ thống có thể bị từ chối nếu FE không gửi khi rỗng (cần rà thêm khi có UI bỏ chọn hết). Việc duyệt hạng mục tại quầy (`.../items/{itemId}/approval`) vẫn là của customer-portal (BE-WS-11).

## 2. Ưu tiên trung bình — dùng tiếp API BE đã có khi bổ sung contract

### MY-FE-05 — Quotations dùng filter BE thay lọc client
- **BE đã có:** `GET /api/v1/services/quotations` nhận `status`, `jobCardId`, `vin`, `from`, `to`.
- **Hiện trạng FE:** `QuotationsPage.tsx` gọi `listAllStaffQuotations()` không params, tự sort/lọc trạng thái/ngày/từ khóa và chia trang client; tự lọc `DRAFT` theo `canQuote`.
- **Cần làm:** truyền filter lên BE; chờ BE thêm `page/size` + meta (BE note §5) và chốt quyền thấy `DRAFT` phía server.

### MY-FE-06 — Handover: bỏ mô phỏng thu tiền và đọc lại hóa đơn
- **Hiện trạng FE:** `HandoverPage.tsx` có nút “Ghi nhận đã thu tiền (mô phỏng)” chỉ lưu state phiên; sau reload/deep-link không có hóa đơn để hiển thị.
- **Cần làm:** khi BE/Finance có API xác nhận thanh toán thật và `GET /job-cards/{id}/invoice` (hoặc snapshot trong `JobCardResponse`), bỏ state mô phỏng, đọc trạng thái thanh toán + hóa đơn từ BE. Phụ thuộc BE-WS-34/§2 P1.

### MY-FE-07 — Recall invite / Maintenance reminder dùng API gửi thật
- **Hiện trạng FE:** `RecallCampaignsPage.tsx` gọi `inviteStaffRecallVins` nhưng BE chỉ đánh dấu invited, UI ghi rõ chưa gửi email/SMS; `MaintenancePage.tsx` chưa có nút gửi nhắc.
- **Cần làm:** khi BE có API gửi thông báo/đánh dấu `remindedAt` (BE-P3-15 và recall delivery), nối nút gửi, hiển thị trạng thái đã gửi/thất bại theo response.

### MY-FE-08 — Lịch sử hạng mục KTV
- **Hiện trạng FE:** `TasksPage.tsx` tab “Hoàn thành” để trống có chủ đích vì `GET /job-cards/technician-tasks` chỉ trả task đang mở (`DISPATCHED/IN_PROGRESS/PAUSED`).
- **Trạng thái 16/12:** đã làm — `TasksPage` gửi `status=FINISHED` cho tab “Hoàn thành” và `includeFinished`/`includeHistorical` theo nhu cầu, dùng `job.vehicleModel` BE trả thay vì gọi `GET /vehicles/{vin}` từng dòng (bỏ N+1).

### MY-FE-09 — QC: bỏ PATCH status kép nếu BE tự chuyển trạng thái
- **Hiện trạng FE:** `QcPage.tsx` gọi tạo QC rồi `PATCH /job-cards/{id}/status?status=QC_PASSED` (2 request).
- **Cần làm:** khi BE chốt phương án tự chuyển `QC_PASSED` trong cùng transaction (§2 P0), bỏ request thứ hai và cập nhật test; nếu BE giữ 2 bước thì giữ nguyên.

### MY-FE-10 — Thay client-side pagination bằng server pagination
- **Hiện trạng FE:** `useClientPagination` đang dùng ở `AppointmentsPage`, `JobCardsPage`, `QuotationsPage`, `WarrantyClaimsPage`, `RecallCampaignsPage` (VIN), `MaintenancePage` (reminders + packages), `CustomerPartOrdersTab`, `BackordersTab`.
- **Cần làm:** khi BE bổ sung `page/size` + meta cho các API tương ứng (BE note §5), chuyển các màn sang gọi page server (giữ `PaginationBar` Đầu/Trước/Sau/Cuối, bỏ slice client). Trang `ReceptionPage` đã dùng phân trang BE 8 phiếu/trang — không cần chuyển (có thể thêm nút Đầu/Cuối nếu muốn đồng bộ UI).

### MY-FE-11 — Bỏ dựng phiếu bàn giao từ snapshot/marker
- **Hiện trạng FE:** `ReceptionPage.tsx` dựng `HandoverSheetData` từ reception + form + marker `[WORKSHOP-FLOW]` sau reload.
- **Trạng thái 16/12 (một phần):** `promisedAt` đã ghi/đọc qua field Job Card; `resolution` ghi qua PATCH Job Card khi đổi; phiếu bàn giao đọc `promisedAt`, `inspectionFeePayable` từ Job Card và chẩn đoán/gói từ reception trước marker. Vẫn dựng các phần còn lại (phí override/lý do, lựa chọn sửa, xin ý khách, ghi chú) từ marker vì BE chưa có `GET /job-cards/{id}/handover-sheet` và field tương ứng (BE-WS-21).

### MY-FE-12 — Dùng `billingMode`/chính sách BE làm nguồn chính
- **Hiện trạng FE:** `HandoverPage.tsx`, `JobCardDetailPage.tsx` dùng helper `warranty-recall.ts` tự suy nguồn trả/nhánh bảo hành-triệu hồi từ task và marker.
- **Cần làm:** khi BE trả đủ `billingMode`, `billingParty`, policy summary/claim/campaign trong DTO (BE-WS-31/32/33/35), hiển thị trực tiếp các field này; giữ helper chỉ làm fallback/kiểm tra trước khi submit.

### MY-FE-13 — Kanban dùng workload/capacity API của BE
- **Hiện trạng FE:** `KanbanPage.tsx` tự tính số task, tổng giờ công, cảnh báo vượt ca 8 giờ từ task đang mở; đếm khoang/KTV bận và việc gấp từ list tải sẵn.
- **Cần làm:** khi BE bổ sung workload/capacity API (BE-P3-17, BE note §7 FE→BE-13), hiển thị trực tiếp quỹ giờ/ca/công suất và summary từ BE; bỏ công thức tạm.

### MY-FE-14 — Lịch hẹn dùng slot/khung giờ từ BE
- **Hiện trạng FE:** `AppointmentsPage.tsx` map `slots` của `checkDayAvailability` vào `TIME_SLOTS` hard-code 08:00–18:00 bước 30 phút (`packages/ui/src/form.tsx`), bỏ sót slot ngoài khung.
- **Cần làm:** khi BE trả danh sách slot/khung giờ đầy đủ theo ngày/ca (FE→BE-12), render trực tiếp response và bỏ bảng `TIME_SLOTS` cố định ở form đặt lịch.

### MY-FE-15 — Bỏ trạng thái `INSPECTION_COMPLETED` giả và đổi gói kiểm tra thủ công
- **Hiện trạng FE:** `JobCardDetailPage.tsx` thử `PATCH status=INSPECTION_COMPLETED` rồi fallback giữ quyết định trong marker; đổi gói tại quầy FE tự kiểm tra và hủy/tạo lại task `DIAGNOSIS`.
- **Trạng thái 16/12 (một phần):** `completeInspection` bỏ việc PATCH `INSPECTION_COMPLETED` trực tiếp; FE chuyển các task `DIAGNOSIS` về `IN_PROGRESS` → `FINISHED` rồi gọi `POST /job-cards/{id}/checkout`, để BE đặt trạng thái/fee collected. Đổi gói giữa luồng vẫn là workaround marker + hủy/tạo task `DIAGNOSIS` vì BE chưa có endpoint đổi gói atomic (FE→BE-10, BE-WS-20) và Job Card/report/fee snapshot vẫn theo gói cũ.

### MY-FE-16 — Bỏ tiền tố/tag chuỗi trong note task
- **Hiện trạng FE:** parse/ghi `[BẢO HÀNH]`, `[TRIỆU HỒI]`, `[KIỂM TRA:<group>]`, kết quả kiểm tra dạng chuỗi trong note task (`warranty-recall.ts`, `inspection.ts`, `InspectionFlowCard.tsx`).
- **Trạng thái 16/12 (một phần):** kết quả kiểm tra/nghiệm thu quản đốc đã đọc/ghi qua báo cáo BE thay vì chỉ marker; tiền tố `[NHÓM:...]`, `[KẾT QUẢ KIỂM TRA]` vẫn được giữ song song trong ghi chú task `DIAGNOSIS` vì checkout BE yêu cầu task `FINISHED` có ghi chú (FE→BE-51) và để tương thích dữ liệu cũ. Các marker khác (`[BẢO HÀNH]`, `[TRIỆU HỒI]`, `[KIỂM TRA:...]`) chờ field structured BE (FE→BE-06/07, BE-WS-18/19/20/31..35).

### MY-FE-17 — Bỏ tính summary/count và filter client khi BE có server filter/summary
- **Hiện trạng FE:** các màn danh sách (service + parts) tự đếm trạng thái, tổng pending, lọc keyword/ngày/trạng thái trên list tải sẵn.
- **Cần làm:** khi BE bổ sung `page/size` + filter + summary (FE→BE-01/02, BE note §5/§7), truyền filter lên query và hiển thị số liệu tổng từ response; không giữ bản sao công thức ở client.

### MY-FE-18 — Nhật ký thay đổi Job Card dùng DTO/field thân thiện từ BE
- **Hiện trạng FE:** `JobCardDetailPage.tsx` + `job-card-change-log.ts` đã map tạm `actionType`/`fieldName`/enum/actor, ẩn UUID kỹ thuật và tách marker `[WORKSHOP-FLOW]` khỏi `initial_symptoms`.
- **Cần làm:** khi BE trả DTO hiển thị/structured (`reasonCode`/`displayMessage`/`taskName`/`changedByName`/`changedByRole`, không ghi marker vào diff — BE note §9 FE→BE-22..25), chuyển sang đọc trực tiếp các field đó và rút gọn/ bỏ bảng map tạm; giữ fallback cho log cũ tới khi BE chuẩn hóa xong.

## 3. BE đã có và FE đang dùng rồi — không nằm trong TODO
- `GET /api/v1/services/receptions?page=&size=` (1-based): `ReceptionPage.tsx` đã phân trang server 8 phiếu/trang, có nút Trước/Sau (chưa có Đầu/Cuối — có thể bổ sung UI riêng).
- `GET /api/v1/services/job-cards/technician-tasks?page=&size=` + header phân trang: `TasksPage.tsx` đã dùng `listStaffTechnicianTasksPage`.
- `POST /api/v1/services/appointments/{id}/remind`: `AppointmentsPage.tsx` đã gọi `remindStaffAppointment`.
- `GET /api/v1/services/receptions/{id}/history`: `ReceptionPage.tsx` đã gọi `getStaffReceptionHistory`.
- `PATCH /api/v1/services/job-cards/{id}/dispatch`, `PATCH .../tasks/{taskId}/assignment`, `GET /technicians?jobCardId=`, `GET /service-bays?jobCardId=`: `JobCardDetailPage.tsx` đã nối (FE-WS-01/02).
- `PATCH /api/v1/services/receptions/{id}/items/{itemId}/approval`: customer-portal đã dùng; staff-portal chỉ hiển thị trạng thái chờ duyệt.

## 4. Ghi chú kiểm thử khi làm các mục trên

- Test hiện tại là Vitest mock API; khi nối BE thật cần smoke với runtime workshop-service/parts-service (hoặc ít nhất cập nhật mock contract + type-check + `npm test` từ `frontend`).
- Không đụng backend/DB/migration trong các đợt FE; nếu phát sinh thiếu field/API mới, ghi tiếp vào `WORKSHOP_BE_NOTES_FE_SYNC_2026-12-15.md` (mục 5/7) thay vì sửa backend.

## 5. Đợt đồng bộ FE–BE 16/12/2026 — trạng thái cập nhật

- **Đã xong (FE):** MY-FE-01 (server page Job Card/Handover), MY-FE-04 (reception prediag/inspection-selection PATCH), MY-FE-08 (lịch sử task KTV + `vehicleModel`), MY-FE-09 (bỏ PATCH QC_PASSED), MY-FE-14 (slot BE). MY-FE-02 gần xong (catalog API; còn preview phí cục bộ), MY-FE-03/11/15/16 đã nối BE một phần, giữ fallback cho dữ liệu cũ và phần BE chưa có (chi tiết ở từng mục).
- **Chưa làm / còn phụ thuộc BE:** MY-FE-05 (BE chưa phân trang quotations), MY-FE-06 (chưa có API xác nhận thanh toán Finance thật; màn bàn giao vẫn mô phỏng thu tiền), MY-FE-07 (BE chưa gửi thật invite/reminder), MY-FE-10/17 (chờ BE phân trang/filter/summary nhiều API), MY-FE-12/13/18 (chờ field DTO/workload/change-log chuẩn hóa).
- **Bằng chứng kiểm thử đợt này:** xem `WORKSHOP_BE_NOTES_FE_SYNC_2026-12-15.md` §16; không sửa `workshop-service`, DB/migration hay cấu hình backend; không commit/push.
