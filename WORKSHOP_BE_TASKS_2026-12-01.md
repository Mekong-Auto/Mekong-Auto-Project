# Workshop — Việc BE cần làm (theo từng P)

> File dùng chung cho toàn bộ các đợt P0 → P7 của Staff Portal.
> Quy ước: mỗi khi hoàn thành một P ở FE, bổ sung một mục mới vào cuối file; không sửa các mục đã bàn giao trừ khi có quyết định mới.
> Nguồn đối chiếu: [WORKSHOP_STAFF_PORTAL_PLAN_2026-12-01.md](WORKSHOP_STAFF_PORTAL_PLAN_2026-12-01.md) · FE đã triển khai lớp API tại `frontend/packages/api-client/src/staff-workshop.ts`.
> Cập nhật gần nhất: 2026-12-01.

## Trạng thái tổng hợp

| P | Nội dung | Trạng thái FE | Việc BE còn mở |
|---|---|---|---|
| P0 | Nền tảng API Staff | Hoàn thành 2026-12-01 | BE-P0-01, BE-P0-02, BE-P0-04 (BE-P0-03 hoãn) |
| P1 | Lịch hẹn + Tiếp nhận | Hoàn thành FE 2026-12-01 (P1-1→P1-3, P1-5) | BE-P1-01 → BE-P1-08 — **đã giao trong `f57f243`, FE đã kiểm tra (xem mục cuối)**; còn P1-07 (sales) + FE nối nút Đổi lịch |

---

## Ưu tiên cho BE (chốt 2026-12-01, phạm vi Staff Portal)

Trạng thái FE liên quan: Lịch hẹn (list/filter/hủy), **Đặt lịch hộ dùng chung bộ khung 30 phút với Customer**, Tiếp nhận xe tạo Job Card từ lịch hẹn (`POST /job-cards/from-appointment/{id}`), modal đã cuộn trong màn hình. FE đã sẵn sàng cho các việc dưới đây — BE làm được việc nào thì FE bỏ ghi chú/placeholder của việc đó.

### Làm ngay được (không phụ thuộc quyết định khác)

| Thứ tự | Việc | Mã | Lý do / tác động |
|---|---|---|---|
| 1 | Chỉ nhận phút `00`/`30` cho `appointmentDate`, trả 400 `INVALID_SLOT`; kiểm capacity theo slot 30 phút | BE-P1-08 | Nhỏ, chốt hướng 30 phút 2026-12-01; FE hai bên đã đổi khung 30′. Chặn dữ liệu lịch lệch slot. |
| 2 | Bổ sung `code` lỗi nghiệp vụ (bảng mã BE-P0-02, ưu tiên `INVALID_SLOT`, `APPOINTMENT_*`, `JOB_CARD_INVALID_STATE`) | BE-P0-02 | FE hiện chỉ hiện câu fallback chung; thêm code là FE map được thông điệp tiếng Việt ngay. |
| 3 | `GET /appointments` trả `customerName`, `customerPhone`, `vehicleModel` (join `customer_vehicles`) | BE-P1-01 / BE-P0-04 | Bảng Lịch hẹn Staff đang hiển thị UUID khách; đây là điểm xấu nhất khi demo. |
| 4 | API tra khách theo VIN/SĐT trả `customerId` + tên (ưu tiên mở rộng `GET /vehicles/{vin}`) | BE-P1-02 | Bỏ yêu cầu dán UUID tay khi đặt lịch hộ — chặn luồng tạo lịch cho khách mới. |
| 5 | Thêm `job_cards.appointment_id` (unique, nullable) + idempotent khi tiếp nhận lại (replay trả **200** kèm Job Card cũ, không 409) | BE-P1-05 (mục 1) | Độc lập với quyết định `ARRIVED`; chặn tạo trùng Job Card, FE mở lại tiếp nhận vẫn vào đúng phiếu. |
| 6 | API đổi giờ hẹn nhận `appointmentDate` mới (30 phút), giữ mã lịch, kiểm slot | BE-P1-03 | Mở nút "Đổi lịch" đang disable ở FE. |
| 7 | Role `WARRANTY_SPECIALIST` + mở quyền URL + user Basic demo | BE-P0-01 | Song song được; mở khóa màn Hồ sơ bảo hành/Triệu hồi (FE đã dựng khung). |

### Đã chốt hướng (2026-12-01) — BE làm theo, không cần hỏi lại

| Việc | Mã | Quyết định | Lý do |
|---|---|---|---|
| Trạng thái lịch hẹn khi tiếp nhận xe | BE-P1-04 + BE-P1-05 (mục 2) | Dùng **`ARRIVED`**, không thêm `CONVERTED`. Khi `POST /job-cards/from-appointment/{id}` thành công, cùng transaction đặt appointment `ARRIVED` + `checked_in_at` (cột mới nullable). **Không** mở PATCH `ARRIVED` thủ công: PATCH chỉ còn `RESCHEDULED`/`CANCELLED`, lịch đã `ARRIVED` trả 409 `APPOINTMENT_INVALID_STATE`. | Một nguồn sự thật duy nhất (Job Card là bằng chứng xe đã vào xưởng). DB constraint đã cho `ARRIVED`, enum FE đã có; Customer Portal đang hiển thị chấm xanh "Xe đã đến" + link theo dõi sửa chữa theo VIN — không phải sửa FE. |
| `serviceType` của Job Card | BE-P1-05 (mục 3) | BE **tự suy ra** từ appointment (`RECALL → RECALL_SERVICE`, các loại còn lại map trong service); giá trị client gửi bị bỏ qua. | Appointment là nguồn đúng, tránh client cũ gửi lệch enum. |
| Advisor / Foreman | BE-P1-05 (mục 4) | `serviceAdvisorId` lấy từ principal (JWT khi có, Basic hiện tại resolve `advisor` → UUID seed); body gửi cũng bị bỏ qua. `foremanId` vẫn từ body nhưng bắt buộc, validate role `FOREMAN_QC` đang active. | Chống giả mạo người lập Job Card; hợp đồng chốt trước để đổi JWT không phải sửa FE. |
| `fuel_level` | BE-P1-05 (mục 5) | CHECK đúng 5 giá trị `FULL \| THREE_QUARTER \| HALF \| QUARTER \| EMPTY`, NOT NULL; sai trả 400 `INVALID_FUEL_LEVEL`. | Khớp đúng bộ FE đang gửi, chặn dữ liệu tự do. |
| Ảnh hiện trạng / checklist | BE-P1-05 (mục 6) | Chỉ làm **ảnh**: `POST /api/v1/services/job-cards/{id}/intake-images` multipart nhiều file (jpg/png, ≤5MB/ảnh, tối đa 10 ảnh) và `GET .../intake-images` trả `[{id, url, takenAt}]`. **Checklist hiện trạng bỏ khỏi MVP.** | FE chưa có UI checklist; ảnh đủ cho demo và không phình phạm vi. |
| DTO danh sách lịch | BE-P1-01 | Join sẵn ở `GET /appointments` (`customerName`, `customerPhone`, `vehicleModel`); không mở endpoint ghép riêng. | Một request là đủ cho bảng Staff; ít code FE. |
| Tra khách khi đặt hộ | BE-P1-02 | Mở rộng `GET /vehicles/{vin}` trả thêm `customerId`, `customerName`, `customerPhone`. Không làm `GET /customers?search` ở MVP. | FE đã gọi endpoint này ngay ở bước nhập VIN. |
| Đổi giờ hẹn | BE-P1-03 | `PATCH /appointments/{id}/schedule` body `{appointmentDate}`; chỉ cho `BOOKED`/`RESCHEDULED`; validate phút :00/:30 + capacity; giữ `appointmentCode`. | Rõ ràng hơn nhồi thêm body vào PATCH status, tách trách nhiệm. |

### Không chặn Staff (làm song song được)

- **BE-P1-07** (`POST /sales/test-drives` + `GET .../mine`): phục vụ tab "Lịch lái thử" ở Customer Portal, sales-service làm độc lập.
- **BE-P1-06**: cấu hình CORS/gateway chỉ cần khi chuyển khỏi dev proxy Basic; gộp vào BE-P0-03.

---

## P0 — Nền tảng API Staff (hoàn thành FE 2026-12-01)

### BE-P0-01 — Map role `WARRANTY_SPECIALIST` và mở quyền URL (chặn P5/P6)

**Hiện trạng:** `backend/workshop-service/.../config/SecurityConfig.java` chỉ khai báo `SERVICE_ADVISOR`, `FOREMAN_QC`, `TECHNICIAN`, `CUSTOMER`; không có rule nào cho `WARRANTY_SPECIALIST`. Do `.anyRequest().authenticated()` cộng không có rule khớp, mọi API warranty/recall sẽ trả **403** cho chuyên viên bảo hành.

**Cần làm:**

1. identity-service: thêm role `WARRANTY_SPECIALIST` vào enum/bảng role, seed tài khoản demo, cấp permission tương ứng (`WARRANTY_VIEW/MANAGE`, `RECALL_VIEW/MANAGE`, `JOB_CARD_VIEW`, `VIN_VIEW`) và trả role trong token/login.
2. workshop-service `SecurityConfig`: bổ sung role vào các matcher sau:

| Method + URL | Role hiện tại | Cần thêm |
|---|---|---|
| `GET/POST /api/v1/services/warranty-claims`, `GET .../mine`, `PATCH .../{id}/status` | USER, CUSTOMER, SERVICE_ADVISOR | `WARRANTY_SPECIALIST` |
| `GET /api/v1/services/recalls/campaigns`, `GET .../{id}/affected-vehicles` | SERVICE_ADVISOR, FOREMAN_QC | `WARRANTY_SPECIALIST` |
| `POST /api/v1/services/recalls/campaigns`, `POST .../{id}/invite` | SERVICE_ADVISOR, FOREMAN_QC | `WARRANTY_SPECIALIST` |
| `GET /api/v1/services/job-cards`, `GET /api/v1/services/job-cards/{id}` | CUSTOMER, SERVICE_ADVISOR, TECHNICIAN, FOREMAN_QC | `WARRANTY_SPECIALIST` (để mở Job Card từ hồ sơ bảo hành) |
| `GET /api/v1/services/vehicles/{vin}` | CUSTOMER, SERVICE_ADVISOR, FOREMAN_QC, TECHNICIAN | `WARRANTY_SPECIALIST` (đối chiếu xe khi lập claim) |
| `GET /api/v1/services/recalls/check/{vin}` | CUSTOMER, SERVICE_ADVISOR, FOREMAN_QC | `WARRANTY_SPECIALIST` |

3. Thêm user Basic demo `warranty:password` với `ROLE_WARRANTY_SPECIALIST` trong `SecurityConfig#userDetailsService` để FE test local bằng `WORKSHOP_STAFF_BASIC_AUTH=warranty:password`.
4. Trả body 403 thống nhất `{status, code, message, timestamp}` (hiện Spring Security trả body mặc định, FE chỉ đọc được HTTP status).

**FE đang dùng:** dev proxy staff gắn Basic `advisor:password` (biến `WORKSHOP_STAFF_BASIC_AUTH`); production sẽ chuyển sang JWT — cần BE xác nhận tên claim role/permission khi có.

### BE-P0-02 — Bổ sung `code` cho lỗi nghiệp vụ (chặn P0-4)

FE đã có bảng map mã lỗi tại `frontend/packages/api-client/src/workshop-errors.ts` (dựa trên `ApiError.code`). Nhiều nhánh hiện dùng `ResponseStatusException` nên `code = null`, FE chỉ còn câu fallback chung.

**Cần chuyển sang `BusinessException(status, code, message)`** (hoặc trả `code` tương đương) cho các nhánh sau:

| File/dòng | Hiện tại | Đề xuất code |
|---|---|---|
| `AppointmentService` 52/56/60/63 | 400 thiếu customer, ngày quá khứ, sai serviceType, thiếu VIN | `CUSTOMER_ID_REQUIRED`, `APPOINTMENT_PAST_DATE`, `INVALID_SERVICE_TYPE`, `VIN_REQUIRED` |
| `AppointmentService` 117/131/133/141 | 404/400 lịch hẹn | `APPOINTMENT_NOT_FOUND`, `APPOINTMENT_INVALID_STATE`, `APPOINTMENT_CANCELLED` |
| `AppointmentService` 149/152/155/161 | 400 VIN sai/không có | `VIN_REQUIRED`, `INVALID_VIN_FORMAT`, `VEHICLE_NOT_FOUND` |
| `WarrantyClaimService#validateWarranty` | 422 hết hạn bảo hành | `WARRANTY_EXPIRED` |
| `WarrantyClaimService#create` | 400 VIN sai định dạng | `INVALID_VIN_FORMAT` |
| `JobCardService` 185/190/195/202, 252/261/295/376 | 400/409 chuyển trạng thái, QC, checkout, handover | `JOB_CARD_INVALID_STATE`, `QC_NOT_PASSED`, `QUOTATION_NOT_APPROVED`, `PAYMENT_NOT_CONFIRMED` |
| `ServiceQuotationService` 132/173/188/209/231/239 | 400 thiếu/sai danh sách phụ tùng | `QUOTATION_PARTS_REQUIRED`, `QUOTATION_PARTS_INVALID` |

Giữ nguyên các mã đã có: `SLOT_FULL`, `WORKSHOP_NOT_READY`, `QUOTATION_INVALID_STATE`, `PARTS_UNAVAILABLE`, `PARTS_RESERVATION_CONFLICT`, `RESERVATION_VERSION_CONFLICT`, `APPROVAL_ROLLBACK`, `VEHICLE_NOT_FOUND`, `JOB_CARD_CANCELLED`, `CSAT_ALREADY_EXISTS`.

### BE-P0-03 — Chốt cơ chế xác thực staff — **HOÃN (Lead/Infra)**

**Quyết định 2026-12-01:** ưu tiên hoàn thiện chức năng và phân quyền giữa các vai trò trước. Gateway/JWT thật để sau, trước buổi demo tích hợp/UAT.

- Dev tiếp tục dùng Vite proxy `/api/staff-workshop` + Basic Auth demo (biến `WORKSHOP_STAFF_BASIC_AUTH`), không chặn P1–P6.
- Việc còn lại của workshop-service (không phải gateway): thêm user Basic demo theo role, gồm `warranty:password` → `ROLE_WARRANTY_SPECIALIST` (thuộc BE-P0-01).
- Khi mở lại mục này, Lead/Infra cần chốt: route gateway cho `/api/v1/services/**`, phát/validate JWT, tên claim role/permission, hành vi 401/403. FE chỉ đổi đích proxy và gắn header, không sửa trang.

### BE-P0-04 — Xác nhận dữ liệu trả về cho màn Staff (chặn P1-1/P5-1/P6-1)

Các API đọc hiện trả entity/DTO **chưa đủ trường hiển thị** cho bảng Staff. Cần xác nhận hoặc bổ sung:

| API | Thiếu so với UI | Dùng ở |
|---|---|---|
| `GET /appointments` | tên khách, số điện thoại, model xe (entity chỉ có `customerId`, `licensePlate`, `vin`) | Lịch hẹn (P1) |
| `GET /warranty-claims` | `customerName` có nhưng không có plate/model; không có `oemRef`, `approvedAmount`, `paidAt`, `jobCardId` | Hồ sơ bảo hành (P5) |
| `GET /recalls/campaigns` | đủ field campaign; VIN list thiếu plate/customer/model/soldAt | Triệu hồi (P6) |
| `GET /maintenance-reminders` | thiếu thông tin khách/plate để gọi nhắc | Bảo dưỡng (P3) |

Đề xuất: BE trả DTO tổng hợp (join customer_vehicles) thay vì entity thô, hoặc bổ sung endpoint tra cứu xe để FE tự ghép. Chốt hướng nào trước khi FE bỏ mock.

### Nghiệm thu P0

- [ ] `warranty:password` gọi được `GET /warranty-claims` và `GET /recalls/campaigns` (không 403).
- [ ] `GET /appointments` với `advisor:password` trả 200 và có `code` trong body lỗi khi gửi ngày quá khứ.
- [ ] Body lỗi 4xx luôn có `status`, `code`, `message`, `timestamp`.
- [ ] Trả lời BE-P0-04 bằng văn bản để FE chốt hợp đồng P1.

---

## P1 — Lịch hẹn (hoàn thành FE 2026-12-01)

FE đã nối dữ liệu thật: danh sách lọc client-side, đặt lịch hộ (POST), hủy lịch (PATCH status). E2E Playwright đã tạo → mở drawer → hủy thành công, dòng test đã xóa khỏi DB.

### BE-P1-01 — Trả đủ thông tin khách + xe trong `GET /appointments` (chặn hiển thị đúng)

Trùng phạm vi BE-P0-04, nay chốt theo UI: mỗi dòng cần thêm `customerName`, `customerPhone`, `vehicleModel` (hoặc `brand + model`), giữ `licensePlate`. Hiện FE in "Khách aaaaaaaa" + "BE chưa trả tên khách".

**Chốt 2026-12-01:** trả DTO join sẵn ngay trong `GET /appointments`; không mở endpoint ghép riêng.

### BE-P1-02 — Tra cứu khách để lấy `customerId` khi đặt lịch hộ (chặn luồng tạo)

`POST /appointments` bắt buộc `customerId`, nhưng FE không có API tìm khách. Hiện UI yêu cầu nhân viên dán UUID thủ công (lấy từ drawer một lịch cũ) — không dùng được cho khách mới.

Đề xuất (chọn 1):
- `GET /vehicles/{vin}` trả thêm `customerId` + tên khách; hoặc
- `GET /customers?search={sdt|ten|vin}` trả `{id, name, phone, vinList}`.

Ưu tiên hướng 1 vì FE đã gọi `GET /vehicles/{vin}` để hiển thị dòng xe.

**Chốt 2026-12-01:** chọn hướng 1 — `GET /vehicles/{vin}` trả thêm `customerId`, `customerName`, `customerPhone`; không làm `GET /customers?search` ở MVP.

### BE-P1-03 — API đổi giờ hẹn (chặn nút "Đổi lịch")

`PATCH /appointments/{id}/status` chỉ nhận `RESCHEDULED|CANCELLED` và không nhận thời gian mới, nên FE đang disable nút "Đổi lịch (chờ BE)" kèm tooltip. Cần một trong hai:
- `PATCH /appointments/{id}/status?status=RESCHEDULED` nhận thêm body `{appointmentDate}`; hoặc
- `PUT /appointments/{id}/schedule` với `{appointmentDate}` (đổi giờ, giữ nguyên status nếu đang BOOKED).

Cần chốt quy tắc: giữ `appointmentCode`, kiểm slot/capacity như tạo mới, trả 409 `SLOT_FULL` khi trùng.

**Chốt 2026-12-01:** làm `PATCH /appointments/{id}/schedule` body `{appointmentDate}` (không nhồi vào PATCH status); chỉ áp dụng cho `BOOKED`/`RESCHEDULED`, validate phút :00/:30 + capacity, giữ mã lịch.

### BE-P1-04 — Chốt trạng thái `ARRIVED` (FE đã bỏ khỏi UI)

DB constraint cho phép `ARRIVED` và dữ liệu seed có dòng `ARRIVED`, nhưng API không có đường chuyển sang trạng thái này (PATCH chỉ nhận RESCHEDULED/CANCELLED). FE đã bỏ khỏi bộ lọc/nút thao tác và hiển thị read-only.

Cần chốt: khách đến thì cập nhật qua appointment-status hay chỉ qua luồng tiếp nhận Job Card (P2)? Nếu qua appointment, mở `ARRIVED` trong PATCH kèm điều kiện thời gian.

**Chốt 2026-12-01:** dùng `ARRIVED`, chỉ đặt **tự động** khi tạo Job Card từ lịch hẹn thành công (cùng transaction, kèm `checked_in_at`); không mở PATCH `ARRIVED` thủ công, không thêm `CONVERTED`. Lịch đã `ARRIVED` không hủy được → 409 `APPOINTMENT_INVALID_STATE`.

### BE-P1-05 — Tạo Job Card từ lịch hẹn (FE đã xong 2026-12-01, BE còn 6 điểm)

FE đã nối `POST /job-cards/from-appointment/{appointmentId}` (E2E 201 → `INTAKE`). Màn **Tiếp nhận xe** liệt kê lịch `BOOKED/RESCHEDULED/ARRIVED`, thu 5 trường bắt buộc và gọi endpoint có sẵn. Các điểm BE cần bổ sung/chốt:

1. **Chống tạo trùng:** bảng `job_cards` không có `appointment_id` nên BE không biết lịch đã được tiếp nhận; gọi lại tạo thêm Job Card. Đề xuất thêm cột `appointment_id` (unique, nullable) + idempotent: nếu đã có thì trả Job Card cũ kèm mã lỗi `APPOINTMENT_ALREADY_INTAKEN` (409) hoặc 200. → **Chốt 2026-12-01: replay trả 200 kèm Job Card cũ (idempotent), không 409.**
2. **Đổi trạng thái lịch hẹn:** sau khi tạo Job Card, appointment vẫn `BOOKED` → khách vẫn thấy "đã đặt" và lịch tiếp tục chiếm slot. Cần chốt cùng P1-04 (`ARRIVED` + `checked_in_at` hoặc `CONVERTED`). → **Chốt: `ARRIVED` + `checked_in_at`, tự động trong transaction tạo Job Card (xem BE-P1-04).**
3. **Service type:** FE map `RECALL → RECALL_SERVICE` vì enum `job_cards` khác `appointments`. BE nên tự suy ra từ appointment và bỏ qua/validate `serviceType` client gửi. → **Chốt: BE tự suy ra, bỏ qua `serviceType` trong body.**
4. **Advisor/foreman:** DB bắt buộc `service_advisor_id`, `foreman_id` nhưng hiện lấy từ body (FE đang dùng UUID seed `bbbb…/cccc…`). Khi có JWT, BE nên lấy advisor từ token và validate foreman thuộc xưởng. → **Chốt: advisor lấy từ principal (Basic hiện tại resolve `advisor` → UUID seed), bỏ qua body; foreman vẫn từ body nhưng validate role `FOREMAN_QC` active.**
5. **Fuel level:** cột `varchar(16)` không có CHECK; FE đang dùng bộ `FULL | THREE_QUARTER | HALF | QUARTER | EMPTY`. Đề nghị BE chốt enum để tránh dữ liệu tự do. → **Chốt: CHECK đúng 5 giá trị, NOT NULL, sai trả 400 `INVALID_FUEL_LEVEL`.**
6. **Ảnh/checklist hiện trạng:** `intake_images` có cột nhưng chưa có endpoint upload; checklist hiện trạng chưa lưu. Cần endpoint upload (như P5-3) và field checklist nếu muốn giữ. → **Chốt: chỉ làm `POST/GET /job-cards/{id}/intake-images` (multipart, jpg/png ≤5MB, tối đa 10 ảnh); checklist bỏ khỏi MVP.**

Ngoài ra `createFromAppointment` ném 404 không có `code`; thuộc BE-P0-02 (`APPOINTMENT_NOT_FOUND`).

### BE-P1-06 — Ghi chú vận hành proxy/CORS

workshop-service trả `Invalid CORS request` cho POST/PATCH khi request có header `Origin` (dev proxy Vite gắn Origin của `localhost:5176`). FE đã xử lý bằng cách bỏ header `Origin` trong proxy dev. Khi chuyển sang gateway/JWT thật, cần cấu hình CORS hoặc dùng same-origin qua gateway — BE/Infra xác nhận trước demo.

### BE-P1-07 — API lịch lái thử cho Customer Portal (tab "Lịch lái thử" trong Lịch hẹn của tôi)

Customer Portal (2026-12-01) đã thêm tab lọc **Tất cả / Lịch dịch vụ / Lịch lái thử** cho trang "Lịch hẹn của tôi". Tab "Lịch dịch vụ" chạy thật bằng `GET /api/v1/services/appointments/mine`; tab "Lịch lái thử" hiện chỉ hiển thị empty state vì:

1. `createTestDrive` ở FE vẫn là mock (`TODO(api): POST /api/v1/sales/test-drives`) — đăng ký lái thử không được lưu ở đâu cả.
2. Không có endpoint trả danh sách lịch lái thử của tài khoản đang đăng nhập.

**Cần làm (sales-service):**

- `POST /api/v1/sales/test-drives`: nhận `modelCode`, `trimId`, `date`, `timeSlot`, `location`, `note`; gắn `customerId` từ token, trả `id`, `code`, `scheduledFor`, `status`.
- `GET /api/v1/sales/test-drives/mine`: trả mảng lịch lái thử của tài khoản, trường tối thiểu `{id, modelCode, modelName, scheduledFor (ISO-8601 có offset), timeSlot, location, status}` để FE vẽ chấm màu trên lịch tháng như lịch dịch vụ.
- Chốt enum `status` (đề xuất `PENDING | CONFIRMED | COMPLETED | CANCELLED`) và quy tắc huỷ (`PATCH .../cancel`) nếu cho phép khách tự huỷ.

**FE đang chờ:** `frontend/apps/customer-portal/src/pages/MyBookingsPage.tsx` — hằng `NO_TEST_DRIVES` là điểm ghép dữ liệu khi API có.

### BE-P1-08 — Lệch bước khung giờ 15 phút (FE) và slot 30 phút (BE) — **ĐÃ CHỐT 30 PHÚT**

Trang đặt lịch của Customer và modal "Đặt lịch mới" của Staff (2026-12-01) từng dùng bộ khung 15 phút 08:00–18:00 (`TimeSlotPicker`); `AppointmentService` xếp slot theo 30 phút và tự làm tròn phút <30 về :00, ≥30 về :30 (`withMinute(...< 30 ? 0 : 30)`).

**Quyết định 2026-12-01 (Product):** chốt slot tiếp nhận **30 phút**. FE đã đổi bộ khung ở cả hai nơi sang bước 30 phút (08:00–08:30 … 17:30–18:00), `slotStartTime` gửi phút :00/:30 như trước.

**Việc BE còn lại:**

- `POST /appointments` và API đổi giờ: chỉ nhận phút `00`/`30`; phút khác trả 400 mã `INVALID_SLOT` (bổ sung vào bảng mã ở BE-P0-02) thay vì làm tròn im lặng — để client cũ/gọi tay không lách slot.
- Kiểm capacity theo đúng slot 30 phút, giữ mã `SLOT_FULL` khi đầy.

### Nghiệm thu P1

- [x] `GET /appointments` trả `customerName`, `customerPhone`, `vehicleModel` cho mọi dòng.
- [x] `GET /vehicles/{vin}` (hoặc API tra cứu khách) trả `customerId` để đặt lịch hộ không cần dán UUID.
- [x] Đổi giờ hẹn lưu được thời gian mới, kiểm slot, giữ mã lịch; FE mở nút "Đổi lịch".
- [x] Hiện thực `ARRIVED` tự động khi tạo Job Card từ lịch hẹn + cột `checked_in_at` (đã chốt hướng 2026-12-01).
- [x] `POST /job-cards/from-appointment/{id}` có `appointment_id` + idempotent (replay 200 kèm Job Card cũ).
- [x] BE tự suy ra `serviceType` và `serviceAdvisorId` từ appointment/token, không tin body.
- [x] CHECK `fuel_level` đúng 5 giá trị + endpoint `POST/GET /job-cards/{id}/intake-images` (đã chốt 2026-12-01, checklist bỏ khỏi MVP).
- [ ] `POST /sales/test-drives` lưu được và `GET /sales/test-drives/mine` trả lịch lái thử để tab "Lịch lái thử" có dữ liệu (BE-P1-07).
- [x] Lịch hẹn chỉ nhận phút `00`/`30`; phút khác trả 400 `INVALID_SLOT` (BE-P1-08, đã chốt slot 30 phút).

---

## BE đã giao & FE kiểm tra — workshop `f57f243` (2026-12-01)

BE workshop đã merge commit `f57f243` ("implement P0/P1 staff portal tasks, intake idempotency, and role guards"). FE đã đọc code + chạy `mvn -pl workshop-service -am test`: **141/141 test pass**. Kết quả đối chiếu:

| Mục | Trạng thái | Bằng chứng |
|---|---|---|
| BE-P0-01 role `WARRANTY_SPECIALIST` (workshop) | ✅ | `SecurityConfig` thêm role cho warranty/recall/job-card/vehicle; Basic demo `warranty:password`; 403 trả JSON `{status, code, message, timestamp}` qua `workshopAccessDeniedHandler`. `advisor:password` và `service.advisor` đều map SERVICE_ADVISOR. |
| BE-P1-01 `GET /appointments` join khách/xe | ✅ | `AppointmentResponseDTO` + `getAppointmentViews` trả `customerName`, `customerPhone`, `vehicleModel`; migration 017 thêm cột `customer_vehicles.customer_name/customer_phone` (seed có dữ liệu demo). |
| BE-P1-02 `GET /vehicles/{vin}` trả khách | ✅ | `VehicleProfileDTO` thêm `customerId/customerName/customerPhone`; `VehicleService#getVehicle` map đủ. |
| BE-P1-03 đổi giờ | ✅ | `PATCH /appointments/{id}/schedule` body `{appointmentDate}`; chỉ BOOKED/RESCHEDULED, validate slot/capacity, giữ `appointmentCode`, set `RESCHEDULED`. |
| BE-P1-04 + P1-05 mục 2 `ARRIVED` | ✅ | `JobCardService#createFromAppointmentResult`: tạo Job Card xong set appointment `ARRIVED` + `checked_in_at` (migration 017); PATCH status vẫn chỉ RESCHEDULED/CANCELLED; lịch ARRIVED trả 409 khi hủy/đổi. |
| BE-P1-05 mục 1 chống trùng | ✅ | `job_cards.appointment_id` + FK + unique partial index; replay trả **200** kèm Job Card cũ (`JobCardIntakeResult.created=false`), lần đầu 201. |
| BE-P1-05 mục 3–5 | ✅ | BE tự map `RECALL → RECALL_SERVICE`, bỏ qua `serviceType` body; advisor resolve từ principal (`advisor` → `service.advisor` → UUID 111…106); foreman validate `FOREMAN_QC` + `is_active`; fuel CHECK 5 giá trị + `INVALID_FUEL_LEVEL`. |
| BE-P1-05 mục 6 ảnh | ✅ | `POST/GET /job-cards/{id}/intake-images` (giữ alias `intake-photos`), tối đa 10 ảnh, chỉ jpg/png, ≤5MB, kiểm magic-byte; rollback xóa object. Checklist đúng như chốt: không làm. |
| BE-P1-08 slot 30 phút | ✅ | `validateSlot` chặn phút ≠ 00/30 (cả giây/nano) → 400 `INVALID_SLOT`; capacity theo slot 30′. |
| BE-P0-02 mã lỗi | ✅ phần lớn | `BusinessException` có code cho appointment/job-card/quotation/warranty; `ResponseStatusException` được map code mặc định theo status. |
| BE-P1-06 CORS | ✅ một phần | `SecurityConfig` có `CorsConfigurationSource` cho 5173–5175/8081/19006; gateway vẫn hoãn theo BE-P0-03. |

**Còn mở sau đợt này:**

1. **BE-P0-01 (phần identity-service):** chưa có `WARRANTY_SPECIALIST` trong `backend/identity-service`; hiện chỉ chạy được bằng Basic demo. Khi bật JWT thật phải bổ sung role/permission vào identity + token.
2. **BE-P1-07 (sales):** `TestDriveController` mới có CRUD staff (`GET/POST/PATCH /api/v1/sales/test-drives`), chưa có `GET .../mine` và luồng huỷ cho khách → tab "Lịch lái thử" của Customer vẫn empty state.
3. **BE-P1-03 (FE):** ✅ đã nối — drawer Lịch hẹn có nút **Đổi lịch** mở modal chọn ngày + `TimeSlotPicker` 30′, gọi `PATCH /appointments/{id}/schedule`; lỗi `SLOT_FULL`/`APPOINTMENT_PAST_DATE`/`INVALID_SLOT` hiện qua `describeWorkshopError`.
4. **FE đã đồng bộ trong đợt này:** mock `backendId` advisor/foreman đổi về UUID seed thật (111…106/111…107 — trước đó `bbb…/ccc…` sẽ bị BE trả 400 `FOREMAN_INVALID`), type `StaffAppointment` thêm `checkedInAt/customerName/customerPhone/vehicleModel`, bảng Lịch hẹn + Tiếp nhận hiển thị tên/SĐT khách và model xe, danh sách tiếp nhận chỉ nhận `BOOKED/RESCHEDULED` đúng như BE, form đặt lịch hộ **tự điền customerId từ VIN**, màn Tiếp nhận có **upload ảnh hiện trạng** (`POST /job-cards/{id}/intake-images`, ≤10 ảnh, jpg/png ≤5MB, xem thumbnail).


---

## Dữ liệu seed thiếu sau khi dựng lại BE `f57f243` (2026-12-01, phát hiện trên DB demo)

FE đã rebuild `mekong-workshop-service` + áp migration 014/015/017. Hai lỗ hổng **dữ liệu** (không phải code) làm luồng FE lỗi, đã khắc phục cục bộ nhưng cần BE/SQL sửa trong seed:

| Mục | Hiện tượng | Nguyên nhân | Đề nghị |
|---|---|---|---|
| BE-P1-05 advisor | Bấm "Tạo Job Card" báo "Bạn không có quyền thực hiện thao tác này với vai trò hiện tại." | `JobCardService#resolveServiceAdvisorId("advisor")` tra `workshop_personnel.login_username='service.advisor'`. Seed `workshop_personnel_seed.sql` có cột `login_username`, nhưng DB demo được init **trước migration `014_workshop_personnel_auth.sql`** (cột `login_username` chưa tồn tại lúc seed chạy) → 3 nhân sự seed thiếu username → BE ném 403 `SERVICE_ADVISOR_REQUIRED`. | Compose chạy migration trước seed nên DB mới không dính; với DB cũ cần chạy lại `docker exec -i mekong-postgres-17 psql -U postgres -d mekong_workshop -v ON_ERROR_STOP=1 < "Data Mekong-Auto/postgresql/workshop_personnel_seed.sql"` (upsert, idempotent). Cân nhắc thêm bước seed lại personnel vào quy trình nâng cấp DB demo. |
| BE-P1-02 / Customer Portal | `GET /vehicles/mine` trả `[]` → màn "Xe của tôi" trống. | `workshop_seed.sql` gán **cả 50 xe** cho khách demo `aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa`, trong khi tài khoản Basic `customer` / `kh.nguyenvanan` map customerId `111…201` (và `kh.bichngoc` → `111…202`). | Seed nên có xe riêng cho `111…201`/`111…202` (VIN 17 ký tự, **không dùng chữ I/O/Q** — BE validate VIN, chữ `O` bị trả 400 `INVALID_REQUEST`). FE đã nạp thủ công 4 xe `RL4BZ3CDXDEMA0001..0004` cho 2 tài khoản demo này. |

---

## BE-P1-09 — Khách huỷ lịch sau khi đã dời (2026-12-01)

- **Hiện tượng:** lịch ở trạng thái `RESCHEDULED` (khách đã đổi giờ) không hủy được — khách kẹt lịch vĩnh viễn sau một lần dời.
- **Nguyên nhân:** `AppointmentService#cancel` (`backend/workshop-service/src/main/java/com/mekong/workshop/service/AppointmentService.java:142`) chỉ chấp nhận `"BOOKED"`, mọi trạng thái khác trả 409 `APPOINTMENT_INVALID_STATE` ("Chỉ lịch hẹn đang BOOKED mới được hủy.").
- **Đề nghị:** cho phép `BOOKED` **và** `RESCHEDULED` (vẫn giữ `rejectArrived` để chặn `ARRIVED`, và giữ nguyên `CANCELLED`/`CONVERTED_CONTRACT` → 409/422). Cần test bổ sung cho nhánh RESCHEDULED.
- **FE:** đã hiện nút **Huỷ lịch** cho cả `BOOKED` và `RESCHEDULED` trong modal ngày của Customer Portal (`MyBookingsPage`). Trước khi BE sửa, bấm huỷ lịch `RESCHEDULED` sẽ nhận lỗi 409 từ BE và hiện câu lỗi; sau khi BE mở điều kiện là chạy đúng, không cần sửa FE.
