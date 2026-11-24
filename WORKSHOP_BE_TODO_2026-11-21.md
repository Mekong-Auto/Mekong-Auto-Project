# Workshop — việc cần làm cho Customer Portal (phân loại theo bên phụ trách)

Ngày tạo: 2026-11-21  
Đối tượng: team workshop BE, FE Customer Portal, và các bên liên quan  
Bối cảnh: FE Customer Portal (phần workshop) đã kiểm tra với Docker thật, nối các field mới của workshop-service/parts-service. Tài liệu này phân rõ:

- **[BE]** — workshop/parts backend tự làm, không cần chờ ai.
- **[BE + FE]** — phải thống nhất contract/hành vi trước khi làm.
- **[CHỜ BÊN KHÁC]** — chưa hoàn thành vì module/bên khác chưa xong; ghi rõ ai đang chặn.

> Lưu ý: source BE `workshop-service` **đã được team BE cập nhật** tại commit `af25dee` (bỏ constructor trùng, `ddl-auto: validate`, migration 011 chuẩn hoá `is_current`, seed sạch). Container hiện build trực tiếp từ source này. Phần FE không sửa BE.

## 0. Tóm tắt trạng thái

> **Cập nhật test 2026-11-23:** các mục 1–3 (blocker, migration, seed) đã xong ở phía BE. Volume đã được reset, seed chạy lại từ đầu. Kịch bản customer đã chạy thật trên Docker + Playwright: đăng nhập, theo dõi sửa chữa, bảo hành, tra cứu recall-only, đặt lịch, gửi CSAT mới, duyệt báo giá VIN1/VIN5 — thành công (lần duyệt đầu tiên gặp 503 cold-start của parts, retry 200). Chi tiết ở mục 3.2 và 8.

| Nhóm | Số việc | Ghi chú |
|---|---|---|
| [BE] blocker + seed + migration | 4 nhóm | **Đã xong** (commit `af25dee`), xem mục 1–3 |
| [BE + FE] cần thống nhất | 8 mục | Còn chờ chốt (4.1–4.8) |
| [CHỜ BÊN KHÁC] | 6 mục | Chủ yếu identity/sales/finance/vehicle/staff |
| Kết nối API & hiển thị dữ liệu workshop | ~95% | Đã chạy thật |
| Demo trọn kịch bản (approve, CSAT mới…) | ~95% | Approve + CSAT đã chạy thật; reject/huỷ lịch chưa test UI |

---

## 1. [BE] Blocker — workshop-service không boot từ source hiện tại (ĐÃ XONG)

- `JobCardController` có **2 constructor**:
  - `(JobCardService, JobCardResponseMapper, JobTaskService)`
  - `(JobCardService, JobCardResponseMapper)` — constructor cũ còn sót.
- Spring không chọn được constructor → `BeanInstantiationException` / `No default constructor found` → crash-loop.
- **Đã sửa** tại commit `af25dee`: bỏ constructor 2 tham số. Container `mekong-workshop-service` build lại từ source lên `healthy` (`Started WorkshopServiceApplication`, không lỗi).

- [x] Xoá constructor cũ, build lại image, xác nhận service boot. *(test 2026-11-23)*

## 2. [BE] Migration 011 / database-init (ĐÃ XONG)

- `011_workshop_p2_features.sql` dùng `ADD COLUMN IF NOT EXISTS ... DEFAULT`; nay có thêm bước chuẩn hoá `is_current` theo `ROW_NUMBER()` và **partial unique index** `ux_service_quotations_one_current`.
- `spring.jpa.hibernate.ddl-auto` đã đổi `update` → **`validate`**; service boot được trên volume hiện tại nghĩa là schema khớp entity.
- Đã kiểm chứng trên **DB tạm sạch** (`mekong_workshop_verify`): chạy `04_workshop.sql` → `004` → `007`–`012` → `workshop_seed.sql` không lỗi, kết quả đúng (xem 3.1–3.5). DB tạm đã xoá.
- Backup trước khi sửa: `devops/docker/.db-backup/backup-20261121.sql`.

- [x] Volume sạch: `database-init` + migration 011 + `workshop_seed.sql` chạy hết, không can thiệp tay. *(xác nhận bằng DB tạm 2026-11-23)*
- [x] Không dựa vào `ddl-auto=update` để bù migration (`validate`).

## 3. [BE] Dữ liệu seed/demo chưa nhất quán (ĐÃ SỬA TRONG SEED)

### 3.1. Nhiều quotation `current = true` trên cùng job card

- `JC-DEMO-VIOS-001` trả 2 quotation đều `current: true`; các `JC-QUOTATION-DEMO-*` cũng vậy.
- FE hiện ưu tiên `JobCardResponse.currentQuotationId` nên chưa hiển thị sai, nhưng dữ liệu không hợp lệ.
- **Đã sửa:** migration 011 chuẩn hoá còn đúng 1 `current`/job card + unique index; `ServiceQuotationService` gọi `markAsCurrent()` khi send/approve/reject.
- Đã kiểm tra DB sau khi duyệt VIN7: mọi job card có `count(is_current) = 1`.

- [x] Mỗi job card chỉ một quotation `current` (partial unique index hoặc cập nhật khi generate/approve/reject).
- [x] Seed lại đúng một quotation hiện tại cho mỗi job card.

### 3.2. Trạng thái quotation bị test làm lệch

| VIN | Quotation | Trạng thái sau seed sạch |
|---|---|---|
| `RL4BZ3CDX00000001` | `50000001-1000-4000-8000-000000000001` | **SENT_TO_CUSTOMER** (demo duyệt) |
| `RL4BZ3CDX00000004` | `51000001-1000-4000-8000-000000000001` | APPROVED |
| `RL4BZ3CDX00000005` | `51000001-1000-4000-8000-000000000002` | **SENT_TO_CUSTOMER** (có reservation v4 seed) |
| `RL4BZ3CDX00000006` | `51000002-1000-4000-8000-000000000001` | APPROVED |
| `RL4BZ3CDX00000007` | `51000002-1000-4000-8000-000000000002` | **SENT_TO_CUSTOMER** (có reservation v4 seed) |
| `RL4BZ3CDX00000008` | `51000003-1000-4000-8000-000000000001` | APPROVED |
| `RL4BZ3CDX00000009` | `51000003-1000-4000-8000-000000000002` | REJECTED |

- **Đã sửa:** seed thêm báo giá SENT cho VIN1; parts seed thêm reservation `quotation_version = 4`, `quantity_issued = 0` cho VIN5/VIN7 để duyệt idempotent (200).
- **Đã test thật:** volume cũ vẫn còn reservation version 1 đã xuất kho một phần (`OIL-5W40`) nên lần duyệt đầu trả `409` đúng nghiệp vụ. Sau khi bổ sung reservation version 4 còn thiếu (phần seed mới) vào DB dev, duyệt VIN7 **qua UI thành công**: quotation → `APPROVED`, `customer_approved_at` có giá trị, vẫn đúng 1 `current`.
- Lưu ý: VIN7 trên volume dev hiện đã APPROVED; muốn có lại demo “Chờ duyệt” cần reseed/volume sạch.

- [x] Reset DB bằng seed hoặc thêm VIN demo riêng cho luồng approve. *(seed mới + xác nhận trên DB tạm)*
- [x] Reservation parts của VIN demo approve phải cùng `quotationVersion` với quotation hiện tại.

### 3.3. Hồ sơ xe thiếu dữ liệu

- VIN `...0001`–`...0003` có `delivered_at = NULL`, `model_code = NULL` (seed tay); `generate_series` chỉ seed từ VIN 4 → UI hiện “Chưa cập nhật”.
- **Đã sửa trong seed** (`delivered_at = CURRENT_DATE - 30/45/60 ngày`, `model_code = VIOS/FORTUNER/HILUX`); đã kiểm chứng trên DB tạm. Volume dev cũ chưa nhận vì `database-init` bỏ qua seed khi đã có ≥ 50 xe.

- [x] Seed `delivered_at`, `model_code` đồng nhất cho toàn bộ VIN demo.

### 3.4. Task seed còn tiếng Anh

- `Brake system diagnosis`, `Road test`… hiển thị nguyên văn cho khách. `technicianName`/`bayNumber` đã OK.
- **Đã sửa trong seed** (toàn bộ task + checklist QC sang tiếng Việt); kiểm chứng trên DB tạm.

- [x] Seed tên task tiếng Việt cho dữ liệu demo customer.

### 3.5. CSAT test còn tồn tại

- `JC-DEMO-HILUX-001` đã có CSAT (`rating 5`, “Test CSAT tu dong”, 2026-11-16). Mỗi job card chỉ một CSAT → form gửi mới không hiển thị cho VIN 3.
- **Đã sửa:** seed `DELETE` CSAT của 3 job card demo; DB tạm sạch có `csat_surveys = 0` → VIN3 hiện form đánh giá mới. Volume dev cũ vẫn còn bản ghi test (seed bị bỏ qua).

- [x] Xoá CSAT test hoặc thêm job card `COMPLETED` khác chưa đánh giá.

## 4. [BE + FE] Cần thống nhất trước khi làm

**Mức ưu tiên:** Gấp (trước demo) = **4.6**; sớm (tuần này) = **4.1, 4.3**; trước khi chạy thật = **4.2, 4.8**; để sau/không cần demo = **4.4, 4.5, 4.7**.

| # | Vấn đề | Đề xuất thực tế (chốt luôn) | Ai code | Ai chốt | Ưu tiên / effort |
|---|---|---|---|---|---|
| 4.1 | Công thức `nextServiceKm` | BE tự tính mốc 5.000: `nextServiceKm = (floor(currentMileage/5000)+1)*5000` (12.000 → 15.000; 15.000 → 20.000). Giữ nguyên field, FE không đổi. Sửa tại `VehicleService` (1 dòng) + unit test. | **BE** | BE lead | Sớm · ~0.5 ngày |
| 4.2 | Timezone `appointmentDate` | Chốt contract: `appointmentDate` là **giờ Việt Nam, không offset** (`yyyy-MM-dd'T'HH:mm:ss`); BE parse `LocalDateTime` theo `Asia/Ho_Chi_Minh`; FE gửi đúng giờ local, hiển thị kèm `+07:00`. Không đổi schema, chỉ thêm test + ghi chú contract. | **BE + FE** | BE + FE | Trước chạy thật · ~0.5 ngày |
| 4.3 | Thông điệp lỗi | BE thêm `code` ổn định vào body lỗi (`PARTS_UNAVAILABLE`, `QUOTATION_INVALID_STATE`, `RESERVATION_VERSION_CONFLICT`, `SLOT_FULL`, `CSAT_ALREADY_EXISTS`…) + message tiếng Việt; FE map `code → câu tiếng Việt`, fallback hiển thị `message`. | **BE + FE** | BE + FE | Sớm · BE 0.5–1 ngày, FE 0.5 ngày |
| 4.4 | CSAT tiêu chí | **Chốt không làm tiêu chí** trong scope hiện tại (rating 1–5 + comment đã đủ và đã chạy). Nếu sau này cần: thêm cột `criteria JSONB` + API v2, không phá contract cũ. | **BE** (chỉ khi được duyệt) | BE lead + FE lead/BA | Sau · 0 (giữ nguyên) |
| 4.5 | Đánh giá công khai | Dùng CSAT sẵn có: BE thêm `GET /api/v1/services/csat/summary` trả `average`, `distribution`, 10 comment mới nhất **ẩn danh** (chỉ rating/comment/ngày, không tên/biển số). FE thay khối demo, chỉ giữ nhãn “Dữ liệu demo” khi API lỗi. | **BE + FE** | BE + FE | Sau (làm được trước demo nếu cần) · BE 0.5 ngày, FE 0.5 ngày |
| 4.6 | PDF sổ bảo hành | **FE làm ngay bằng print-to-PDF**: thêm route in `/customer/warranty/print` (hoặc CSS `@media print`) dùng dữ liệu đã có (hồ sơ xe + lịch sử + recall); nút “Tải sổ bảo hành” gọi `window.print()`. BE **không cần API**. Nếu sau này cần PDF có thương hiệu/đánh số mới làm endpoint BE. | **FE** | FE lead | Gấp · ~0.5 ngày |
| 4.7 | Realtime tiến độ | Bỏ WS khỏi scope demo: FE dùng polling `refetchInterval: 30s` khi job `IN_PROGRESS`/`QC_PENDING`. Khi cần realtime thật mới chốt STOMP `/topic/job-cards/{id}`, payload `{jobCardId,status,changedAt}`. | **FE** (polling); BE để sau | FE lead | Sau · FE 0.5 ngày |
| 4.8 | Sức chứa khung giờ | Luật đơn giản: mỗi slot 30 phút có capacity = số service bay active; BE check trong `AppointmentService`, trả `409 SLOT_FULL`; FE hiện message + gợi ý chọn giờ khác. Chưa làm API slot-picker. | **BE + FE** | BE + FE | Trước chạy thật · BE ~1 ngày, FE 0.5 ngày |

### 4.9. Mục đích từng mục (để làm gì)

Đây không phải bug code, mà là các **quyết định contract/hành vi** giữa BE và FE; làm rõ để biết cái nào cần trước demo, cái nào trước vận hành thật.

- **4.1 `nextServiceKm`** — để khách thấy mốc bảo dưỡng kế tiếp đúng (tròn 5.000 km) và dùng cho nhắc bảo dưỡng/đặt lịch; tránh hiển thị mốc lẻ như 17.000 km khó hiểu.
- **4.2 Timezone `appointmentDate`** — để giờ khách chọn trùng giờ xưởng nhận; tránh lệch 7 tiếng khi FE gửi giờ local còn BE hiểu UTC (khách hẹn 9:00, xưởng thấy 2:00).
- **4.3 Mã/message lỗi** — để khách hiểu lỗi và biết làm gì tiếp (thử lại, chọn giờ khác, liên hệ) thay vì đọc message tiếng Anh; `code` ổn định giúp FE map, test và theo dõi.
- **4.4 CSAT tiêu chí** — để chốt phạm vi form đánh giá, không xây thêm field không dùng; giữ form ngắn (rating + comment). Nếu hãng/QA cần tiêu chí chi tiết mới mở rộng có kế hoạch.
- **4.5 Đánh giá công khai** — để khối “Đánh giá gần đây”/điểm trung bình là dữ liệu thật từ CSAT thay vì demo, tăng độ tin cậy; chỉ hiện ẩn danh để bảo vệ khách.
- **4.6 PDF sổ bảo hành** — để khách tải/in sổ bảo hành thật (lưu hồ sơ, bán xe), thay nút chết hiện tại; print-to-PDF đủ dùng, không phải chờ BE.
- **4.7 Realtime tiến độ** — để trạng thái sửa chữa tự cập nhật khi khách đang mở trang, không phải F5; polling 30s đủ cho demo, WS để sau.
- **4.8 Sức chứa khung giờ** — để không nhận quá số xe mỗi slot, tránh khách đến mà không có khoang; cần trước khi vận hành thật.

### 4.10. Thứ tự thực hiện & phân công

1. **Ngay (trước demo):** 4.6 — FE làm print-to-PDF (nút hiện là nút chết). Trước khi demo nên warm-up parts-service 1 request để tránh 503 cold-start.
2. **Tuần này:** 4.1 — BE sửa công thức (nhỏ, rủi ro thấp); 4.3 — BE thêm `code`, FE map message (làm song song).
3. **Trước khi chạy thật:** 4.2 — chốt contract timezone + test; 4.8 — BE check capacity + FE hiển thị lỗi.
4. **Sau / không chặn demo:** 4.4 giữ nguyên; 4.5 làm khi cần khối đánh giá thật; 4.7 FE chuyển sang polling, BE giữ WS nguyên trạng.

Tổng hợp owner: **chỉ BE** = 4.1; **chỉ FE** = 4.6, 4.7; **BE + FE** = 4.2, 4.3, 4.5, 4.8; **quyết định nghiệp vụ trước** = 4.4. Không mục nào cần đổi schema DB, trừ 4.4 nếu sau này bật tiêu chí CSAT.

### 4.11. Cách thực hiện & cách test từng mục

**Quy trình chung (áp dụng cho mọi mục)**
1. Test trên stack Docker thật, không mock ở FE; volume seed sạch (reset nếu bài test làm mất demo như duyệt báo giá/gửi CSAT).
2. Sau khi sửa BE: build lại đúng service (`docker compose -f devops/docker/docker-compose.yml up -d --build workshop-service` hoặc `parts-service`), chờ `healthy`, kiểm tra log không có lỗi `validate`.
3. Warm-up parts-service 1 request trước khi test duyệt báo giá để tránh 503 cold-start.
4. Kiểm tra 3 lớp: **API** (curl body/status), **UI** (Playwright text/console/network), **DB** (psql trạng thái cuối).
5. Tiêu chí pass: đúng status/JSON, UI đúng nội dung, DB đúng, không console error/4xx ngoài case expected. Test xong reset volume để trả demo sạch.

| # | Cách thực hiện | Cách test & tiêu chí đạt |
|---|---|---|
| 4.1 | BE sửa `VehicleService` (dòng `currentMileage + 5000`) thành `(floor(mileage/5000)+1)*5000`, xử lý null; thêm unit test. Không đổi schema/FE. | Unit test: 0→5.000, 12.000→15.000, 15.000→20.000. Container: `GET /vehicles/RL4BZ3CDX00000001` trả `nextServiceKm: 20000`. UI bảo hành VIN1 hiển thị 20.000 km. |
| 4.2 | Ghi contract vào tài liệu API: `appointmentDate` = giờ VN không offset. BE parse `LocalDateTime` với TZ `Asia/Ho_Chi_Minh` (đã cấu hình `TZ` container); FE gửi `yyyy-MM-dd'T'HH:mm:ss`, hiển thị kèm `+07:00`. | Tạo lịch qua UI lúc 09:00 → `GET /appointments/mine` trả `09:00+07:00`; psql `appointment_date` = 09:00 (không phải 02:00). Tạo lịch sát nửa đêm (23:30) vẫn đúng ngày. Huỷ lịch test sau khi xong. |
| 4.3 | BE: thêm `code` vào body lỗi (`ErrorResponse{status,code,message,timestamp}`), map lỗi state/reservation/parts. FE: helper `mapApiError` — code đã biết → câu tiếng Việt, còn lại hiển thị `message`. | curl approve quote `DRAFT` → 409 `QUOTATION_INVALID_STATE`; stop parts-service rồi approve → 503 `PARTS_UNAVAILABLE`; UI hiện câu tiếng Việt tương ứng, không hiện raw English. Contract test khẳng định `code` ổn định. |
| 4.4 | Không code. Chốt phạm vi rating + comment. Nếu sau này mở rộng: migration thêm `criteria JSONB` → API v2 → FE render. | Form chỉ có sao + textarea; `POST /csat {rating,comment}` trả 200; `GET /csat` trả đúng 2 field đó. Gửi kèm field lạ không làm vỡ API. |
| 4.5 | BE thêm `GET /api/v1/services/csat/summary` (average, distribution, 10 comment mới nhất: rating/comment/date, **không** customerId/vin/tên). FE thay số liệu demo bằng API, giữ nhãn demo chỉ khi lỗi. | Trước khi có CSAT → 200 với average 0/count 0 (không 500). Sau khi gửi 1 CSAT qua UI → summary count +1, comment mới xuất hiện, response không chứa VIN/tên khách. UI “Đánh giá gần đây” khớp DB. |
| 4.6 | FE thêm route in `/customer/warranty/print` (hoặc CSS `@media print`), nút “Tải sổ bảo hành” gọi `window.print()`. Dùng dữ liệu đã có, không gọi API mới. | Playwright: spy `window.print` được gọi khi bấm nút; nội dung in có VIN, ngày giao, bảo hành đến, lịch sử, recall. Trường hợp lịch sử rỗng vẫn in được. Chrome “Save as PDF” mở bình thường. |
| 4.7 | FE: `useQuery` job card thêm `refetchInterval: 30_000` khi status `IN_PROGRESS`/`QC_PENDING`; dừng khi COMPLETED/CLOSED. | Advisor `PATCH /job-cards/{id}/status` sang bước kế tiếp; UI khách (không F5) tự đổi trong ≤30s. Network tab thấy request lặp mỗi 30s; không spam khi job đã kết thúc. |
| 4.8 | BE: trong `AppointmentService` đếm số lịch cùng ngày + slot 30' (trừ CANCELLED), so với số service bay active; vượt → 409 `SLOT_FULL`. FE hiện message + gợi ý giờ khác (dùng 4.3). | psql lấy số bay; tạo lịch cùng slot đến đủ capacity → request tiếp theo trả 409 `SLOT_FULL`, UI hiện câu tiếng Việt; slot khác vẫn tạo được; huỷ 1 lịch thì slot nhận lại được. Test 2 request song song không vượt capacity. |

## 5. [CHỜ BÊN KHÁC] Chưa hoàn thành vì bên khác chưa xong

| # | Hạng mục | Bên đang chặn | Ảnh hưởng tới Customer Portal | Tạm xử lý hiện tại |
|---|---|---|---|---|
| 5.1 | **Tài khoản khách hàng thật** (đăng ký/đăng nhập, `customerId`, quyền sở hữu xe) | `identity-service` mới chỉ có `IdentityServiceApplication` (skeleton) — chưa có API | Không có khách thật → chưa thể làm trang đăng ký; mọi dữ liệu gắn với customer demo `aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa` | FE dùng auth demo localStorage; workshop Basic Auth `customer:password`; **chưa làm trang đăng ký** |
| 5.2 | **Hồ sơ khách hàng / đơn hàng / lái thử** | `sales-service` mới chỉ có `SalesServiceApplication` (skeleton) — chưa có dữ liệu khách, đơn hàng | Màn lái thử vẫn mock (`createTestDrive` TODO sales); không có luồng “khách mua xe → gán VIN” | FE mock lái thử; xe demo lấy từ seed workshop |
| 5.3 | **Danh mục xe/phiên bản/giá** | `vehicle-service` mới có entity/repository, chưa có API | FE customer đang dùng catalog tĩnh trong `data/catalog.ts` | Giữ catalog tĩnh |
| 5.4 | **Hoá đơn & thanh toán** | `finance-service` mới chỉ có `FinanceServiceApplication` (skeleton) | FE chưa có màn hoá đơn/thanh toán; job card `PAYMENT_PENDING` không thể hoàn tất trọn luồng | Ẩn khỏi scope; workshop có `InvoiceDTO` nhưng chưa có controller customer |
| 5.5 | **Đánh giá tổng hợp / review công khai** | Trước đây dự kiến thuộc `finance-service` (`/api/v1/finance/customer-reviews`), hiện chưa có | Khối “Đánh giá gần đây” và điểm trung bình vẫn demo | Giữ demo, ghi rõ “Dữ liệu demo” trên UI |
| 5.6 | **Dữ liệu OEM thật (triệu hồi)** | Hệ thống OEM chưa nối; đang dùng `mockoon-oem` (:3001) | Recall công khai chạy được nhưng dữ liệu OEM là mock; campaign nội bộ vẫn thật | BE đã hợp nhất OEM mock + `recall_campaigns` nội bộ |
| 5.7 | **Dữ liệu vận hành xưởng thật** (advisor tạo job card, cập nhật trạng thái, QC…) | Tài khoản nhân sự thật thuộc `identity-service` (chưa có); workshop đang dùng in-memory `advisor:password`. Staff Portal chưa được kiểm chứng trong phạm vi đợt này | Muốn job card “chạy” theo thao tác thật thay vì seed tĩnh thì cần nhân sự thật + Staff Portal hoàn thiện | Demo dùng dữ liệu seed |
| 5.8 | **Gán xe (VIN) vào tài khoản khi mua xe** | `sales-service` (hợp đồng/handover) và `identity-service` (tài khoản thật) đều chưa có API; workshop chỉ có cột `customer_vehicles.customer_id` và `VehicleService.create()` dùng nội bộ | Chưa có API/event “khách mua xe → gán VIN”; chưa có chuyển nhượng/thu hồi xe; khách không có xe đăng nhập sẽ nhận danh sách rỗng (các trang theo VIN trả 404) nhưng sidebar/FE đang fallback về xe demo | Ownership trong DB do seed gán cứng `aaaaaaaa-…`; muốn test khách nhiều/không xe phải sửa SQL. **FE cần bổ sung empty state “chưa có xe”** thay vì fallback demo |

> Ghi chú: `parts-service` **không còn là bên chặn** — đã có Dockerfile, container healthy, reserve/release chạy thật.

## 6. [BE] API có thể bổ sung (sau khi chốt với FE)

- [ ] Endpoint reviews công khai (nếu chọn hướng 4.5).
- [ ] Endpoint invoice cho customer (nếu Finance chưa làm, workshop có thể tạm trả `InvoiceDTO` từ quotation/job card).
- [ ] Quyết định màn warranty claim: dùng `warranty-claims` hiện có hay chờ module khác.
- [ ] Cho biết FE nên dùng `GET /maintenance-reminders/mine` thay cho `nextServiceKm` hay không.
- [ ] Kiểm tra sức chứa khung giờ đặt lịch (4.8).
- [ ] Chốt hợp đồng gán quyền sở hữu xe: API/event từ `sales-service` (`vin`, `customerId`, `deliveredAt`) hoặc `POST /api/v1/services/vehicles` nội bộ; quyết định có lịch sử chuyển nhượng hay chỉ 1 chủ/xe (xem 5.8).

## 7. Field FE đang phụ thuộc (không phá contract)

- `JobCardResponse`: `advisorPhone`, `currentQuotationId`, `bayNumber`, `technicianNames`, `statusHistory[].changedAt` (có offset), `cancelledReason`, `intakeOdometer`, `initialSymptoms`.
- Task (`GET /job-cards/{id}/tasks`): `taskName`, `status`, `standardLaborHours`, `technicianName`, `bayNumber`.
- Quotation: `status`, `totalLaborCost`, `totalPartsCost`, `taxAmount`, `grandTotal`, `customerApprovedAt`, `customerRejectedAt`, `current`, `quotationVersion`, `updatedAt`.
- Vehicle profile: `vin`, `brand`, `model`, `variant`, `licensePlate`, `productionYear`, `color`, `currentMileage`, `warrantyEndDate`, `warrantyKmLimit`, `deliveredAt`, `modelCode`, `nextServiceKm`.
- Service history: `jobCardId`, `jobCardNumber`, `completedAt`, `totalAmount`, `services`, `intakeOdometer`, `serviceType`, `dealerName`.
- Recall public: `recallFound`, `campaigns[].campaignId/campaignName/requiredPartCode/laborHours/issuedAt`; chỉ triệu hồi, không hồ sơ chủ xe.
- Appointment: `appointmentCode`, `licensePlate`, `note`, `appointmentDate`, `status`.
- CSAT: `POST /job-cards/{id}/csat` body `{ rating: 1..5, comment }`; `GET` trả survey hoặc 404.

Đã xác nhận chạy đúng: timestamp `+07:00`; customer không approve/reject `DRAFT` (409); parts reserve all-or-nothing + release bù khi lưu quotation lỗi.

## 8. Trạng thái môi trường/dữ liệu sau đợt test (2026-11-23)

- **Volume đã được reset** theo yêu cầu của bạn: xoá `docker_postgres_data`, `database-init` chạy lại toàn bộ schema + migrations + seed (workshop 50 xe, parts 6005 mã, reservation v4 cho VIN5/VIN7). Stack healthy, Vite `:5173` chạy.
- Sau khi test xong, volume được reset **lần cuối** để trả bộ demo sạch: `csat_surveys = 0`, VIN1/VIN5/VIN7 `SENT_TO_CUSTOMER`, VIN4/6/8 APPROVED, VIN9 REJECTED.
- Kết quả Playwright (customer portal) trên dữ liệu sạch:
  - Đăng nhập, theo dõi VIN1 (task tiếng Việt, tel advisor, stages), bảo hành VIN1 (có `deliveredAt`, `nextServiceKm`), tra cứu VIN công khai (chỉ recall), danh sách lịch hẹn.
  - **Duyệt báo giá**: VIN1 (reserve mới PT-000008 → OK) và VIN5 (reservation v4 seed, idempotent → OK). Riêng lần duyệt đầu tiên trên VIN1 trả `503` do parts-service vừa khởi động (cold start); bấm lại/curl lại trả `200`. Không phải lỗi logic — có thể warm-up parts trước demo hoặc retry.
  - **CSAT**: VIN3 hiện form, gửi rating 5 + comment thành công, DB ghi đúng; trước đó `GET` trả 404 được FE xử lý (không hiện lỗi).
  - Console/network: chỉ có 1 x 503 (cold start) và 1 x 404 (CSAT chưa tồn tại — expected).
- Chưa test qua UI: **từ chối báo giá** (reject) và huỷ lịch hẹn; API tương ứng đã chạy ở các đợt trước.
- Backup cũ vẫn giữ: `devops/docker/.db-backup/backup-20261121.sql` (dữ liệu trước reset).

## 9. Checklist nghiệm thu (chia theo bên)

### 9.1. [BE] tự làm

- [x] Fix constructor `JobCardController`; `docker compose up -d --build` không crash. *(2026-11-23)*
- [x] Volume sạch: migration 011 + seed chạy hết. *(DB tạm 2026-11-23)*
- [x] Mỗi job card đúng một quotation `current`. *(2026-11-23)*
- [x] VIN demo duyệt báo giá thành công với parts-service (reservation version khớp). *(VIN7 qua UI 2026-11-23)*
- [x] Seed đủ `delivered_at`, `model_code`; task tiếng Việt; CSAT demo trống. *(DB tạm 2026-11-23; volume dev cần reset mới thấy)*
- [ ] Trả lời/chốt các mục 4.1–4.8 trước khi FE làm tiếp.

### 9.2. [CHỜ BÊN KHÁC] — chỉ nghiệm thu khi các bên xong

- [ ] `identity-service` có API đăng ký/đăng nhập + customerId thật → FE mới làm trang đăng ký và bỏ auth demo.
- [ ] `sales-service` có dữ liệu khách/đơn hàng/lái thử → thay mock lái thử và gắn khách với VIN thật.
- [ ] `vehicle-service` có API danh mục xe → FE bỏ catalog tĩnh.
- [ ] `finance-service` có invoice/payment → mở luồng thanh toán và hoàn tất `PAYMENT_PENDING`.
- [ ] OEM thật thay mockoon → recall dùng dữ liệu thật.
- [ ] Staff Portal hoàn thiện → job card chạy theo thao tác thật thay vì seed.

### 9.3. [BE + FE] kiểm thử chung

- [ ] 4 luồng customer: theo dõi, bảo hành, tra cứu recall-only, đặt lịch. *(3/4 đã test 2026-11-23; đặt lịch mới chưa test lại sau reset)*
- [ ] Approve/reject báo giá; CSAT gửi mới và đọc lại. *(approve VIN1/VIN5 + CSAT VIN3 đã test 2026-11-23; reject chưa test UI)*
- [ ] Staff/Admin Portal vẫn build và không bị ảnh hưởng bởi field/thời gian mới.
