# Workshop Reception — nghiệp vụ, API và kiểm thử

> **Cập nhật:** 2026-12-19
> **Phạm vi:** khách tại quầy, lịch hẹn, tiếp nhận xe, chẩn đoán sơ bộ, hạng mục yêu cầu và bàn giao sang Job Card (đồng bộ tới migration `049`).

Reception là hồ sơ tiếp nhận tại xưởng, tách biệt với Appointment và Job Card. Đặt lịch không tự tạo Reception; check-in chỉ tạo Reception, không tự tạo Job Card hoặc cho phép sửa chữa. Xem thêm tài liệu tổng thể tại [appointment-feature.md](./appointment-feature.md).

## Mục lục

- [Luồng tổng thể](#1-luồng-tổng-thể)
- [Trạng thái và quy tắc](#2-trạng-thái-và-quy-tắc-nghiệp-vụ)
- [API](#3-api)
- [Hạng mục và quyền quyết định](#4-hạng-mục-và-quyền-quyết-định)
- [Điều kiện chốt nhận xe](#5-điều-kiện-chốt-nhận-xe)
- [Ảnh tiếp nhận](#6-ảnh-tiếp-nhận)
- [Bàn giao sang Job Card](#7-bàn-giao-sang-job-card)
- [Schema và migration](#8-schema-và-migration)
- [Kiểm thử và xác minh](#9-kiểm-thử-và-tình-trạng-xác-minh)
- [Giới hạn](#10-các-giới-hạn-cần-theo-dõi)

## 1. Luồng tổng thể

```text
Khách / lịch hẹn
       │
       ├── khách có lịch ──► tra cứu lịch ──► check-in
       │
       └── khách tại quầy ─► tra cứu/tạo hồ sơ khách ─► walk-in
                                                    │
                                                    ▼
             WAITING ◄──► CHECKING ──► ghi chẩn đoán sơ bộ
                                  │
                                  ├── hạng mục + duyệt của khách
                                  ├── checklist, ảnh, công-tơ-mét, mức nhiên liệu
                                  ▼
                               RECEIVED
                                  │
                                  ▼
                      Job Card / Job Tasks được tạo riêng
```

### Trách nhiệm từng đối tượng

| Đối tượng | Trách nhiệm |
| --- | --- |
| `Appointment` | Giữ lịch, loại dịch vụ, `requestMode`, thời điểm đến và lịch sử liên hệ |
| `Reception` | Ghi nhận xe/khách đã đến, kiểm tra ban đầu, hạng mục yêu cầu, checklist và xác nhận bàn giao |
| `JobCard` | Theo dõi lệnh việc sau khi Reception được chốt `RECEIVED` |
| `JobTask` | Biểu diễn từng công việc, chẩn đoán, hạng mục gói hoặc phần phát sinh cần duyệt |

Với lịch gói kiểm tra, `inspectionPackageCode` và `inspectionSystemCodes` là dữ liệu typed được lưu qua Appointment → Reception → Job Card; không lấy marker trong `note` làm nguồn sự thật.

## 2. Trạng thái và quy tắc nghiệp vụ

```text
CHECKING ◄──► WAITING
    │             │
    ├──► RECEIVED ◄┘
    └──► CANCELLED
```

- Reception mới ở `CHECKING`, hoặc `WAITING` nếu snapshot sức chứa bay đang đầy. `WAITING` không giữ chỗ; khi chuyển lại `CHECKING`, backend kiểm tra sức chứa lần nữa.
- Chỉ `CHECKING`/`WAITING` được chốt `RECEIVED` hoặc hủy. Lịch Appointment được đổi sang `ARRIVED` cùng transaction với việc tạo Reception và lịch sử liên quan.
- Check-in lặp lại trả Reception đã liên kết thay vì tạo thêm bản ghi. Có thể tạo Reception mới từ lịch nếu Reception liên kết cũ đã `CANCELLED`.
- `RECEIVED` cần ít nhất một hạng mục chưa bị hủy/từ chối. Với yêu cầu chỉ kiểm tra chưa có hạng mục, hệ thống tạo `DIAGNOSTIC` để tránh nhận xe với yêu cầu rỗng.
- Việc tạo Job Card là bước riêng: chỉ Reception `RECEIVED` mới đủ điều kiện; Job Card mở trùng theo Reception hoặc VIN bị chặn.
- Chẩn đoán hạng mục (`NOT_STARTED`, `IN_PROGRESS`, `COMPLETED`) độc lập với việc khách cho phép sửa chữa. Hạng mục `OUT_OF_SCOPE` bị từ chối ngay từ đầu.

## 3. API

Base URL: `http://localhost:8084/api/v1/services`

| Method | Endpoint | Quyền | Mục đích |
| --- | --- | --- | --- |
| `GET` | `/receptions?status=&date=&vin=&page=1&size=20` | `SERVICE_ADVISOR`, `FOREMAN_QC` | Danh sách/lọc Reception; phân trang 1-based |
| `GET` | `/receptions/appointments/lookup?appointmentCode=` | `SERVICE_ADVISOR`, `FOREMAN_QC` | Tìm lịch theo mã; cũng nhận đúng một bộ lọc `phone`, `licensePlate` hoặc `vin` |
| `GET` | `/receptions/appointments?...` | `SERVICE_ADVISOR`, `FOREMAN_QC` | Alias tương thích cho tra cứu lịch |
| `POST` | `/receptions/check-in` | `SERVICE_ADVISOR`, `FOREMAN_QC` | Tạo Reception từ Appointment |
| `POST` | `/receptions/walk-ins` | `SERVICE_ADVISOR`, `FOREMAN_QC` | Tiếp nhận khách không có Appointment; `customerId` bắt buộc |
| `GET` | `/receptions/mine` | `CUSTOMER` | Danh sách Reception thuộc khách đăng nhập |
| `GET` | `/receptions/{receptionId}` | Customer sở hữu, `SERVICE_ADVISOR`, `FOREMAN_QC` | Đọc chi tiết và các hạng mục |
| `GET` | `/receptions/{receptionId}/history` | Customer sở hữu, `SERVICE_ADVISOR`, `FOREMAN_QC` | Lịch sử trạng thái |
| `POST` | `/receptions/{receptionId}/items` | `SERVICE_ADVISOR`, `FOREMAN_QC` | Thêm hạng mục yêu cầu |
| `PATCH` | `/receptions/{receptionId}/items/{itemId}/diagnosis` | `SERVICE_ADVISOR`, `FOREMAN_QC` | Cập nhật tiến độ kiểm tra hạng mục |
| `PATCH` | `/receptions/{receptionId}/items/{itemId}/approval` | Customer sở hữu xe | Khách chấp nhận/từ chối hạng mục chờ duyệt |
| `POST` | `/receptions/{receptionId}/items/{itemId}/cancel` | `SERVICE_ADVISOR`, `FOREMAN_QC` | Hủy hạng mục với lý do |
| `PATCH` | `/receptions/{receptionId}/preliminary-diagnosis` | `SERVICE_ADVISOR`, `FOREMAN_QC` | Ghi triệu chứng, phát hiện và hướng kiểm tra sơ bộ |
| `PATCH` | `/receptions/{receptionId}/vehicle` | `SERVICE_ADVISOR`, `FOREMAN_QC` | Sửa biển số/thông tin xe trước khi chốt |
| `POST` | `/receptions/{receptionId}/start-checking` | `SERVICE_ADVISOR`, `FOREMAN_QC` | Chuyển `WAITING` sang `CHECKING` khi còn sức chứa |
| `POST` | `/receptions/{receptionId}/waiting` | `SERVICE_ADVISOR`, `FOREMAN_QC` | Chuyển `CHECKING` sang `WAITING` |
| `POST` | `/receptions/{receptionId}/received` | `SERVICE_ADVISOR`, `FOREMAN_QC` | Chốt tiếp nhận và xác nhận bàn giao xe |
| `POST` | `/receptions/{receptionId}/cancel` | `SERVICE_ADVISOR`, `FOREMAN_QC` | Hủy Reception mở với lý do |
| `POST` | `/receptions/{receptionId}/intake-images` | `SERVICE_ADVISOR`, `FOREMAN_QC` | Upload ảnh tiếp nhận |
| `GET` | `/receptions/{receptionId}/intake-images` | Customer sở hữu, `SERVICE_ADVISOR`, `FOREMAN_QC` | Liệt kê ảnh |
| `POST` | `/customers/counter` | `SERVICE_ADVISOR`, `FOREMAN_QC` | Tạo khách mới tại quầy qua Identity |
| `GET` | `/customers?phone=&name=&page=1&size=20` | `SERVICE_ADVISOR`, `FOREMAN_QC` | Tìm khách tại quầy |
| `POST` | `/job-cards/from-reception/{receptionId}` | `SERVICE_ADVISOR`, `FOREMAN_QC`, `MANAGER`, `GM`, `ADMIN`, `SERVICE_MANAGER` | Tạo Job Card từ Reception đã `RECEIVED` |

### Tạo khách tại quầy và walk-in

`POST /customers/counter` chuyển yêu cầu sang Identity để tạo hồ sơ khách không cần tài khoản portal. Số điện thoại được chuẩn hóa (bỏ khoảng trắng, `+84` thành `0`) và phải có 10 chữ số bắt đầu bằng `0`; số sai định dạng trả `400 INVALID_PHONE`. Khách đã có số điện thoại tương ứng được trả idempotent (`200`, `created=false`); khách mới trả `201`, `created=true`. `GET /customers` cần `phone` hoặc `name`; thiếu cả hai trả `400 CUSTOMER_SEARCH_REQUIRED`, kích thước trang tối đa 20.

Walk-in tiếp tục dùng `ReceptionWalkInRequest` với `customerId` bắt buộc. Tạo khách và tạo Reception là hai thao tác riêng: trước tiên tạo/tìm hồ sơ khách, sau đó truyền đúng `customerId` vào request walk-in. API không tự tạo customer ID giả hoặc tự đăng ký tài khoản portal.

### Chẩn đoán sơ bộ

Request mẫu:

```http
PATCH /api/v1/services/receptions/{receptionId}/preliminary-diagnosis
```

```json
{
  "symptoms": "Có tiếng kêu khi phanh",
  "findings": "Chưa xác định nguyên nhân; cần kiểm tra má và đĩa phanh",
  "checks": ["Độ mòn má phanh", "Tình trạng đĩa phanh"]
}
```

Chỉ cho cập nhật khi Reception `CHECKING` hoặc `WAITING`. Cần có ít nhất một trường triệu chứng, phát hiện hoặc hướng kiểm tra để đủ điều kiện tạo Job Card cho `GENERAL_REPAIR`. `checks` tối đa 20 mục. Response trả `preliminarySymptoms`, `preliminaryFindings`, `preliminaryChecks`, `diagnosedBy`, `diagnosedAt`.

Khi bàn giao `GENERAL_REPAIR`, hệ thống tạo task `DIAGNOSIS` 0đ/`NOT_REQUIRED`. Task chẩn đoán phải hoàn tất và có ghi chú kết quả trước khi Job Card chuyển `QUOTED`. Findings được chuyển thành task `REPAIR` nguồn `DIAGNOSIS_FINDING`, trạng thái chờ duyệt; liên kết nguồn chống tạo trùng.

### Gói kiểm tra và báo cáo có cấu trúc

- Reception response giữ `inspectionPackageCode` và `inspectionSystemCodes` sau khi tiếp nhận; bàn giao Job Card không cần đọc marker note để khôi phục lựa chọn.
- Job Card có gói kiểm tra tạo report cùng các item theo nhóm hệ thống. Item hỗ trợ `PASS`, `NEEDS_WORK`, `NOT_CHECKED`, findings và measurements JSONB.
- KTV cập nhật report item được giao; `FOREMAN_QC` nghiệm thu qua `PATCH /job-cards/{jobCardId}/inspection-reports/{reportId}/foreman-accept`. Sau khi `ACCEPTED`, report bị khóa.
- `POST /job-cards/{jobCardId}/inspection-reports/{reportId}/generate-repair-tasks` tạo task `REPAIR` chờ duyệt cho item `NEEDS_WORK`, idempotent theo `report_item_id`.
- Phí/giảm giá theo gói được tính từ catalog backend. Report acceptance không đồng nghĩa khách đã duyệt báo giá hoặc đã thanh toán.

### Warranty Specialist: policy và Recall

- Tra chính sách: `GET /vehicles/{vin}/warranty-policy` trả `eligible`, `endDate`, `kmLimit`, `currentMileage`, `kmRemaining`, `reason`.
- Quản lý warranty policy: `GET/POST/PUT/PATCH /admin/warranty-policies[/{code}[/active]]`.
- Quản lý recall campaign và VIN ảnh hưởng: `/admin/recall-campaigns`, `/admin/recall-campaigns/{id}`, `/admin/recall-campaigns/{id}/vins[/{vinId}]`.
- Các API quản lý chính sách/campaign/VIN nêu trên cho `ADMIN` và `WARRANTY_SPECIALIST`; quyền được chặn ở security config/controller.
- Khi tạo Job Card Warranty, server kiểm lại hạn ngày/km (8/8 dòng xe đã seed trong `warranty_policies` ở migration `042`); trường hợp không đủ điều kiện trả `422`. Override cần role quản lý và lý do được ghi audit. Task `WARRANTY` chỉ được phân công/thi công khi claim ở `APPROVED` (hoặc đã hoàn tất/chi trả).
- Handover hóa đơn 0đ policy-only không cần xác nhận thu tiền (kể cả khi có task `DIAGNOSIS` 0đ). Với hóa đơn dương (gồm cả `INSPECTION_ONLY` > 0đ với VAT `workshop.inspection.tax-rate`, mặc định `0.10`), hệ thống xác minh thanh toán qua `RestFinancePaymentVerifier` khi `WORKSHOP_FINANCE_ENABLED=true` (mặc định `false` dùng `UnavailableFinancePaymentVerifier` fail-closed `503`).
- Sau khi sửa xong, nhân viên có thể lập Warranty hoặc Recall Claim trực tiếp từ Job Card (`POST /warranty-claims/from-job-card/{jobCardId}`, tự tổng hợp công + phụ tùng; `RECALL` miễn kiểm tra hạn bảo hành), gửi hãng (`submit-oem`), nhận chi trả (`payout-oem` hỗ trợ cả `APPROVED` và `COMPLETED`, mở trọn vòng đời `APPROVED -> COMPLETED -> PAID -> CLOSED`), và theo dõi phụ tùng thu hồi (`/warranty-claims/{claimId}/returned-parts`, `/returned-parts`). Recall VIN được cập nhật hoàn tất cùng transaction handover.

## 4. Hạng mục và quyền quyết định

- Hạng mục có thể thuộc `MAINTENANCE_PACKAGE`, `OPERATION`, `REPAIR`, `DIAGNOSTIC`, `PARTS` hoặc loại được hỗ trợ khác. Khi bàn giao sang Job Card, hệ thống tra catalog `service_operations` (ưu tiên đúng model xe, fallback `model IS NULL`) cho cả `REPAIR`/`DIAGNOSTIC`: nếu có `itemCode` thì tra trực tiếp theo mã; nếu `itemCode` rỗng thì chuẩn hóa `name_snapshot` (bỏ dấu tiếng Việt, gộp khoảng trắng, lowercase) và chỉ tự map khi khớp **chính xác duy nhất 1 dòng** trong catalog.
- Chuẩn hóa 5 loại dịch vụ qua `WorkshopServiceTypes` (`PERIODIC_MAINTENANCE`, `GENERAL_REPAIR`, `INSPECTION_PACKAGE`, `WARRANTY_CLAIM`, `RECALL_SERVICE` / `RECALL`) khớp CHECK constraint migration `041`. Walk-in có `inspectionPackageCode` tự nhận `INSPECTION_PACKAGE`; có `MAINTENANCE_PACKAGE` tự nhận `PERIODIC_MAINTENANCE`.
- Hạng mục trong gói bảo dưỡng có `approvalOrigin=IN_PACKAGE`, `approvalStatus=NOT_REQUIRED`; hạng mục phát sinh ngoài gói có nguồn `RECEPTION_ADDON` và cần khách duyệt.
- Hạng mục khách duyệt tại Reception chỉ được chấp nhận/từ chối bởi Customer sở hữu xe. Từ chối cần reason; API đặt `repairAuthorized=true` đúng khi trạng thái là `ACCEPTED`.
- Appointment `GENERAL_REPAIR` yêu cầu `requestMode=INSPECTION` hoặc `REPAIR_ON_REQUEST`. Nếu `INSPECTION`, operation `INSPECTION_FEE` được gắn vào lịch theo catalog; không nhận giá từ client.
- Gói kiểm tra có danh mục riêng, nhưng được chuyển vào Job Card qua Reception; mỗi nhóm được chọn sinh một task `DIAGNOSIS`/`NOT_REQUIRED`. Chi tiết giá và resolution nằm trong [appointment-feature.md](./appointment-feature.md).

## 5. Điều kiện chốt nhận xe

`POST /receptions/{receptionId}/received` cần dữ liệu bàn giao hợp lệ:

- Có tên người bàn giao, odometer không âm và fuel level hợp lệ.
- Có checklist ngoại thất không rỗng.
- Nhân viên xác nhận khách đã ký/đồng ý.
- Có ít nhất một hạng mục chưa bị hủy/từ chối (hoặc flow tự thêm `DIAGNOSTIC` cho chỉ kiểm tra).

Nếu khách không ký hoặc không đủ điều kiện nhận xe, không chốt `RECEIVED`; dùng thao tác hủy kèm lý do. Sau khi nhận xe, thông tin bàn giao và ảnh bị khóa; các cập nhật chẩn đoán và approval vẫn theo endpoint riêng.

## 6. Ảnh tiếp nhận

API nhận tối đa 10 ảnh, mỗi ảnh tối đa 5 MiB; hỗ trợ JPEG, PNG và WebP. Backend xác thực MIME khai báo với chữ ký file trước khi lưu. Metadata được liên kết Reception; chỉ nhân viên có quyền upload, còn Customer chỉ đọc ảnh thuộc Reception của mình. Giới hạn này áp dụng cho Reception; endpoint ảnh của Job Card có contract riêng.

## 7. Bàn giao sang Job Card

`POST /api/v1/services/job-cards/from-reception/{receptionId}` chỉ nhận Reception `RECEIVED`; việc check-in lịch hẹn hoặc tạo walk-in không tự gọi endpoint này. Job Card sao chép VIN/khách, odometer, mức nhiên liệu, ghi chú, loại dịch vụ (chuẩn hóa theo `WorkshopServiceTypes`), các request item còn hiệu lực và **toàn bộ ảnh tiếp nhận từ `reception_intake_photos` sang `job_card_intake_photos` + `job_cards.intake_images`** (BE-WS-07, cũng áp dụng khi tạo từ Appointment có Reception liên kết). Nó ghi `handedOffAt`/`handedOffBy` để áp dụng quyền nhìn thấy Job Card theo vai trò.

Với request `GENERAL_REPAIR`, thiếu mọi dữ liệu chẩn đoán sơ bộ trả `422 PRELIMINARY_DIAGNOSIS_REQUIRED`. Dữ liệu liên kết claim bảo hành hoặc recall campaign VIN được kiểm tra ở phía server khi Job Card được tạo. Job Card mở trùng theo Reception/VIN trả conflict; không tạo bản sao.

## 8. Schema và migration

| Migration | Thay đổi liên quan |
| --- | --- |
| `022_workshop_reception.sql` | Bảng Reception, request item, lịch sử và dữ liệu tiếp nhận |
| `026_workshop_step1_fixes_and_job_card.sql` | Ràng buộc Reception/Job Card mở, source/approval item-task và audit Job Card |
| `027_workshop_step3_enhancements.sql` | Hỗ trợ WebP và dữ liệu check-in/đúng giờ Appointment |
| `029_workshop_request_mode_and_appointment_reminders.sql` | `request_mode`, lịch sử nhắc Appointment và operation `INSPECTION_FEE` |
| `030_workshop_vehicle_dispatch_and_job_card_visibility.sql` | Phân công cấp xe và thời điểm/người bàn giao Job Card |
| `031_workshop_diagnosis_inspection_packages_and_item_approval.sql` | Chẩn đoán sơ bộ Reception, approval origin, gói kiểm tra và trạng thái mới |
| `032_workshop_policy_billing_warranty_recall.sql` | Billing party/mode và liên kết claim/campaign trên Job Card |
| `033_workshop_admin_master_data.sql` | Skill tags, nhóm hệ thống trong gói kiểm tra và warranty policy catalog |
| `034_workshop_inspection_reports_typed_selection.sql` | Typed selection Appointment/Reception và inspection report/items |
| `035_workshop_warranty_claim_status_audit.sql` | Người cập nhật, thời điểm và lý do đổi trạng thái Warranty Claim |
| `036_workshop_pre_delivery_accessories.sql` | Phụ kiện trước bàn giao (Sales ↔ Workshop) |
| `038_workshop_delivery_sync.sql` | Checkpoint và bản ghi đồng bộ xe đã bàn giao từ Sales |
| `039_workshop_warranty_oem_settlement.sql` | Quyết toán OEM cho Warranty Claim (`oem_ref`, `approved_amount`, `paid_at`, `oem_submitted_at`) |
| `040_workshop_catalog_repair_operations.sql` | Thao tác sửa chữa catalog (`CABIN_AIR_FILTER_REPLACEMENT`, `FRONT_BRAKE_PAD_REPLACEMENT`) |
| `041_workshop_normalize_type_constraints.sql` | Chuẩn hóa CHECK constraint cho 5 loại dịch vụ |
| `042_workshop_model_codes_and_warranty_policies.sql` | Chuẩn hóa `model_code` và seed đủ 8/8 dòng xe cho gói bảo dưỡng & `warranty_policies` |
| `043_workshop_backfill_handoff_and_demo_dispatch.sql` | Backfill `handed_off_at`/`handed_off_by` và phiếu mẫu điều phối `JC-DEMO-DISPATCH-001` |
| `044_workshop_quotation_tax_rate.sql` | Cột `tax_rate` tường minh trên `service_quotations` |
| `045_workshop_vehicle_ownership_history.sql` | Lịch sử chuyển chủ xe (`vehicle_ownership_history`) |
| `046_workshop_warranty_recall_claim_fields.sql` | `claim_type` (`WARRANTY`/`RECALL`), `claimed_amount`, `labor_amount`, `parts_amount` trên `warranty_claims` |
| `047_workshop_warranty_returned_parts.sql` | Quản lý phụ tùng thu hồi (`warranty_returned_parts`) |
| `048_workshop_dt16_seed_300_vins_and_recall.sql` | Seed 300 VIN phủ 8/8 dòng xe + chiến dịch triệu hồi 50 VIN `RC-2026-TAKATA-01` |
| `049_workshop_p2_operations_and_tech_uuid.sql` | Thao tác đặc thù 4 dòng xe còn lại và tách UUID `tech.staff02` sang `11111111-1111-4111-8111-111111111113` |

Cần áp dụng đầy đủ migrations theo thứ tự đến `049` trước khi chạy bản build mới với Hibernate `ddl-auto: validate`.

## 9. Kiểm thử và tình trạng xác minh

Lệnh kiểm thử module:

```powershell
mvn -f backend/pom.xml -pl workshop-service -am test
```

Kết quả Maven suite gần nhất (2026-12-19): **477 tests run, 0 failures, 0 errors, 3 skipped (`BUILD SUCCESS`)**. Đây là unit/MockMvc với dependency giả lập; kiểm thử tích hợp end-to-end với DB Docker và các service liên quan cần chạy riêng sau khi áp dụng migrations `036`–`049` và bật cấu hình môi trường tương ứng.

## 10. Các giới hạn cần theo dõi

1. Xác minh thanh toán Finance phụ thuộc cấu hình `WORKSHOP_FINANCE_ENABLED=true` và `FINANCE_SERVICE_URL`; đồng thời cần team Finance bổ sung cộng `totalInspectionFee` trong `WorkshopFinanceSourceReader` cho báo giá có phí kiểm tra > 0đ.
2. Walk-in/customer counter phụ thuộc Identity Service; cần bảo đảm Identity sẵn sàng và dữ liệu tài khoản nhân viên/role đúng ở môi trường tích hợp (`tech.staff02` dùng UUID `...1113`, không trùng `...1112` của `warranty`).
3. Luồng Mobile/WebSocket authenticated cần được smoke end-to-end trên image mới nhất.
4. Gửi SMS/Zalo/email nhắc lịch hoặc mời Recall chưa tích hợp nhà cung cấp ngoài; API hiện ghi nhận kết quả tác nghiệp.
5. Mã phụ tùng triệu hồi `AIRBAG-MODULE-01` (Mockoon OEM & migration `048`) cần được team Parts bổ sung vào danh mục `mekong_parts` để test trọn luồng reserve/backorder triệu hồi.
