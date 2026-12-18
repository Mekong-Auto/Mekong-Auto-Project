# AUDIT & HANDOVER REPORT — MEKONG AUTO SALES MODULE

**Ngày lập báo cáo:** 12/12/2026  
**Workspace:** `d:\HKDN\hỗ trợ fix`  
**Branch hiện tại:** `feature/sales-lead-contact-delivery` (`HEAD` = `09c4ebc6a4cce22a12ac594b1c6978d6aefb465e`)  
**Phạm vi:** Chỉ khảo sát, kiểm tra và báo cáo. Không sửa source code, không thay đổi schema/dữ liệu.

---

## A. Executive Summary

1. **Hiện trạng tổng thể Sales Backend (`backend/sales-service`):**
   - Module `sales-service` đã phát triển vượt xa giai đoạn skeleton, đạt mức hoàn thiện rất cao về **Core Domain & API**: **19 Controllers (78 endpoints)**, **13 JPA Entities** khớp 100% với **13 bảng PostgreSQL** (`ddl-auto=validate`), **16 `@Service`**, **8 `@Component`**, **75 file test** (~426 `@Test`/`@ParameterizedTest` methods; mốc gần nhất ghi nhận **564/564 test cases PASS** trên JDK 21).
   - Toàn bộ nghiệp vụ cốt lõi từ **Lead → Customer → Test Drive → Promotion → Quotation → VIN Reservation → Contract → Registration Expense → Bank Loan Dossier → Vehicle Handover → Finance Confirmation (cổng tạm P14) → Analytics & Customer Progress** đã có API, validation, phân quyền (`@PreAuthorize` + URL security), transaction/lock và feature flags.

2. **Hiện trạng Sales Frontend (`frontend/apps/staff-portal` & `customer-portal`):**
   - `staff-portal` đã chuyển phần lớn sang gọi **API thật** (`leads`, `customers`, `quotations`, `test-drives`, `sales-analytics`, `vehicle-catalog`), nhưng vẫn còn một số màn hình/luồng dùng mock/demo hoặc chưa nối đủ (ví dụ `VinHoldsPage.tsx`, phần hợp đồng/bàn giao/thu chi hộ/vay ngân hàng, hoặc `customer-portal` vẫn tách rời/chưa nối `/api/v1/sales/me/contracts`).
   - Lưu ý: `frontend/packages/auth/src/permissions.ts` có danh sách mã quyền FE cũ lệch với 24 mã permission trong `01_identity.sql`.

3. **Các vấn đề & Blocker quan trọng nhất cần biết ngay:**
   - **Môi trường local hiện tại:** Docker daemon chưa chạy (`npipe:////./pipe/dockerDesktopLinuxEngine` không kết nối được) nên chưa thể kiểm tra live container/DB thật trong phiên khảo sát này. Java mặc định trên `PATH` là **JDK 27.0.1.1** trong khi dự án cấu hình **Java 21**.
   - **Tích hợp liên phân hệ còn thiếu/tạm thời:**
     - `vehicle-service` (`:8083`) và `finance-service` (`:8086`) vẫn đang ở trạng thái skeleton (`profiles: ["pending"]` trong Docker Compose). Sales đang dùng `DevJdbcVehicleClient` (đọc read-only thẳng DB `mekong_vehicle` ở profile `dev`) và `StubFinanceClient` + cổng tạm P14 (`FINANCE_CASHIER` gọi trực tiếp vào Sales).
     - `ai-service` (`:8000`) mới hỗ trợ `model_id` `1..3`, trong khi catalog SQL mới (`02_vehicle.sql`) có `1..8` (model `4..8` trả `UNSUPPORTED_INPUT` không gọi HTTP).
   - **Git & Bàn giao:** Branch `feature/sales-lead-contact-delivery` đang **ahead 1** so với `origin/feature/sales-lead-contact-delivery` và **ahead 18** so với `origin/develop`. Chưa merge vào `develop`.

---

## B. Project Architecture

### 1. Cấu trúc thư mục Repository
- `backend/`: Maven multi-module reactor (`com.mekong:mekong-auto-parent:1.0.0-SNAPSHOT`), gồm 8 modules:
  - `common-library`
  - `api-gateway` (`:8080`)
  - `identity-service` (`:8081`, DB `mekong_identity`)
  - `sales-service` (`:8082`, DB `mekong_sales`)
  - `vehicle-service` (`:8083`, DB `mekong_vehicle`, skeleton)
  - `workshop-service` (`:8084`, DB `mekong_workshop`)
  - `parts-service` (`:8085`, DB `mekong_parts`)
  - `finance-service` (`:8086`, DB `mekong_finance`, skeleton)
- `frontend/`: npm workspace gồm `apps/` (`customer-portal`, `staff-portal`, `admin-portal`, `mobile-app`) và `packages/` (`api-client`, `assets`, `auth`, `config`, `test-utils`, `types`, `ui`, `validation`).
- `ai-service/`: Python, FastAPI, scikit-learn `1.7.2` (`:8000`).
- `Data Mekong-Auto/postgresql/`: Schema PostgreSQL, migrations (`002`, `019`–`026`) và `upgrades/` (script nâng cấp v1→v2, backfill Docker).
- `devops/docker/`: `docker-compose.yml`, `docker-compose.server.yml`, `database-init.sh`.
- `mobile-app/`, `docs/`, `postman/`, `qa-reports/`.

### 2. Công nghệ & Phiên bản
| Thành phần | Cấu hình dự án | Môi trường máy local đo được |
|---|---|---|
| **Java** | `21` (`pom.xml`) | `27.0.1.1` trên `PATH` *(cần dùng JDK 21 khi chạy/build)* |
| **Spring Boot / Cloud** | `3.5.16` / `2024.0.0` | - |
| **Maven** | Reactor `pom.xml` | `3.9.10` |
| **PostgreSQL** | `postgres:17-alpine` | Container `mekong-postgres-17` (chưa chạy lúc khảo sát) |
| **Node.js** | Frontend workspace | `v20.18.0` |
| **Hạ tầng khác** | Redis 7, MinIO, Mockoon OEM (`:3001`), Adminer (`:8087`), Caddy (`:80/:443` server) | - |

### 3. API Gateway & Authentication/Authorization
- **API Gateway (`:8080`):** Định tuyến `/api/v1/sales/**` → `sales-service:8082`, `/api/v1/auth/**` → `identity-service:8081`, `/api/v1/vehicles/**` → `vehicle-service:8083`, `/api/ai/**` → `ai-service:8000`, v.v.
- **Authentication:**
  - Production/Chuẩn: OAuth2 Resource Server JWT (RS256 qua JWKS từ `identity-service`). `NimbusJwtDecoder` kiểm tra `sub` (UUID hợp lệ), `exp`, `aud`, `iss`, đọc claim `roles`.
  - Dev-only: `DevAuthenticationFilter` (khi `sales.security.dev-auth-enabled=true`, profile `dev`, bind loopback `127.0.0.1`/`::1`) dùng header `X-Dev-User-Id` và `X-Dev-Role`.
- **Authorization:** Stateless REST, kết hợp URL-level trong `SecurityConfig` và `@PreAuthorize` trên từng method. Các role hợp lệ trong Sales: `CAR_SALES_STAFF`, `SALES_MANAGER`, `GENERAL_MANAGER`, `FINANCE_CASHIER`, `SYSTEM_ADMIN`, `CUSTOMER`.
- **Phạm vi của Sales:** Quản lý toàn bộ quy trình bán hàng từ Lead, Customer, Test Drive, Promotion, Quotation, VIN Reservation, Contract, Registration Expense, Bank Loan Dossier, Vehicle Handover đến Sales Analytics & Customer Progress. Không quản lý kho xe/PDI (`vehicle-service`), sổ cái kế toán (`finance-service`), sửa chữa (`workshop-service`) hay phụ tùng (`parts-service`).

---

## C. Git Status

- **Branch hiện tại:** `feature/sales-lead-contact-delivery`
- **Commit HEAD:** `09c4ebc6a4cce22a12ac594b1c6978d6aefb465e` (`fix(sales): deliver database updates through Docker containers`, `2026-12-12 02:08:29 +0700`)
- **Working tree:** Sạch đối với tracked files; có 1 file untracked: `Prompt kiem tra tien do.md`.
- **So sánh Ahead / Behind:**
  - So với `origin/feature/sales-lead-contact-delivery` (`d2bf361`): **ahead 1, behind 0**.
  - So với `origin/develop` (`b99609f`): **ahead 18, behind 0**.

| Branch | Commit mới nhất | Behind / Ahead vs `origin/develop` | Đã trong `origin/develop`? | Đã trong `HEAD`? |
|---|---|---|---|---|
| `feature/sales-lead-contact-delivery` (local) | `09c4ebc` | 0 / 18 | Chưa | Đang là HEAD |
| `origin/feature/sales-lead-contact-delivery` | `d2bf361` | 0 / 17 | Chưa | Có |
| `feature/sales-p26-test-drive-manager-support` (local) | `53240d0` | 0 / 16 | Chưa | Có |
| `origin/feature/giao-dien-bao-gia` | `4d0e3ab` | 45 / 13 | Chưa | Có |
| `origin/feature/test-drive` | `411d1cc` | 45 / 8 | Chưa | Có |
| `feature/sales-ai-lead-scoring` | `0cde274` | 56 / 0 | Rồi | Có |
| `feature/sales-legacy-v1-upgrade` | `cb85e1c` | 58 / 0 | Rồi | Có |
| `integration/sales-lead-customer` | `9bc9757` | 60 / 0 | Rồi | Có |

- **Nguy cơ Merge Conflict:** Kiểm tra bằng `git merge-tree --write-tree` (read-only) cho thấy **không có conflict 3-way** giữa các nhánh Sales với `origin/develop` và `HEAD`. Tuy nhiên, `origin/feature/test-drive` và `origin/feature/giao-dien-bao-gia` cùng sửa **14 file FE** (đã được merge vào `53240d0` và nằm trong `HEAD`), cần lưu ý tránh regression nếu có chỉnh sửa song song trên các nhánh cũ.
- **Giới hạn:** Không truy cập GitHub UI nên không xác minh được trạng thái PR/Review trên GitHub.

---

## D. Business Requirements

### 1. Actors & Roles
- `CAR_SALES_STAFF`: Tạo/xem/sửa Lead & Customer thuộc sở hữu; ghi nhận chăm sóc, đặt lịch lái thử + upload ảnh GPLX; lập/submit báo giá; tạo/hủy giữ VIN; lập/sửa/ký hợp đồng, lập biên bản bàn giao; xem thu chi hộ & hồ sơ vay; xem khuyến mãi.
- `SALES_MANAGER`: Toàn quyền quản lý Sales theo scope; phân công/tái phân công Lead và lịch lái thử (P26); quản lý `promotions`; duyệt/từ chối báo giá (`approved_by_manager_id <> sales_staff_id`); gia hạn/hủy giữ VIN; xem analytics.
- `GENERAL_MANAGER`: Chỉ đọc (`GET`) toàn bộ dữ liệu Sales và analytics.
- `FINANCE_CASHIER`: Đọc Customers, Reservations, Contracts, Handovers, Registration Expenses, Bank Loan Dossiers; **role duy nhất** xác nhận cọc giữ VIN và xác nhận thanh toán hợp đồng (P14).
- `CUSTOMER`: Xem tiến độ hợp đồng cá nhân (`/api/v1/sales/me/contracts*`) và biên bản bàn giao thuộc sở hữu.

### 2. Vòng đời đối tượng & Business Rules chính
- **Lead:** `NEW` → `CONTACTED` → `TEST_DRIVEN` → `NEGOTIATING` → `WON` / `LOST`. Mã `LEAD-YYYY-NNNN`. Không cho PATCH `WON` thủ công (chỉ lên `WON` khi ký hợp đồng). Tạo Lead gọi AI Scoring ngoài transaction; AI lỗi vẫn tạo Lead với `aiScoringStatus` rõ ràng.
- **Test Drive:** `SCHEDULED` → `COMPLETED` / `CANCELLED`. Chống trùng lịch theo VIN và theo Sales Staff; hỗ trợ `customer_id` NULL; upload ảnh GPLX riêng tư có feature gate.
- **Promotion & Quotation:** Promotion (`DRAFT`/`ACTIVE`/`PAUSED`/`EXPIRED`, không cộng chồng). Quotation (`DRAFT` → `PENDING` → `APPROVED`/`REJECTED`), lưu snapshot khuyến mãi (P24), tính tiền `BigDecimal` (`HALF_UP`, scale 2).
- **VIN Reservation:** `PENDING_DEPOSIT` → `LOCKED` (Finance xác nhận cọc) → `CONVERTED_CONTRACT` (chỉ khi **hoàn tất bàn giao** P13), hoặc `EXPIRED` / `CANCELLED`.
- **Contract & Handover:** Contract (`DRAFT` → `DEPOSITED` / `DISBURSED` → `FULLY_PAID` / `CANCELLED`). Handover (`DRAFT` → `COMPLETED`) bị chặn bởi cổng P13 + trigger DB: phải `FULLY_PAID`, `paid_amount >= total_price`, `pdi_passed_snapshot = TRUE` và khớp VIN.

---

## E. Frontend Audit

*Ghi chú: Đánh giá dựa trên cấu trúc file trong `frontend/apps/staff-portal/src/pages/sales/`, `features/sales/` và `customer-portal/src/pages/`.*

| STT | Portal | Màn hình | Route | File | API | Mock/Real | Trạng thái | Việc còn thiếu |
|---|---|---|---|---|---|---|---|---|
| 1 | Staff | Quản lý Lead | `/sales/leads` | `LeadsPage.tsx`, `LeadManagementPage.tsx`, `LeadCreateDialog.tsx` | `/api/v1/sales/leads*` | Real (có `demo-leads.ts` dự phòng) | Đã nối API thật | Kiểm tra E2E với JWT thật |
| 2 | Staff | Chuyển đổi Lead → Customer | Modal/Panel | `LeadCustomerConversionDialog.tsx`, `LeadAssignmentHistory.tsx` | `/leads/{id}/convert-to-customer`, `/assignments` | Real | Đã nối API thật | Kiểm tra edge cases |
| 3 | Staff | Danh sách & Hồ sơ Khách hàng | `/sales/customers` | `CustomersPage.tsx`, `CustomerProfilePage.tsx` | `/api/v1/sales/customers*` | Real (có `demo-customers.ts`) | Đã nối API thật | Kiểm tra E2E |
| 4 | Staff | Lịch lái thử & Dashboard Manager | `/sales/test-drives` | `TestDrivesPage.tsx`, `TestDriveManagerDashboard.tsx` | `/api/v1/sales/test-drives*` | Real | Đã nối API thật (P26 đang bổ sung phân công lại) | Upload ảnh GPLX phụ thuộc cờ `license-image-storage-enabled` |
| 5 | Staff | Báo giá & Tạo báo giá | `/sales/quotes` | `QuotesPage.tsx`, `CreateQuotePage.tsx` | `/api/v1/sales/quotations*`, `/vehicle-catalog/*` | Real | Đã nối API thật | Tích hợp áp dụng/gỡ Promotion P24 đầy đủ trên UI |
| 6 | Staff | Giữ VIN (VIN Holds) | `/sales/vin-holds` | `VinHoldsPage.tsx` | `/api/v1/sales/vin-reservations*` | Chưa xác minh nối đủ | Có giao diện | Cần kiểm tra nối API thật & luồng xác nhận cọc Finance |
| 7 | Staff | Báo cáo Sales | `/sales/reports` | `SalesReportPage.tsx`, `SalesReportRoute.tsx` | `/api/v1/sales/analytics/*` | Real | Đã nối API thật | Kiểm tra dữ liệu thực tế trên DB |
| 8 | Staff | Hợp đồng, Thu chi hộ, Vay NH, Bàn giao | Chưa có page riêng | Chưa thấy page riêng trong `pages/sales/` | `/contracts*`, `/registration-expenses*`, `/bank-loan-dossiers*`, `/vehicle-handovers*` | Chưa có UI | Chưa triển khai UI | Cần xây dựng UI cho Contract, Registration, Loan, Handover |
| 9 | Customer | Danh mục xe & Đặt lái thử | `/vehicles`, `/test-drive` | `VehicleCatalogPage.tsx`, `TestDrivePage.tsx` | Chưa nối Sales BE | Mock/Tách rời | Có giao diện | Nối API thật khi `vehicle-service` sẵn sàng |
| 10 | Customer | Tiến độ hợp đồng của tôi | Chưa có page | - | `/api/v1/sales/me/contracts*` | Chưa có UI | Backend đã sẵn sàng (P15) | Xây dựng màn hình Customer Progress |
| 11 | Admin | Quản trị Sales | - | `.gitkeep` | - | Chưa có | Trống | Chưa có màn hình |

---

## F. Backend Audit

| STT | Feature | API | Controller | Service | Entity | Repository | Database | Test | Trạng thái | Việc còn thiếu |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | Health Check | `GET /health` | `HealthController` | `HealthService` | - | - | - | Có | Hoàn thành | - |
| 2 | Lead & Activities | `POST/GET/PATCH /leads*`, `/activities`, `/assignment`, `/convert-to-customer` | `LeadController`, `LeadActivityController` | `LeadService`, `LeadActivityService` | `Lead`, `LeadActivity`, `LeadAssignment` | `LeadRepository`, `LeadActivityRepository`, `LeadAssignmentRepository` | `leads`, `lead_activities`, `lead_assignments` | Unit + Integration | Hoàn thành | Retrain AI 8 model (hiện 1–3) |
| 3 | Customer | `POST/GET/PATCH /customers*`, `/resolve` | `CustomerController` | `CustomerService` | `Customer` | `CustomerRepository` | `customers` | Unit + Integration | Hoàn thành | - |
| 4 | Test Drive & GPLX | `POST/GET/PATCH /test-drives*`, `/license-images*` | `TestDriveController`, `TestDrive*LicenseImageController` | `TestDriveService`, `TestDriveLicenseImageService` | `TestDriveAppointment` | `TestDriveRepository`, `TestDriveLockRepository` | `test_drive_appointments` | Unit + Integration + WebMvc | Hoàn thành (cần cờ storage cho GPLX) | Nghiệm thu MinIO/HTTPS thật |
| 5 | Promotion | `GET/POST/PATCH /promotions*`, `/activate`, `/pause` | `PromotionController` | `PromotionService` | `Promotion` | `PromotionRepository` | `promotions` | Unit + Integration | Hoàn thành | - |
| 6 | Quotation | `POST/GET/PATCH /quotations*`, `/submit`, `/approve`, `/reject`, `/apply-promotion`, `/remove-promotion` | `QuotationController`, `QuotationPromotionController` | `QuotationService` | `SalesQuotation` | `QuotationRepository` | `sales_quotations` | Unit + Integration | Hoàn thành | - |
| 7 | Vehicle Catalog (Dev) | `GET /vehicle-catalog/models*` | `VehicleCatalogController` | `DevJdbcVehicleClient` | - | - | `mekong_vehicle` (read-only) | Unit | Tạm (dev-only) | Thay bằng HTTP `vehicle-service` |
| 8 | VIN Reservation | `POST/GET /vin-reservations*`, `/extend`, `/cancel` | `VinReservationController` | `VinReservationService`, `VinReservationExpiryJob` | `VinReservation` | `VinReservationRepository`, `VinReservationLockRepository`, `VinReservationExpiryRepository` | `vin_reservations` | Unit + Integration | Hoàn thành | Thay check VIN sang `vehicle-service` HTTP |
| 9 | Sales Contract | `POST/GET/PATCH /contracts*`, `/sign` | `ContractController` | `ContractService` | `SalesContract`, `SalesContractItem` | `ContractRepository`, `ContractItemRepository` | `sales_contracts`, `sales_contract_items` | Unit + WebMvc + Security | Hoàn thành | - |
| 10 | Registration Expense | `GET/POST/PATCH /registration-expenses*` | `RegistrationExpenseController` | `RegistrationExpenseService` | `RegistrationExpense` | `RegistrationExpenseRepository` | `registration_expenses` | Unit + WebMvc | Hoàn thành | Tích hợp thực thu/chi từ Finance |
| 11 | Bank Loan Dossier | `GET/POST/PATCH /bank-loan-dossiers*` | `BankLoanDossierController` | `BankLoanDossierService` | `BankLoanDossier` | `BankLoanDossierRepository` | `bank_loan_dossiers` | Unit + WebMvc | Hoàn thành | Tích hợp giải ngân từ Finance |
| 12 | Vehicle Handover | `GET/POST/PATCH /vehicle-handovers*`, `/complete` | `VehicleHandoverController` | `VehicleHandoverService` | `VehicleHandover` | `VehicleHandoverRepository` | `vehicle_handovers` | Unit + WebMvc | Hoàn thành | Tích hợp PDI thật từ `vehicle-service` |
| 13 | Finance Confirmation | `POST /vin-reservations/{id}/confirm-deposit`, `/contracts/{id}/confirm-payment` | `FinanceConfirmationController` | `FinanceConfirmationService` | `VinReservation`, `SalesContract` | `FinanceConfirmationLockRepository` | `vin_reservations`, `sales_contracts` | Unit + WebMvc | Hoàn thành (cổng tạm P14) | Thay bằng `finance-service` thật |
| 14 | Analytics & Customer Progress | `GET /analytics/*`, `GET /me/contracts*` | `SalesAnalyticsController`, `CustomerProgressController` | `SalesAnalyticsService`, `CustomerProgressService` | - | `SalesAnalyticsRepository` | Views/Tables Sales | Unit + WebMvc | Hoàn thành | - |

---

## G. Database Audit

*Cơ sở dữ liệu `mekong_sales` (PostgreSQL 17, `ddl-auto=validate`). Ghi chú: Docker daemon chưa chạy lúc khảo sát nên số lượng bản ghi lấy từ tài liệu bàn giao `LEAD_CONTACT_DELIVERY.md` & `AGENTS.md`.*

| STT | Table | Entity | Schema Compatibility | Record Count (Seed/Docs) | Vấn đề | Ghi chú |
|---|---|---|---|---|---|---|
| 1 | `customers` | `Customer` | Khớp 100% | 400 | `user_id` read-only ở Entity | Đã có `sales_staff_id` (024) |
| 2 | `leads` | `Lead` | Khớp 100% | 1.000 | 600 lead chưa có nguồn giữ `contact_*` NULL | Đã có cột 020, 022, 023, 025 |
| 3 | `lead_assignments` | `LeadAssignment` | Khớp 100% | - | Không | - |
| 4 | `lead_activities` | `LeadActivity` | Khớp 100% | - | Không | `activity_id`→`id` |
| 5 | `test_drive_appointments` | `TestDriveAppointment` | Khớp 100% | - | Cần migration `026` cho WMI `MHF` | `customer_id` cho phép NULL (021) |
| 6 | `promotions` | `Promotion` | Khớp 100% | - | Không | `terms` JSONB |
| 7 | `sales_quotations` | `SalesQuotation` | Khớp 100% | - | Không | Có 5 cột promotion snapshot (019) |
| 8 | `vin_reservations` | `VinReservation` | Khớp 100% | - | Cần migration `026` cho WMI `MHF` | Partial unique index active VIN |
| 9 | `sales_contracts` | `SalesContract` | Khớp 100% | 200 | Cần migration `026` cho WMI `MHF` | - |
| 10 | `sales_contract_items` | `SalesContractItem` | Khớp 100% | - | Không | - |
| 11 | `registration_expenses` | `RegistrationExpense` | Khớp 100% | - | Các cột thực thu/chi/biển số read-only ở Sales | `refund_or_supplement_amount` GENERATED |
| 12 | `bank_loan_dossiers` | `BankLoanDossier` | Khớp 100% | - | `disbursed_at` read-only ở Entity | - |
| 13 | `vehicle_handovers` | `VehicleHandover` | Khớp 100% | 150 | Cần migration `026` cho WMI `MHF` | Có trigger `trg_enforce_handover_gate` |

---

## H. Integration Audit

| Service | Nghiệp vụ tích hợp | API / Cơ chế | Trạng thái | Dependency | Blocker |
|---|---|---|---|---|---|
| **Identity (`:8081`)** | Xác thực JWT (JWKS) & lấy danh sách active sales staff | `/.well-known/jwks.json`, `GET /api/v1/auth/internal/sales-staff` | Đã code client | `identity-service` | Chưa chạy E2E JWT thật trên Compose |
| **Vehicle (`:8083`)** | Kiểm tra VIN, PDI, danh mục xe | Tạm dùng `DevJdbcVehicleClient` đọc thẳng `mekong_vehicle` | Tạm (dev-only) | `vehicle-service` | `vehicle-service` còn skeleton (`pending`) |
| **Finance (`:8086`)** | Xác nhận cọc, thanh toán, thu chi hộ, giải ngân | `StubFinanceClient` + cổng tạm P14 (`FinanceConfirmationController`) | Tạm (P14) | `finance-service` | `finance-service` còn skeleton (`pending`) |
| **AI Service (`:8000`)** | Chấm điểm Lead khi tạo mới | `POST /api/ai/lead-score` | Đã tích hợp | `ai-service` | AI mới hỗ trợ model `1..3` (catalog có `1..8`) |
| **MinIO (`:9000`)** | Lưu ảnh GPLX lái thử | `MinioLicenseImageStorage` | Đã code, tắt mặc định | `minio` | `license-image-storage-enabled=false` |
| **Workshop / Parts** | Chia sẻ vòng đời theo VIN | Không gọi HTTP trực tiếp | Độc lập | - | Không có blocker |

---

## I. Testing Report

- **Kiểm tra thực tế trong phiên khảo sát (12/12/2026):**
  - `mvn -B -pl sales-service -am test-compile` (tại `backend/`): **BUILD SUCCESS** (5.211s).
  - `npm run type-check --workspace=@mekong/staff-portal` (tại `frontend/`): Đã khởi chạy `tsc --noEmit` (chưa ghi nhận lỗi tại thời điểm tổng hợp).
  - `docker ps`: **FAIL** — Docker Desktop daemon chưa chạy nên không kiểm tra được container/DB live.
- **Số liệu kiểm thử đã xác minh từ tài liệu bàn giao gần nhất (`AGENTS.md` — 12/12/2026):**
  - **Sales Backend (JDK 21):** **564/564 PASS** (0 fail, 0 error, 0 skipped).
  - **Sales Frontend:** **55/55 PASS** (chạy tuần tự 1 worker), `staff-portal` type-check/build PASS.
  - **PostgreSQL Docker Delivery:** **30/30 case PASS** (helper `sales_docker_db.py`, backup/restore 1.000 Lead, migrate replay bất biến, backfill rollback/commit).

---

## J. Bugs & Technical Debt

| ID | Vấn đề | File liên quan | Bằng chứng | Mức độ | Đề xuất xử lý |
|---|---|---|---|---|---|
| TD-01 | `DevJdbcVehicleClient` đọc thẳng DB `mekong_vehicle` | `client/DevJdbcVehicleClient.java` | Chỉ chạy ở profile `dev` | Cao | Thay bằng HTTP client khi `vehicle-service` hoàn thiện |
| TD-02 | `StubFinanceClient` & cổng tạm P14 | `client/StubFinanceClient.java`, `FinanceConfirmationController.java` | Trả `Optional.empty()` | Cao | Tích hợp `finance-service` thật (ledger, callback) |
| TD-03 | AI Service chỉ hỗ trợ model `1..3` | `LeadScoringClient.java` | Model `4..8` trả `UNSUPPORTED_INPUT` | Trung bình | Retrain `ai-service` cho đủ 8 dòng xe |
| TD-04 | Lệch mã quyền FE vs DB | `frontend/packages/auth/src/permissions.ts` | Không khớp 24 quyền `01_identity.sql` | Trung bình | Đồng bộ lại danh sách permission FE |
| TD-05 | Thiếu UI cho Contract, Registration, Loan, Handover, Customer Progress | `frontend/apps/staff-portal`, `customer-portal` | Chưa có page tương ứng | Trung bình | Phát triển các màn hình còn thiếu |
| TD-06 | Java mặc định trên máy là JDK 27 | Môi trường local | `java -version` = 27.0.1.1 | Thấp | Dùng JDK 21 khi chạy `mvn` / JAR |

---

## K. Tổng hợp tiến độ

| STT | Feature | Đã làm | Chưa làm | Frontend | Backend | Database | Test | Git/PR | Trạng thái | Ưu tiên |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | Lead & AI Scoring | CRUD, Assign, Convert, AI Score | Retrain AI 8 model | Đã nối API | Hoàn thành | Khớp 100% | PASS | Chưa merge `develop` | Gần xong | Cao |
| 2 | Customer | CRUD, Resolve by phone | - | Đã nối API | Hoàn thành | Khớp 100% | PASS | Đã merge `develop` | Hoàn thành | Trung bình |
| 3 | Test Drive & GPLX | Lịch, chống trùng, P26, MinIO | Nghiệm thu MinIO/HTTPS thật | Đã nối API | Hoàn thành | Khớp 100% | PASS | Chưa merge `develop` | Gần xong | Cao |
| 4 | Promotion & Quotation | CRUD, Snapshot P24, Duyệt | Hoàn thiện UI P24 | Đã nối API | Hoàn thành | Khớp 100% | PASS | Chưa merge `develop` | Gần xong | Cao |
| 5 | VIN Reservation | Giữ VIN, gia hạn, hủy, job hết hạn | Check VIN qua HTTP `vehicle-service` | Có UI (`VinHoldsPage`) | Hoàn thành | Khớp 100% | PASS | Đã merge `develop` | Tạm ổn | Trung bình |
| 6 | Contract, Expense, Loan, Handover | Full BE API, cổng P13, trigger DB | Xây dựng UI Staff Portal | Chưa có UI | Hoàn thành | Khớp 100% | PASS | Đã merge `develop` | Thiếu FE | Cao |
| 7 | Finance Confirmation | Cổng tạm P14 | Tích hợp `finance-service` thật | Chưa có UI | Cổng tạm | Khớp 100% | PASS | Đã merge `develop` | Chờ Finance | Cao |
| 8 | Analytics & Customer Progress | Full BE API | UI Customer Progress | Staff đã có, Customer chưa | Hoàn thành | Khớp 100% | PASS | Đã merge `develop` | Thiếu Customer UI | Thấp |

---

## L. Proposed Roadmap

1. **Phase 1 — Ổn định & Merge nhánh hiện tại (`feature/sales-lead-contact-delivery`):**
   - **Phạm vi:** Push commit `09c4ebc`, chạy áp dụng migration `026_sales_vin_mhf.sql` & backfill contact trên Docker volume thực tế của nhóm, tạo PR merge vào `develop`.
   - **Rủi ro:** Xung đột logic ở 14 file FE từng chạm bởi `test-drive` và `giao-dien-bao-gia`.
2. **Phase 2 — Hoàn thiện Frontend còn thiếu (Staff & Customer Portal):**
   - **Phạm vi:** Xây dựng UI cho Contract, Registration Expense, Bank Loan Dossier, Vehicle Handover trên `staff-portal`; nối `CustomerProgressPage` (`/api/v1/sales/me/contracts*`) trên `customer-portal`; đồng bộ `permissions.ts`.
   - **Dependencies:** Backend API đã có sẵn 100%.
3. **Phase 3 — Tích hợp liên phân hệ thật (Vehicle, Finance, Identity, AI):**
   - **Phạm vi:** Thay `DevJdbcVehicleClient` bằng HTTP `vehicle-service`; thay cổng tạm P14 bằng `finance-service` thật; nâng cấp `ai-service` hỗ trợ 8 model; nghiệm thu E2E JWT + MinIO HTTPS trên Docker Compose.
   - **Dependencies:** `vehicle-service` và `finance-service` hoàn thiện API.

---

## M. Recommended Next Action

**Khởi động Docker Desktop, push `feature/sales-lead-contact-delivery` và thực hiện nghiệm thu/áp dụng gói Docker DB (`026_sales_vin_mhf.sql` + backfill contact) theo `LEAD_CONTACT_DELIVERY.md`, sau đó tạo PR merge vào `develop`.**  
*Lý do:* Toàn bộ code Backend Sales đã hoàn thiện và đạt 564/564 test, nhưng nhánh hiện tại đang ahead 18 commit so với `origin/develop`. Việc chốt và merge nhánh này giúp đồng bộ nền tảng cho cả nhóm trước khi mở rộng UI hoặc tích hợp `vehicle-service`/`finance-service`.

---

## N. Unknowns & Blockers

1. **Docker Desktop không chạy** tại thời điểm khảo sát nên chưa kiểm tra được trực tiếp container `mekong-postgres-17` và số bản ghi live trong DB.
2. **Trạng thái PR/Review trên GitHub** chưa thể xác minh do không có truy cập GitHub UI.
3. **Tiến độ thực tế của `vehicle-service` và `finance-service`** (hiện mới thấy skeleton trong repo) là blocker chính để gỡ `DevJdbcVehicleClient` và cổng tạm P14.
