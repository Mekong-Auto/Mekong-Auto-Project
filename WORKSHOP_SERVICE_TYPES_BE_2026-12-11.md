# Workshop — 4 loại dịch vụ: cách FE đang vận hành & yêu cầu BE (11/12/2026)

Tài liệu này mô tả **cùng một quy trình tiếp nhận → Job Card → thi công → quyết toán** nhưng khác nhau ở **cách xác định phạm vi, giá và người trả tiền** cho 4 loại dịch vụ. Mục đích để BE hiểu FE đang gửi gì, cần trả gì, và mục nào còn thiếu (đối chiếu mã `BE-WS-xx` trong `WORKSHOP_BE_TODO_CONSOLIDATED_2026-12-11.md`).

- Nhánh:`feature/sv07-staff-portal`. Đợt này **chỉ sửa FE + tài liệu**, không sửa backend.
- Không build/test/DB/runtime trong đợt này; FE mới chỉ chạy `npx tsc --noEmit` (exit 0). Các “nghiệm thu” là đề xuất.
- Nguồn code FE chính:
  - `frontend/apps/staff-portal/src/features/service/workflow/reception-flow.ts` — làn, bước, marker `[WORKSHOP-FLOW]`, cổng kiểm trước bàn giao.
  - `frontend/apps/staff-portal/src/features/service/workflow/inspection.ts` — gói kiểm tra, nhóm hệ thống, phí.
  - `frontend/apps/staff-portal/src/features/service/workflow/warranty-recall.ts` — chính sách bảo hành/triệu hồi.
  - `frontend/apps/staff-portal/src/pages/service/ReceptionPage.tsx`, `JobCardDetailPage.tsx`, `HandoverPage.tsx`, `RecallCampaignsPage.tsx`.
  - `frontend/apps/staff-portal/src/features/service/components/WarrantyRecallPanel.tsx`.

## 0. Bảng tổng hợp

| Loại dịch vụ | `service_type` / dấu hiệu | Ai xác định phạm vi | Có báo giá khách? | Ai trả tiền | Làn FE |
|---|---|---|---|---|---|
| Bảo dưỡng định kỳ | `PERIODIC_MAINTENANCE` + item `MAINTENANCE_PACKAGE` | Gói khách chọn khi đặt lịch | Chỉ phần **phát sinh ngoài gói** | Khách (phần ngoài gói) | `FAST_LANE` |
| Sửa chữa chung | `GENERAL_REPAIR` | KTV kiểm tra, cố vấn báo giá theo phát hiện | Có, duyệt từng mục | Khách | `INSPECT_FIRST` |
| Kiểm tra theo gói | Token gói kiểm tra trong `checkInNote` (không phải `service_type` riêng) | Gói kiểm tra + hệ thống khách chọn | Phí kiểm tra + phần sửa khách chọn | Khách | `INSPECT_FIRST` |
| Bảo hành / Triệu hồi | `WARRANTY_CLAIM` / `RECALL_SERVICE` | Chính sách theo VIN (chiến dịch triệu hồi, hạn bảo hành/km) | Chỉ phần **phát sinh khách tự trả** | Hãng/chính sách; khách chỉ trả phần ngoài | `VERIFY_FIRST` |

Điểm chung: mọi loại đều tạo **một Job Card** cho một VIN, có thể gồm nhiều `job_tasks`; khác nhau ở `approval_status`, nguồn giá và nguồn chi trả của từng task.

---

## 1. Bảo dưỡng định kỳ (`PERIODIC_MAINTENANCE`)

### 1.1 Luồng

1. Khách đặt lịch chọn gói bảo dưỡng → `Appointment` + item `MAINTENANCE_PACKAGE` (mã gói).
2. Cố vấn check-in, chốt tiếp nhận, ghi **phát sinh ngoài gói** (nếu có).
3. Bàn giao: Job Card sinh task từ reception.
   - Phần trong gói: coi như khách **đã duyệt phạm vi/giá** (không chờ duyệt lại).
   - Phần ngoài gói: `PENDING_APPROVAL`, khách duyệt theo báo giá.
4. Quản đốc phân công khoang/KTV → thi công → QC.
5. Quyết toán: hoá đơn gồm giá gói + phần phát sinh đã duyệt; thu tiền; bàn giao.

### 1.2 Dữ liệu FE gửi

- Marker `[WORKSHOP-FLOW]`: `packagePreapproved = true`, `packageName`, `packageExtras = <số dòng ngoài gói>`.
- Task trong gói hiện do BE sinh từ reception với `task_type = MAINTENANCE`, giờ/giá **đang là 0** nếu reception không truyền mã thao tác (xem BE-WS-28).

### 1.3 BE cần

- BE-WS-13: item/task trong gói `NOT_REQUIRED`, phần ngoài gói `PENDING_APPROVAL`; cho `INTAKE → CUSTOMER_APPROVED` khi không phát sinh.
- BE-WS-14: DTO Reception trả snapshot thao tác/giờ/giá của gói (FE đang ghép từ catalog theo model, dễ lệch).
- BE-WS-28: task từ `MAINTENANCE_PACKAGE`/`OPERATION` có `itemCode` phải lấy giờ công + đơn giá từ `service_operations`.
- BE-WS-27/29: duyệt báo giá → tự chuyển Job Card; duyệt item trên reception → đồng bộ `job_tasks`.

---

## 2. Sửa chữa chung (`GENERAL_REPAIR`)

### 2.1 Luồng

1. Khách mô tả triệu chứng, **chưa biết chính xác cần sửa gì**.
2. Cố vấn ghi **chẩn đoán sơ bộ tại quầy**: triệu chứng, hạng mục cần kiểm tra, đánh giá sơ bộ (bắt buộc trước khi bàn giao).
3. Bàn giao: Job Card có task `DIAGNOSIS` 0đ mang chỉ dẫn kiểm tra cho KTV.
4. KTV kiểm tra, ghi kết quả; cố vấn chuyển từng phát hiện thành task `REPAIR` `PENDING_APPROVAL` (`source_type = DIAGNOSIS_FINDING`).
5. Lập báo giá → khách duyệt từng mục → chỉ mục được duyệt mới thi công.
6. QC → quyết toán → bàn giao.

### 2.2 Dữ liệu FE gửi

- Marker: `prediagSymptoms`, `prediagFindings`, `prediagChecks[]`, `prediagAt`.
- Task `DIAGNOSIS` 0đ, `approval_status = NOT_REQUIRED`, note chứa hướng dẫn kiểm tra.
- `requestMode = INSPECT_THEN_REPAIR` (không có làn nhanh cho `GENERAL_REPAIR`).

### 2.3 BE cần

- BE-WS-08/09: cột chẩn đoán sơ bộ cấp phiếu; chặn bàn giao khi thiếu; tự tạo task `DIAGNOSIS`.
- BE-WS-10/11: sinh task từ kết quả kiểm tra, chống trùng; duyệt/từ chối từng mục; tổng báo giá chỉ gồm mục đã duyệt.
- BE-WS-12: không áp giá gói/phí kiểm tra cho nhánh sửa chữa chung.
- BE-WS-27/29/30: tự chuyển trạng thái khi duyệt/từ chối; đồng bộ duyệt item; giữ cả mô tả + ghi chú chẩn đoán.

---

## 3. Kiểm tra theo gói (gói kiểm tra)

FE coi đây là **biến thể của lịch hẹn**, không phải `service_type` riêng: token gói/hệ thống được ghi trong `checkInNote` khi đặt lịch (có thể đổi tại quầy). Vì vậy cùng một Job Card `GENERAL_REPAIR/PERIODIC_MAINTENANCE` có thể mang gói kiểm tra.

### 3.1 Luồng

1. Khách chọn gói kiểm tra + số nhóm hệ thống (tối thiểu theo gói, không trần).
2. Check-in: BE tạo item `CUSTOMER_INSPECTION` (phí kiểm tra) kèm token gói trong `checkInNote`.
3. Bàn giao: mỗi nhóm hệ thống sinh một task `DIAGNOSIS` (0đ), `NOT_REQUIRED`; khách **không phải duyệt lại** phần trong gói.
4. KTV ghi kết quả từng nhóm.
5. Khách chọn hướng:
   - **Chỉ kiểm tra**: thu phí kiểm tra, trả báo cáo, kết thúc bằng `INSPECTION_COMPLETED` (chưa có ở BE).
   - **Sửa chữa**: các phát hiện thành task `PENDING_APPROVAL`, báo giá và duyệt như sửa chữa chung; phí kiểm tra được miễn/giảm theo chính sách gói nếu khách sửa.
6. QC → quyết toán → bàn giao.

### 3.2 Dữ liệu FE gửi

- `inspectionPackage`, `inspectionSystems[]`, `inspectionFee`, `resolution` (`PENDING/INSPECTION_ONLY/REPAIR`), `repairChoices[]`, `workAuth[]`, `feeOverrideReason`.
- Phí và chính sách giảm hiện hard-code trong FE (`inspection.ts`).

### 3.3 BE cần

- BE-WS-16: bảng gói/nhóm/giá + API quote; chốt nguồn giá với `service_operations` mã `INSPECTION_FEE`.
- BE-WS-17: trạng thái `INSPECTING/INSPECTION_COMPLETED` + `resolution` trên Job Card.
- BE-WS-18: báo cáo kiểm tra có cấu trúc + nghiệm thu quản đốc + PDF.
- BE-WS-19: uỷ quyền phát sinh giữa chừng.
- BE-WS-20: hẹn sửa ngày khác, phát hiện ngoài phạm vi, override phí, đổi gói sau bàn giao.

---

## 4. Bảo hành / Triệu hồi (`WARRANTY_CLAIM` / `RECALL_SERVICE`)

Đây là loại **mới được dựng trong đợt 11/12** theo hướng “chính sách quyết định tiếp nhận”.

### 4.1 Hai chính sách

- **Triệu hồi:** BE có `recall_campaigns` + `recall_campaign_vins` (remedy `REPLACE_ALL / INSPECT_AND_REPLACE / SOFTWARE_UPDATE / INSPECT_ONLY`, `laborHours`, phụ tùng thu hồi). `GET /recalls/check-by-vin` cho biết VIN thuộc chiến dịch nào.
- **Bảo hành:** đọc từ hồ sơ xe (`warrantyEndDate`, `warrantyKmLimit`, `currentMileage`) và claim đang mở (`warranty_claims`). FE tính trạng thái `ACTIVE / EXPIRED / UNKNOWN`; chưa có API chính sách phía BE.

### 4.2 Luồng FE

1. Lịch hẹn `RECALL_SERVICE`/`WARRANTY_CLAIM` → check-in như bình thường.
2. Tại bước bàn giao, FE tra cứu:
   - chiến dịch triệu hồi chứa VIN (ưu tiên `ACTIVE`), và
   - chính sách bảo hành + claim mở của VIN.
3. Cố vấn chọn **nhánh chính sách**:
   - **Triệu hồi:** chọn chiến dịch → tạo task `RECALL` 0đ (giờ công theo chiến dịch, phụ tùng thu hồi trong note).
   - **Bảo hành:** xác nhận còn hạn → tái sử dụng claim mở hoặc tạo `warranty_claim` mới → tạo task `[BẢO HÀNH] …` 0đ.
4. Nếu có việc **khách tự trả ngoài chính sách**, bật `customerPayExtras`: phần này mới đi báo giá/duyệt/quyết toán như bình thường.
5. Marker lưu: `verifyBranch`, `recallCampaignId/Name/Remedy`, `warrantyClaimId`, `warrantyEndDate`, `verifiedAt`, `verifyNote`, `customerPayExtras`.
6. Job Card:
   - Bước hiển thị `Tiếp nhận → Xác minh chính sách → [Báo giá/Duyệt nếu có phát sinh] → Thi công → QC → [Quyết toán nếu có phát sinh] → Bàn giao`.
   - Panel xác minh tạo task 0đ và cho đổi nhánh/chiến dịch/claim khi hồ sơ chưa thi công.
   - Nút “Xác nhận chính sách · chuyển thi công” chuyển `INTAKE→QUOTED→CUSTOMER_APPROVED` vì BE chưa có đường tắt cho job 0đ.
7. Quyết toán & giao xe:
   - Job Card không có phát sinh khách trả: FE bỏ bước thu tiền (hiển thị “Chính sách chi trả”), bàn giao ngay khi `PAYMENT_PENDING`.
   - Có phát sinh: giữ nguyên luồng báo giá/thu tiền hiện tại.

### 4.3 Đánh dấu 0đ phía FE (tạm thời)

- `task_type = RECALL`, hoặc tên task bắt đầu `[BẢO HÀNH]`, hoặc note chứa `[WARRANTY]`.
- Các helper trong `warranty-recall.ts` loại các task này khỏi cổng báo giá/giờ công và khỏi bước khách duyệt.
- **Đây chỉ là quy ước hiển thị**; BE không hiểu và vẫn tính các task này vào báo giá như task khách trả → cần BE-WS-31.

### 4.4 BE cần

- BE-WS-31: `billing_party` theo task + `billing_mode` Job Card; loại task chính sách khỏi báo giá khách.
- BE-WS-32: gắn Job Card với chiến dịch/VIN; ghi hoàn tất chiến dịch khi bàn giao; liên kết phụ tùng thu hồi.
- BE-WS-33: gắn claim với Job Card; kiểm hạn/km phía server; vòng đời claim + quyền duyệt.
- BE-WS-34: luồng báo giá/checkout 0đ và bàn giao không cần xác nhận thu tiền cho job chính sách.
- BE-WS-35: DTO chính sách cho Reception/Job Card, thay marker.

---

## 5. Trạng thái Job Card theo loại

| Trạng thái | Bảo dưỡng | Sửa chữa chung | Kiểm tra gói | Bảo hành/Triệu hồi |
|---|---|---|---|---|
| `INTAKE` | Nhận xe, có sẵn phạm vi gói | Nhận xe + chẩn đoán sơ bộ | Nhận xe + phí kiểm tra | Nhận xe + chọn nhánh chính sách |
| `QUOTED` | Chỉ khi có phát sinh | Sau khi có báo giá | Sau khi có báo giá phần sửa | FE chuyển nội bộ khi job 0đ |
| `CUSTOMER_APPROVED` | Gói đã duyệt sẵn / duyệt phát sinh | Khách duyệt từng mục | Khách chọn sửa + duyệt mục | Cố vấn xác nhận chính sách |
| `IN_PROGRESS` | Thi công theo gói + phát sinh | Thi công mục đã duyệt | Thi công mục đã duyệt | Thi công việc chính sách (+ phát sinh) |
| `QC_PENDING/QC_PASSED` | Có | Có | Có | Có |
| `PAYMENT_PENDING` | Có | Có | Có | Chỉ khi có phát sinh khách trả |
| `COMPLETED` | Bàn giao | Bàn giao | Bàn giao | Bàn giao + ghi hoàn tất chiến dịch |
| `INSPECTION_COMPLETED` | — | — | Khách chọn chỉ kiểm tra | — |

## 6. Dữ liệu FE đang dùng → cột BE cần

| Dữ liệu FE (marker/task) | Ý nghĩa | Cột BE đề xuất |
|---|---|---|
| `packagePreapproved`, `packageExtras` | Gói đã duyệt sẵn, số phát sinh | `service_request_items.approval_origin`, cờ trên Job Card (BE-WS-13) |
| `prediagSymptoms/Findings/Checks/At` | Chẩn đoán sơ bộ | `preliminary_*` trên reception (BE-WS-08) |
| `inspectionPackage/Systems/Fee`, `resolution` | Gói kiểm tra + quyết định | `inspection_*` trên Job Card, `inspection_reports` (BE-WS-16/17/18) |
| `verifyBranch`, `recallCampaignId`, `warrantyClaimId` | Nhánh chính sách | `job_cards.warranty_claim_id`, `recall_campaign_id` (BE-WS-32/33/35) |
| `task_type = RECALL`, `[BẢO HÀNH]` | Task 0đ chính sách | `job_tasks.billing_party` (BE-WS-31) |
| `customerPayExtras` | Có phát sinh khách trả | `billing_mode = MIXED` (BE-WS-31) |

## 7. Câu hỏi cần chốt

1. Job Card bảo hành: cho thi công song song khi claim `PENDING_APPROVAL`, hay bắt buộc claim `APPROVED` trước?
2. Triệu hồi `INSPECT_AND_REPLACE`: nếu kiểm tra không cần thay, VIN ghi “đã xử lý” hay “không áp dụng” trên chiến dịch?
3. Job Card `MIXED` (chính sách + khách trả): xuất một hoá đơn tách dòng người trả, hay hai chứng từ (hoá đơn khách + đề nghị thanh toán hãng)?
4. Ai được override khi xe hết hạn bảo hành/vượt km nhưng vẫn muốn xử lý như bảo hành (quản lý/GM)?
5. Có cần tách `service_type = INSPECTION_PACKAGE` thay vì token trong `checkInNote` không?

## 8. Giới hạn & bằng chứng

- Chỉ đối chiếu code FE và API client tại working tree 11/12; không chạy build/test/DB/runtime.
- `npx tsc --noEmit -p frontend/apps/staff-portal/tsconfig.json` trả exit 0 sau khi sửa (không phải kiểm thử chức năng).
- Các mục “BE cần” tham chiếu mã trong `WORKSHOP_BE_TODO_CONSOLIDATED_2026-12-11.md` §5B; chưa có xác nhận BE đã triển khai.
