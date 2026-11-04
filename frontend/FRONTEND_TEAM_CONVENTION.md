# Mekong Auto — Quy ước thống nhất toàn bộ Frontend

> Tài liệu dùng để thống nhất giữa các thành viên frontend trước khi triển khai. Đây là quy ước ở cấp frontend; các API chưa được backend xác nhận phải được đánh dấu `TBD`, không tự suy đoán thành API chính thức.

## 1. Phạm vi và mục tiêu

Frontend Mekong Auto là một monorepo React + TypeScript + Vite, phục vụ hệ thống đại lý ô tô 3S:

- Bán xe và CRM.
- Quản lý kho xe và VIN.
- Xưởng dịch vụ, Job Card và điều phối 25 khoang.
- Phụ tùng, tồn kho và backorder.
- Tài chính, thanh toán và quyết toán.
- Cổng khách hàng.
- Cổng nhân viên.
- Cổng quản trị.
- Ứng dụng mobile cho kỹ thuật viên/cố vấn dịch vụ.

Mục tiêu của quy ước:

1. Hai hoặc nhiều frontend có thể làm việc song song mà không sửa nhầm cùng một khu vực.
2. Các portal dùng chung một hệ thống UI, auth, type và API client.
3. Không để logic nghiệp vụ bị lặp ở nhiều app.
4. Khi backend thay đổi, chỉ cần cập nhật một lớp tích hợp chung.
5. Có thể bắt đầu bằng mock API nhưng không làm sai cấu trúc API thật.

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
│   │       │   ├── staff-routes.tsx
│   │       │   ├── sales-routes.tsx
│   │       │   └── service-routes.tsx
│   │       ├── layouts/
│   │       │   ├── StaffLayout.tsx
│   │       │   ├── StaffHeader.tsx
│   │       │   └── StaffSidebar.tsx
│   │       ├── pages/
│   │       │   ├── DashboardPage.tsx
│   │       │   ├── sales/
│   │       │   │   ├── SalesDashboardPage.tsx
│   │       │   │   ├── LeadPipelinePage.tsx
│   │       │   │   ├── CustomerDetailPage.tsx
│   │       │   │   ├── TestDrivePage.tsx
│   │       │   │   ├── QuotePage.tsx
│   │       │   │   ├── VinHoldPage.tsx
│   │       │   │   └── Vin360Page.tsx
│   │       │   └── service/
│   │       │       ├── ServiceDashboardPage.tsx
│   │       │       ├── AppointmentPage.tsx
│   │       │       ├── ReceptionPage.tsx
│   │       │       ├── JobCardListPage.tsx
│   │       │       ├── JobCardDetailPage.tsx
│   │       │       ├── Kanban25BaysPage.tsx
│   │       │       ├── TechnicianTaskPage.tsx
│   │       │       ├── PartsInventoryPage.tsx
│   │       │       ├── PartsCounterPage.tsx
│   │       │       ├── BackorderPage.tsx
│   │       │       ├── QCInspectionPage.tsx
│   │       │       ├── WarrantyClaimPage.tsx
│   │       │       └── ServiceSettlementPage.tsx
│   │       ├── features/
│   │       │   ├── sales/
│   │       │   │   ├── components/
│   │       │   │   ├── hooks/
│   │       │   │   ├── services/
│   │       │   │   ├── schemas/
│   │       │   │   └── types.ts
│   │       │   └── service/
│   │       │       ├── appointments/
│   │       │       ├── job-cards/
│   │       │       ├── tasks/
│   │       │       ├── kanban/
│   │       │       ├── quotations/
│   │       │       ├── parts/
│   │       │       ├── qc/
│   │       │       ├── warranty/
│   │       │       ├── websocket/
│   │       │       └── shared/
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

Chứa login state, token, user hiện tại, role guard và permission guard. Không đặt logic hiển thị riêng của Sales hoặc Service trong package này.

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

## 5. Phân chia ownership giữa hai frontend

### SV06 — Sales & CRM

Phụ trách:

```text
apps/staff-portal/src/pages/sales/
apps/staff-portal/src/features/sales/
```

Nghiệp vụ:

- Showroom.
- Lead và pipeline.
- AI Hot/Warm/Cold.
- Customer 360.
- Lái thử.
- Báo giá xe.
- Giữ VIN.
- Dashboard bán hàng.

### SV07 — Service & Parts

Phụ trách:

```text
apps/staff-portal/src/pages/service/
apps/staff-portal/src/features/service/
```

Nghiệp vụ:

- Tiếp nhận xe.
- Appointment.
- Job Card.
- Job Task.
- Kanban 25 khoang.
- WebSocket xưởng.
- Phụ tùng và tồn kho.
- Backorder.
- QC.
- Claim bảo hành.
- Quyết toán dịch vụ.

### Khu vực không được tự ý sửa

Hai thành viên cần phân công người review chính cho:

```text
packages/ui/
packages/auth/
packages/api-client/
packages/types/
packages/validation/
packages/config/
apps/staff-portal/src/routes/
apps/staff-portal/src/layouts/
```

Không commit thay đổi lớn vào các khu vực này nếu chưa thông báo người còn lại.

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

Các role phải dùng đúng tên backend:

```ts
type Role =
  | "CUSTOMER"
  | "CAR_SALES_STAFF"
  | "SERVICE_ADVISOR"
  | "FOREMAN_QC"
  | "TECHNICIAN"
  | "WAREHOUSE_STAFF"
  | "VEHICLE_WAREHOUSE"
  | "FINANCE_CASHIER"
  | "SYSTEM_ADMIN"
  | "GENERAL_MANAGER"
  | "SALES_MANAGER";
```

Frontend phải có:

- Protected route.
- Permission guard cho nút/thao tác.
- Trang 403.
- Không hiển thị menu không có quyền.
- Không xem việc ẩn nút là cơ chế bảo mật duy nhất; backend vẫn phải kiểm tra quyền.

## 9. Quy ước route

```text
/login

/customer
/customer/vehicles
/customer/vehicles/:modelCode
/customer/test-drives
/customer/service-bookings
/customer/repair-tracking
/customer/warranty

/staff
/staff/sales/leads
/staff/sales/customers
/staff/sales/test-drives
/staff/sales/quotes
/staff/sales/vin-holds
/staff/sales/vin-360

/staff/service/appointments
/staff/service/reception
/staff/service/job-cards
/staff/service/job-cards/:id
/staff/service/kanban
/staff/service/tasks
/staff/service/parts
/staff/service/backorders
/staff/service/qc
/staff/service/warranty-claims
/staff/service/settlement

/admin
/admin/users
/admin/roles
/admin/vehicles
/admin/reports
/admin/audit-logs
/admin/ai-metrics
```

Route page chỉ nên nằm trong ownership của module tương ứng. Không tạo route mới ngoài quy ước mà chưa thống nhất.

## 10. Quy ước trạng thái nghiệp vụ

Enum dùng chung phải đặt trong `packages/types`.

Ví dụ Job Card:

```ts
type JobCardStatus =
  | "INTAKE"
  | "QUOTED"
  | "CUSTOMER_APPROVED"
  | "IN_PROGRESS"
  | "QC_PENDING"
  | "QC_PASSED"
  | "PAYMENT_PENDING"
  | "COMPLETED"
  | "CLOSED";
```

Ví dụ Job Task:

```ts
type JobTaskStatus =
  | "PENDING"
  | "DISPATCHED"
  | "IN_PROGRESS"
  | "PAUSED"
  | "FINISHED";
```

Nếu backend có alias khác frontend, phải ghi rõ trong `packages/types` và normalize tại API client. Không tự tạo thêm trạng thái để làm giao diện đẹp hơn.

## 11. Quy ước component

Tên component dùng PascalCase:

```text
JobCardTable.tsx
ServiceQuotationForm.tsx
PartsStockBadge.tsx
```

Hook dùng camelCase với tiền tố `use`:

```text
useJobCards.ts
useServiceQuotation.ts
useCurrentUser.ts
```

Component chung không được biết các khái niệm riêng như Job Card, Lead hoặc VIN Hold. Ví dụ:

- Đúng: `DataTable`, `StatusBadge`, `ConfirmDialog` trong `packages/ui`.
- Sai: `JobCardTable` trong `packages/ui` nếu chỉ Service dùng.

## 12. Mock API và dữ liệu phát triển

Trong thời gian backend chưa hoàn thiện:

- Dùng mock data trong `tests/fixtures` hoặc feature tương ứng.
- Mock phải giữ đúng shape của DTO dự kiến.
- Gắn cờ `mock` rõ ràng.
- Không đưa dữ liệu mock vào production build.
- Không hard-code dữ liệu trong JSX.

Ví dụ:

```text
features/service/job-cards/mocks/job-card.mock.ts
```

Khi backend gửi contract mới, chỉ cập nhật mock và API mapping, không viết lại toàn bộ page.

## 13. Biến môi trường

Mỗi app có thể có URL riêng, nhưng tên biến phải thống nhất:

```env
VITE_AUTH_API_URL=http://localhost:8080
VITE_SALES_API_URL=http://localhost:8082
VITE_VEHICLE_API_URL=http://localhost:8083
VITE_WORKSHOP_API_URL=http://localhost:8084
VITE_PARTS_API_URL=http://localhost:8085
VITE_FINANCE_API_URL=http://localhost:8086
VITE_WS_URL=ws://localhost:8084
```

Chỉ commit `.env.example`, không commit `.env` có secret.

## 14. Git và quy trình làm việc

### Branch

```text
main
develop
feature/staff-sales-leads
feature/staff-service-job-card
feature/staff-service-kanban
feature/customer-vehicle-catalog
fix/auth-refresh-token
```

### Commit

```text
feat(service): add job card list
feat(sales): add lead pipeline
feat(ui): add reusable status badge
fix(auth): handle expired access token
refactor(api): normalize workshop response
test(service): add job card form tests
```

### Pull request

Mỗi PR cần ghi:

- Mục đích.
- Route/module bị ảnh hưởng.
- API sử dụng.
- Screenshot nếu thay đổi UI.
- Cách test.
- Có ảnh hưởng package dùng chung hay không.

Không merge PR nếu `type-check`, `lint`, test hoặc build bị lỗi.

## 15. Kiểm thử tối thiểu

### Unit/component

- Component hiển thị đúng loading/error/empty state.
- Form validate đúng dữ liệu.
- Status badge hiển thị đúng màu và nhãn.
- Permission guard chặn đúng role.

### Integration

- Tạo Appointment.
- Tạo Job Card từ Appointment.
- Thêm Task.
- Đổi trạng thái Task.
- Tạo và approve Quotation.
- Tạo QC.
- Tra cứu Warranty Claim theo VIN.

### E2E

Luồng quan trọng:

```text
Login
→ Tiếp nhận xe
→ Tạo Job Card
→ Thêm Task
→ Phân công khoang/kỹ thuật viên
→ Tạo báo giá
→ Khách duyệt
→ QC Passed
→ Thanh toán
→ Bàn giao
```

## 16. Quy trình thống nhất với backend

Với mỗi API, hai bên phải chốt:

```text
Method
URL
Request DTO
Response DTO
Enum
Permission
HTTP status
Error response
Pagination/filter
Upload/realtime nếu có
```

Các API chưa có tài liệu phải ghi `TBD`, gồm các phần thường còn thiếu:

- Parts service.
- Kanban 25 khoang.
- WebSocket.
- Upload ảnh hiện trạng.
- Authentication/RBAC.
- Pagination và filtering.
- Notification.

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

- SV06 và SV07 cùng làm trong một `apps/staff-portal`.
- SV06 sở hữu `src/pages/sales` và `src/features/sales`.
- SV07 sở hữu `src/pages/service` và `src/features/service`.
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
- Role dùng đúng mã backend, ví dụ `SERVICE_ADVISOR`, `FOREMAN_QC`, `TECHNICIAN`.
- Backend vẫn là nơi quyết định quyền cuối cùng; frontend guard chỉ cải thiện trải nghiệm và tránh thao tác sai.

### 17.5. Quyết định ownership và review

| Khu vực | Người phụ trách chính | Quy tắc |
|---|---|---|
| `features/sales` | SV06 | SV07 chỉ sửa khi được review |
| `features/service` | SV07 | SV06 chỉ sửa khi được review |
| `packages/ui` | Người được nhóm chỉ định | Mọi thay đổi phải được cả hai module kiểm tra |
| `packages/auth` | Người phụ trách nền tảng | Không tự đổi logic role/token trong feature |
| `packages/api-client` | Backend integration owner | API mới phải kèm DTO và error mapping |
| `packages/types` | Hai frontend cùng review | Đây là nguồn type dùng chung |
| `routes`/`layouts` | Cùng review | Không tự ý đổi route hoặc sidebar của portal |

Mỗi Pull Request phải có ít nhất một reviewer không phải người viết code. Thay đổi `packages/*` cần được review bởi cả SV06 và SV07.

### 17.6. Checklist hoàn thành trước khi bắt đầu tính năng

- [ ] Tính năng thuộc rõ một portal và một owner.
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

Hai frontend nên cùng làm trên một `staff-portal`, tách riêng module `sales` và `service`, thay vì tạo hai ứng dụng độc lập. Các thành phần dùng chung phải nằm trong `packages`, còn page và nghiệp vụ riêng nằm trong `apps`.

Trong giai đoạn đầu, ưu tiên chốt UI framework, DTO, route, role, API client và enum trạng thái. Sau đó SV06 có thể làm Sales/CRM và SV07 làm Service/Parts song song mà ít xung đột code.

