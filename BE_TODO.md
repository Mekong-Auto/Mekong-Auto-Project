# BE_TODO — Việc backend workshop

**Danh sách yêu cầu gốc chốt ngày 11/12/2026; trạng thái được cập nhật ngày 14/12/2026.** Đây là file duy nhất để BE bám vào; thay thế `WORKSHOP_BE_TODO_CONSOLIDATED_2026-12-11.md` (giữ lại chỉ để tra cứu lịch sử). Mọi yêu cầu đang mở từ 01/12 đến 11/12 đã được gộp, kèm 7 mục bổ sung sau khi rà lại tài liệu luồng kiểm tra.

Nguồn đã gộp: `WORKSHOP_BE_TASKS_2026-12-08.md`, `WORKSHOP_BE_TASKS_2026-12-09.md`, `WORKSHOP_BE_TASKS_BOOKING_RECEPTION_2026-12-09.md`, `WORKSHOP_BE_TASKS_RECEPTION_FLOW_2026-12-09.md`, `WORKSHOP_FLOW_BOOKING_TO_JOBCARD_2026-12-09.md`, `WORKSHOP_BE_TASKS_FE_CONSOLIDATION_2026-12-10.md`, `WORKSHOP_BE_TASKS_DISPATCH_2026-12-11.md`, `WORKSHOP_BE_TASKS_INSPECTION_2026-12-11.md`, `HUONG_DAN_QUY_TRINH_KIEM_TRA_THEO_GOI_2026-12-11.md`, `WORKSHOP_BE_TASKS_P3_2026-12-03.md`, `WORKSHOP_SERVICE_TYPES_BE_2026-12-11.md`, `WORKSHOP_CUSTOMER_PORTAL_BE_NOTES.md`, `WORKSHOP_CUSTOMER_GAPS.md`, `PARTS_SERVICE_WORKSHOP_BE_NOTES.md`.

## 0. Mốc đối chiếu & quy ước

- Mốc kiểm tra hiện tại: nhánh `feature/workshop-service`, HEAD `252bdb0f6488f0ebc356b5297db7c1136f1cf158` (14/12/2026). Có thay đổi chưa commit trong Workshop/backend và tài liệu; không suy ra trạng thái các nhánh khác.
- Các mục chi tiết bên dưới là backlog/nhận định lịch sử được tổng hợp từ yêu cầu 01/12–11/12. Khi mâu thuẫn với §0.2, **§0.2 là trạng thái mới hơn**. Chưa rà lại từng nhận định lịch sử trong 42 mục theo từng dòng.
- Đợt rà hiện tại đã đọc code, controller và migrations 033–035; chạy Maven suite như ghi tại §0.2. Không áp migration vào DB, không chạy container hay xác nhận Finance thật.
- Mã `BE-P3-39…44` từng bị dùng hai lần: bản 09/12 (requestMode, nhắc khách, khách quầy, audit duyệt) đã xong ở `2ead83e`; bản 11/12 (điều độ, gói, ảnh, hiển thị) mới là các mục còn mở. File này dùng mã `BE-WS-xx` và ghi kèm mã cũ.
- Ưu tiên: **[P0]** FE đang dựng luồng và bị chặn/sai nghiệp vụ; **[P1]** cần để đúng nghiệp vụ trước khi coi là hoàn thiện; **[P2]** báo cáo/hoàn thiện, không chặn.
- Đợt bảo hành/triệu hồi (BE-WS-31…35) mirror theo `WORKSHOP_SERVICE_TYPES_BE_2026-12-11.md`; đợt rà kiểm tra (BE-WS-36…42) lấy từ `WORKSHOP_BE_TASKS_INSPECTION_2026-12-11.md`.

### 0.1 Bảng tra nhanh

| Mã | P | Nội dung | Nhóm |
|---|---|---|---|
| BE-WS-01 | P0 | Phân công cấp xe 1 call `/dispatch` | Điều độ |
| BE-WS-02 | P0 | Kiểm bận theo xe, không theo hạng mục | Điều độ |
| BE-WS-03 | P1 | Gỡ phân công cấp xe | Điều độ |
| BE-WS-04 | P0 | Chặn vào Thi công khi chưa phân công | Điều độ |
| BE-WS-05 | P0 | Quyền nhìn phiếu: bàn giao / phân công | Điều độ |
| BE-WS-06 | P0 | KTV ghi kết quả kiểm tra | Điều độ |
| BE-WS-07 | P1 | Copy ảnh hiện trạng sang Job Card | Điều độ |
| BE-WS-08 | P0 | Chẩn đoán sơ bộ tại quầy | Sửa chữa chung |
| BE-WS-09 | P0 | Bắt buộc chẩn đoán + tạo task DIAGNOSIS | Sửa chữa chung |
| BE-WS-10 | P0 | Sinh hạng mục sửa từ kết quả kiểm tra | Sửa chữa chung |
| BE-WS-11 | P0 | Duyệt từng mục, chặn thi công/checkout | Sửa chữa chung |
| BE-WS-12 | P1 | Không áp giá gói/phí kiểm tra cho GENERAL_REPAIR | Sửa chữa chung |
| BE-WS-13 | P0 | Phần trong gói coi như đã duyệt | Gói |
| BE-WS-14 | P1 | Snapshot chi tiết gói trong DTO Reception | Gói |
| BE-WS-15 | P1 | Thêm hạng mục khi Reception đã RECEIVED | Gói |
| BE-WS-16 | P0 | Danh mục & báo giá gói kiểm tra | Kiểm tra |
| BE-WS-17 | P0 | Trạng thái INSPECTING/INSPECTION_COMPLETED + resolution | Kiểm tra |
| BE-WS-18 | P1 | Báo cáo kiểm tra có cấu trúc + nghiệm thu | Kiểm tra |
| BE-WS-19 | P1 | Uỷ quyền phát sinh giữa chừng | Kiểm tra |
| BE-WS-20 | P2 | Hoàn thiện luồng kiểm tra (11.2–11.9) | Kiểm tra |
| BE-WS-21 | P1 | Cột thật thay marker + endpoint phiếu bàn giao | Bàn giao |
| BE-WS-22 | P2 | `reminderGraceMinutes` trong DTO lịch hẹn | Quầy |
| BE-WS-23 | P1 | Validate `modelCode` khi tạo hồ sơ xe | Quầy |
| BE-WS-24 | P2 | Tra khách theo VIN/biển số | Quầy |
| BE-WS-25 | P2 | Lý do duyệt/từ chối trên job_tasks | Quầy |
| BE-WS-26 | P1 | Xác thực hai chặng cho danh bạ khách | Quầy |
| BE-WS-27 | P0 | Tự chuyển Job Card khi duyệt/từ chối báo giá | Đồng bộ duyệt |
| BE-WS-28 | P0 | Giờ công/đơn giá từ danh mục + phí kiểm tra | Đồng bộ duyệt |
| BE-WS-29 | P1 | Đồng bộ duyệt hạng mục → task | Đồng bộ duyệt |
| BE-WS-30 | P2 | Giữ mô tả + ghi chú chẩn đoán | Đồng bộ duyệt |
| BE-WS-31 | P0 | `billing_party` + `billing_mode` | Bảo hành/Triệu hồi |
| BE-WS-32 | P0 | Job Card ↔ chiến dịch triệu hồi + hoàn tất | Bảo hành/Triệu hồi |
| BE-WS-33 | P0 | Job Card ↔ claim bảo hành + kiểm hạn/KM | Bảo hành/Triệu hồi |
| BE-WS-34 | P0 | Báo giá/checkout/handover 0đ cho job chính sách | Bảo hành/Triệu hồi |
| BE-WS-35 | P1 | DTO chính sách thay marker FE | Bảo hành/Triệu hồi |
| BE-WS-36 | P1 | Đổi gói/hệ thống tại quầy trước bàn giao | Kiểm tra (bổ sung) |
| BE-WS-37 | P1 | Mở rộng `POST /appointments` + validate gói | Kiểm tra (bổ sung) |
| BE-WS-38 | P2 | Chính sách hoàn/huỷ phí kiểm tra | Kiểm tra (bổ sung) |
| BE-WS-39 | P1 | Migration/backfill cho luồng kiểm tra | Kiểm tra (bổ sung) |
| BE-WS-40 | P1 | Bộ test bắt buộc cho luồng kiểm tra | Kiểm tra (bổ sung) |
| BE-WS-41 | P1 | Endpoint cổng khách cho báo cáo kiểm tra | Kiểm tra (bổ sung) |
| BE-WS-42 | P1 | `modelCode` chuẩn hoá + chặn dòng xe ngoài danh mục | Kiểm tra (bổ sung) |

### 0.2 Trạng thái cập nhật 14/12/2026 — ưu tiên hơn các nhận định “Hiện tại” bên dưới

| Phạm vi | Trạng thái hiện tại |
|---|---|
| Vehicle dispatch, kiểm tra bận theo Job Card, chuyển trạng thái khi task thi công, lọc/phân trang danh sách | Có implementation backend; đã có unit/controller coverage. Không phải toàn bộ luồng đã kiểm chứng bằng runtime E2E. |
| General Repair / Inspection Package | Có preliminary diagnosis, typed package/system selection, inspection report với `PASS`/`NEEDS_WORK`/`NOT_CHECKED`, foreman acceptance và tạo repair task idempotent; line-item approval có logic ở code. Chưa có full lifecycle E2E test suite cho hai loại dịch vụ. |
| Warranty / Recall | Có claim state machine/audit, policy summary và validate ngày/km, billing party/mode, Recall VIN completion idempotent. Migration 035 phải được áp dụng trước khi schema khớp code mới. |
| Admin catalog / RBAC | Admin management endpoints cho bays, technicians/skills, service operations, maintenance/inspection packages, warranty policies, recall campaigns/VINs; policy/recall management cho `ADMIN`/`WARRANTY_SPECIALIST`. Xem controller/security tests; chưa là xác nhận security runtime trên identity thật. |
| Checkout / Finance | Hóa đơn policy-only 0đ có thể handover; invoice dương fail-closed qua `503 FINANCE_PAYMENT_VERIFICATION_UNAVAILABLE` cho tới khi có Finance verifier thật. |
| Schema | So khớp tĩnh các mapping liên quan 033–035 với DDL không phát hiện lệch kiểu/tên cột trong các trường mới; schema local đã đọc có 033–034 nhưng thiếu các cột audit của 035. Chưa chạy Hibernate `ddl-auto=validate` trên PostgreSQL 17 với đầy đủ migration 035. |
| E2E | Chưa có `WorkshopFourFlowsEndToEndTest.java`; chưa có bằng chứng test xuyên suốt Reception → Job Card → Dispatch → Execution → QC → Checkout → Handover cho bốn service types và `MIXED`. Không tính unit/MockMvc thành E2E. |

- **BE-WS-31 — Đã triển khai trong code:** `billing_party`/`billing_mode` được dùng để tách hạng mục khách trả khỏi hạng mục bảo hành/triệu hồi; DTO trả nguồn chi trả. Các luồng báo giá và hóa đơn lọc task `CUSTOMER`.
- **BE-WS-32 — Đã triển khai trong code:** Job Card liên kết chiến dịch/VIN triệu hồi; VIN được đánh dấu hoàn tất khi bàn giao, xử lý lặp idempotent.
- **BE-WS-33 — Một phần:** Có tra cứu tóm tắt chính sách VIN, validate hạn/ngày và km, claim state machine, kiểm tra trạng thái claim cho task, và ghi lý do/quyền override quản lý vào change log. Trạng thái claim có các cột audit trong migration `035_workshop_warranty_claim_status_audit.sql`. Cần áp dụng migration trước khi triển khai; chưa kiểm chứng DB thật. Cần xác nhận thêm quy trình tái sử dụng claim mở và hoàn tất toàn bộ tích hợp vận hành.
- **BE-WS-34 — Một phần, fail-closed với hóa đơn > 0:** checkout/handover 0đ cho job chỉ thuộc chính sách được hỗ trợ; hóa đơn có số tiền dương gọi `FinancePaymentVerifier`. Hiện Finance chưa có API xác minh thanh toán, nên adapter trả `503 FINANCE_PAYMENT_VERIFICATION_UNAVAILABLE`; không được coi khoản tiền là đã thu. Luồng `MIXED` chỉ tính phần khách trả theo báo giá được duyệt.
- **BE-WS-35 — Đã triển khai trong code:** DTO Reception/Job Card có summary chính sách; không dùng marker note làm nguồn dữ liệu chính.
- **Xác minh:** `mvn -B -ntp -pl workshop-service -am test` chạy từ thư mục `backend/`, kết thúc `2026-12-14 12:41:03 +07:00`: **294 tests, 0 failure/error/skipped**. Đây là unit/MockMvc với dependency cô lập; không phải kiểm thử DB, Finance hoặc triển khai runtime.
- **Còn mở:** migration 035 chưa áp dụng ở DB local được đối chiếu; chưa có verifier Finance thật; chưa chạy Hibernate validate với đủ schema; chưa tạo/chạy `WorkshopFourFlowsEndToEndTest.java`. Bộ test hiện có kiểm tra các hành vi thành phần (state machine, checkout/handover, billing, recall idempotency), chưa chứng minh một vòng E2E tích hợp cho đủ `PERIODIC_MAINTENANCE`, `GENERAL_REPAIR`, `INSPECTION_PACKAGE`, `WARRANTY_CLAIM`/`RECALL_SERVICE` và `MIXED`.

---

## 1. Điều độ xưởng & hiển thị phiếu

### BE-WS-01 [P0] — Phân công cấp xe trong 1 call (`/dispatch`)

- **Hiện tại:** chỉ có `PATCH /job-cards/{jobCardId}/tasks/{taskId}/assignment` theo từng hạng mục (`JobTaskService.java:318-382`); `job_cards` không có cột khoang/KTV chính/phụ; FE gọi lặp N lần, không atomic.
- **Cần làm:**
  - `PATCH /api/v1/services/job-cards/{id}/dispatch` (không dùng lại `/assignment` — path đó đã dành cho gán cố vấn/quản đốc, `JobCardController.java:161`).
  - Body `{ bayId?: number, leadTechnicianId: uuid, helperTechnicianId?: uuid }`; thiếu `bayId` thì BE tự chọn khoang trống và trả khoang đã chọn; `helperTechnicianId` phải khác KTV chính.
  - Quyền `FOREMAN_QC`/manager (`JOB_CARD_ASSIGN`).
  - Validate: Job Card `INTAKE | CUSTOMER_APPROVED | IN_PROGRESS`; không có báo giá hiện hành `SENT_TO_CUSTOMER/PARTIALLY_APPROVED`; KTV active role `TECHNICIAN`; khoang active; không đụng hạng mục `IN_PROGRESS/FINISHED/CANCELLED`.
  - 1 transaction: gán `technician_id = lead`, `bay_id`, `status = DISPATCHED` cho mọi task `PENDING/DISPATCHED` có `approval_status ∈ {NOT_REQUIRED, APPROVED}`; task `PENDING_APPROVAL/REJECTED` bỏ qua, trả `skippedTasks`; phát `NEW_TASK_DISPATCHED` từng task.
  - Response kèm `bayNumber`, `leadTechnicianName`, `helperTechnicianName`, `dispatchedTaskCount`, `skippedTasks`.
  - Migration: `job_cards.primary_bay_id SMALLINT NULL`, `lead_technician_id UUID NULL`, `helper_technician_id UUID NULL` (FK `service_bays`, `workshop_personnel`).
- **Nghiệm thu:** 3 hạng mục cùng xe gán 1 KTV + 1 khoang thành công liên tiếp; xe khác dùng cùng KTV/khoang vẫn 409; dropdown KTV không tự hiện “đang bận” do chính xe đang thao tác.
- **Tham chiếu:** DISPATCH BE-P3-16.

### BE-WS-02 [P0] — Kiểm tra bận theo xe, không theo hạng mục

- **Hiện tại:** `JobTaskService.assign` chặn khi KTV/khoang đã có task `DISPATCHED/IN_PROGRESS/PAUSED` mà **không loại trừ cùng `job_card_id`** (`JobTaskService.java:356-358`, `366-368`); `ResourceAvailabilityService` suy `BUSY` cùng cách → KTV hiện “(đang bận)” ngay sau khi gán hạng mục đầu của chính xe đó.
- **Cần làm:** khi kiểm bận, bỏ qua task thuộc cùng Job Card; áp cho per-task và `/dispatch`, cả `BUSY` trong `GET /technicians`, `GET /service-bays`.
- **Tham chiếu:** DISPATCH BE-P3-39.

### BE-WS-03 [P1] — Gỡ phân công cấp xe

- **Cần làm:** `DELETE /job-cards/{id}/dispatch` (hoặc `{clear:true}`):
  - task `DISPATCHED` (chưa bắt đầu) → `PENDING`, xoá `technician_id/bay_id`;
  - xoá 3 cột phân công cấp xe;
  - 409 nếu còn task `IN_PROGRESS/PAUSED`.
- **Tham chiếu:** DISPATCH BE-P3-40.

### BE-WS-04 [P0] — Chặn vào Thi công khi chưa phân công

- **Hiện tại:** `updateStatus` chỉ set `startTime`, không kiểm phân công (`JobCardService.java:676-678`); gọi API thẳng vẫn sang `IN_PROGRESS` với 0 KTV/khoang.
- **Cần làm:** khi `CUSTOMER_APPROVED → IN_PROGRESS`, yêu cầu có ít nhất 1 task `DISPATCHED` hoặc tổ phân công cấp xe; không có trả 409 `DISPATCH_REQUIRED`.
- **Tham chiếu:** DISPATCH BE-P3-41.

### BE-WS-05 [P0] — Quyền nhìn thấy phiếu: bàn giao → quản xưởng; phân công → KTV

- **Hiện tại:**
  - `GET /job-cards` trả **toàn bộ** cho staff, không lọc vai trò; `GET /job-cards/{id}` trả mọi phiếu (`JobCardController.java:79-119`).
  - Chưa có `handed_off_at/handed_off_by`; chưa phân biệt phiếu nháp tạo tay với phiếu đã bàn giao.
  - `GET /job-cards/technician-tasks` đã lọc theo KTV đăng nhập (`JobCardController.java:72-77`) nhưng KTV vẫn xem được mọi phiếu qua endpoint trên.
- **Cần làm:**
  1. `job_cards.handed_off_at`, `handed_off_by`; chỉ luồng `from-reception/from-appointment` set; `POST /job-cards` tạo tay ở trạng thái nháp, không vào hàng đợi xưởng tới khi bàn giao.
  2. Lọc đọc theo vai trò ở mọi endpoint danh sách/chi tiết/change-logs/dropdown phiếu:
     - `SERVICE_ADVISOR`: phiếu mình tạo/bàn giao;
     - `FOREMAN_QC`: phiếu đã `handed_off_at`;
     - `TECHNICIAN`: chỉ phiếu mình là KTV chính/phụ của tổ phân công hoặc đang giữ ít nhất 1 task; ngoài phạm vi → 403/404;
     - `MANAGER/GM/Admin`: toàn bộ.
  3. `technician-tasks`: trả task `DISPATCHED` của cả KTV chính và phụ sau `/dispatch`; phiếu chưa bàn giao hoặc task chưa phân công không hiện.
  4. KTV bị gỡ phân công không còn thấy phiếu.
  5. (Tuỳ chọn) event/thông báo khi bàn giao và khi dispatch.
- **Tham chiếu:** DISPATCH BE-P3-45.

### BE-WS-06 [P0] — KTV ghi kết quả kiểm tra / ghi chú hạng mục

- **Hiện tại:** `POST /job-cards/*/tasks` và `PATCH /job-cards/*/tasks/*` (ghi `notes`) chỉ cho `SERVICE_ADVISOR/FOREMAN_QC`; KTV chỉ được `.../status|complete` (`SecurityConfig.java:170-180`) nên bấm “Lưu kết quả kiểm tra” sẽ 403. KTV cũng chưa có đường ghi kết quả có cấu trúc.
- **Cần làm:**
  - Cho `TECHNICIAN` cập nhật `notes` của task được gán cho chính họ (ownership), khi Job Card `INTAKE/IN_PROGRESS`; không mở sửa giờ công/đơn giá; hoặc endpoint chuyên dụng `PUT /job-cards/{id}/inspection-results`.
  - Checklist 9 nhóm đang lưu bằng 9 lần PATCH; cân nhắc endpoint gộp để tránh 9 round-trip và lưu nửa chừng.
- **Nghiệm thu:** KTV được giao mở checklist, lưu → 200; KTV khác → 403; quản đốc thấy kết quả và chuyển báo giá.
- **Tham chiếu:** DISPATCH BE-P3-42, BE-P3-06 (POST task cho KTV), BE-P3-51 (09/12).

### BE-WS-07 [P1] — Copy ảnh hiện trạng Reception → Job Card

- **Hiện tại:** `createFromReception` chỉ tạo Job Card với `intakeImages = "[]"` (`JobCardService.java:285`), không copy `reception_intake_photos`; FE đang tải lại từng ảnh rồi upload (best-effort).
- **Cần làm:** copy/tham chiếu object ảnh ngay trong transaction tạo Job Card; trả danh sách ảnh đã copy trong response.
- **Nghiệm thu:** phiếu có 3 ảnh → Job Card thấy đủ 3 ảnh, không cần upload lại.
- **Tham chiếu:** DISPATCH BE-P3-44.

---

## 2. Sửa chữa chung (khách không biết trước cần sửa gì)

### BE-WS-08 [P0] — Chẩn đoán sơ bộ tại quầy

- **Hiện tại:** Reception chỉ có `check_in_note`, `safety_note`, chẩn đoán theo từng item; **không có** chẩn đoán sơ bộ cấp phiếu. FE mang tạm trong marker `[WORKSHOP-FLOW]` (`prediagSymptoms/prediagFindings/prediagChecks/prediagAt`).
- **Cần làm:** thêm `preliminary_symptoms`, `preliminary_findings`, `preliminary_checks TEXT[]`, `diagnosed_by`, `diagnosed_at`; cho cập nhật khi Reception `CHECKING/WAITING`; trả trong `GET /receptions/{id}` và dùng cho phiếu bàn giao.
- **Tham chiếu:** DISPATCH BE-P3-46 mục 1.

### BE-WS-09 [P0] — Bắt buộc chẩn đoán sơ bộ khi bàn giao + tự tạo task DIAGNOSIS

- **Cần làm:** với `service_type = GENERAL_REPAIR`, chặn `POST /job-cards/from-reception` (422) nếu thiếu chẩn đoán sơ bộ; tự tạo ≥1 task `DIAGNOSIS` 0đ, `NOT_REQUIRED`, mang triệu chứng/đánh giá/chỉ định; chặn chuyển `QUOTED` khi chưa có kết quả kiểm tra.
- **Hiện tại:** chỉ có fallback task `DIAGNOSIS` khi `check_in_note` chứa `[CHỈ KIỂM TRA]/INSPECTION` (`JobCardService.java:399-415`); FE tự tạo task DIAGNOSIS qua API.
- **Tham chiếu:** DISPATCH BE-P3-46 mục 2.

### BE-WS-10 [P0] — Từ kết quả kiểm tra sinh hạng mục sửa chờ duyệt

- **Cần làm:** mỗi phát hiện → task `REPAIR`, `PENDING_APPROVAL`, `source_type = DIAGNOSIS_FINDING`, chống trùng theo dòng kết quả (`report_item_id` unique); task `DIAGNOSIS` không vào tiền công báo giá.
- **Hiện tại:** đã có `task_type`, `source_type`, `approval_status`; FE tự tạo task từ findings. Chưa có ràng buộc chống trùng/idempotent ở BE.
- **Tham chiếu:** DISPATCH BE-P3-46 mục 4.

### BE-WS-11 [P0] — Duyệt theo từng mục & chặn thi công/checkout mục chưa duyệt

- **Hiện tại (đã có một phần):**
  - `assign` và `updateStatus` đã chặn task `PENDING_APPROVAL/REJECTED` (`JobTaskService.java:341-347`, `265-272`).
  - **Nhưng** tổng tiền báo giá vẫn cộng task `PENDING_APPROVAL` (chỉ loại `CANCELLED/REJECTED`, `ServiceQuotationService.java:71-77`).
  - `JobTaskService.approve` chỉ cho `CUSTOMER` (`JobTaskService.java:481-487`); staff không ghi nhận đồng ý tại quầy.
  - Duyệt báo giá là duyệt **cả báo giá một lần**; chưa có quyết định từng dòng.
  - `checkout` bắt buộc có báo giá `APPROVED` toàn bộ (`JobCardService.java:834-840`).
  - Job Card vẫn chuyển `IN_PROGRESS` dù còn task chờ duyệt (không kiểm ở cấp phiếu).
- **Cần làm:**
  - API duyệt/từ chối từng mục gắn `report_item_id`/task, chống lệch dòng; trả `approvalReason`, `decidedAt`, `decidedBy`, `decisionSource (CUSTOMER_PORTAL/STAFF_ON_BEHALF)`.
  - Cho `SERVICE_ADVISOR` ghi nhận khách đồng ý trực tiếp tại quầy (audit), tôn trọng chốt 66: nếu báo giá đang `SENT_TO_CUSTOMER` và khách đã có portal → chỉ `CUSTOMER` được duyệt, trả 409 `CUSTOMER_ACTION_REQUIRED`.
  - Tổng báo giá/tiền công chỉ gồm mục `APPROVED/NOT_REQUIRED`; job card không sang `IN_PROGRESS`/checkout khi còn mục `PENDING_APPROVAL`.
  - Khoá sửa quyết định sau khi khách chốt (mở lại phải có quyền quản lý + audit).
- **Tham chiếu:** DISPATCH BE-P3-46 mục 5, BE-P3-43 mục 3/8, INSPECTION 11.1.

### BE-WS-12 [P1] — Không áp giá gói/phí kiểm tra cho nhánh GENERAL_REPAIR

- **Cần làm:** không tạo dòng gói/phí kiểm tra trong báo giá nhánh sửa chữa chung; mọi hạng mục sinh từ kết quả kiểm tra.
- **Tham chiếu:** DISPATCH BE-P3-46 mục 6.

---

## 3. Gói bảo dưỡng / gói kiểm tra & duyệt theo gói

### BE-WS-13 [P0] — Phần trong gói coi như đã duyệt

- **Hiện tại:** `ReceptionService.createItem` để mọi item `PENDING_APPROVAL`, kể cả dòng `MAINTENANCE_PACKAGE`; `JobCardService.createTasksFromReception` map nguyên trạng thái (`JobCardService.java:429-437`). Không có cờ `packagePreapproved/packageExtras`.
- **Cần làm:**
  - Item/task thuộc gói → `NOT_REQUIRED` (đã duyệt theo booking), mọi item ngoài gói (kể cả kiểm tra/chẩn đoán phát sinh) → `PENDING_APPROVAL`.
  - Cho `INTAKE → CUSTOMER_APPROVED` (bỏ `QUOTED`) khi phiếu chỉ có hạng mục gói, hoặc tự sinh báo giá gói `APPROVED` với `customer_approved_at` = thời điểm đặt lịch và nguồn duyệt ghi rõ.
  - `checkout` chấp nhận consent gói khi không có báo giá (bỏ `QUOTATION_NOT_APPROVED` cho nhánh gói không phát sinh).
  - Trả `packagePreapproved`, `packageExtras`, `sourceBookingPackageId` trong DTO Reception/Job Card.
  - Thêm `service_request_items.approval_origin` (`IN_PACKAGE / RECEPTION_ADDON / INSPECTION_FINDING / EXTRA_WORK`); cho phép tạo mục `IN_PACKAGE` với `NOT_REQUIRED` — hiện BE gán mọi mục `PENDING_APPROVAL` và không nhận `NOT_REQUIRED`.
  - Danh sách chờ duyệt của khách loại mục `NOT_REQUIRED` (hoặc trả kèm cờ để FE không hiện nút duyệt); mục lẻ tại quầy trả `amount/estimated_amount` để khách thấy giá trước khi duyệt.
  - **Khi khách chọn sửa (chốt BE-P3-43 mục 8):** báo giá chỉ gồm hạng mục sửa/phát sinh mới; phần gói và phát sinh đã duyệt trước đó giữ nguyên, không đưa lại vào phần cần duyệt lại.
- **Nghiệm thu:** gói không phát sinh → 1 thao tác sang `CUSTOMER_APPROVED` và thanh toán được; có phát sinh → phần gói vẫn chạy, phần phát sinh chờ duyệt; không phiếu nào sang Thi công/thanh toán khi còn phần phát sinh chưa duyệt.
- **Tham chiếu:** DISPATCH BE-P3-43 mục 1/3/4/5/8; INSPECTION 12.2.

### BE-WS-14 [P1] — Snapshot chi tiết gói trong DTO Reception

- **Hiện tại:** DTO chỉ có dòng gói (`MAINTENANCE_PACKAGE` + `itemCode`), không trả thao tác/phụ tùng/giá đã chốt; FE ghép từ `GET /maintenance-packages?model=` theo `modelCode` và bị lệch nếu catalog đổi.
- **Cần làm:** trả snapshot thao tác/mã/giờ/đơn giá (hoặc snapshot lúc đặt lịch) trong DTO Reception; thống nhất dòng gói `NOT_REQUIRED`.
- **Tham chiếu:** DISPATCH BE-P3-43 mục 2/7.

### BE-WS-15 [P1] — Cho thêm hạng mục sau khi Reception đã RECEIVED

- **Hiện tại:** `ReceptionService.requireMutable` chỉ nhận `CHECKING/WAITING` (`ReceptionService.java:897-900`); thêm item sau chốt trả 409 `RECEPTION_NOT_OPEN` (FE đã gặp với «Thêm & gửi khách duyệt»).
- **Cần làm:** nếu nghiệp vụ cần bổ sung sau chốt, cho `POST /receptions/{id}/items` khi `RECEIVED` (kèm audit/người thêm).
- **Tham chiếu:** DISPATCH BE-P3-43 mục 6.

### BE-WS-16 [P0] — Danh mục & báo giá gói kiểm tra (catalog + quote API)

- **Hiện tại:** không có bảng/endpoint gói kiểm tra; gói, phạm vi, giá, chính sách giảm đang hard-code trong FE.
- **Cần làm (theo INSPECTION):**
  - Bảng `inspection_groups`, `inspection_group_items`, `inspection_packages`, `inspection_package_groups`, `inspection_package_prices`, `inspection_fee_rules` (có `active`, hiệu lực theo thời gian, không xoá cứng).
  - `GET /inspection-packages?active=true`, `GET /inspection-packages/{code}`, `GET /inspection-groups`.
  - `POST /inspection-packages/{code}/quote` trả `systemCount, base, extra, discount, payable, policy`; giá theo số hệ thống: `minSystems`, `includedSystems`, `extraSystemPrice`, **không trần** số hệ thống.
  - Gắn vào lịch hẹn/tiếp nhận: `inspection_package_id`, `inspection_system_codes`, `inspection_fee_quoted` (snapshot giá tại thời điểm).
  - Khi bàn giao Job Card của gói kiểm tra: tự tạo **mỗi nhóm hệ thống một task `DIAGNOSIS`** (`approval_status = NOT_REQUIRED`, source `INSPECTION_PACKAGE`), mang triệu chứng khách khai + dặn dò cố vấn; không tính tiền công và không đưa vào danh sách khách phải duyệt lại.
  - Đổi gói sau bàn giao: hủy task kiểm tra `PENDING` cũ và tạo lại theo gói mới trong cùng transaction (chi tiết BE-WS-20).
- **Xung đột cần chốt:** chốt 57 (09/12) dùng `service_operations` mã `INSPECTION_FEE`, không thêm bảng; tài liệu 11/12 yêu cầu bảng gói/giá theo hệ thống. Chọn một nguồn giá duy nhất trước khi code.
- **Tham chiếu:** INSPECTION 2.1, 4.1, 12.1; BE-P3-39 (bản 09/12) — phần `requestMode` + `INSPECTION_FEE` đã có.

### BE-WS-17 [P0] — Trạng thái `INSPECTING` / `INSPECTION_COMPLETED` + `resolution`

- **Hiện tại:** whitelist trạng thái không có `INSPECTING/INSPECTION_COMPLETED` (`JobCardService.java:649-653`); transition chỉ `INTAKE→QUOTED→CUSTOMER_APPROVED→IN_PROGRESS→...` (`886-895`); `job_cards` không có `resolution`.
- **Cần làm:** thêm trạng thái + transition `INTAKE→INSPECTING→QUOTED` và **`QUOTED→INSPECTING`** (mở lại khi khách từ chối/duyệt một phần); cho sửa/ghi kết quả task khi Job Card `INSPECTING`; `INSPECTION_COMPLETED` chỉ khi có báo cáo kiểm tra, `resolution = INSPECTION_ONLY`, có `fee_payable`, không còn hạng mục sửa mở; không bắt QC/thanh toán như `COMPLETED` nhưng phải có chứng từ thu phí.
- **Tham chiếu:** INSPECTION 3; BE-P3-50 (09/12).
- **FE tạm:** gọi `PATCH /status = INSPECTION_COMPLETED`; lỗi thì giữ `INTAKE` + marker.

### BE-WS-18 [P1] — Báo cáo kiểm tra có cấu trúc + quản đốc nghiệm thu

- **Cần làm:** `inspection_reports` (snapshot gói/giá/giảm/phí, `resolution`, người/thời điểm nghiệm thu) và `inspection_report_items` (nhóm, hạng mục, kết quả `PASS/NEEDS_WORK/NOT_CHECKED`, ghi chú, đề xuất tên/giờ/giá).
- API: tạo báo cáo idempotent; `PUT`/`PATCH` items; `POST .../foreman-accept` chỉ `FOREMAN_QC`; `POST .../inspection-resolution`; `POST .../repair-tasks` (idempotent theo `report_item_id`); `GET .../inspection-report`; `GET .../inspection-report.pdf`.
- Khoá sửa sau nghiệm thu/khách chốt; 409 khi hai người cùng sửa.
- **Tham chiếu:** INSPECTION 2.3, 4.3, 11.6.

### BE-WS-19 [P1] — Uỷ quyền phát sinh giữa chừng

- **Cần làm:** `inspection_authorizations` + API tạo/duyệt/từ chối/đọc; trạng thái `PENDING/APPROVED/REJECTED/EXPIRED`; cố vấn tạo, khách quyết qua portal, staff chỉ ghi hộ khi có xác nhận; chặn thi công phần chưa được duyệt.
- **Tham chiếu:** INSPECTION 2.3, 4.4, 11.1; BE-P3-09 (03/12).

### BE-WS-20 [P2] — Các phần hoàn thiện của luồng kiểm tra

- Hẹn sửa ngày khác: `deferred_repair`, `resolution_note`; API tra báo cáo gần nhất theo VIN và copy kết quả sang Job Card mới (`previous_report_id`).
- Phát hiện ngoài phạm vi gói: cờ `is_out_of_scope`/nhóm `OTHER`; báo cáo khách tách «trong gói» / «ngoài gói».
- Override phí kiểm tra: quyền `SERVICE_MANAGER/FOREMAN_QC`, lý do bắt buộc, audit giá cũ/mới; hoá đơn dòng `INSPECTION_FEE` giữ snapshot.
- Đổi gói sau bàn giao: `PATCH /job-cards/{id}/inspection-package` nguyên tử, chỉ khi chưa có kết quả/nghiệm thu, 409 nếu đã kiểm tra một phần.
- Cảnh báo an toàn chính thức trên Job Card: `safety_warning`, `customer_acknowledged_at`.
- Báo cáo doanh thu tách phí kiểm tra / tiền sửa chữa, dùng snapshot giá.
- **Tham chiếu:** INSPECTION 11.2–11.9.

---

## 4. Dữ liệu bàn giao & phiếu in

### BE-WS-21 [P1] — Cột thật thay marker `[WORKSHOP-FLOW]` + endpoint phiếu bàn giao

- **Hiện tại:** FE dựng lại phiếu bàn giao từ `GET /receptions/{id}` + Job Card tìm theo VIN rồi đọc marker trong `initial_symptoms`. Job Card **đã có `reception_id`** (migration 026) và **`promised_at`** (04_workshop.sql) nhưng chưa có request nào ghi `promised_at`; các cột nghiệp vụ khác vẫn thiếu.
- **Cần làm (cột thật):**
  - `request_mode VARCHAR(24)` với 3 giá trị `INSPECTION / INSPECTION_WITH_REPAIR / REPAIR_ON_REQUEST`; nhận ở `from-reception`, `from-appointment`, `PATCH /job-cards/{id}`; kế thừa `appointment.requestMode` khi tạo; trả trong `JobCardResponse`; sai → 400 `INVALID_REQUEST_MODE`.
  - Ghi được `promised_at` ở các request trên: quá khứ → 422 `PROMISED_AT_IN_PAST`; gửi `null` để xoá.
  - `advisor_handoff_note TEXT` (≤2000) + `keys_received BOOLEAN DEFAULT FALSE`; nhận ở 3 request trên, trả trong response, ghi `job_card_change_logs`.
  - `handed_off_at`, `handed_off_by`; snapshot gói (`inspection_package_code`, `inspection_system_codes`, `inspection_fee`, ghi chú chính sách).
- **Reception:** thêm `HANDED_OFF/CLOSED` (hoặc endpoint đánh dấu) để chặn bàn giao trùng.
- **API:** `GET /job-cards/{id}/handover-sheet` (hoặc `/receptions/{id}/handover`) trả đúng dữ liệu đã chốt để in lại/PDF; lý tưởng render PDF server-side.
- **Tham chiếu:** INSPECTION 12.5; BE-P3-47/48/49 (09/12).

---

## 5. Quầy khách, lịch hẹn & tra cứu

### BE-WS-22 [P2] — Trả `reminderGraceMinutes` trong DTO lịch hẹn

- **Hiện tại:** property `workshop.appointment.reminder-grace-minutes` (`AppointmentService.java:84-85`) nhưng DTO chỉ có `noShowGraceMinutes`, `arrivalToleranceMinutes` (`AppointmentResponseDTO.java:33-34`); FE hard-code “60 phút”.
- **Tham chiếu:** `WORKSHOP_BE_TASKS_FE_CONSOLIDATION_2026-12-10.md` 2.2.

### BE-WS-23 [P1] — Validate `modelCode` khi tạo hồ sơ xe tại quầy

- **Hiện tại:** `VehicleService.create` chỉ kiểm brand/model/năm/km/biển số, **bỏ qua** `VehicleModelCodes.SUPPORTED` (`VehicleService.java:83-113`); gọi API trực tiếp có thể tạo mã lạ rồi đặt lịch trả 422.
- **Cần làm:** validate như `AppointmentService`, trả 422 `VEHICLE_MODEL_CODE_UNSUPPORTED`.
- **Tham chiếu:** 12-10 mục 2.1.

### BE-WS-24 [P2] — Tra khách tại quầy theo VIN/biển số

- **Hiện tại:** `GET /customers` chỉ nhận `phone/name` (`WorkshopCustomerDirectoryController.java:38-43`).
- **Cần làm:** thêm `vin/licensePlate` hoặc endpoint tra ngược xe → chủ xe.
- **Tham chiếu:** 12-10 mục 2.4.

### BE-WS-25 [P2] — Lý do duyệt/từ chối trên `job_tasks`

- **Hiện tại:** `JobTask` không có `approvalReason/approvalDecidedAt` (chỉ lưu change log); khách quay lại không thấy lý do mình đã nêu.
- **Cần làm:** thêm cột hoặc endpoint đọc change log riêng cho khách.
- **Tham chiếu:** 12-10 mục 2.3.

### BE-WS-26 [P1] — Tách xác thực hai chặng cho danh bạ khách

- **Hiện tại:** workshop xác thực Basic (dev) nhưng chuyển tiếp nguyên `Authorization` sang identity, nơi bắt buộc Bearer JWT (`RestIdentityCustomerClient` → `/api/v1/internal/customers/**`); Basic-only sẽ 401 ngay ở workshop.
- **Cần làm:** đọc token người dùng từ header riêng (vd `X-User-Authorization`) và chuyển tiếp, hoặc dùng service-to-service token cấu hình sẵn. Đây là hạn chế cấu hình dev, cần chốt để chạy Basic-only.
- **Tham chiếu:** 12-10 mục 2.5.

---

## 5A. Đồng bộ duyệt báo giá & chuyển trạng thái

### BE-WS-27 [P0] — Tự chuyển Job Card khi khách duyệt báo giá; mở lại khi từ chối

- **Hiện tại:** `ServiceQuotationService.approve` chỉ set quotation `APPROVED/PARTIALLY_APPROVED` (`ServiceQuotationService.java:233`), không đổi Job Card; `QUOTED→CUSTOMER_APPROVED` chỉ đi được bằng PATCH tay (`JobCardService.java:889`) nhưng FE không có màn hình chuyển → thẻ kẹt cột “Chờ phân công”, quản đốc không kéo sang Thi công.
- **Cần làm:**
  - Khi quotation `APPROVED/PARTIALLY_APPROVED` và Job Card `QUOTED` → set `CUSTOMER_APPROVED` **trong cùng transaction**, ghi status history `changed_by = CUSTOMER`.
  - Khi gửi báo giá (`DRAFT→SENT_TO_CUSTOMER`), set Job Card `INTAKE→QUOTED` cùng transaction (hiện FE gọi 2 API, lỗi giữa chừng để lại trạng thái lệch).
  - Khi quotation `REJECTED`, cho `QUOTED→INSPECTING/INTAKE` để sửa hạng mục và báo giá lại, mở khóa task đang bị `JOB_CARD_QUOTATION_LOCKED` (gắn BE-WS-17).
- **Nghiệm thu:** khách duyệt → Kanban kéo được sang Thi công ngay; khách từ chối → cố vấn sửa được hạng mục.
- **Tham chiếu:** BE-P3-52; FLOW 5.1.

### BE-WS-28 [P0] — Giờ công/đơn giá task từ danh mục + dòng phí kiểm tra

- **Hiện tại:** `createTasksFromReception` luôn set `standardLaborHours = 0`, `hourlyRate = 0`, kể cả `OPERATION`/`MAINTENANCE_PACKAGE` có `itemCode` (`JobCardService.java:384-386`) → báo giá tiền công 0; làn chỉ kiểm tra không có dòng phí.
- **Cần làm:**
  - Task sinh từ reception `OPERATION`/`MAINTENANCE_PACKAGE` có `itemCode` khớp `service_operations` → tra và set `taskName/standardLaborHours/hourlyRate` theo danh mục (giống nhánh `operationCode` khi tạo task).
  - `REPAIR` không có mã giữ 0 để cố vấn nhập.
  - Làn `requestMode = INSPECTION` tự tạo task `DIAGNOSIS` gắn mã `INSPECTION_FEE` có giá (theo chốt 57) để báo giá không còn 0đ.
- **Nghiệm thu:** phiếu có thao tác dịch vụ → tiền công đúng danh mục; làn chỉ kiểm tra có dòng phí.
- **Tham chiếu:** BE-P3-53; FLOW 5.5; BE-WS-16 (nguồn giá).

### BE-WS-29 [P1] — Đồng bộ duyệt hạng mục → task khi Job Card đã tạo

- **Hiện tại:** `ReceptionService.approveItem` chỉ cập nhật item, không chạm `job_tasks` (`ReceptionService.java:470-501`); mapping `approval_status` chỉ chạy một lần lúc tạo Job Card (`JobCardService.java:429-437`) → khách duyệt sau khi tạo vẫn `PENDING_APPROVAL`, quản đốc không phân công được.
- **Cần làm:** khi item `ACCEPTED/REJECTED`, cập nhật task có `source_request_item_id = itemId`: `ACCEPTED→APPROVED`, `REJECTED→REJECTED` (hoặc `CANCELLED`), giải phóng/khóa phân công tương ứng; ghi change log.
- **Tham chiếu:** BE-P3-55; FLOW 5.8.

### BE-WS-30 [P2] — Giữ cả mô tả và ghi chú chẩn đoán khi sinh task

- **Hiện tại:** `task.notes = description ?? diagnosisNote`, nên nhập cả hai thì mất ghi chú chẩn đoán (`JobCardService.java:392`).
- **Cần làm:** ghép cả hai (mô tả + “Kết quả chẩn đoán: …”) hoặc tách trường riêng; không đổi dữ liệu cũ.
- **Tham chiếu:** FLOW 5.6.

---

## 5B. Bảo hành & triệu hồi (FE đã dựng luồng, BE còn thiếu)

### BE-WS-31 [P0] — Nguồn chi trả theo từng hạng mục (`billing_party`)

- **Hiện tại:** `job_tasks` không có nguồn chi trả; mọi task đều vào báo giá/tiền công. FE đang đánh dấu việc bảo hành/triệu hồi bằng `task_type = RECALL` hoặc tiền tố `[BẢO HÀNH]`/`[TRIỆU HỒI]` và 0đ — chỉ là quy ước hiển thị, BE không hiểu.
- **Cần làm:**
  - `job_tasks.billing_party VARCHAR(16) NOT NULL DEFAULT 'CUSTOMER'` (`CUSTOMER / WARRANTY / RECALL`), nhận khi tạo/sửa task; task `WARRANTY/RECALL` bắt buộc 0đ và không chờ khách duyệt.
  - `job_cards.billing_mode` suy ra: `CUSTOMER_PAY` (có ít nhất 1 task khách trả), `WARRANTY_ONLY`, `RECALL_ONLY`, `MIXED` (chính sách + phát sinh khách trả).
  - Tổng báo giá/tiền công/hoá đơn chỉ cộng task `CUSTOMER`; task chính sách vẫn phân công/thi công/QC bình thường nhưng không xuất hiện trong danh sách khách duyệt.
  - `checkout` với Job Card `WARRANTY_ONLY/RECALL_ONLY` cho tổng 0đ hợp lệ; `MIXED` chỉ thu phần `CUSTOMER`.
  - Trả `billingParty` từng task + `billingMode` trong DTO Job Card.
- **Nghiệm thu:** Job Card triệu hồi chỉ có task 0đ ⇒ báo giá tổng 0đ, không có dòng khách duyệt; Job Card có phát sinh ⇒ khách chỉ thấy/duyệt dòng khách trả.

### BE-WS-32 [P0] — Gắn Job Card với chiến dịch triệu hồi + ghi nhận hoàn tất

- **Hiện tại:** `recall_campaign_vins` có trạng thái mời/hoàn tất nhưng **không liên kết Job Card**; `checkStaffRecallByVin` chỉ đọc; không có API ghi nhận đã xử lý xong. Bàn giao xong Job Card không cập nhật chiến dịch.
- **Cần làm:**
  - `job_cards.recall_campaign_id`, `job_cards.recall_campaign_vin_id` (nullable, FK); nhận ở `from-reception/from-appointment`; validate VIN thuộc chiến dịch, chiến dịch `ACTIVE` (hoặc cho phép chiến dịch đã đóng kèm cảnh báo).
  - Khi Job Card `COMPLETED` (bàn giao xong) và có `recall_campaign_vin_id` → cập nhật `recall_campaign_vins.completion_status = COMPLETED`, `completed_at`, `job_card_number` trong cùng transaction, idempotent.
  - `INSPECT_AND_REPLACE/REPLACE_ALL` cần liên kết phiếu xuất kho phụ tùng thu hồi (Parts service) trước khi cho hoàn tất; thiếu phụ tùng → chặn 409 kèm mã.
  - `GET /recalls/campaigns/{id}/affected-vehicles` bổ sung `jobCardNumber/completedAt`; trả `recallCampaign` trong DTO Job Card.
- **Nghiệm thu:** hoàn tất Job Card triệu hồi ⇒ VIN chuyển “Đã xử lý” trên trang chiến dịch; xử lý lặp không tạo trùng.

### BE-WS-33 [P0] — Gắn claim bảo hành với Job Card + kiểm hạn/KM phía server

- **Hiện tại:** `warranty_claims` không có `job_card_id`, không có luồng duyệt; FE tự gọi `POST /warranty-claims` rồi đánh dấu task `[BẢO HÀNH]`. Không có kiểm tra chính sách (hạn bảo hành/hạn mức km) ở server.
- **Cần làm:**
  - `job_cards.warranty_claim_id` (nullable, FK) + `warranty_claims.job_card_id`; nhận khi tạo Job Card hoặc gắn sau; một claim mở chỉ gắn một Job Card đang mở.
  - API xác định chính sách: `GET /vehicles/{vin}/warranty-policy` trả `eligible`, `endDate`, `kmLimit`, `currentMileage`, `kmRemaining`, `reason`; server kiểm lại khi tạo Job Card bảo hành — hết hạn/vượt km → 422 `WARRANTY_EXPIRED` (trừ khi có override quản lý + lý do).
  - Vòng đời claim: `OPEN → PENDING_APPROVAL → APPROVED/REJECTED → COMPLETED/CLOSED`; chỉ `WARRANTY_SPECIALIST` (hoặc manager) duyệt; task bảo hành chỉ thi công khi claim `APPROVED` (hoặc cho phép song song kèm cảnh báo — cần chốt).
  - Tái sử dụng claim đang mở theo VIN (idempotent) thay vì tạo trùng; snapshot `warranty_end_date` tại thời điểm tiếp nhận để phiếu in giữ đúng căn cứ.
  - Tổng tiền bảo hành chi trả trả riêng (không nằm trong số khách phải trả) để Finance đối soát công nợ với hãng.
- **Nghiệm thu:** xe hết hạn bảo hành → tạo Job Card `WARRANTY_CLAIM` trả 422; claim APPROVED → task bảo hành phân công được; claim REJECTED → task không vào thi công, cố vấn chuyển khách trả.

### BE-WS-34 [P0] — Báo giá/quyết toán 0đ và bàn giao cho Job Card chính sách

- **Hiện tại:** `checkout` bắt buộc quotation `APPROVED` (`JobCardService.java:834-840`); `handover` chỉ chạy từ `PAYMENT_PENDING`; FE phải gọi `INTAKE→QUOTED→CUSTOMER_APPROVED` thủ công rồi mô phỏng thu tiền. Với Job Card chỉ có việc bảo hành/triệu hồi, không có khoản khách trả nên không thể lập báo giá/thu tiền theo luồng thường.
- **Cần làm:**
  - Cho `INTAKE → CUSTOMER_APPROVED` (bỏ `QUOTED`) khi `billing_mode = WARRANTY_ONLY/RECALL_ONLY`, tương tự nhánh gói bảo dưỡng (BE-WS-13), ghi status history nguồn `POLICY_PREAPPROVED`.
  - `POST /job-cards/{id}/checkout` với job chính sách: không cần quotation khách duyệt; tạo hoá đơn tổng 0đ (hoặc chỉ phần `CUSTOMER` nếu `MIXED`) và chuyển `PAYMENT_PENDING`.
  - `handover` với hoá đơn 0đ: không yêu cầu `FINANCE_CASHIER` xác nhận thu tiền; cho `PAYMENT_PENDING → COMPLETED` trực tiếp, ghi audit “miễn thu theo chính sách”.
  - Giữ nguyên luồng cũ khi `billing_mode = CUSTOMER_PAY` hoặc `MIXED` có phần khách trả.
  - Áp quyền xem phiếu theo BE-WS-05 cho cả job chính sách (KTV chỉ thấy khi được phân công).
- **Nghiệm thu:** Job Card triệu hồi 0đ đi trọn `INTAKE → CUSTOMER_APPROVED → IN_PROGRESS → QC → PAYMENT_PENDING → COMPLETED` không cần báo giá khách; Job Card có phát sinh vẫn chặn checkout khi phần khách trả chưa duyệt/thanh toán.

### BE-WS-35 [P1] — DTO chính sách cho Reception/Job Card, thay marker FE

- **Hiện tại:** FE mang `verifyBranch`, `recallCampaignId/Name`, `recallRemedyType`, `warrantyClaimId`, `warrantyEndDate`, `verifiedAt`, `verifyNote`, `customerPayExtras` trong marker `[WORKSHOP-FLOW]`; dữ liệu chính sách không được BE lưu/kiểm.
- **Cần làm:**
  - `GET /receptions/{id}/service-policy?vin=` (hoặc gộp trong DTO Reception) trả: danh sách chiến dịch triệu hồi chứa VIN (ACTIVE trước), trạng thái bảo hành + hạn/km, claim đang mở; FE bỏ bước tự suy đoán.
  - `POST /job-cards/from-reception` nhận `policyBranch (WARRANTY/RECALL)`, `recallCampaignId`, `warrantyClaimId`, `customerPayExtras`; server validate và lưu cột thật (BE-WS-31/32/33), trả lại trong `JobCardResponse`.
  - Ghi `verified_by/verified_at` và lý do chọn nhánh vào change log; không nhận nhánh/claim từ body nếu không khớp chính sách server đã xác định (trừ quyền override).
  - Phiếu bàn giao/PDF dùng dữ liệu cột thật thay marker; bỏ parser marker khi BE đã trả đủ field.
- **Nghiệm thu:** tạo Job Card bảo hành/triệu hồi từ reception có DTO chính sách; reload trang vẫn giữ đúng nhánh/claim/chiến dịch mà không cần marker.

---

## 5C. Bổ sung sau rà soát tài liệu kiểm tra (mới thêm 11/12)

### BE-WS-36 [P1] — Đổi gói/hệ thống tại quầy trước khi bàn giao

- **Hiện tại:** chưa có endpoint đổi gói/hệ thống gắn trên Reception; FE chỉ giữ draft và chốt vào marker khi bàn giao. BE-WS-20 mới có "đổi gói **sau** bàn giao".
- **Cần làm:** `PATCH /api/v1/workshop/receptions/{id}/inspection` nhận gói/hệ thống mới khi Reception `CHECKING/WAITING/RECEIVED` (trước khi tạo Job Card); tính lại `inspection_fee_quoted` theo quote API; ghi audit người/thời điểm + giá cũ/mới; 409 nếu Job Card đã tạo hoặc gói không active.
- **Nghiệm thu:** đổi gói tại quầy trước bàn giao → phí tạm thu và phiếu bàn giao cập nhật đúng; gọi sau khi đã có Job Card → 409.
- **Tham chiếu:** INSPECTION 4.2.

### BE-WS-37 [P1] — Mở rộng `POST /appointments` nhận gói kiểm tra + validate

- **Cần làm:** `POST /api/v1/workshop/appointments` nhận `inspectionPackageId`, `inspectionSystemCodes`, `requestMode`; lưu snapshot gói/hệ thống/phí dự kiến; trả 422 `INVALID_INSPECTION_PACKAGE` khi gói không active/không đúng dòng xe, 422 `INVALID_INSPECTION_SYSTEMS` khi thiếu hệ thống bắt buộc hoặc mã hệ thống không tồn tại.
- **Hiện tại:** BE chỉ có `requestMode` (đã làm ở `2ead83e`); gói/hệ thống chưa được lưu, FE phải gửi qua marker.
- **Nghiệm thu:** đặt lịch gói `ALL` và `CHOOSE_MULTIPLE`; thiếu hệ thống → 422; đặt lịch hợp lệ → DTO lịch hẹn trả đúng gói/hệ thống/phí.
- **Tham chiếu:** INSPECTION 4.2, 9.

### BE-WS-38 [P2] — Chính sách hoàn/huỷ phí kiểm tra

- **Cần làm:** cấu hình chính sách khi gói đã thu nhưng khách huỷ trước khi kiểm tra (hoàn toàn phần / theo % / không hoàn); ghi lý do và người xử lý; hoá đơn điều chỉnh/credit note liên kết Finance. Không hard-code trong FE.
- **Hiện tại:** chưa có quy tắc hay trường lưu; FE chưa có thao tác huỷ gói.
- **Tham chiếu:** INSPECTION 5.7.

### BE-WS-39 [P1] — Migration & backfill cho luồng kiểm tra

- **Cần làm:**
  1. Migration tạo bảng danh mục gói/nhóm/hạng mục/giá/rule + seed 3 gói mẫu (Tổng quát/Chuyên đề/Chuyên sâu) và nhóm/hạng mục (dữ liệu demo, không seed lại catalog xe).
  2. Thêm cột `job_cards.resolution`, `request_mode`, `promised_at`, `inspection_*`; `job_tasks.inspection_group_code`, `approval_origin`; `service_request_items.approval_origin/reason/decided_at`; backfill một lần từ marker `[WORKSHOP-FLOW]` cho Job Card đang mở, có log và checksum.
  3. Thêm `INSPECTING`/`INSPECTION_COMPLETED` vào enum/CHECK và cập nhật test chuyển trạng thái.
  4. Giữ tương thích: Job Card cũ không có gói vẫn chạy luồng sửa chữa hiện tại; cột mới nullable/default an toàn.
  5. Không chạy lại seed catalog xe/SQL cũ.
- **Nghiệm thu:** migrate trên bản sao DB 17 chạy một lần, không lỗi; Job Card cũ mở được; backfill khớp số marker đã quét.
- **Tham chiếu:** INSPECTION 2.4, 8.

### BE-WS-40 [P1] — Bộ test bắt buộc cho luồng kiểm tra

- **Cần làm (đưa vào CI, không chỉ unit mock):**
  1. Đặt lịch gói `ALL`/`CHOOSE_MULTIPLE`; thiếu hệ thống → 422.
  2. Đổi gói tại quầy trước và sau khi chốt tiếp nhận (BE-WS-36/20).
  3. Nhập kết quả đủ/thiếu; sửa sau khi khách chốt → 409.
  4. Chốt `INSPECTION_ONLY`: phí đúng, trạng thái `INSPECTION_COMPLETED`, không sinh báo giá.
  5. Chốt `REPAIR`: áp đúng %/số tiền, sinh hạng mục sửa không trùng, đi tiếp luồng báo giá.
  6. Override phí: đúng quyền, có lý do, audit đầy đủ.
  7. Uỷ quyền phát sinh: tạo → khách duyệt/từ chối → chặn làm việc khi chưa duyệt.
  8. Race: hai staff chốt cùng lúc; hai lần tạo repair tasks; khách duyệt sau khi job đã đóng.
  9. Báo cáo PDF: đúng snapshot giá, không lộ dữ liệu nội bộ.
  10. Phân quyền: staff không có quyền override; customer không xem Job Card người khác.
  11. Job Card 0đ bảo hành/triệu hồi đi trọn luồng không cần cashier (BE-WS-34).
- **Tham chiếu:** INSPECTION 9; SERVICE_TYPES 4.

### BE-WS-41 [P1] — Endpoint cổng khách cho báo cáo kiểm tra

- **Cần làm:** bổ sung API customer (xác thực theo chủ xe, chỉ trả dữ liệu của mình):
  - `GET /api/v1/customer/job-cards/{id}/inspection-report` — kết quả + phí + khuyến nghị (chỉ sau nghiệm thu/chốt).
  - `POST /api/v1/customer/job-cards/{id}/inspection-resolution` — chọn chỉ kiểm tra / đồng ý sửa.
  - `POST /api/v1/customer/job-cards/{id}/authorizations/{authId}/decision` — duyệt/từ chối phát sinh.
  - `POST /api/v1/customer/receptions/{id}/items/{itemId}/approval` — duyệt hạng mục lẻ (nếu cần).
- **Hiện tại:** WS-18/19 mô tả nghiệp vụ nhưng chưa có path cổng khách; FE customer đang đọc dữ liệu staff.
- **Nghiệm thu:** khách chỉ xem được Job Card của mình; quyết định phản ánh sang staff trong cùng transaction; người khác → 403/404.
- **Tham chiếu:** INSPECTION 4.5, 6.

### BE-WS-42 [P1] — `modelCode` chuẩn hoá + chặn dòng xe ngoài danh mục

- **Cần làm:**
  - `GET /vehicles/mine` trả `modelCode` đã chuẩn hoá (FE hiện map theo tên `model`).
  - `POST /appointments` từ chối 422 kèm mã lỗi rõ khi dòng xe ngoài `VehicleModelCodes.SUPPORTED`.
  - Seed lại xe demo thuộc dòng hỗ trợ (kể cả Fortuner/Corolla Cross/Veloz Cross) trên DB test; dữ liệu demo hiện có Yaris Cross/Raize/Wigo/Land Cruiser Prado không hỗ trợ.
- **Hiện tại:** §7 chỉ nhắc chuẩn hoá `modelCode`; phần seed và 422 đặt lịch chưa có trong danh sách việc.
- **Tham chiếu:** INSPECTION 12.1b.

---

## 6. Tồn đọng cũ đã đối chiếu code (vẫn mở)

| Mã cũ | Nội dung | Trạng thái code hiện tại | Ưu tiên |
|---|---|---|---|
| BE-P3-01 | Công khai GET bảng giá | `GET /maintenance-packages`, `/service-operations` vẫn `authenticated()` (`SecurityConfig.java:135-138`) | P2 |
| BE-P3-02 | Trả phụ tùng của gói bảo dưỡng | Không có entity/API đọc `maintenance_package_model_parts` | P2 |
| BE-P3-03 | Chốt VAT/ý nghĩa giá | Chưa có field `vatIncluded`/quyết định | P2 (nghiệp vụ) |
| BE-P3-06 | KTV tạo hạng mục phát hiện | `POST .../tasks` vẫn chỉ advisor/foreman (`SecurityConfig.java:170`); `technician-tasks` đã có | P1 (gộp BE-WS-06) |
| BE-P3-07 | Sửa/xoá task; chặn DRAFT ở nguồn | PATCH task có cho advisor/foreman, chưa cho KTV; khách vẫn đọc được quotation DRAFT (`ServiceQuotationService.getByJobCard`) | P1/P2 |
| BE-P3-08 | Task nháp, quản đốc chốt | Chưa có trạng thái `DRAFT`/`confirmed_by` | P2 |
| BE-P3-09 | Báo giá phát sinh/điều chỉnh | Chưa có `quotation_type`/`parent_quotation_id`; báo giá vẫn tổng luỹ kế | P1 (gộp BE-WS-19) |
| BE-P3-11 | Chỉ KTV đổi trạng thái task | Advisor/foreman vẫn được `status/complete` (`SecurityConfig.java:178-180`) | P1 |
| BE-P3-12 | Danh sách cố vấn/quản đốc | Chưa có `GET /personnel`; FE không còn dùng | P3 |
| BE-P3-13 | QC fail quay lại thi công | Không có `QC_PENDING → IN_PROGRESS`, task `FINISHED` không mở lại | P1 |
| BE-P3-14 | Finance xác nhận thu tiền dịch vụ | Handover hóa đơn > 0 gọi `FinancePaymentVerifier`; adapter hiện fail-closed 503 do Finance chưa có API. Chưa xác minh thanh toán thật | P1 |
| BE-P3-15 | Gửi nhắc bảo dưỡng | Chỉ có GET reminders, không có POST/`remindedAt` | P2 |
| BE-P3-17 | Tải KTV theo ca | Không có `GET /technicians/workload` | P2 |
| BE-P3-18 | Trạng thái `WAITING_PARTS` | Không có | P2 |
| BE-P3-19 | Loại khoang & tay nghề KTV | Không có `bay_type`/skills | P2 |
| BE-P3-20 | Bảng điều độ khoang × giờ | Không có `dispatch-board`/`planned_start/end` | P2 |
| BE-P3-21 | Roster tuần + mapping tài khoản ↔ KTV | Không có API; FE lưu localStorage | P2 |
| Auto-assign | Gợi ý KTV/khoang tự động | Không có | P3 (tuỳ chọn) |

> Nhóm BE-P3-47…55 (09/12) đã đối chiếu: 47/48/49 → BE-WS-21; 50 → BE-WS-17; 51 → BE-WS-06; 52 → BE-WS-27; 53 → BE-WS-28; 54 → dòng BE-P3-12; 55 → BE-WS-29; 46 → BE-WS-08…12.

## 7. Không thuộc workshop-service

- **Parts service (P0/P1):** xem `PARTS_SERVICE_WORKSHOP_BE_NOTES.md` (Docker/migration/seed, `job_card_parts` vs `part_reservations`, contract lỗi 409, hoàn trả, backorder, catalog lookup, reservation hết hạn, service-to-service auth).
- **Identity/Vehicle:** xác thực danh bạ khách (BE-WS-26); `modelCode` trong `GET /vehicles/mine` + chặn dòng xe khi đặt lịch (BE-WS-42).
- **Thông báo/realtime:** feed thông báo khách (`GET /customer/notifications`, read/read-all, badge theo menu, SSE/WebSocket) — INSPECTION 12.3, 11.8.

## 8. Câu hỏi cần chốt trước khi code

1. KTV phụ có giờ công riêng hay chia đôi giờ công hạng mục (ảnh hưởng lương)?
2. Thay KTV giữa chừng: chỉ task chưa bắt đầu đổi theo tổ mới, task `IN_PROGRESS` giữ người cũ?
3. `WAITING_PARTS` có xoá `primary_bay_id` hay chỉ đánh dấu khoang trống để giữ lịch sử?
4. Có phân biệt “thợ chính cố định theo khoang” với “KTV chính của xe”; BE có cảnh báo khi giao xe cho KTV ngoài khoang?
5. Sửa chữa chung: KTV ghi kết quả trực tiếp trên Job Card hay quản đốc nhập thay?
6. Khách duyệt một phần báo giá `GENERAL_REPAIR`: mục bị từ chối giữ ở version hiện tại hay tạo version mới?
7. **Nguồn giá kiểm tra:** dùng `service_operations` mã `INSPECTION_FEE` (chốt 57) hay bảng gói/giá theo hệ thống (tài liệu 11/12)? Cần chốt trước BE-WS-16.
8. Khi khách đã có portal và báo giá đang `SENT_TO_CUSTOMER`, staff có được ghi nhận duyệt hộ (`COUNTER`) không? (chốt 66 đang chặn → 409 `CUSTOMER_ACTION_REQUIRED`).
9. Reception sau bàn giao: thêm trạng thái `HANDED_OFF/CLOSED` hay giữ `RECEIVED` + cờ `handed_off_at`?
10. Job Card bảo hành: claim phải `APPROVED` trước khi thi công, hay cho chạy song song khi claim `PENDING_APPROVAL`?
11. Job Card `MIXED` (chính sách + khách trả): một hoá đơn tách dòng người trả, hay hai chứng từ (hoá đơn khách + đề nghị thanh toán hãng)?
12. Gói kiểm tra nên tách `service_type = INSPECTION_PACKAGE` hay giữ biến thể lịch hẹn như hiện tại?

## 9. Bằng chứng & giới hạn

- Đối chiếu code tại HEAD `fcdb045`; commit BE cuối `2ead83e`; không có thay đổi backend trong working tree.
- Điểm code chính: `JobCardController.java:72-119`, `JobCardService.java:244-294/367-437/649-694/834-895`, `JobTaskService.java:250-382/481-521`, `SecurityConfig.java:170-180`, `ServiceQuotationService.java:68-122/202-259`, `ReceptionService.java:433-521/897-900`, `VehicleService.java:83-113`, `AppointmentResponseDTO.java`, `ReceptionItemDTO.java`, `ServiceRequestItem.java`.
- Không chạy Maven/test/build, không gọi DB, không khởi động service trong đợt này; các mục “nghiệm thu” là đề xuất kiểm thử, chưa có bằng chứng runtime.
- FE chỉ chạy `npx tsc --noEmit` (exit 0) sau các đợt sửa 11/12; không phải kiểm thử chức năng.
- Phụ lục D của `HUONG_DAN_QUY_TRINH_KIEM_TRA_THEO_GOI_2026-12-11.md` đã map: gói/giá → BE-WS-16; kết quả + nghiệm thu → BE-WS-18; trạng thái → BE-WS-17; duyệt hộ tại quầy → BE-WS-11; PDF → BE-WS-18; tra cứu VIN/doanh thu/quyền override → BE-WS-20; khoá & audit → BE-WS-18/20. Bổ sung đợt này: đổi gói tại quầy → BE-WS-36; đặt lịch gói → BE-WS-37; hoàn phí → BE-WS-38; migration → BE-WS-39; test → BE-WS-40; cổng khách → BE-WS-41; dòng xe → BE-WS-42.
- Các tài liệu trước 08/12 (`WORKSHOP_BE_TASKS_P2_2026-12-01.md`, `WORKSHOP_BE_TODO_2026-11-21.md`, ghi chú cổng khách 11/16) chỉ rà các mục còn mở và gộp vào §6; chưa kiểm lại từng dòng đã đóng.

## 10. Bản đồ 4 loại dịch vụ → việc BE

| Loại dịch vụ | Việc BE chính |
|---|---|
| Bảo dưỡng định kỳ | BE-WS-13, 14, 15, 28, 27, 29 |
| Sửa chữa chung | BE-WS-08…12, 27, 29, 30 |
| Kiểm tra theo gói | BE-WS-16…20, 36…42, 27, 28 |
| Bảo hành / Triệu hồi | BE-WS-31…35, 21, 05, 34 |

Chi tiết luồng từng loại: `WORKSHOP_SERVICE_TYPES_BE_2026-12-11.md`.
