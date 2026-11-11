# TÀI LIỆU CẤU TRÚC THƯ MỤC FRONTEND MEKONG AUTO

> **Phiên bản:** 1.0.0  
> **Kiến trúc:** Monorepo (npm workspaces)  
> **Công nghệ chủ đạo:** React 19, TypeScript, Vite 6, Tailwind CSS v4, React Router 7, TanStack Query, React Hook Form, Zod

---

## 1. TỔNG QUAN HỆ THỐNG FRONTEND

Dự án Frontend của Mekong Auto được thiết kế theo mô hình **Monorepo** chia tách thành:

- **`packages/*`**: Các thư viện hạt nhân dùng chung (Core packages) như types, authentication, UI components, api client, validation schema, config.
- **`apps/*`**: Các ứng dụng đầu cuối độc lập phục vụ từng nhóm đối tượng người dùng (Khách hàng, Nhân viên đại lý 3S, Ban giám đốc / Quản trị viên, Ứng dụng di động).

```mermaid
graph TD
    subgraph Packages ["Thư viện Dùng Chung (packages/*)"]
        Types["@mekong/types"]
        Auth["@mekong/auth"]
        ApiClient["@mekong/api-client"]
        UI["@mekong/ui"]
        Validation["@mekong/validation"]
        Config["@mekong/config"]
        TestUtils["@mekong/test-utils"]
    end

    subgraph Apps ["Ứng dụng Đầu Cuối (apps/*)"]
        CustomerPortal["apps/customer-portal<br/>(Cổng Khách Hàng)"]
        StaffPortal["apps/staff-portal<br/>(Cổng Nhân Viên 3S)"]
        AdminPortal["apps/admin-portal<br/>(Cổng Quản Trị & Điều Hành)"]
        MobileApp["apps/mobile-app<br/>(Kỹ thuật viên / Cố vấn)"]
    end

    Types --> StaffPortal
    Types --> CustomerPortal
    Types --> AdminPortal
    Types --> MobileApp

    Auth --> StaffPortal
    Auth --> CustomerPortal
    Auth --> AdminPortal

    ApiClient --> StaffPortal
    ApiClient --> CustomerPortal
    ApiClient --> AdminPortal

    UI --> StaffPortal
    UI --> CustomerPortal
    UI --> AdminPortal

    Validation --> StaffPortal
    Validation --> CustomerPortal
```

---

## 2. SƠ ĐỒ CÂY THƯ MỤC CHI TIẾT (TREE VIEW)

```text
frontend/
├── .editorconfig                   # Cấu hình chuẩn hóa định dạng dòng/khoảng trắng cho editor
├── .env                            # Biến môi trường cục bộ (không commit Git)
├── .env.example                    # Mẫu biến môi trường các API Microservices
├── .prettierignore                 # Bỏ qua định dạng Prettier cho build/node_modules
├── eslint.config.js                # Cấu hình ESLint flat config toàn dự án
├── package.json                    # Khai báo Monorepo root, npm workspaces và scripts chung
├── package-lock.json               # Khóa phiên bản dependency đồng nhất
├── prettier.config.js              # Quy chuẩn format code (dấu nháy, tab, xuống dòng)
├── README.md                       # Giới thiệu tổng quan và lệnh khởi động nhanh
├── SETUP.md                        # Hướng dẫn setup máy phát triển chi tiết từ A-Z
├── tsconfig.base.json              # Cấu hình TypeScript base dùng chung cho các sub-packages
├── tsconfig.json                   # TypeScript config root
│
├── packages/                       # CÁC THƯ VIỆN DÙNG CHUNG TOÀN HỆ THỐNG
│   ├── api-client/                 # Client gọi HTTP REST API chuẩn hóa
│   │   ├── src/
│   │   │   ├── endpoints.ts        # Ánh xạ URL các microservices (auth, sales, vehicle, workshop, parts, finance)
│   │   │   ├── http-client.ts      # Cấu hình Axios instance, Bearer token, interceptor
│   │   │   └── index.ts            # Entrypoint export của @mekong/api-client
│   │   ├── package.json
│   │   └── tsconfig.json
│   │
│   ├── assets/                     # Tài nguyên đồ họa vector, logo, icon dùng chung
│   │   ├── package.json
│   │   └── tsconfig.json
│   │
│   ├── auth/                       # Phân quyền, kiểm soát truy cập và phiên đăng nhập
│   │   ├── src/
│   │   │   ├── roles.ts            # Định nghĩa 11 Role trong hệ thống Mekong Auto
│   │   │   ├── permissions.ts      # Danh sách Permission chi tiết và bảng ánh xạ Role -> Permissions
│   │   │   ├── session.tsx         # AuthContext, Provider và hook useAuth()
│   │   │   ├── guards.tsx          # Component bảo vệ: Protected, RoleGuard, PermissionGuard
│   │   │   └── index.ts            # Entrypoint export của @mekong/auth
│   │   ├── package.json
│   │   └── tsconfig.json
│   │
│   ├── config/                     # Quản lý nạp biến môi trường và cấu hình tĩnh
│   │   ├── src/
│   │   │   ├── env.ts              # Trình đọc an toàn import.meta.env với fallback mặc định
│   │   │   └── index.ts            # Export appConfig, env
│   │   ├── package.json
│   │   └── tsconfig.json
│   │
│   ├── test-utils/                 # Công cụ phục vụ viết Unit & Integration Test
│   │   ├── src/
│   │   │   └── index.ts            # Custom test render, mock providers, test setup
│   │   ├── package.json
│   │   └── tsconfig.json
│   │
│   ├── types/                      # SINGLE SOURCE OF TRUTH VỀ DTO & DATA MODELS
│   │   ├── src/
│   │   │   ├── api.ts              # ApiResponse chuẩn, phân trang, cấu trúc lỗi
│   │   │   ├── auth.ts             # CurrentUser, AuthSession, AuthToken
│   │   │   ├── vehicle.ts          # VehicleModel, VehicleVariant, VehicleInventory (VIN, PDI)
│   │   │   ├── sales.ts            # Customer, Lead, SalesQuotation, LeadScore
│   │   │   ├── workshop.ts         # JobCardStatus, JobTaskStatus, ServiceAppointment, JobCard, JobTask
│   │   │   ├── parts.ts            # Part, PartInventory, Backorder, MinStock
│   │   │   └── index.ts            # Entrypoint export của @mekong/types
│   │   ├── package.json
│   │   └── tsconfig.json
│   │
│   ├── ui/                         # DESIGN SYSTEM / UI COMPONENT KIT TÁI SỬ DỤNG
│   │   ├── src/
│   │   │   └── index.ts            # Nơi tập hợp Button, Input, Modal, Table, Badge...
│   │   ├── package.json
│   │   └── tsconfig.json
│   │
│   └── validation/                 # SCHEMA VALIDATION DÙNG ZOD
│       ├── src/
│       │   ├── auth-schemas.ts     # Schema validate form đăng nhập, đổi mật khẩu
│       │   ├── sales-schemas.ts    # Schema validate Lead, Quotation
│       │   ├── service-schemas.ts  # Schema validate Lịch hẹn, Job Card, Task
│       │   ├── parts-schemas.ts    # Schema validate Đặt hàng Backorder, Kiểm kho
│       │   └── index.ts            # Entrypoint export của @mekong/validation
│       ├── package.json
│       └── tsconfig.json
│
├── apps/                           # CÁC ỨNG DỤNG FRONTEND (PORTALS)
│   ├── customer-portal/            # CỔNG KHÁCH HÀNG (Bán lẻ xe, đặt lịch dịch vụ, sổ bảo hành)
│   │   ├── src/
│   │   │   ├── app/                # Cấu hình app, global providers cho customer
│   │   │   ├── features/           # Các chức năng của khách hàng (tra cứu xe, sổ bảo dưỡng)
│   │   │   ├── layouts/            # Giao diện khung
│   │   │   │   ├── CustomerLayout.tsx # Khung layout khi khách đã đăng nhập
│   │   │   │   └── PublicLayout.tsx   # Khung layout trang chủ/tra cứu công khai
│   │   │   ├── pages/              # Trang giao diện portal khách
│   │   │   ├── routes/             # Cấu hình tuyến đường URL của khách
│   │   │   │   └── customer-routes.tsx
│   │   │   ├── styles/             # Stylesheet cục bộ
│   │   │   ├── App.tsx             # Root component của Customer Portal
│   │   │   └── main.tsx            # Điểm khởi chạy React DOM
│   │   ├── index.html
│   │   ├── package.json
│   │   ├── tsconfig.json
│   │   └── vite.config.ts
│   │
│   ├── admin-portal/               # CỔNG QUẢN TRỊ & ĐIỀU HÀNH (Admin, Ban giám đốc)
│   │   ├── src/
│   │   │   ├── app/                # Cấu hình app, providers
│   │   │   ├── features/           # Phân quyền tài khoản RBAC, Audit logs, Báo cáo KPI 3S, Thống kê AI
│   │   │   ├── layouts/
│   │   │   │   └── AdminLayout.tsx # Sidebar quản trị hệ thống, Header profile
│   │   │   ├── pages/              # Màn hình quản trị, dashboard giám đốc
│   │   │   ├── routes/
│   │   │   │   └── index.ts        # Tuyến đường adminRoutes
│   │   │   ├── App.tsx
│   │   │   └── main.tsx
│   │   ├── index.html
│   │   ├── package.json
│   │   ├── tsconfig.json
│   │   └── vite.config.ts
│   │
│   ├── mobile-app/                 # ỨNG DỤNG DI ĐỘNG (Dành cho Kỹ thuật viên & Cố vấn tiếp nhận xe)
│   │   ├── src/
│   │   │   ├── app/                # Mobile app state & navigation
│   │   │   ├── features/           # Chức năng quét mã VIN, nhận việc khoang xưởng
│   │   │   ├── navigation/         # Mobile navigator
│   │   │   ├── screens/            # Các màn hình app mobile
│   │   │   ├── shared/             # Components native dùng chung
│   │   │   ├── App.tsx             # Root component mobile
│   │   │   └── README.md           # Hướng dẫn triển khai mobile app (Expo / React Native)
│   │   ├── package.json
│   │   └── tsconfig.json
│   │
│   └── staff-portal/               # CỔNG TÁC NGHIỆP ĐẠI LÝ 3S (NƠI 3 FE LÀM VIỆC CHÍNH)
│       ├── src/
│       │   ├── app/
│       │   │   ├── app-config.ts   # Cấu hình tên app, URL mặc định (/staff)
│       │   │   └── providers.tsx   # Tích hợp AuthProvider, QueryClientProvider, ToastProvider
│       │   │
│       │   ├── layouts/            # KHUNG GIAO DIỆN CHUNG CỦA NHÂN VIÊN
│       │   │   ├── StaffLayout.tsx # Layout tổng bao gồm Sidebar và Header
│       │   │   ├── StaffHeader.tsx # Header hiển thị thông tin user, thông báo, nút logout
│       │   │   └── StaffSidebar.tsx# Sidebar điều hướng động theo Quyền/Role của nhân viên
│       │   │
│       │   ├── pages/              # CÁC TRANG MÀN HÌNH THEO PHÂN HỆ
│       │   │   ├── DashboardPage.tsx # Màn hình Dashboard tổng quan khi mới đăng nhập
│       │   │   ├── sales/          # [FE 1] Các trang quản lý khách hàng tiềm năng, báo giá, xe mới
│       │   │   ├── service/        # [FE 2] Các trang tiếp nhận xe, điều phối xưởng, lệnh sửa chữa
│       │   │   └── parts/          # [FE 3] Các trang danh mục kho phụ tùng, cấp phát, đặt hàng bù
│       │   │
│       │   ├── routes/             # CẤU HÌNH TUYẾN ĐƯỜNG RIÊNG TỪNG PHÂN HỆ
│       │   │   ├── staff-routes.tsx   # File router master ghép nối toàn bộ routes
│       │   │   ├── sales-routes.tsx   # [FE 1 SỞ HỮU] Định nghĩa các route nghiệp vụ Sales
│       │   │   ├── service-routes.tsx # [FE 2 SỞ HỮU] Định nghĩa các route nghiệp vụ Service
│       │   │   └── parts-routes.tsx   # [FE 3 SỞ HỮU] Định nghĩa các route nghiệp vụ Parts
│       │   │
│       │   ├── shared/             # Tiện ích, component nội bộ dùng chung giữa các phân hệ của staff
│       │   │
│       │   └── features/           # KHÔNG GIAN PHÁT TRIỂN MODULE ĐỘC LẬP
│       │       ├── dashboard/      # Widgets biểu đồ thống kê chung tại trang chủ staff
│       │       │
│       │       ├── sales/          # [FE 1 - PHÂN HỆ SALES / CRM]
│       │       │   ├── components/ # Component UI riêng của Sales (LeadCard, QuotationBuilder...)
│       │       │   ├── hooks/      # Hooks nghiệp vụ Sales (useLeads, useCreateQuotation...)
│       │       │   ├── mocks/      # Dữ liệu giả lập MSW khi chưa có backend sales-service
│       │       │   ├── schemas/    # Schema validate form riêng của Sales
│       │       │   ├── services/   # Hàm gọi API microservice Sales/Vehicle
│       │       │   ├── types.ts    # Type/DTO nội bộ cục bộ cho Sales
│       │       │   ├── index.ts    # Public export của module Sales
│       │       │   └── __tests__/  # Unit test của module Sales
│       │       │
│       │       ├── service/        # [FE 2 - PHÂN HỆ WORKSHOP SERVICE / DỊCH VỤ XƯỞNG]
│       │       │   ├── components/ # Component UI xưởng (KanbanBoard, BayPicker, TaskTimer...)
│       │       │   ├── hooks/      # Hooks xưởng (useJobCards, useAssignTechnician...)
│       │       │   ├── mocks/      # Dữ liệu giả lập MSW cho workshop-service
│       │       │   ├── schemas/    # Schema validate tiếp nhận xe, lập biên bản hỏng hóc
│       │       │   ├── services/   # Hàm gọi API workshop-service
│       │       │   ├── websocket/  # Kết nối WebSocket cập nhật realtime bảng Kanban xưởng
│       │       │   ├── shared/     # Helper dùng riêng giữa các chức năng con của Service
│       │       │   ├── index.ts    # Public export của module Service
│       │       │   └── __tests__/  # Unit test của module Service
│       │       │
│       │       └── parts/          # [FE 3 - PHÂN HỆ PARTS / PHỤ TÙNG KHO]
│       │           ├── components/ # Component kho phụ tùng (StockTable, IssueModal...)
│       │           ├── hooks/      # Hooks kho (usePartsStock, useIssueParts, useBackorders...)
│       │           ├── mocks/      # Dữ liệu giả lập MSW cho parts-service
│       │           ├── schemas/    # Schema validate đơn nhập/xuất kho, đặt hàng bù
│       │           ├── services/   # Hàm gọi API parts-service
│       │           ├── index.ts    # Public export của module Parts
│       │           └── __tests__/  # Unit test của module Parts
│       │
│       ├── App.tsx                 # Root component nạp Provider và Layout
│       ├── main.tsx                # Entry point gắn vào index.html
│       ├── index.html
│       ├── package.json
│       ├── tsconfig.json
│       └── vite.config.ts
│
├── public/                         # TÀI NGUYÊN TĨNH CÔNG KHAI
│   └── images/                     # Kho ảnh xe thực tế theo mẫu & phiên bản
│       ├── Toyota_Camry/           # Ảnh nội ngoại thất, màu sắc Camry
│       ├── Toyota_Corolla_Cross/   # Ảnh Corolla Cross
│       └── Toyota_Hilux/           # Ảnh Hilux
│
└── tests/                          # TẦNG KIỂM THỬ TỔNG HỢP TOÀN DỰ ÁN
    ├── e2e/                        # Kịch bản kiểm thử E2E xuyên suốt bằng Playwright
    ├── integration/                # Kiểm thử tích hợp màn hình với API thật/Mockoon
    ├── fixtures/                   # Dữ liệu mẫu JSON để test
    └── README.md                   # Hướng dẫn chạy và chuẩn bị test
```

---

## 3. PHÂN ĐỊNH RANH GIỚI GIỮA 3 PHÂN HỆ: SALES, SERVICE, PARTS

Cổng tác nghiệp nhân viên (`apps/staff-portal`) là nơi tập trung nghiệp vụ của cả 3 lập trình viên Frontend (**FE 1: Sales**, **FE 2: Service**, **FE 3: Parts**). Để tránh xung đột git, bảo đảm tính độc lập module và dễ bảo trì, cấu trúc được phân định ranh giới rõ ràng như sau:

### 3.1. Bảng phân định trách nhiệm

| Tiêu chí                            | FE 1 - SALES (Kinh doanh)                                                                                              | FE 2 - SERVICE (Dịch vụ Xưởng)                                                                                                                          | FE 3 - PARTS (Phụ tùng Kho)                                                                                                                       |
| :---------------------------------- | :--------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------ | :------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Phụ trách chính**                 | Nghiệp vụ CRM, Quản lý Khách hàng tiềm năng, Lái thử, Báo giá xe & Lăn bánh, Giữ số VIN, Hợp đồng bán xe, Bàn giao xe. | Nghiệp vụ tiếp nhận xe, Lập lệnh sửa chữa (Job Card), Điều phối khoang & kỹ thuật viên, Bảng Kanban realtime, Kiểm tra chất lượng (QC), Claim bảo hành. | Tra cứu danh mục phụ tùng chính hãng, Quản lý tồn kho & vị trí bin/kệ, Cấp phát vật tư cho lệnh sửa chữa xưởng, Đặt hàng bù (Backorder) lên hãng. |
| **Vai trò người dùng (Roles)**      | `CAR_SALES_STAFF`, `SALES_MANAGER`                                                                                     | `SERVICE_ADVISOR`, `FOREMAN_QC`, `TECHNICIAN`                                                                                                           | `WAREHOUSE_STAFF`                                                                                                                                 |
| **Thư mục Module riêng**            | `apps/staff-portal/src/features/sales/`                                                                                | `apps/staff-portal/src/features/service/`                                                                                                               | `apps/staff-portal/src/features/parts/`                                                                                                           |
| **Thư mục Màn hình (Pages)**        | `apps/staff-portal/src/pages/sales/`                                                                                   | `apps/staff-portal/src/pages/service/`                                                                                                                  | `apps/staff-portal/src/pages/parts/`                                                                                                              |
| **File Route riêng**                | `apps/staff-portal/src/routes/sales-routes.tsx`                                                                        | `apps/staff-portal/src/routes/service-routes.tsx`                                                                                                       | `apps/staff-portal/src/routes/parts-routes.tsx`                                                                                                   |
| **Microservices Backend giao tiếp** | `salesApiUrl` (Port 8082)<br/>`vehicleApiUrl` (Port 8083)<br/>AI Service (Lead scoring)                                | `workshopApiUrl` (Port 8084)<br/>`vehicleApiUrl` (Port 8083)<br/>WebSocket realtime (`wsUrl` Port 8084)                                                 | `partsApiUrl` (Port 8085)                                                                                                                         |
| **Quyền hạt nhân (Permissions)**    | `LEAD_VIEW`, `LEAD_CREATE`, `LEAD_UPDATE`, `QUOTE_CREATE`, `QUOTE_APPROVE`                                             | `JOB_CARD_VIEW`, `JOB_CARD_UPDATE`, `QUOTE_CREATE`                                                                                                      | `PARTS_VIEW`, `PARTS_ISSUE`, `BACKORDER_CREATE`                                                                                                   |

---

### 3.2. Ranh giới vùng code riêng (Private Boundaries)

Mỗi FE chỉ được phép tạo mới và chỉnh sửa trực tiếp trong các thư mục thuộc quyền sở hữu (ownership) của mình:

#### 1. Vùng riêng của FE 1 (Sales / CRM):

- **`apps/staff-portal/src/features/sales/`**:
  - `components/`: UI chuyên biệt cho bán xe (bảng tính giá lăn bánh, thẻ khách tiềm năng gắn nhãn Hot/Warm/Cold, bộ chọn màu phiên bản xe).
  - `hooks/`: Quản lý query & mutation của Sales (lưu thông tin khách, lấy điểm AI).
  - `services/`: Các hàm axios gọi đến Sales API và Vehicle Inventory API.
  - `types.ts`: Các DTO và state chỉ phục vụ giao diện bán hàng.
  - `schemas/`: Zod validation cho form báo giá, đặt cọc.
- **`apps/staff-portal/src/pages/sales/`**: Các trang giao diện (Ví dụ: `LeadsPage.tsx`, `QuotationsPage.tsx`, `ContractsPage.tsx`).
- **`apps/staff-portal/src/routes/sales-routes.tsx`**: Khai báo tuyến đường URL của mảng Sales (ví dụ: `/staff/sales/leads`, `/staff/sales/quotes`).

#### 2. Vùng riêng của FE 2 (Service / Workshop):

- **`apps/staff-portal/src/features/service/`**:
  - `components/`: Bảng Kanban kéo thả công việc, sơ đồ phân bổ 25 khoang bảo dưỡng, đồng hồ bấm giờ tác vụ sửa chữa của kỹ thuật viên.
  - `hooks/`: Quản lý trạng thái Job Card từ tiếp nhận (`INTAKE`) đến hoàn tất (`COMPLETED`).
  - `websocket/`: Kênh kết nối WebSocket lắng nghe sự kiện chuyển đổi trạng thái tức thời trên bảng điều phối xưởng.
  - `services/`: Các hàm axios gọi đến Workshop Service API.
- **`apps/staff-portal/src/pages/service/`**: Các trang tiếp nhận xe, điều phối kỹ thuật, duyệt bảo hành (Ví dụ: `IntakePage.tsx`, `WorkshopBoardPage.tsx`, `JobCardDetailPage.tsx`).
- **`apps/staff-portal/src/routes/service-routes.tsx`**: Khai báo tuyến đường URL dịch vụ (ví dụ: `/staff/service/intake`, `/staff/service/job-cards`).

#### 3. Vùng riêng của FE 3 (Parts / Phụ tùng):

- **`apps/staff-portal/src/features/parts/`**:
  - `components/`: Bảng tra cứu phụ tùng kèm tồn kho, hộp thoại xác nhận xuất kho vật tư theo Job Card, form tạo phiếu đặt hàng backorder lên nhà máy.
  - `hooks/`: Quản lý tồn kho, cảnh báo dưới định mức tồn tối thiểu (`minimumStock`).
  - `services/`: Các hàm axios gọi đến Parts Service API.
- **`apps/staff-portal/src/pages/parts/`**: Các trang quản lý phụ tùng (Ví dụ: `PartsCatalogPage.tsx`, `InventoryStockPage.tsx`, `BackordersPage.tsx`).
- **`apps/staff-portal/src/routes/parts-routes.tsx`**: Khai báo tuyến đường URL phụ tùng (ví dụ: `/staff/parts/inventory`, `/staff/parts/issue`).

---

### 3.3. Ranh giới phần dùng chung (Shared Infrastructure)

Các thư mục và file sau đây là tài sản chung toàn đội ngũ. **Không thành viên nào được tự ý thay đổi cấu trúc mà không có sự thống nhất chung**:

#### 1. Packages hạt nhân (`frontend/packages/*`):

- **`@mekong/types`**: Định nghĩa gốc về kiểu dữ liệu dùng chung (Vehicle, Customer, JobCard, Part, Role, Permission). Khi backend thay đổi hợp đồng API, việc cập nhật file type tại đây phải được thông báo cho toàn đội.
- **`@mekong/auth`**: Quản lý phiên đăng nhập (`useAuth`), phân quyền RBAC (`RoleGuard`, `PermissionGuard`).
- **`@mekong/api-client`**: Quản lý cấu hình Axios interceptor, tự động đính kèm `Bearer JWT Token`, xử lý refresh token và thống nhất cấu trúc bắt lỗi HTTP.
- **`@mekong/ui`**: Chứa toàn bộ UI Design System dùng chung: nút bấm (`Button`), ô nhập (`Input`), bảng dữ liệu (`DataTable`), hộp thoại (`Modal/Dialog`), huy hiệu trạng thái (`Badge`).
- **`@mekong/validation`**: Chứa các schema validation nền tảng.
- **`@mekong/config`**: Chứa cấu hình nạp biến môi trường `.env`.

#### 2. Bộ khung của Staff Portal (`apps/staff-portal`):

- **`src/layouts/StaffLayout.tsx`, `StaffHeader.tsx`, `StaffSidebar.tsx`**: Bộ khung ứng dụng. Header hiển thị user và chuông thông báo; Sidebar tự động ẩn hiện menu dựa trên Role và Permissions của nhân viên đang đăng nhập.
- **`src/routes/staff-routes.tsx`**: File tổng hợp router. File này chỉ làm nhiệm vụ import `salesRoutes`, `serviceRoutes`, `partsRoutes` và gộp lại trong `StaffLayout`.
- **`src/app/providers.tsx`**: Khai báo các Provider bọc toàn app (`AuthProvider`, `QueryClientProvider`, `BrowserRouter`).
- **`src/pages/DashboardPage.tsx`**: Màn hình tổng quan sau khi đăng nhập cho toàn bộ nhân sự.

---

### 3.4. Các điểm tương tác và chuyển giao dữ liệu giữa 3 phân hệ (Cross-domain Integration)

Mặc dù được phân tách độc lập, luồng nghiệp vụ thực tế tại đại lý ô tô Mekong Auto có tính kết nối tuần tự rất chặt chẽ:

```mermaid
sequenceDiagram
    autonumber
    actor Sales as FE 1: Tư vấn Bán xe
    actor Service as FE 2: Cố vấn Dịch vụ
    actor Parts as FE 3: Thủ kho Phụ tùng
    actor Finance as Kế toán / Thu quỹ

    Note over Sales, Finance: Chu trình 1: Bán xe mới & kích hoạt hồ sơ
    Sales->>Finance: Báo giá & Hợp đồng chốt cọc xe (VIN)
    Finance-->>Sales: Xác nhận thanh toán đủ
    Sales->>Service: Bàn giao xe mới (Tạo hồ sơ bảo dưỡng xe lần đầu theo VIN)

    Note over Service, Parts: Chu trình 2: Tiếp nhận xưởng & Cấp phát vật tư
    Service->>Service: Tiếp nhận xe vào xưởng, lập Job Card & Hạng mục sửa chữa
    Service->>Parts: Gửi yêu cầu cấp phát phụ tùng (Part Requisition theo Job Card)
    alt Đủ hàng trong kho
        Parts-->>Service: Xác nhận xuất kho (Issue Parts) & Trừ tồn kho
    else Thiếu phụ tùng
        Parts->>Parts: Tạo đơn đặt hàng bù (Backorder) lên hãng
        Parts-->>Service: Báo ngày dự kiến phụ tùng về để hẹn lại khách
    end

    Note over Service, Finance: Chu trình 3: Nghiệm thu & Quyết toán
    Service->>Service: Kỹ thuật viên hoàn tất, QC Passed
    Service->>Finance: Chuyển Job Card sang trạng thái PAYMENT_PENDING
    Finance-->>Service: Thu tiền quyết toán thành công
    Service->>Service: Bàn giao xe cho khách hàng (COMPLETED)
```

1. **Giao tiếp giữa Service (FE 2) và Parts (FE 3)**:
   - **Điểm nối:** Yêu cầu cấp phụ tùng vào lệnh sửa chữa (`Job Card`).
   - **Cơ chế:** Service Advisor chọn danh sách linh kiện cần thay thế. Hệ thống gửi yêu cầu sang module Parts. FE 3 hiển thị danh sách vật tư chờ xuất kho. Khi FE 3 bấm "Xuất kho", trạng thái vật tư của Job Card được cập nhật để kỹ thuật viên (FE 2) tiến hành lắp ráp.
2. **Giao tiếp giữa Sales (FE 1) và Service (FE 2)**:
   - **Điểm nối:** Số khung (`VIN`) và thông tin bảo hành của xe bán ra.
   - **Cơ chế:** Khi FE 1 hoàn tất bàn giao xe, số VIN sẽ được kích hoạt bảo hành điện tử. Khi khách hàng mang xe vào xưởng, FE 2 chỉ cần nhập số VIN là tự động nạp được hồ sơ gốc từ mảng Sales.
3. **Giao tiếp giữa Cả 3 Phân hệ với Kế toán / Tài chính (`FINANCE_CASHIER`)**:
   - Cả hợp đồng bán xe (Sales), hóa đơn quyết toán sửa chữa (Service), và hóa đơn bán lẻ phụ tùng tại quầy (Parts) đều kết thúc tại cổng thanh toán của Kế toán để xác nhận tiền về trước khi bàn giao xe/hàng.

---

## 4. NGUYÊN TẮC PHỐI HỢP DÀNH CHO NHÓM FRONTEND

Để duy trì tốc độ phát triển và tránh xung đột code giữa 3 lập trình viên:

1. **Tuyệt đối không sửa chéo code của phân hệ khác:**
   - FE 1 chỉ sửa trong `features/sales`, `pages/sales`, `routes/sales-routes.tsx`.
   - FE 2 chỉ sửa trong `features/service`, `pages/service`, `routes/service-routes.tsx`.
   - FE 3 chỉ sửa trong `features/parts`, `pages/parts`, `routes/parts-routes.tsx`.
2. **Khi backend chưa sẵn sàng:**
   - Dùng thư mục `mocks/` nội bộ kết hợp với MSW (Mock Service Worker) để giả lập dữ liệu chuẩn đúng theo interface DTO từ `@mekong/types`. Không tự tiện bịa cấu trúc data khác chuẩn.
3. **Khi cần component giao diện mới:**
   - Nếu component mang tính chất nghiệp vụ đặc thù (ví dụ: _Kanban xưởng, Thẻ lead xe, Bảng tính lăn bánh_): Đặt trong `features/<tên-feature>/components/`.
   - Nếu component là nút bấm, bảng, ô nhập, modal tổng quát tái sử dụng được ở nhiều nơi: Đưa vào `@mekong/ui`.
4. **Kiểm tra chất lượng trước khi tạo Pull Request:**
   ```bash
   npm run format:check   # Kiểm tra chuẩn format Prettier
   npm run type-check     # Kiểm tra lỗi TypeScript toàn bộ monorepo
   npm run lint           # Kiểm tra vi phạm ESLint
   npm test               # Chạy toàn bộ Unit & Component tests
   npm run build          # Đảm bảo lệnh build không gặp lỗi biên dịch
   ```
