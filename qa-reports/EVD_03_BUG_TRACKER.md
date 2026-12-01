# Sổ Theo dõi Lỗi & Bằng chứng Xác minh Sửa lỗi (`EVD_03`) — Mekong Auto 3S

| Thông tin | Chi tiết |
| :--- | :--- |
| **Dự án** | Mekong Auto 3S — Hệ thống Quản lý Đại lý Ô tô 3S (Đề tài 16) |
| **Phụ trách QA** | Mai Xuân Hiển (SV10 — QA Automation & DevOps) |
| **Phạm vi rà soát** | Cổng kiểm soát chất lượng trước khi gộp PR vào nhánh `develop` (PR #76 `feature/workshop-service`, PR #77 `test-api` Identity/Gateway/Frontend) |
| **Cập nhật lần cuối** | `01/12/2026` (trên mốc nền `origin/develop` @ `39245f7`) |
| **Tổng hợp trạng thái** | **8 lỗi/điểm lệch đã phát hiện → 8 / 8 ĐÃ ĐÓNG (CLOSED & VERIFIED)** — **0 lỗi Blocker/High còn mở** |

---

## 1. Bảng tổng hợp toàn bộ Bug đã phát hiện & Xác minh đóng

| Mã lỗi | Mức độ | Phân hệ / Nhánh nguồn | Phụ trách sửa | Mô tả ngắn vấn đề | Commit / PR khắc phục | Kết quả xác minh hồi quy (QA SV10) | Trạng thái |
| :--- | :---: | :--- | :---: | :--- | :--- | :--- | :---: |
| **`BUG-AUTH-01`** | **High** | Customer Portal Nginx (`5173`) — `test-api` | SV01 | Proxy `/api/workshop/` giữ nguyên header `WWW-Authenticate: Basic`, khiến trình duyệt bật popup đăng nhập native khi chưa đăng nhập hoặc bị `401`. | `f706687` (PR #77) | Đã khóa bằng test tự động `#15` (`15_Regression_BUG_AUTH_01_No_WWW_Authenticate`) trong `MekongAuto_Auth_Gateway_Security` & check #19 trong `smoke-test.ps1` (`WWW-Authenticate=hidden`). | **CLOSED** |
| **`BUG-AUTH-02`** | **High** | API Gateway (`8080`) — `test-api` | SV01 | Chưa chặn/gỡ triệt để các header nội bộ (`X-User-Id`, `X-User-Roles`, `X-User-Type`) do client giả mạo gửi lên trước khi định tuyến xuống microservice. | `f706687` (PR #77) | Đã xác minh ở test `#04` (`04_Gateway_Header_Spoofing_Blocked`) trong `MekongAuto_Auth_Gateway_Security`: Gateway xóa header giả mạo và ghi đè theo JWT RS256 hợp lệ. | **CLOSED** |
| **`BUG-AUTH-03`** | **Critical** | Identity Service (`8081`) — `test-api` | SV01 | Seed mật khẩu BCrypt ban đầu trong `01_identity.sql` bị lệch hash, khiến toàn bộ tài khoản mẫu (`sales.staff01`, `admin.system`, `kh.nguyenvanan`...) không đăng nhập được bằng `MekongAuto@2026`. | `f706687` (`018_identity_fix_seed_password_hash.sql`, PR #77) | Đã chạy `database-init` và kiểm chứng đăng nhập thật thành công cho 8 tài khoản vai trò khác nhau trên Postman & k6 (`200 OK`). | **CLOSED** |
| **`BUG-AUTH-04`** | **High** | Identity Service (`8081`) — `test-api` | SV01 | API `/api/v1/auth/*/logout` giải mã payload JWT thô để đưa `jti` vào Redis blacklist mà chưa xác thực chữ ký RS256, cho phép kẻ tấn công bơm rác `auth:blacklist:<jti_gia>` vào Redis (Redis Pollution / DoS). | `f706687` (PR #77) | Đã khóa bằng test tự động `#14` (`14_Regression_BUG_AUTH_04_Forged_Logout`) trong `MekongAuto_Auth_Gateway_Security` + kiểm tra trực tiếp `redis-cli EXISTS auth:blacklist:qa-regression-forged` trả **`0`**. | **CLOSED** |
| **`BUG-AUTH-05`** | **Medium** | Identity Service (`8081`) — `test-api` | SV01 | JWT `aud` (audience) chưa bao phủ đủ cả 3 miền dịch vụ (`mekong-3s`, `mekong-sales`, `mekong-workshop`), gây lỗi `401 invalid_token` khi `sales-service` / `workshop-service` xác thực trực tiếp qua JWKS. | `f706687` (PR #77) | Đã xác minh ở test `#03` (`03_Internal_Login_SalesStaff`) trong `MekongAuto_Auth_Gateway_Security` (đủ 3 `aud`) và chạy xuyên tuyến thành công sang `sales-service:8082` + `workshop-service:8084`. | **CLOSED** |
| **`BUG-AUTH-06`** | **Medium** | Refresh Token Rotation (`8081`) — `test-api` | SV01 | Khi phát hiện tái sử dụng refresh token cũ (**Reuse Detection**), cần thu hồi toàn bộ chuỗi phiên/family và đưa access token đang hoạt động vào blacklist ngay lập tức. | `f706687` (PR #77) | Đã khóa bằng chuỗi test #11 → #12 → #13 trong `MekongAuto_Auth_Gateway_Security`: gửi lại cookie cũ trả `401`, accessToken mới lập tức bị từ chối `401`. | **CLOSED** |
| **`BUG-AUTH-07`** | **Medium** | Frontend Auth / Build (`frontend/`) — `test-api` | SV01 | Thiếu đồng bộ cấu hình type-check/test/CORS và cơ chế tự refresh phiên khi token hết hạn trên 3 portal (`customer-portal`, `staff-portal`, `admin-portal`). | `f706687` (PR #77) | Đã xác minh trực tiếp trước khi gộp PR #77: `type-check` 11/11, `vitest` 93/93, `build` 3/3 cổng thành công; container `5173` & `5174` healthy. | **CLOSED** |
| **`BUG-INFRA-08`** | **Medium** | DevOps Docker Compose (`devops/docker/docker-compose.yml`) | SV10 | Sau khi PR #76 & PR #77 gộp vào `develop`: (1) `sales-service` bị lặp dòng `SPRING_PROFILES_ACTIVE=dev`; (2) `workshop-service` vẫn để trống mặc định `WORKSHOP_JWT_ISSUER` / `WORKSHOP_JWT_JWK_SET_URI` khiến không bật xác thực RS256 JWKS mặc định; (3) `docker-ci.yml` thiếu 4 image mới (`api-gateway`, `identity-service`, `customer-portal`, `staff-portal`). | Nhánh `feature/qa-devops` (Gói 1.1 & 1.3) | Đã sửa sạch trong `docker-compose.yml`, `.env.example`, `docker-ci.yml`; kiểm chứng `docker compose config -q` (cả 3 profile), `smoke-test.ps1 -IncludeFrontend` **19/19 PASS**, k6 Workshop JWT thật **PASS 100%**. | **CLOSED** |

---

## 2. Chi tiết quy trình kiểm soát cổng chất lượng (Quality Gate) đã áp dụng

1. **Vòng kiểm duyệt PR #76 (`feature/workshop-service`, merge `c40b4cf`):**
   - Kiểm tra unit/integration test Maven `workshop-service`: **141 / 141 PASS**.
   - Kiểm tra tương thích migration `014`, `015`, `017_workshop_staff_intake.sql` trên dữ liệu sống (`fuel_level`, `workshop_personnel`, `appointment_id` unique index).
   - Kiểm thử tranh chấp đồng thời thật bằng k6 (`TC_CONC_02`): khóa công suất 25 khoang (`lockActiveBays`) và idempotency tiếp nhận Job Card (`findByIdForUpdate`) **PASS 100%**.
2. **Vòng kiểm duyệt PR #77 (`test-api` — Identity + API Gateway + Frontend, merge `39245f7`):**
   - Phát hiện **7 lỗi thực tế (`BUG-AUTH-01` → `BUG-AUTH-07`)** qua 3 vòng audit, lập báo cáo gửi SV01 sửa triệt để trước khi cho phép gộp vào `develop`.
   - Sau commit sửa lỗi `f706687`, QA SV10 tái kiểm tra toàn bộ Maven (`16/16 PASS`), Frontend (`type-check 11/11`, `vitest 93/93`, `build 3/3`), kiểm tra thủ công trên trình duyệt thật + xây dựng bộ test hồi quy tự động **`MekongAuto_Auth_Gateway_Security` (17/17 PASS)** khóa vĩnh viễn các lỗi bảo mật này.

---

## 3. Các điểm lưu ý theo dõi ở giai đoạn tiếp theo (Chờ code các thành viên khác)

| Hạng mục | Trạng thái hiện tại | Hành động QA/DevOps khi có PR mới |
| :--- | :--- | :--- |
| **`vehicle-service` (`:8083`)** | Đang ở profile `pending` (chưa có code từ SV03) | Khi SV03 mở PR: gỡ `pending` khỏi `docker-compose.yml`, mở khóa ca `TC_RBAC_07.1` (`POST :8083/api/v1/vehicles/pdi-inspections`) và bổ sung `vehicle-service` vào `docker-ci.yml` + `smoke-test.ps1`. |
| **`finance-service` (`:8086`)** | Đang ở profile `pending` (chưa có code từ SV06) | Khi SV06 mở PR: gỡ `pending`, bổ sung test đối soát `TC_FIN_01..03` trực tiếp trên `8086` + kiểm thử idempotency giao dịch tiền và đồng bộ webhook/callback sang `sales-service`. |
| **`parts-service` (`:8085`) JWT Security** | Đã đi qua API Gateway (`:8080`) nhưng bản thân `8085` chưa bật Spring Security Resource Server | Khi SV05 bổ sung JWT + `@PreAuthorize` cho `parts-service`, bật kiểm tra RBAC trực tiếp trên `8085` trong `MekongAuto_RBAC_11Roles` (`TC_RBAC_06`) và `smoke-test.ps1`. |
