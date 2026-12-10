# Sổ Theo dõi Lỗi & Bằng chứng Xác minh Sửa lỗi (`EVD_03`) — Mekong Auto 3S

| Thông tin | Chi tiết |
| :--- | :--- |
| **Dự án** | Mekong Auto 3S — Hệ thống Quản lý Đại lý Ô tô 3S (Đề tài 16) |
| **Phụ trách QA** | Mai Xuân Hiển (SV10 — QA Automation & DevOps) |
| **Kho bằng chứng GitHub Issues** | [Mekong-Auto/Mekong-Auto-Project/issues](https://github.com/Mekong-Auto/Mekong-Auto-Project/issues?q=is%3Aissue) |
| **Mốc rà soát mã nguồn** | `origin/develop` @ `fc2e5d1` (`09/12/2026`, sau khi gộp PR #115) |
| **Tổng hợp trạng thái** | **47 GitHub Issues** → **36 ĐÃ ĐÓNG (`CLOSED & VERIFIED`)** · **11 ĐANG MỞ (`OPEN`)** *(0 Blocker mở; 4 High, 5 Medium, 2 Low)* |

---

## 1. Bảng tổng hợp Bug ĐANG MỞ (`OPEN` — 11 Issues, xác nhận còn tồn tại trên `origin/develop` @ `fc2e5d1`)

> Tất cả 11 lỗi dưới đây đều đã được đối chiếu trực tiếp trên mã nguồn `origin/develop` (`fc2e5d1`) ngày `09/12/2026` và đăng lên GitHub Issues ở trạng thái **`OPEN`** để các thành viên phụ trách ghép sửa và đóng khi hoàn tất.

| GitHub Issue | Mã lỗi | Mức độ | Phân hệ / Tệp chính | Phụ trách | Tóm tắt lỗi & Trạng thái hiện tại | Trạng thái |
| :---: | :--- | :---: | :--- | :---: | :--- | :---: |
| [#140](https://github.com/Mekong-Auto/Mekong-Auto-Project/issues/140) | **`BUG-FE-25`** *(ENV-FE-02)* | **High** | Staff Portal (`parts-api.ts`) | SV07 (`ngocthai254`) | Hàm `request()` dùng chung thiếu `Authorization: Bearer` (chỉ có 1 chỗ ở `CustomerPartOrdersTab` dòng 740) → các tab kho của `parts.wh` bị **`401`** qua API Gateway. | **OPEN** |
| [#141](https://github.com/Mekong-Auto/Mekong-Auto-Project/issues/141) | **`BUG-FE-26`** *(ENV-FE-03)* | **High** | Customer Portal (`http-client.ts`, `bookings.ts`, `workshop.ts`) | FE Customer (`minhtoan3` / SV06–SV07) | `workshopHttp` không gắn `Authorization: Bearer` (local chỉ chạy nhờ Basic Auth trong `vite.config.ts`) → các trang Gara, Đặt lịch, Bảo hành trên server thật bị **`401`**. | **OPEN** |
| [#142](https://github.com/Mekong-Auto/Mekong-Auto-Project/issues/142) | **`BUG-MOB-27`** *(ENV-MOB-01)* | **High** | Mobile App (`workshopIntakeService.ts`, `workshopTechnicianService.ts`) | SV08 (`Trương Tấn Sang`) | Gửi `Basic Auth` thay vì `Bearer JWT` nên chế độ `live` qua API Gateway bị **`401`**. *(Đã có commit sửa `dfd5ca1` trên PR #112 đang mở — chờ review & merge vào `develop`.)* | **OPEN** |
| [#143](https://github.com/Mekong-Auto/Mekong-Auto-Project/issues/143) | **`BUG-MOB-28`** | **High** | Mobile App (`workshopIntakeService.ts`, `workshopTechnicianService.ts`, `database.ts`) | SV08 (`Trương Tấn Sang`) | `taskStatuses` thiếu `'CANCELLED'` (thêm từ Workshop PR #106) làm crash toàn bộ màn Cố vấn/KTV khi có task bị hủy; `case 409` ghi đè thông điệp lỗi nghiệp vụ thật. *(Chờ kiểm chứng PR #112 `356e1a5` & merge.)* | **OPEN** |
| [#144](https://github.com/Mekong-Auto/Mekong-Auto-Project/issues/144) | **`BUG-FE-29`** *(ENV-FE-01)* | **Medium** | Frontend Config (`packages/config/src/env.ts`) | FE Core (`minhtoan3` / SV01) | Truy cập động `meta.env?.[key]` khiến `vite build` gốc bỏ qua toàn bộ biến `VITE_*` và rơi về `localhost:8080..8086` (server hiện phải dùng shim tạm ở `frontend.server.Dockerfile`). | **OPEN** |
| [#145](https://github.com/Mekong-Auto/Mekong-Auto-Project/issues/145) | **`BUG-BE-30`** *(ENV-BE-01)* | **Medium** | API Gateway (`JwtAuthGatewayFilter.java`) | SV01 (`Long Tứ`) | Thiếu whitelist công khai (`GET`-only) cho `/api/v1/parts`, `/api/v1/parts/{uuid}`, `/api/v1/parts/code/{code}` khiến Mobile/Postman gọi danh mục công khai bị **`401`**. | **OPEN** |
| [#146](https://github.com/Mekong-Auto/Mekong-Auto-Project/issues/146) | **`BUG-BE-31`** *(ENV-BE-02A)* | **Medium** | Parts Service (`CorsConfig.java`) | SV05 (`WolfamIT26`) | Hardcode 5 origin `localhost` khiến request mang `Origin` HTTPS qua `api.mekongauto3s.id.vn` bị **`403 Invalid CORS request`** dù có JWT (chưa đọc biến `PARTS_CORS_ALLOWED_ORIGINS`). | **OPEN** |
| [#147](https://github.com/Mekong-Auto/Mekong-Auto-Project/issues/147) | **`BUG-PARTS-32`** | **Medium** | Parts Service (`application.yml`, `SecurityConfig.java`) & Compose | SV05 + SV07 + SV10 | JWT Resource Server đã viết từ PR #80 nhưng đang mặc định tắt (`PARTS_SECURITY_ENABLED=false`), gọi thẳng `:8085` bỏ qua RBAC (phụ thuộc sửa xong `#140` `BUG-FE-25` trước khi bật). | **OPEN** |
| [#148](https://github.com/Mekong-Auto/Mekong-Auto-Project/issues/148) | **`BUG-AI-33`** | **Medium** | AI Service (`lead_scoring_service.py`, model `rf-balanced-v1`) | SV09 (AI) | Mô hình AI chỉ nhận `interested_model_id` `1–3` (`MODEL-A/B/C`), trong khi danh mục Sales/Vehicle đã mở rộng lên **8 dòng xe (`1–8`)** → 5 dòng xe mới (`4–8`) trả `UNSUPPORTED_INPUT`. | **OPEN** |
| [#149](https://github.com/Mekong-Auto/Mekong-Auto-Project/issues/149) | **`BUG-BE-34`** *(ENV-BE-03)* | **Low** | API Gateway (`application.yml`) | SV01 + FE Web | Route `workshop-websocket` dùng `uri: ws://` trả **`400 Bad Request`** với SockJS handshake (`GET /ws/service-progress/info`). | **OPEN** |
| [#150](https://github.com/Mekong-Auto/Mekong-Auto-Project/issues/150) | **`BUG-FE-35`** *(ENV-FE-04 + Lint)* | **Low** | Customer & Staff Portal (`LoginPage.tsx`, `PartsCatalogPage.tsx`, `parts.ts`...) | FE Staff & Customer | Thông báo lỗi UI lộ cổng nội bộ `:8080`/`:8085`; `PartsCatalogPage.tsx` còn ~12 biến import chưa dùng làm lỗi ESLint (buộc `frontend-ci.yml` tạm để `continue-on-error: true`). | **OPEN** |

---

## 2. Bảng tổng hợp Bug ĐÃ SỬA & NGHIỆM THU ĐÓNG (`CLOSED & VERIFIED` — 36 Issues)

### 2.1. Đợt 0 — Giai đoạn Kiểm thử API/E2E/RBAC/Docker ban đầu (12 Issues: `#36`–`#47`)

| GitHub Issue | Mã lỗi | Phân hệ | Tóm tắt lỗi đã khắc phục | Trạng thái |
| :---: | :--- | :--- | :--- | :---: |
| [#36](https://github.com/Mekong-Auto/Mekong-Auto-Project/issues/36) | `BUG_AI_01` | `ai-service` | Gửi JSON rỗng `{}` vào `POST /api/ai/lead-score` không báo lỗi mà trả `200 OK` | **CLOSED** |
| [#37](https://github.com/Mekong-Auto/Mekong-Auto-Project/issues/37) | `BUG_AI_02` | `ai-service` | Hai trường `has_test_drive` và `has_quotation` bị mô hình bỏ qua | **CLOSED** |
| [#38](https://github.com/Mekong-Auto/Mekong-Auto-Project/issues/38) | `BUG_AI_03` | `ai-service` | Chưa kiểm tra ràng buộc `budget_min > budget_max` | **CLOSED** |
| [#39](https://github.com/Mekong-Auto/Mekong-Auto-Project/issues/39) | `BUG_WS_01` | `workshop-service` | Khách hàng (`ROLE_CUSTOMER`) bị chặn `403` khi duyệt/từ chối Báo giá sửa chữa | **CLOSED** |
| [#40](https://github.com/Mekong-Auto/Mekong-Auto-Project/issues/40) | `BUG_WS_02` | `workshop-service` | Thiếu vai trò Quản đốc xưởng (`ROLE_FOREMAN_QC`) và cho phép KTV tự chấm QC Passed | **CLOSED** |
| [#41](https://github.com/Mekong-Auto/Mekong-Auto-Project/issues/41) | `BUG_WS_03` | `workshop-service` | Cho phép chuyển Job Card sang `QC_PASSED`/`PAYMENT_PENDING` khi chưa có biên bản QC đạt | **CLOSED** |
| [#42](https://github.com/Mekong-Auto/Mekong-Auto-Project/issues/42) | `BUG_WS_04` | `workshop-service` | `POST /appointments` thiếu trường bắt buộc trả `409` thay vì `400 Bad Request` | **CLOSED** |
| [#43](https://github.com/Mekong-Auto/Mekong-Auto-Project/issues/43) | `BUG_WS_05` | `workshop-service` | Cập nhật trạng thái Warranty Claim với ID không tồn tại trả `400` thay vì `404` | **CLOSED** |
| [#44](https://github.com/Mekong-Auto/Mekong-Auto-Project/issues/44) | `BUG_WS_06` | `workshop-service` | Khi Job Task hoàn thành đổi tiền công, báo giá tính lại `grandTotal` quên tính lại VAT 10% | **CLOSED** |
| [#45](https://github.com/Mekong-Auto/Mekong-Auto-Project/issues/45) | `BUG_WS_07` | `workshop-service` | Tạo phiếu QC với `jobCardId` không tồn tại chưa trả `404 Not Found` | **CLOSED** |
| [#46](https://github.com/Mekong-Auto/Mekong-Auto-Project/issues/46) | `BUG_DOCKER_01` | `workshop-service` / DevOps | Container crash `No default constructor found` khi class có 2 constructor thiếu `@Autowired` | **CLOSED** |
| [#47](https://github.com/Mekong-Auto/Mekong-Auto-Project/issues/47) | `BUG_DEVOPS_01` | `mockoon-oem` / DevOps | Dữ liệu giả lập hãng ban đầu mới có 4 VIN và chứa mã 15 ký tự sai chuẩn ISO 17 ký tự | **CLOSED** |

### 2.2. Đợt 1 — Bảo mật Auth/Gateway/Frontend & Docker Compose (01/12/2026 — 8 Issues: `#116`–`#123`)

| GitHub Issue | Mã lỗi | Mức độ | Phân hệ | Phụ trách | Tóm tắt lỗi | Commit / PR | Bằng chứng xác minh (SV10) | Trạng thái |
| :---: | :--- | :---: | :--- | :---: | :--- | :--- | :--- | :---: |
| [#116](https://github.com/Mekong-Auto/Mekong-Auto-Project/issues/116) | **`BUG-AUTH-01`** | High | Customer Portal Nginx | SV01 | Proxy `/api/workshop/` giữ `WWW-Authenticate: Basic` bật popup native khi `401` | `f706687` (PR #77) | Test `#15` Postman & check `#19` `smoke-test.ps1` (`WWW-Authenticate=hidden`) PASS | **CLOSED** |
| [#117](https://github.com/Mekong-Auto/Mekong-Auto-Project/issues/117) | **`BUG-AUTH-02`** | High | API Gateway | SV01 | Chưa gỡ triệt để header giả mạo (`X-User-Id`, `X-User-Roles`, `X-User-Type`) | `f706687` (PR #77) | Test `#04` `MekongAuto_Auth_Gateway_Security` PASS | **CLOSED** |
| [#118](https://github.com/Mekong-Auto/Mekong-Auto-Project/issues/118) | **`BUG-AUTH-03`** | Blocker | Identity Service / DB | SV01 | Hash BCrypt seed trong `01_identity.sql` bị lệch, không đăng nhập được | `f706687` (PR #77, mig `018`) | Đăng nhập thật `200 OK` cho đủ 8 vai trò trên Postman & k6 | **CLOSED** |
| [#119](https://github.com/Mekong-Auto/Mekong-Auto-Project/issues/119) | **`BUG-AUTH-04`** | High | Identity Service | SV01 | `/logout` đọc `jti` chưa verify chữ ký RS256 gây Redis Blacklist Pollution | `f706687` (PR #77) | Test `#14` Postman + `redis-cli EXISTS` trả `0` | **CLOSED** |
| [#120](https://github.com/Mekong-Auto/Mekong-Auto-Project/issues/120) | **`BUG-AUTH-05`** | Medium | Identity Service | SV01 | JWT `aud` thiếu đủ 3 miền dịch vụ (`mekong-3s`, `mekong-sales`, `mekong-workshop`) | `f706687` (PR #77) | Test `#03` Postman + gọi xuyên tuyến `:8082` & `:8084` PASS | **CLOSED** |
| [#121](https://github.com/Mekong-Auto/Mekong-Auto-Project/issues/121) | **`BUG-AUTH-06`** | Medium | Identity Service | SV01 | Refresh Token Reuse Detection chưa thu hồi đủ chuỗi phiên & access token | `f706687` (PR #77) | Chuỗi test `#11→#13` Postman PASS (`401` tức thì) | **CLOSED** |
| [#122](https://github.com/Mekong-Auto/Mekong-Auto-Project/issues/122) | **`BUG-AUTH-07`** | Medium | Frontend (3 Portal) | SV01 | Lệch cấu hình type-check/CORS và thiếu tự refresh phiên khi token hết hạn | `f706687` (PR #77) | `type-check` 11/11, `vitest` 93/93, `build` 3/3 PASS | **CLOSED** |
| [#123](https://github.com/Mekong-Auto/Mekong-Auto-Project/issues/123) | **`BUG-INFRA-08`** | Medium | DevOps Docker Compose | SV10 | Lặp env `SPRING_PROFILES_ACTIVE`, trống JWKS mặc định ở Workshop, thiếu 4 image CI | `d38fc46` (PR #78 `b52dae1`) | `docker compose config -q`, `smoke-test.ps1` 19/19, k6 Workshop JWT PASS | **CLOSED** |

### 2.3. Đợt 2 — Kiểm duyệt PR Sales / Workshop / Parts / Server HTTPS & CI/CD (02/12 – 09/12/2026 — 16 Issues: `#124`–`#139`)

| GitHub Issue | Mã lỗi | Mức độ | Phân hệ | Phụ trách | Tóm tắt lỗi | Commit / PR | Bằng chứng xác minh (SV10) | Trạng thái |
| :---: | :--- | :---: | :--- | :---: | :--- | :--- | :--- | :---: |
| [#124](https://github.com/Mekong-Auto/Mekong-Auto-Project/issues/124) | **`BUG-SALES-09`** | Blocker | Sales / PostgreSQL | SV02 | `CREATE INDEX idx_sales_quotations_promotion_id` thiếu guard cột làm sập `database-init` | `67f475d` (PR #82 `04c2777`) | PG17 Upgrade & Fresh PASS | **CLOSED** |
| [#125](https://github.com/Mekong-Auto/Mekong-Auto-Project/issues/125) | **`BUG-SALES-10`** | Blocker | Sales / PostgreSQL | SV02 | `CREATE INDEX idx_customers_sales_staff_id` thiếu guard + thừa 2 file migration `003`/`019` | `b6f8619`, `637381e` (PR #94 `751e919`) | PG17 Upgrade x2 & Fresh x2 PASS | **CLOSED** |
| [#126](https://github.com/Mekong-Auto/Mekong-Auto-Project/issues/126) | **`BUG-SALES-11`** | High | Sales Backend | SV02 | Deadlock chuyển Lead → Customer / đặt lái thử & upload GPLX + thiếu `salesStaffId` | `b6f8619`, `637381e` (PR #94 `751e919`) | Maven `sales-service` JDK 21 PASS | **CLOSED** |
| [#127](https://github.com/Mekong-Auto/Mekong-Auto-Project/issues/127) | **`BUG-SALES-12`** | High | Sales Backend | SV02 | `IdentitySalesStaffDirectoryClient` ở `dev-auth` nhận mọi UUID & trả danh sách rỗng | `637381e` (PR #94 `751e919`) | `IdentitySalesStaffDirectoryClientTest` PASS | **CLOSED** |
| [#128](https://github.com/Mekong-Auto/Mekong-Auto-Project/issues/128) | **`BUG-SALES-13`** | High | Staff Portal (Sales) | SV02 / SV07 | Lệch contract `@JsonAnySetter`, mất luồng chuyển đổi Lead & rò rỉ state UI | `8c80a99`, `80dda52`, `40f000b` (PR #94) | `type-check`, `vitest`, `build` 3 portal PASS | **CLOSED** |
| [#129](https://github.com/Mekong-Auto/Mekong-Auto-Project/issues/129) | **`BUG-WS-14`** | Blocker | Workshop / PostgreSQL | SV04 | Migration `007_workshop_completion.sql` ghi đè constraint cũ làm sập DB init lần 2 | `52f1b0f` (PR #95 `e1f3565`) | PG17 Fresh x2 & Upgrade x2 PASS | **CLOSED** |
| [#130](https://github.com/Mekong-Auto/Mekong-Auto-Project/issues/130) | **`BUG-WS-15`** | High | Workshop BE & DB | SV04 | Bỏ `RECALL` làm hỏng Customer Portal, N+1 `/appointments/mine`, `MIGRATED` giả, thiếu unique index | `52f1b0f` (PR #95 `e1f3565`) | Maven Workshop 173/173 PASS; `fake_migrated=0` | **CLOSED** |
| [#131](https://github.com/Mekong-Auto/Mekong-Auto-Project/issues/131) | **`BUG-WS-16`** | High | Workshop BE & DB | SV04 | Vi phạm FK `operation_code`, `normalize` lọt chuỗi trắng, thiếu `RECALL`/`updatedAt`, lệch giá gói | `5b0839b`, `a743a36` (PR #103 `3009f92`) | Maven Workshop & PG17 mig `026` PASS | **CLOSED** |
| [#132](https://github.com/Mekong-Auto/Mekong-Auto-Project/issues/132) | **`BUG-WS-17`** | High | Workshop Backend | SV04 | Báo giá cộng tiền task `CANCELLED`/`REJECTED` & chưa khóa chuyển trạng thái JobTask/JobCard | `75dcdcc` (PR #106 `7d1c20a`) | Maven Workshop regression tests PASS | **CLOSED** |
| [#133](https://github.com/Mekong-Auto/Mekong-Auto-Project/issues/133) | **`BUG-PARTS-18`** | High | Parts DB & Frontend | SV05 | Lệch `Corolla-Altis` vs `Corolla Altis`, thiếu migration đổi 750 phụ tùng `[Raize]` | `112d0a6` (PR #97 `e1924aa`) | PG17 `match_space=750`; Maven Parts 295/295 PASS | **CLOSED** |
| [#134](https://github.com/Mekong-Auto/Mekong-Auto-Project/issues/134) | **`BUG-INFRA-19`** | High | DevOps / Caddy & FE | SV10 | Lỗi CORS/mixed-origin & thiếu Vite static env shim trên server HTTPS | `1f284c1` (PR #104 `c589ec1`) | Live HTTPS `smoke-test-linux.sh` PASS | **CLOSED** |
| [#135](https://github.com/Mekong-Auto/Mekong-Auto-Project/issues/135) | **`BUG-INFRA-20`** | High | DevOps / Docker Server | SV10 | Mount đơn lẻ file `Caddyfile` gây lỗi stale inode khi `rsync` deploy | `51978c1` (PR #105 `e380ffe`) | Caddy directory mount + live reload PASS | **CLOSED** |
| [#136](https://github.com/Mekong-Auto/Mekong-Auto-Project/issues/136) | **`BUG-INFRA-21`** | High | DevOps / Caddy | SV10 | Chặn foreign-origin `403` sai thứ tự directive & proxy `/api/workshop` chưa gỡ `Origin` | `2453496`, `acc3bb6` (PR #107 `0b76687`) | Live Azure VM `smoke-test-linux.sh` 36/36 PASS | **CLOSED** |
| [#137](https://github.com/Mekong-Auto/Mekong-Auto-Project/issues/137) | **`BUG-INFRA-22`** | Medium | DevOps / CI Schedule | SV10 | Lịch bật/tắt Azure VM trễ do cao điểm GitHub Actions & thiếu check `powerState` idempotent | `3f29ae1` (PR #113 `7aea063`) | Tự bật sống lúc `07:00:50 +07` (`09/12/2026`) | **CLOSED** |
| [#138](https://github.com/Mekong-Auto/Mekong-Auto-Project/issues/138) | **`BUG-WS-23`** *(ENV-BE-02B)* | Medium | Workshop Backend | SV04 | Hardcode CORS `localhost` trong `SecurityConfig.java` gây `403 Invalid CORS` trên domain thật | `ebfe227`, `6879192` (PR #108 `d9af497`) | `WORKSHOP_CORS_ALLOWED_ORIGINS` + live smoke PASS | **CLOSED** |
| [#139](https://github.com/Mekong-Auto/Mekong-Auto-Project/issues/139) | **`BUG-INFRA-24`** | Medium | DevOps / GitHub Actions | SV10 | CI chạy trùng lặp push+PR & CD rebuild 9 image làm cạn quota Actions | `9d75027` (PR #114) & `9cd3f49` (PR #115) | Smart CD + deploy trực tiếp `$0` 36/36 PASS, backup 6/6 DB PASS | **CLOSED** |

---

## 3. Hạng mục Pending theo dõi (Chưa phải Bug — chờ mã nguồn phân hệ mới)

| Hạng mục | Trạng thái hiện tại | Hành động QA/DevOps khi có PR mới |
| :--- | :--- | :--- |
| **`vehicle-service` (`:8083`)** | Đang ở profile `pending` (chưa có mã nguồn/Dockerfile từ SV03) | Khi SV03 mở PR: gỡ `pending` khỏi `docker-compose.yml`, mở khóa ca `TC_RBAC_07.1` (`POST :8083/api/v1/vehicles/pdi-inspections`) và bổ sung vào CI/CD + `smoke-test`. |
| **`finance-service` (`:8086`)** | Đang ở profile `pending` (chưa có mã nguồn/Dockerfile từ SV06) | Khi SV06 mở PR: gỡ `pending`, bổ sung kiểm thử đối soát `TC_FIN_01..03`, idempotency giao dịch tiền và đồng bộ xác nhận sang `sales-service`. |
| **PR đang mở cần review:** `#112` (`feature/mobile-app`) & `#100` (`feature/test-drive`) | Chưa merge vào `develop` | Khi review PR `#112` PASS & merge, nghiệm thu đóng đồng thời `#142` (`BUG-MOB-27`) và `#143` (`BUG-MOB-28`). |
