# Workshop BE — bổ sung 2026-12-08 (Tiếp nhận & chuẩn hoá Mục 1)

Tài liệu BE của ngày **2026-12-08**, tách khỏi `WORKSHOP_BE_TASKS_P3_2026-12-03.md` theo yêu cầu: nội dung phát sinh trong ngày nằm ở file riêng, file P3 giữ nguyên phần đã giao trước đó. Giữ mã `BE-P3-xx` và số câu hỏi gốc để không lệch tham chiếu.

Bối cảnh: FE staff/customer hoàn tất module tiếp nhận (check-in, hạng mục yêu cầu, khách duyệt trên cổng khách) và đợt chuẩn hoá **"Mục 1 — Đặt lịch & Tiếp nhận"** (spec v2.0 TN01–TN60). Các mục dưới đây phát hiện từ smoke thật trên Docker ngày 2026-12-08; FE đã có phương án tạm và chưa gọi các API chưa tồn tại.

## Mục tiếp nhận & hợp đồng API (BE-P3-22…28)

### BE-P3-22 — Liệt kê phiếu tiếp nhận đang mở cho staff

- Module receptions (migration 022) chỉ có `GET /receptions/mine` (khách) và `GET /receptions/{id}` — **không có API danh sách cho staff**, nên màn Tiếp nhận xe không mở lại được phiếu đang làm nếu URL không mang `receptionId`.
- FE tạm: vào lại qua lịch hẹn (check-in idempotent theo `appointmentId`) hoặc giữ URL `?receptionId=`; xe walk-in tạo xong mà tải lại trang là mất dấu phiếu.
- **Đề nghị:** `GET /api/v1/services/receptions?status=CHECKING,WAITING&date=&vin=` trả `{id, receptionNumber, type, status, vin, licensePlate, customerName, customerPhone, appointmentId, itemCount, createdAt, checkingStartedAt, receivedAt}`; quyền `SERVICE_ADVISOR`/`FOREMAN_QC`. Nếu muốn đếm nhanh cho Dashboard thì thêm `GET /receptions/stats` hoặc trả `meta.total`.
- FE: khi có endpoint, thay lối tắt `?receptionId=` bằng danh sách phiếu đang mở ngay trong tab Tiếp nhận.
- **Bổ sung 2026-12-08:** lỗi `OPEN_RECEPTION_EXISTS` (409 khi VIN đã có phiếu mở của lịch khác) hiện không trả định danh phiếu đang mở, nên FE chỉ báo được câu chung. Đề nghị trả kèm `details: {receptionId, receptionNumber, appointmentId, status}` để FE hiện nút **Mở phiếu đang có** ngay trên banner lỗi. FE tạm: sổ cục bộ "Phiếu tiếp nhận gần đây" (localStorage) + map câu lỗi tiếng Việt.

### BE-P3-23 — Tạo Job Card từ phiếu tiếp nhận đã RECEIVED

- Luồng mới: **RECEIVED** là mốc chốt hiện trạng (km, xăng, checklist ngoại thất, ảnh, hạng mục + chẩn đoán), nhưng Job Card vẫn chỉ tạo được qua `POST /job-cards/from-appointment/{appointmentId}`. Xe **walk-in không có lịch hẹn nên không mở được Job Card**; xe có lịch hẹn nếu tạo Job Card từ appointment thì bỏ qua toàn bộ dữ liệu tiếp nhận.
- **Đề nghị:** `POST /job-cards/from-reception/{receptionId}` (hoặc tự tạo khi `POST /receptions/{id}/received`) mang theo intake (odometer, fuel, checklist, ảnh), copy hạng mục đã `ACCEPTED` thành task, lưu `reception_id` trên Job Card để truy vết. Chốt rule: còn hạng mục `PENDING_APPROVAL` thì chặn tạo Job Card hay tạo task chờ duyệt?
- FE: sau RECEIVED hiện chỉ báo "chờ BE bổ sung API"; nút **Mở Job Card** sẽ nối khi có endpoint.

### BE-P3-24 — Tra cứu khách hàng cho tiếp nhận walk-in

- Walk-in bắt buộc `customerId` (UUID tài khoản đã có) nhưng **không có API tra khách theo SĐT/tên**; cố vấn phải dán UUID thủ công — thực tế không dùng được khi khách đứng quầy. Xe mới thì BE tự tạo hồ sơ `customer_vehicles` (tốt), nhưng khách mới chưa có tài khoản vẫn bị chặn (`CUSTOMER_ID_REQUIRED`).
- **Đề nghị:** `GET /api/v1/services/customers?phone=&name=&limit=` (quyền `SERVICE_ADVISOR`) trả `{id, fullName, phone, email?}` để autofill khi gõ SĐT; hoặc cho phép walk-in tạo khách vãng lai bằng `customerId = null` + tên/SĐT (chốt với identity-service).
- FE: form walk-in hiện có ô UUID + tự điền lại tên/SĐT cho hồ sơ xe; sẽ đổi sang ô SĐT có gợi ý khi có endpoint.

### BE-P3-25 — Check-in lại lịch hẹn khi phiếu cũ đã huỷ

- Smoke 2026-12-08: check-in idempotent theo `appointmentId` trả lại **phiếu cũ đang CANCELLED** (không tạo phiếu mới, không báo lỗi), nên lịch hẹn `ARRIVED` bị kẹt vĩnh viễn nếu phiếu trước lỡ huỷ. Lỗi này cũng xảy ra với AppointmentController.createFromAppointment nếu luồng cũ còn dùng.
- **Đề nghị:** khi phiếu gắn `appointment_id` ở trạng thái `CANCELLED`, check-in trả **409** (`RECEPTION_CANCELLED`) kèm hướng dẫn, hoặc cho phép tạo phiếu tiếp nhận mới (bỏ unique theo appointment nếu không còn phiếu đang mở). Nếu chọn mở lại: ghi audit `REOPENED` thay vì phá tính idempotent.
- FE tạm: nhận diện response `CANCELLED` để cảnh báo "phiếu đã huỷ, chưa thể check-in lại" thay vì báo thành công.

### BE-P3-26 — Lệch mã model giữa validate đặt lịch và dữ liệu xe (BUG)

- Smoke 2026-12-08: `AppointmentService.VEHICLE_MODELS` hardcode `COROLLA-CROSS`, `COROLLA-ALTIS`, `HILUX-REVO`, nhưng `customer_vehicles` seed dùng `VIOS`, `FORTUNER`, `HILUX`, `CAMRY`, `INNOVA-CROSS`, `COROLLA_CROSS`. Kết quả: **mọi xe seed đều bị 422 `UNSUPPORTED_VEHICLE_MODEL`** khi kiểm tra khung giờ/đặt lịch — cổng khách không đặt được lịch trên dữ liệu demo.
- **Đề nghị:** chuẩn hoá về danh mục `service_vehicle_models` (đọc DB thay vì hardcode), hoặc cập nhật seed theo đúng mã validate; chốt quy ước dấu `-`/`_` và viết migration map dữ liệu cũ. Lưu ý FE hiển thị nguyên `model` từ API nên không ảnh hưởng giao diện, chỉ chặn nghiệp vụ.
- Ảnh hưởng test: FE phải tạo xe test riêng với `modelCode=HILUX-REVO` để smoke tiếp.

### BE-P3-27 — Huỷ lịch bắt buộc `reason` dù body khai báo optional

- Smoke 2026-12-08 (FE): controller `PATCH /appointments/{id}/cancel` khai báo `@Valid @RequestBody(required = false) AppointmentActionRequest`, nhưng record `AppointmentActionRequest` gắn `@NotBlank` cho `reason`. Gửi `{}` khi khách/cố vấn bỏ trống lý do → **400** `reason: must not be blank` — trái với ý "optional" của chữ ký controller và ô "Lý do (tuỳ chọn)" trên UI.
- **Đề nghị:** hoặc bỏ `@NotBlank` (giữ `@Size(max = 1000)`), hoặc bắt buộc lý do ở UI (bỏ nhãn "tuỳ chọn"). Chọn xong thì FE bám theo.
- FE tạm (đã sửa 2026-12-08): `cancelAppointment` (customer) và `cancelStaffAppointment` (staff) luôn gửi lý do mặc định không rỗng khi người dùng bỏ trống ("Khách huỷ lịch hẹn qua cổng khách hàng" / "Cố vấn huỷ lịch hẹn"). Đã smoke: PATCH 200, DB `CANCELLED`, `appointment_history.reason` lưu đúng.
- **Quan sát phụ (không chặn):** PATCH gửi body `null` (axios tự đặt `Content-Type: application/x-www-form-urlencoded`) làm BE ném `HttpMediaTypeNotSupportedException` nhưng `GlobalExceptionHandler` map thành **500** thay vì **415** — nên sửa mapping để client không hiểu nhầm là lỗi server.
- **Quan sát CORS (dev):** allowlist `SecurityConfig` chỉ có `localhost:5173/5174/5175/8081/19006`; chạy Vite ở `127.0.0.1:5176` bị 403 "Invalid CORS request" ngay cả request same-origin vì browser vẫn gửi `Origin` khi POST/PATCH. FE dev phải dùng đúng host/port trong allowlist; nếu muốn linh hoạt hơn, bổ sung origin dev `127.0.0.1:*` hoặc cấu hình allowlist qua env.

### BE-P3-28 — Tra cứu lịch hẹn để tiếp nhận chưa hỗ trợ VIN

- Smoke 2026-12-08 (FE): `GET /receptions/appointments` chỉ nhận đúng một trong ba tiêu chí `appointmentCode` / `phone` / `licensePlate` (xem `ReceptionController`). Cố vấn nhập VIN vào ô mã lịch hẹn → 0 kết quả; muốn tra xe theo VIN phải biết biển số hoặc SĐT khách.
- **Bối cảnh thực tế:** VIN cần khi (1) xe bảo hành/triệu hồi chưa gắn biển, (2) xe mới giao chưa có biển, (3) khách đọc VIN trên giấy tờ. Biển số vẫn là tiêu chí chính; VIN chỉ là tiêu chí phụ.
- **Đề nghị:** thêm `@RequestParam(required = false) String vin` vào endpoint (giữ rule "đúng một tiêu chí"), so khớp chính xác, chuẩn hoá hoa/thường như VIN ở các endpoint khác.
- FE: sẽ thêm lựa chọn **Số VIN** vào dropdown tra cứu khi BE xác nhận; chưa gọi param trước để tránh lỗi 400.

## Đối chiếu tài liệu chuẩn hoá "Mục 1 — Đặt lịch & Tiếp nhận" (2026-12-08)

Nguồn: `muc_1_dat_lich_tiep_nhan_chuan_hoa (1).docx` (spec v2.0, TN01–TN60) + `ý kiến.docx`. BE hiện thực (commit `3f384a6` + `52f1b0f`) đạt phần lớn luồng chính; các điểm dưới đây còn lệch spec, FE đã ghi nhận và chưa gọi trước để tránh lỗi.

### BE-P3-29 — PENDING_CONFIRMATION không đánh được NO_SHOW

- Spec 9.3 cho phép `PENDING_CONFIRMATION → NO_SHOW`; BE chỉ nhận từ `CONFIRMED`: `AppointmentService.markNoShow` có `require("CONFIRMED".equals(status))` → 409 `APPOINTMENT_INVALID_STATE`.
- Hệ quả: khách tự đặt (PENDING) rồi không đến thì cố vấn chỉ có thể huỷ, mất ngữ nghĩa "không đến" trong báo cáo.
- Đề nghị: cho `NO_SHOW` từ cả `PENDING_CONFIRMATION` và `CONFIRMED` (giữ điều kiện thời gian sau giờ hẹn).

### BE-P3-30 — Ngưỡng NO_SHOW cứng 15 phút, không cấu hình được

- `NO_SHOW_GRACE_MINUTES = 15` hard-code trong `AppointmentService`; thông điệp lỗi cũng ghi cứng "ít nhất 15 phút". Spec yêu cầu ngưỡng cấu hình.
- Đề nghị: đưa vào bảng cấu hình (ví dụ `workshop_appointment_settings.no_show_grace_minutes`) hoặc application property, trả kèm trong DTO lịch hẹn để FE hiển thị đúng mốc.

### BE-P3-31 — Không ghi nhận khách đến sớm/trễ

- `markArrived` không kiểm/không lưu thời điểm so với giờ hẹn; response không có `earlyMinutes`/`lateMinutes`; chưa có ngưỡng "trễ" để phân loại. Spec TN03/TN04 yêu cầu.
- Đề nghị: lưu `arrived_at` + tính chênh lệch khi check-in, trả `earlyMinutes`/`lateMinutes` (hoặc `punctualityStatus`) trong DTO + history.

### BE-P3-32 — Thiếu chuyển CHECKING → WAITING

- Spec 9.4 cho phép chuyển hai chiều CHECKING ↔ WAITING; BE chỉ có `startChecking` (WAITING → CHECKING). Không có endpoint/đường quay lại WAITING (ví dụ khách chờ phụ tùng).
- Đề nghị: thêm `POST /receptions/{id}/waiting` (hoặc PATCH status có kiểm quyền) + ghi history.

### BE-P3-33 — Chốt RECEIVED không bắt có ít nhất 1 hạng mục

- Spec TN50 yêu cầu phiếu tiếp nhận phải có ≥1 hạng mục dịch vụ trước khi RECEIVED; `ReceptionService.receive` chỉ kiểm checklist/odo/xăng/bàn giao/khách đồng ý, không đếm `service_request_items`.
- Hệ quả: phiếu RECEIVED rỗng hạng mục vẫn qua, Job Card sau này không có việc.
- Đề nghị: thêm require "có ít nhất 1 hạng mục chưa CANCELLED" trước khi chuyển RECEIVED (mã lỗi mới, ví dụ `RECEPTION_ITEM_REQUIRED`).

### BE-P3-34 — Ảnh tiếp nhận từ chối WEBP

- Spec cho phép JPEG/PNG/WEBP; `MinioStorageService.ALLOWED_TYPES = {image/jpeg, image/png}` và migration 022 `content_type CHECK (...)` cũng khóa jpeg/png.
- Đề nghị: thêm `image/webp` (sửa cả hằng số, CHECK constraint bằng migration mới) nếu muốn khách chụp bằng điện thoại mặc định WEBP.

### BE-P3-35 — Chặn trùng phiếu tiếp nhận đang mở chưa đủ phạm vi

- Unique index `ux_receptions_vin_open` chỉ `WHERE status IN ('CHECKING','WAITING')`; phiếu RECEIVED nhưng Job Card chưa đóng vẫn cho mở phiếu mới cùng VIN. Spec TN60 muốn chặn đến khi xong lệnh sửa chữa.
- Kèm BE-P3-25: check-in lại lịch hẹn đã có phiếu CANCELLED trả về phiếu huỷ một cách im lặng (200) thay vì 409 hoặc tạo phiếu mới.
- Đề nghị: chốt lại quy tắc "một phiếu mở / một VIN" (gồm RECEIVED chưa đóng RO) và trả lỗi rõ ràng cho FE.

### BE-P3-36 — Walk-in bắt buộc customerId có sẵn

- `ReceptionWalkInRequest.customerId` bắt buộc UUID khách đã tồn tại; chưa có luồng tạo khách mới tại quầy. Spec TN37 cho phép tiếp nhận khách vãng lai (có/không tài khoản).
- Hiện FE staff dùng ô nhập UUID tay (ghi chú BE-P3-24). Đề nghị chốt: tạo khách tối thiểu (tên + SĐT) ngay trong walk-in, hoặc API tra/tạo khách.

### BE-P3-37 — Đặt lịch bắt buộc VIN; booking không nhận REPAIR/DIAGNOSTIC

- `AppointmentCreateRequest.vin` `@NotBlank @Size(17,17)` và service tự validate ownership trước khi tạo. Spec cho phép đặt trước khi có VIN (VIN chốt ở tiếp nhận).
- Booking chỉ nhận item `MAINTENANCE_PACKAGE`/`OPERATION`; spec TN28/TN30 cho phép mô tả triệu chứng → hạng mục REPAIR/DIAGNOSTIC ngay từ lịch hẹn (hiện chỉ lưu `note` và cố vấn nhập lại ở tiếp nhận).
- Đề nghị: (a) nới VIN thành optional khi khách đã đăng nhập (hoặc giữ bắt buộc nhưng chốt là quyết định), (b) cho phép item mô tả tự do chuyển thành REPAIR/DIAGNOSTIC khi tạo lịch.

### BE-P3-38 — Chưa có endpoint trạng thái khung giờ theo ngày (FE đang gọi lẻ)

- FE mới tô xám khung giờ bằng cách gọi `POST /appointments/availability` cho **từng** khung trong ngày (≈18 request/lần kiểm tra) để biết khung nào bị đầy/ngoài giờ/nghỉ lễ.
- Đề nghị: endpoint trả danh sách khung 30 phút của một ngày kèm `status`/`reason` (hoặc batch availability) để FE gọi 1 lần.

### BE-P3-39 — "Kiểm tra – sửa chữa theo yêu cầu" chưa có hình thức trên lịch hẹn (FE mới đổi UI 2026-12-08)

- FE thay thẻ dịch vụ "Đồng sơn & thân vỏ" bằng **"Kiểm tra – sửa chữa theo yêu cầu"**, khi chọn khách bắt buộc chọn thêm 1 trong 2 hình thức: **Chỉ kiểm tra** (xưởng kiểm tra, báo lỗi, báo giá; chỉ thu phí kiểm tra, không sửa) hoặc **Sửa chữa theo yêu cầu** (khách nêu hạng mục, xưởng chỉ làm đúng các hạng mục đó).
- Hiện cả 2 hình thức vẫn gửi `serviceType: GENERAL_REPAIR` và chỉ nằm trong `note` — BE chưa phân biệt được, nên không thể tính phí kiểm tra, không chặn phát sinh ngoài yêu cầu, và màn tiếp nhận/báo giá staff cũng không biết khách chọn hình thức nào.
- Đề nghị: thêm field trên `AppointmentCreateRequest`/response (vd `requestMode: INSPECTION | REPAIR_ON_REQUEST`, chỉ áp cho `GENERAL_REPAIR` hoặc service type riêng), giá phí kiểm tra theo model/cấu hình, và quy tắc báo giá: `INSPECTION` chỉ tạo biên bản lỗi + báo giá (không tự tạo task sửa); `REPAIR_ON_REQUEST` chặn thêm hạng mục ngoài danh sách khách nêu (hoặc buộc khách duyệt lại).
- Logic còn lại cố ý để sau theo yêu cầu người dùng; FE đang chỉ đổi giao diện.

## Ghi chú FE liên quan (2026-12-08)

- **BE-P3-12 không còn dùng:** màn Tiếp nhận viết lại theo module receptions, người bàn giao nhập tay, không còn picker cố vấn/quản đốc; BE-P3-12 chỉ còn cần nếu muốn validate người bàn giao theo tài khoản nhân viên.
- **Cổng khách duyệt hạng mục — đã xong 2026-12-08:** trang `/customer/in-workshop` ("Xe trong xưởng") liệt kê hạng mục theo phiếu, nút **Đồng ý/Từ chối** (từ chối bắt buộc lý do) gọi `GET /receptions/mine` + `PATCH /receptions/{id}/items/{itemId}/approval`.
- **Đợt chuẩn hoá Mục 1 — đã xong 2026-12-08 (FE):** trang đặt lịch bắt buộc đăng nhập (`RequireAuth` + quay lại trang đích sau login), chọn nhanh xe từ `/vehicles/mine`, khung giờ dừng ở 17:30 và tô xám khung không khả dụng theo BE, gửi kèm `items` gói bảo dưỡng (`MAINT-<km>`, tự bỏ hạng mục nếu BE báo gói không áp dụng do BE-P3-26); trang lịch hẹn thêm **Đổi giờ** (PATCH `/appointments/{id}/schedule`); form staff thêm chọn **Gói bảo dưỡng** và gửi `items`.
- Việc FE sẽ nối khi BE xong: BE-P3-22 → thay lối tắt `?receptionId=` bằng danh sách phiếu đang mở; BE-P3-23 → nút **Mở Job Card** sau RECEIVED; BE-P3-24 → ô SĐT tra khách có gợi ý thay UUID; BE-P3-28 → thêm lựa chọn **Số VIN** vào dropdown tra cứu; BE-P3-38 → thay vòng gọi availability từng khung bằng 1 endpoint theo ngày; BE-P3-39 → gửi kèm hình thức kiểm tra/sửa chữa và hiển thị phí kiểm tra.

## Câu hỏi BE cần trả lời (giữ số thứ tự gốc 31–51)

31. BE-P3-22: shape endpoint liệt kê phiếu tiếp nhận (lọc `status`/`date`/`vin`, phân trang) và có trả kèm tên khách/ItemCount để vẽ danh sách không? Có cần `GET /receptions/stats` cho Dashboard?
32. BE-P3-23: tạo Job Card từ reception bằng endpoint riêng hay tự động ngay khi RECEIVED? Hạng mục còn `PENDING_APPROVAL` thì chặn tạo Job Card hay tạo task ở trạng thái chờ?
33. Hạng mục tiếp nhận do **khách duyệt/từ chối** (`PATCH /receptions/{id}/items/{itemId}/approval`) — khách vào màn nào? Cổng khách chưa có trang phiếu tiếp nhận; có cần bổ sung màn "phiếu tiếp nhận + hạng mục chờ duyệt" (`GET /receptions/mine`) trong đợt này không?
34. Availability: khách gọi `POST /appointments/availability` chỉ với `vin` + `appointmentDate` (JWT tự suy `customerId`) — xác nhận là đúng contract chứ không bắt khách gửi `customerId`; và staff luôn phải gửi `customerId` kể cả khi VIN thuộc khách khác? (BE hiện trả `CUSTOMER_ID_REQUIRED`/ownership như FE đang map.)
35. BE-P3-24: có mở API tra khách theo SĐT/tên cho cố vấn, hay chấp nhận cho walk-in khách vãng lai không có tài khoản (tạo `customerId` tạm)? Nếu mở tra cứu thì trả những field nào để FE autofill tên/SĐT?
36. BE-P3-25: phiếu tiếp nhận đã CANCELLED thì check-in lại lịch hẹn nên 409 hay cho tạo phiếu mới (hoặc mở lại phiếu cũ có audit)? Có cần chặn huỷ phiếu khi lịch hẹn vẫn `ARRIVED` để tránh kẹt không?
37. BE-P3-27: lý do huỷ lịch là **bắt buộc** hay **tuỳ chọn**? Nếu tuỳ chọn thì bỏ `@NotBlank`; nếu bắt buộc thì FE đổi nhãn UI và validate trước khi gửi (hiện FE tự điền lý do mặc định).
38. Mapping lỗi: `HttpMediaTypeNotSupportedException` (415) có thể sửa `GlobalExceptionHandler` trả đúng 415 thay vì 500 để FE phân biệt lỗi client/server không?
39. BE-P3-28: có đồng ý thêm tiêu chí `vin` vào endpoint tra cứu lịch hẹn tiếp nhận (vẫn đúng một tiêu chí mỗi lần tra), hay muốn dồn thành một endpoint search chung (mã lịch hẹn/SĐT/biển số/VIN) dùng cho cả Lịch hẹn và Tiếp nhận?
40. BE-P3-29: có mở `NO_SHOW` cho lịch `PENDING_CONFIRMATION` không, hay cố ý chỉ cho `CONFIRMED` (khách tự đặt không đến thì buộc huỷ)?
41. BE-P3-30: ngưỡng NO_SHOW 15 phút có chuyển vào bảng cấu hình được không, và có trả ngưỡng hiện hành trong DTO để FE hiển thị thay vì hard-code?
42. BE-P3-31: có lưu `arrived_at` + trả `earlyMinutes`/`lateMinutes` khi check-in không? Ngưỡng "trễ" dùng chung 15 phút hay cấu hình riêng?
43. BE-P3-32: có thêm chuyển `CHECKING → WAITING` (khách chờ phụ tùng/chờ quyết định) không, hay giữ một chiều WAITING → CHECKING như hiện tại?
44. BE-P3-33: chốt RECEIVED có nên bắt buộc ≥1 hạng mục chưa CANCELLED không (spec TN50)? Nếu có, trả mã lỗi gì để FE hiển thị?
45. BE-P3-34: có chấp nhận ảnh WEBP cho hiện trạng tiếp nhận không (sửa hằng số + CHECK constraint)?
46. BE-P3-35: quy tắc "một phiếu mở / một VIN" có nên gồm cả phiếu RECEIVED chưa đóng RO không? Check-in lại lịch đã có phiếu CANCELLED nên 409 hay tạo phiếu mới (BE-P3-25)?
47. BE-P3-36: walk-in khách vãng lai — tạo khách tối thiểu (tên + SĐT) ngay trong API walk-in, hay mở endpoint tra/tạo khách cho cố vấn (liên quan BE-P3-24)?
48. BE-P3-37: VIN có giữ bắt buộc khi đặt lịch không? Có cho hạng mục REPAIR/DIAGNOSTIC mô tả triệu chứng ngay từ lịch hẹn không?
49. BE-P3-38: có làm endpoint trạng thái các khung giờ trong ngày (hoặc batch availability) để FE bỏ vòng gọi 18 request/lần kiểm tra không?
50. BE-P3-39: chốt field tên/shape cho hình thức "Chỉ kiểm tra" vs "Sửa chữa theo yêu cầu" (thêm `requestMode` trên lịch hẹn hay service type riêng), và phí kiểm tra lưu ở đâu (bảng giá theo model, cấu hình xưởng)?
51. BE-P3-39: với "Chỉ kiểm tra", sau khi khách duyệt báo giá sửa thì chuyển thành lịch sửa/báo giá bình thường hay tạo phiếu mới? Với "Sửa chữa theo yêu cầu", hạng mục ngoài yêu cầu bị chặn ở bước nào (tiếp nhận hay báo giá)?
