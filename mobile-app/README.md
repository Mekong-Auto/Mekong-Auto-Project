# 🛞 Mekong Auto 3S — Ứng dụng Di động Nội bộ (Staff Mobile App - SV08)

Ứng dụng di động đa nền tảng (**React Native + Expo Router + TypeScript**) thuộc hệ thống quản lý đại lý ô tô chính hãng **Mekong Auto 3S (Sales – Service – Spare Parts)** tại Đồng Nai.

Ứng dụng được thiết kế theo ngôn ngữ **"Luxury Minimalist"** (Trắng – Đen – Xanh dương), phục vụ trực tiếp 3 vai trò tác nghiệp hiện trường tại bãi xe, 25 khoang xưởng dịch vụ và khu vực lái thử ngoài showroom.

---

## 1. Tiến độ Hoàn thành Nhiệm vụ SV08 (Mobile Developer)

### Phân hệ Cố vấn Dịch vụ (`SERVICE_ADVISOR`)

- [X] **Định danh phương tiện & Quét mã VIN:** Tích hợp `expo-camera` quét Barcode/QR số khung (VIN 17 ký tự) và tra cứu hồ sơ xe lưu hành (`customer_vehicles`).
- [X] **Cảnh báo Triệu hồi tự động (Recall Alert):** Tự động kiểm tra chiến dịch triệu hồi (`recall_campaigns`, `recall_vins`), bật khung cảnh báo đỏ và tự động đính kèm hạng mục triệu hồi vào phiếu tiếp nhận.
- [X] **Checklist Tiếp nhận & Lập Lệnh sửa chữa (Job Card):** Kiểm tra ràng buộc số ODO vào xưởng (`intake_odometer >= current_mileage`), chọn mốc bảo dưỡng định kỳ (`5k / 10k / 20k / 40k km`), mức nhiên liệu (`fuel_level`), chụp/chọn nhiều ảnh vết trầy xước thân vỏ (`intake_images` JSONB) và khởi tạo mã lệnh `JC-2026-xxxx`.

### Phân hệ Kỹ thuật viên (`TECHNICIAN`)

- [X] **Điều phối 25 Khoang xưởng (`BAY-01` → `BAY-25`):** Hiển thị danh sách hạng mục kỹ thuật (`job_tasks`) được giao kèm giờ công định mức (`standard_labor_hours`) và biển số xe.
- [X] **Cập nhật tiến độ hạng mục qua Workshop REST:** Đã kiểm tra trên Android khi chuyển *Chờ nhận việc (`PENDING`)* → *Đang thực hiện (`IN_PROGRESS`)* → *Hoàn thành (`FINISHED`)*. Trạng thái QC của cả Job Card theo luồng riêng trên Workshop.
- [ ] **Nghiệm thu cập nhật qua WebSocket STOMP (`/ws/service-progress`):** Workshop PR #76 đã phát sự kiện khi phân công hoặc đổi trạng thái. Mobile đăng ký `/topic/service-progress` và tải lại danh sách của KTV. Cần kiểm tra trên bản Workshop đã cập nhật cùng hai tài khoản KTV. Trình duyệt dùng thao tác kéo để tải lại qua REST.

### Phân hệ Tư vấn Bán hàng (`CAR_SALES_STAFF`)

- [X] **Quản lý Lead chấm điểm AI (AI Lead Scoring):** Hiển thị danh sách khách hàng tiềm năng (`leads`) sắp xếp theo điểm số AI (`ai_score` 0–100) và nhãn phân loại `🔥 HOT`, `⚡ WARM`, `❄️ COLD`.
- [X] **Bộ lọc Chip AI & Tìm kiếm Kho VIN thông minh:** Lọc tức thì theo nhóm `HOT / WARM / COLD` (chạm lại để bỏ lọc) và tìm kiếm kho xe VIN không phân biệt hoa thường/dấu tiếng Việt có debounce `250ms`.
- [X] **Đặt lịch lái thử & Ràng buộc Bằng lái xe:** Chụp/đính kèm ảnh Giấy phép lái xe (`license_image_url` bắt buộc `NOT NULL` theo CSDL) trước khi xác nhận lịch hẹn (`test_drive_appointments`).
- [X] **Tra cứu Tồn kho VIN & Chống giữ trùng xe (Tình huống 1):** Khóa giữ số VIN (`STOCK_HOLD` / `PRE_ORDER_INCOMING`), mô phỏng xử lý xung đột khi 2 tư vấn viên cùng giữ chiếc bán tải màu đỏ cuối cùng và tự động đề xuất xe đang vận chuyển từ hãng (`INCOMING`).
- [X] **Báo giá nhanh lăn bánh (`sales_quotations`):** Tự động tính thuế trước bạ (10%), phí biển số, bảo hiểm vật chất và kiểm tra hạn mức chiết khấu tự quyết (20.000.000 VNĐ) để gắn cờ `requires_manager_approval = true` trình `SALES_MANAGER` phê duyệt.

### Nâng cấp UI/UX & Hạ tầng Kỹ thuật

- [X] **Hệ thống Design Tokens tập trung (`src/theme/tokens.ts`):** Đồng bộ toàn bộ bảng màu, bo góc, bóng đổ và typography từ màn hình đăng nhập.
- [X] **Custom `LuxuryModal` & `ReceiptCard`:** Thay thế 100% `Alert.alert` mặc định bằng hộp thoại bo góc lớn, hiệu ứng `Animated` (fade + scale) và phiếu biên lai điện tử (Receipt Card).
- [X] **Trình xem ảnh toàn màn hình (`ImageViewer`):** Hỗ trợ chạm đúp (double-tap zoom `2.4x`), chụm 2 ngón tay (`pinch-to-zoom`) và vuốt dọc để đóng khi kiểm tra ảnh vết xước xe hoặc ảnh bằng lái.
- [X] **Kéo xuống để làm mới (`Pull-to-Refresh`):** Tích hợp hook `useRefresh` (`~800ms`) trên cả 3 màn hình vai trò.
- [X] **Hạ tầng `axiosClient` & Định tuyến Microservices:** Tự động đính kèm `Authorization: Bearer <JWT>` qua `expo-secure-store`, bắt lỗi `401 Unauthorized` / mất mạng bằng tiếng Việt.

---

## 2. Kiến trúc Kết nối Microservices (6 Databases)

Ứng dụng Mobile giao tiếp với hệ thống Backend thông qua **API Gateway** (hoặc cấu hình port rời cho từng Microservice trong `.env`) tương ứng với 6 cơ sở dữ liệu PostgreSQL độc lập:

| Phân hệ Microservice           | Database Đích     | Phụ trách      | Các Endpoint & Kênh kết nối từ Mobile App                                                                                                                                                                                                                                       |
| :------------------------------- | :------------------ | :--------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **1. Identity Service**    | `mekong_identity` | SV01 / SV10      | `POST /api/v1/auth/internal/login`, `/internal/refresh` và `/internal/logout` theo tiền tố `/api/v1/auth`. |
| **2. Sales & CRM Service** | `mekong_sales`    | SV02 + SV09 (AI) | `GET /api/v1/sales/leads`, `GET/POST /api/v1/sales/test-drives`, `GET/POST /api/v1/sales/quotations`, `POST /api/v1/sales/vin-reservations`. |
| **3. Vehicle Service**     | `mekong_vehicle`  | SV03             | Mobile chờ `GET /api/v1/vehicles/inventory` để tra kho và gợi ý xe đang về. Phiếu giữ VIN được tạo qua Sales. |
| **4. Workshop Service**    | `mekong_workshop` | SV04 (Bình)     | Tiếp nhận thật dùng `GET /api/v1/services/vehicles/{vin}`, `GET /api/v1/services/recalls/check/{vin}`, `POST /api/v1/services/job-cards`, `POST /api/v1/services/job-cards/{id}/intake-photos` và `GET /api/v1/services/job-cards/{id}`. Màn KTV có chế độ demo. |
| **5. Spare Parts Service** | `mekong_parts`    | SV05             | Đồng bộ trạng thái vật tư qua lệnh sửa chữa (`job_card_parts`)                                                                                                                                                                                                           |
| **6. Finance**             | `mekong_finance`  | SV04 (Bình)     | Tra cứu triệu hồi trên màn Cố vấn đi qua Workshop Service.                                                                                                                                                                                                                   |

---

## 3. Hướng dẫn Cài đặt & Khởi chạy

### Bước 1: Cài đặt thư viện

Mở Terminal và di chuyển vào thư mục `mobile-app`:

```bash
cd mobile-app
npm install
npx expo install expo-secure-store
npx expo start
```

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
4. Lập phiếu, rồi mở lại từ **Phiếu đã lưu theo VIN**. Mục **Hạng mục công việc** hiển thị trạng thái, kỹ thuật viên và khoang của từng hạng mục. Chọn **Xem ảnh đã lưu** để kiểm tra ảnh. Nếu ảnh gửi lỗi, bấm **Gửi lại ảnh** trong cùng phiên. App gửi tiếp các ảnh chưa được xác nhận trên cùng phiếu. Khi mất phản hồi lúc gửi ảnh, hãy mở lại phiếu để xem ảnh đã lên trước khi gửi lại.

Chạy `node --test scripts/workshop-intake.test.cjs` để kiểm tra hợp đồng API. Bộ test tự mở một server HTTP giả lập trên `127.0.0.1` để kiểm tra đăng nhập, tạo phiếu, gửi lại ảnh multipart và đọc lại ảnh. Để nghiệm thu trên thiết bị, dùng Workshop và MinIO thật theo các bước trên.

#### Tiếp nhận theo lịch hẹn qua Basic Auth local

Với bản Workshop dev hỗ trợ `POST /api/v1/services/job-cards/from-appointment/{id}`, bật `EXPO_PUBLIC_USE_WORKSHOP_APPOINTMENT_INTAKE=true` cùng `EXPO_PUBLIC_USE_WORKSHOP_INTAKE_API=true`. Đặt `EXPO_PUBLIC_WORKSHOP_SERVICE_URL` theo cổng máy đang chạy. Ví dụ, Android emulator dùng `http://10.0.2.2:8884/api/v1` khi Docker publish cổng `8884`. Sales có thể giữ `EXPO_PUBLIC_USE_MOCK_API=true` trong lúc thử riêng xưởng.

Đăng nhập bằng tài khoản Cố vấn Basic Auth của môi trường, chẳng hạn `service.advisor`. Đặt `EXPO_PUBLIC_WORKSHOP_FOREMAN_ID` thành UUID Quản đốc đang hoạt động trong DB. Seed chuẩn dùng `11111111-1111-4111-8111-111111111107` cho `foreman.qc`. Workshop lấy Cố vấn từ phiên Basic Auth và lấy VIN, khách hàng từ lịch đã chọn. Luồng tiếp nhận trực tiếp vẫn cần UUID Cố vấn trong cấu hình Basic Auth.

Tra VIN `RL4BZ3CDX00000001`, chọn `APT-20260101-0001` nếu lịch đang `BOOKED` hoặc `RESCHEDULED`, rồi nhập ODO, chọn mức nhiên liệu và đính kèm ảnh. Để kiểm tra ảnh đã lưu, mở phiếu `JC-DEMO-VIOS-001` trên bản seed có ảnh. Trên điện thoại thật, dùng host Workshop và MinIO mà thiết bị truy cập được qua mạng.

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

Trên Android/iOS, đặt `EXPO_PUBLIC_USE_MOCK_SOCKET=false` để thử WebSocket native. App lấy host và cổng từ URL Workshop rồi kết nối `/ws/service-progress`. Khi nhận thông báo trên `/topic/service-progress`, app tải lại danh sách của KTV. Trình duyệt và phiên chưa kết nối WebSocket dùng thao tác kéo xuống để tải lại.

### Kiểm thử lái thử và báo giá

Giữ `EXPO_PUBLIC_USE_MOCK_API=true` để chạy demo Sales. Đặt lịch dùng giờ Việt Nam, từ 08:00 đến trước 18:00. Báo giá demo dùng phí và hạn mức minh họa.

- Trong **Lead AI & Lái thử**, vào **Lịch đã đặt** để mở lại lịch theo khách hoặc mã phiếu.
- Trong **Báo giá nhanh**, vào **Báo giá đã tạo** để xem lại chi tiết số tiền và trạng thái duyệt.

Lịch sử demo lưu cục bộ trên thiết bị hoặc trình duyệt. Trong phiên đặt lịch, mở chi tiết và bấm **Xem ảnh bằng lái** để xem ảnh đã đính kèm. Sau khi đăng xuất hoặc tải lại app, phiếu vẫn mở lại được cùng thông tin đã đính kèm. Ảnh và đường dẫn ảnh bằng lái không nằm trong dữ liệu lịch sử được lưu.

Mobile đọc Lead và thông tin khách hàng lồng nhau theo hợp đồng Sales trên `develop`. Trong chế độ kết nối Sales, app lưu báo giá thành bản nháp, đọc 20 báo giá gần nhất từ máy chủ và gửi duyệt qua một thao tác riêng. Sales trả về tổng tiền và trạng thái sau khi gửi. Phí đăng ký và bảo hiểm trên phiếu thật là số tiền dự tính do nhân viên nhập.

Trong **Báo giá nhanh → Báo giá đã tạo**, mở bản nháp để chọn, đổi hoặc gỡ khuyến mãi. Danh sách lấy từ Sales với bộ lọc đang hiệu lực. Sales kiểm tra điều kiện áp dụng cho từng xe và trả về mã khuyến mãi, chiết khấu và tổng tiền mới. Báo giá có chiết khấu nhập tay cần được xử lý theo quy tắc Sales trước khi áp khuyến mãi.

- **Lịch đã đặt** đọc 20 lịch lái thử gần nhất trên Sales, gồm trạng thái và phản hồi đã lưu. Với ảnh được gửi qua API Sales, vào chi tiết lịch và chọn **Xem ảnh bằng lái**. App tải ảnh bằng phiên Sales hiện tại và chỉ giữ ảnh trong bộ nhớ khi xem.
- **Kho VIN** yêu cầu chọn báo giá đã duyệt, còn hạn của đúng khách và phiên bản trước khi tạo phiếu giữ xe. Kiểm tra hạn giữ VIN và trạng thái chờ cọc trên phiếu Sales trả về.
- Khi Sales báo `VIN_ALREADY_RESERVED` hoặc `VIN_ALREADY_CONTRACTED` (HTTP 409), mobile đánh dấu VIN đó không khả dụng, đọc lại kho để tìm xe `INCOMING` cùng phiên bản rồi cho người dùng chọn báo giá để gửi yêu cầu giữ xe khác. Kéo xuống để đồng bộ lại trạng thái kho. Nếu báo giá đã có phiếu giữ còn hiệu lực, mobile hướng dẫn kiểm tra phiếu đó trên Sales.

Để nghiệm thu đặt lịch thật, cần phiên Sales hợp lệ, kho xe có VIN `TEST_DRIVE` và `EXPO_PUBLIC_SALES_SERVICE_URL` trỏ tới API HTTPS. Chọn hoặc chụp ảnh JPEG/PNG tối đa 5 MiB. Mobile gửi multipart `file` cho Lead đã chọn, sau đó dùng tham chiếu ảnh Sales trả về để đặt lịch. Nếu gửi ảnh thành công nhưng đặt lịch lỗi, chọn lại thời gian hoặc thử lại với cùng ảnh trong phiên hiện tại. App chỉ gửi ảnh mới khi nhân viên chọn ảnh khác.

Chạy `node --test scripts/sales.test.cjs` để kiểm tra hợp đồng, lịch hẹn và báo giá mô phỏng.

Trong **Bán hàng → Khách hàng**, tìm theo tên, điện thoại hoặc email, rồi chạm vào kết quả để xem thông tin liên hệ. Demo dùng lại khách mẫu của Sales. Khi chạy với API, màn hình dùng `GET /api/v1/sales/customers` (phân trang từ 1) và `GET /api/v1/sales/customers/{customerId}` qua phiên Sales hiện có. Màn hình chỉ đọc và cần JWT Sales hợp lệ để nghiệm thu với dữ liệu dev.

### Đăng nhập nhân viên qua Identity/Gateway

Với Sales thật, đặt `EXPO_PUBLIC_USE_MOCK_API=false`. Để bật JWT cho cả Cố vấn và KTV với bản Workshop mới, đặt thêm `EXPO_PUBLIC_USE_IDENTITY_WORKSHOP=true`. Các URL service để trống sẽ dùng `EXPO_PUBLIC_API_BASE_URL` của Gateway. Địa chỉ Gateway trên điện thoại thật cần HTTPS và phải truy cập được từ thiết bị. Bản Expo dev chấp nhận HTTP tại `localhost`, `127.0.0.1` và `10.0.2.2`.

Chọn vai trò rồi nhập tài khoản do nhóm cấp. App giữ phiên trong bộ nhớ, tự làm mới khi token sắp hết hạn và yêu cầu đăng nhập lại khi khởi động lại ứng dụng. Tài khoản buộc đổi mật khẩu lần đầu thực hiện trên Staff Portal trước. Khi bật JWT Workshop, UUID Cố vấn và KTV lấy từ phiên Identity. `EXPO_PUBLIC_WORKSHOP_FOREMAN_ID` vẫn cần trỏ đến Quản đốc đang hoạt động để lập phiếu.

Khi tra VIN ở màn Cố vấn, chọn lịch đã đặt hoặc đã đổi hẹn để lập phiếu từ lịch đó. Workshop lấy VIN và khách hàng từ lịch, chuyển lịch sang đã đến và trả lại phiếu cũ nếu lịch đã được tiếp nhận. App mở phiếu đã có và giữ ảnh hiện trạng đã lưu trên phiếu đó.

### Điều kiện nghiệm thu trên môi trường dev chung

| Phụ trách | Cần bàn giao |
| --- | --- |
| Sales / DevOps | URL Sales dev truy cập được từ Android và iPhone, `GET /health` trả HTTP 200 và PostgreSQL `UP`, dữ liệu dev có Lead thuộc tài khoản kiểm thử, báo giá `APPROVED` còn hạn và lịch lái thử. |
| Identity / Gateway | URL HTTPS đã triển khai và tài khoản `CAR_SALES_STAFF`, `SERVICE_ADVISOR`, `TECHNICIAN` thử nghiệm. Kiểm tra JWT do Identity cấp được Gateway, Sales và Workshop chấp nhận. |
| Vehicle | API kho VIN với mã phiên bản, giá và trạng thái. Seed VIN có thể giữ, VIN `INCOMING` cùng phiên bản và VIN `TEST_DRIVE` để nghiệm thu các luồng tương ứng. |
| Sales / lưu trữ | P21 đã có hợp đồng POST multipart và GET ảnh riêng tư. Để nghiệm thu cần bật `SALES_LICENSE_IMAGE_STORAGE_ENABLED`, cấp bucket MinIO riêng và cung cấp URL HTTPS Sales cùng phiên có quyền trên Lead kiểm thử. |
| Workshop | Bản chạy chứa PR #76, nhân sự Workshop khớp UUID tài khoản Identity, VIN có lịch hẹn, hai KTV có hạng mục riêng và MinIO truy cập được từ thiết bị. |
