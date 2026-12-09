# BÁO CÁO KHẢO SÁT KỸ THUẬT & BÀN GIAO — PHÂN HỆ SALES (`SALES_BACKEND_HANDOVER_REPORT.md`)

> **Dự án:** Mekong Auto 3S (Sales – Service – Spare Parts)
> **Repository:** `https://github.com/Mekong-Auto/Mekong-Auto-Project`
> **Phạm vi khảo sát:** Phân hệ Sales (Frontend + Backend + AI Scoring + PostgreSQL 17 + Bootstrap/Upgrade + Tích hợp liên phân hệ + Git + Kiểm thử)
> **Thời điểm khảo sát:** 07/12/2026
> **Nhánh đang checkout:** `feature/sales-ai-lead-scoring` (`HEAD 83b9f29`, đồng bộ `origin/feature/sales-ai-lead-scoring`)
> **Quy ước độ tin cậy:** Mọi thông tin đều phân biệt rõ **`[ĐÃ XÁC MINH]`** (đọc trực tiếp từ code/cấu hình/output lệnh trong phiên khảo sát), **`[SUY LUẬN KỸ THUẬT]`**, hoặc **`[CHƯA XÁC MINH]`**. Không sửa source code ứng dụng, không thay đổi DB/container, không hiển thị secrets.

---

## A. Executive Summary

### 1. Trả lời trực tiếp 3 câu hỏi trọng tâm `[ĐÃ XÁC MINH]`

| # | Vấn đề cần kiểm tra | Kết luận hiện trạng | Chi tiết & Bằng chứng |
| :--- | :--- | :--- | :--- |
| **1** | **Đã giải quyết vấn đề DB cũ (`legacy v1`) lệch schema so với `v2` làm script bootstrap lỗi liên tiếp chưa?** | **Đã giải quyết ở tầng script trên nhánh hiện tại (chưa áp dụng tự động lên DB cũ đang chạy)** | Commit `430163f` đã viết lại `devops/docker/database-init.sh` với **Pha 1 Preflight chỉ đọc** trên cả 6 DB (`FRESH` / `EXISTING` / `LEGACY_OR_UNKNOWN`): nếu phát hiện schema lệch/legacy, script **dừng trước mọi thao tác ghi**. Đồng thời đã bổ sung đường nâng cấp thủ công có guard tại `Data Mekong-Auto/postgresql/upgrades/sales_v1_to_v2.sql` (+ `README.md`, `test_sales_v1_to_v2.ps1`, `verify-bootstrap.ps1`). Tuy nhiên container `mekong-database-init` cũ trên máy (`Exited (3)` cách đây 15 giờ) chạy trước commit `430163f` nên từng lỗi `ck_users_department` trên `01_identity.sql`. |
| **2** | **Đã gọi được AI Lead Scoring (`POST /api/ai/lead-score`) chưa?** | **Đã gọi được khi tạo mới Lead, nhưng chỉ hỗ trợ `model_id` 1, 2, 3** | Commit `83b9f29` đã thêm `LeadScoringClient.java`, `LeadScoringConfig.java`, migration `025_sales_ai_scoring_metadata.sql` (`ai_scoring_status`, `ai_model_version`, `ai_scored_at`) và gọi `scoring.scoreNew(...)` trong `LeadService.create()` trước transaction DB. Kiểm thử trực tiếp container `mekong-ai-service` (`http://localhost:8000/api/ai/lead-score`, `rf-balanced-v1`) với `interested_model_id = "1"` trả `200 OK` (`probability: 0.3124`, `level: "COLD"`). Tuy nhiên: (a) `application.yml` mặc định `supported-model-ids: 1,2,3` và model `.joblib` của `ai-service` chỉ nhận `1, 2, 3` (gửi `"4"` trả `400`), nên Lead chọn dòng xe `4..8` bị `sales-service` đánh dấu `UNSUPPORTED_INPUT` và giữ `0.00 / COLD`; (b) chưa có luồng rescore khi cập nhật/tương tác Lead. |
| **3** | **2 DB mới (8 dòng xe, 32 mẫu xe) đã được áp dụng vào phần Sales chưa?** | **Mới áp dụng ở tầng file SQL (`02_vehicle.sql`, `03_sales.sql`); CHƯA áp dụng đồng bộ vào Backend AI config, AI model và Frontend Sales** | Commit `cb85e1c` đã nâng `Data Mekong-Auto/postgresql/02_vehicle.sql` lên 8 dòng xe × 4 = 32 phiên bản, 300 VIN (thêm WMI `MHF`) và `03_sales.sql` lên 1.000 Leads (`model_id` 1..8), 200 Contracts. `sales-service` đã mở validation VIN `MHF` (`CreateVinReservationRequest`, `TestDriveFields`) và `DevJdbcVehicleClient` đọc động từ DB. Nhưng: (a) `sales.ai-scoring.supported-model-ids` vẫn là `1,2,3`; (b) `ai-service` chưa retrain cho 8 dòng xe; (c) `staff-portal/src/features/sales/services/vehicle-models.ts` vẫn hardcode `FALLBACK_VEHICLE_MODELS` gồm **3 dòng xe** (`1, 2, 3`) khi `vehicle-service` (hiện vẫn là skeleton `pending`) không khả dụng. |

### 2. Tổng quan hiện trạng Sales `[ĐÃ XÁC MINH]`
- **Sales Backend (`backend/sales-service`)**: Có **258 file Java `main`** và **72 file test**. Chạy `mvn -pl sales-service test` trên **JDK 21.0.10** đạt **489/489 test PASS** (`Failures: 0, Errors: 0, Skipped: 0`). Ngoài P1–P17, nhánh hiện tại đã tích hợp luồng Lead–Customer conversion, upload/validation ảnh GPLX (`MinioLicenseImageStorage`), nâng cấp v1→v2 và AI Lead Scoring lúc tạo Lead.
- **Sales Frontend (`frontend/apps/staff-portal`)**: Đã chuyển từ 100% mock sang **kết nối API thật** ở các màn hình trọng tâm: **Leads** (`LeadsPage`, `LeadManagementPage`, `LeadCreateDialog`, `LeadWorkflowPanel`, `LeadAssignmentHistory`, `LeadCustomerConversionDialog`), **Customers** (`CustomersPage`, `CustomerProfilePage`), và **Sales Reports** (`SalesReportPage`). Ngược lại, **Test Drives**, **Quotes**, **VIN Holds**, **Approvals** vẫn dùng `data/mock.ts` dù đã có service stubs (`quotations.ts`, `test-drives.ts`).
- **Customer Portal & Admin Portal**: `customer-portal` có `VehicleCatalogPage` (dữ liệu tĩnh `data/catalog.ts`) và `TestDrivePage` (mock `setTimeout` + `TODO(api)`), chưa có màn hình `/me/contracts` (`CustomerProgressController`). `admin-portal` hiện rỗng (`adminRoutes = []`).

---

## B. Project Architecture

### 1. Cấu trúc thư mục Repository `[ĐÃ XÁC MINH]`
```text
Mekong-Auto-Project/
├── .github/workflows/                 # CI/CD workflows
├── Data Mekong-Auto/
│   ├── *.sql                          # Script SQL Server (bản cũ)
│   └── postgresql/                    # PostgreSQL 17: 00..06, migrations/001..025, upgrades/
├── ai-service/                        # Python 3.12 (Docker) + FastAPI + scikit-learn 1.7.2
├── backend/                           # Maven multi-module reactor (Java 21 + Spring Boot 3.5.16)
│   ├── api-gateway/                   # :8080 (3 file main, 1 test)
│   ├── common-library/                # 1 file main
│   ├── identity-service/              # :8081 (31 file main, 3 test)
│   ├── sales-service/                 # :8082 (258 file main, 72 test — phạm vi chính)
│   ├── vehicle-service/               # :8083 (Skeleton - 3 file main, profile "pending")
│   ├── workshop-service/              # :8084 (129 file main, 27 test)
│   ├── parts-service/                 # :8085 (133 file main, 44 test)
│   └── finance-service/               # :8086 (Skeleton - 1 file main, profile "pending")
├── devops/docker/                     # docker-compose.yml, database-init.sh, verify-bootstrap.ps1
├── frontend/                          # npm workspaces (React 19.3.0 + TypeScript 5.9.3 + Vite 6.2.0)
│   ├── apps/customer-portal/          # :5173
│   ├── apps/staff-portal/             # :5174
│   ├── apps/admin-portal/             # :5175 (rỗng)
│   └── packages/                      # api-client, auth, ui
├── mobile-app/                        # Expo / React Native
├── postman/ & qa-reports/             # Bộ kiểm thử & báo cáo QA
```

### 2. Công nghệ, Port & Docker Compose `[ĐÃ XÁC MINH]`
- **Backend**: Java **21** (máy local có `C:\Users\pc\.jdks\jbr-21.0.10`, mặc định PATH đang là JDK `27.0.1.1`), Spring Boot **3.5.16**, Spring Cloud **2024.0.0**, Maven **3.9.10**, PostgreSQL JDBC **42.7.7**.
- **Database & Cache & Storage**: PostgreSQL **17**, Redis **7-alpine** (`:6379`), MinIO (`:9000/:9001`), Adminer (`:8087`), Mockoon OEM (`:3001`).
- **AI Service**: FastAPI + scikit-learn **1.7.2** trong Docker (`mekong-ai-service`, `:8000`, `Up (healthy)`). Máy host chạy Python `3.13.2` + scikit-learn `1.8.0`.
- **Frontend**: React **19.3.0**, TypeScript **5.9.3**, Vite **6.2.0**, Vitest **3.2.7**, TanStack Query **5.106.1**. Máy host dùng Node `v20.18.0` (gặp `ERR_REQUIRE_ESM` với `jsdom 29.1.1` và `@tailwindcss/vite`; theo `PROGRESS.md`, trước đây dùng Node portable `22.14.0`).
- **Services & Ports**: `api-gateway` (`8080`), `identity-service` (`8081`), `sales-service` (`8082`), `vehicle-service` (`8083`, `pending`), `workshop-service` (`8084`), `parts-service` (`8085`), `finance-service` (`8086`, `pending`), `ai-service` (`8000`).

---

## C. Git Status `[ĐÃ XÁC MINH]`

- **Branch hiện tại:** `feature/sales-ai-lead-scoring` (`83b9f29`), đồng bộ `origin/feature/sales-ai-lead-scoring`.
- **Working tree:** Có 1 file untracked `Prompt kiem tra tien do.md`, không có file sửa đổi chưa commit trong source code.
- **Các nhánh Sales liên quan (local & remote):**
  - `feature/sales-ai-lead-scoring` (`83b9f29`, HEAD hiện tại) — gồm `430163f` (legacy v1→v2 & bootstrap), `cb85e1c` (32 variants), `83b9f29` (AI Lead Scoring).
  - `feature/sales-legacy-v1-upgrade` (`cb85e1c`, đồng bộ `origin`) — tiền thân trực tiếp của nhánh hiện tại.
  - `integration/sales-lead-customer` (`9bc9757`, đồng bộ `origin`) — nền tích hợp Lead–Customer trước đó.
  - `fix/staff-sales-leads-page` (`8c80a99`, đồng bộ `origin`).
  - `feature/tao-giao-dien-customer` (`639563d` local, behind 9 so với `origin/feature/tao-giao-dien-customer` `46269d4`).
  - Remote only: `origin/feature/lead-customer-backend` (`b6f8619`), `origin/feature/tao-giao-dien-lead` (`80dda52`).
- **Rủi ro & Lưu ý:** Không tự truy cập được GitHub PR web UI để xác minh trạng thái review/PR `[CHƯA XÁC MINH]`. Nhánh `feature/sales-ai-lead-scoring` chứa cả SQL 32 phiên bản lẫn code AI Scoring nhưng chưa merge về nhánh tích hợp chung.

---

## D. Business Requirements (Phạm vi Sales) `[ĐÃ XÁC MINH]`

- **Actors:** `CAR_SALES_STAFF`, `SALES_MANAGER`, `GENERAL_MANAGER`, `FINANCE_CASHIER` (xác nhận cọc/thanh toán P14), `CUSTOMER` (xem tiến độ hợp đồng P15), `SYSTEM_ADMIN`.
- **Luồng nghiệp vụ chính:** Lead (`NEW → CONTACTED → TEST_DRIVEN → NEGOTIATING → WON/LOST`) → Chuyển đổi Customer (`customers`) → Lịch lái thử (`test_drive_appointments`, khóa advisory theo VIN/Staff, ảnh GPLX) → Báo giá (`sales_quotations`, mã `BG-YYYY-NNNN`, áp dụng `promotions` snapshot, duyệt vượt hạn mức) → Giữ VIN (`vin_reservations`, `PENDING_DEPOSIT → LOCKED → CONVERTED_CONTRACT`, chống giữ trùng) → Hợp đồng (`sales_contracts`, `DRAFT → DEPOSITED → FULLY_PAID`) → Thu chi hộ đăng ký (`registration_expenses`) & Hồ sơ vay (`bank_loan_dossiers`) → Bàn giao xe (`vehicle_handovers`, cổng bắt buộc `FULLY_PAID` + `paid_amount >= total_price` + PDI `PASSED`).

---

## E. Frontend Audit `[ĐÃ XÁC MINH]`

| STT | Portal | Màn hình | Route | File | API | Mock/Real | Trạng thái | Việc còn thiếu |
| :---: | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | Staff | Quản lý Leads & Pipeline AI | `/staff/sales/leads` | `LeadsPage.tsx`, `LeadManagementPage.tsx`, `LeadCreateDialog.tsx`, `LeadWorkflowPanel.tsx`, `LeadAssignmentHistory.tsx`, `LeadCustomerConversionDialog.tsx` | `/api/v1/sales/leads*`, `/api/v1/vehicles/models` (fallback 3 mẫu) | **Real** (có demo mode riêng) | Hoạt động với Sales API + hiển thị `aiScoringStatus` | `FALLBACK_VEHICLE_MODELS` chỉ có 3 dòng xe; `LeadSource` mapping |
| 2 | Staff | Danh sách & Chi tiết Khách hàng | `/staff/sales/customers`, `/:customerId` | `CustomersPage.tsx`, `CustomerProfilePage.tsx`, `SalesCustomersRoute.tsx` | `GET/POST/PATCH /api/v1/sales/customers*` | **Real** | Đã nối API thật (P19 read + write hooks) | Đồng bộ đầy đủ với luồng Customer Portal linking |
| 3 | Staff | Báo cáo & Phân tích Sales | `/staff/sales/reports` | `SalesReportPage.tsx`, `SalesReportRoute.tsx` | `/api/v1/sales/analytics/staff-conversion`, `lead-classification` | **Real** | Đã nối API P15 | Bổ sung biểu đồ/filter theo kỳ khi cần |
| 4 | Staff | Lịch lái thử | `/staff/sales/test-drives` | `TestDrivesPage.tsx` | Chưa nối (dù có `services/test-drives.ts`) | **Mock** (`data/mock.ts`) | Chỉ UI + state cục bộ | Nối API `/api/v1/sales/test-drives`, upload GPLX |
| 5 | Staff | Báo giá xe | `/staff/sales/quotes` | `QuotesPage.tsx` | Chưa nối (dù có `services/quotations.ts`) | **Mock** (`data/mock.ts`) | Chỉ UI + lọc cục bộ | Nối CRUD/submit `/api/v1/sales/quotations`, chọn 32 phiên bản |
| 6 | Staff | Giữ số VIN | `/staff/sales/vin-holds` | `VinHoldsPage.tsx` | Chưa có | **Mock** (`data/mock.ts`) | Chỉ UI | Nối `/api/v1/sales/vin-reservations` |
| 7 | Staff | Phê duyệt chiết khấu / VIN | `/staff/sales/approvals` | `ApprovalsPage.tsx` | Chưa có | **Mock** (`data/mock.ts`) | Chỉ UI + state cục bộ | Nối `/quotations/{id}/approve|reject` và `/vin-reservations/{id}/extend|cancel` |
| 8 | Customer | Catalog & Chi tiết xe | `/vehicles`, `/vehicles/:code` | `VehicleCatalogPage.tsx`, `VehicleDetailPage.tsx`, `data/catalog.ts` | Không | **Static/Mock** | UI hoàn chỉnh | Đồng bộ catalog 8 dòng / 32 phiên bản từ `vehicle-service` |
| 9 | Customer | Đặt lịch lái thử | `/test-drive` | `TestDrivePage.tsx`, `services/bookings.ts` | `TODO(api)` (`setTimeout`) | **Mock** | UI form giả lập | Chốt contract public/customer test-drive với BE |
| 10 | Customer | Tiến độ hợp đồng | Chưa có route | Chưa có | BE có `GET /api/v1/sales/me/contracts*` | Chưa làm | Chưa có UI | Tạo trang xem tiến độ hợp đồng P15 |
| 11 | Admin | Admin Portal | `/admin/*` | `admin-portal/src/routes/index.ts` | Không | Rỗng | `adminRoutes = []` | Chưa triển khai |

**Lưu ý RBAC Frontend:** `frontend/packages/auth/src/permissions.ts` vẫn dùng 19 mã quyền frontend (`LEAD_VIEW`, `QUOTE_CREATE`, `VIN_HOLD`...), cần đối chiếu liên tục với role/permission trong `identity-service` (`mekong_identity`).

---

## F. Backend Audit (`backend/sales-service`) `[ĐÃ XÁC MINH]`

| STT | Feature | API Endpoint chính | Controller | Service | Entity | Repository | Database | Test | Trạng thái | Việc còn thiếu |
| :---: | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | Health | `GET /health` | `HealthController` | `HealthService` | — | — | Kiểm kết nối | Có | Hoàn thành | — |
| 2 | Customers | `GET/POST/PATCH /api/v1/sales/customers*` | `CustomerController` | `CustomerService` | `Customer` | `CustomerRepository` | `customers` | Có | Hoàn thành | Linking an toàn với `identity-service` |
| 3 | Leads & AI Scoring | `GET/POST/PATCH /api/v1/sales/leads*`, `/assign`, `/convert-customer` | `LeadController` | `LeadService`, `LeadScoringClient` | `Lead`, `LeadAssignment` | `LeadRepository`, `LeadAssignmentRepository` | `leads`, `lead_assignments` | Có (`LeadServiceTest`, `LeadScoringClientTest`...) | Hoạt động cho `model_id` 1..3 | Mở rộng `supported-model-ids` lên 1..8 sau khi retrain AI; thêm rescore |
| 4 | Lead Activities | `GET/POST /api/v1/sales/leads/{id}/activities` | `LeadActivityController` | `LeadActivityService` | `LeadActivity` | `LeadActivityRepository` | `lead_activities` | Có | Hoàn thành | — |
| 5 | Test Drives & GPLX | `/api/v1/sales/test-drives*`, `.../license-image` | `TestDriveController`, `TestDriveLicenseImageController` | `TestDriveService`, `TestDriveLicenseImageService`, `MinioLicenseImageStorage` | `TestDriveAppointment` | `TestDriveRepository`, `TestDriveLockRepository` | `test_drive_appointments` | Có | Hoàn thành (tích hợp MinIO private có flag) | Chuyển `DevJdbcVehicleClient` sang HTTP `vehicle-service` |
| 6 | Promotions | `/api/v1/sales/promotions*` | `PromotionController`, `QuotationPromotionController` | `PromotionService`, `PromotionEligibilityPolicy` | `Promotion` | `PromotionRepository` | `promotions` | Có | Hoàn thành | — |
| 7 | Quotations | `/api/v1/sales/quotations*`, `/submit`, `/approve`, `/reject` | `QuotationController` | `QuotationService`, `QuotationCodeGenerator` | `SalesQuotation` | `SalesQuotationRepository` | `sales_quotations` | Có | Hoàn thành | Chuyển lookup variant sang HTTP `vehicle-service` |
| 8 | VIN Reservations | `/api/v1/sales/vin-reservations*`, `/extend`, `/cancel` | `VinReservationController` | `VinReservationService`, `VinReservationExpiryJob` | `VinReservation` | `VinReservationRepository`, `VinReservationExpiryRepository` | `vin_reservations` | Có | Hoàn thành | — |
| 9 | Contracts | `/api/v1/sales/contracts*` | `ContractController` | `ContractService`, `ContractItemSnapshotPolicy` | `SalesContract`, `SalesContractItem` | `SalesContractRepository`, `SalesContractItemRepository` | `sales_contracts`, `sales_contract_items` | Có | Hoàn thành (P8 + P17 snapshots) | API hủy hợp đồng & gán `signed_at` |
| 10 | Registration Expenses | `/api/v1/sales/registration-expenses*` | `RegistrationExpenseController` | `RegistrationExpenseService` | `RegistrationExpense` | `RegistrationExpenseRepository` | `registration_expenses` | Có | Hoàn thành (phạm vi Sales P11) | Quyết toán thực tế thuộc Finance |
| 11 | Bank Loan Dossiers | `/api/v1/sales/bank-loan-dossiers*` | `BankLoanDossierController` | `BankLoanDossierService` | `BankLoanDossier` | `BankLoanDossierRepository` | `bank_loan_dossiers` | Có | Hoàn thành (P12) | UNIQUE `contract_id` nếu cần |
| 12 | Vehicle Handovers | `/api/v1/sales/handovers*`, `/complete` | `VehicleHandoverController` | `VehicleHandoverService` | `VehicleHandover` | `VehicleHandoverRepository` | `vehicle_handovers` | Có | Hoàn thành (P13) | Hủy/chỉnh sửa nâng cao |
| 13 | Finance Confirmations | `POST .../confirm-deposit`, `.../confirm-payment` | `FinanceConfirmationController` | `FinanceConfirmationService` | — | `FinanceConfirmationLockRepository` | `vin_reservations`, `sales_contracts` | Có | Hoàn thành (cổng tạm P14) | Thay bằng tích hợp `finance-service` thật |
| 14 | Analytics & Customer Progress | `/analytics/staff-conversion`, `/lead-classification`, `/me/contracts*` | `SalesAnalyticsController`, `CustomerProgressController` | `SalesAnalyticsService`, `CustomerProgressService` | — | `SalesAnalyticsRepository` | `leads`, `sales_contracts`, ... | Có | Hoàn thành (P15, P16) | — |

---

## G. Database Audit `[ĐÃ XÁC MINH / CÓ GIỚI HẠN TRUY CẬP LOCAL]`

- **Trạng thái môi trường PostgreSQL 17:** Dịch vụ Windows `postgresql-x64-17` đang `Running` trên `:5432` (trong khi Docker `mekong-postgres-17` đang `Exited (0)` và `mekong-database-init` cũ `Exited (3)` từ trước commit `430163f`). Kết nối `psql` trực tiếp bằng mật khẩu dev mặc định Compose bị từ chối xác thực (`FATAL: password authentication failed`), nên số bản ghi thực tế trong instance Windows PostgreSQL 17 hiện tại là **`[CHƯA XÁC MINH]`**.
- **Đối chiếu Schema v2 (`03_sales.sql` + `migrations/019..025`):**
  - 13 bảng Sales (`customers`, `leads`, `lead_assignments`, `lead_activities`, `test_drive_appointments`, `promotions`, `sales_quotations`, `vin_reservations`, `sales_contracts`, `sales_contract_items`, `registration_expenses`, `bank_loan_dossiers`, `vehicle_handovers`) khớp với bộ JPA Entities (`ddl-auto=validate`).
  - Migration `025_sales_ai_scoring_metadata.sql` bổ sung `ai_scoring_status`, `ai_model_version`, `ai_scored_at` vào `leads` khớp với `Lead.java`.
  - `02_vehicle.sql` & `03_sales.sql` bản mới đã có đủ 8 dòng xe, 32 phiên bản, 300 VIN (thêm WMI `MHF`), 1.000 Leads, 200 Contracts.
  - **Cảnh báo từ `upgrades/README.md`:** Không chạy đè seed 32 phiên bản lên DB cũ đã có danh mục vì một số ID cũ đã đổi nghĩa; phải dùng `sales_v1_to_v2.sql` cho DB `legacy v1` hoặc khởi tạo sạch trên volume mới.

---

## H. Integration Audit `[ĐÃ XÁC MINH]`

| Service | Nghiệp vụ tích hợp | API / Cơ chế | Trạng thái | Dependency | Blocker |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `identity-service` (`:8081`) | JWT RS256 / JWKS + danh sách Sales Staff | JWKS + HTTP client (`IdentitySalesStaffDirectoryClient`) | Đã có code `identity-service` (31 file), Compose bật JWKS | `identity-service` | Cần chạy đồng bộ Compose stack để smoke E2E JWT |
| `ai-service` (`:8000`) | Chấm điểm Lead mới | `POST /api/ai/lead-score` (`LeadScoringClient`) | **Đã tích hợp cho `model_id` 1..3** (`mekong-ai-service` đang `Up (healthy)`) | `ai-service` | Model `.joblib` & `supported-model-ids` chưa hỗ trợ `model_id` 4..8 |
| `vehicle-service` (`:8083`) | Kiểm tra VIN, PDI, danh mục dòng/phiên bản xe | `DevJdbcVehicleClient` (đọc JDBC thẳng `mekong_vehicle`) | **Dùng adapter tạm dev-only** | `vehicle-service` (SV03) | `vehicle-service` mới có 3 file skeleton, bị tắt (`pending`) |
| `finance-service` (`:8086`) | Xác nhận cọc & thanh toán | `StubFinanceClient` + P14 `FinanceConfirmationController` | **Dùng cổng tạm P14** | `finance-service` (SV06/Finance) | `finance-service` mới có 1 file skeleton, bị tắt (`pending`) |
| `minio` (`:9000`) | Lưu ảnh GPLX lái thử riêng tư | `MinioLicenseImageStorage` (P21) | Đã code, tắt mặc định theo flag | `minio`, `minio-init` | Cần cấu hình credential riêng trong `devops/docker/.env` |

---

## I. Testing Report `[ĐÃ XÁC MINH]`

| Thành phần | Lệnh thực tế đã chạy | Kết quả | Ghi chú môi trường |
| :--- | :--- | :--- | :--- |
| **Backend `sales-service`** | `mvn -pl sales-service -am test-compile; mvn -pl sales-service test` (JDK `21.0.10`) | **489 / 489 PASS** (`Failures: 0, Errors: 0, Skipped: 0`, `BUILD SUCCESS` sau 2m50s) | Cần trỏ `JAVA_HOME` về `jbr-21.0.10` (mặc định PATH là JDK 27). Test dùng Mockito/MockMvc/`@SpringBootTest` mock DB. |
| **AI Service (`ai-service`)** | `pytest -q` (host Python `3.13.2`, sklearn `1.8.0`) | **7 PASS, 3 FAIL** | Lỗi pickle `SimpleImputer._fill_dtype` (`1.7.2` vs `1.8.0`) và assertion `sklearn_version == '1.7.2'`. |
| **AI Service (Docker live)** | `POST http://localhost:8000/api/ai/lead-score` | **`model_id=1` → 200 OK** (`0.3124 / COLD / rf-balanced-v1`); **`model_id=4` → 400** | Container `mekong-ai-service` chạy đúng `sklearn 1.7.2`. |
| **Frontend `staff-portal`** | `npm --workspace=@mekong/staff-portal run type-check` | **PASS** (0 lỗi TypeScript) | — |
| **Frontend Test & Build** | `npm test -- --run` & `npm run build --workspace=@mekong/staff-portal` (Node `v20.18.0`) | **57 tests PASS (9 files)**, **8 files ERROR (`ERR_REQUIRE_ESM`)**; `vite build` lỗi `ERR_REQUIRE_ESM` | `jsdom 29.1.1` & `@tailwindcss/vite` yêu cầu Node `>= 20.19 / 22.14.0` (Node trên máy là `20.18.0`). |

---

## J. Bugs & Technical Debt `[ĐÃ XÁC MINH]`

| ID | Vấn đề | File liên quan | Bằng chứng | Mức độ | Đề xuất xử lý |
| :---: | :--- | :--- | :--- | :---: | :--- |
| **TD-01** | **Lệch danh mục 3 vs 8 dòng xe giữa DB mới và Sales/AI** | `application.yml`, `LeadScoringConfig.java`, `ai-service/models/*.joblib`, `vehicle-models.ts` | `supported-model-ids: 1,2,3`; `ai-service` trả 400 cho `model_id=4`; `FALLBACK_VEHICLE_MODELS` chỉ có 3 dòng xe | **Cao** | Retrain `ai-service` với 8 dòng xe; mở `supported-model-ids: 1..8`; cập nhật `FALLBACK_VEHICLE_MODELS` lên 8 dòng xe. |
| **TD-02** | **4 màn hình Sales Staff vẫn dùng mock** | `QuotesPage.tsx`, `TestDrivesPage.tsx`, `VinHoldsPage.tsx`, `ApprovalsPage.tsx` | Import trực tiếp từ `../../data/mock` | **Cao** | Nối lần lượt vào `/api/v1/sales/*` theo lộ trình. |
| **TD-03** | **Phụ thuộc `vehicle-service` & `finance-service` còn skeleton** | `DevJdbcVehicleClient.java`, `StubFinanceClient.java`, `docker-compose.yml` | `vehicle-service` 3 file, `finance-service` 1 file, gắn profile `pending` | **Cao** | Hoàn thiện API catalog/VIN bên SV03 và sổ giao dịch bên Finance. |
| **TD-04** | **Chưa có luồng Rescore AI khi Lead thay đổi** | `LeadService.java`, `LeadActivityService.java` | Chỉ gọi `scoring.scoreNew(...)` trong `LeadService.create()` | **Trung bình** | Bổ sung trigger/endpoint rescore có kiểm soát khi có tương tác/lái thử/báo giá. |
| **TD-05** | **Môi trường Node mặc định `20.18.0` & JDK mặc định `27`** | `frontend/package.json`, môi trường máy local | `ERR_REQUIRE_ESM` khi chạy Vitest/Vite build | **Trung bình** | Dùng Node `22.14.0` và JDK `21.0.10` khi build/test. |

---

## K. Tổng hợp tiến độ `[ĐÃ XÁC MINH]`

| STT | Feature | Đã làm | Chưa làm | Frontend | Backend | Database | Test | Trạng thái | Ưu tiên |
| :---: | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :---: |
| 1 | Bootstrap & Legacy v1→v2 | Preflight 6 DB + script upgrade `sales_v1_to_v2.sql` | Chạy kiểm chứng/nâng cấp trên DB local thật & merge nhánh | N/A | N/A | Hoàn thiện script | Có script `verify-bootstrap.ps1` | Sẵn sàng nghiệm thu | **P0** |
| 2 | Customers & Leads + AI | CRUD, assign, activities, convert, AI score lúc tạo (`1..3`) | Mở rộng AI `1..8`, rescore | **Real API** | **Hoàn thành** | `025_sales_ai_scoring_metadata.sql` | 489 test BE pass | Hoạt động (`1..3`) | **P1** |
| 3 | Catalog 8 dòng / 32 phiên bản | SQL `02_vehicle.sql` & `03_sales.sql` + VIN `MHF` | Đồng bộ AI & FE fallback & `vehicle-service` | Mock 3 dòng fallback | Hỗ trợ VIN `MHF`, JDBC động | Đã cập nhật SQL | Chưa test E2E 8 dòng | Lệch tầng | **P1** |
| 4 | Test Drives, Quotes, VIN Holds, Approvals | BE hoàn chỉnh (P5–P10, P17, P21) | Nối 4 màn hình `staff-portal` + `customer-portal` | **Mock** | **Hoàn thành** | Đủ bảng | BE pass | Chờ nối FE | **P1** |
| 5 | Contracts, Handovers, Analytics, Customer Progress | BE hoàn chỉnh (P8, P11–P17) | UI Customer `/me/contracts`, hủy hợp đồng, nối Finance thật | Chỉ có Reports | **Hoàn thành** | Đủ bảng | BE pass | Chờ nối FE/Finance | **P2** |

---

## L. Proposed Roadmap `[SUY LUẬN KỸ THUẬT]`

1. **Phase A — Đồng bộ hóa 8 dòng xe / 32 phiên bản & AI Scoring (`feature/sales-catalog-32-ai-sync`)**:
   - Retrain model `ai-service` trên bộ 8 dòng xe (`model_id` 1..8) và phát hành artifact `.joblib` mới.
   - Cập nhật `SALES_AI_SUPPORTED_MODEL_IDS=1,2,3,4,5,6,7,8` trong `sales-service` và `FALLBACK_VEHICLE_MODELS` (8 dòng xe) trong `staff-portal`.
   - Chạy `verify-bootstrap.ps1` + `test_sales_v1_to_v2.ps1` trên Docker PostgreSQL 17 để chốt đường bootstrap/upgrade, sau đó merge nhánh hiện tại vào nhánh tích hợp.
2. **Phase B — Nối Frontend Sales Deal Flow (`feature/sales-fe-deal-flow`)**:
   - Nối `QuotesPage.tsx`, `TestDrivesPage.tsx`, `VinHoldsPage.tsx`, `ApprovalsPage.tsx` vào API thật của `sales-service`.
3. **Phase C — Tích hợp liên service & Customer Progress (`feature/sales-cross-service-integration`)**:
   - Chuyển `DevJdbcVehicleClient` sang HTTP `vehicle-service` khi SV03 sẵn sàng; nối `customer-portal` với `GET /api/v1/sales/me/contracts*`; thay P14 tạm bằng `finance-service` thật.

---

## M. Recommended Next Action

**Việc nên làm ngay tiếp theo:** **Đồng bộ hỗ trợ 8 dòng xe (`model_id` 1..8) cho `ai-service` và `sales-service` + cập nhật `FALLBACK_VEHICLE_MODELS` ở `staff-portal`.**
- **Lý do:** Hiện tại `02_vehicle.sql` và `03_sales.sql` đã mở rộng lên 8 dòng xe / 32 phiên bản, nhưng `sales-service` (`supported-model-ids: 1,2,3`), `ai-service` (trả `400` cho `model_id >= 4`), và `staff-portal` (fallback 3 mẫu) đều đang kẹt ở 3 dòng xe cũ. Xử lý điểm nghẽn này giúp toàn bộ luồng Tạo Lead + AI Scoring + Catalog 8 dòng xe hoạt động thông suốt trước khi nối tiếp 4 màn hình Quotes/TestDrives/VinHolds/Approvals.

---

## N. Unknowns & Blockers `[CHƯA XÁC MINH]`

1. **Dữ liệu thực tế trong Windows PostgreSQL 17 local (`:5432`)**: Không thể đăng nhập bằng mật khẩu dev Compose mặc định nên chưa kiểm tra được số bảng/bản ghi thực tế đang nằm trong instance Windows PostgreSQL 17.
2. **Trạng thái PR & Review trên GitHub**: Chưa truy cập GitHub web API để xác minh PR mở/đóng và reviewer comments.
3. **Frontend Vitest & Vite Build trên Node `22.14.0`**: Máy khảo sát hiện chỉ có Node `20.18.0`, chưa xác minh lại full suite `staff-portal` bằng Node `22.14.0`.
4. **Lộ trình hoàn thiện `vehicle-service` (SV03) & `finance-service`**: Cả hai service vẫn đang là skeleton và gắn `profiles: ["pending"]` trong `docker-compose.yml`.
