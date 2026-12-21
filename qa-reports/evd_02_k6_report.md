# Bằng chứng Kiểm thử Đồng thời & Chịu tải k6 (`EVD_02`) — Mekong Auto 3S

| Thông tin | Chi tiết |
| :--- | :--- |
| **Dự án** | Mekong Auto 3S — Hệ thống Quản lý Đại lý Ô tô 3S (Đề tài 16) |
| **Phụ trách** | Mai Xuân Hiển (SV10 — QA Automation & DevOps) |
| **Nhánh / Mốc nền mới nhất** | `feature/qa-devops` đồng bộ `origin/develop` @ `8c4d146` (đủ **6/6 Java Microservices sống** + AI v2) |
| **Công cụ chạy** | Grafana k6 (`grafana/k6:latest` container trên cụm Local Docker `21/12/2026` & mạng nội bộ `docker_mekong-net` Azure VM) |
| **Ngày thực thi đợt mới nhất** | `21/12/2026` *(xác minh lại toàn bộ **5 / 5 kịch bản** trên Local Docker `21/12/2026` + xác minh LIVE trên Azure VM)* |
| **Kết quả tổng hợp** | **5 / 5 kịch bản ĐẠT 100% NGƯỠNG (PASS)** — **0 lỗi 5xx / 0 Deadlock / 0 dữ liệu rác tồn đọng** |

---

## 1. Bảng tổng hợp kết quả 5 kịch bản kiểm thử k6

| Mã kịch bản | File kịch bản (`devops/k6/...`) | Môi trường xác minh | Tải đồng thời | Kết quả thực đo | Độ trễ `p(95)` | Trạng thái |
| :--- | :--- | :--- | :---: | :--- | :---: | :---: |
| **`TC_CONC_01`** *(Đồng bộ `8083`)* | `tc_conc_01_hold_vin.js` | **Local Docker** (`21/12/2026`) | 20 VUs | **1** × `201 Created` \| **19** × `409 Conflict` \| **0** lỗi *(tự tìm VIN `IN_WAREHOUSE`+`PASSED` từ `vehicle-service:8083`)* | **327.73 ms** *(SLA < 2000 ms)* | **PASS** |
| **`TC_CONC_02A`** *(Đồng bộ `8084`)* | `tc_conc_02_workshop_intake_slot.js` | **Local Docker** (`21/12/2026`) | 30 VUs | **25** × `200 OK` \| **5** × `409 SLOT_FULL` \| **0** lỗi *(tránh Chủ nhật & khung sáng)* | **277.03 ms** *(SLA < 2000 ms)* | **PASS** |
| **`TC_CONC_02B`** *(Đồng bộ `8084`)* | `tc_conc_02_workshop_intake_slot.js` | **Local Docker** (`21/12/2026`) | 20 VUs | **1** × `201 Created` \| **19** × `200 OK` *(Idempotent Replay từ `ARRIVED`)* \| **0** lỗi | **116.51 ms** *(SLA < 2000 ms)* | **PASS** |
| **`TC_CONC_03`** | `tc_conc_03_parts_stock_race.js` | **Local Docker** (`21/12/2026`) | 25 VUs | **1** × `201 Created` \| **24** × `409 Conflict` \| Tồn cuối `= 0` | **196.25 ms** *(SLA < 2000 ms)* | **PASS** |
| **`TC_CONC_04`** *(Mới — Local)* | `tc_conc_04_finance_payment_idempotency.js` | **Local Docker** (`21/12/2026`, `RUN_MODE=safe`) | 20 VUs × 3 scenarios *(60 reqs)* | **20/20** Advisory Lock `404` \| **20/20** GM SoD `403` \| **20/20** `@JsonAnySetter` `400` \| **0** lỗi | **185.17 ms** *(SLA < 2000 ms)* | **PASS (LOCAL)** |
| **`TC_CONC_04`** *(Mới — Azure)* | `tc_conc_04_finance_payment_idempotency.js` | **Azure VM Live** (`21/12/2026`, `RUN_MODE=safe`) | 20 VUs × 3 scenarios *(60 reqs)* | **20/20** Advisory Lock `404` *(0 Deadlock)* \| **20/20** GM SoD `403` \| **20/20** `@JsonAnySetter` `400` \| **0** lỗi | **778.96 ms** *(SLA < 2000 ms)* | **PASS (LIVE)** |
| **`TC_PERF_01`** *(6 Services — Local)* | `tc_perf_01_gateway_auth_load.js` | **Local Multi-core** (`21/12/2026`, `50 VUs`) | **50 VUs / 25s** *(ramping)* | **13,116 requests** (`506.6 req/s`) \| Lỗi: **0.00%** — đủ **6/6 dịch vụ** (`avg 61.70 ms`) | **114.86 ms** *(SLA < 500 ms)* | **PASS (LOCAL)** |
| **`TC_PERF_01`** *(6 Services — Azure)* | `tc_perf_01_gateway_auth_load.js` | **Azure VM Live** (`21/12/2026`, 2 vCPU B2ms, `15 VUs`) | **15 VUs / 25s** *(ramping)* | **2,478 requests** (`94.8 req/s`) \| Lỗi: **0.00%** *(SLA < 1%)* — đủ **6/6 dịch vụ** | **235.54 ms** *(SLA < 500 ms)* | **PASS (LIVE)** |
| **`TC_PERF_01`** *(Stress Ceiling)* | `tc_perf_01_gateway_auth_load.js` | **Azure VM Live** (`21/12/2026`, 2 vCPU B2ms, `50 VUs`) | **50 VUs / 25s** *(stress)* | **1,860 requests** (`69.8 req/s`) \| Lỗi: **0.00%** *(0 crash, 0 OOM)* — bão hòa CPU 2 vCPU ở `workshop-service` | **1,736.30 ms** *(báo cáo năng lực tải)* | **INFO (STRESS)** |

---

## 2. Chi tiết đợt kiểm thử trực tiếp trên Azure VM (`21/12/2026`, mốc `1b0e6a8`)

### 2.1. `TC_CONC_04` — Tranh chấp thanh toán, Advisory Lock `FIN_PAY_KEY`, RBAC SoD & Guard (`finance-service:8086`)
- **Thiết kế 2 chế độ an toàn:**
  - `RUN_MODE=safe` (đã thực thi LIVE trên mạng `docker_mekong-net` Azure VM ngày `21/12/2026`, **0 dòng dữ liệu ghi bẩn**):
    1. **`advisory_lock_key_contention` (20 VUs):** 20 thu ngân `finance.cashier` gửi đồng thời cùng 1 `Idempotency-Key` vào `POST /api/v1/finance/invoices/00000000-0000-0000-0000-000000000999/payments`. PostgreSQL Advisory Lock `FIN_PAY_KEY:<key>` tuần tự hóa hoàn hảo **20/20** trả `404 INVOICE_NOT_FOUND`, **0 Deadlock**, **0 lỗi 5xx**.
    2. **`gm_sod_write_guard` (20 VUs):** 20 luồng `gm.director` (`GENERAL_MANAGER`) đồng loạt tấn công `POST /api/v1/finance/sales/contracts/{id}/payments` → **20/20** bị chặn `403 Forbidden` (đảm bảo nguyên tắc tách bạch nhiệm vụ SoD dưới tải đồng thời).
    3. **`tax_preview_strict_guard` (20 VUs):** 20 luồng gửi payload có trường lạ `hackedDiscount` vào `POST /api/v1/finance/tax-preview` → **20/20** bị `@JsonAnySetter` chặn `400 Bad Request`.
    - **Kết quả tổng hợp LIVE:** `60/60` pass, `0` unexpected error, độ trễ `p(95) = 778.96 ms` (`< 2000 ms`).
  - `RUN_MODE=full` (dành cho Local Docker Staging với hóa đơn thật `FINANCE_TEST_INVOICE_ID`): kiểm tra đồng thời 20 VUs trùng `Idempotency-Key` (`1 × 201 Created` + `19 × 200 OK Replay`) và 20 VUs khác key cố thu vượt số dư (`1 × 201 Created` + `19 × 409 Conflict`).

### 2.2. `TC_PERF_01` — Đo tải chịu đựng API Gateway + RS256 JWKS + Toàn bộ 6 Microservices sống trên Azure VM (`21/12/2026`)
Kịch bản đã nâng cấp hoàn toàn từ 4 dịch vụ lên **đủ 6/6 Java Microservices** (`Identity`, `Sales`, `Vehicle`, `Workshop`, `Parts`, `Finance`), 100% thao tác đọc (`GET`) và thu hồi sạch 3 phiên JWT (`sales.staff01`, `service.advisor`, `gm.director`) ở `teardown()`:

| Dịch vụ sau API Gateway (`http://api-gateway:8080`) | Endpoint kiểm thử | Azure B2ms `15 VUs` `p(95)` *(SLA < 500 ms)* | Azure B2ms `50 VUs` `p(95)` *(Stress)* | Đánh giá SLA `15 VUs` |
| :--- | :--- | :---: | :---: | :---: |
| **1. Identity Service** (`:8081`) | `GET /api/v1/auth/me` | **149.24 ms** | `504.13 ms` | **PASS** |
| **2. Sales Service** (`:8082`) | `GET /api/v1/sales/leads?page=1&pageSize=10` | **241.77 ms** | `1,176.76 ms` | **PASS** |
| **3. Vehicle Service** (`:8083`) | `GET /api/v1/vehicles/catalog/models` | **146.53 ms** | `546.72 ms` | **PASS** |
| **4. Workshop Service** (`:8084`) | `GET /api/v1/services/service-bays` | **325.67 ms** | `3,746.87 ms` | **PASS** |
| **5. Parts Service** (`:8085`) | `GET /api/v1/parts?page=0&size=10` | **162.55 ms** | `1,411.25 ms` | **PASS** |
| **6. Finance Service** (`:8086`) | `GET /api/v1/finance/reports/collections` | **151.21 ms** | `485.95 ms` | **PASS** |
| **Toàn cục (Global)** | **Tổng 6 dịch vụ xuyên Gateway** | **235.54 ms** *(avg `115.98 ms`, `2,478 reqs`, `94.8 req/s`, `0.00%` lỗi)* | **1,736.30 ms** *(avg `565.23 ms`, `1,860 reqs`, `0.00%` lỗi)* | **PASS 100% SLA** |

> **Phân tích năng lực hạ tầng (Capacity Planning thực đo trên Azure `Standard_B2ms` — 2 vCPU / 8 GB RAM chạy đồng thời 24 containers):**
> - Ở mức tải vận hành đại lý **15 người dùng đồng thời gọi liên tục không nghỉ (~95 req/s xuyên 6 dịch vụ)**, toàn bộ 6/6 dịch vụ đạt **100% SLA** (`p95 = 235.54 ms < 500 ms`, `0.00%` lỗi).
> - Khi đẩy đột biến lên **50 VUs không nghỉ** trên cùng 1 VM 2 vCPU, hệ thống vẫn duy trì **0.00% tỷ lệ lỗi** (không OOM, không rớt container), nhưng bắt đầu bão hòa CPU ở `workshop-service` (`3.75 s`) và `parts-service` (`1.41 s`). Khuyến nghị nếu triển khai thực tế quy mô lớn hơn 1 đại lý: nâng VM lên `4 vCPU` (ví dụ `Standard_B4ms`) hoặc thêm cache đọc cho `/service-bays` và `/parts`.

---

## 3. Kết quả 3 kịch bản khóa tranh chấp đồng thời xác minh lại trên Local Docker (`21/12/2026`)
- **`TC_CONC_01` (`sales-service:8082` ↔ `vehicle-service:8083`):** Đã nâng cấp tự động truy vấn `GET /api/v1/vehicles/inventory` lấy VIN tồn kho `IN_WAREHOUSE` + `PASSED` thực tế (mặc định `RKLBB0BE7P0046230`) thay vì mã VIN seed cũ. 20 VUs tranh giữ 1 VIN → đúng **1** `201 Created`, **19** `409 Conflict`, `p(95) = 327.73 ms`, dọn lệnh giữ sạch ở `teardown()`.
- **`TC_CONC_02` (`workshop-service:8084`):** Đã đồng bộ hoàn toàn với quy chuẩn Workshop `21/12/2026` (`customerId` hợp lệ, dùng `exec.scenario.iterationInTest` tránh trùng VIN, khung giờ sáng tránh Chủ nhật, `PATCH /arrived`, `PATCH /cancel`, tự dọn Job Card mở trên VIN mục tiêu):
  - *A (`slot_capacity_lock`):* 30 VUs đặt cùng 1 khung giờ (25 khoang hoạt động) → đúng **25** `200 OK`, **5** `409 SLOT_FULL`, `p(95) = 277.03 ms`.
  - *B (`idempotent_intake_lock`):* 20 VUs tạo Job Card từ cùng 1 lịch hẹn `ARRIVED` → đúng **1** `201 Created`, **19** `200 OK` cùng `jobCardId`, `p(95) = 116.51 ms`.
- **`TC_CONC_03` (`parts-service:8085`):** 25 thu ngân POS đồng loạt mua 1 phụ tùng tồn kho cuối cùng (`quantity = 1`) → đúng **1** `201 Created`, **24** `409 Conflict`, xác minh tồn cuối `quantityOnHand === 0 && quantityAvailable === 0`, `p(95) = 196.25 ms`.

---

## 4. Lệnh tái chạy nhanh

```powershell
# 1. Chạy không phá hủy trên mạng nội bộ Azure VM (đủ 6 Microservices + Finance Concurrency):
docker run --rm --network docker_mekong-net -e GATEWAY_BASE_URL=http://api-gateway:8080 -e PEAK_VUS=15 -i grafana/k6 run - < devops/k6/tc_perf_01_gateway_auth_load.js
docker run --rm --network docker_mekong-net -e GATEWAY_BASE_URL=http://api-gateway:8080 -e RUN_MODE=safe -e VUS=20 -i grafana/k6 run - < devops/k6/tc_conc_04_finance_payment_idempotency.js

# 2. Chạy đầy đủ cả 5 kịch bản trên Local Docker Staging:
docker run --rm -i -v "${PWD}:/work" -w /work grafana/k6 run devops/k6/tc_conc_01_hold_vin.js
docker run --rm -i -v "${PWD}:/work" -w /work grafana/k6 run devops/k6/tc_conc_02_workshop_intake_slot.js
docker run --rm -i -v "${PWD}:/work" -w /work grafana/k6 run devops/k6/tc_conc_03_parts_stock_race.js
docker run --rm -i -e RUN_MODE=full -e FINANCE_TEST_INVOICE_ID=<uuid> -e PAYMENT_AMOUNT=100000 -v "${PWD}:/work" -w /work grafana/k6 run devops/k6/tc_conc_04_finance_payment_idempotency.js
docker run --rm -i -v "${PWD}:/work" -w /work grafana/k6 run devops/k6/tc_perf_01_gateway_auth_load.js
```
