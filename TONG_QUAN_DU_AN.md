# TỔNG QUAN DỰ ÁN — MEKONG AUTO 3S

> Tài liệu tổng hợp trạng thái dự án, đọc từ mã nguồn + tài liệu trong repo.
> Cập nhật: 09/11/2026 · Nhánh đang checkout: `feature/sv07-staff-portal`

---

## 1. Tóm tắt trong 10 dòng

- **Sản phẩm:** Hệ thống quản lý đại lý ô tô 3S (Sales – Service – Spare Parts) của đại lý giả định Mekong Auto (Đồng Nai): 80 nhân viên, ~80 xe/tháng, 25 khoang xưởng, ~1.200 lượt xe/tháng, 6.000 mã phụ tùng.
- **Điểm khác biệt cốt lõi:** mọi nghiệp vụ xoay quanh **một hồ sơ xe theo số khung (VIN)** — từ lead → báo giá → giữ VIN → hợp đồng → bàn giao → bảo dưỡng → triệu hồi → claim bảo hành.
- **Kiến trúc:** microservices — 7 service Spring Boot (Java 21) + 6 database PostgreSQL độc lập + 1 AI service FastAPI + 3 web portal React + 1 app React Native/Expo.
- **Quy mô nhóm:** 10 thành viên (SV01–SV10), mỗi người một mảng.
- **Thực trạng:** repo đang ở giai đoạn **khung + từng mảng làm song song trên nhánh riêng**; nhánh đang checkout chỉ là bộ khung, phần lớn code thật nằm ở các nhánh `origin/*` khác (xem §10).
- **Đã có chiều sâu nhất:** `workshop-service` (34 file Java, 7 module nghiệp vụ), `ai-service` (có model .joblib + notebook + báo cáo đánh giá), `mobile-app` (Expo app đầy đủ 3 vai trò).
- **Chưa có:** nghiệp vụ backend của identity/sales/vehicle/parts/finance (mới chỉ có class `main`), dữ liệu seed, seed/mock FE, gateway routing, JWT thực tế.
- **Rủi ro lớn nhất:** (1) code phân tán nhiều nhánh, chưa hợp nhất; (2) 6/7 backend service không có `application.yml`/`Dockerfile` nên không chạy được theo compose; (3) mã permission FE lệch hoàn toàn với mã permission trong DB; (4) chưa có dữ liệu để nghiệm thu theo quy mô đề bài.
- **Việc ưu tiên tiếp theo:** hợp nhất nhánh theo thứ tự, chuẩn hóa port/config, sinh seed data, đồng bộ RBAC, sửa lỗi encoding.

---

## 2. Bài toán nghiệp vụ

Nguồn: [Mekong Auto Project đề tài .docx](Mekong%20Auto%20Project%20đề%20tài%20.docx), [promt.md](promt.md), [các role và phân tích hệ thống phân quyền.md](các%20role%20và%20phân%20tích%20hệ%20thống%20phân%20quyền.md)

Đại lý hiện dùng Excel cho lead, phần mềm rời cho xưởng/kho, hồ sơ bảo hành thủ công → không ai theo dõi được vòng đời một chiếc xe, khách mua xe xong bỏ sang gara ngoài.

Hệ thống phải hợp nhất 3 mảng trên một hồ sơ VIN:

| Phân hệ | Phạm vi chức năng |
|---|---|
| **Kinh doanh xe** | Lead (showroom/web/sự kiện), lái thử, báo giá theo phiên bản–màu–khuyến mãi–phụ kiện–bảo hiểm–phí trước bạ, hợp đồng, đặt cọc, hồ sơ trả góp, thu chi hộ đăng ký xe, PDI, bàn giao |
| **Kho xe** | Nhập xe theo VIN + số máy, tồn kho theo dòng–phiên bản–màu, xe trưng bày/lái thử, **giữ VIN chống bán trùng**, xe đang về |
| **Dịch vụ xưởng** | Đặt hẹn, tiếp nhận (ảnh, km, nhiên liệu), Job Card, bảo dưỡng theo mốc km, báo giá khách duyệt, phân công KTV, **kanban 25 khoang realtime**, QC, quyết toán, giao xe |
| **Bảo hành & triệu hồi** | Claim gửi hãng (API giả lập), theo dõi duyệt/thanh toán, phụ tùng thu hồi, nhận dải VIN triệu hồi, lọc xe đã bán, mời khách, tự gắn hạng mục triệu hồi khi xe vào xưởng |
| **Phụ tùng** | Bán quầy, xuất cho Job Card, đặt hàng hãng, backorder, tồn tối thiểu, mã thay thế tương đương |
| **Chăm sóc vòng đời** | Nhắc bảo dưỡng theo km/thời gian, CSAT sau bán & sau dịch vụ, nhắc gia hạn bảo hiểm |
| **Dashboard** | Doanh số theo tư vấn viên, tỷ lệ lead→hợp đồng, lượt xe xưởng, doanh thu phụ tùng, tỷ lệ khách quay lại xưởng, tỷ lệ lấp đầy 25 khoang |

### 3 tình huống giả lập bắt buộc demo

1. **Hai tư vấn viên giữ cùng một xe** — chỉ một người giữ được VIN; người còn lại được gợi ý xe cùng phiên bản đang về từ hãng.
2. **Vòng đời VIN liền mạch** — bán → giao → vào xưởng bảo dưỡng, hồ sơ VIN hiển thị đủ lịch sử.
3. **Triệu hồi + backorder + bảo hành** — lọc 37/50 xe đã bán trong dải VIN triệu hồi → mời khách → tự gắn hạng mục khi xe vào xưởng → thiếu phụ tùng thì tạo đơn hãng → giữ chỗ phụ tùng cho đúng Job Card → báo khách ngày dự kiến → lập claim sau khi sửa.

### Quy mô dữ liệu nghiệm thu (đề bài)

3 dòng xe · 12 phiên bản · **300 VIN** · **1.000 lead** · **200 hợp đồng** · **3.000 Job Card** · **6.000 mã phụ tùng** · 1 chiến dịch triệu hồi 50 VIN.

Tiêu chí: không VIN nào bị giữ/bán trùng khi test đồng thời; demo trọn luồng trên cùng một VIN; số tiền hợp đồng – thu chi hộ – quyết toán – claim khớp bảng đối chiếu; có báo cáo AI so với baseline.

---

## 3. Kiến trúc & bản đồ cổng

Nguồn: [README.md](README.md), [devops/docker/docker-compose.yml](devops/docker/docker-compose.yml), [frontend/packages/config/src/env.ts](frontend/packages/config/src/env.ts)

```
                    ┌──────────────────────────────────────────────┐
   Web (3 portal)   │  customer-portal  staff-portal  admin-portal │
   Mobile (Expo)    │  mobile-app (KTV / Cố vấn / Tư vấn)          │
                    └───────────────────┬──────────────────────────┘
                                        │ HTTP (axios) + WebSocket
                    ┌───────────────────▼──────────────────────────┐
                    │  api-gateway :8080  (dự kiến)                │
                    └───┬────────┬────────┬────────┬────────┬──────┘
        ┌───────────────┘        │        │        │        └────────────┐
  identity :8081          sales :8082  vehicle :8083  workshop :8084  parts :8085   finance :8086
   mekong_identity        mekong_sales mekong_vehicle mekong_workshop mekong_parts  mekong_finance
        │                      │            │             │  ▲ ws             │            │
        └──────────────────────┴────────────┴─────────────┴──┴───────────────┴────────────┘
                                    PostgreSQL 17 (:5432) · Redis (:6379)
                             ai-service :8000 (FastAPI + scikit-learn, không DB)
                             mockoon-oem :3001 (giả lập cổng hãng)
                             adminer :8087 (xem DB)
```

| Dịch vụ | Port compose | FE gọi | Database | Trạng thái code (nhánh hiện tại) |
|---|---|---|---|---|
| api-gateway | 8080 | `env.authApiUrl` | — | chỉ có class `main` |
| identity-service | 8081 | (qua gateway 8080) | `mekong_identity` | chỉ có class `main` |
| sales-service | 8082 | 8082 | `mekong_sales` | chỉ có class `main` |
| vehicle-service | 8083 | 8083 | `mekong_vehicle` | 1 entity + 1 repository |
| workshop-service | 8084 | 8084 + `ws://:8084` | `mekong_workshop` | **7 file**: Appointment CRUD + WebSocket (bản đầy đủ ở nhánh khác) |
| parts-service | 8085 | 8085 | `mekong_parts` | chỉ có class `main` |
| finance-service | 8086 | 8086 | `mekong_finance` | chỉ có class `main` |
| ai-service | 8000 | — | — | FastAPI heuristic (bản có model ở nhánh `ai-service`) |
| mockoon-oem | 3001 | — | — | 4 route giả lập hãng |

**4 API giả lập cổng hãng** ([devops/mockoon/oem-factory-mock.json](devops/mockoon/oem-factory-mock.json)): `GET /api/v1/oem/recalls`, `GET /api/v1/oem/incoming-vehicles`, `POST /api/v1/oem/warranty-claims`, `POST /api/v1/oem/parts-orders`.

---

## 4. Công nghệ & phiên bản

| Lớp | Công nghệ | Ghi chú |
|---|---|---|
| Backend | Java 21 LTS, Spring Boot **3.5.16**, Spring Web/WebSocket/Data JPA, Lombok | `spring-cloud 2024.0.0`, `jjwt 0.12.6`, `postgresql 42.7.7` ([backend/pom.xml](backend/pom.xml)) |
| CSDL | PostgreSQL **17** (alpine), Redis 7 | 6 DB tách rời, không FK xuyên DB |
| Frontend | React **19.3.0**, TypeScript **5.9.3**, Vite 6, React Router 7, TanStack Query 5, Zustand 5, Axios, RHF 7 + Zod 4, Tailwind 4 + shadcn/ui, lucide-react, date-fns 4 | monorepo npm workspaces ([frontend/package.json](frontend/package.json)) |
| Mobile | React Native + **Expo Router** + TypeScript | app riêng, không chia sẻ page với web |
| AI | Python 3.12, FastAPI, scikit-learn 1.7.2, pandas, joblib | Lead scoring + dự báo nhu cầu phụ tùng |
| Tích hợp/DevOps | Docker Compose, GitHub Actions, Mockoon 9 | 3 workflow CI (backend/frontend/ai) |

---

## 5. Cấu trúc repo & ownership

```
Mekong-Auto-Project/
├── backend/            7 module Maven (parent pom + common-library)
├── frontend/           monorepo: apps/{customer,staff,admin,mobile}-portal + packages/{7}
├── ai-service/         FastAPI (hiện chỉ main.py + 1 test)
├── mobile-app/         (hiện chỉ package.json — app thật ở nhánh mobile)
├── Data Mekong-Auto/   SQL Server (bản cũ, gốc) + postgresql/ (bản dùng thật) + migrations/
├── devops/             docker-compose, mockoon
├── .github/workflows/  backend-ci, frontend-ci, ai-ci
├── promt.md            bộ prompt 13 màn hình Customer Portal
└── docs *.md/*.docx    đề tài, role, thiết kế DB, API spec, quy ước FE, catalog ảnh
```

### Phân công 10 thành viên

| SV | Vai trò | Sản phẩm chính |
|---|---|---|
| SV01 | BA / Tech Lead | Kiến trúc, API contract, `common-library`, `api-gateway`, `identity-service` (RBAC + audit log) |
| SV02 | Backend Sales & CRM | `sales-service`: lead, lái thử, báo giá, hợp đồng, đặt cọc, thu chi hộ |
| SV03 | Backend Vehicle | `vehicle-service`: kho VIN, khóa giữ xe, PDI, xe đang về |
| SV04 | Backend Service & Warranty | `workshop-service`: hẹn, Job Card, 25 khoang, claim, triệu hồi |
| SV05 | Backend Parts | `parts-service`: 6.000 mã, bán quầy, xuất Job Card, tồn tối thiểu, backorder |
| SV06 | FE Sales & CRM (FE 1) | `staff-portal`: showroom, pipeline AI, VIN 360, báo giá, dashboard sales |
| SV07 | FE Service & Parts (FE 2) | `staff-portal`: cố vấn dịch vụ, kanban 25 khoang WS, QC, quyết toán |
| — | FE Parts (FE 3) | `staff-portal`: catalog, tồn kho, requisition, quầy, backorder |
| SV08 | Mobile | `mobile-app`: KTV chuyển trạng thái, cố vấn quét VIN + chụp ảnh |
| SV09 | Data / AI | `ai-service`: lead scoring Hot/Warm/Cold, dự báo phụ tùng, Precision/Recall |
| SV10 | QA / DevOps | Docker, CI/CD, Mockoon, test đồng thời giữ VIN |

> Lưu ý: tài liệu quy ước ghi FE 3 là "Parts" nhưng không gắn mã SV; README gộp FE Service & Parts cho SV07.

---

## 6. Cơ sở dữ liệu

Nguồn: [Tổng quan cơ sở dữ liệu Mekong Auto.md](Tổng%20quan%20cơ%20sở%20dữ%20liệu%20Mekong%20Auto.md), [thiết kế cơ sở dữ liệu .md](thiết%20kế%20cơ%20sở%20dữ%20liệu%20.md), [Data Mekong-Auto/postgresql/](Data%20Mekong-Auto/postgresql)

**34 bảng gốc + 12 bảng bổ sung qua migrations = 46 bảng**, chia 6 database:

| DB | Bảng | Nội dung |
|---|---|---|
| `mekong_identity` | 6 | `users`, `roles`, `permissions`, `user_roles`, `role_permissions`, `audit_logs` |
| `mekong_vehicle` | 3 (+2) | `vehicle_models`, `vehicle_variants`, `vehicle_inventory`, `vehicle_shipments`, `pdi_inspections` |
| `mekong_sales` | 7 (+3) | `customers`, `leads`, `test_drive_appointments`, `sales_quotations`, `sales_contracts`, `vehicle_handovers`, `vin_reservations`, `sales_contract_items`, `registration_expenses`, `bank_loan_dossiers` |
| `mekong_workshop` | 7 (+2) | `customer_vehicles`, `service_appointments`, `job_cards`, `service_quotations`, `service_bays` (seed 25 khoang), `job_tasks`, `qc_inspections`, `maintenance_packages`, `maintenance_package_items` |
| `mekong_parts` | 5 (+3) | `parts`, `part_inventory`, `job_card_parts`, `parts_purchase_orders`, `parts_po_items`, `part_substitutes`, `part_counter_sales`, `part_counter_sale_items` |
| `mekong_finance` | 6 (+2) | `invoices`, `invoice_items`, `transactions`, `warranty_records`, `recall_campaigns`, `recall_vins`, `customer_reviews`, `warranty_returned_parts` |

### Quy tắc nghiệp vụ then chốt ([thiết kế cơ sở dữ liệu .md:517](thiết%20kế%20cơ%20sở%20dữ%20liệu%20.md))

1. **Khóa VIN:** không cho `vin_reservations.status='LOCKED'` nếu `deposit_id` chưa trỏ tới `transactions.status='CONFIRMED'`; mỗi VIN tối đa 1 reservation LOCKED.
2. **Cổng bàn giao:** chỉ bàn giao khi `contract_status='FULLY_PAID'` (tổng giao dịch ≥ `total_price`) **và** `pdi_status='PASSED'`.
3. **Backorder tự động:** `quantity_requested > quantity_available` → `OUT_OF_STOCK` + bắn realtime cho Cố vấn dời lịch giao xe + đẩy yêu cầu cho Thủ kho tạo PO.
4. **Cổng QC:** không xuất hóa đơn `SERVICE_REPAIR`, không đóng Job Card sang `PAYMENT_PENDING/COMPLETED` nếu chưa có `qc_inspections.result='PASSED'`.

### Trạng thái nghiệp vụ (nguồn sự thật = backend)

- **Job Card:** `INTAKE → QUOTED → CUSTOMER_APPROVED → IN_PROGRESS → QC_PENDING → QC_PASSED → PAYMENT_PENDING → COMPLETED → CLOSED`
- **Job Task:** `PENDING → DISPATCHED → IN_PROGRESS → PAUSED → FINISHED` (FE gửi `COMPLETED`, backend chuẩn hóa thành `FINISHED`)
- **Appointment:** `BOOKED / ARRIVED / CANCELLED`; loại: `PERIODIC_MAINTENANCE / RECALL / GENERAL_REPAIR`
- **Báo giá xưởng:** `DRAFT / SENT_TO_CUSTOMER / PARTIALLY_APPROVED / APPROVED / REJECTED` (approve lại → 409)
- **VIN hold:** `HOLD_PENDING_DEPOSIT → DEPOSIT_CONFIRMED → CONTRACT_SIGNED → FULL_PAYMENT → DELIVERED / CANCELLED`
- **Lead:** `NEW / CONTACTED / TEST_DRIVEN / NEGOTIATING / WON / LOST` + `ai_score 0–100`, `HOT/WARM/COLD`

### Hai bộ script song song — cần biết để không nhầm

- `Data Mekong-Auto/0*.sql` (thư mục gốc): **T-SQL/SQL Server** (`USE`, `GO`, `NEWSEQUENTIALID`) — bản thiết kế ban đầu, **không dùng để chạy**.
- `Data Mekong-Auto/postgresql/*.sql` + `migrations/`: **bản PostgreSQL thật**, được `database-init` nạp tự động khi `docker compose up`.

---

## 7. Phân quyền (RBAC)

11 role (khớp mã trong DB, FE bỏ tiền tố `ROLE_`):
`CUSTOMER`, `CAR_SALES_STAFF`, `SERVICE_ADVISOR`, `FOREMAN_QC`, `TECHNICIAN`, `WAREHOUSE_STAFF`, `VEHICLE_WAREHOUSE`, `FINANCE_CASHIER`, `SYSTEM_ADMIN`, `GENERAL_MANAGER`, `SALES_MANAGER`.

**24 permission trong DB** ([Data Mekong-Auto/postgresql/01_identity.sql:78](Data%20Mekong-Auto/postgresql/01_identity.sql)): `IDENTITY_MANAGE`, `AUDIT_READ`, `AI_REPORT_READ`, `SALES_LEAD_MANAGE`, `TEST_DRIVE_MANAGE`, `SALES_QUOTE_CREATE`, `SALES_DISCOUNT_APPROVE`, `VIN_HOLD_CREATE`, `VIN_HOLD_OVERRIDE`, `VEHICLE_PDI`, `VEHICLE_INVENTORY_MANAGE`, `SERVICE_INTAKE`, `SERVICE_QUOTE_APPROVE`, `JOB_CARD_DISPATCH`, `JOB_TASK_UPDATE`, `QC_INSPECT`, `PARTS_STOCK_MANAGE`, `PARTS_ISSUE`, `PARTS_BACKORDER_CREATE`, `FINANCE_RECEIVE`, `INVOICE_CLEAR`, `CUSTOMER_PORTAL_READ`, `CUSTOMER_APPROVE_SERVICE`, `CUSTOMER_REVIEW_CREATE`.

Ánh xạ role → quyền đã seed sẵn đầy đủ trong `role_permissions` (idempotent). Cổng truy cập: 3 portal + app mobile theo bảng ở [các role và phân tích hệ thống phân quyền.md](các%20role%20và%20phân%20tích%20hệ%20thống%20phân%20quyền.md).

⚠️ **Xung đột cần xử lý:** [frontend/packages/auth/src/permissions.ts](frontend/packages/auth/src/permissions.ts) định nghĩa 12 quyền **khác hoàn toàn** (`LEAD_VIEW`, `LEAD_CREATE`, `QUOTE_CREATE`, `JOB_CARD_VIEW`, `PARTS_VIEW`, `PAYMENT_CONFIRM`, `USER_MANAGE`…) — không mã nào trùng với 24 mã của DB. Bảng `permissionsByRole` hiện **không được dùng ở đâu** (guard đọc `user.permissions` do backend trả), nên khi backend trả mã thật kiểu `SALES_LEAD_MANAGE` thì type `Permission` sẽ chặn/không khớp.

---

## 8. Frontend

Nguồn: [frontend/FOLDER.md](frontend/FOLDER.md), [frontend/FRONTEND_TEAM_CONVENTION.md](frontend/FRONTEND_TEAM_CONVENTION.md)

### 8.1 Monorepo

```
apps/     customer-portal · staff-portal · admin-portal · mobile-app
packages/ types · auth · api-client · ui · validation · config · test-utils · assets
```

- `@mekong/types` là **source of truth DTO**: `api`, `auth`, `vehicle`, `sales`, `workshop` (JobCard, JobTask, trạng thái), `parts`.
- `@mekong/auth`: `AuthProvider`, `useAuth()`, `Protected`, `RoleGuard`, `PermissionGuard`. Hiện session **chỉ nằm trong memory** (chưa lưu token, chưa hydration, chưa refresh) → F5 là mất đăng nhập.
- `@mekong/api-client`: `httpClient`, `apiEndpoints` — **mọi** call API phải đi qua đây (cấm axios/fetch trong component).
- `packages/ui` hiện **rỗng** (`export {}`) — chưa có Button/Input/Badge/Modal như tài liệu mô tả.
- `validation` đã có 4 bộ schema (auth/sales/service/parts) và export đủ qua `index.ts`; còn 1 dòng `export {}` + comment bị lỗi encoding ở đầu file (dọn khi sửa UTF-8).

### 8.2 Chia vùng làm việc (tránh conflict)

| Owner | Thư mục | Nghiệp vụ |
|---|---|---|
| FE 1 (SV06) | `pages/sales`, `features/sales`, `routes/sales-routes.tsx` | Showroom, lead pipeline + AI score, Customer 360, lái thử, báo giá lăn bánh, giữ VIN, hợp đồng, dashboard sales |
| FE 2 (SV07) | `pages/service`, `features/service`, `routes/service-routes.tsx` | Appointment, tiếp nhận (quét VIN, ảnh), Job Card, Kanban 25 khoang realtime, QC, claim, quyết toán |
| FE 3 | `pages/parts`, `features/parts`, `routes/parts-routes.tsx` | Catalog, tồn kho/min-stock, requisition, xuất kho, bán quầy, backorder, kiểm kê |
| Dùng chung (review chéo) | `packages/*`, `routes/staff-routes.tsx`, `layouts/`, `app/` | Không sửa lớn khi chưa thống nhất |

### 8.3 Bản đồ route

- `/customer/*`: vehicles, vehicles/:modelCode, test-drives, service-bookings, repair-tracking, warranty, reviews (7 nhóm + home).
- `/staff/{sales|service|parts}/*`: 7 + 10 + 8 màn hình theo quy ước.
- `/admin/*`: dashboard, users, roles, vehicles, reports, audit-logs, ai-metrics.
- Chi tiết từng route: [FRONTEND_TEAM_CONVENTION.md:585](frontend/FRONTEND_TEAM_CONVENTION.md).

### 8.4 Quy ước code (bắt buộc)

camelCase DTO · tiền là number, hiển thị `Intl.NumberFormat('vi-VN')` · ngày ISO-8601, hiển thị `date-fns` · không hard-code URL · TanStack Query cho server state · RHF + Zod cho form · loading bằng skeleton (không spinner) · error lấy `err.response?.data?.message` · UI duy nhất Tailwind + shadcn/ui, icon lucide-react · không Redux · WebSocket native, không Socket.IO.

### 8.5 Customer Portal — đã có đặc tả chi tiết

[promt.md](promt.md) (1.056 dòng) là bộ **13 prompt** copy-paste được: providers, PublicLayout, CustomerLayout, Home, VehicleCatalog, VehicleDetail, TestDrive, ServiceBooking, RepairTracking, VinLookup, Warranty, Review, Router. Có khối context chung (tech stack, types, env, 10 quy tắc code, danh sách việc bị cấm).

**Hiện trạng 09/11/2026:** đã dựng **đầy đủ giao diện Customer Portal** (11 màn hình + đăng nhập) theo hướng thiết kế Tesla/VinFast, dùng bộ ảnh thật trong `public/images` cho configurator màu xe. Chi tiết cấu trúc, route và cách thay mock bằng API thật: [frontend/apps/customer-portal/README.md](frontend/apps/customer-portal/README.md).

### 8.6 Tài nguyên hình ảnh

- **Ảnh gốc (bộ 1):** [frontend/public/images](frontend/public/images) — 303 file (232 jpg, 37 png, 22 jpeg, 8 pdf brochure). 3 dòng xe: Camry (4 phiên bản), Corolla Cross (4), Hilux (4).
- **Ảnh bộ 2 (mới, 09/11):** `Data Mekong-Auto/images_version2` — 225 file, có **xe đã cắt nền theo từng màu**; 7 thư mục phủ 12 phiên bản của **3 dòng xe** (Camry 4 bản, Corolla Cross 4, Hilux 4). Không commit (`.gitignore`) để tránh 65 MB trong repo.
- **Ảnh đã tối ưu cho web:** [frontend/apps/customer-portal/public/images/catalog](frontend/apps/customer-portal/public/images/catalog) — 79 file **WebP** (~8,2 MB): `cutout-*` (xe cắt nền), gallery theo từng bộ ngoại hình (`camry2024-*`, `cross2026-*`…), nội thất, tính năng, `hero-*`.
- Chi tiết + nguồn: [IMAGES_CATALOG.md](IMAGES_CATALOG.md) (bộ 1). Lưu ý tài liệu này ghi sai đường dẫn (`frontend/Images` — thực tế là `frontend/public/images`).

---

## 9. Backend — API đã đặc tả

[api_specialization_document.docx](api_specialization_document.docx) (đã trích ra [api_spec_extract.txt](api_spec_extract.txt)) đặc tả **workshop-service** base `http://localhost:8084`:

| Nhóm | Endpoint |
|---|---|
| Health | `GET /` |
| Appointments | `POST/GET /api/v1/services/appointments`, `GET ?vin=` |
| Job Cards | `POST /api/v1/services/job-cards`, `POST /from-appointment/{id}`, `GET`, `GET ?vin=`, `GET /{id}`, `PATCH /{id}/status` |
| Job Tasks | `POST/GET /job-cards/{id}/tasks`, `PATCH .../tasks/{taskId}/status`, `PATCH .../complete` |
| Quotations | `POST /job-cards/{id}/quotations?partsCost&taxRate`, `GET`, `PATCH /quotations/{id}/approve` |
| QC | `POST/GET /job-cards/{id}/qc-inspections` |
| Warranty | `POST/GET /api/v1/services/warranty-claims`, `GET ?vin=`, `PATCH /{id}/status` |

Công thức báo giá: `labor = Σ(standardLaborHours × hourlyRate)`; `tax = (labor + partsCost) × taxRate`; `grand = labor + partsCost + tax`.
Mã lỗi chuẩn: 200/201/400/404/409.

Phân hệ còn lại (identity, sales, vehicle, parts, finance) **chưa có đặc tả API** — đây là điểm nghẽn cho FE.

---

## 10. Thực trạng theo nhánh Git ⚠️ (quan trọng nhất)

Nhánh đang checkout (`feature/sv07-staff-portal`) **chỉ là bộ khung**. Code thật của từng mảng nằm trên nhánh riêng:

| Nhánh | Nội dung | Quy mô | Cập nhật cuối |
|---|---|---|---|
| `main` | khung + tài liệu + DB | 64 file | 04/11 |
| `project-structure` | khung ban đầu | 64 file | 03/11 |
| `feature/sv07-staff-portal` (đang dùng) | scaffold FE + Appointment slice | 1 commit ahead origin | 09/11 |
| `feature/workshop-service` | **workshop-service đầy đủ**: 7 controller, 7 entity, 7 repository, 6 service, DTO, exception, WebSocket, SecurityConfig | **34 file Java** | — |
| `test/integration` | test tích hợp workshop | 27 file Java | 03/11 |
| `feature/ai-service` | model thật: 5 notebook, pipeline train/evaluate, 2 file `.joblib`, mock CSV, pytest, README_AI + báo cáo đánh giá | 95 file | 07/11 |
| `feature/parts-backend` | parts-service: ApiResponse, GlobalExceptionHandler, CorsConfig, health DB, IT test, README chi tiết, CI riêng | 73 file | 09/11 |
| `feature/mobile-app` | Expo app hoàn chỉnh: 3 dashboard vai trò, camera quét VIN, WebSocket STOMP, token secure-store, design tokens | 129 file | 06/11 |
| `feature/sv06-sales-dashboard` | Sales dashboard + layout/header/sidebar sales + mock demo | 520 file | 07/11 |
| `feature/qa-devops` | docker-compose + 3 workflow CI + mockoon | 66 file | 06/11 |

→ **Muốn thấy/hiểu code thật phải `git fetch` + checkout/merge nhánh tương ứng.** Nhánh hiện tại không đại diện cho tiến độ dự án.

---

## 11. AI Service

- **Bản trong nhánh hiện tại:** [ai-service/app/main.py](ai-service/app/main.py) — FastAPI + heuristic cộng điểm (test drive +0.4, >3 tương tác +0.2, liên hệ ≤2 ngày +0.15, trade-in +0.05), trả `probability`, `segment`, `recommended_action`. **Chưa load model.**
- **Bản thật (nhánh `ai-service`):** pipeline scikit-learn (`lead_scoring_random_forest_pipeline.joblib`), feature engineering, train/evaluate, API load artifact, pytest.
- **Business rule AI:** label `converted` suy từ hợp đồng có `signed_at` (không dùng `lead_status`); **không** dùng `lead_id/customer_id/signed_at` hay dữ liệu sau khi ký làm feature (chống leakage).
- **Kết quả trên mock data:** baseline accuracy 0.80 nhưng precision/recall = 0; Logistic balanced F1 0.305; **RandomForest balanced + threshold 0.10: recall 0.917, precision 0.193, F1 0.319**. Kết luận: ưu tiên Recall, dữ liệu mock còn quá khó dự đoán, chưa đủ cơ sở khẳng định hiệu quả production.
- Dự báo nhu cầu phụ tùng: mới ở mức định hướng, chưa có model.

---

## 12. Mobile app

Expo Router + TypeScript, 3 vai trò, ngôn ngữ "Luxury Minimalist":

- **Cố vấn dịch vụ:** quét VIN bằng camera, cảnh báo triệu hồi tự động, checklist tiếp nhận (ODO ≥ `current_mileage`, mốc 5k/10k/20k/40k km, mức nhiên liệu, ảnh trầy xước), tạo Job Card.
- **Kỹ thuật viên:** danh sách task theo 25 khoang, chuyển trạng thái DISPATCHED → IN_PROGRESS → PAUSED → FINISHED, nghe WebSocket `/ws/service-progress`.
- **Tư vấn bán hàng:** lead + AI score (HOT/WARM/COLD), tìm VIN có debounce, đặt lái thử kèm ảnh bằng lái (NOT NULL), khóa giữ VIN chống trùng, báo giá lăn bánh (thuế trước bạ 10%, hạn mức chiết khấu 20 triệu → cờ cần manager duyệt).
- Hạ tầng: `axiosClient` gắn Bearer JWT qua `expo-secure-store`, `socketService` STOMP, design tokens, `LuxuryModal`, `ImageViewer` zoom, pull-to-refresh.

---

## 13. DevOps & CI

- `docker-compose`: postgres 17 + `database-init` (tự tạo 6 DB, nạp schema + migrations idempotent) + adminer + redis + mockoon + 7 backend + ai-service.
- **CI hiện tại:**
  - `backend-ci.yml`: JDK 21 + `mvn clean compile test`.
  - `ai-ci.yml`: Python 3.12 + pytest.
  - `frontend-ci.yml`: **chỉ chạy `npm install --package-lock-only || true`** — không lint/type-check/build/test ⇒ gần như vô hiệu.
- Thiếu: workflow nào chạy `docker compose`, không có smoke test tích hợp, không có E2E Playwright (dù Playwright đã khai báo trong devDependencies).

---

## 14. Bảng trạng thái tổng hợp

| Hạng mục | Trạng thái | Ghi chú |
|---|---|---|
| Tài liệu nghiệp vụ, role, DB, API | 🟢 Khá đầy đủ | DB design 531 dòng + business rules; API spec chỉ cho workshop |
| Schema PostgreSQL 6 DB | 🟢 Xong | 34 bảng + 12 bảng migration, seed sẵn 25 khoang |
| Dữ liệu mẫu/seed | 🔴 Chưa có | 0 bản ghi; cần 300 VIN/1.000 lead/6.000 part để nghiệm thu |
| identity-service | 🔴 Chưa code | chỉ class `main`; chưa JWT, chưa RBAC runtime, chưa audit log |
| api-gateway | 🔴 Chưa code | chưa routing/filter |
| sales-service | 🔴 Chưa code | — |
| vehicle-service | 🟡 Khung | entity + repository, chưa controller/service; chưa có khóa giữ VIN |
| workshop-service | 🟢 Bản đầy đủ ở nhánh `feature/workshop-service` | local chỉ có Appointment |
| parts-service | 🟡 Khung ở nhánh `feature/parts-backend` | health check + response chuẩn + IT test |
| finance-service | 🔴 Chưa code | — |
| AI service | 🟡 Model + báo cáo có ở nhánh `ai-service` | local là heuristic; chưa dự báo phụ tùng |
| Customer portal | 🟢 Giao diện hoàn chỉnh | 11 màn hình + login, configurator màu từ ảnh thật; dữ liệu/API còn mock |
| Staff portal | 🟡 Scaffold + Sales dashboard | routes/features còn rỗng; Sales dashboard ở nhánh SV06 |
| Admin portal | 🔴 Chỉ scaffold | — |
| Mobile app | 🟢 Ở nhánh `feature/mobile-app` | 3 vai trò chạy được |
| Shared FE packages | 🟡 Types/auth/config/api-client có; **ui rỗng** | thiếu interceptor token/refresh |
| Realtime WebSocket | 🟡 Có config + endpoint `/ws/service-progress` | chưa nối FE (features/service/websocket rỗng) |
| Test | 🔴 Gần như trống | 1 pytest cho AI; FE tests/ toàn `.gitkeep`; Playwright chưa dùng |
| CI/CD | 🟡 Có 3 workflow | frontend CI vô hiệu; chưa có CD |

---

## 15. Vấn đề & rủi ro kỹ thuật (đã kiểm chứng trong repo)

| # | Vấn đề | Bằng chứng | Ảnh hưởng | Hướng xử lý |
|---|---|---|---|---|
| 1 | Code phân tán 8 nhánh, nhánh chính chỉ là khung | `git log`, so sánh số file từng nhánh | Không ai chạy được bản "đầy đủ"; demo rủi ro | Chốt lịch merge: workshop → parts → ai → mobile → sales → qa-devops → dev |
| 2 | 6/7 backend service **không có `application.yml`** ⇒ mặc định port 8080 | chỉ workshop có `application.yml` | Chạy local/compose sẽ đụng port, service không lên đúng 8081–8086 | Tạo `application.yml` chuẩn (port, datasource, ddl-auto=validate) cho từng service |
| 3 | `docker-compose` build `Dockerfile` không tồn tại | chỉ `backend/workshop-service/Dockerfile`; `ai-service` không có Dockerfile ở bất kỳ nhánh nào | `docker compose up` fail ở 6 service + AI | Viết Dockerfile đa tầng cho từng module (hoặc 1 Dockerfile tham số hóa bằng ARG) |
| 4 | Permission FE ≠ DB | [permissions.ts](frontend/packages/auth/src/permissions.ts) 12 mã vs DB 24 mã | Guard FE luôn sai; backend check quyền sẽ 403 | Sinh `permissions.ts` từ seed DB, hoặc đổi FE sang dùng nguyên 24 mã |
| 5 | `workshop-service/application.yml` trỏ DB sai và `ddl-auto: update` | `.../mekong_auto_db`, `ddl-auto: update` | Sai DB khi chạy local; Hibernate tự sửa schema → lệch thiết kế | Sửa URL `mekong_workshop`, đổi `validate` |
| 6 | Không có dữ liệu seed | mọi bảng 0 dòng | Không thể demo/nghiệm thu theo quy mô đề bài | Script seed có kiểm soát (VIN unique, lead score, 6000 parts, 50 VIN recall) |
| 7 | Lỗi encoding UTF-8 ở 22 file FE | vd. `frontend/README.md`, `FOLDER.md`, `http-client.ts`, `sales-routes.tsx` hiển thị `Ã`, `áº`, `â€` | Text tiếng Việt bị hỏng khi review/merge | Re-save UTF-8 (không BOM), thêm `.gitattributes` `*.ts text eol=lf working-tree-encoding=UTF-8` |
| 8 | Hai bộ script SQL gây nhầm | `Data Mekong-Auto/*.sql` (T-SQL) vs `postgresql/*.sql` | Người mới chạy sai script | Chuyển bản T-SQL vào `legacy/` + ghi rõ trong README |
| 9 | `packages/ui` rỗng nhưng tài liệu yêu cầu shadcn/ui dùng chung | `packages/ui/src/index.ts` chỉ `export {}` | Mỗi FE sẽ tự viết component → lệch UI | Bổ sung Button/Input/Badge/Modal/Table/Skeleton trước khi làm màn hình |
| 10 | `http-client` chưa có interceptor token/refresh | comment "sẽ được thêm sau" | Không gọi được API có auth | Implement interceptor + refresh 1 lần + logout khi fail (đúng §17.4 quy ước) |
| 11 | `validation` khai báo `zod ^3.0.0` nhưng root dùng `zod ^4.6.7` | 2 `package.json` | Có thể lỗi type/runtime | Thống nhất zod 4 |
| 12 | Frontend CI vô hiệu | `.github/workflows/frontend-ci.yml` | Không chặn được code lỗi | Thêm `lint`, `type-check`, `test`, `build` (đã chạy được: `npm run type-check --workspace=apps/staff-portal` pass) |
| 13 | FE `staff-portal/package.json` không khai báo react-router-dom/tanstack query/axios | chỉ 4 `@mekong/*` | Phụ thuộc hoisting ngầm, dễ vỡ khi build riêng | Khai báo tường minh dependency dùng trực tiếp |
| 14 | `IMAGES_CATALOG.md` ghi sai đường dẫn ảnh | `frontend/Images` vs thực tế `frontend/public/images` | Code tham chiếu sai | Cập nhật tài liệu/catalog |
| 15 | Chưa có API spec cho 5 service còn lại | chỉ có docx workshop | FE phải tự suy diễn DTO (vi phạm quy ước §16.2) | Mỗi owner viết contract OpenAPI ngắn + DTO vào `@mekong/types` |
| 16 | Chưa có test đồng thời giữ VIN (yêu cầu nghiệm thu) | không có test nào | Không chứng minh được tiêu chí "không bán trùng" | Viết integration test 2 luồng giữ cùng VIN + pessimistic lock `FOR UPDATE` |

---

## 16. Lộ trình gợi ý (thứ tự thực dụng)

1. **Hợp nhất**: merge `feature/workshop-service` (đã có 34 file) → `feature/parts-backend` → `feature/ai-service` → `feature/mobile-app` → `feature/sv06-sales-dashboard` → `feature/qa-devops`. Merge nhỏ, mỗi lần chạy `mvn -q -DskipTests package` + `npm run type-check`.
2. **Làm cho hệ thống chạy được**: bổ sung `application.yml` (port + datasource + `ddl-auto=validate`) và Dockerfile cho 6 service; sửa `mekong_auto_db` → `mekong_workshop`; `docker compose up` → kiểm tra 6 health check.
3. **Seed data** theo đúng quy mô nghiệm thu (300 VIN, 1.000 lead, 200 hợp đồng, 3.000 Job Card, 6.000 parts, 1 chiến dịch 50 VIN) — ưu tiên VIN + parts + lead vì 3 tình huống demo phụ thuộc vào chúng.
4. **Đồng bộ RBAC**: một nguồn duy nhất cho permission (DB → sinh TS), cập nhật `packages/auth`, thêm interceptor JWT trong `http-client`.
5. **Dựng `packages/ui`** (Button, Input, Badge, Modal, Table, Skeleton, EmptyState) để 3 FE dùng chung trước khi làm màn hình.
6. **Làm FE theo thứ tự giá trị demo**: Kanban 25 khoang + Job Card (FE 2) → lead pipeline + báo giá (FE 1) → parts catalog/quầy (FE 3) → customer portal theo 13 prompt trong [promt.md](promt.md) → admin.
7. **Siết chất lượng**: bật lint/type-check/test/build trong `frontend-ci.yml`, viết test giữ VIN đồng thời, 1 E2E Playwright cho luồng VIN end-to-end.

---

## 17. Bản đồ tài liệu — đọc gì khi cần gì

| Cần tìm | Đọc file |
|---|---|
| Đề bài, phạm vi, tiêu chí nghiệm thu, phân công | [Mekong Auto Project đề tài .docx](Mekong%20Auto%20Project%20đề%20tài%20.docx) |
| Kiến trúc, công nghệ, port, lệnh chạy | [README.md](README.md) |
| Thiết kế bảng/cột/khóa, quy tắc nghiệp vụ | [thiết kế cơ sở dữ liệu .md](thiết%20kế%20cơ%20sở%20dữ%20liệu%20.md) |
| Tóm tắt nhanh 6 DB | [Tổng quan cơ sở dữ liệu Mekong Auto.md](Tổng%20quan%20cơ%20sở%20dữ%20liệu%20Mekong%20Auto.md) |
| Role, quyền, cổng truy cập | [các role và phân tích hệ thống phân quyền.md](các%20role%20và%20phân%20tích%20hệ%20thống%20phân%20quyền.md), [tổng kết các role.md](tổng%20kết%20các%20role.md) |
| API workshop (endpoint, payload, enum, mã lỗi) | [api_specialization_document.docx](api_specialization_document.docx) / bản trích [api_spec_extract.txt](api_spec_extract.txt) |
| Quy ước FE, ownership, route, trạng thái, checklist | [frontend/FRONTEND_TEAM_CONVENTION.md](frontend/FRONTEND_TEAM_CONVENTION.md) |
| Cây thư mục FE, ranh giới 3 phân hệ | [frontend/FOLDER.md](frontend/FOLDER.md) |
| Prompt sinh 13 màn hình Customer Portal | [promt.md](promt.md) |
| Ảnh catalog xe + nguồn | [IMAGES_CATALOG.md](IMAGES_CATALOG.md) |
| Chức năng phụ tùng & role | [Phần chức năng phụ tùng.docx](Phần%20chức%20năng%20phụ%20tùng.docx) |
| Nghiệp vụ dịch vụ, API contract SV04–SV07 | [ROLE DỊCH VỤ.docx](ROLE%20DỊCH%20VỤ.docx) |
| Nghiệp vụ sales & 3 role sales | [Role của Sale.docx](Role%20của%20Sale.docx) |
| Hạ tầng chạy local | [devops/docker/docker-compose.yml](devops/docker/docker-compose.yml), [frontend/SETUP.md](frontend/SETUP.md) |
| Chạy nhanh AI / workshop | `ai-service/README_AI.md`, `backend/workshop-service/appointment-feature.md` (trên nhánh tương ứng) |
