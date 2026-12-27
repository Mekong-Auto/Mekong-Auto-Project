# 🛞 Mekong Auto 3S — Ứng dụng Di động Nội bộ (Staff Mobile App - SV08)

Ứng dụng di động đa nền tảng (**React Native + Expo Router + TypeScript**) thuộc hệ thống quản lý đại lý ô tô chính hãng **Mekong Auto 3S (Sales – Service – Spare Parts)** tại Đồng Nai.

Ứng dụng được thiết kế theo ngôn ngữ **"Ngọc Bích Sương Mai"** (Peacock Jade `#0F5D6B` – Nền sương mờ gắn watermark thương hiệu Mekong Auto – Thanh điều hướng Liquid Glass), phục vụ trực tiếp 3 vai trò tác nghiệp hiện trường tại bãi xe, 25 khoang xưởng dịch vụ và khu vực lái thử ngoài showroom.

---

## 1. Tiến độ Hoàn thành Nhiệm vụ SV08 (Mobile Developer)

### Phân hệ Cố vấn Dịch vụ (`SERVICE_ADVISOR`)

- [x] **Định danh phương tiện & Quét mã VIN:** Tích hợp `expo-camera` quét Barcode/QR số khung (VIN 17 ký tự, hỗ trợ đầu mã `MR2 / MR0 / RKL / RL4 / JTN / MHF`), tra cứu hồ sơ xe lưu hành (`customer_vehicles`) và tạo hồ sơ xe mới khi Workshop trả 404.
- [x] **Cảnh báo Triệu hồi tự động (Recall Alert):** Tự động kiểm tra chiến dịch triệu hồi (`recall_campaigns`, `recall_vins`), hiển thị `remedyType`, `completionStatus`, `laborHours`, bật khung cảnh báo đỏ và đính kèm hạng mục triệu hồi vào phiếu tiếp nhận.
- [x] **Lịch hẹn dịch vụ & Vòng đời Phiếu tiếp nhận (`Reception`) đầy đủ:** Hỗ trợ state machine lịch hẹn mới (`PENDING_CONFIRMATION`, `CONFIRMED`, `ARRIVED`, `CANCELLED`, `NO_SHOW` kèm đánh giá đúng giờ/sớm/trễ), tiếp nhận khách đặt lịch (`check-in`) và khách vãng lai (`walk-in`), chuyển trạng thái `WAITING` ↔ `CHECKING`, thêm hạng mục yêu cầu khách hàng kèm mô tả (`description`), cập nhật chẩn đoán sơ bộ (`PATCH /preliminary-diagnosis`), upload ảnh hiện trạng, chốt phiếu (`RECEIVED`), hủy phiếu (`CANCELLED`) và bàn giao tạo Lệnh sửa chữa (`from-reception`).
- [x] **Checklist Tiếp nhận, Lệnh sửa chữa (`Job Card`) & Báo giá dịch vụ:** Kiểm tra ràng buộc số ODO vào xưởng (`intake_odometer >= current_mileage`), chọn mốc bảo dưỡng định kỳ (`5k / 10k / 20k / 40k km`), mức nhiên liệu (`fuel_level`), chụp/chọn nhiều ảnh vết trầy xước thân vỏ (`intake_images`), gửi lại ảnh lỗi, khởi tạo mã lệnh `JC-2026-xxxx`, hiển thị khoang/KTV/chính sách 0đ trên phiếu đã lưu, xem các phiên bản báo giá dịch vụ (`quotations`) kèm phí kiểm tra (`totalInspectionFee`) và gửi báo giá `DRAFT` cho khách (`PATCH /services/quotations/{id}/send`).

### Phân hệ Kỹ thuật viên (`TECHNICIAN`)

- [x] **Điều phối 25 Khoang xưởng (`BAY-01` → `BAY-25`):** Hiển thị danh sách hạng mục kỹ thuật (`job_tasks`) đang mở và lịch sử **`Đã hoàn thành`** (`includeFinished=true`) kèm mã thao tác (`operationCode`), phân loại (`taskType`), giờ công định mức (`standard_labor_hours`), trạng thái duyệt báo giá (`approvalStatus`), VIN, biển số và ảnh xe.
- [x] **Cập nhật tiến độ, Ghi chú kỹ thuật & Khóa thao tác theo trạng thái duyệt / phân công khoang:** Chuyển trạng thái *Chờ nhận việc (`PENDING` / `DISPATCHED`)* → *Đang thực hiện (`IN_PROGRESS`)* → *Hoàn thành (`FINISHED`)* và cập nhật riêng ghi chú kết quả kỹ thuật (`PATCH /services/job-cards/{id}/tasks/{taskId}` notes-only) qua Workshop REST; tự động khóa thao tác và giải thích rõ khi hạng mục đang ở `QUOTED`, `PENDING_APPROVAL`, `REJECTED`, `CANCELLED` hoặc chưa được Quản đốc gán khoang xưởng (`bayId = null` / `JOB_TASK_ASSIGNMENT_REQUIRED`).
- [x] **WebSocket STOMP realtime (`/ws/service-progress`):** Đã hoàn thiện client STOMP đăng ký `/topic/service-progress` và tự động tải lại danh sách công việc khi có thay đổi từ Workshop (trình duyệt web và phiên chưa kết nối socket dùng thao tác kéo để tải lại qua REST). *Lưu ý: cần nghiệm thu runtime trên thiết bị Android thật với server live trước buổi bảo vệ.*

### Phân hệ Tư vấn Bán hàng (`CAR_SALES_STAFF`)

- [x] **Quản lý & Tạo mới Lead chấm điểm AI (AI Lead Scoring):** Hiển thị và tạo mới Lead showroom (`POST /api/v1/sales/leads`, hỗ trợ 8 dòng xe Toyota ID 1–8 và khách hàng độc lập), đọc trạng thái chấm điểm AI (`aiScoringStatus`, `aiModelVersion`, `aiScoredAt`) — chỉ hiển thị điểm (`ai_score` 0–100) và nhãn `🔥 HOT`, `⚡ WARM`, `❄️ COLD` như kết quả AI khi `aiScoringStatus = SCORED`.
- [x] **Bộ lọc Chip AI, Tra cứu Khách hàng & Tìm kiếm Kho VIN:** Lọc tức thì theo nhóm `HOT / WARM / COLD`, tra cứu danh sách & chi tiết khách hàng (`GET /api/v1/sales/customers`), tìm kiếm kho xe VIN không phân biệt hoa thường/dấu tiếng Việt có debounce `250ms`.
- [x] **Đặt lịch, Cập nhật trạng thái, Phản hồi & Thông tin xe P26:** Chụp/đính kèm ảnh Giấy phép lái xe (`license_image_url` bắt buộc) trước khi đặt lịch (`test_drive_appointments`), xem lại lịch sử lái thử kèm tên dòng/phiên bản xe P26 (`modelName`/`variantName`), mở ảnh bằng lái bảo mật qua `GET /api/v1/sales/test-drives/{id}/license-image` (fallback tương thích URL cũ), cập nhật trạng thái (`COMPLETED`, `CANCELLED`) và ghi nhận phản hồi sau lái thử (`PATCH /status`, `PATCH /feedback`).
- [x] **Tra cứu Tồn kho VIN, trạng thái PDI & Chống giữ trùng xe:** Ưu tiên đọc `GET /api/v1/sales/vin-reservations/inventory` (dự phòng `GET /api/v1/vehicles/inventory`), khớp envelope `{ data: [...] }` camelCase của `vehicle-service`, ghép giá niêm yết theo danh mục phiên bản, hiển thị riêng trạng thái kho + trạng thái PDI (`PASSED / PENDING / FAILED`) và cờ giữ xe/hợp đồng Sales (`hasActiveReservation`, `hasContract`), khóa giữ VIN (`STOCK_HOLD` / `PRE_ORDER_INCOMING`), xử lý xung đột HTTP `409` (`VIN_ALREADY_RESERVED` / `VIN_ALREADY_CONTRACTED`) và tự động gợi ý xe đang về (`INCOMING`) còn trống.
- [x] **Báo giá nhanh lăn bánh (`sales_quotations`) & Danh mục 8 dòng / 32 phiên bản:** Nối trực tiếp danh mục xe từ Sales (`GET /api/v1/sales/vehicle-catalog/models` & `/models/{id}/variants`) giúp lập báo giá LIVE độc lập với kho VIN, lưu bản nháp, chọn/đổi/gỡ khuyến mãi đang hiệu lực, tự động tính tổng dự kiến và gửi duyệt `SALES_MANAGER`.

### Nâng cấp UI/UX, Hạ tầng & Kiểm thử Tự động

- [x] **Hệ thống Design Tokens tập trung (`src/theme/tokens.ts`):** Đồng bộ toàn bộ bảng màu Ngọc Bích Sương Mai, bo góc, bóng đổ, thanh dock Liquid Glass và typography trên cả 3 màn hình vai trò.
- [x] **Custom `LuxuryModal`, `ReceiptCard` & `ImageViewer`:** Thay thế `Alert.alert` mặc định bằng hộp thoại bo góc mượt, biên lai điện tử và trình xem ảnh hỗ trợ double-tap zoom `2.4x`, pinch-to-zoom, vuốt dọc để đóng.
- [x] **Kéo xuống để làm mới (`Pull-to-Refresh`):** Tích hợp hook `useRefresh` trên cả 3 màn hình vai trò.
- [x] **Hạ tầng `axiosClient` & Xác thực JWT live (`ENV-MOB-01`):** Tự động dùng `Authorization: Bearer <JWT>` (tự động bật JWT cho cả Sales và Workshop khi `EXPO_PUBLIC_USE_MOCK_API=false`), chuẩn hóa tiền tố `ROLE_`, tự refresh token và dịch mã lỗi `ApiError` sang tiếng Việt.
- [x] **Kiểm thử tự động & CI:** Bộ `60` unit/contract test (`npm test`), kiểm tra TypeScript (`npx tsc --noEmit`), ESLint (`npx eslint src scripts`) và tích hợp CI tại `.github/workflows/frontend-ci.yml` cùng workflow build Android APK `.github/workflows/mobile-android-apk.yml`.

---

## 2. Kiến trúc Kết nối Microservices (6 Databases)

Ứng dụng Mobile giao tiếp với hệ thống Backend thông qua **API Gateway** (hoặc cấu hình URL rời cho từng Microservice trong `.env`) tương ứng với 6 cơ sở dữ liệu PostgreSQL độc lập:

| Phân hệ Microservice | Database Đích | Phụ trách | Các Endpoint & Kênh kết nối từ Mobile App |
| :--- | :--- | :--- | :--- |
| **1. Identity Service** | `mekong_identity` | SV01 / SV10 | `POST /api/v1/auth/internal/login`, `/internal/refresh`, `/internal/logout` |
| **2. Sales & CRM Service** | `mekong_sales` | SV02 + SV09 (AI) | `GET/POST /api/v1/sales/leads`, `GET /api/v1/sales/customers`, `GET /api/v1/sales/vehicle-catalog/models` & `/models/{id}/variants`, `GET /api/v1/sales/vin-reservations/inventory`, `GET/POST /api/v1/sales/test-drives`, `PATCH /api/v1/sales/test-drives/{id}/status`, `PATCH /api/v1/sales/test-drives/{id}/feedback`, `POST /api/v1/sales/test-drives/license-images`, `GET /api/v1/sales/test-drives/{id}/license-image`, `GET/POST /api/v1/sales/quotations`, `GET /api/v1/sales/promotions`, `POST /api/v1/sales/vin-reservations` |
| **3. Vehicle Service** | `mekong_vehicle` | SV03 | `GET /api/v1/vehicles/inventory` (dự phòng trực tiếp khi Sales chưa bật `vin-reservations`; kho VIN, PDI, xe `TEST_DRIVE` và `INCOMING`) |
| **4. Workshop Service** | `mekong_workshop` | SV04 | `GET /api/v1/services/vehicles/{vin}`, `POST /api/v1/services/customer-vehicles`, `GET /api/v1/services/recalls/check/{vin}`, `GET /api/v1/services/appointments`, vòng đời `receptions` (`check-in`, `walk-in`, `start-checking`, `waiting`, `items`, `preliminary-diagnosis`, `intake-images`, `received`, `cancel`), `POST /api/v1/services/job-cards` (`/from-appointment/{id}`, `/from-reception/{id}`), `POST /intake-photos`, `GET /quotations`, `PATCH /quotations/{id}/send`, `GET /job-cards/technician-tasks?includeFinished=true`, `PATCH /job-cards/{id}/tasks/{taskId}` (notes & status), WebSocket STOMP `/ws/service-progress` |
| **5. Spare Parts Service** | `mekong_parts` | SV05 | Đồng bộ chi tiết vật tư qua báo giá & lệnh sửa chữa (`job_card_parts`) |
| **6. Finance** | `mekong_finance` | SV04 | Dữ liệu triệu hồi và liên kết đặt cọc đi qua Workshop / Sales Service |

---

## 3. Hướng dẫn Cài đặt, Khởi chạy & Kiểm thử

### Bước 1: Cài đặt thư viện & Kiểm tra chất lượng cục bộ

Mở Terminal và di chuyển vào thư mục `mobile-app`:

```bash
cd mobile-app
npm install
npx tsc --noEmit
npx eslint src scripts
npm test
npx expo start
```

* `npm test` chạy đủ **60 unit/contract test** (`scripts/sales.test.cjs`, `scripts/workshop-intake.test.cjs`, `scripts/staff-ui.test.cjs`), bao gồm server HTTP giả lập trên `127.0.0.1` kiểm tra đăng nhập, tạo phiếu, upload/gửi lại ảnh multipart, vòng đời Reception, kho VIN + danh mục xe Sales, luồng P26 và các ràng buộc KTV Workshop.
* Build Android APK (`demo` hoặc `live`) có thể chạy qua GitHub Actions workflow `.github/workflows/mobile-android-apk.yml`.

### Kiểm thử tiếp nhận với Workshop dev

Ở **Chế độ demo**, chọn **Vios • 0001** (`RL4BZ3CDX00000001`) để thử cả cảnh báo triệu hồi, hoặc **Fortuner • 0002** (`RL4BZ3CDX00000002`) để thử VIN không có cảnh báo. Hai VIN này cũng có trong seed Workshop.

Tạo `.env.local` trong `mobile-app` khi Workshop và MinIO của nhóm đã chạy. Ví dụ dưới đây dùng dữ liệu seed có sẵn của Workshop và địa chỉ máy ảo Android.

```dotenv
EXPO_PUBLIC_USE_MOCK_API=true
EXPO_PUBLIC_USE_MOCK_SOCKET=true
EXPO_PUBLIC_USE_WORKSHOP_INTAKE_API=true
EXPO_PUBLIC_WORKSHOP_SERVICE_URL=http://10.0.2.2:8084/api/v1
EXPO_PUBLIC_WORKSHOP_ADVISOR_ID=bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb
EXPO_PUBLIC_WORKSHOP_FOREMAN_ID=cccccccc-cccc-cccc-cccc-cccccccccccc
```

Trên iPhone chạy Expo dev, đặt `EXPO_PUBLIC_WORKSHOP_IOS_SERVICE_URL` thành URL mà điện thoại truy cập được. Ví dụ `http://192.168.1.10:8084/api/v1` khi Workshop nghe trên IP LAN của máy tính và hai thiết bị dùng cùng mạng. Máy ảo Android tiếp tục dùng `EXPO_PUBLIC_WORKSHOP_SERVICE_URL`. Tải lại app sau khi đổi cấu hình.

Trên máy ảo Android 17 (API 37), nếu Expo Go báo **Local network access needed**, mở thông báo và cấp quyền **Thiết bị lân cận** cho Expo Go. Sau đó mở lại dự án để kết nối Metro và API dev cục bộ.

Ảnh MinIO trả về với host `localhost`, `127.0.0.1` hoặc `10.0.2.2` sẽ dùng host Workshop của thiết bị và giữ cổng ảnh. Nếu MinIO ở máy khác, dùng URL ảnh mà thiết bị truy cập được. HTTP Basic ở đây dành cho tài khoản và dữ liệu thử nghiệm trong môi trường Expo dev.

1. Khởi động lại Expo, chọn Cố vấn và đăng nhập `advisor` bằng mật khẩu Workshop do nhóm cung cấp.
2. Tra VIN seed `RL4BZ3CDX00000001`. Đối chiếu UUID khách hàng gợi ý từ lịch hẹn hoặc phiếu. Nếu Workshop chưa có hồ sơ liên quan, nhập UUID từ hồ sơ khách.
   Khi Workshop trả về 404 cho một VIN hợp lệ, nhập UUID chủ xe, biển số, hãng, mẫu, năm sản xuất và ODO ở **Tạo hồ sơ xe mới**. Sau khi lưu qua `POST /api/v1/services/customer-vehicles`, app mở luồng tiếp nhận và điền UUID khách hàng cùng ODO vừa lưu.
3. Nhập ODO thực tế, chọn nhiên liệu, mốc bảo dưỡng, vùng kiểm tra và đính kèm ảnh JPG, PNG hoặc WebP. Mốc bảo dưỡng và vùng kiểm tra được lưu trong ghi chú trên phiếu.
4. Lập phiếu (hoặc mở **Phiếu tiếp nhận** để thao tác đủ vòng đời `WAITING` → `CHECKING` → thêm hạng mục/ảnh → `COMPLETED` → bàn giao sang Job Card), rồi mở lại từ **Phiếu đã lưu theo VIN**. Mục **Hạng mục công việc** hiển thị trạng thái, kỹ thuật viên và khoang của từng hạng mục. Chọn **Xem ảnh đã lưu** để kiểm tra ảnh. Nếu ảnh gửi lỗi, bấm **Gửi lại ảnh** trong cùng phiên.

#### Tiếp nhận theo lịch hẹn qua Basic Auth local

Với bản Workshop dev hỗ trợ `POST /api/v1/services/job-cards/from-appointment/{id}`, bật `EXPO_PUBLIC_USE_WORKSHOP_APPOINTMENT_INTAKE=true` cùng `EXPO_PUBLIC_USE_WORKSHOP_INTAKE_API=true`. Đặt `EXPO_PUBLIC_WORKSHOP_SERVICE_URL` theo cổng máy đang chạy. Ví dụ, Android emulator dùng `http://10.0.2.2:8884/api/v1` khi Docker publish cổng `8884`. Sales có thể giữ `EXPO_PUBLIC_USE_MOCK_API=true` trong lúc thử riêng xưởng.

Đăng nhập bằng tài khoản Cố vấn Basic Auth của môi trường, chẳng hạn `service.advisor`. Đặt `EXPO_PUBLIC_WORKSHOP_FOREMAN_ID` thành UUID Quản đốc đang hoạt động trong DB. Seed chuẩn dùng `11111111-1111-4111-8111-111111111107` cho `foreman.qc`. Workshop lấy Cố vấn từ phiên Basic Auth và lấy VIN, khách hàng từ lịch đã chọn. Luồng tiếp nhận trực tiếp vẫn cần UUID Cố vấn trong cấu hình Basic Auth.

Tra VIN `RL4BZ3CDX00000001`, chọn `APT-20260101-0001` khi lịch đang ở trạng thái hợp lệ (`PENDING_CONFIRMATION`, `CONFIRMED` hoặc `ARRIVED`), rồi có thể chọn **Check-in tạo Phiếu tiếp nhận** hoặc lập thẳng Job Card sau khi nhập ODO, mức nhiên liệu và đính kèm ảnh. Để kiểm tra ảnh đã lưu, mở phiếu `JC-DEMO-VIOS-001` trên bản seed có ảnh. Trên điện thoại thật, dùng host Workshop và MinIO mà thiết bị truy cập được qua mạng.

Trong **Phiếu đã lưu theo VIN → Xem báo giá dịch vụ**, Cố vấn có thể xem các phiên bản Workshop đã lưu, tổng tiền công, phụ tùng, thuế và mốc gửi, duyệt hoặc giữ phụ tùng nếu có. Chi tiết phụ tùng hiển thị số lượng và đơn giá lưu trên từng báo giá. Khi hạng mục được tạo từ bảng giá thao tác, màn KTV hiển thị thêm mã `operationCode` đi cùng hạng mục.

### Kiểm thử Kỹ thuật viên với Workshop dev

Khi Workshop đã chạy với API danh sách công việc theo KTV, thêm vào `.env.local` và khởi động lại Expo.

```dotenv
EXPO_PUBLIC_USE_MOCK_API=true
EXPO_PUBLIC_USE_WORKSHOP_TECH_API=true
EXPO_PUBLIC_WORKSHOP_SERVICE_URL=http://10.0.2.2:8084/api/v1
EXPO_PUBLIC_WORKSHOP_TECHNICIAN_ID=dddddddd-dddd-dddd-dddd-dddddddddddd
```

Trong cấu hình Basic Auth local, dùng UUID khớp với tài khoản Workshop. Bản Workshop cũ dùng `technician`. Bản mới có thể dùng `tech.staff01` hoặc `tech.staff02` khi Basic Auth được bật. App gọi `PATCH` để cập nhật trạng thái và lấy thêm chi tiết Job Card để hiển thị VIN, biển số và ảnh.

Trên Android/iOS, đặt `EXPO_PUBLIC_USE_MOCK_SOCKET=false` để thử WebSocket native. App lấy host và cổng từ URL Workshop (hoặc `EXPO_PUBLIC_WS_URL`) rồi kết nối `/ws/service-progress`. Khi nhận thông báo trên `/topic/service-progress`, app tải lại danh sách của KTV. Trình duyệt và phiên chưa kết nối WebSocket dùng thao tác kéo xuống để tải lại.

### Kiểm thử Lead AI, Lái thử và Báo giá (Sales)

Giữ `EXPO_PUBLIC_USE_MOCK_API=true` để chạy demo Sales. Đặt lịch dùng giờ Việt Nam, từ 08:00 đến trước 18:00. Báo giá demo dùng phí và hạn mức minh họa.

- Trong **Lead AI & Lái thử**, bấm **+ Tạo Lead** để tạo Lead showroom mới, hoặc vào **Lịch đã đặt** để mở lại lịch theo khách/mã phiếu, cập nhật trạng thái lái thử và lưu phản hồi sau lái thử.
- Trong **Báo giá nhanh**, vào **Báo giá đã tạo** để xem lại chi tiết số tiền, chọn/đổi/gỡ khuyến mãi và theo dõi trạng thái duyệt.

Lịch sử demo lưu cục bộ trên thiết bị hoặc trình duyệt. Trong phiên đặt lịch, mở chi tiết và bấm **Xem ảnh bằng lái** để xem ảnh đã đính kèm. Sau khi đăng xuất hoặc tải lại app, phiếu vẫn mở lại được cùng thông tin và phản hồi đã lưu. Ảnh và đường dẫn ảnh bằng lái không nằm trong dữ liệu lịch sử được lưu cục bộ.

Mobile đọc Lead và thông tin khách hàng lồng nhau (hoặc thông tin liên hệ độc lập) theo hợp đồng Sales trên `develop`. Khi tạo Lead, app hiển thị rõ trạng thái AI (`SCORED`, `UNSUPPORTED_INPUT`, `UNAVAILABLE`, ...) và chỉ xem điểm là kết quả AI khi `SCORED`. Trong chế độ kết nối Sales, app lưu báo giá thành bản nháp, đọc 20 báo giá gần nhất từ máy chủ và gửi duyệt qua một thao tác riêng.

- **Lịch đã đặt** đọc 20 lịch lái thử gần nhất trên Sales, gồm trạng thái, phản hồi đã lưu và thao tác cập nhật trực tiếp. Với ảnh được gửi qua API Sales, vào chi tiết lịch và chọn **Xem ảnh bằng lái**.
- **Kho VIN** yêu cầu chọn báo giá đã duyệt, còn hạn của đúng khách và phiên bản trước khi tạo phiếu giữ xe. Kiểm tra hạn giữ VIN và trạng thái chờ cọc trên phiếu Sales trả về.
- Khi Sales báo `VIN_ALREADY_RESERVED` hoặc `VIN_ALREADY_CONTRACTED` (HTTP 409), mobile đánh dấu VIN đó không khả dụng, đọc lại kho để tìm xe `INCOMING` cùng phiên bản rồi cho người dùng chọn báo giá để gửi yêu cầu giữ xe khác. Kéo xuống để đồng bộ lại trạng thái kho.

Để nghiệm thu đặt lịch thật, cần phiên Sales hợp lệ, kho xe có VIN `TEST_DRIVE` và API HTTPS. Chọn hoặc chụp ảnh JPEG/PNG tối đa 5 MiB. Mobile gửi multipart `file` cho Lead đã chọn, sau đó dùng tham chiếu ảnh Sales trả về để đặt lịch.

Trong **Bán hàng → Khách hàng**, tìm theo tên, điện thoại hoặc email, rồi chạm vào kết quả để xem thông tin liên hệ (`GET /api/v1/sales/customers` phân trang từ 1 và `GET /api/v1/sales/customers/{customerId}`).

### Đăng nhập nhân viên qua Identity/Gateway (Chế độ Live)

Khi chạy kết nối server thật qua API Gateway, chỉ cần đặt `EXPO_PUBLIC_USE_MOCK_API=false` và `EXPO_PUBLIC_API_BASE_URL` (ví dụ `https://api.mekongauto3s.id.vn/api/v1`):

- `EXPO_PUBLIC_USE_IDENTITY_WORKSHOP` **mặc định tự động bật (`true`) khi `EXPO_PUBLIC_USE_MOCK_API=false`** và tự tắt khi chạy demo — đảm bảo toàn bộ request Sales và Workshop đều gửi `Authorization: Bearer <JWT>` qua Gateway (không gửi Basic Auth). Chỉ cần điền `true`/`false` nếu muốn ghi đè thủ công trong môi trường dev.
- Các URL service lẻ để trống sẽ tự đi qua `EXPO_PUBLIC_API_BASE_URL`. Địa chỉ Gateway trên điện thoại thật cần HTTPS; Expo dev chấp nhận HTTP tại `localhost`, `127.0.0.1` và `10.0.2.2`.
- Chọn vai trò rồi nhập tài khoản do nhóm cấp (`sales.staff01`, `service.advisor`, `tech.staff01`). App giữ phiên an toàn trong bộ nhớ, tự làm mới khi token sắp hết hạn và chuẩn hóa quyền kể cả khi JWT có tiền tố `ROLE_`.
- Khi bật JWT Workshop, UUID Cố vấn và KTV lấy tự động từ phiên Identity. `EXPO_PUBLIC_WORKSHOP_FOREMAN_ID` vẫn cần trỏ đến Quản đốc đang hoạt động để lập phiếu (`11111111-1111-4111-8111-111111111107` ở môi trường seed chuẩn).

### Điều kiện nghiệm thu trên môi trường live / dev chung

| Phụ trách | Cần bàn giao / Kiểm tra |
| :--- | :--- |
| **Identity / Gateway (SV01 / SV10)** | URL HTTPS (`https://api.mekongauto3s.id.vn/api/v1`) và tài khoản `CAR_SALES_STAFF`, `SERVICE_ADVISOR`, `TECHNICIAN` thử nghiệm (bổ sung `tech.staff02` nếu cần demo 2 KTV JWT song song). |
| **Sales & AI (SV02 / SV09)** | Dữ liệu Lead thuộc tài khoản kiểm thử, báo giá `APPROVED` còn hạn, lịch lái thử, AI service sẵn sàng chấm điểm và MinIO bật `SALES_LICENSE_IMAGE_STORAGE_ENABLED` cho ảnh bằng lái. |
| **Vehicle (SV03)** | Đã bàn giao `vehicle-service` (`:8083`) và HTTP adapter từ Sales trên `develop` (PR #199); cần xác nhận bản deploy có đủ seed `IN_WAREHOUSE` / `DISPLAY` / `INCOMING` / `TEST_DRIVE`. |
| **Workshop (SV04)** | Nhân sự khớp UUID tài khoản Identity, phiếu đã bàn giao xuống xưởng (`handedOffAt`) và hạng mục đã gán đủ KTV + khoang (`bayId`), MinIO ảnh tiếp nhận truy cập được từ thiết bị và kênh WebSocket STOMP `/ws/service-progress`. |
| **DevOps (SV10)** | Đã bật `vehicle-service`, `finance-service` và `EXPO_PUBLIC_WORKSHOP_FOREMAN_ID` trong Docker/PWA (PR #201); còn merge PR `feature/mobile-app` vào `develop` và chạy `.github/workflows/mobile-android-apk.yml` phát hành APK `live`. |
