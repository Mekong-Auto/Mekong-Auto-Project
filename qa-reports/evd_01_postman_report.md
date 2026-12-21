# Bằng chứng Kiểm thử API Tự động (`EVD_01`) — Mekong Auto 3S

| Thông tin | Chi tiết |
| :--- | :--- |
| **Dự án** | Mekong Auto 3S — Hệ thống Quản lý Đại lý Ô tô 3S (Đề tài 16) |
| **Phụ trách** | Mai Xuân Hiển (SV10 — QA Automation & DevOps) |
| **Nhánh / Mốc nền mới nhất** | `feature/qa-devops` đồng bộ `origin/develop` @ `1b0e6a8` (đã bao gồm `vehicle-service:8083`, `finance-service:8086`, AI v2 `rf-clean-v2` PR #218, Sales Analytics v2 PR #217) |
| **Công cụ chạy** | Postman CLI `v1.83.1` (`postman collection lint` + `postman collection run`) |
| **Ngày cập nhật & thực thi đợt mới nhất** | `21/12/2026` (kiểm thử trực tiếp cụm Azure Server Live `https://api.mekongauto3s.id.vn` và container `mekong-ai-service` `rf-clean-v2`) |
| **Tổng quy mô bộ test** | **6 bộ Collection + 2 Environment YAML** (`MekongAuto_Azure_Live`, `MekongAuto_Local_Docker`) — **140 ca kiểm thử** covering toàn bộ **8 dịch vụ Backend/AI + API Gateway + Mockoon** |

---

## 1. Kết quả kiểm thử trực tiếp trên Azure Server Live (`21/12/2026`, mốc `1b0e6a8`)

Để không làm phát sinh dữ liệu ghi rác trên cơ sở dữ liệu dùng chung của nhóm tại Azure VM (`85.211.181.252`), đợt xác minh trực tiếp ngày `21/12/2026` thực thi 2 bộ kiểm thử **không phá hủy dữ liệu (non-destructive)** bao phủ các dịch vụ mới mở khóa (`vehicle-service:8083`, `finance-service:8086`, `sales-service` Analytics v2) và nâng cấp AI v2 (`rf-clean-v2`):

| STT | Bộ kiểm thử (`postman/collections/...`) | Môi trường đích | Lint Schema v3 | Requests thực thi | Assertions PASS | Lỗi Assertion | Thời gian TB | Tổng thời gian | Trạng thái |
| :-: | :--- | :--- | :-: | :-: | :-: | :-: | :-: | :-: | :-: |
| 1 | `MekongAuto_Vehicle_Finance_Integration` *(Mới)* | `https://api.mekongauto3s.id.vn` (`MekongAuto_Azure_Live.environment.yaml`) | **0 err / 0 warn** | 21 | **21 / 21** | 0 | 128 ms | 3.2 s | **PASS (LIVE)** |
| 2 | `MekongAuto_AI_LeadScoring` *(Nâng cấp v2)* | Live `mekong-ai-service:8000` (`rf-clean-v2` qua SSH port-forward nội bộ) | **0 err / 0 warn** | 11 | **11 / 11** | 0 | 106 ms | 1.6 s | **PASS (LIVE)** |
| | **TỔNG ĐỢT XÁC MINH AZURE LIVE** | **Azure Production-like Stack (`24/24` containers healthy)** | **PASS** | **32** | **32 / 32** | **0** | — | **4.8 s** | **100% PASS** |

### Chi tiết các hợp đồng quan trọng đã xác minh LIVE (`21/12/2026`):
- **Vehicle Service (`8083`) qua API Gateway (`https://api.mekongauto3s.id.vn`):**
  - `GET /api/v1/vehicles/health` kèm Bearer JWT trả `200 OK` (`service: vehicle-service`, `status: UP`, `database: UP`).
  - `GET /api/v1/vehicles/catalog/models` trả đủ `>= 8` dòng xe Toyota; `GET /catalog/models/{id}/variants` trả đầy đủ phiên bản và giá niêm yết; `GET /api/v1/vehicles/inventory` trả `>= 300` số khung VIN ISO 3779; `POST /api/v1/vehicles/batch-lookup` tra cứu nhanh đúng `modelCode`/`modelName`/`variantName`.
  - **Báo cáo GM (`GET /api/v1/vehicles/inventory/summary`):** `gm.director` (`GENERAL_MANAGER`) nhận `200 OK` với đủ **7 nhóm trạng thái kho** (`byInventoryStatus`) và **3 nhóm trạng thái PDI** (`byPdiStatus`); `sales.staff01` (`CAR_SALES_STAFF`) bị chặn `403 Forbidden`; request thiếu token bị chặn `401 Unauthorized`.
  - **Bảo vệ quyền ghi PDI (`POST /api/v1/vehicles/pdi-inspections`):** `CAR_SALES_STAFF` bị chặn `403 Forbidden`.
- **Finance Service (`8086`) qua API Gateway (`https://api.mekongauto3s.id.vn`):**
  - **Báo cáo thực thu GM (`GET /api/v1/finance/reports/collections?from=...&to=...`):** `GENERAL_MANAGER` nhận `200 OK` (`currency: VND`, đủ `byPaymentMethod` & `byPaymentPurpose`); `CAR_SALES_STAFF` bị chặn `403 Forbidden`.
  - **Tách bạch nhiệm vụ (SoD):** `GENERAL_MANAGER` gọi `POST /api/v1/finance/sales/contracts/{id}/payments` bị chặn `403 Forbidden` (chỉ `FINANCE_CASHIER` có quyền ghi nhận thu tiền).
  - **Cổng tính thử thuế phí (`POST /api/v1/finance/tax-preview`):** Payload hợp lệ trả `503 Service Unavailable` kèm mã `TEMPORARY_TAX_DISABLED` đúng thiết kế **fail-closed** mặc định trên server (`finance.temporary-tax.enabled: false`); payload chứa trường giả mạo (`hackedDiscount`) bị `@JsonAnySetter` từ chối ngay với `400 Bad Request`.
  - **Cổng đối soát hóa đơn Workshop → Finance (`GET /api/v1/finance/invoices/by-source/payment-status`):** Nguồn không tồn tại trả `404 Not Found` sạch.
- **Sales Analytics v2 (`8082`) — PR #217:**
  - `SALES_MANAGER` gọi `GET /api/v1/sales/analytics/lead-classification` nhận `200 OK` có đủ `totalLeads`, `unscoredLeads` và mảng `classifications`; `CAR_SALES_STAFF` bị chặn `403 Forbidden`.
- **AI Lead Scoring v2 (`8000`) — PR #218 (`rf-clean-v2`):**
  - `GET /health/ready` xác nhận `status: READY`, `model_version: rf-clean-v2`.
  - `POST /api/ai/lead-score` vượt qua cả **8 ca hồi quy v1** (tương thích ngược `extra="ignore"`, chặn JSON rỗng `422`, chặn `budget_min > budget_max` `422`, chặn `source` lạ `400`, xác minh độ nhạy `has_test_drive`/`has_quotation`) lẫn **3 ca mới v2** (payload sạch `nullable`, kênh `FACEBOOK`, dòng xe số `8` — Veloz Cross, và kịch bản rescore đầy đủ dòng xe số `5` — Vios).

---

## 2. Nền kiểm thử E2E & RBAC đầy đủ trên Local Docker Staging (Baseline `01/12/2026` + Nâng cấp `21/12/2026`)

Các bộ kiểm thử có thao tác tạo/ghi dữ liệu nghiệp vụ (E2E vòng đời VIN, giữ chỗ, lập phiếu sửa chữa, ma trận phân quyền 11 vai trò, luồng thu hồi/backorder OEM) được chạy trên môi trường Local Docker Staging cô lập để không làm bẩn dữ liệu chung của nhóm trên Azure:

| STT | Bộ kiểm thử (`postman/collections/...`) | Dịch vụ kiểm thử | Requests thực thi | Kết quả xác minh gần nhất | Ghi chú cập nhật `21/12/2026` |
| :-: | :--- | :--- | :-: | :-: | :--- |
| 1 | `MekongAuto_Auth_Gateway_Security` | `8080`, `8081`, `8082`, `8085`, `5173` | 17 | **17 / 17 PASS** *(Local Staging)* | Giữ nguyên hồi quy `BUG-AUTH-01..07`, JWKS RS256, Rotation, Reuse Detection, Redis Blacklist |
| 2 | `MekongAuto_Sim02_Recall_Backorder_Claim` | `3001`, `8084`, `8085` | 9 | **9 / 9 PASS** *(Local Staging)* | Đã bổ sung default `resp-claim-created` cho Mockoon OEM và seed `AIRBAG-MODULE-01` trên `develop` |
| 3 | `MekongAuto_E2E_VIN_Lifecycle` *(JWT thật)* | `8080`, `8081`, `8082`, `8084`, `8085` | 33 | **33 / 33 PASS** *(Local Staging)* | Chạy 2 lượt liên tiếp ổn định 100% với RS256 JWT thật và xoay vòng 15 VIN |
| 4 | `MekongAuto_RBAC_11Roles` *(JWT thật)* | `8080`, `8081`, `8082`, `8083`, `8084`, `8085` | 49 | **48 / 48 PASS** *(Local Staging)* + **`TC_RBAC_07.1` đã mở khóa cho `8083`** | Đã nâng cấp `7.1` chuyển từ cổng chờ `8083` sang xác thực RS256 JWT thật (`vehicle.wh`) gọi `POST /api/v1/vehicles/pdi-inspections` qua Gateway (`8080`) *(chưa chạy ghi PDI lên Azure Live để tránh đổi trạng thái VIN `MR0BA8CD4N0239739` trên DB chung)* |
| 5 | `MekongAuto_AI_LeadScoring` *(v2)* | `8000` (`rf-clean-v2`) | 11 | **11 / 11 PASS** *(Azure Live `21/12/2026`)* | Thêm 3 ca v2 (`1.9`..`1.11`) kiểm tra `rf-clean-v2`, `FACEBOOK`, Model `8`, nullable |
| 6 | `MekongAuto_Vehicle_Finance_Integration` *(Mới)* | `8080`, `8081`, `8082`, `8083`, `8086` | 21 | **21 / 21 PASS** *(Azure Live `21/12/2026`)* | Bộ mới kiểm thử toàn diện Vehicle + Finance + Sales Analytics v2 + Ma trận RBAC GM/Sales/Cashier |

---

## 3. Cấu hình Environment v3 & Lệnh tái chạy nhanh (PowerShell)

Hai tệp biến môi trường chuẩn Postman Schema v3 đã vượt qua `postman environment lint --fail-severity warning` (**0 errors, 0 warnings**):
- `postman/environments/MekongAuto_Azure_Live.environment.yaml` (`gateway_base_url: https://api.mekongauto3s.id.vn`)
- `postman/environments/MekongAuto_Local_Docker.environment.yaml` (`gateway_base_url: http://localhost:8080`, `ai_base_url: http://localhost:8000`)

```powershell
# 1. Chạy bộ kiểm thử không phá hủy trực tiếp lên Azure Server Live:
postman collection run "postman/collections/MekongAuto_Vehicle_Finance_Integration" `
  -e "postman/environments/MekongAuto_Azure_Live.environment.yaml"

# 2. Chạy toàn bộ 6 bộ kiểm thử trên cụm Local Docker Staging (đã khởi chạy đầy đủ dịch vụ):
docker compose -f devops/docker/docker-compose.yml --profile frontend up -d
postman collection run "postman/collections/MekongAuto_Auth_Gateway_Security" -e "postman/environments/MekongAuto_Local_Docker.environment.yaml"
postman collection run "postman/collections/MekongAuto_AI_LeadScoring" -e "postman/environments/MekongAuto_Local_Docker.environment.yaml"
postman collection run "postman/collections/MekongAuto_Vehicle_Finance_Integration" -e "postman/environments/MekongAuto_Local_Docker.environment.yaml"
postman collection run "postman/collections/MekongAuto_Sim02_Recall_Backorder_Claim"
postman collection run "postman/collections/MekongAuto_E2E_VIN_Lifecycle"
postman collection run "postman/collections/MekongAuto_RBAC_11Roles"
```

---

## 4. Ghi chú minh bạch phạm vi kiểm chứng
- **Đã xác minh LIVE (`21/12/2026`):** `32 / 32` assertions PASS (100%) trên cụm Azure Live (`MekongAuto_Vehicle_Finance_Integration` 21/21 qua HTTPS Gateway + `MekongAuto_AI_LeadScoring` 11/11 trên `mekong-ai-service` `rf-clean-v2`).
- **Tách bạch an toàn dữ liệu:** Các ca có thao tác ghi DB (`MekongAuto_E2E_VIN_Lifecycle`, `MekongAuto_RBAC_11Roles` gồm `TC_RBAC_07.1`, `MekongAuto_Sim02_Recall_Backorder_Claim`) không chạy ghi trực tiếp vào Azure Production DB mà dùng Local Docker Staging để bảo toàn sạch dữ liệu demo của toàn nhóm; luồng ghi đầy đủ `Sales → Vehicle PDI 422 → PASSED` và `Finance → Sales deposit/payment` sẽ được nghiệm thu tập trung ở vòng Final E2E trên môi trường Staging sạch sau khi các nhóm dev hoàn tất ghép FE/Mobile.
