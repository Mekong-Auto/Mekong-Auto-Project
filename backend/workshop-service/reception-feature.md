# Workshop Reception — nghiệp vụ, API và kiểm thử

> **Cập nhật:** 2026-12-14
> **Phạm vi:** khách tại quầy, lịch hẹn, tiếp nhận xe, chẩn đoán sơ bộ, hạng mục yêu cầu và bàn giao sang Job Card.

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
- Khi tạo Job Card Warranty, server kiểm lại hạn ngày/km; trường hợp không đủ điều kiện trả `422`. Override cần role quản lý và lý do được ghi audit. Task `WARRANTY` chỉ được phân công/thi công khi claim `APPROVED`.
- Handover hóa đơn 0đ policy-only không cần xác nhận thu tiền. Với hóa đơn dương, verifier hiện fail-closed bằng `503 FINANCE_PAYMENT_VERIFICATION_UNAVAILABLE` cho tới khi Finance có API đối chiếu thanh toán. Recall VIN và claim duyệt được cập nhật hoàn tất cùng transaction handover.

## 4. Hạng mục và quyền quyết định

- Hạng mục có thể thuộc `MAINTENANCE_PACKAGE`, `OPERATION`, `REPAIR`, `DIAGNOSTIC`, `PARTS` hoặc loại được hỗ trợ khác. Giá/giờ công operation được lấy từ catalog server-side và lưu snapshot.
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

`POST /api/v1/services/job-cards/from-reception/{receptionId}` chỉ nhận Reception `RECEIVED`; việc check-in lịch hẹn hoặc tạo walk-in không tự gọi endpoint này. Job Card sao chép VIN/khách, odometer, mức nhiên liệu, ghi chú, loại dịch vụ và các request item còn hiệu lực. Nó ghi `handedOffAt`/`handedOffBy` để áp dụng quyền nhìn thấy Job Card theo vai trò.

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

Migration 032 đã được áp dụng trong lượt kiểm chứng local/dev lịch sử; schema đọc ngày 2026-12-14 có 033–034 nhưng chưa có cột audit của 035. Cần áp dụng migration 035 trước khi chạy code mới. Không có xác nhận áp dụng production.

## 9. Kiểm thử và tình trạng xác minh

Lệnh kiểm thử module:

```powershell
mvn -B -ntp -pl workshop-service -am test
```

Kết quả Maven suite gần nhất (2026-12-14): **294/294**, 0 failure/error/skipped. Đây là unit/MockMvc với dependency giả lập; không phải full E2E qua database hoặc container.

Lượt smoke lịch sử xác nhận container `mekong-workshop-service` healthy và Hibernate `ddl-auto: validate` với schema 032; Warranty-only/Recall-only 0đ hoàn tất, fixture được dọn. Lượt đó không bao phủ migrations 033–035. Chưa có bằng chứng hiện tại Hibernate validate trên PostgreSQL 17 với migration 035, hay full E2E xuyên suốt bốn service flows. Không coi smoke cũ là nghiệm thu Finance hoặc production.

## 10. Các giới hạn cần theo dõi

1. Hóa đơn hiện là DTO, chưa lưu bền vững. Hóa đơn dương bị chặn handover `503 FINANCE_PAYMENT_VERIFICATION_UNAVAILABLE` đến khi có Finance verifier; đường 0đ không cần collection.
2. Walk-in/customer counter phụ thuộc Identity Service; cần bảo đảm Identity sẵn sàng và dữ liệu tài khoản nhân viên/role đúng ở môi trường tích hợp.
3. Luồng Mobile/WebSocket authenticated chưa được xác minh end-to-end trên image mới nhất.
4. Gửi SMS/Zalo/email nhắc lịch hoặc mời Recall chưa tích hợp nhà cung cấp; API hiện chỉ ghi nhận kết quả tác nghiệp.
5. Các luồng appointment batch và tìm khách cần được kiểm tra lại với FE trên đúng phiên bản triển khai.
6. Smoke tạo Job Card Recall có thể có task campaign song song với request item Reception; cần rà nghiệp vụ khi hai yêu cầu cùng mô tả một công việc để tránh task trùng ngoài ý muốn.
