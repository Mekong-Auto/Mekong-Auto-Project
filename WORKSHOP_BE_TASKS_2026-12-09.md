# Workshop BE — đối chiếu cập nhật 2026-12-09

Tài liệu tiếp nối [WORKSHOP_BE_TASKS_2026-12-08.md](WORKSHOP_BE_TASKS_2026-12-08.md). Ngày 2026-12-09 kiểm tra lại việc BE workshop đã triển khai các mục **BE-P3-22…39** theo tài liệu 08/12 hay chưa, trên code tại HEAD `b40e31e` (merge `01a24ab` vào `feature/sv07-staff-portal`, working tree sạch).

Phạm vi và giới hạn:

- **Chỉ đọc source BE**, không sửa file backend. Phần lớn kết luận dưới đây là kiểm tra code + diễn tập SQL; **cuối ngày 09/12 đã được người dùng duyệt chạy thật** (dọn Job Card trùng VIN, áp 026/027, rebuild image, smoke) — kết quả ghi tại **mục 7**.
- Trước khi chạy thật, container `mekong-workshop-service` chạy image build **2026-12-08 08:46 +07** và DB `mekong_workshop` **chưa áp dụng migration 026/027**; đã diễn tập bằng `ROLLBACK` trước khi thực thi.

## 1. Bảng đối chiếu BE-P3-22…39

| Mã | Yêu cầu (08/12) | Trạng thái | Bằng chứng code | Ghi chú cho FE |
|---|---|---|---|---|
| 22 | Danh sách phiếu tiếp nhận cho staff + `details` khi `OPEN_RECEPTION_EXISTS` | **Đã đáp ứng** (thiếu `stats`) | `ReceptionController.java:59` (`GET /api/v1/services/receptions`), `ReceptionService.java:187` (lọc `status` dạng danh sách phẩy, `date`, `vin`, page 1-based, size ≤ 100), `ReceptionListResponseDTO.java` trả `data`, `totalElements`, `meta.total`; `ReceptionService.java:859` trả `details {receptionId, receptionNumber, appointmentId, status, jobCardId?, jobCardNumber?}` | Dùng được `GET /receptions?status=CHECKING,WAITING` thay lối tắt `?receptionId=`; banner 409 FE đã có nút mở phiếu/JC từ `details`; `meta.total` đủ đếm Dashboard, **chưa có** `/receptions/stats` |
| 23 | Tạo Job Card từ phiếu RECEIVED | **Đã đáp ứng** | `JobCardController.java:61` (`POST /job-cards/from-reception/{receptionId}`, 201/200 idempotent); `JobCardService.java:244` yêu cầu RECEIVED, chặn JC mở theo reception và theo VIN, copy odo/fuel/note, lưu `reception_id`; `JobCardService.java:367` copy item trừ CANCELLED/REJECTED | Hạng mục `PENDING_APPROVAL` **vẫn được tạo task** với `approvalStatus=PENDING_APPROVAL` (không chặn tạo Job Card) — đã chốt 53 là rule chốt |
| 25 | Check-in lại lịch khi phiếu cũ CANCELLED | **Đã đáp ứng** (chọn hướng "tạo phiếu mới") | `ReceptionService.java:263-321`: tìm phiếu CANCELLED, tạo phiếu mới, ghi history `REOPENED` kèm mã phiếu cũ | BE **không trả 409**; FE sẽ nhận **phiếu mới**. Bỏ nhánh cảnh báo "phiếu đã huỷ" đã làm tạm 08/12 |
| 26 | Lệch mã model giữa validate và dữ liệu xe | **Đã đáp ứng** | `AppointmentService.java:133/192/217` dùng `VehicleModelCodes.SUPPORTED`; `VehicleModelCodes.java` chuẩn hoá hoa/thường, `_`→`-`, `HILUX-REVO`→`HILUX`; migration `026` chuẩn hoá `customer_vehicles`, `service_operations`, giá gói bảo dưỡng | FE không cần tạo xe test `HILUX-REVO` nữa sau khi DB migrate |
| 27 | Lý do huỷ optional + map 415 + CORS | **Đã đáp ứng** (CORS còn caveat) | `AppointmentActionRequest.java:5` chỉ còn `@Size(max=1000)`; `GlobalExceptionHandler.java:51` map 415 `UNSUPPORTED_MEDIA_TYPE`; CORS đọc `${WORKSHOP_CORS_ALLOWED_ORIGINS}` (`application.yml:7`, compose dòng 380), mặc định gồm `localhost:5173-5175,8081`, `127.0.0.1:5173-5175`, `localhost:19006` | Gửi `{}` hợp lệ. **`127.0.0.1:5176` vẫn chưa có** trong allowlist — FE dev dùng 5173–5175 hoặc đặt env `WORKSHOP_CORS_ALLOWED_ORIGINS` |
| 28 | Tra lịch hẹn tiếp nhận theo VIN | **Đã đáp ứng** | `ReceptionController.java:54` thêm `vin`; `ReceptionService.java:135-160` vẫn bắt đúng 1 tiêu chí, so khớp chính xác sau `normalizeVin` | FE đã thêm lựa chọn **Số VIN** vào dropdown tra cứu (09/12) |
| 29 | NO_SHOW từ PENDING_CONFIRMATION | **Đã đáp ứng** | `AppointmentService.java:326-338` nhận cả `PENDING_CONFIRMATION` và `CONFIRMED`, giữ điều kiện sau giờ hẹn | — |
| 30 | Ngưỡng NO_SHOW cấu hình được | **Một phần** | `AppointmentService.java:73` `@Value("${workshop.appointment.no-show-grace-minutes:15}")`, env `WORKSHOP_APPOINTMENT_NO_SHOW_GRACE_MINUTES` (`application.yml:12`, compose) | Ngưỡng **chưa trả trong DTO lịch hẹn** → FE vẫn phải hard-code khi hiển thị (đã chốt 52: BE thêm vào DTO) |
| 31 | Ghi nhận đến sớm/trễ | **Đã đáp ứng** | `AppointmentService.java:309-318` tính `earlyMinutes`/`lateMinutes`/`punctualityStatus` (EARLY/ON_TIME/LATE) khi check-in; DTO lịch hẹn + history có field; migration `027` thêm 3 cột + CHECK | Ngưỡng "trễ" dùng `workshop.appointment.arrival-tolerance-minutes` (mặc định 15), tách khỏi grace NO_SHOW |
| 32 | Chuyển CHECKING → WAITING | **Đã đáp ứng** | `ReceptionController.java:145` `POST /{receptionId}/waiting`; `ReceptionService.java:598` yêu cầu đang CHECKING (`RECEPTION_NOT_CHECKING`) và ghi history `RETURNED_TO_WAITING` | FE có thể bỏ ẩn nút "Chờ phụ tùng" |
| 33 | RECEIVED phải có ≥ 1 hạng mục | **Đã đáp ứng** | `ReceptionService.java:640-643` trả **422 `RECEPTION_ITEM_REQUIRED`** | Hiển thị đúng câu lỗi khi chốt RECEIVED rỗng |
| 34 | Ảnh WEBP | **Đã đáp ứng** | `MinioStorageService.java:22` thêm `image/webp`; migration `027` thay CHECK `ck_reception_intake_photos_content_type` gồm webp | FE đã cho phép chọn WEBP (09/12) |
| 35 | Chặn trùng phiếu mở đủ phạm vi | **Đã đáp ứng** (đã áp 026 ngày 09/12) | `ReceptionService.java:829-857` chặn thêm: RECEIVED chưa có Job Card, và Job Card còn mở theo VIN; migration `026` đã tạo `ux_receptions_appointment_active`, `ux_job_cards_open_reception`, `ux_job_cards_open_vin` sau khi dọn 13 card trùng | Sau migrate, tạo phiếu mới cùng VIN khi đang mở sẽ bị 409 kèm `details` |
| 36 | Walk-in khách vãng lai | **Chưa đáp ứng** | `ReceptionWalkInRequest.java:12` vẫn `@NotNull UUID customerId`; không có API tra/tạo khách | FE giữ ô UUID tạm; xem mục 10 (41–43) và chốt 55–56 |
| 37 | VIN optional + hạng mục REPAIR/DIAGNOSTIC khi đặt lịch | **Chưa đáp ứng** | `AppointmentCreateRequest.java:13` vẫn `@NotBlank @Size(17,17)`; `AppointmentService.java:503-544` chỉ nhận `MAINTENANCE_PACKAGE`/`OPERATION` | FE giữ nguyên form hiện tại |
| 38 | Trạng thái khung giờ theo ngày | **Đã đáp ứng** | `AppointmentController.java:51` `POST /appointments/availability/day`; `AppointmentDayAvailabilityDTO` trả `date`, `slotIntervalMinutes`, `slots[]` (mỗi slot có `status`/`reason`) | Thay vòng gọi ~18 request/lần bằng 1 request |
| 39 | "Chỉ kiểm tra" vs "Sửa chữa theo yêu cầu" | **Chưa đáp ứng** (chỉ có heuristic ghi chú) | Không có `requestMode`/`INSPECTION` trên DTO lịch hẹn (grep toàn service = 0); `ReceptionService.java:1019-1026` nhận diện chú thích `[CHỈ KIỂM TRA]`/`INSPECTION` để tạo item `CUSTOMER_INSPECTION`; `JobCardService.java:401` fallback task `DIAGNOSIS` | FE giữ UI mới nhưng BE **không phân biệt được** hình thức, không có phí kiểm tra (đã chốt 57–58) |

Tổng hợp: **13 mục đạt** (22, 23, 25, 26, 27, 28, 29, 31, 32, 33, 34, 35, 38), **1 mục một phần** (30 — ngưỡng cấu hình được nhưng chưa trả trong DTO), **4 mục chưa đạt** (24, 36, 37, 39).

## 2. Trạng thái runtime trước khi chạy thật (bằng chứng thô)

- `docker inspect docker-workshop-service`: image tạo `2026-12-08T01:46:26Z` (08:46 +07); commit workshop mới nhất trong chuỗi BE P3 là tối 08/12 → **image cũ**, `GET /api/v1/services/receptions` trên container hiện trả 404 dù code HEAD đã có endpoint.
- DB `mekong_workshop` thiếu object của 026/027: `job_cards.reception_id/vehicle_variant_id` = 0 cột, `service_appointments.early_minutes/late_minutes/punctuality_status` = 0 cột, CHECK ảnh chưa có `webp`, chưa có `job_card_change_logs` và các cột `job_tasks.task_type/approval_status/source_type`.
- Job Card mở trùng VIN trong dữ liệu demo (chặn unique index mới của 026):
  - `RL4BZ3CDX00000002`: 5 card mở (`JC-DEMO-FORTUNER-001` QC_PASSED + 4 card INTAKE ngày 01/12).
  - `RL4BZ3CDX00000041`: 8 card mở (7 INTAKE/QUOTED ngày 01/12 + `JC-20261204-1D12DD6F` QUOTED ngày 04/12).
  - `RL4BZ3CDXDEMA0001`: 3 card mở (2 INTAKE ngày 01/12 + `JC-20261204-B0CAAED1` QUOTED ngày 04/12).
  - Các VIN khác (0001, 0004–0009, DEMA0002) mỗi VIN đúng 1 card mở.
- **Diễn tập (đã chạy, đã ROLLBACK)**: dọn 13 card trùng → `UPDATE 13`, số nhóm VIN còn trùng = 0; áp 026 + 027 trong cùng transaction không lỗi, kiểm thấy đủ `reception_id`, `vehicle_variant_id`, `early_minutes/late_minutes/punctuality_status`, CHECK webp và 3 unique index; sau `ROLLBACK` kiểm lại `reception_id` = 0 cột, số card bị dọn = 0 → **DB chưa bị thay đổi**.

## 3. Thủ tục nghiệm thu runtime (đã thực thi ngày 2026-12-09 — kết quả ở mục 7)

Thứ tự đề nghị: (1) dọn card trùng → (2) áp `026` → (3) áp `027` → (4) rebuild workshop-service → (5) smoke.

### 3.1 SQL dọn 13 Job Card mở trùng VIN (in nguyên văn, đã diễn tập ROLLBACK)

```sql
BEGIN;

UPDATE public.job_cards
   SET status = 'CANCELLED',
       cancelled_reason = 'Dọn dữ liệu test trùng VIN trước migration 026 (2026-12-09)'
 WHERE job_card_number IN (
   'JC-20261201-FA1F50F9','JC-20261201-86BBACE4','JC-20261201-A25AC57F','JC-20261201-F8662AFE',
   'JC-20261201-ED9B608E','JC-20261201-E4F5BFA1','JC-20261201-0B7C3C69','JC-20261201-CE4E5CFF',
   'JC-20261201-177E345A','JC-20261201-74F5C2A6','JC-20261201-2E2E9294',
   'JC-20261201-7FC294D8','JC-20261201-C42BBF06'
 )
   AND status NOT IN ('COMPLETED','CLOSED','CANCELLED');

SELECT count(*) AS remaining_duplicate_vin_groups
  FROM (SELECT vin FROM public.job_cards
         WHERE status NOT IN ('COMPLETED','CLOSED','CANCELLED')
         GROUP BY vin HAVING count(*) > 1) d;

COMMIT;
```

Quy ước chọn giữ: VIN `…0002` giữ `JC-DEMO-FORTUNER-001` (QC_PASSED, dữ liệu demo); VIN `…0041` giữ `JC-20261204-1D12DD6F`; VIN `…DEMA0001` giữ `JC-20261204-B0CAAED1` (mới nhất, QUOTED). Kết quả diễn tập: còn 0 nhóm trùng; cần đạt đúng số này trước khi COMMIT.

### 3.2 Migration áp nguyên văn theo thứ tự

| Thứ tự | File | SHA-256 |
|---|---|---|
| 1 | `Data Mekong-Auto/postgresql/migrations/026_workshop_step1_fixes_and_job_card.sql` | `d4babbcc31b2048be2af65d34cbbbbafeffd01717b3b732fa914de7e21d7158c` |
| 2 | `Data Mekong-Auto/postgresql/migrations/027_workshop_step3_enhancements.sql` | `94cad1d0a0a302b1faf4b3549f8a7742a2c44ccb3c207c956fceb51783dd7961` |

026 gồm: unique index phiếu active theo appointment; chuẩn hoá model code + giá gói; `job_cards.reception_id/vehicle_variant_id` + 2 unique index mở; cột và CHECK mới cho `job_tasks`; bảng `job_card_change_logs`. 027 gồm: CHECK ảnh WEBP; 3 cột punctuality cho `service_appointments` và `appointment_history`.

### 3.3 Rebuild + smoke sau khi migrate

```powershell
docker compose -f devops/docker/docker-compose.yml build workshop-service
docker compose -f devops/docker/docker-compose.yml up -d --no-deps workshop-service
```

Smoke tối thiểu (base `/api/v1/services`, JWT staff):

1. `GET /receptions?status=CHECKING,WAITING` → 200, có `meta.total`.
2. `GET /receptions/appointments?vin=<VIN>` → đúng lịch hoặc rỗng, không 400.
3. `POST /appointments/availability/day` → danh sách slot kèm `status`.
4. Check-in lịch có phiếu CANCELLED → phiếu mới + history `REOPENED`.
5. `POST /receptions/{id}/waiting` khi đang CHECKING → WAITING; khi WAITING → 409 `RECEPTION_NOT_CHECKING`.
6. Chốt RECEIVED không có hạng mục → 422 `RECEPTION_ITEM_REQUIRED`.
7. Upload ảnh `image/webp` → 201.
8. `POST /job-cards/from-reception/{receptionId}` → 201, task mang `sourceType=RECEPTION_REQUEST`.
9. Check-in xe trùng VIN đang mở → 409 kèm `details.receptionId/jobCardId`.
10. `PATCH /appointments/{id}/cancel` với `{}` → 200; gửi sai Content-Type → 415.

## 4. Việc FE — trạng thái 2026-12-09

Đã xong:
- **BE-P3-22**: danh sách phiếu đang mở thay lối tắt; banner 409 có nút **Mở phiếu đang có** (kèm mã phiếu) và **Tới Job Card đang mở** khi `details.jobCardId`.
- **BE-P3-25**: bỏ nhánh "phiếu đã huỷ"; luôn điều hướng theo `response.id`.
- **BE-P3-28**: thêm tiêu chí **Số VIN** vào tra cứu lịch có thể tiếp nhận (tự viết hoa, tối đa 17 ký tự).
- **BE-P3-34**: cho phép `image/webp` khi tải ảnh hiện trạng.
- **BE-P3-27**: giữ lý do bắt buộc khi huỷ phiếu tại quầy cho có ngữ cảnh; API vẫn nhận rỗng.
- **BE-P3-38**: đã dùng endpoint khả dụng theo ngày.

Chờ BE (không phải việc FE làm được, theo dõi ở file booking/reception):
- **BE-P3-30** DTO ngưỡng thời gian, **BE-P3-24/36** tra/tạo khách, **BE-P3-37** item types, **BE-P3-39** `requestMode`. Khi BE xong FE đổi theo; hiện FE giữ tiền tố ghi chú và UUID khách nhập tay.
- **BE-P3-26** là việc dữ liệu seed (bỏ `HILUX-REVO`), không phải FE.

## 5. Đã chốt hướng (thay cho câu hỏi 52–60)

| # | Chốt |
|---|------|
| 52 | Có. DTO lịch hẹn trả `noShowGraceMinutes` và `arrivalToleranceMinutes` (số phút, int). FE bỏ hard-code 15 phút khi có field; thiếu field thì giữ 15 để tương thích. |
| 53 | Đúng chủ đích: hạng mục `PENDING_APPROVAL` vẫn tạo task ở trạng thái chờ duyệt, không chặn tạo Job Card. |
| 54 | Dọn Job Card trùng VIN chạy tay một lần trước khi tạo unique index (đã chạy 09/12). Migration 026 chỉ tạo index + guard báo lỗi rõ nếu còn trùng, không tự xoá dữ liệu production. |
| 55 | Làm cả hai: `POST /customers/counter` (tạo) + `GET /customers?phone=&name=` (tra). Walk-in dùng hướng B (mục 10). Response tra trả `customerId, fullName, phone, hasPortalAccount, lastVisitAt?` để autofill. |
| 56 | Có. DTO phiếu tạo mới từ lịch có phiếu `CANCELLED` trả thêm `reopenedFromReceptionCode` (nullable); FE hiển thị phụ "thay phiếu REC-…". |
| 57 | Field `requestMode` enum `INSPECTION \| REPAIR_ON_REQUEST`, bắt buộc khi `serviceType = GENERAL_REPAIR`. Phí kiểm tra dùng hạ tầng giá theo model sẵn có qua `service_operations` mã `INSPECTION_FEE` — không thêm bảng mới. |
| 58 | `INSPECTION`: khách duyệt báo giá sửa thì thêm task vào **cùng Job Card**, không mở phiếu mới. `REPAIR_ON_REQUEST`: chặn hạng mục ngoài danh sách ở bước **duyệt báo giá** (advisor xác nhận), không chặn ở tiếp nhận vì KTV có thể phát hiện thêm. |
| 59 | Chưa thêm `bayId`/`technicianId`; giữ capacity theo khoang. Khi chia nguồn lực sẽ thêm optional, không đổi contract hiện tại. |
| 60 | Không mở thêm origin. Dev dùng `localhost:5173–5175`; cần thêm thì đặt `WORKSHOP_CORS_ALLOWED_ORIGINS`, không hard-code `127.0.0.1`/5176. |

## 6. Bằng chứng và giới hạn

- Code đọc tại HEAD `b40e31e`; không có thay đổi backend nào trong đợt kiểm tra này.
- Các lệnh kiểm tra DB và diễn tập chạy trên container `mekong-postgres-17`, DB `mekong_workshop`; lần diễn tập trước khi được duyệt đều `ROLLBACK` (xác minh 0 thay đổi). Việc chạy thật sau đó nằm ở mục 7.
- Trước khi chạy thật đã chưa smoke HTTP được vì image workshop cũ và DB thiếu 026/027; sau khi người dùng duyệt, đã dọn dữ liệu, migrate, rebuild và smoke — kết quả ghi tại mục 7.

## 7. Kết quả chạy thật ngày 2026-12-09 (đã được người dùng duyệt)

Database `mekong_workshop` qua container `mekong-postgres-17`; JWT staff lấy từ `service.advisor` qua gateway `:8080`.

| Bước | Kết quả |
|---|---|
| Dọn Job Card trùng VIN (SQL mục 3.1) | `UPDATE 13`; card mở 24 → **11**; mỗi VIN `…0002`, `…0041`, `…DEMA0001` còn đúng 1 card mở (`JC-DEMO-FORTUNER-001`, `JC-20261204-1D12DD6F`, `JC-20261204-B0CAAED1`); nhóm trùng = 0 |
| Migration 026 | COMMIT thành công; có `job_cards.reception_id/vehicle_variant_id`, 3 unique index, cột + CHECK `job_tasks`, bảng `job_card_change_logs` |
| Migration 027 | COMMIT thành công; có `early_minutes/late_minutes/punctuality_status` trên `service_appointments` + `appointment_history`; CHECK ảnh đã gồm `image/webp` |
| Rebuild image workshop-service | Build Maven thành công (21.3s), image mới `docker-workshop-service:latest`; container healthy, `Started WorkshopServiceApplication in 12.274 seconds` (validate schema qua) |
| `GET /receptions?page=1&size=5` | **200**, trả `data`, `totalElements`, `meta.total=5`; item có `receptionNumber/status/vin/itemCount/checkingStartedAt` |
| `GET /receptions?status=CHECKING,WAITING` | **200** |
| `GET /receptions/appointments?vin=RL4BZ3CDX00000041` | **200**, trả 2 lịch theo VIN (không cần biết biển số/SĐT) |
| `POST /appointments/availability/day` | Thiếu `customerId` → **400 `CUSTOMER_ID_REQUIRED`**; gửi kèm `customerId` + `vin` + `date` → **200**, `slotIntervalMinutes=30`, mỗi slot có `status`/`reason` |
| `PATCH /appointments/{id}/cancel` sai Content-Type | **415 `UNSUPPORTED_MEDIA_TYPE`** |
| `POST /job-cards/from-reception/{id}` trên phiếu CHECKING | **409 `RECEPTION_NOT_RECEIVED`**, không tạo dữ liệu |
| `POST /receptions/{id}/waiting` (CHECKING) | **200**, trạng thái WAITING; gọi lại khi WAITING → **409 `RECEPTION_NOT_CHECKING`**; `start-checking` → **200**, trả về CHECKING |
| `POST /receptions/{id}/received` với phiếu 0 hạng mục | **422 `RECEPTION_ITEM_REQUIRED`**; kiểm DB vẫn `CHECKING`, `received_at` null (không ghi dở) |
| DTO lịch hẹn | Có `arrivedAt/earlyMinutes/lateMinutes/punctualityStatus` (bản ghi cũ trước 027 để null, đúng kỳ vọng) |

Chưa chạy được trong đợt này (thiếu dữ liệu phù hợp hoặc sẽ tạo rác không có API xoá):

- BE-P3-25: demo DB không có lịch hẹn nào gắn phiếu CANCELLED để check-in lại.
- BE-P3-34: upload WEBP thật cần phiếu phù hợp; thao tác tạo bản ghi ảnh không có API xoá — dừng ở bằng chứng code + CHECK constraint.
- BE-P3-35: cần lịch hẹn thứ hai cùng VIN đang có phiếu mở để thấy `details`; DB demo chỉ có một lịch cho VIN đó (check-in sẽ trả lại phiếu cũ theo idempotent).
- BE-P3-23 luồng dương (tạo Job Card từ phiếu RECEIVED) và 30 (trả ngưỡng trong DTO): 23 chưa có phiếu RECEIVED sạch để thử; 30 code chưa có field.

Lưu ý phát sinh cho FE: `RECEPTION_NOT_CHECKING` trả **409** (không phải 422); `availability/day` của staff **bắt buộc `customerId`** trong body (giống `availability` hiện tại).

## 8. Bổ sung 2026-12-09 — nhắc khách lịch hẹn (BE-P3-40)

Bối cảnh: banner "Cần nhắc" ở trang Lịch hẹn hiện chỉ tính theo thời gian (lịch hôm nay trong 60 phút trước giờ hẹn hoặc đã quá giờ, trạng thái `PENDING_CONFIRMATION`/`CONFIRMED`). Cố vấn gọi khách xong **không có chỗ ghi "đã nhắc"**, nên banner vẫn đếm lại và nhiều cố vấn có thể gọi trùng cùng một lịch. Ảnh chụp 09/12: lịch `APT-20261209-577EA0A6…` (13:30, Test Smoke) vẫn "Chưa xác nhận" dù đã gọi.

Đề nghị:

- **Lưu vết nhắc khách**: bảng `appointment_reminders` (`id`, `appointment_id` FK, `channel` PHONE/SMS/ZALO, `result` CONFIRMED/NO_ANSWER/CALLBACK_LATER/WRONG_NUMBER, `note`, `reminded_by`, `reminded_at`) + index `(appointment_id, reminded_at DESC)`; hoặc nếu chỉ cần lần cuối thì 3 cột trên `service_appointments`. Khuyến nghị bảng log để giữ lịch sử nhiều lần gọi.
- **API**: `POST /api/v1/services/appointments/{id}/remind` (quyền `SERVICE_ADVISOR`/`FOREMAN_QC`), body `{channel, result, note?}`; chỉ nhận lịch `PENDING_CONFIRMATION`/`CONFIRMED`, ghi thêm `appointment_history` event `REMINDED`.
- **DTO lịch hẹn** trả `lastRemindedAt`, `lastRemindedBy`, `lastReminderResult`, `reminderCount` (và nên trả cờ `reminderDue` để FE không tự tính cửa sổ).
- **Quy tắc banner**: loại lịch đã nhắc trong N phút (mặc định 60, cấu hình) hoặc đã nhắc kể từ lần đổi giờ gần nhất; nếu hai cố vấn nhắc sát nhau, trả 409 `REMINDER_RECENT` kèm người/thời điểm nhắc trước.

FE tạm từ 09/12 (chưa có API): nút **Đã nhắc** ở banner và trong drawer, lưu `localStorage` (`staff-appointment-reminders`, tự xoá sau 3 ngày, gắn với `appointmentDate` nên đổi giờ là mất hiệu lực), hiện chip "Đã nhắc HH:mm · người nhắc" và nút "Bỏ đánh dấu nhắc"; lịch đã đánh dấu bị loại khỏi banner/tab "Cần nhắc". Hạn chế: chỉ trên trình duyệt đã đánh dấu, không đồng bộ giữa máy/cố vấn.

## 9. Ghi nhận 2026-12-09 — hình thức "Chỉ kiểm tra" / "Sửa chữa theo yêu cầu" (BE-P3-39)

Bối cảnh: khách chọn "Chỉ kiểm tra" ở form đặt lịch nhưng staff hiển thị "Sửa chữa chung". Nguyên nhân: `requestMode` chỉ dùng trong UI, payload chỉ gửi `serviceType='GENERAL_REPAIR'` cho cả hai hình thức (`ServiceBookingPage.tsx:64/80/237`), và BE chỉ nhận 3 mã `PERIODIC_MAINTENANCE/GENERAL_REPAIR/RECALL` (`AppointmentService.java:586`). BE **không có** trường hình thức (BE-P3-39 vẫn "chưa đáp ứng"); chỉ có heuristic đọc chú thích.

FE tạm đã làm (thuần FE, không sửa BE):

- **Form khách** (`ServiceBookingPage.tsx`): khi chọn nhánh "Kiểm tra – sửa chữa theo yêu cầu", ghi tiền tố `[Chỉ kiểm tra]` / `[Sửa chữa theo yêu cầu]` vào đầu `note` gửi BE. Tiền tố viết thường/hoa lẫn lộn không sao — `ReceptionService.isInspectionRequest` (`ReceptionService.java:1014-1020`) tự `toUpperCase` và tìm `[CHỈ KIỂM TRA]`/`INSPECTION`, nên check-in từ lịch này **vẫn tự sinh hạng mục `CUSTOMER_INSPECTION`** như heuristic sẵn có; tiền tố "Sửa chữa theo yêu cầu" chỉ để staff đọc, không kích hoạt rule nào.
- **Lịch hẹn staff** (`AppointmentsPage.tsx`): đọc tiền tố trong `note` (không phân biệt hoa/thường), hiển thị cột "Dịch vụ" và drawer đúng "Chỉ kiểm tra"/"Sửa chữa theo yêu cầu"; cột đổi tên **"Dịch vụ · Yêu cầu khách"** hiện luôn nội dung khách ghi (2 dòng + tooltip), drawer có khối **"Yêu cầu của khách"** (trống thì ghi "Khách không ghi chú thêm."), ẩn phần tiền tố khỏi nội dung để không lặp.
- **Bộ lọc mới** cạnh bộ lọc trạng thái: `Tất cả dịch vụ / Bảo dưỡng định kỳ / Sửa chữa chung / Chỉ kiểm tra / Sửa chữa theo yêu cầu / Xử lý triệu hồi`; "Sửa chữa chung" chỉ còn lịch GENERAL_REPAIR không có tiền tố; nút **Bỏ lọc** reset cả bộ lọc dịch vụ. Ô tìm kiếm đã có sẵn trường `note` nên gõ "kiểm tra" cũng ra.
- Kiểm: `npm run type-check` staff + customer sạch; lint staff không phát sinh lỗi mới (customer còn 1 lỗi cũ ở `PartOrderModal.tsx`, không liên quan). **Chưa smoke runtime** luồng đặt lịch→check-in sau thay đổi này.

Đã chốt (thay câu 61):

- BE-P3-39 backfill từ `note` ngay trong migration: `[Chỉ kiểm tra]` → `INSPECTION`, `[Sửa chữa theo yêu cầu]` → `REPAIR_ON_REQUEST`; giữ heuristic `isInspectionRequest` song song **1 phase phát hành** rồi bỏ. FE bỏ đọc `note`, chuyển bộ lọc sang `requestMode` khi DTO có field.

## 10. BE cần làm — phục vụ khách hoàn toàn mới (2026-12-09)

Hiện trạng: đặt lịch hộ và walk-in đều bắt buộc `customerId`; chưa có API tra/tạo khách tại quầy → khách chưa có hồ sơ không được phục vụ.

### BE-P3-41 — Tạo khách tại quầy
- API: `POST /api/v1/services/customers/counter`; xử lý ở identity-service (chốt 62), workshop-service chỉ gọi nội bộ.
- Quyền: `SERVICE_ADVISOR`, `FOREMAN_QC`. Body: `{ "fullName": "≤100 ký tự", "phone": "SĐT", "email": "tuỳ chọn" }`.
- Chuẩn hoá `phone`: bỏ khoảng trắng, `+84` → `0`, đúng 10 số bắt đầu bằng `0`.
- Response `201`: `{ "customerId": uuid, "fullName", "phone", "hasPortalAccount": false, "created": true }`.
- SĐT đã có hồ sơ: idempotent, trả `200` cùng shape với `created: false` (không 409) — chốt 64.
- Lỗi: `400 INVALID_PHONE`.

### BE-P3-42 — Tra khách cho quầy
- API: `GET /api/v1/services/customers?phone=|name=&page=1&size=20`; quyền như BE-P3-41.
- `size` tối đa 20; thiếu cả `phone` và `name` → `400 CUSTOMER_SEARCH_REQUIRED`.
- Response: `{ "data": [{ "customerId", "fullName", "phone", "hasPortalAccount", "lastVisitAt"? }], "meta": { "total" } }`; không kết quả → `200` với `data: []`.

### BE-P3-43 — Walk-in nhận khách mới
- Chốt hướng **B**: không sửa `ReceptionWalkInRequest` (`customerId` vẫn bắt buộc); FE gọi BE-P3-41 rồi `POST /receptions/walk-in` như hiện tại.
- Hướng A (customerId optional + tạo khách trong transaction) không làm — tránh transaction kép và giữ contract cũ.

### BE-P3-44 — Vết duyệt báo giá tại quầy
- Giữ nguyên quyền approve hiện có (`CUSTOMER`, `SERVICE_ADVISOR`).
- Bổ sung vào báo giá: `approvedBy` (UUID), `approvalChannel` (`PORTAL` khi actor là customer, `COUNTER` khi actor là staff), `approvedAt`.

### BE-P3-45 — Link duyệt qua SMS/Zalo
- Ngoài MVP, không chặn, chưa cần làm đợt này.

### Đã chốt (thay cho câu hỏi 62–66)

- **62**: Tạo khách ở **identity-service** (nguồn định danh duy nhất); `customerId` dùng chung với tài khoản portal — khách chưa có tài khoản vẫn có `customerId`, account để null.
- **63**: Walk-in dùng **hướng B** (mục BE-P3-43).
- **64**: SĐT trùng → **idempotent** trả khách cũ `200` + `created:false`; không 409. Trường hợp người nhà dùng chung số xử lý riêng sau, không chặn luồng quầy.
- **65**: Khách đăng ký portal sau: **không cần API gộp riêng** — luồng đăng ký tra SĐT đã chuẩn hoá trước khi tạo; có hồ sơ quầy thì gắn account vào cùng `customerId` (bổ sung email/tên nếu trống). Nếu lỡ trùng, xử lý bằng script tay theo manifest, chưa làm UI gộp.
- **66**: **Có chặn** duyệt `COUNTER` khi báo giá đang `SENT_TO_CUSTOMER` và khách đã có portal — chỉ actor `CUSTOMER` được duyệt/từ chối; trả `409 CUSTOMER_ACTION_REQUIRED` (nhờ khách duyệt trên portal hoặc huỷ gửi). Ngoài trạng thái đó, staff duyệt `COUNTER` bình thường và ghi audit BE-P3-44.

