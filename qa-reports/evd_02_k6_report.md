# Bằng chứng Kiểm thử Đồng thời & Chịu tải k6 (`EVD_02`) — Mekong Auto 3S

| Thông tin | Chi tiết |
| :--- | :--- |
| **Dự án** | Mekong Auto 3S — Hệ thống Quản lý Đại lý Ô tô 3S (Đề tài 16) |
| **Phụ trách** | Mai Xuân Hiển (SV10 — QA Automation & DevOps) |
| **Nhánh / Mốc nền** | `feature/qa-devops` đồng bộ `origin/develop` @ `39245f7` (sau PR #76 Workshop & PR #77 Identity/Gateway) |
| **Công cụ chạy** | Grafana k6 (`docker run --rm -i -v "${PWD}:/work" -w /work grafana/k6 run ...`) trên cụm Docker Staging sống |
| **Ngày thực thi** | `01/12/2026` |
| **Kết quả tổng hợp** | **4 / 4 kịch bản ĐẠT 100% NGƯỠNG (PASS)** — **0 lỗi 5xx / 0 Deadlock / 0 dữ liệu rác tồn đọng** |

---

## 1. Bảng tổng hợp kết quả 4 kịch bản kiểm thử k6

| Mã kịch bản | File kịch bản (`devops/k6/...`) | Mục tiêu & Cơ chế khóa kiểm chứng | Tải đồng thời | Kết quả thực đo | Độ trễ `p(95)` | Trạng thái |
| :--- | :--- | :--- | :---: | :--- | :---: | :---: |
| **`TC_CONC_01`** | `tc_conc_01_hold_vin.js` | Chống giữ/bán trùng số khung VIN (`mekong_sales`, Advisory/Row Lock, JWT RS256 thật `sales.staff01`) | 20 VUs | **1** × `201 Created` \| **19** × `409 Conflict` \| **0** lỗi | **119.12 ms** *(SLA < 2000 ms)* | **PASS** |
| **`TC_CONC_02A`** | `tc_conc_02_workshop_intake_slot.js` | Khóa công suất khung giờ xưởng PR #76 (`lockActiveBays FOR UPDATE`, 25 khoang, JWT RS256 thật `service.advisor` qua Gateway `:8080`) | 30 VUs | **25** × `200 OK` \| **5** × `409 SLOT_FULL` \| **0** lỗi | **276.03 ms** *(SLA < 2000 ms)* | **PASS** |
| **`TC_CONC_02B`** | `tc_conc_02_workshop_intake_slot.js` | Tiếp nhận Job Card từ Lịch hẹn (`findByIdForUpdate` + Idempotency, 20 VUs cùng 1 `appointmentId`) | 20 VUs | **1** × `201 Created` \| **19** × `200 OK` *(cùng 1 Job Card)* \| **0** lỗi | **119.16 ms** *(SLA < 2000 ms)* | **PASS** |
| **`TC_CONC_03`** | `tc_conc_03_parts_stock_race.js` | Chống bán âm tồn kho phụ tùng POS (`findByPartIdForUpdate`, tồn đầu đúng `1` chiếc, JWT RS256 thật `parts.wh` qua Gateway `:8080`) | 25 VUs | **1** × `201 Created` \| **24** × `409 Conflict` \| **0** lỗi \| Tồn cuối `= 0` | **117.50 ms** *(SLA < 2000 ms)* | **PASS** |
| **`TC_PERF_01`** | `tc_perf_01_gateway_auth_load.js` | Kiểm thử chịu tải API Gateway (`:8080`) + RS256 JWKS + 4 Microservices sống (`Identity`, `Sales`, `Parts`, `Workshop`) | 50 VUs / 25s *(ramping)* | **9,960 requests** (`389.5 req/s`) \| Lỗi: **0.00%** *(SLA < 1%)* | **140.36 ms** *(SLA < 500 ms)* | **PASS** |

---

## 2. Phân tích chi tiết từng kịch bản

### 2.1. `TC_CONC_01` — Chống giữ trùng VIN đồng thời (`sales-service:8082`)
- **Nâng cấp so với bản cũ:** Loại bỏ hoàn toàn JWT tĩnh của Mockoon; `setup()` đăng nhập thật qua `POST http://host.docker.internal:8080/api/v1/auth/internal/login` bằng tài khoản `sales.staff01` để lấy chữ ký RS256 thật và thu hồi phiên bằng `/api/v1/auth/internal/logout` tại `teardown()`.
- **Dữ liệu kiểm thử:** Tạo 20 Lead + 20 Quotation độc lập cùng nhắm vào 1 chiếc xe trong kho (`VIN = RKLBB0BE7P0046258` — Corolla Altis 1.8V Đỏ Ánh Kim).
- **Xác minh toàn vẹn:** Đúng **1/20** luồng giữ thành công (`201 Created`), **19/20** luồng còn lại nhận `409 Conflict (VIN_ALREADY_RESERVED)`, `0` lỗi 5xx. `teardown()` tự động hủy lệnh giữ tạm để tái chạy không giới hạn.

### 2.2. `TC_CONC_02` — Khóa công suất xưởng & Chống trùng lặp tiếp nhận Job Card (`api-gateway:8080 -> workshop-service:8084`)
- **Xác thực xuyên tuyến:** Dùng RS256 JWT thật của `service.advisor` (`11111111-1111-4111-8111-111111111106`) đi qua `api-gateway:8080` sang `workshop-service:8084` (đã kích hoạt JWKS RS256 mặc định trong `devops/docker/docker-compose.yml` với `audience=mekong-workshop`).
- **Kịch bản A (`slot_capacity_lock`):** 30 VUs cùng đặt lịch vào đúng 1 khung giờ tương lai (`2028-06-15T09:00:00`) khi xưởng có đúng `25` khoang hoạt động (`service_bays WHERE is_active = true`). Cơ chế `lockActiveBays()` khóa bi quan thành công: đúng **25** lịch được chấp nhận (`200 OK`), đúng **5** lịch vượt công suất bị chặn (`409 Conflict — SLOT_FULL`).
- **Kịch bản B (`idempotent_intake_lock`):** 20 VUs đồng loạt gọi `POST /api/v1/services/job-cards/from-appointment/{appointmentId}` trên cùng 1 lịch hẹn `BOOKED`. Kết quả: đúng **1** luồng tạo mới (`201 Created`), đúng **19** luồng còn lại nhận `200 OK` (Idempotent Replay) trả về cùng một `jobCardId`. `teardown()` xác minh trong DB chỉ tồn tại **đúng 01** Job Card và dọn sạch toàn bộ lịch hẹn/Job Card thử nghiệm.

### 2.3. `TC_CONC_03` — Chống bán âm tồn kho phụ tùng POS (`api-gateway:8080 -> parts-service:8085`)
- **Thiết lập cô lập:** `setup()` tạo mới 1 SKU độc lập (`K6-RACE-<timestamp>`) và gọi `POST /api/v1/parts/{id}/stock-in` nhập kho **đúng 01 đơn vị**.
- **Tranh chấp đồng thời:** 25 thu ngân (25 VUs) với 25 `requestId` khác nhau đồng loạt gọi `POST /api/v1/parts/counter-sales` mua số lượng `1`.
- **Xác minh bất biến tồn kho:** Khóa bi quan `findByPartIdForUpdate` hoạt động chính xác tuyệt đối — đúng **1** hóa đơn thành công (`201 Created`), **24** yêu cầu bị chặn (`409 Conflict` không đủ tồn khả dụng), `0` Deadlock/5xx. `teardown()` gọi `GET /api/v1/parts/{partId}` xác nhận **`quantityOnHand === 0 && quantityAvailable === 0`** (tuyệt đối không âm), sau đó `DELETE` (soft-discontinue) SKU tạm.

### 2.4. `TC_PERF_01` — Kiểm thử chịu tải API Gateway + 4 Microservices (`50 VUs / 25s`)
- **Hồ sơ tải:** `ramping-vus` từ `10 -> 50 VUs` trong 5s, duy trì đỉnh `50 VUs` trong 15s, hạ về `0 VUs` trong 5s.
- **Kết quả đo chi tiết theo từng dịch vụ đi qua API Gateway (`:8080`):**

| Dịch vụ sau API Gateway | Endpoint kiểm thử | Độ trễ `p(95)` thực đo | Ngưỡng SLA | Đánh giá |
| :--- | :--- | :---: | :---: | :---: |
| **Identity Service** (`:8081`) | `GET /api/v1/auth/me` | **129.26 ms** | `< 500 ms` | **PASS** |
| **Sales Service** (`:8082`) | `GET /api/v1/sales/leads?page=1&pageSize=10` | **162.90 ms** | `< 500 ms` | **PASS** |
| **Parts Service** (`:8085`) | `GET /api/v1/parts?page=0&size=10` | **131.34 ms** | `< 500 ms` | **PASS** |
| **Workshop Service** (`:8084`) | `GET /api/v1/services/service-bays` | **135.87 ms** | `< 500 ms` | **PASS** |
| **Toàn cục (Global)** | **9,960 HTTP requests (`389.5 req/s`)** | **140.36 ms** *(avg `77.61 ms`)* | `< 500 ms` \| Lỗi `< 1%` | **PASS (`0.00%` lỗi)** |

---

## 3. Lệnh tái chạy nhanh trên máy cá nhân (PowerShell + Docker)

```powershell
# Đảm bảo cụm Docker sống đang chạy:
docker compose -f devops/docker/docker-compose.yml up -d

# Chạy toàn bộ 4 kịch bản k6 (không cần cài k6 vào máy Windows):
docker run --rm -i -v "${PWD}:/work" -w /work grafana/k6 run devops/k6/tc_conc_01_hold_vin.js
docker run --rm -i -v "${PWD}:/work" -w /work grafana/k6 run devops/k6/tc_conc_02_workshop_intake_slot.js
docker run --rm -i -v "${PWD}:/work" -w /work grafana/k6 run devops/k6/tc_conc_03_parts_stock_race.js
docker run --rm -i -v "${PWD}:/work" -w /work grafana/k6 run devops/k6/tc_perf_01_gateway_auth_load.js
```
