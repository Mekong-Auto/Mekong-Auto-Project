# Bằng chứng Kiểm thử API Tự động (`EVD_01`) — Mekong Auto 3S

| Thông tin | Chi tiết |
| :--- | :--- |
| **Dự án** | Mekong Auto 3S — Hệ thống Quản lý Đại lý Ô tô 3S (Đề tài 16) |
| **Phụ trách** | Mai Xuân Hiển (SV10 — QA Automation & DevOps) |
| **Nhánh / Mốc nền mới nhất** | `feature/qa-devops` đồng bộ `origin/develop` @ `85fa9ec8` (`26/12/2026`: đủ 6 dịch vụ Java sống, AI v2 `rf-clean-v2`, Sales Reports/Margin PR #219, Workshop VIN 360/KPI/SLA/Dashboard PR #223–#228, Vehicle Commercial Status PR #231, Parts Revenue/WAC PR #232–#236, Staff Workshop FE PR #243) |
| **Công cụ chạy** | Postman CLI `v1.83.1` (`postman collection lint` + `postman collection run`) |
| **Ngày cập nhật & thực thi đợt mới nhất** | `26/12/2026` — xác minh **30 / 30 PASS (100%, 0 failed)** bộ mở rộng `MekongAuto_Vehicle_Finance_Integration` trực tiếp trên Azure Live HTTPS (`https://api.mekongauto3s.id.vn`) + giữ nguyên nền **140 / 140 PASS** cả 6 bộ trên Local Docker (`21/12/2026`) |
| **Tổng quy mô bộ test** | **6 bộ Collection + 2 Environment YAML** (`MekongAuto_Azure_Live`, `MekongAuto_Local_Docker`) — **149 ca kiểm thử** covering toàn bộ **8 dịch vụ Backend/AI + API Gateway + Mockoon** |

---

## 1. Kết quả kiểm thử trực tiếp trên Azure Server Live (`26/12/2026`, mốc `85fa9ec8`)

Để không làm phát sinh dữ liệu ghi rác trên cơ sở dữ liệu dùng chung của nhóm tại Azure VM (`85.211.181.252`), đợt xác minh trực tiếp ngày `26/12/2026` đã mở rộng bộ kiểm thử **không phá hủy dữ liệu (non-destructive)** từ 21 lên **30 requests** phủ toàn bộ cụm API mới hợp nhất trong tuần `22–26/12` (Sales Reports/Margin, Vehicle Commercial Status, Workshop Dashboard/VIN 360/KPI/SLA + RBAC, Parts Revenue/WAC):

| STT | Bộ kiểm thử (`postman/collections/...`) | Môi trường đích | Lint Schema v3 | Requests thực thi | Assertions PASS | Lỗi Assertion | Thời gian TB | Tổng thời gian | Trạng thái |
| :-: | :--- | :--- | :-: | :-: | :-: | :-: | :-: | :-: | :-: |
| 1 | `MekongAuto_Vehicle_Finance_Integration` *(Mở rộng 30 ca — `26/12`)* | `https://api.mekongauto3s.id.vn` (`MekongAuto_Azure_Live.environment.yaml`) | **0 err / 0 warn** | 30 | **30 / 30** | 0 | 200 ms | 6.9 s | **PASS (LIVE `26/12`)** |
| 2 | `MekongAuto_AI_LeadScoring` *(Nâng cấp v2 — `21/12`)* | Live `mekong-ai-service:8000` (`rf-clean-v2`) | **0 err / 0 warn** | 11 | **11 / 11** | 0 | 106 ms | 1.6 s | **PASS (LIVE `21/12`)** |
| | **TỔNG ĐỢT XÁC MINH AZURE LIVE** | **Azure Production-like Stack (`24/24` containers healthy)** | **PASS** | **41** | **41 / 41** | **0** | — | **8.5 s** | **100% PASS** |

### Chi tiết các hợp đồng quan trọng đã xác minh LIVE (`21/12/2026` & `26/12/2026`):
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
- **Cụm API nghiệp vụ mới hợp nhất tuần `22–26/12/2026` xác minh LIVE (`VF-22` → `VF-30`, `26/12/2026`):**
  - **Sales Reports & Commercial Status (`8082`):** `GET /api/v1/sales/reports/contract-revenue` (`200 OK`), `GET /api/v1/sales/reports/vehicle-margin` (`200 OK`), `POST /api/v1/sales/vehicle-commercial-status/batch` (`200 OK`).
  - **Workshop 360° Lifecycle, KPI & SLA (`8084`):** `GET /api/v1/services/dashboard/summary` (`200 OK` cho `GENERAL_MANAGER`), `GET /api/v1/services/vehicles/RL4BZ3CDX00000001/lifecycle` (`200 OK`, có đủ `vehicle` + mảng `events`), `GET /api/v1/services/reports/kpi` (`200 OK`, có `trend`), `GET /api/v1/services/reports/sla-alerts` (`200 OK`, có `alerts`); `CAR_SALES_STAFF` gọi `/reports/kpi` bị chặn `403 Forbidden`.
  - **Parts Revenue & WAC Gross Profit (`8085`):** `GET /api/v1/parts/analytics/revenue-summary` (`200 OK` cho `GENERAL_MANAGER`).
- **AI Lead Scoring v2 (`8000`) — PR #218 (`rf-clean-v2`):**
  - `GET /health/ready` xác nhận `status: READY`, `model_version: rf-clean-v2`.
  - `POST /api/ai/lead-score` vượt qua cả **8 ca hồi quy v1** (tương thích ngược `extra="ignore"`, chặn JSON rỗng `422`, chặn `budget_min > budget_max` `422`, chặn `source` lạ `400`, xác minh độ nhạy `has_test_drive`/`has_quotation`) lẫn **3 ca mới v2** (payload sạch `nullable`, kênh `FACEBOOK`, dòng xe số `8` — Veloz Cross, và kịch bản rescore đầy đủ dòng xe số `5` — Vios).

---

## 2. Kết quả chạy đồng loạt toàn bộ 6 / 6 bộ kiểm thử trên Local Docker (`21/12/2026`, mốc `8c4d146`)

Toàn bộ 6 bộ kiểm thử (bao gồm cả 3 bộ cũ đã được đồng bộ triệt để theo hợp đồng nghiệp vụ mới nhất `21/12/2026`: Sales gọi `vehicle-service:8083` sống, Workshop `INTAKE` từ lịch hẹn + phê duyệt báo giá + tích hợp thanh toán `finance-service:8086` trước bàn giao, ràng buộc `ux_job_cards_open_vin` và khóa KTV/khoang) đều đã được chạy lại liên tiếp trên cụm Local Docker Desktop `15/15 containers healthy` và đạt **100% PASS (140 / 140 assertions, 0 failed)**:

| STT | Bộ kiểm thử (`postman/collections/...`) | Dịch vụ kiểm thử | Requests thực thi | Assertions PASS | Thời gian TB | Tổng thời gian | Cập nhật đồng bộ hợp đồng `21/12/2026` |
| :-: | :--- | :--- | :-: | :-: | :-: | :-: | :--- |
| 1 | `MekongAuto_Auth_Gateway_Security` | `8080`, `8081`, `8082`, `8085`, `5173` | 17 | **17 / 17 PASS** | 70 ms | 1.7 s | Giữ nguyên hồi quy `BUG-AUTH-01..07`, JWKS RS256, Rotation, Reuse Detection, Redis Blacklist |
| 2 | `MekongAuto_AI_LeadScoring` *(v2)* | `8000` (`rf-clean-v2`) | 11 | **11 / 11 PASS** | 9 ms | 0.5 s | Xác minh `GET /health/ready` (`rf-clean-v2`), 8 ca hồi quy v1 + 3 ca mới v2 (`FACEBOOK`, Model `8`, `nullable`) |
| 3 | `MekongAuto_Vehicle_Finance_Integration` *(Mới)* | `8080`, `8081`, `8082`, `8083`, `8086` | 21 | **21 / 21 PASS** | 58 ms | 1.8 s | Kiểm thử toàn diện Vehicle + Finance + Sales Analytics v2 + Ma trận RBAC GM/Sales/Cashier |
| 4 | `MekongAuto_Sim02_Recall_Backorder_Claim` | `3001`, `8084`, `8085` | 9 | **9 / 9 PASS** | 45 ms | 1.2 s | Đồng bộ luồng Workshop mới: chọn chiến dịch 50 VIN (`RL4BZ3CDX00000047`), đặt lịch `RECALL` → `arrived` → `from-appointment` (`INTAKE`), xác minh task triệu hồi `hourlyRate === 0` |
| 5 | `MekongAuto_RBAC_11Roles` *(JWT thật)* | `8080`, `8081`, `8082`, `8083`, `8084`, `8085` | 49 | **49 / 49 PASS** | 18 ms | 5.2 s | Đã chạy sống đủ **49/49** gồm `TC_RBAC_07.1` (`POST /api/v1/vehicles/pdi-inspections` qua Gateway `8080`), chọn VIN trống động từ `vehicle-service:8083`, `1.3` dùng xe khách B (`RL4BZ3CDX00000151`), `4.1/4.2/5.1–5.3` chạy trọn luồng `INTAKE → báo giá → phân công → QC → COMPLETED` lặp lại không lỗi |
| 6 | `MekongAuto_E2E_VIN_Lifecycle` *(JWT thật)* | `8080`, `8081`, `8082`, `8083`, `8084`, `8085`, `8086` | 33 | **33 / 33 PASS** | 17 ms | 3.5 s | Đồng bộ trọn vẹn **6 Microservices sống**: lấy VIN tồn kho thật từ `vehicle-service:8083`, luồng `PENDING_CONFIRMATION → confirm → arrived → from-appointment`, task `RECEPTION_REQUEST`, lập hóa đơn (Advisor) + thu tiền `2.695.000đ` (Cashier) trên `finance-service:8086` trước `handover → COMPLETED → CSAT 5★` (xác minh 2 lượt liên tiếp đều 33/33 PASS) |
| | **TỔNG TOÀN BỘ 6/6 COLLECTION (LOCAL `21/12/2026`)** | **Toàn bộ 8 dịch vụ + Gateway + Mockoon** | **140** | **140 / 140 (100%)** | — | **13.9 s** | **0 failed — 100% chạy lặp lại được (repeatable)** |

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
- **Đã xác minh LIVE trên Azure (`26/12/2026`, `85fa9ec8`, `24/24` containers healthy):** `30 / 30` assertions PASS (`MekongAuto_Vehicle_Finance_Integration` gồm cả 9 ca mới `VF-22..VF-30` phủ các PR `22–26/12`) + `11 / 11` PASS (`MekongAuto_AI_LeadScoring` v2 `rf-clean-v2`) = **`41 / 41` PASS (100%)** không phá hủy dữ liệu.
- **Đã xác minh trên Local Docker (`21/12/2026`, `8c4d146`):** Toàn bộ **6 / 6 bộ Collection — 140 / 140 assertions PASS (100%, 0 failed)**, đã xác minh chạy lặp lại nhiều lượt liên tiếp (`RBAC` 49/49 × 2 lượt, `E2E` 33/33 × 2 lượt, trọn vẹn 6 microservices sống + AI v2 + Mockoon); sẽ chạy lại 1 lượt Final Regression đầy đủ 149+ assertions trên Local Docker ngay sau mốc Code Freeze `09/01/2027`.
- **Tách bạch an toàn dữ liệu:** Các bộ có thao tác ghi DB (`E2E`, `RBAC`, `Sim02`) chạy xác minh đầy đủ trên Local Docker để bảo toàn sạch dữ liệu demo chung trên Azure Production DB.
