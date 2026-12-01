# Bằng chứng Kiểm thử API Tự động (`EVD_01`) — Mekong Auto 3S

| Thông tin | Chi tiết |
| :--- | :--- |
| **Dự án** | Mekong Auto 3S — Hệ thống Quản lý Đại lý Ô tô 3S (Đề tài 16) |
| **Phụ trách** | Mai Xuân Hiển (SV10 — QA Automation & DevOps) |
| **Nhánh / Mốc nền** | `feature/qa-devops` đồng bộ `origin/develop` @ `39245f7` (sau PR #76 Workshop & PR #77 Identity/Gateway) |
| **Công cụ chạy** | Postman CLI `v1.83.1` (`postman collection run`) trên cụm Docker Staging sống |
| **Ngày thực thi** | `01/12/2026` |
| **Kết quả tổng hợp** | **115 / 115 Assertions PASS (100% dịch vụ đang hoạt động)** — **0 lỗi assertion** *(1 ca `TC_RBAC_07.1` đang chờ `vehicle-service:8083` thuộc profile `pending`)* |

---

## 1. Bảng kết quả chi tiết 5 bộ kiểm thử Postman

| STT | Bộ kiểm thử (`postman/collections/...`) | Dịch vụ kiểm thử | Requests thực thi | Assertions PASS | Lỗi Assertion | Thời gian TB | Tổng thời gian | Trạng thái |
| :-: | :--- | :--- | :-: | :-: | :-: | :-: | :-: | :-: |
| 1 | `MekongAuto_Auth_Gateway_Security` *(Mới)* | `8080`, `8081`, `8082`, `8085`, `5173` | 17 | **17 / 17** | 0 | 75 ms | 1.8 s | **PASS** |
| 2 | `MekongAuto_AI_LeadScoring` | `8000` (AI Lead Scoring) | 8 | **8 / 8** | 0 | 28 ms | 0.6 s | **PASS** |
| 3 | `MekongAuto_Sim02_Recall_Backorder_Claim` | `3001`, `8084`, `8085` | 9 | **9 / 9** | 0 | 359 ms | 3.6 s | **PASS** |
| 4 | `MekongAuto_E2E_VIN_Lifecycle` *(JWT thật)* | `8080`, `8081`, `8082`, `8084`, `8085` | 33 | **33 / 33** | 0 | 110 ms | 5.5 s | **PASS** |
| 5 | `MekongAuto_RBAC_11Roles` *(JWT thật)* | `8080`, `8081`, `8082`, `8084`, `8085` | 48 *(+1 chờ `8083`)* | **48 / 48** | 0 | 41 ms | 4.8 s | **PASS (48/48 sống)** |
| | **TỔNG CỘNG** | **8 dịch vụ sống** | **115** | **115 / 115** | **0** | — | **16.3 s** | **100% PASS** |

---

## 2. Điểm nâng cấp nổi bật trong `EVD_01` (so với giai đoạn dùng Mockoon JWT)

1. **Chuyển đổi 100% request xác thực Sales, Admin & Workshop (80/80 request) sang JWT RS256 THẬT từ `identity-service` (`8081`):**
   - Toàn bộ request cần xác thực trong `MekongAuto_E2E_VIN_Lifecycle` (14 Sales + 18 Workshop), `MekongAuto_RBAC_11Roles` (29 Sales/Admin + 14 Workshop) và `MekongAuto_Sim02_Recall_Backorder_Claim` (5 Workshop) đã bỏ hoàn toàn JWT tĩnh của Mockoon và toàn bộ biến Basic Auth `secret: true` cũ (`basic_auth_*`), chuyển sang tự động đăng nhập thật qua `POST http://localhost:8080/api/v1/auth/{internal|customer}/login` cho đầy đủ 9 tài khoản vai trò (`admin.system`, `gm.director`, `sales.manager`, `sales.staff01`, `finance.cashier`, `service.advisor`, `foreman.qc`, `tech.staff01`, `kh.nguyenvanan`).
   - Cơ chế tự kiểm tra hạn `exp` (`CryptoJS.enc.Base64`) + TTL 30 giây + tự xóa cache ngay ở request đầu tiên (`E2E_01` / `1.1`) và kho tự chọn 15 VIN cho mỗi bộ test giúp chạy lặp liên tiếp ổn định 100% trên cả **Postman Desktop UI** lẫn **Postman CLI** (đã xác minh chạy 2 lượt liên tiếp đạt **230 / 230 assertions PASS**).
   - Mở khóa ca **`TC_RBAC_09.1` (`SYSTEM_ADMIN`)** chạy thật trên `http://localhost:8080/api/v1/auth/me` (xác nhận đủ quyền `IDENTITY_MANAGE`, `AUDIT_READ` và `defaultRoute = /admin/system`).
2. **Bổ sung bộ kiểm thử chuyên biệt `MekongAuto_Auth_Gateway_Security` (17 ca PASS 17/17):**
   - Kiểm tra khóa công khai JWKS RS256 (`/.well-known/jwks.json`), chặn thiếu token (`401`), kiểm tra 3 `audience` chuẩn 3S (`mekong-sales`, `mekong-3s`, `mekong-workshop`).
   - Kiểm tra chống giả mạo header `X-User-Id` / `X-User-Roles` qua API Gateway.
   - Kiểm tra tích hợp JWT thật xuyên tuyến `Identity (8081) -> API Gateway (8080) -> Sales (8082) & Parts (8085)`.
   - Kiểm tra chặn đăng nhập chéo cổng (`CUSTOMER` -> `/internal/login` trả `403`; `INTERNAL` -> `/customer/login` trả `403`).
   - Kiểm tra `HttpOnly` Refresh Cookie, danh sách phiên `/sessions`, Refresh Token Rotation, **Reuse Detection** (`401` + thu hồi tức thời accessToken mới trên Redis), và blacklist tức thời sau `/logout`.
   - Khóa hồi quy **BUG-AUTH-01** (`5173/api/workshop/*` ẩn `WWW-Authenticate`) và **BUG-AUTH-04** (`/logout` bỏ qua JWT chữ ký giả, xác nhận `EXISTS auth:blacklist:qa-regression-forged = 0` trên Redis).

---

## 3. Lệnh tái chạy nhanh trên máy cá nhân (PowerShell)

```powershell
# Đảm bảo toàn bộ hệ thống (kèm Frontend) đã chạy:
docker compose -f devops/docker/docker-compose.yml --profile frontend up -d

# Chạy lần lượt 5 bộ kiểm thử Postman CLI:
postman collection run "postman/collections/MekongAuto_Auth_Gateway_Security"
postman collection run "postman/collections/MekongAuto_AI_LeadScoring"
postman collection run "postman/collections/MekongAuto_Sim02_Recall_Backorder_Claim"
postman collection run "postman/collections/MekongAuto_E2E_VIN_Lifecycle"
postman collection run "postman/collections/MekongAuto_RBAC_11Roles"
```

---

## 4. Ghi chú giới hạn phạm vi hiện tại
- `TC_RBAC_07.1` (`POST http://localhost:8083/api/v1/vehicles/pdi-inspections`) trả `ECONNREFUSED` đúng như thiết kế vì `vehicle-service` (`8083`) và `finance-service` (`8086`) hiện vẫn đang ở `profiles: ["pending"]` chờ code từ SV03/SV06. Các ca kiểm thử chặn bàn giao xe PDI chưa đạt (`7.2`, `7.3`, `7.4`) trên `sales-service` (`8082`) vẫn chạy thật và **PASS 3/3**.
- `workshop-service` (`8084`) đã được đồng bộ bản build mới nhất từ PR #76 và kích hoạt xác thực RS256 JWKS mặc định trong `devops/docker/docker-compose.yml` (`audience=mekong-workshop`); toàn bộ 37 request Workshop trong `E2E`, `RBAC` và `Sim02` đã chuyển hoàn toàn sang RS256 JWT thật (`kh.nguyenvanan`, `service.advisor`, `foreman.qc`, `tech.staff01`), xóa sạch biến `basic_auth_*` cũ và vượt qua 2 lượt chạy liên tiếp (**115/115 assertions PASS mỗi lượt**).
