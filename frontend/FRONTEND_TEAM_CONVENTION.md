# Mekong Auto — Quy ước thống nhất toàn bộ Frontend

> Tài liệu dùng để thống nhất giữa các thành viên frontend trước khi triển khai. Đây là quy ước ở cấp frontend; các API chưa được backend xác nhận phải được đánh dấu `TBD`, không tự suy đoán thành API chính thức.

## 1. Phạm vi và mục tiêu

Frontend Mekong Auto là một monorepo React + TypeScript + Vite, phục vụ hệ thống đại lý ô tô 3S:

- Bán xe và CRM (Sales & CRM).
- Quản lý kho xe và VIN.
- Xưởng dịch vụ, Job Card và điều phối 25 khoang (Workshop Service).
- Phụ tùng, tồn kho, cấp phát vật tư và backorder (Parts & Warehouse).
- Tài chính, thanh toán và quyết toán (Finance & Cashier).
- Cổng khách hàng (Customer Portal).
- Cổng tác nghiệp nhân viên đại lý (Staff Portal - trung tâm của 3 FE).
- Cổng quản trị & điều hành cấp cao (Admin Portal).
- Ứng dụng mobile cho kỹ thuật viên/cố vấn dịch vụ (Mobile App).

Mục tiêu của quy ước:

1. **Ba lập trình viên Frontend (FE 1: Sales, FE 2: Service, FE 3: Parts)** làm việc song song 100% độc lập, không bị conflict Git, không sửa nhầm khu vực của nhau.
2. Các portal dùng chung một hệ sinh thái UI kit, Auth RBAC, Data Types và API Client.
3. Không để logic nghiệp vụ bị phân mảnh hoặc lặp code ở nhiều app.
4. Khi backend cập nhật contract, chỉ cần chỉnh sửa một lớp tích hợp duy nhất (`@mekong/*`).
5. Có thể bắt đầu bằng mock API (MSW) nhưng phải giữ chuẩn 100% hình thái DTO thực tế.

## 2. Hiện trạng package

File `package.json` hiện đang dùng workspace:

```json
{
  "workspaces": [
    "packages/*",
    "apps/*"
  ]
}
```

Các script hiện có:

```text
npm run dev:customer
npm run dev:staff
npm run dev:admin
npm run build
npm run lint
npm run type-check
```

Nền tảng đã thống nhất:

- React.
- React DOM.
- TypeScript.
- Vite.
- npm workspaces.

Không tự ý đổi sang Next.js, Vue, Angular hoặc một bundler khác nếu chưa được cả nhóm chấp thuận.

## 3. Cấu trúc thư mục đề xuất

```text
frontend/
├── package.json
├── package-lock.json
├── tsconfig.base.json
├── vite.config.ts
├── eslint.config.js
├── prettier.config.js
├── .editorconfig
├── .env.example
├── README.md
├── FRONTEND_TEAM_CONVENTION.md
│
├── apps/
│   ├── customer-portal/
│   │   ├── package.json
│   │   ├── index.html
│   │   └── src/
│   │       ├── main.tsx
│   │       ├── App.tsx
│   │       ├── routes/
│   │       │   └── customer-routes.tsx
│   │       ├── layouts/
│   │       │   ├── PublicLayout.tsx
│   │       │   └── CustomerLayout.tsx
│   │       ├── pages/
│   │       │   ├── HomePage.tsx
│   │       │   ├── VehicleCatalogPage.tsx
│   │       │   ├── VehicleDetailPage.tsx
│   │       │   ├── TestDrivePage.tsx
│   │       │   ├── ServiceBookingPage.tsx
│   │       │   ├── VinLookupPage.tsx
│   │       │   ├── ContractTrackingPage.tsx
│   │       │   ├── RepairTrackingPage.tsx
│   │       │   ├── WarrantyPage.tsx
│   │       │   └── ReviewPage.tsx
│   │       ├── features/
│   │       │   ├── vehicles/
│   │       │   ├── test-drive/
│   │       │   ├── service-booking/
│   │       │   ├── repair-tracking/
│   │       │   └── warranty/
│   │       └── styles/
│   │
│   ├── staff-portal/
│   │   ├── package.json
│   │   ├── index.html
│   │   └── src/
│   │       ├── main.tsx
│   │       ├── App.tsx
│   │       ├── routes/
│   │       │   ├── staff-routes.tsx        # Router master tổng hợp
│   │       │   ├── sales-routes.tsx        # [FE 1] Tuyến đường Sales
│   │       │   ├── service-routes.tsx      # [FE 2] Tuyến đường Service
│   │       │   └── parts-routes.tsx        # [FE 3] Tuyến đường Parts
│   │       ├── layouts/
│   │       │   ├── StaffLayout.tsx
│   │       │   ├── StaffHeader.tsx
│   │       │   └── StaffSidebar.tsx
│   │       ├── pages/
│   │       │   ├── DashboardPage.tsx
│   │       │   ├── sales/                  # [FE 1] Màn hình Sales
│   │       │   │   ├── SalesDashboardPage.tsx
│   │       │   │   ├── LeadPipelinePage.tsx
│   │       │   │   ├── CustomerDetailPage.tsx
│   │       │   │   ├── TestDrivePage.tsx
│   │       │   │   ├── QuotePage.tsx
│   │       │   │   ├── VinHoldPage.tsx
│   │       │   │   └── Vin360Page.tsx
│   │       │   ├── service/                # [FE 2] Màn hình Service
│   │       │   │   ├── ServiceDashboardPage.tsx
│   │       │   │   ├── AppointmentPage.tsx
│   │       │   │   ├── ReceptionPage.tsx
│   │       │   │   ├── JobCardListPage.tsx
│   │       │   │   ├── JobCardDetailPage.tsx
│   │       │   │   ├── Kanban25BaysPage.tsx
│   │       │   │   ├── TechnicianTaskPage.tsx
│   │       │   │   ├── QCInspectionPage.tsx
│   │       │   │   ├── WarrantyClaimPage.tsx
│   │       │   │   └── ServiceSettlementPage.tsx
│   │       │   └── parts/                  # [FE 3] Màn hình Parts
│   │       │       ├── PartsDashboardPage.tsx
│   │       │       ├── PartsCatalogPage.tsx
│   │       │       ├── PartsInventoryPage.tsx
│   │       │       ├── PartsRequisitionPage.tsx
│   │       │       ├── PartsIssuePage.tsx
│   │       │       ├── PartsCounterPage.tsx
│   │       │       ├── BackordersPage.tsx
│   │       │       └── StocktakePage.tsx
│   │       ├── features/
│   │       │   ├── dashboard/              # Thống kê KPI chung
│   │       │   ├── sales/                  # [FE 1] Module Sales
│   │       │   │   ├── components/
│   │       │   │   ├── hooks/
│   │       │   │   ├── services/
│   │       │   │   ├── schemas/
│   │       │   │   ├── mocks/
│   │       │   │   ├── types.ts
│   │       │   │   ├── __tests__/
│   │       │   │   └── index.ts
│   │       │   ├── service/                # [FE 2] Module Service
│   │       │   │   ├── components/
│   │       │   │   ├── hooks/
│   │       │   │   ├── services/
│   │       │   │   ├── schemas/
│   │       │   │   ├── mocks/
│   │       │   │   ├── websocket/
│   │       │   │   ├── shared/
│   │       │   │   ├── __tests__/
│   │       │   │   └── index.ts
│   │       │   └── parts/                  # [FE 3] Module Parts
│   │       │       ├── components/
│   │       │       ├── hooks/
│   │       │       ├── services/
│   │       │       ├── schemas/
│   │       │       ├── mocks/
│   │       │       ├── __tests__/
│   │       │       └── index.ts
│   │       └── styles/
│   │
│   ├── admin-portal/
│   │   ├── package.json
│   │   ├── index.html
│   │   └── src/
│   │       ├── main.tsx
│   │       ├── App.tsx
│   │       ├── routes/
│   │       ├── layouts/
│   │       ├── pages/
│   │       │   ├── AdminDashboardPage.tsx
│   │       │   ├── UserManagementPage.tsx
│   │       │   ├── RoleManagementPage.tsx
│   │       │   ├── VehicleCatalogPage.tsx
│   │       │   ├── ReportsPage.tsx
│   │       │   ├── AuditLogPage.tsx
│   │       │   └── AiMetricsPage.tsx
│   │       └── features/
│   │
│   └── mobile-app/
│       ├── package.json
│       └── src/
│           ├── technician/
│           └── service-advisor/
│
├── packages/
│   ├── ui/
│   │   ├── src/
│   │   │   ├── components/
│   │   │   ├── forms/
│   │   │   ├── data-display/
│   │   │   ├── feedback/
│   │   │   ├── navigation/
│   │   │   └── index.ts
│   │   └── package.json
│   ├── auth/
│   │   ├── src/
│   │   │   ├── AuthProvider.tsx
│   │   │   ├── ProtectedRoute.tsx
│   │   │   ├── RoleGuard.tsx
│   │   │   ├── roles.ts
│   │   │   ├── permissions.ts
│   │   │   └── index.ts
│   │   └── package.json
│   ├── api-client/
│   │   ├── src/
│   │   │   ├── http-client.ts
│   │   │   ├── auth-api.ts
│   │   │   ├── vehicle-api.ts
│   │   │   ├── sales-api.ts
│   │   │   ├── workshop-api.ts
│   │   │   ├── parts-api.ts
│   │   │   ├── finance-api.ts
│   │   │   ├── notification-api.ts
│   │   │   └── index.ts
│   │   └── package.json
│   ├── types/
│   │   ├── src/
│   │   │   ├── auth.ts
│   │   │   ├── vehicle.ts
│   │   │   ├── sales.ts
│   │   │   ├── workshop.ts
│   │   │   ├── parts.ts
│   │   │   ├── finance.ts
│   │   │   ├── api.ts
│   │   │   └── index.ts
│   │   └── package.json
│   ├── validation/
│   │   ├── src/
│   │   │   ├── auth-schemas.ts
│   │   │   ├── sales-schemas.ts
│   │   │   ├── workshop-schemas.ts
│   │   │   └── parts-schemas.ts
│   │   └── package.json
│   ├── config/
│   │   ├── src/
│   │   │   ├── environment.ts
│   │   │   ├── navigation.ts
│   │   │   ├── constants.ts
│   │   │   └── index.ts
│   │   └── package.json
│   └── test-utils/
│       ├── src/
│       └── package.json
│
├── public/
│   └── images/
│       ├── Toyota_Camry/
│       ├── Toyota_Corolla_Cross/
│       └── Toyota_Hilux/
│
└── tests/
    ├── e2e/
    ├── integration/
    └── fixtures/
```
## 4. Giải thích trách nhiệm từng khu vực

### `apps/`

Chứa các ứng dụng có thể chạy và build độc lập.

- `customer-portal`: khách hàng tra cứu xe, đặt lái thử, đặt lịch dịch vụ, theo dõi sửa chữa và bảo hành.
- `staff-portal`: nhân viên bán hàng, cố vấn dịch vụ, quản đốc, kỹ thuật viên, thủ kho và thu ngân.
- `admin-portal`: quản trị viên, giám đốc đại lý và trưởng phòng kinh doanh.
- `mobile-app`: ứng dụng mobile cho kỹ thuật viên và cố vấn dịch vụ. Đây là phạm vi riêng của SV08, không trộn với web portal.

Mỗi app chỉ chứa route, page, layout và logic đặc thù của app đó.

### `pages/`

Mỗi file tương ứng với một màn hình/route. Page chịu trách nhiệm bố cục màn hình và kết nối các feature, không chứa toàn bộ logic gọi API.

### `features/`

Chứa logic theo nghiệp vụ. Mỗi feature có thể gồm:

- `components/`: component chỉ dùng trong feature.
- `hooks/`: hook lấy dữ liệu hoặc xử lý tương tác.
- `services/`: hàm gọi API đặc thù của feature.
- `schemas/`: schema validate form.
- `types.ts`: type chỉ dùng nội bộ feature.
- `websocket/`: kết nối realtime của feature.

Nếu component được dùng từ hai app trở lên thì chuyển sang `packages/ui`; nếu type được dùng từ hai app trở lên thì chuyển sang `packages/types`.

### `packages/ui/`

Chứa component giao diện dùng chung: Button, Input, Select, Modal, Table, Badge, Tabs, Drawer, Toast, Pagination, DatePicker, Kanban primitives và form layout.

Không đưa logic nghiệp vụ như `JobCardTable` hoặc `LeadPipeline` vào đây. Những component đó thuộc feature tương ứng.

### `packages/auth/`

Chứa login state, token, user hiện tại, role guard và permission guard. Không đặt logic hiển thị riêng của Sales, Service hoặc Parts trong package này.

### `packages/api-client/`

Chứa HTTP client và các hàm gọi API. Các app không tự tạo nhiều Axios instance hoặc `fetch` rải rác trong component.

### `packages/types/`

Chứa DTO/interface và enum dùng chung giữa app, API client và validation. Đây là nguồn sự thật duy nhất cho các object như Vehicle, VIN, Customer, JobCard, JobTask, Part và Order.

### `packages/validation/`

Chứa schema kiểm tra dữ liệu form trước khi gửi API. Validation frontend không thay thế validation backend.

### `packages/config/`

Chứa biến môi trường, URL service, navigation config và hằng số chung. Không hard-code `http://localhost:8084` trong page.

### `public/images/`

Chứa ảnh catalogue theo dòng/phiên bản xe. Ảnh catalogue không đại diện cho VIN cụ thể. Đường dẫn nên dùng dạng `/images/Toyota_Camry/...`.

## 5. Phân chia ownership giữa 3 lập trình viên Frontend

Hiện tại dự án phân bổ 3 lập trình viên Frontend (FE) cùng phát triển trên `apps/staff-portal`:

### FE 1 — Sales & CRM (SV06)

Phụ trách:

```text
apps/staff-portal/src/pages/sales/
apps/staff-portal/src/features/sales/
apps/staff-portal/src/routes/sales-routes.tsx
```

Nghiệp vụ:

- Showroom và danh mục xe.
- Quản lý khách hàng tiềm năng (Leads) và Lead Pipeline.
- Tích hợp điểm AI Lead Scoring (Hot / Warm / Cold).
- Khách hàng 360 (Customer 360).
- Đăng ký và quản lý lịch lái thử xe.
- Lập báo giá xe & bảng dự toán chi phí lăn bánh.
- Giữ số khung (VIN Hold) và hợp đồng mua bán xe.
- Dashboard kinh doanh của bộ phận Sales.

### FE 2 — Workshop Service / Dịch vụ xưởng (SV07)

Phụ trách:

```text
apps/staff-portal/src/pages/service/
apps/staff-portal/src/features/service/
apps/staff-portal/src/routes/service-routes.tsx
```

Nghiệp vụ:

- Đặt lịch hẹn dịch vụ (Service Appointment).
- Tiếp nhận xe vào xưởng (Quét số VIN, chụp ảnh hiện trạng xe).
- Lập lệnh sửa chữa (Job Card) và hạng mục công việc (Job Task).
- Bảng Kanban 25 khoang xưởng điều phối kỹ thuật viên.
- Kết nối WebSocket realtime lắng nghe tiến độ xưởng.
- Nghiệm thu chất lượng xưởng (QC Inspection / QC Passed).
- Hồ sơ claim bảo hành gửi hãng (Warranty Claims).
- Quyết toán lệnh sửa chữa dịch vụ (Service Settlement).

### FE 3 — Parts / Phụ tùng & Kho linh kiện

Phụ trách:

```text
apps/staff-portal/src/pages/parts/
apps/staff-portal/src/features/parts/
apps/staff-portal/src/routes/parts-routes.tsx
```

Nghiệp vụ:

- Tra cứu danh mục phụ tùng chính hãng (Parts Catalog).
- Quản lý tồn kho linh kiện, vị trí bin/kệ và định mức tồn tối thiểu (`minimumStock`).
- Tiếp nhận yêu cầu vật tư từ Job Card và thực hiện cấp phát/xuất kho (`PARTS_ISSUE`).
- Bán lẻ phụ tùng/phụ kiện tại quầy cho khách vãng lai.
- Tạo đơn đặt hàng bù (Backorder) lên hãng khi có cảnh báo thiếu hàng/hết hàng.
- Theo dõi tiến độ giao hàng của các đơn đặt hàng phụ tùng.

### Khu vực không được tự ý sửa (Khu vực dùng chung)

Cả 3 lập trình viên phải phân công review chung cho các khu vực:

```text
packages/ui/
packages/auth/
packages/api-client/
packages/types/
packages/validation/
packages/config/
packages/test-utils/
apps/staff-portal/src/routes/staff-routes.tsx
apps/staff-portal/src/layouts/
apps/staff-portal/src/app/
```

Không commit thay đổi lớn vào các khu vực này nếu chưa có sự thống nhất giữa cả 3 thành viên.

## 6. Bộ công cụ thống nhất

### Bắt buộc

| Nhóm | Công cụ đề xuất | Mục đích |
|---|---|---|
| Framework | React | Xây giao diện |
| Ngôn ngữ | TypeScript | Type safety |
| Build | Vite | Dev/build nhanh |
| Monorepo | npm workspaces | Quản lý app/package |
| Routing | React Router | Route và protected route |
| API state | TanStack Query | Cache, loading, retry, refetch |
| HTTP | Axios | Interceptor, token, lỗi HTTP |
| Form | React Hook Form | Quản lý form |
| Validation | Zod | Validate và suy ra type |
| UI | Tailwind CSS + shadcn/ui | UI thống nhất, dễ dùng chung |
| Icon | Lucide React | Bộ icon thống nhất |
| Date | date-fns | Xử lý ngày giờ |
| Test | Vitest + Testing Library | Unit/component test |
| E2E | Playwright | Kiểm thử luồng nghiệp vụ |
| Lint | ESLint | Kiểm tra code |
| Format | Prettier | Format thống nhất |
| Git hook | Husky + lint-staged | Kiểm tra trước commit |

### Quyết định về UI/styling

Chọn một hệ thống duy nhất: **Tailwind CSS + shadcn/ui**.

Không kết hợp tùy tiện:

- Tailwind ở file này nhưng CSS thuần cho file khác.
- Ant Design cho Sales và Material UI cho Service.
- Tự tạo nhiều biến màu khác nhau.

Nếu cần component mới, ưu tiên mở rộng `packages/ui`.

### State management

- TanStack Query: dữ liệu từ backend.
- React Hook Form: dữ liệu form.
- Context: auth, theme, session.
- Zustand: chỉ dùng cho state client phức tạp như trạng thái bộ lọc, draft hoặc UI state dài hạn.
- Không dùng Redux nếu chưa có nhu cầu rõ ràng.

## 7. Quy ước API và DTO

### HTTP client duy nhất

Mọi API phải đi qua:

```text
packages/api-client/src/http-client.ts
```

Component không tự gọi `axios.get()` hoặc `fetch()` trực tiếp.

### Response chung

Đề xuất:

```ts
export interface ApiResponse<T> {
  data: T;
  message?: string;
  meta?: PaginationMeta;
}

export interface PaginationMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}
```

### Error chung

```ts
export interface ApiErrorResponse {
  timestamp?: string;
  status: number;
  code: string;
  message: string;
  path?: string;
  details?: Record<string, string | string[]>;
}
```

### Tên field

Thống nhất dùng camelCase ở frontend:

```ts
jobCardId
serviceAdvisorId
createdAt
intakeOdometer
```

Không trộn:

```ts
job_card_id
created_at
JobCardID
```

Nếu backend trả snake_case thì chuyển đổi ở API client, không để snake_case lan vào component.

### Tiền tệ

Frontend hiển thị tiền bằng VND nhưng request gửi số:

```ts
grandTotal: 2612500
```

Không gửi chuỗi có dấu phân cách:

```ts
grandTotal: "2.612.500 đ"
```

### Ngày giờ

- Gửi/nhận ISO-8601.
- Hiển thị theo timezone Việt Nam ở UI.
- Không tự cộng/trừ giờ bằng tay trong component.

## 8. Role và phân quyền

Các role phải dùng đúng tên backend khai báo tại `@mekong/auth`:

```ts
type Role =
  | "CUSTOMER"           // Khách hàng
  | "CAR_SALES_STAFF"    // [FE 1] Tư vấn bán xe
  | "SALES_MANAGER"      // [FE 1 / Admin] Trưởng phòng kinh doanh
  | "SERVICE_ADVISOR"    // [FE 2] Cố vấn dịch vụ
  | "FOREMAN_QC"         // [FE 2] Quản đốc xưởng & Kiểm định chất lượng
  | "TECHNICIAN"         // [FE 2] Kỹ thuật viên sửa chữa
  | "WAREHOUSE_STAFF"    // [FE 3] Thủ kho phụ tùng & vật tư
  | "VEHICLE_WAREHOUSE"  // Thủ kho bãi xe & kiểm tra PDI
  | "FINANCE_CASHIER"    // Thu quỹ / Kế toán thanh toán
  | "SYSTEM_ADMIN"       // Quản trị viên hệ thống
  | "GENERAL_MANAGER";   // Ban giám đốc đại lý
```

Ma trận quyền tương ứng theo phân hệ tại Frontend:

| Phân hệ | Role chính | Quyền hạn tương ứng (`Permission`) |
| :--- | :--- | :--- |
| **FE 1 — Sales** | `CAR_SALES_STAFF`<br/>`SALES_MANAGER` | `LEAD_VIEW`, `LEAD_CREATE`, `LEAD_UPDATE`, `QUOTE_CREATE`, `QUOTE_APPROVE` |
| **FE 2 — Service** | `SERVICE_ADVISOR`<br/>`FOREMAN_QC`<br/>`TECHNICIAN` | `JOB_CARD_VIEW`, `JOB_CARD_UPDATE`, `QUOTE_CREATE` |
| **FE 3 — Parts** | `WAREHOUSE_STAFF` | `PARTS_VIEW`, `PARTS_ISSUE`, `BACKORDER_CREATE` |
| **Kế toán dùng chung** | `FINANCE_CASHIER` | `PAYMENT_CONFIRM` (Xác nhận cọc xe, thanh toán Job Card, tiền phụ tùng) |

Frontend phải đảm bảo 4 cấp độ bảo vệ:
1. **Route Guard**: Bọc route bằng `<RoleGuard roles={[...]}>` hoặc `<Protected>`.
2. **Action / UI Guard**: Bọc nút bấm hành động nhạy cảm bằng `<PermissionGuard permission="...">`.
3. **Menu Filtering**: Ẩn triệt để các menu trên `StaffSidebar` mà người dùng không có quyền truy cập.
4. **Trang 403**: Hiển thị trang cấm truy cập rõ ràng kèm nút "Quay lại Dashboard".

## 9. Quy ước route

```text
/login                               # Đăng nhập hệ thống

/customer                            # CỔNG KHÁCH HÀNG (CUSTOMER PORTAL)
/customer/vehicles                   # Danh mục các dòng xe
/customer/vehicles/:modelCode        # Chi tiết phiên bản xe & giá
/customer/test-drives                # Đăng ký lái thử
/customer/service-bookings           # Đặt lịch bảo dưỡng định kỳ
/customer/repair-tracking            # Theo dõi tiến độ xe đang sửa chữa
/customer/warranty                   # Sổ bảo hành điện tử theo số VIN
/customer/reviews                    # Đánh giá chất lượng dịch vụ

/staff                               # CỔNG NHÂN VIÊN (STAFF PORTAL - NƠI 3 FE LÀM VIỆC)
/staff/dashboard                     # Dashboard tổng quan dùng chung

# [FE 1 SỞ HỮU] PHÂN HỆ SALES / CRM (sales-routes.tsx)
/staff/sales/dashboard               # Thống kê KPI bán hàng, chuyển đổi lead
/staff/sales/leads                   # Quản lý khách hàng tiềm năng & pipeline AI
/staff/sales/customers               # Hồ sơ chi tiết khách hàng 360
/staff/sales/test-drives             # Lịch lái thử xe
/staff/sales/quotes                  # Lập báo giá xe & dự toán lăn bánh
/staff/sales/vin-holds               # Giữ xe, đặt cọc và hợp đồng
/staff/sales/vin-360                 # Tra cứu vòng đời xe và số VIN

# [FE 2 SỞ HỮU] PHÂN HỆ WORKSHOP SERVICE (service-routes.tsx)
/staff/service/dashboard             # Tổng quan xưởng: xe đang làm, chờ QC
/staff/service/appointments          # Quản lý lịch hẹn dịch vụ
/staff/service/reception             # Tiếp nhận xe (Quét VIN, ảnh hiện trạng)
/staff/service/job-cards             # Danh sách lệnh sửa chữa (Job Cards)
/staff/service/job-cards/:id         # Chi tiết Job Card, báo giá xưởng & task
/staff/service/kanban                # Bảng Kanban điều phối 25 khoang xưởng (Realtime)
/staff/service/tasks                 # Danh sách tác vụ kỹ thuật viên
/staff/service/qc                    # Kiểm tra chất lượng xưởng (QC Passed)
/staff/service/warranty-claims       # Hồ sơ claim bảo hành gửi hãng
/staff/service/settlement            # Quyết toán dịch vụ chờ thu tiền

# [FE 3 SỞ HỮU] PHÂN HỆ PARTS / KHO PHỤ TÙNG (parts-routes.tsx)
/staff/parts/dashboard               # Tổng quan tồn kho, cảnh báo thiếu hàng
/staff/parts/catalog                 # Danh mục linh kiện chính hãng & giá bán
/staff/parts/inventory               # Quản lý tồn kho, vị trí bin/kệ, mức min-stock
/staff/parts/requisitions            # Tiếp nhận yêu cầu cấp vật tư từ Job Card
/staff/parts/issue                   # Xác nhận xuất kho phụ tùng cho xưởng
/staff/parts/counter-sales           # Bán lẻ phụ tùng/phụ kiện tại quầy
/staff/parts/backorders              # Quản lý đơn đặt hàng bù linh kiện lên hãng
/staff/parts/stocktake               # Kiểm kê kho và biên bản thừa/thiếu

/admin                               # CỔNG QUẢN TRỊ & ĐIỀU HÀNH (ADMIN PORTAL)
/admin/dashboard                     # Dashboard 3S dành cho Giám đốc
/admin/users                         # Quản lý tài khoản người dùng
/admin/roles                         # Quản lý ma trận vai trò RBAC
/admin/vehicles                      # Cấu hình danh mục xe đại lý
/admin/reports                       # Báo cáo doanh thu & tài chính hợp nhất
/admin/audit-logs                    # Nhật ký hoạt động hệ thống
/admin/ai-metrics                    # Đánh giá độ chính xác AI Lead Scoring
```

Route page chỉ nên nằm trong ownership của module tương ứng. Không tạo route mới ngoài quy ước mà chưa thống nhất.

## 10. Quy ước trạng thái nghiệp vụ

Toàn bộ enum trạng thái nghiệp vụ dùng chung bắt buộc phải khai báo tại `@mekong/types`. Không tự ý tạo thêm trạng thái cục bộ trong component để tránh lệch chuẩn với backend.

### 10.1. Phân hệ Service (Workshop)
```ts
// Trạng thái Lệnh sửa chữa xưởng
type JobCardStatus =
  | "INTAKE"              // Tiếp nhận xe vào xưởng
  | "QUOTED"              // Đã lập báo giá sửa chữa
  | "CUSTOMER_APPROVED"   // Khách hàng đã phê duyệt báo giá
  | "IN_PROGRESS"         // Đang thi công sửa chữa trong khoang
  | "QC_PENDING"          // Chờ quản đốc nghiệm thu chất lượng
  | "QC_PASSED"           // Đã kiểm định đạt chuẩn chất lượng
  | "PAYMENT_PENDING"     // Chờ khách thanh toán qua thu quỹ
  | "COMPLETED"           // Đã thanh toán, bàn giao xe
  | "CLOSED";             // Đóng hồ sơ lệnh sửa chữa

// Trạng thái Tác vụ kỹ thuật viên
type JobTaskStatus =
  | "PENDING"             // Chờ điều phối
  | "DISPATCHED"          // Đã chỉ định kỹ thuật viên & khoang
  | "IN_PROGRESS"         // Kỹ thuật viên đang thực hiện
  | "PAUSED"              // Tạm dừng (chờ phụ tùng hoặc phát sinh)
  | "FINISHED";           // Hoàn tất hạng mục
```

### 10.2. Phân hệ Parts (Phụ tùng & Kho)
```ts
// Trạng thái Yêu cầu vật tư từ Job Card
type PartRequisitionStatus =
  | "PENDING"             // Chờ thủ kho xử lý xuất vật tư
  | "ALLOCATED"           // Đã giữ chỗ hàng trong kho (Reserve)
  | "ISSUED"              // Đã thực xuất vật tư cho xưởng
  | "BACKORDERED"         // Hết hàng trong kho, đã tạo đơn đặt bù
  | "CANCELLED";          // Đã hủy yêu cầu phụ tùng

// Trạng thái Đơn đặt hàng bù từ nhà máy (Backorder)
type BackorderStatus =
  | "DRAFT"               // Phiếu nháp đề xuất đặt hàng
  | "ORDERED"             // Đã gửi đơn đặt hàng lên hãng xe
  | "IN_TRANSIT"          // Linh kiện đang vận chuyển về kho
  | "RECEIVED"            // Đã cập cảng / nhập kho thành công
  | "CANCELLED";          // Hủy đơn đặt hàng bù

// Loại biến động kho (Stock Movement)
type StockMovementType =
  | "IN_PURCHASE"         // Nhập kho từ hãng/nhà cung cấp
  | "OUT_JOB_CARD"        // Xuất kho phục vụ lệnh sửa chữa xưởng
  | "OUT_COUNTER_SALE"    // Xuất bán lẻ linh kiện tại quầy
  | "ADJUSTMENT_PLUS"     // Điều chỉnh tăng sau kiểm kê thừa
  | "ADJUSTMENT_MINUS";   // Điều chỉnh giảm sau kiểm kê hao hụt
```

### 10.3. Phân hệ Sales & CRM
```ts
// Phân loại nhiệt độ khách hàng tiềm năng bằng AI
type LeadTemperature = "HOT" | "WARM" | "COLD";

// Trạng thái Hợp đồng & Giữ số VIN
type VinHoldStatus =
  | "HOLD_PENDING_DEPOSIT" // Đang giữ chỗ tạm, chờ đặt cọc
  | "DEPOSIT_CONFIRMED"    // Kế toán đã xác nhận cọc, khóa cứng VIN
  | "CONTRACT_SIGNED"      // Đã ký hợp đồng mua bán chính thức
  | "FULL_PAYMENT"         // Đã thanh toán 100% giá trị hợp đồng
  | "DELIVERED"            // Đã bàn giao xe cho khách
  | "CANCELLED";           // Hủy giữ xe / hoàn cọc / phạt cọc
```

## 11. Quy ước component và hook

### 11.1. Cấu trúc Component (PascalCase)

Component nghiệp vụ đặc thù phải nằm trong `features/<phân-hệ>/components/`:

- **FE 1 — Sales**: `LeadCard.tsx`, `LeadPipelineBoard.tsx`, `QuotationBuilder.tsx`, `VinHoldModal.tsx`, `CustomerTimeline.tsx`.
- **FE 2 — Service**: `JobCardTimeline.tsx`, `ReceptionInspectionForm.tsx`, `KanbanBayGrid.tsx`, `QCInspectionModal.tsx`, `WarrantyClaimCard.tsx`.
- **FE 3 — Parts**: `PartsCatalogTable.tsx`, `InventoryStockBadge.tsx`, `PartIssueDialog.tsx`, `BackorderForm.tsx`, `StocktakeModal.tsx`.

Component nền tảng dùng chung tuyệt đối không chứa logic của riêng phân hệ nào, phải nằm trong `@mekong/ui`:
- Đúng: `DataTable.tsx`, `StatusBadge.tsx`, `ConfirmDialog.tsx`, `DateRangePicker.tsx`, `StatCard.tsx`.
- Sai: Đưa `JobCardTable.tsx` hoặc `LeadCard.tsx` vào `@mekong/ui`.

### 11.2. Cấu trúc Hook (camelCase với tiền tố `use`)

- **FE 1 — Sales**: `useLeads.ts`, `useLeadScore.ts`, `useQuotations.ts`, `useVinHold.ts`.
- **FE 2 — Service**: `useJobCards.ts`, `useJobTasks.ts`, `useKanbanRealtime.ts`, `useQCInspection.ts`.
- **FE 3 — Parts**: `usePartsCatalog.ts`, `usePartsInventory.ts`, `usePartRequisitions.ts`, `useBackorders.ts`.
- **Dùng chung (`@mekong/*`)**: `useAuth.ts`, `useDebounce.ts`, `usePagination.ts`.

## 12. Mock API và dữ liệu phát triển

Khi backend microservices chưa sẵn sàng hoặc đang nâng cấp:

1. **Vị trí đặt mock**:
   - FE 1: `apps/staff-portal/src/features/sales/mocks/sales.mock.ts`
   - FE 2: `apps/staff-portal/src/features/service/mocks/service.mock.ts`
   - FE 3: `apps/staff-portal/src/features/parts/mocks/parts.mock.ts`
2. **Nguyên tắc mock**:
   - Dữ liệu mock phải tuân thủ nghiêm ngặt DTO từ `@mekong/types`.
   - Sử dụng MSW (Mock Service Worker) để đánh chặn ở tầng network HTTP.
   - Không hard-code dữ liệu giả trực tiếp trong code JSX của component.
   - Gắn cờ rõ ràng để không bao giờ lọt vào bản build production (`if (import.meta.env.DEV) ...`).

## 13. Biến môi trường

Toàn bộ URL microservices được đọc an toàn qua `@mekong/config`:

```env
VITE_AUTH_API_URL=http://localhost:8080      # Identity & RBAC Service
VITE_SALES_API_URL=http://localhost:8082     # Sales & CRM Service [FE 1]
VITE_VEHICLE_API_URL=http://localhost:8083   # Vehicle & Catalog Service [FE 1, FE 2]
VITE_WORKSHOP_API_URL=http://localhost:8084  # Workshop Service [FE 2]
VITE_PARTS_API_URL=http://localhost:8085     # Parts & Inventory Service [FE 3]
VITE_FINANCE_API_URL=http://localhost:8086   # Finance & Cashier Service [Dùng chung]
VITE_WS_URL=ws://localhost:8084              # WebSocket Kanban Realtime [FE 2]
```

Chỉ commit file `.env.example`. Tuyệt đối không commit file `.env` cá nhân lên Git.

## 14. Git và quy trình làm việc

### 14.1. Quy ước đặt tên Branch

```text
main                                         # Nhánh production chính thức
develop                                      # Nhánh tích hợp thử nghiệm

# [FE 1 - Sales]
feature/staff-sales-leads                    # Quản lý Leads & AI scoring
feature/staff-sales-quotes                   # Báo giá xe & lăn bánh
feature/staff-sales-vin-holds                # Giữ xe & hợp đồng

# [FE 2 - Service]
feature/staff-service-reception              # Tiếp nhận xe & quét số VIN
feature/staff-service-job-cards              # Lệnh sửa chữa Job Card
feature/staff-service-kanban-25bays          # Bảng điều phối realtime 25 khoang

# [FE 3 - Parts]
feature/staff-parts-inventory                # Quản lý tồn kho & min-stock
feature/staff-parts-requisitions-issue       # Tiếp nhận cấp phát vật tư
feature/staff-parts-backorder                # Đặt hàng bù từ hãng

# Dùng chung
feature/customer-vehicle-catalog             # Cổng khách hàng
fix/auth-token-refresh                       # Sửa lỗi refresh token
refactor/ui-table-component                  # Nâng cấp component UI
```

### 14.2. Quy ước Commit Message (Conventional Commits)

```text
feat(sales): add lead pipeline with hot/warm/cold ai score
feat(service): implement kanban drag-and-drop for 25 bays
feat(parts): add inventory stock table with bin locations
feat(parts): implement parts requisition & issue modal
fix(auth): auto refresh expired token before api call
refactor(api-client): normalize error response shape
test(parts): add unit test for stock alert when below min-stock
```

### 14.3. Quy trình Pull Request (PR)

- Tiêu đề PR phải ghi rõ phân hệ: `[Sales]`, `[Service]`, `[Parts]`, `[Shared-UI]`, `[Core-Auth]`.
- Không được merge nếu chưa vượt qua pipeline: `type-check`, `lint`, `test`, `build`.
- Bất kỳ PR nào chỉnh sửa trong `packages/*` hoặc `layouts/*` phải được ít nhất 2 thành viên khác duyệt.

## 15. Kiểm thử tối thiểu (Testing Quality Gates)

### 15.1. Unit & Component Test
- **FE 1 (Sales)**: Validate form báo giá xe; tính đúng tiền chi phí lăn bánh; hiển thị đúng màu badge AI (`HOT`: đỏ, `WARM`: vàng, `COLD`: xanh).
- **FE 2 (Service)**: Kiểm tra chuyển đổi trạng thái Job Card theo quy chuẩn; validate ngày hẹn tiếp nhận xe; đếm đúng thời gian thi công task.
- **FE 3 (Parts)**:
  - Cảnh báo trực quan khi `quantityAvailable <= minimumStock` (badge cảnh báo màu đỏ/cam).
  - Phân quyền: Chỉ role `WAREHOUSE_STAFF` mới hiển thị nút bấm `PARTS_ISSUE` (Xuất kho).
  - Validation: Số lượng xuất kho không được vượt quá số lượng tồn kho khả dụng (`quantityToIssue <= quantityAvailable`).
  - Form tạo đơn đặt hàng bù (Backorder) bắt buộc có mã phụ tùng hợp lệ và số lượng $> 0$.

### 15.2. Integration Test
- **FE 1**: Tạo Lead mới $\rightarrow$ Chuyển giai đoạn Pipeline $\rightarrow$ Tạo Báo giá $\rightarrow$ Giữ số VIN.
- **FE 2**: Tiếp nhận xe qua số VIN $\rightarrow$ Tạo Job Card $\rightarrow$ Phân công kỹ thuật viên $\rightarrow$ QC Passed.
- **FE 3**: Nhận yêu cầu vật tư từ Job Card $\rightarrow$ Xuất kho thành công $\rightarrow$ Cập nhật tồn kho giảm tương ứng.
- **FE 2 $\leftrightarrow$ FE 3**: Job Card yêu cầu vật tư $\rightarrow$ Kho hết hàng $\rightarrow$ Kích hoạt tạo Backorder $\rightarrow$ Cập nhật trạng thái Job Card sang "Chờ vật tư".

### 15.3. Kịch bản E2E toàn diện (End-to-End User Journey)

Chuỗi nghiệp vụ hoàn chỉnh xuyên suốt toàn bộ hệ thống đại lý 3S:

```text
[BƯỚC 1 - BÁN XE & BÀN GIAO] (FE 1 - Sales & Finance)
  Khách hàng xem xe -> Tạo Lead -> Lái thử -> Lập Báo giá xe
  -> Khách chốt cọc -> Kế toán (Cashier) duyệt cọc -> Khóa cứng số VIN
  -> Thanh toán 100% -> Lập biên bản bàn giao xe
  -> Tự động kích hoạt Sổ bảo hành điện tử theo số VIN vào hệ thống.

[BƯỚC 2 - TIẾP NHẬN BẢO DƯỠNG] (FE 2 - Service)
  Khách hàng mang xe đến xưởng định kỳ
  -> Cố vấn dịch vụ quét số VIN (Tự động nạp lý lịch xe từ Bước 1)
  -> Lập Job Card kiểm tra xe & Lập bảng báo giá sửa chữa/thay thế linh kiện
  -> Khách hàng duyệt báo giá điện tử.

[BƯỚC 3 - CẤP PHÁT PHỤ TÙNG KHO] (FE 3 - Parts)
  Hệ thống gửi danh sách vật tư cần thay trong Job Card sang màn hình Requisitions của Kho
  -> Thủ kho (WAREHOUSE_STAFF) kiểm tra tồn kho:
     + Trường hợp ĐỦ hàng: Nhấn "Xuất kho" (Issue) -> Trừ số lượng tồn -> Báo xưởng sẵn sàng.
     + Trường hợp THIẾU hàng: Bấm tạo đơn đặt hàng bù (Backorder) lên hãng -> Ghi nhận ngày dự kiến về.

[BƯỚC 4 - THI CÔNG & KIỂM TRA CHẤT LƯỢNG] (FE 2 - Service)
  Quản đốc xưởng kéo thả công việc vào khoang bảo dưỡng trên bảng Kanban 25 Bays
  -> Kỹ thuật viên nhận phụ tùng từ kho, tiến hành lắp ráp và bấm hoàn thành task
  -> Quản đốc chạy thử và ký duyệt nghiệm thu đạt chuẩn (QC Passed).

[BƯỚC 5 - QUYẾT TOÁN & BÀN GIAO XE] (Finance & FE 2)
  Lệnh sửa chữa chuyển sang trạng thái PAYMENT_PENDING
  -> Kế toán thu quỹ (FINANCE_CASHIER) thu tiền và xuất hóa đơn VAT
  -> Cố vấn dịch vụ in biên bản bàn giao xe ra cổng cho khách hàng (Job Card COMPLETED)
  -> Dữ liệu bảo dưỡng được ghi nhận vào Sổ bảo hành điện tử của khách hàng.
```

## 16. Quy trình phối hợp đa phân hệ và tích hợp Backend

### 16.1. Ma trận Microservices Backend
- **FE 1 (Sales)**: Giao tiếp với `sales-service` (Port 8082), `vehicle-service` (Port 8083), `ai-service` (Port 8000/Lead Scoring).
- **FE 2 (Service)**: Giao tiếp với `workshop-service` (Port 8084), `vehicle-service` (Port 8083), WebSocket realtime (Port 8084).
- **FE 3 (Parts)**: Giao tiếp với `parts-service` (Port 8085).
- **Chung toàn bộ**: `identity-service` (Port 8080 - Login, Token, Refresh) và `finance-service` (Port 8086 - Xác nhận thu chi tiền).

### 16.2. Quy tắc thống nhất hợp đồng API với Backend
Với bất kỳ API mới nào, lập trình viên phụ trách phải đảm bảo đã có đủ:
1. `Method` & `URL endpoint`.
2. `Request DTO` & `Response DTO` dạng TypeScript interface khai báo trong `@mekong/types`.
3. Mã lỗi HTTP và thông điệp lỗi chuẩn (`ApiErrorResponse`).
4. Quyền truy cập bắt buộc (`Permission` hoặc `Role`).
5. Nếu backend chưa xong: Viết mock MSW tương ứng trong thư mục `mocks/` của feature và đánh dấu `TBD`. Tuyệt đối không tự suy diễn DTO khác với tài liệu thiết kế cơ sở dữ liệu.

## 17. Quyết định kỹ thuật đã chốt và checklist triển khai

Mục này thay thế cho danh sách câu hỏi mở trước đây. Các lựa chọn dưới đây được chốt theo kiến trúc React + TypeScript + Vite và monorepo hiện tại của dự án.

### 17.1. Quyết định công nghệ

| Hạng mục | Quyết định thống nhất | Lý do |
|---|---|---|
| Framework | React 19 + TypeScript | Đã có trong `package.json`, phù hợp nhiều portal |
| Build | Vite | Đã có sẵn, phù hợp từng app độc lập |
| Monorepo | npm workspaces | Đã được cấu hình trong `package.json` |
| Routing | React Router | Hỗ trợ route riêng cho customer/staff/admin và protected route |
| UI/styling | Tailwind CSS + shadcn/ui | Dùng chung design system, hạn chế CSS trùng lặp |
| Icon | Lucide React | Nhẹ, thống nhất và dễ tùy chỉnh |
| HTTP client | Axios | Có interceptor cho access token, refresh token và lỗi HTTP |
| Server state | TanStack Query | Cache, loading, retry và refetch thống nhất |
| Form | React Hook Form | Phù hợp form nhiều trường như Job Card, báo giá, khách hàng |
| Validation | Zod | Validate request và tái sử dụng schema để suy ra type |
| Client state | React Context + Zustand khi cần | Context cho auth; Zustand chỉ dùng cho UI state phức tạp |
| Unit/component test | Vitest + Testing Library | Phù hợp Vite và React |
| E2E test | Playwright | Kiểm thử các luồng nghiệp vụ xuyên portal |
| Lint/format | ESLint + Prettier | Kiểm soát chất lượng và format chung |
| Git hook | Husky + lint-staged | Chặn commit lỗi lint/type-check cơ bản |
| Realtime | WebSocket native trước | Không thêm Socket.IO khi backend chưa xác nhận dùng Socket.IO |
| Mock API | MSW | Mock theo HTTP contract, dễ thay bằng backend thật |

Không dùng đồng thời Ant Design, Material UI, Tailwind và CSS framework khác. Component dùng chung phải được đưa vào `packages/ui`.

### 17.2. Quyết định kiến trúc

- 3 FE cùng làm việc trên một `apps/staff-portal`.
- FE 1 (SV06) sở hữu `src/pages/sales`, `src/features/sales` và `src/routes/sales-routes.tsx`.
- FE 2 (SV07) sở hữu `src/pages/service`, `src/features/service` và `src/routes/service-routes.tsx`.
- FE 3 sở hữu `src/pages/parts`, `src/features/parts` và `src/routes/parts-routes.tsx`.
- `customer-portal`, `staff-portal`, `admin-portal` là ba app web độc lập trong cùng monorepo.
- `mobile-app` là app riêng của SV08, không chia sẻ page với web; chỉ chia sẻ types, auth và API client khi phù hợp.
- UI, auth, API client, types, validation và config dùng chung nằm trong `packages/`.
- Mọi API call đi qua `packages/api-client`; component không gọi Axios trực tiếp.
- Mọi DTO/enum dùng từ hai app trở lên nằm trong `packages/types`.
- Mọi API chưa có tài liệu backend chính thức được đánh dấu `TBD` và chỉ dùng mock.

### 17.3. Quyết định API, dữ liệu và trạng thái

- Frontend dùng camelCase: `jobCardId`, `createdAt`, `serviceAdvisorId`.
- Nếu backend trả snake_case, chuyển đổi ở API client.
- Ngày giờ truyền qua API ở ISO-8601; UI hiển thị theo timezone Việt Nam.
- Giá tiền truyền dạng number, UI mới format thành VND.
- Response danh sách dùng một chuẩn có `data` và `meta` pagination.
- Lỗi dùng một chuẩn có `status`, `code`, `message`, `path` và `details`.
- Enum trạng thái đặt trong `packages/types`, không tự tạo enum riêng trong page.
- Với các trường backend đang lưu JSON text như `intakeImages` hoặc `checklistItems`, frontend dùng helper serialize/deserialize tập trung; không tự `JSON.stringify` rải rác trong component.
- Trạng thái backend là nguồn sự thật. Frontend chỉ đổi nhãn/màu hiển thị, không tự thêm trạng thái nghiệp vụ.

### 17.4. Quyết định authentication và quyền

- Token được xử lý trong `packages/auth` và Axios interceptor trong `packages/api-client`.
- Route được bảo vệ bằng `ProtectedRoute`.
- Thao tác được bảo vệ bằng permission, không chỉ bằng cách ẩn nút.
- Khi access token hết hạn, client thử refresh một lần; nếu thất bại thì xóa session và chuyển về `/login`.
- Role dùng đúng mã backend, ví dụ `SERVICE_ADVISOR`, `FOREMAN_QC`, `TECHNICIAN`, `WAREHOUSE_STAFF`, `CAR_SALES_STAFF`.
- Backend vẫn là nơi quyết định quyền cuối cùng; frontend guard chỉ cải thiện trải nghiệm và tránh thao tác sai.

### 17.5. Quyết định ownership và review

| Khu vực | Người phụ trách chính | Quy tắc |
|---|---|---|
| `features/sales`, `pages/sales`, `routes/sales-routes.tsx` | FE 1 (SV06) | FE 2 và FE 3 chỉ sửa khi được review |
| `features/service`, `pages/service`, `routes/service-routes.tsx` | FE 2 (SV07) | FE 1 và FE 3 chỉ sửa khi được review |
| `features/parts`, `pages/parts`, `routes/parts-routes.tsx` | FE 3 | FE 1 và FE 2 chỉ sửa khi được review |
| `packages/ui` | Người được nhóm chỉ định | Mọi thay đổi phải được các module kiểm tra |
| `packages/auth` | Người phụ trách nền tảng | Không tự đổi logic role/token trong feature |
| `packages/api-client` | Backend integration owner | API mới phải kèm DTO và error mapping |
| `packages/types` | Cả 3 FE cùng review | Đây là nguồn type dùng chung |
| `routes/staff-routes.tsx`, `layouts/*` | Cả 3 FE cùng review | Không tự ý đổi layout hoặc master routes |

Mỗi Pull Request phải có ít nhất một reviewer không phải người viết code. Thay đổi trong `packages/*` cần được review bởi đại diện các phân hệ bị ảnh hưởng.

### 17.6. Checklist hoàn thành trước khi bắt đầu tính năng

- [ ] Tính năng thuộc rõ một portal và một owner (FE 1, FE 2 hoặc FE 3).
- [ ] Route đã được thống nhất và không trùng với module khác.
- [ ] DTO và enum đã có trong `packages/types` hoặc được xác nhận là local feature type.
- [ ] API đã có contract; nếu chưa có thì đã đánh dấu `TBD` và có mock.
- [ ] Permission của màn hình và từng thao tác đã được xác định.
- [ ] Loading, empty, error, success và forbidden state đã được thiết kế.
- [ ] Form có React Hook Form + Zod nếu là dữ liệu nhập.
- [ ] API call dùng TanStack Query và `packages/api-client`.
- [ ] Component dùng chung đã được đưa vào `packages/ui` thay vì copy/paste.
- [ ] Có test cho logic quan trọng và permission.
- [ ] Đã chạy lint, type-check, test và build liên quan.

### 17.7. Checklist trước khi merge

- [ ] Không sửa ngoài ownership mà không thông báo.
- [ ] Không có secret hoặc `.env` thật trong commit.
- [ ] Không hard-code URL backend trong component.
- [ ] Không có `any` mới nếu chưa có lý do rõ ràng.
- [ ] Không có API call trực tiếp trong JSX.
- [ ] Không thêm UI framework mới.
- [ ] Không tạo enum trạng thái trùng với `packages/types`.
- [ ] Đã kiểm thử responsive cho màn hình liên quan.
- [ ] Đã cập nhật tài liệu nếu thay đổi route, DTO, permission hoặc API.
- [ ] PR có mô tả, ảnh giao diện và hướng dẫn kiểm thử.

## Kết luận

Ba lập trình viên frontend cùng làm việc trên một ứng dụng `staff-portal`, tách riêng module `sales` (FE 1), `service` (FE 2) và `parts` (FE 3), thay vì tạo 3 ứng dụng riêng lẻ. Các thành phần dùng chung (Auth, UI Kit, Types, API Client, Validation, Config) được tập trung tại `packages/`, còn page và nghiệp vụ riêng nằm trong từng thư mục chuyên trách.

Quy trình này cho phép FE 1, FE 2 và FE 3 làm việc song song 100%, không bị conflict mã nguồn, và đảm bảo tính nhất quán trên toàn hệ thống đại lý ô tô Mekong Auto.

