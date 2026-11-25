# BÁO CÁO KHẢO SÁT KỸ THUẬT & BÀN GIAO — PHÂN HỆ SALES (`SALES_BACKEND_HANDOVER_REPORT.md`)

> **Dự án:** Mekong Auto 3S (Sales – Service – Spare Parts)
> **Repository:** `https://github.com/Mekong-Auto/Mekong-Auto-Project`
> **Phạm vi khảo sát:** Phân hệ Sales (Frontend + Backend + PostgreSQL 17 + Tích hợp liên phân hệ + Git + Khả năng chạy/kiểm thử)
> **Thời điểm khảo sát:** 25/11/2026
> **Nhánh đang checkout:** `feature/sales-p16-security-logging-verification` (HEAD `7e62079`)
> **Quy ước độ tin cậy:** Mọi thông tin đều phân biệt rõ **`[ĐÃ XÁC MINH]`** (đọc trực tiếp từ code/DB/output lệnh trong phiên khảo sát), **`[SUY LUẬN KỸ THUẬT]`**, hoặc **`[CHƯA XÁC MINH]`**. Không sửa source code, không thay đổi DB/container, không hiển thị secrets.

---

## A. Executive Summary

### 1. Tổng quan hiện trạng Sales `[ĐÃ XÁC MINH]`
- **Sales Backend (`backend/sales-service`)** đã phát triển vượt xa nhận định ban đầu ("mới làm Frontend"): trên chuỗi nhánh `feature/backend-sales` → `feature/sales-p15-analytics-customer-progress` → `feature/sales-p16-security-logging-verification`, `sales-service` hiện có **216 file Java `main`** (14 Controller, 12 Entity, 18 Repository/Specification, 23 Service/Policy/Generator/Job, 17 Exception) và **53 file test** đạt **359/359 test PASS** (`0 failed, 0 errors, 0 skipped`) khi chạy Maven trên **JDK 21.0.10**.
- Các phase đã hoàn thành ở Backend: **P1–P12** (Nền tảng, Customer, Lead, LeadAssignment, LeadActivity, TestDrive, Quotation + duyệt/mã `BG-YYYY-NNNN`, VinReservation + gia hạn/hủy, Contract `DRAFT`, RegistrationExpense `PREPARING→SUBMITTED`, BankLoanDossier `PREPARING→APPROVED/REJECTED/CANCELLED`), **P13** (VehicleHandover `DRAFT→COMPLETED` + cổng PDI/FULL_PAID), **P14** (FinanceConfirmation tạm cho `FINANCE_CASHIER`: `confirm-deposit`, `confirm-payment`), **P15** (SalesAnalytics cho Manager/GM + CustomerProgress `/me/contracts` cho Customer), và **P16** (sửa thứ tự URL security P11/P12 và lọc log `GlobalExceptionHandler`).
- **Sales Frontend (`frontend/apps/*`)** hiện **chưa kết nối với `sales-service`**:
  - `staff-portal` có 14 màn hình Sales (`/staff/sales/*`) + 2 placeholder (`settings`, `help`), nhưng **100% dùng mock/hardcode cục bộ** (`features/sales/mocks/*` hoặc mảng tĩnh trong component), chưa có API client gọi `:8082`.
  - `customer-portal` có Catalog xe và Đặt lịch lái thử (`/customer/test-drives`) nhưng `createTestDrive` trong `services/bookings.ts` dùng `setTimeout` + `TODO(api)`; chưa có màn hình xem tiến độ hợp đồng (`/me/contracts`).
  - `admin-portal` hiện rỗng (`adminRoutes = []`).
- **PostgreSQL 17 thật** đang chạy dưới dạng **Windows Service (`postgresql-x64-17`)** trên cổng `5432` (trong khi các Docker container `mekong-postgres-17`, `mekong-database-init`, `mekong-redis`, `mekong-mockoon-oem` đều ở trạng thái `Exited`). Ba DB `mekong_identity`, `mekong_sales`, `mekong_vehicle` đã được nạp schema v2 + seed đầy đủ; `mekong_finance`, `mekong_workshop`, `mekong_parts` chưa có trên instance local này.

### 2. Các vấn đề quan trọng nhất (Top Blockers & Risks) `[ĐÃ XÁC MINH]`
1. **Trạng thái nhánh Git & Cảnh báo bảo mật lịch sử:**
   - Code Sales đã nghiệm thu tới P16 (`7e62079` trên `feature/sales-p16-security-logging-verification`, đã push). Nhánh tài liệu `docs/sales-post-p16-progress-correction` chứa cả code P16 và 4 tài liệu cập nhật sau P16; phase tiếp theo tạo từ **HEAD mới nhất của chuỗi này** để giữ cả code lẫn `AGENTS.md`/tiến độ. Kế hoạch merge về `feature/backend-sales` đã hủy.
   - Cảnh báo lịch sử từ tài liệu bàn giao v3: `SALES_DB_PASSWORD` từng bị push lên `origin/feature/backend-sales` (từ `9084e41`, trước `7e2c2bc`) → trạng thái xoay mật khẩu DB hiện **chưa xác minh**.
2. **4 service phụ thuộc của Sales mới chỉ là skeleton (1–3 file Java):**
   - `api-gateway` (`:8080`, 1 file), `identity-service` (`:8081`, 1 file), `vehicle-service` (`:8083`, 3 file), `finance-service` (`:8086`, 1 file).
   - Vì vậy Sales đang phải dùng cơ chế tạm trong profile `dev`: `DevAuthenticationFilter` (`X-Dev-User-Id` / `X-Dev-Role`), `DevJdbcVehicleClient` (đọc JDBC read-only trực tiếp sang `mekong_vehicle`), và `StubFinanceClient` + endpoint xác nhận tạm P14.
3. **Độ lệch hợp đồng API & RBAC giữa Frontend và Backend:**
   - `frontend/packages/auth/src/permissions.ts` định nghĩa 12 mã quyền (`LEAD_VIEW`, `QUOTE_CREATE`...) lệch hoàn toàn với 24 mã quyền trong DB `mekong_identity`.
   - Route `/staff/sales/*` chưa bọc guard phân quyền; `customer-portal` gửi form lái thử cho khách vãng lai nhưng `POST /api/v1/sales/test-drives` yêu cầu `CAR_SALES_STAFF`/`SALES_MANAGER` và bắt buộc `leadId`, `customerId`, `vehicleInventoryId`, `licenseImageUrl`.
   - Màn hình `DepositPage`, `SalesWorkflowPage` (`/delivery`), `RegistrationFeesPage`, `FinancingPage` thiết kế nhiều trường (lịch sử từng đợt thanh toán, ngày hẹn giao, người nhận, địa điểm, chi phí thực tế, biển số...) chưa có cột/API tương ứng ở Sales Backend.
4. **Môi trường build Frontend & Maven test:**
   - `frontend/node_modules` chưa được cài trong môi trường khảo sát → `npm run build` thất bại với `'tsc' is not recognized` (hạn chế môi trường, chưa có bằng chứng lỗi source/build sau khi cài đặt).
   - JDK mặc định trên `PATH` là **Java 27.0.1.1**, không dùng được với Lombok/Maven hiện tại nếu không trỏ `JAVA_HOME` về **JBR 21.0.10** (`C:\Users\pc\.jdks\jbr-21.0.10`).
   - Toàn bộ **359 Maven test** của `sales-service` gồm unit test, `@WebMvcTest` và `@SpringBootTest` mock Repository (loại trừ `DataSourceAutoConfiguration`/`HibernateJpaAutoConfiguration` ở các test không cần DB thật). Kiểm thử trên PostgreSQL 17 thật được thực hiện qua **JAR + HTTP + SQL** (không nằm trong Maven suite). `ddl-auto=validate` kiểm tra mapping Entity cơ bản lúc khởi động, không tự chứng minh `CHECK`/`UNIQUE`/trigger/native SQL.

---

## B. Project Architecture

### 1. Cấu trúc thư mục Repository `[ĐÃ XÁC MINH]`
```text
Mekong-Auto-Project/
├── .github/workflows/           # CI/CD workflows
├── Data Mekong-Auto/
│   ├── *.sql                    # Script SQL Server (bản cũ)
│   └── postgresql/              # Script PostgreSQL 17 thật (00..06 + migrations/001..013 + seeds)
├── ai-service/                  # Python 3.12 + FastAPI + scikit-learn (Lead Scoring .joblib)
├── backend/                     # Maven multi-module reactor (pom.xml)
│   ├── api-gateway/             # :8080 (Skeleton - 1 file main)
│   ├── common-library/          # Skeleton - 1 file main
│   ├── identity-service/        # :8081 (Skeleton - 1 file main)
│   ├── sales-service/           # :8082 (216 file main, 53 file test — phạm vi chính)
│   ├── vehicle-service/         # :8083 (Skeleton - 3 file main)
│   ├── workshop-service/        # :8084 (109 file main + Dockerfile)
│   ├── parts-service/           # :8085 (85 file main + Dockerfile)
│   └── finance-service/         # :8086 (Skeleton - 1 file main)
├── devops/
│   ├── docker/docker-compose.yml
│   ├── mockoon/oem-factory-mock.json
│   └── scripts/
├── frontend/                    # npm workspaces monorepo
│   ├── apps/
│   │   ├── customer-portal/     # Cổng khách hàng
│   │   ├── staff-portal/        # Cổng nhân viên (Sales / Workshop / Parts)
│   │   ├── admin-portal/        # Cổng quản trị (rỗng: adminRoutes = [])
│   │   └── mobile-app/          # Thư mục phụ (app thật ở root mobile-app/)
│   └── packages/                # api-client, assets, auth, config, test-utils, types, ui, validation
├── mobile-app/                  # Expo / React Native app (có sales.test.cjs, dashboard.tsx, ...)
├── postman/ & qa-reports/       # Bộ kiểm thử & báo cáo QA
└── *.md / *.docx                # Tài liệu đề tài, role, kiến trúc DB, tiến độ, bàn giao
```

### 2. Công nghệ & Phiên bản thực tế `[ĐÃ XÁC MINH]`
| Thành phần | Khai báo trong repo | Phiên bản thực tế trên máy khảo sát |
|---|---|---|
| **Java / JDK** | Java `21` (`pom.xml`: `java.version=21`, `maven.compiler.source/target=21`, chưa có `maven.compiler.release`) | `PATH`: Oracle JDK `27.0.1.1`; JDK 21 có sẵn tại `C:\Users\pc\.jdks\jbr-21.0.10` (`21.0.10`) |
| **Spring Boot / Cloud** | Spring Boot `3.5.16`, Spring Cloud `2024.0.0`, Lombok `1.18.34`, JJWT `0.12.6`, PostgreSQL JDBC `42.7.7` | Build qua Apache Maven `3.9.10` |
| **Database** | PostgreSQL `17` (`postgres:17-alpine` trong Compose) | Windows Service `postgresql-x64-17` chạy local trên `:5432` |
| **Frontend Web** | React `19.3.0`, TypeScript `5.9.3`, Vite `6.2.0`, React Router `7.18.5`, TanStack Query `5.106.1`, Zustand `5.0.16`, Axios `1.21.0`, RHF `7.91.0`, Zod `4.6.7`, Tailwind `4.3.4` | Node `v20.18.0`, npm `11.18.0` (`frontend/node_modules` chưa cài) |
| **AI Service** | Python 3.12 + FastAPI + scikit-learn 1.7.2 (`README.md`) | Có sẵn code & `.joblib` trong `ai-service/` |

### 3. Danh sách Services, Port & Docker Compose `[ĐÃ XÁC MINH]`
| Service / Hạ tầng | Port | DB riêng | Trạng thái trong `docker-compose.yml` | Trạng thái code thực tế |
|---|---|---|---|---|
| `postgres` | `5432` | — | `mekong-postgres-17` (`Exited`) | Đang chạy PostgreSQL 17 local Windows Service |
| `redis` | `6379` | — | `mekong-redis` (`Exited`) | Chưa chạy |
| `minio` | `9000`, `9001` | — | `mekong-minio` (chưa tạo) | Dùng cho `workshop-service` |
| `adminer` | `8087` | — | `mekong-adminer` (chưa tạo) | UI quản trị DB |
| `mockoon-oem` | `3001` | — | `mekong-mockoon-oem` (`Exited`) | 4 route OEM mock |
| `ai-service` | `8000` | — | Active trong Compose | FastAPI + 2 pipeline `.joblib` |
| `api-gateway` | `8080` | — | `profiles: ["pending"]` | Skeleton (1 file) |
| `identity-service` | `8081` | `mekong_identity` | `profiles: ["pending"]` | Skeleton (1 file) |
| `sales-service` | `8082` | `mekong_sales` | `profiles: ["pending"]`, chưa có `Dockerfile` | **216 file Java + JAR `61.7 MB`** |
| `vehicle-service` | `8083` | `mekong_vehicle` | `profiles: ["pending"]` | Skeleton (3 file) |
| `workshop-service` | `8084` | `mekong_workshop` | Active trong Compose + `Dockerfile` | 109 file Java |
| `parts-service` | `8085` | `mekong_parts` | Active trong Compose + `Dockerfile` | 85 file Java |
| `finance-service` | `8086` | `mekong_finance` | `profiles: ["pending"]` | Skeleton (1 file) |

### 4. Authentication, Authorization & Quy ước `sales-service` `[ĐÃ XÁC MINH]`
- **Production Auth:** `spring-boot-starter-oauth2-resource-server` (JWT RS256 qua `SALES_JWT_JWK_SET_URI`, `SALES_JWT_ISSUER`, `SALES_JWT_AUDIENCE`, `JwtAuthoritiesConverter` chuẩn hóa prefix `ROLE_`).
- **Dev Auth (chỉ profile `dev` + `sales.security.dev-auth-enabled=true` + loopback):** `DevAuthenticationFilter` đọc header `X-Dev-User-Id` (UUID) và `X-Dev-Role` (không có role mặc định; `SecurityStartupGuard` chặn bật Dev Auth ở prod/staging hoặc non-loopback).
- **CORS:** `ApiCorsFilter` chỉ cho phép `GET, POST, PATCH, OPTIONS` (`PUT`/`DELETE` bị chặn).
- **Phạm vi Sales Backend:** chỉ gói gọn trong `backend/sales-service/`, kiến trúc `controller → service → repository`, DTO tách Entity, mapper thủ công, `ddl-auto=validate`, response chuẩn `{data, message?, meta?}`, paging 1-based (`page`, `pageSize` max 100), lỗi 6 field `{status, code, message, details, timestamp, path}`.

---

## C. Git Status

### 1. Hiện trạng Branch, Commit & Working Tree `[ĐÃ XÁC MINH]`
- **Branch hiện tại (`HEAD`):** `feature/sales-p16-security-logging-verification` tại commit `7e62079` (`fix(sales): enforce P11/P12 URL security ordering and sanitize unhandled exception logs`).
- **Chuỗi nhánh Sales Backend (từ cũ → mới):**
  1. `origin/feature/backend-sales` (`e0cd937`) — mốc cuối đã push lên remote.
  2. `e448528` (`merge: sync develop into backend sales and relocate PostgreSQL v2 scripts`) — merge `origin/develop` (`4bc7653`) vào `feature/backend-sales`.
  3. `7e2c2bc` (`chore(sales): stop tracking local environment credentials`) — untrack `backend/sales-service/.env.local`.
  4. `feature/sales-p13-vehicle-handovers` (`3bb683d`) → merge vào `feature/backend-sales` tại `4e995b0`.
  5. `feature/sales-p14-deposit-payment-confirm` (`24d2910`) → merge vào `feature/backend-sales` tại `8abb9a6`.
  6. `feature/sales-p15-analytics-customer-progress` (`b146092`) — 1 commit ahead `feature/backend-sales` (chưa merge vào `feature/backend-sales`).
  7. `feature/sales-p16-security-logging-verification` (`7e62079`) — 1 commit ahead `feature/sales-p15-analytics-customer-progress` (chưa merge vào `feature/backend-sales`).
- **Branch tích hợp chung:** `origin/develop` tại `4bc7653` (`Merge pull request #34 from Mekong-Auto/feature/workshop-service`).
- **So sánh Ahead / Behind:**
  - `feature/backend-sales` vs `origin/feature/backend-sales`: **ahead 168 / behind 0** (chưa push).
  - `feature/backend-sales` vs `origin/develop`: **ahead 8 / behind 0**.
  - `HEAD` (`feature/sales-p16-security-logging-verification`) vs `feature/backend-sales`: **ahead 2 / behind 0** (gồm P15 `b146092` + P16 `7e62079`).
  - `feature/sv06-sales-dashboard` (`18b5413`) vs `origin/feature/sv06-sales-dashboard` (`f9db19b`): **behind 1 / ahead 0** (commit `f9db19b` trên remote chỉ sửa `staff-portal` phần `parts` + layout/config, không đụng `sales-service`).
- **Working Tree (untracked files, không có file modified tracked):**
  - `?? AGENTS.md`
  - `?? BAN_GIAO_NGU_CANH_sales-service_v3_25-11-2026.md`
  - `?? PROGRESS.md`
  - `?? "Prompt kiem tra tien do.md"`
  - `?? SALES_BACKEND_HANDOVER_REPORT.md`
  - `?? "master prompt.docx"`
  - `git stash list`: rỗng.

### 2. Nguy cơ Merge Conflict & Giới hạn xác minh `[ĐÃ XÁC MINH]`
- **Kiểm tra `git merge-tree` giữa `origin/develop` và `HEAD`:** không phát hiện conflict trên `backend/sales-service/`. Các khác biệt tập trung trong `backend/sales-service/` và `Data Mekong-Auto/postgresql/`.
- **Giới hạn:** Không có GitHub CLI/API token để truy vấn danh sách PR đang mở/đã đóng trên GitHub UI; chỉ xác minh được các commit merge PR đã có trong `git log` (`#30` qa-devops, `#31/#33/#34` workshop-service, `#32` sv07-staff-portal) và các ref đang fetch trên local. Do `.git/config` cấu hình single-branch fetch cho `feature/sv06-sales-dashboard`, các nhánh remote khác của thành viên (nếu có ngoài `develop`, `feature/backend-sales`, `feature/sv06-sales-dashboard`) chưa được fetch tự động.

---

## D. Business Requirements

Nguồn tài liệu đã đọc: [TONG_QUAN_DU_AN.md](file:///d:/HKDN/18h37%2020.11.2026/Mekong-Auto-Project/TONG_QUAN_DU_AN.md), [các role và phân tích hệ thống phân quyền.md](file:///d:/HKDN/18h37%2020.11.2026/Mekong-Auto-Project/c%C3%A1c%20role%20v%C3%A0%20ph%C3%A2n%20t%C3%ADch%20h%E1%BB%87%20th%E1%BB%91ng%20ph%C3%A2n%20quy%E1%BB%81n.md), [README.md](file:///d:/HKDN/18h37%2020.11.2026/Mekong-Auto-Project/README.md), [PROGRESS.md](file:///d:/HKDN/18h37%2020.11.2026/Mekong-Auto-Project/PROGRESS.md).

### 1. Chức năng bắt buộc & Chức năng bổ sung `[ĐÃ XÁC MINH]`
- **Bắt buộc cốt lõi (End-to-End Sales 3S):**
  1. Quản lý Khách hàng (`customers`, chống trùng SĐT/CCCD).
  2. Quản lý Lead đa nguồn (`leads`), lịch sử chăm sóc bất biến (`lead_activities`), điều chuyển Lead quá hạn (`lead_assignments`), tích hợp điểm AI Hot/Warm/Cold.
  3. Lịch hẹn Lái thử (`test_drive_appointments`), chống trùng slot 60 phút theo VIN & Staff, ghi nhận feedback sau lái thử.
  4. Báo giá lăn bánh (`sales_quotations`), mã `BG-YYYY-NNNN`, tính giá xe + phụ kiện + phí đăng ký ước tính + bảo hiểm - chiết khấu, quy trình duyệt Manager khi vượt hạn mức.
  5. Giữ xe theo số khung VIN (`vin_reservations`): `STOCK_HOLD` và `PRE_ORDER_INCOMING` (xe đang về khi hết kho), chống giữ trùng VIN đồng thời, gia hạn/hủy có kiểm soát.
  6. Hợp đồng mua bán (`sales_contracts` + `sales_contract_items`), mã `HDMB-YYYY-NNNN`.
  7. Xác nhận đặt cọc (`LOCKED`) & thanh toán hợp đồng (`DEPOSITED`/`FULLY_PAID`) qua `FINANCE_CASHIER` / `finance-service`.
  8. Hồ sơ vay trả góp ngân hàng (`bank_loan_dossiers`): nộp, thẩm định, duyệt/từ chối, giải ngân (`DISBURSED`).
  9. Thu chi hộ đăng ký xe (`registration_expenses`): ước tính, nộp hồ sơ, thu thực tế, chi thực tế, biển số, quyết toán (`SETTLED`).
  10. Biên bản bàn giao xe (`vehicle_handovers`): cổng kiểm soát `FULLY_PAID` + `paid_amount >= total_price` + `PDI PASSED`, hoàn tất chuyển reservation sang `CONVERTED_CONTRACT`.
  11. Customer Portal: tra cứu danh mục xe, đăng ký lái thử, theo dõi tiến độ hợp đồng cá nhân (`/me/contracts`).
  12. Báo cáo/Dashboard Sales: tỷ lệ chuyển đổi theo tư vấn viên, phân loại AI Hot/Warm/Cold.
- **Bổ sung / Mở rộng đã nêu trong tài liệu:**
  - Chương trình khuyến mãi (`promotions` — có bảng DB, chưa có API).
  - Nhắc gia hạn bảo hiểm vật chất & CSAT sau bán (`các role và phân tích hệ thống phân quyền.md`).
  - Tra cứu vòng đời VIN 360 tổng hợp đa phòng ban.

### 2. Actors & Phân quyền chính `[ĐÃ XÁC MINH]`
| Role | Phạm vi trong Sales Backend |
|---|---|
| `CAR_SALES_STAFF` | CRUD dữ liệu của chính mình (Customer, Lead, Activity, TestDrive, Quotation, VinReservation, Contract, RegistrationExpense, BankLoanDossier, VehicleHandover). Không tự duyệt báo giá vượt hạn mức, không xác nhận tiền, không xem/gán dữ liệu Staff khác. |
| `SALES_MANAGER` | Toàn quyền nghiệp vụ Sales, xem tất cả, gán lại Lead, duyệt/từ chối Quotation, gia hạn/hủy `LOCKED` reservation, duyệt/từ chối BankLoanDossier, xem Analytics. **Không** được xác nhận tiền (`confirm-deposit` / `confirm-payment`). |
| `GENERAL_MANAGER` | Chỉ đọc toàn bộ dữ liệu Sales & Analytics. |
| `FINANCE_CASHIER` | Chỉ đọc dữ liệu Sales; là role **duy nhất** được gọi `confirm-deposit` và `confirm-payment` (tạm thời P14). |
| `CUSTOMER` | Chỉ xem tiến độ hợp đồng của chính mình (`/me/contracts`, `/me/contracts/{id}/progress`) và bản rút gọn biên bản bàn giao `COMPLETED` của chính mình. |
| `SYSTEM_ADMIN` | Bị chặn `403` trên hầu hết endpoint nghiệp vụ/tài chính Sales. *(Lưu ý: tài liệu Role mâu thuẫn nhẹ về việc Admin có được xem báo cáo AI không — hiện P15 mặc định không mở cho Admin).* |

### 3. Vòng đời đối tượng & Yêu cầu chưa làm rõ `[ĐÃ XÁC MINH]`
- **Lead:** `NEW → CONTACTED → TEST_DRIVEN → NEGOTIATING` (một chiều) và `→ LOST`; `WON` chưa gán qua API.
- **TestDrive:** `SCHEDULED → COMPLETED | CANCELLED`.
- **Quotation:** `DRAFT → PENDING | APPROVED` (tự duyệt nếu trong hạn mức, hiện mặc định `0%`) → `REJECTED`.
- **VinReservation:** `PENDING_DEPOSIT` (48h) → `LOCKED` (khi confirm-deposit) → `CONVERTED_CONTRACT` (khi hoàn tất bàn giao); nhánh ngoại lệ `EXPIRED`, `CANCELLED`.
- **Contract:** `DRAFT → DEPOSITED → FULLY_PAID` (`DISBURSED` và `CANCELLED` có trong enum/DB nhưng chưa có API chuyển).
- **Handover:** `DRAFT → COMPLETED` (không có `CANCELLED`).
- **Chưa được làm rõ trong tài liệu:**
  1. Quy định Pre-order/Incoming (`PRE_ORDER_INCOMING`): thế nào là "hết kho", có bắt buộc gắn VIN trước không, ETA lấy từ shipment hay inventory.
  2. Hạn mức chiết khấu thực tế theo cấp bậc (hiện cấu hình `0%`).
  3. Quy trình hoàn cọc / hủy reservation `LOCKED` đã nhận tiền.
  4. Quy trình hủy hợp đồng `DRAFT`/`DEPOSITED` và giải phóng VIN (`sales_contracts.vin` đang `UNIQUE` toàn bảng).
  5. Format và cơ chế sinh `lead_code` (TD-06).

---

## E. Frontend Audit

Toàn bộ phần Sales Web nằm chủ yếu trong `frontend/apps/staff-portal` (14 trang + 2 placeholder) và `frontend/apps/customer-portal` (3 trang liên quan Sales). `admin-portal` hiện rỗng.

| STT | Portal | Màn hình | Route | File | API | Mock/Real | Trạng thái | Việc còn thiếu |
|---|---|---|---|---|---|---|---|---|
| 1 | Staff | Dashboard Kinh doanh | `/staff/sales/dashboard` | `pages/sales/SalesDashboardPage.tsx` | Không gọi | Mock (`dashboard-demo.ts`) | Có UI + biểu đồ mock | Nối `GET /analytics/staff-conversion`, `lead-classification`, tổng hợp hợp đồng |
| 2 | Staff | Pipeline Lead AI | `/staff/sales/leads` | `pages/sales/LeadPipelinePage.tsx` | Không gọi | Mock (`sales-demo-store.ts`, `leads-demo.ts`) | Có UI kanban/list + form | Nối `/leads`, `/leads/{id}/status`, `/assignment`, `/activities` |
| 3 | Staff | Chi tiết Khách hàng | `/staff/sales/customers` | `pages/sales/CustomerDetailPage.tsx` | Không gọi | Mock (`sales-demo-store.ts`, `customers-demo.ts`) | Có UI + form tạo/sửa mock | Nối `GET/POST/PATCH /customers` |
| 4 | Staff | Lịch Lái thử | `/staff/sales/test-drives` | `pages/sales/TestDrivePage.tsx` | Không gọi | Mock (`test-drive-demo-store.ts`, `test-drives-demo.ts`) | Có UI lịch + form + feedback mock | Nối `/test-drives` (+ `/status`, `/feedback`) |
| 5 | Staff | Báo giá Lăn bánh | `/staff/sales/quotations` | `pages/sales/QuotePage.tsx` | Không gọi | Mock (`quotation-demo.ts`, `sales-demo-store.ts`) | Có UI tính giá + duyệt mock | Nối `/quotations` (+ `submit`, `approve`, `reject`) |
| 6 | Staff | Danh sách Hợp đồng | `/staff/sales/contracts` | `pages/sales/ContractPage.tsx` | Không gọi | Hardcode inline trong file | Có UI list + preview in | Nối `GET /contracts`, `GET /contracts/{id}` |
| 7 | Staff | Tạo Hợp đồng | `/staff/sales/contracts/new` | `pages/sales/ContractCreatePage.tsx` | Không gọi | Hardcode inline trong file | Có UI form tĩnh, nút Gửi duyệt disabled | Nối `POST /contracts` từ `reservationId`; bỏ/điều chỉnh các field ngoài schema |
| 8 | Staff | Đặt cọc & Thanh toán | `/staff/sales/deposits` | `pages/sales/DepositPage.tsx` | Không gọi | Hardcode inline (`profiles[]`) | Có UI chi tiết từng đợt giao dịch mock | Nối P14 (`confirm-deposit`, `confirm-payment`); tách quyền Finance; chờ Finance cho lịch sử giao dịch |
| 9 | Staff | Hồ sơ Trả góp | `/staff/sales/financing` | `pages/sales/FinancingPage.tsx` | Không gọi | Mock (`financial-demo.ts`) | Có UI bảng chỉ đọc | Nối `/bank-loan-dossiers` (route BE khác tên `/financing`) + form tạo/nộp/duyệt |
| 10 | Staff | Thu chi hộ Đăng ký | `/staff/sales/registration-fees` | `pages/sales/RegistrationFeesPage.tsx` | Không gọi | Mock (`financial-demo.ts`) | Có UI bảng chỉ đọc | Nối `/registration-expenses` + form ước tính/submit |
| 11 | Staff | Bàn giao Xe | `/staff/sales/delivery` | `pages/sales/SalesWorkflowPage.tsx` | Không gọi | Hardcode inline (`configs.delivery`) | Có UI danh sách + form mock | Nối `/vehicle-handovers` + `/complete`; xử lý lệch field (lịch hẹn, người nhận, địa điểm) |
| 12 | Staff | Giữ xe theo VIN | `/staff/sales/vin-hold` | `pages/sales/VinHoldPage.tsx` | Không gọi | Mock (`sales-demo-store.ts`) | Có UI + form giữ VIN mock | Nối `/vin-reservations` (+ `extend`, `cancel`) + nguồn VIN từ Vehicle |
| 13 | Staff | Hồ sơ VIN 360 | `/staff/sales/vin-360` | `pages/sales/Vin360Page.tsx` | Không gọi | Hardcode 1 xe `JMZKF1234567` | Có UI tra cứu 1 VIN mẫu | Chưa có API tổng hợp VIN 360 đa service (Vehicle + Sales + Workshop) |
| 14 | Staff | Hồ sơ Cá nhân Sales | `/staff/sales/profile` | `pages/sales/SalesProfilePage.tsx` | Không gọi | Hardcode inline | Có UI profile tĩnh | Nối `identity-service` (`/me`) & KPI cá nhân |
| 15 | Staff | Cài đặt / Trợ giúp | `/staff/sales/settings`, `/help` | `SectionPlaceholder.tsx` | Không gọi | Placeholder | Chỉ có khung placeholder | Triển khai nếu cần |
| 16 | Customer | Catalog & Chi tiết xe | `/customer/vehicles`, `/:modelCode` | `VehicleCatalogPage.tsx`, `VehicleDetailPage.tsx` | Không gọi | Static (`data/catalog.ts`) | Có UI đẹp + bộ lọc/cấu hình | Nối `vehicle-service` khi service này có code |
| 17 | Customer | Đặt lịch Lái thử | `/customer/test-drives` | `customer-portal/src/pages/TestDrivePage.tsx` | `TODO(api)` | Mock `setTimeout` (`bookings.ts`) | Có UI form khách vãng lai | BE chưa có public/customer endpoint đặt lái thử |
| 18 | Customer | Tiến độ Hợp đồng | *(Chưa có route)* | *(Chưa có)* | — | — | Chưa có giao diện | Tạo màn hình Customer nối `GET /api/v1/sales/me/contracts` (P15) |
| 19 | Admin | Toàn bộ Admin Portal | `/admin/*` | `admin-portal/src/routes/index.ts` | — | Rỗng (`[]`) | Chưa triển khai | Chờ team Admin/SV01 |

**Ghi chú Auth/Permission FE `[ĐÃ XÁC MINH]`:** `sales-routes.tsx` chưa bọc `RoleGuard`/`ProtectedRoute`; `packages/auth/src/permissions.ts` chỉ có 12 mã quyền tự đặt, không khớp 24 mã quyền trong `mekong_identity`.

---

## F. Backend Audit (`backend/sales-service`)

Tổng hợp từ 14 Controller, các Service, Repository, Entity và Test hiện có trên `feature/sales-p16-security-logging-verification`:

| STT | Feature | API Endpoints (`/api/v1/sales/...`, trừ `/health`) | Controller | Service | Entity | Repository | Database Table | Test (Maven Mock) | Trạng thái | Việc còn thiếu |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | Health & Security | `GET /health` | `HealthController` | `HealthService` | — | — | — | `SkeletonContractTest`, `DevSecurityIntegrationTest`, `JwtSecurityIntegrationTest`, `P16*` | Đã xong | Tích hợp `identity-service` JWK Set thật khi sẵn sàng |
| 2 | Customer | `GET/POST /customers`, `GET/PATCH /customers/{id}` | `CustomerController` | `CustomerService` | `Customer` | `CustomerRepository`, `CustomerSpecifications` | `customers` | `CustomerServiceTest`, `CustomerControllerIntegrationTest`, `CustomerDtoTest`, `CustomerSpecificationsTest` | Đã xong (P2, P8.5a) | Nối FE |
| 3 | Lead & Assignment | `GET/POST /leads`, `GET/PATCH /leads/{id}`, `PATCH .../status`, `PATCH .../assignment` | `LeadController` | `LeadService`, `LeadStatusPolicy` | `Lead`, `LeadAssignment` | `LeadRepository`, `LeadAssignmentRepository`, `LeadSpecifications` | `leads`, `lead_assignments` | `LeadServiceTest`, `LeadControllerIntegrationTest`, `LeadDtoTest`, `LeadSpecificationsTest` | Đã xong (P3, P4, P8.5a) | Sinh `lead_code` (TD-06), tích hợp `ai-service` chấm điểm tự động |
| 4 | Lead Activity | `GET/POST /leads/{leadId}/activities` | `LeadActivityController` | `LeadActivityService` | `LeadActivity` | `LeadActivityRepository` | `lead_activities` | `LeadActivityServiceTest`, `LeadActivityControllerTest` | Đã xong (P3b) | Nối FE |
| 5 | Test Drive | `GET/POST /test-drives`, `GET/PATCH /test-drives/{id}`, `PATCH .../status`, `PATCH .../feedback` | `TestDriveController` | `TestDriveService`, `TestDrivePolicy` | `TestDriveAppointment` | `TestDriveRepository`, `TestDriveLockRepository`, `TestDriveSpecifications` | `test_drive_appointments` | `TestDriveServiceTest`, `TestDriveControllerIntegrationTest`, `TestDriveDtoTest`, `TestDriveLockRepositoryTest`, `TestDriveSpecificationsTest` | Đã xong (P5, P8.5b) | Endpoint cho khách vãng lai/Customer Portal |
| 6 | Quotation | `GET/POST /quotations`, `GET/PATCH /quotations/{id}`, `POST .../submit`, `.../approve`, `.../reject` | `QuotationController` | `QuotationService`, `QuotationPricingPolicy`, `QuotationApprovalPolicy`, `QuotationCodeGenerator` | `SalesQuotation` | `QuotationRepository`, `QuotationSpecifications` | `sales_quotations` | `QuotationServiceTest`, `QuotationControllerIntegrationTest`, `QuotationPricingTest`, `QuotationApprovalPolicyTest`, `QuotationMappingTest`, `QuotationCodeGeneratorTest`, `QuotationSpecificationsTest` | Đã xong (P6, P7, P8.5c) | Hạn mức chiết khấu thật (đang `0%`), cột người/thời điểm reject (đề xuất SQL) |
| 7 | VIN Reservation | `GET/POST /vin-reservations`, `GET /vin-reservations/{id}`, `POST .../extend`, `.../cancel` | `VinReservationController` | `VinReservationService`, `VinReservationPolicy`, `VinReservationExpiryJob` | `VinReservation` | `VinReservationRepository`, `VinReservationLockRepository`, `VinReservationExpiryRepository`, `VinReservationSpecifications` | `vin_reservations` | `VinReservationServiceTest`, `VinReservationControllerIntegrationTest`, `VinReservationExpiryRepositoryTest` | Đã xong (P9a, P10) | `PRE_ORDER_INCOMING` tìm xe đang về qua `VehicleClient`; xử lý job hết hạn với dữ liệu seed |
| 8 | Contract | `GET/POST /contracts`, `GET/PATCH /contracts/{id}` | `ContractController` | `ContractService`, `ContractPricingPolicy`, `ContractNumberGenerator` | `SalesContract`, `SalesContractItem` | `ContractRepository`, `ContractItemRepository`, `ContractSpecifications` | `sales_contracts`, `sales_contract_items` | `ContractServiceTest`, `ContractControllerTest` | Đã xong P8′ | CRUD `sales_contract_items`, hủy hợp đồng (cần đổi schema), ký hợp đồng (`signed_at`) |
| 9 | Registration Expense | `GET /registration-expenses`, `GET .../registration-expenses/{id}`, `GET/POST/PATCH /contracts/{contractId}/registration-expense`, `PATCH .../status` | `RegistrationExpenseController` | `RegistrationExpenseService` | `RegistrationExpense` | `RegistrationExpenseRepository`, `RegistrationExpenseSpecifications` | `registration_expenses` | `RegistrationExpenseServiceTest` | Đóng phạm vi Sales P11 (`PREPARING→SUBMITTED`) | Thu/chi thực tế, biển số, `SETTLED` thuộc Finance/TD-04; UNIQUE `contract_id` (đề xuất SQL) |
| 10 | Bank Loan Dossier | `GET /bank-loan-dossiers`, `GET .../bank-loan-dossiers/{dossierId}`, `GET/POST/PATCH /contracts/{contractId}/bank-loan-dossier`, `PATCH .../status` | `BankLoanDossierController` | `BankLoanDossierService` | `BankLoanDossier` | `BankLoanDossierRepository`, `BankLoanDossierSpecifications` | `bank_loan_dossiers` | `BankLoanDossierServiceTest`, `BankLoanDossierControllerTest`, `BankLoanDossierRequestTest`, `BankLoanDossierWiringTest` | Đóng chức năng P12 | Luồng giải ngân `DISBURSED`/`disbursed_at` (TD-05); UNIQUE `contract_id` (đề xuất SQL) |
| 11 | Vehicle Handover | `GET /vehicle-handovers`, `GET .../vehicle-handovers/{handoverId}`, `POST /contracts/{contractId}/vehicle-handover`, `PATCH /vehicle-handovers/{handoverId}`, `POST .../complete` | `VehicleHandoverController` | `VehicleHandoverService` | `VehicleHandover` | `VehicleHandoverRepository` | `vehicle_handovers` | `VehicleHandoverServiceTest`, `VehicleHandoverControllerTest` | Đã xong P13 | Hủy biên bản / cho phép tạo nháp trước khi ký (cần đổi schema) |
| 12 | Finance Confirmation | `POST /vin-reservations/{reservationId}/confirm-deposit`, `POST /contracts/{contractId}/confirm-payment` | `FinanceConfirmationController` | `FinanceConfirmationService` | (`VinReservation`, `SalesContract`) | `FinanceConfirmationLockRepository` | `vin_reservations`, `sales_contracts` | `FinanceConfirmationServiceTest`, `FinanceConfirmationControllerTest`, `FinanceConfirmationDisabledTest` | Đã xong P14 (tạm cho Cashier) | Nối callback/webhook `finance-service` thật; sổ giao dịch & hoàn cọc |
| 13 | Analytics & Customer Progress | `GET /analytics/staff-conversion`, `GET /analytics/lead-classification`, `GET /me/contracts`, `GET /me/contracts/{contractId}/progress` | `SalesAnalyticsController`, `CustomerProgressController` | `SalesAnalyticsService`, `CustomerProgressService` | — (aggregate & read) | `SalesAnalyticsRepository` + các repo liên quan | `leads`, `sales_contracts`, `customers`, ... | `SalesAnalytics*Test`, `CustomerProgress*Test`, `P15FeatureGateAndSecurityTest` | Đã đóng & push P15 (`b146092`) + P16 (`7e62079`) | Nối FE Dashboard & màn hình Customer Portal; tải lớn/concurrent snapshot |
| 14 | Promotions | *(Chưa có)* | — | — | *(Chưa có)* | — | `promotions` | — | Chưa triển khai | Toàn bộ CRUD/áp dụng khuyến mãi |

**Ghi chú về `Feature Gate` (`application.yml` vs `application-dev.yml`) `[ĐÃ XÁC MINH]`:** Trong `application.yml`, toàn bộ 10 cờ `sales.features.*-enabled` đều mặc định `false` (trả `503 FEATURE_REALIGNING_IN_PROGRESS` sau khi qua kiểm tra 401/403). Trong `application-dev.yml`, cả 10 cờ đều bật `true`.

---

## G. Database Audit (PostgreSQL 17 thật)

Đã kiểm tra trực tiếp trên PostgreSQL 17 local (`127.0.0.1:5432`, Windows Service `postgresql-x64-17`). Ba DB hiện có: `mekong_identity` (6 bảng), `mekong_vehicle` (5 bảng), `mekong_sales` (13 bảng).

| STT | Table (`mekong_sales`) | Entity | Schema Compatibility | Record Count | Vấn đề | Ghi chú |
|---|---|---|---|---|---|---|
| 1 | `customers` | `Customer` | Tương thích (`11` cột) | `400` | Không | UNIQUE `phone`, `identity_number`, `user_id` |
| 2 | `leads` | `Lead` | Tương thích (`18` cột) | `1000` | `lead_code` nullable & `insertable=false` nên tạo qua API không sinh mã (TD-06); 600/1000 lead seed có `customer_id` null | Có 3 index + CHECK status/priority/source/ai_class |
| 3 | `lead_assignments` | `LeadAssignment` | Tương thích (`7` cột) | `0` | Không | FK `lead_id` `ON DELETE CASCADE` |
| 4 | `lead_activities` | `LeadActivity` | Tương thích (`10` cột) | `2` | Không | Bất biến, 8 `activity_type` CHECK |
| 5 | `test_drive_appointments` | `TestDriveAppointment` | Tương thích (`11` cột) | `2` | Không | Chống trùng bằng advisory lock ở service |
| 6 | `promotions` | *(Chưa có)* | Chưa có Entity (`12` cột) | `1` | Chưa được `sales-service` quản lý | Dữ liệu seed có 1 bản ghi |
| 7 | `sales_quotations` | `SalesQuotation` | Tương thích (`20` cột) | `201` | Thiếu UNIQUE constraint trên `quotation_code` ở DB; thiếu cột người/thời điểm reject | `quotation_code` sinh bằng advisory lock |
| 8 | `vin_reservations` | `VinReservation` | Tương thích (`13` cột) | `201` | Có 1 reservation seed `PENDING_DEPOSIT` đã quá hạn (`MR0KB9CD5L5340503`) → không thể bật `expiry-job-enabled=true` trên DB seed hiện tại | Có partial unique index `uq_vin_reservations_active_vin` và `chk_locked_requires_deposit` |
| 9 | `sales_contracts` | `SalesContract` | Tương thích (`16` cột) | `200` | `vin` `UNIQUE` toàn bảng & thiếu cột hủy → không hỗ trợ hủy hợp đồng; `002_sales.sql` (migration v1) có thêm 5 cột không khớp v2 | Có `chk_contract_fully_paid_amount` |
| 10 | `sales_contract_items` | `SalesContractItem` | Tương thích (`9` cột) | `3` | Chỉ đọc trong chi tiết hợp đồng, chưa có API ghi | — |
| 11 | `registration_expenses` | `RegistrationExpense` | Tương thích (`16` cột) | `199` | Thiếu `UNIQUE(contract_id)` ở DB (hiện chặn ở service) | `case_code` `UNIQUE` |
| 12 | `bank_loan_dossiers` | `BankLoanDossier` | Tương thích (`15` cột) | `2` | Thiếu `UNIQUE(contract_id)` ở DB (hiện chặn ở service); `disbursed_at` chỉ đọc (`insertable=false, updatable=false`) | — |
| 13 | `vehicle_handovers` | `VehicleHandover` | Tương thích (`11` cột) | `150` | `customer_signature_url` `NOT NULL` nên không lập nháp trước khi ký; không có trạng thái `CANCELLED` | Trigger `trg_enforce_handover_gate` kiểm `FULLY_PAID`, tiền & PDI |

**Vấn đề Migration scripts `[ĐÃ XÁC MINH]`:** `devops/docker/docker-compose.yml` (`database-init`) chạy `01..06` (v2) rồi chạy tiếp `migrations/001_identity.sql`, `002_sales.sql`, `003_vehicle.sql`. Các file migration `001..003` này là bản legacy không tương thích với schema/seed v2 (ví dụ `001_identity.sql` thêm `CK_users_department` chặn giá trị `KINH_DOANH`, `BAN_GIAM_DOC` của seed v2; `002_sales.sql` thêm 5 cột vào `sales_contracts` chưa map trong Entity).

---

## H. Integration Audit

| Service | Nghiệp vụ tích hợp | API / Cơ chế giao tiếp | Trạng thái | Dependency | Blocker |
|---|---|---|---|---|---|
| `identity-service` (`:8081`) | Xác thực JWT (JWK Set), RBAC, thông tin user/nhân viên | OAuth2 Resource Server (`jwk-set-uri`), `JwtAuthoritiesConverter` | Chưa tích hợp thật (đang dùng `DevAuthenticationFilter` ở profile `dev`) | `identity-service` (SV01) | `identity-service` mới là skeleton (1 file) |
| `api-gateway` (`:8080`) | Định tuyến thống nhất từ FE/Mobile vào các service | Spring Cloud Gateway | Chưa tích hợp | `api-gateway` (SV01) | `api-gateway` mới là skeleton (1 file) |
| `vehicle-service` (`:8083`) | Kiểm tra VIN, trạng thái kho, variant, kết quả PDI | `VehicleClient` (`DevJdbcVehicleClient` đọc JDBC read-only `mekong_vehicle`) | Đã tích hợp tạm qua JDBC read-only (`dev` profile) | `vehicle-service` (SV03) | `vehicle-service` mới là skeleton (3 file); thiếu API incoming vehicles cho `PRE_ORDER_INCOMING` |
| `finance-service` (`:8086`) | Xác nhận tiền cọc, thanh toán hợp đồng, giải ngân vay, quyết toán thu chi hộ | `FinanceClient` (`StubFinanceClient` trả `Optional.empty()`); P14 mở endpoint tạm cho `FINANCE_CASHIER` | Chưa tích hợp `finance-service`; P14 xử lý tạm trong Sales | `finance-service` | `finance-service` mới là skeleton (1 file); chưa có sổ giao dịch/webhook |
| `ai-service` (`:8000`) | Chấm điểm Lead (`ai_score`, `ai_classification` Hot/Warm/Cold) | FastAPI `ai-service` (`POST /api/ai/lead-score` cho model ML `rf-balanced-v1`; `POST /api/v1/ai/lead-scoring` cho rule legacy theo `ai-service/app/main.py`) | Chưa tích hợp (Sales chỉ đọc `ai_score`/`ai_classification` từ DB) | `ai-service` (SV09) | Chưa có HTTP client từ `sales-service` sang `:8000` |
| `workshop-service` (`:8084`) | Tiếp nối vòng đời VIN sau bàn giao; dữ liệu VIN 360 | Chưa gọi trực tiếp từ `sales-service` | Độc lập (không phụ thuộc trực tiếp trong Sales P1–P15) | `workshop-service` (SV04) | Cần API tổng hợp nếu làm màn hình VIN 360 |
| `parts-service` (`:8085`) | Phụ kiện / phụ tùng liên kết | Không có tích hợp trực tiếp từ `sales-service` | Không yêu cầu tích hợp trực tiếp ở Sales | — | — |
| `customer-portal` / `staff-portal` | Giao diện khách hàng & nhân viên Sales | HTTP REST `/api/v1/sales/*` | Chưa nối (FE dùng 100% mock) | FE Sales (SV06) & Customer Portal | Lệch permission codes, lệch contract DTO `TestDrive`, chưa có UI `/me/contracts` |

---

## I. Testing Report

### 1. Kiểm thử Backend (`sales-service`) `[ĐÃ XÁC MINH]` & `[EVIDENCE LỊCH SỬ]`
- **Maven trên JDK 21.0.10 (`mvn -pl sales-service -am test`):**
  - **Kết quả:** `Tests run: 359, Failures: 0, Errors: 0, Skipped: 0` — **`BUILD SUCCESS`** (53 file test: unit, Mockito/MockMvc và test context; không thay thế kiểm chứng PostgreSQL thật).
- **Bằng chứng kiểm thử JAR + PostgreSQL 17 thật:**
  - **P11–P14:** Đã qua smoke HTTP + race test trên PostgreSQL 17 thật và cleanup khớp baseline 15/15 bảng.
  - **P15 (`b146092`, JAR `7A77847BBD262D9FA46A67E38738A7C035CA93F5C8911E4E0B06D46639106032`):** 342/342 Maven; smoke thật RBAC 6 role + anon, đối chiếu SQL độc lập trên seed, Customer ownership/whitelist, E2E `TEST-P15-LIVE` đến `COMPLETED`; cleanup 7/7 UUID đã `COMMIT`, **15/15 bảng** khớp baseline (`%TEMP%\mekong-sales-baselines\phase15\live-20261125-073800\`).
  - **P16 (`7e62079`, JAR `76CC071ED9517A61F07B624A568001F4D031D16F94BDCAC7A0129E14AC9F7A8F`):** 359/359 Maven; **Turn A (`24/24` PASS)** kèm đo runtime `StatisticalLoggingSessionEventListener` (`staff-conversion` `1–2`, `lead-classification` `1`, `me/contracts` `1–4` tùy nhánh, `progress` `7` hoặc `2` khi `404`, `403` = `0` session); **Turn B (`20/20` PASS)** kiểm cờ tắt P11/P12/P15 (`401/403` trước `503`); GET-only không fixture/cleanup, **15/15 bảng** khớp baseline (`%TEMP%\mekong-sales-baselines\phase16\live-20261125-094800\`). P16 không chạy lại write E2E P13/P14 (giữ kết quả P14/P15 làm bằng chứng lịch sử).
- *Ghi chú phiên khảo sát:* Nếu tại một phiên làm việc riêng lẻ app `:8082` không được khởi động, điều đó chỉ phản ánh trạng thái tiến trình lúc khảo sát, **không** có nghĩa P15/P16 chưa từng smoke.

### 2. Kiểm thử Frontend `[ĐÃ XÁC MINH]`
- **Lệnh thực tế đã chạy:** `npm run build` cho `customer-portal`, `staff-portal`, `admin-portal` fail với `'tsc' is not recognized...` do **`frontend/node_modules` chưa được cài đặt** (hạn chế môi trường, chưa kết luận lỗi source/build sau cài đặt).

---

## J. Bugs & Technical Debt

| ID | Vấn đề | File / Vị trí liên quan | Bằng chứng | Mức độ | Đề xuất xử lý |
|---|---|---|---|---|---|
| TD-01 | `frontend/node_modules` chưa cài, `sales-service` chưa có `Dockerfile`, Compose gắn `profiles: ["pending"]` | `devops/docker/docker-compose.yml`, `frontend/` | Lỗi `'tsc' is not recognized`; không có `backend/sales-service/Dockerfile` | High | Bổ sung `Dockerfile` cho `sales-service`, cài dependencies FE trước khi test tích hợp |
| TD-02 | Migration legacy `001_identity.sql` & `002_sales.sql` xung đột schema/seed v2 | `Data Mekong-Auto/postgresql/migrations/001_identity.sql`, `002_sales.sql` | `001` thêm `CK_users_department` chặn seed v2; `002` thêm 5 cột vào `sales_contracts` | High | Rà soát/thay thế migration legacy trước khi bật `database-init` Compose |
| TD-03 | `SALES_DB_PASSWORD` từng bị commit lên `origin/feature/backend-sales` | Git history `9084e41`..`e0cd937`, `BAN_GIAO_NGU_CANH...md` | Đã untrack ở `7e2c2bc`; trạng thái xoay mật khẩu DB **chưa xác minh** | Critical | Xác minh và xoay mật khẩu DB PostgreSQL nếu chưa xoay |
| TD-04 | `RegistrationExpense` chỉ hỗ trợ `PREPARING→SUBMITTED`, thiếu thu/chi thực tế, biển số, `SETTLED` | `RegistrationExpenseService.java`, `RegistrationFeesPage.tsx` | Service chặn cập nhật sau `SUBMITTED`; FE hiển thị cột quyết toán | Medium | Chờ `finance-service` hoặc phase mở rộng quy trình tài chính |
| TD-05 | `BankLoanDossier.disbursedAt` chỉ đọc (`insertable=false, updatable=false`), chưa có luồng `DISBURSED` | `BankLoanDossier.java`, `BankLoanDossierService.java` | Khai báo JPA `updatable=false` & chặn chuyển sang `DISBURSED` | Medium | Triển khai đồng bộ khi tích hợp `finance-service` |
| TD-06 | `Lead.leadCode` không tự sinh khi tạo lead qua API | `Lead.java`, `LeadService.java` | Cột `lead_code` `insertable=false`, không có generator | Low | Chốt format mã Lead và bổ sung generator |
| TD-07 | Lệch mã quyền FE (`12` mã) vs DB (`24` mã) và `/staff/sales/*` chưa bọc guard | `frontend/packages/auth/src/permissions.ts`, `sales-routes.tsx` | Đọc trực tiếp 2 file + đếm `permissions` (`24` dòng) trong `mekong_identity` | High | Đồng bộ `permissions.ts` theo `mekong_identity` và bọc `RoleGuard` |
| TD-08 | `pom.xml` chưa đặt `<maven.compiler.release>21</maven.compiler.release>`, máy cài JDK 27 mặc định | `backend/pom.xml` | `java -version` trả `27.0.1.1`; `pom.xml` chỉ có `source/target=21` | Medium | Thêm `maven.compiler.release=21` (khi được duyệt sửa parent pom) và dùng JBR 21 |
| TD-09 | Thiếu `UNIQUE(contract_id)` ở DB cho `registration_expenses` và `bank_loan_dossiers`; thiếu hủy hợp đồng & `UNIQUE` một phần cho `sales_contracts.vin` | `mekong_sales` `pg_constraint` | Truy vấn `pg_constraint` chỉ thấy `UNIQUE(contract_id)` trên `vehicle_handovers` | Medium | Đề xuất SQL migration (cần duyệt riêng) |
| TD-10 | 1 reservation seed (`MR0KB9CD5L5340503`) `PENDING_DEPOSIT` nhưng đã quá hạn | `mekong_sales.vin_reservations` | Ghi nhận trong tài liệu bàn giao; `expiry-job-enabled=false` | Low | Giữ tắt job trên DB seed hoặc làm sạch dữ liệu seed |

---

## K. Tổng hợp tiến độ

| STT | Feature | Đã làm | Chưa làm | Frontend | Backend | Database | Test | Git/PR | Trạng thái | Ưu tiên |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | Nền tảng, Security, Logging | Health, JWT/DevAuth, CORS, Error 6 field, P16 URL ordering & log sanitize | Tích hợp `identity-service` JWK thật, `Dockerfile` | Chưa nối Auth/Guard | Xong (P1, P16) | — | Maven PASS (359) + Smoke Turn B (20/20) | Pushed `7e62079` (`feature/sales-p16-...`) | **Đã đóng & push** | P0 |
| 2 | Customer & Lead & Activity | CRUD Customer, CRUD/Status/Assign Lead, LeadActivity bất biến | Sinh `lead_code` (TD-06), gọi `ai-service` | Mock 100% (`LeadPipelinePage`, `CustomerDetailPage`) | Xong (P2–P4, P8.5a) | Khớp 100% | Maven PASS + Smoke thật | Local `feature/backend-sales` | Backend xong, chờ nối FE | P1 |
| 3 | Test Drive | CRUD/Status/Feedback, chống trùng slot 60p theo VIN & Staff | Endpoint cho khách vãng lai Customer Portal | Mock 100% (Staff & Customer) | Xong (P5, P8.5b) | Khớp 100% | Maven PASS + Smoke thật | Local `feature/backend-sales` | Thiếu endpoint public/customer | P1 |
| 4 | Quotation | Tạo/sửa `DRAFT`, tính giá lăn bánh, submit/approve/reject, mã `BG-YYYY-NNNN` | Hạn mức chiết khấu thật (đang 0%), cột reject | Mock 100% (`QuotePage`) | Xong (P6–P7, P8.5c) | Khớp (thiếu UNIQUE `quotation_code`) | Maven PASS + Smoke thật | Local `feature/backend-sales` | Backend xong, chờ nối FE | P1 |
| 5 | VIN Reservation | Tạo `PENDING_DEPOSIT` (48h), gia hạn, hủy, `DevJdbcVehicleClient` | `PRE_ORDER_INCOMING` tìm xe đang về qua `VehicleClient` | Mock 100% (`VinHoldPage`) | Xong P9a/P10 | Khớp 100% | Maven PASS + Smoke thật | Local `feature/backend-sales` | Cần nối `vehicle-service` thật | P1 |
| 6 | Contract | Tạo `DRAFT` từ reservation, `HDMB-YYYY-NNNN`, đổi `paymentMethodExpected` | Hủy hợp đồng, CRUD `contract_items`, ký `signed_at` | Mock (`ContractPage`, `ContractCreatePage`) | Xong P8′ | Khớp (`vin` UNIQUE toàn bảng) | Maven PASS + Smoke thật | Local `feature/backend-sales` | Backend cơ bản xong | P1 |
| 7 | Finance Confirmation (Cọc & TT) | `confirm-deposit`, `confirm-payment` cho `FINANCE_CASHIER` | Nối `finance-service` webhook/sổ giao dịch, hoàn cọc | Mock (`DepositPage`) | Xong P14 (tạm) | Khớp 100% | Maven PASS (306) + Smoke + Race thật | Merged `8abb9a6` | Chờ `finance-service` & nối FE | P1 |
| 8 | Registration Expense | Tạo/sửa ước tính, `PREPARING→SUBMITTED`, mã `DKH-YYYY-NNNN` | Thu/chi thực tế, biển số, `SETTLED` (Finance) | Mock (`RegistrationFeesPage`) | Đóng P11 | Khớp (thiếu UNIQUE `contract_id`) | Maven PASS + Smoke thật | Local `feature/backend-sales` | Đóng phạm vi Sales | P2 |
| 9 | Bank Loan Dossier | Tạo/sửa/submit/review/approve/reject/cancel | Giải ngân `DISBURSED`/`disbursed_at` (Finance) | Mock (`FinancingPage`) | Đóng P12 | Khớp (thiếu UNIQUE `contract_id`) | Maven PASS + Smoke + Race thật | Local `feature/backend-sales` | Đóng phạm vi Sales | P2 |
| 10 | Vehicle Handover | Tạo/sửa `DRAFT`, cổng `FULLY_PAID` + `PDI PASSED`, `complete` → `CONVERTED_CONTRACT` | Hủy biên bản, lịch hẹn/người nhận/địa điểm | Mock (`SalesWorkflowPage`) | Đóng P13 | Khớp (`trg_enforce_handover_gate`) | Maven PASS + Smoke + Race thật | Merged `4e995b0` | Đóng phạm vi P13 | P1 |
| 11 | Analytics & Customer Progress | `staff-conversion`, `lead-classification`, `/me/contracts`, `/progress` | Màn hình Customer Portal, nối FE Dashboard, tải lớn/concurrent snapshot | Mock (`SalesDashboardPage`), Customer chưa có | Đóng P15 (`b146092`) | Khớp (đọc bảng hiện có) | Maven PASS (342/359) + Smoke thật + Đo statement Turn A | Pushed `b146092` (`feature/sales-p15-...`) | **Đã đóng & push** | P1 |
| 12 | Promotions | Chưa có code | Toàn bộ CRUD & áp dụng khuyến mãi | Chưa có | Chưa có | Bảng `promotions` đã có (`1` row) | — | — | Chưa bắt đầu | P3 |

---

## L. Proposed Roadmap (Backlog ưu tiên sau P16, tách nhỏ độc lập)

| Feature | Đã có | Thiếu | Tác động | Phạm vi chủ sở hữu | Phụ thuộc | Tiêu chí nghiệm thu | Ưu tiên |
|---|---|---|---|---|---|---|---|
| **1. Nối FE vào API hiện có** | 14 trang Staff Sales & Customer Portal UI mock; API P1–P16 đã sẵn sàng. | `salesHttp` client (`:8082`), unwrap `{data,meta}` & lỗi 6 field, bọc `RoleGuard` & đồng bộ `permissions.ts`, nối từng đợt nhỏ (CRM → Deal flow → Contract/Handover/Progress → Finance-linked/Analytics). | Mở khóa giao diện thật cho người dùng cuối & Staff. | Frontend (`frontend/apps/*`, `@mekong/api-client`, `@mekong/auth`) — cần giao phạm vi riêng. | Cài `frontend/node_modules`, cấu hình CORS/Vite proxy (`5174` ↔ `8082`). | `npm run build` pass; luồng Staff/Customer lưu/đọc thật trên PostgreSQL 17. | **P1** |
| **2. Hủy hợp đồng & Hoàn tiền** | Enum `CANCELLED`, P14 `confirm-deposit`/`confirm-payment`, P9a/P10 hủy reservation. | **[Khoảng trống]** Chưa có API hủy hợp đồng; DB có `UNIQUE(vin)` toàn bảng. **[Đề xuất]** API hủy `DRAFT` + partial unique index `sales_contracts.vin` (`WHERE contract_status <> 'CANCELLED'`, cần đánh giá và duyệt SQL riêng); phối hợp hoàn cọc khi hủy `LOCKED`. | Tránh khóa chết VIN khi tạo nhầm hợp đồng hoặc hủy sau cọc. | `backend/sales-service` + SQL migration duyệt riêng + `finance-service`. | **[Quyết định còn mở]** Chốt quy trình hoàn cọc, điều kiện hủy sau cọc và duyệt SQL partial unique index. | Hủy `DRAFT` giải phóng VIN; hủy sau cọc không lệch tiền Finance. | **P1** |
| **3. Liên kết Customer Identity** | `Customer.userId` (`UNIQUE`), P15 `/me/contracts*` đọc theo `user_id` (seed `1201`/`1202`). | **[Khoảng trống]** `Customer.userId` `insertable=false/updatable=false`, chưa có API gắn `user_id`. **[Đề xuất]** Luồng liên kết an toàn có kiểm soát. | Khách hàng mới ngoài 2 seed dùng được Customer Portal. | `backend/sales-service` + `identity-service` (SV01). | **[Quyết định còn mở]** Chưa chốt cơ chế xác minh, actor, endpoint hay mã lỗi (không coi `409` hay xác minh SĐT/email là đủ chống chiếm hồ sơ). | Khách mới liên kết an toàn; không chiếm được hồ sơ đã có chủ. | **P1** |
| **4. Tái lập môi trường & Kiểm thử** | `03_sales.sql` v2, 359 Maven test, script baseline/cleanup ngoài repo. | **[Khoảng trống]** `001..003` legacy xung đột v2, thiếu `Dockerfile`, `maven.compiler.release=21`, `node_modules` chưa cài, chưa test tải lớn P15. | Đảm bảo cả nhóm chạy Compose sạch và build đồng nhất JDK 21. | DevOps (SV10) + chủ schema + `backend/pom.xml` (khi được duyệt). | Chốt giữ v2 làm chuẩn `database-init`. | `docker compose up` init DB sạch khớp `ddl-auto=validate`; FE/BE build sạch. | **P1** |
| **5. Hợp đồng / `items` / Ký (`signed_at`)** | Tạo `Contract` `DRAFT` từ `reservationId`, đọc `sales_contract_items`. | **[Khoảng trống]** Chưa ghi `sales_contract_items`, chưa có API gán `signed_at`. **[Đề xuất]** Ghi snapshot `items` từ báo giá và endpoint ghi `signed_at` (mọi công thức, endpoint và policy idempotency là đề xuất chờ đặc tả). | Đủ chi tiết hạng mục hợp đồng và mốc ký pháp lý. | `backend/sales-service`. | **[Quyết định còn mở]** Chốt công thức tách dòng, policy idempotency và quy tắc `signed_at` với bàn giao/thanh toán. | Tạo hợp đồng sinh đủ `items`; ký cập nhật `signed_at` UTC theo đặc tả. | **P2** |
| **6. AI Lead Scoring & `leadCode` & `WON`** | `LeadService`, `LeadActivityService`, `ai-service` (`POST /api/ai/lead-score` + `.joblib`). | **[Khoảng trống]** `leadCode` luôn null (TD-06), `WON` chưa tự chuyển, Lead mới hardcode `0.00/COLD`. **[Đề xuất]** `LeadCodeGenerator`, tự chuyển `WON`, `AiScoringClient` gọi `:8000` ngoài transaction. | Tự động hóa mã Lead và điểm AI. | `backend/sales-service` + `ai-service` (SV09). | **[Quyết định còn mở]** Chưa chốt mốc chuyển `WON` (phải xét nhiều contract, hủy & lock graph — không tự kết luận thêm khóa lead cuối là không chu trình); chưa chốt trigger/timeout/fallback AI (phân biệt lead mới vs chấm lại lead có điểm, không mặc định ghi đè điểm cũ bằng `0/COLD` khi lỗi). | Tạo lead sinh `leadCode`; AI và `WON` chạy đúng đặc tả đã chốt. | **P2** |
| **7. Incoming Vehicles (`PRE_ORDER_INCOMING`)** | `VinHoldType.PRE_ORDER_INCOMING` & giữ VIN `INCOMING` nếu biết sẵn VIN. | **[Khoảng trống]** `VehicleClient` thiếu API tìm xe đang về/ETA. **[Đề xuất]** Mở rộng `VehicleClient` (các endpoint `/incoming` và trường `eta` là đề xuất, chưa phải cam kết của `vehicle-service`). | Cho phép giữ chỗ xe đang về khi hết xe sẵn trong kho. | `backend/sales-service` + `vehicle-service` (SV03). | **[Quyết định còn mở]** SV03 chốt API `/incoming`, nguồn `eta` và định nghĩa "hết kho". | Hết kho tìm được xe `INCOMING` kèm ETA và tạo hold thành công. | **P2** |
| **8. Tích hợp `Identity` / `Vehicle` / `Finance`** | `JwtAuthoritiesConverter`, `VehicleClient`, `FinanceConfirmationService` (P14). | Nối JWK Set thật từ `identity-service`, HTTP client `vehicle-service`, webhook/adapter `finance-service` + `DISBURSED` (TD-05) + `SETTLED` (TD-04). | Thay thế hoàn toàn cơ chế `dev` tạm (`DevAuth`, `DevJdbc`, Cashier tạm). | Liên service: SV01, SV03, chủ `finance-service`, `sales-service`. | Các service skeleton được triển khai. | Tắt `dev-auth-enabled` & `dev-jdbc-enabled` vẫn chạy E2E qua gateway/service thật. | **P2** |
| **9. Mở rộng `Promotions` & `VIN 360`** | Bảng `promotions` (1 seed row), mock `Vin360Page.tsx`. | CRUD/áp dụng `promotions`, API tổng hợp `VIN 360` đa service (`Vehicle` + `Sales` + `Workshop`). | Phục vụ khuyến mãi và tra cứu lịch sử VIN toàn vòng đời. | `backend/sales-service` + `vehicle-service` + `workshop-service`. | Chốt nghiệp vụ khuyến mãi và đầu mối API VIN 360. | Tạo/áp dụng promotion vào báo giá/hợp đồng; VIN 360 trả dữ liệu liên service. | **P3** |

---

## M. Recommended Next Action

- **Đề xuất chính (P17 Bước A):** Đối chiếu và lập kế hoạch nối **FE `Customer – Lead – Activity`** (`salesHttp` trong `@mekong/api-client`, `RoleGuard`, `CustomerDetailPage`, `LeadPipelinePage` + `LeadActivity`). *Lưu ý:* Cần giao rõ phạm vi sửa `frontend/` và các package dùng chung trước khi bắt đầu code.
- **Lựa chọn backend-only (nếu chưa giao phạm vi FE):** Đặc tả ghi snapshot `sales_contract_items` khi tạo hợp đồng và luồng ghi nhận `signed_at`. *(Chỉ chọn một hướng khi bắt đầu P17, không triển khai song song cả hai.)*

---

## N. Unknowns & Blockers

1. **Thông tin chưa xác minh:**
   - Trạng thái xoay `SALES_DB_PASSWORD` (từng lộ trên `origin/feature/backend-sales` trước `7e2c2bc`).
   - Trạng thái các PR đang mở/đã đóng trên GitHub UI và các nhánh thành viên ngoài single-branch fetch.
   - Kết quả `npm run build` / `vitest` của Frontend sau khi cài đặt `frontend/node_modules`.
   - Hiệu năng chịu tải lớn và concurrent snapshot thực tế cho P15 trên dữ liệu quy mô lớn hơn seed.
2. **Tài liệu & quyết định nghiệp vụ còn mở:**
   - Đặc tả `PRE_ORDER_INCOMING` (định nghĩa hết kho, gắn VIN trước/sau, nguồn ETA).
   - Hạn mức chiết khấu thực tế theo vai trò (hiện mặc định `0%`), định dạng sinh `lead_code` (TD-06), mốc tự chuyển `LeadStatus.WON`.
   - Quy trình hoàn cọc, hủy reservation `LOCKED`, hủy hợp đồng và giải phóng VIN (`UNIQUE(vin)`).
   - Quyền xem AI Analytics của `SYSTEM_ADMIN` (tài liệu mâu thuẫn; P15 mặc định giữ `403`).
   - API công khai/khách hàng cho `TestDrive` trên Customer Portal, dọn migration legacy `001..003` và tạo `Dockerfile` `sales-service`.
