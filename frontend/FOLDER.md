# Chuẩn tổ chức thư mục Frontend — Mekong Auto

Tài liệu này là chuẩn chính thức để tổ chức toàn bộ frontend Mekong Auto từ đầu đến cuối dự án. Cấu trúc dành cho monorepo React + TypeScript, gồm customer portal, staff portal, admin portal và mobile app.

## 1. Đánh giá cấu trúc hiện tại

Cấu trúc hiện tại đi đúng hướng vì đã tách `apps/`, `packages/` và có một `staff-portal` dùng chung. Tuy nhiên cần chuẩn hóa thêm:

- `parts` phải là module độc lập trong `staff-portal`, không đặt lẫn trong `service`.
- Ba FE phải có ownership rõ: FE 1 phụ trách Sales, FE 2 Service, FE 3 Parts.
- Phải quy định ranh giới giữa `app`, `page`, `feature`, `package` và `shared`.
- Các module phải có cấu trúc nội bộ thống nhất để dễ phát triển và bàn giao.

## 2. Cây thư mục chuẩn

```text
frontend/
├── apps/
│   ├── customer-portal/
│   │   └── src/
│   │       ├── app/              # Bootstrap, providers, cấu hình app
│   │       ├── routes/           # Route customer
│   │       ├── layouts/          # PublicLayout, CustomerLayout
│   │       ├── pages/            # Màn hình theo route
│   │       └── features/         # vehicles, test-drives, warranty...
│   ├── staff-portal/
│   │   └── src/
│   │       ├── app/              # Bootstrap, providers, cấu hình app
│   │       ├── routes/           # Route chung và route module
│   │       ├── layouts/          # StaffLayout, Header, Sidebar
│   │       ├── pages/            # Page mỏng, chỉ ghép feature
│   │       ├── features/
│   │       │   ├── sales/        # FE 1 — Sales & CRM
│   │       │   ├── service/      # FE 2 — Workshop & Warranty
│   │       │   ├── parts/        # FE 3 — Parts & Inventory
│   │       │   └── dashboard/    # Dashboard staff dùng chung
│   │       └── shared/           # Chỉ dùng trong staff-portal
│   ├── admin-portal/
│   │   └── src/
│   │       ├── app/
│   │       ├── routes/
│   │       ├── layouts/
│   │       ├── pages/
│   │       └── features/         # users, roles, reports, audit-logs...
│   └── mobile-app/
│       └── src/
│           ├── app/
│           ├── navigation/
│           ├── screens/
│           ├── features/
│           └── shared/
├── packages/
│   ├── ui/                       # Button, Table, Modal, Badge...
│   ├── auth/                     # Session, token, role, permission
│   ├── api-client/               # HTTP client, interceptor, API modules
│   ├── types/                    # DTO, enum, type dùng chung
│   ├── validation/               # Zod schema dùng chung
│   ├── config/                   # Environment, constants, feature flags
│   ├── test-utils/               # Render helper, fixture, mock provider
│   └── assets/                   # Logo, icon, font dùng chung nếu cần
├── public/
│   └── images/                   # Catalogue, brochure, ảnh sản phẩm
├── tests/
│   ├── e2e/
│   ├── integration/
│   └── fixtures/
├── FOLDER.md
├── FRONTEND_TEAM_CONVENTION.md
├── package.json
├── tsconfig.base.json
├── vite.config.ts
├── eslint.config.js
├── prettier.config.js
└── .env.example
```

Không cần tạo trước mọi file. Chỉ tạo file khi bắt đầu tính năng, nhưng phải đặt đúng vị trí.

## 3. Phân công ba FE

`staff-portal` là một ứng dụng duy nhất. Không tạo ba app riêng và không tạo ba bản sao layout/sidebar.

| FE | Ownership | Thư mục chính |
|---|---|---|
| FE 1 | Sales & CRM | `features/sales`, `pages/sales`, `routes/sales-routes.tsx` |
| FE 2 | Service & Warranty | `features/service`, `pages/service`, `routes/service-routes.tsx` |
| FE 3 | Parts & Inventory | `features/parts`, `pages/parts`, `routes/parts-routes.tsx` |

Các thư mục sau là shared ownership, phải review trước khi sửa:

- `staff-portal/src/app`
- `staff-portal/src/routes`
- `staff-portal/src/layouts`
- `packages/ui`, `auth`, `api-client`, `types`, `validation`

Mỗi FE được sửa sâu trong module của mình. Nếu cần thay đổi package dùng chung hoặc module của FE khác, phải trao đổi và ghi rõ trong PR.

## 4. Cấu trúc bên trong mỗi feature

Ví dụ:

```text
features/service/job-cards/
├── components/          # UI chỉ phục vụ Job Card
├── hooks/               # useJobCards, useJobCardDetail
├── services/            # API mapping của feature
├── schemas/             # Zod schema cho form
├── mocks/               # Mock riêng nếu cần
├── types.ts             # Type cục bộ
├── constants.ts         # Hằng số cục bộ
└── index.ts             # Public exports
```

Áp dụng tương tự cho `sales/leads`, `service/appointments`, `parts/inventory`, `parts/backorders`.

- `components/`: component có kiến thức nghiệp vụ như `JobCardTable`, `LeadPipeline`, `PartsStockTable`.
- `hooks/`: hook lấy dữ liệu và điều phối logic; dùng API qua `packages/api-client`.
- `services/`: request/response mapping và hàm gọi API của feature.
- `schemas/`: validation form bằng Zod.
- `types.ts`, `constants.ts`: chỉ dành cho feature; không tạo lại enum dùng chung.
- `index.ts`: export public, hạn chế import sâu vào nội bộ.

## 5. Vai trò từng thư mục

### `apps/`

Chứa sản phẩm có thể chạy độc lập. App có entry point, package, route và layout riêng; logic dùng chung đưa vào `packages/`.

### `pages/`

Mỗi file là một màn hình/route. Page phải mỏng: đọc params, ghép feature và bố trí layout; không chứa toàn bộ API/nghiệp vụ.

### `routes/`

Khai báo URL, protected route và permission của route. Không viết UI nghiệp vụ trong route.

### `layouts/`

Chứa khung giao diện, header, sidebar, breadcrumb và outlet. Không đặt logic riêng của Sales, Service hoặc Parts.

### `shared/`

Helper hoặc component chỉ dùng trong một app. Nếu dùng từ hai app trở lên, chuyển sang `packages/`.

### `packages/ui/`

Component thuần giao diện: `Button`, `DataTable`, `Modal`, `StatusBadge`, `ConfirmDialog`. Không đặt component nghiệp vụ như `JobCardTable` ở đây.

### `packages/api-client/`

HTTP client, interceptor, API module và error mapping. Component không gọi Axios trực tiếp.

### `packages/types/`

DTO, enum và type được dùng từ hai module/app trở lên. Đây là nguồn chuẩn cho trạng thái Job Card, Task, role và API response.

### `packages/auth/`

Session, access token, refresh token, role, permission, `ProtectedRoute` và permission guard.

### `packages/validation/`

Schema dùng chung. Schema chỉ dùng một feature để trong feature đó.

### `packages/config/`

Environment, URL service, route constants và feature flags.

### `public/`

File tĩnh truy cập bằng URL như ảnh catalogue, logo, brochure. Không đặt code, API response hay secret.

## 6. Route staff chuẩn

```text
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
/staff/service/kanban
/staff/service/tasks
/staff/service/qc
/staff/service/warranty-claims
/staff/parts/catalog
/staff/parts/inventory
/staff/parts/job-card-issues
/staff/parts/backorders
/staff/parts/counter-sales
```

Route Parts phải nằm trong `parts-routes.tsx`, không đặt vào `service-routes.tsx` chỉ vì Parts phục vụ xưởng.

## 7. Quy tắc import

Luồng phụ thuộc được phép:

```text
app/page → feature → packages
app/page → packages
packages → packages nền tảng phù hợp
```

Không được:

- Feature Sales import file nội bộ của Service hoặc Parts.
- Component gọi Axios trực tiếp.
- `packages/ui` import ngược vào `apps/`.
- Tạo vòng phụ thuộc giữa package.
- Copy component dùng chung vào từng module.

## 8. Quy ước đặt tên

- Thư mục: `kebab-case`, ví dụ `job-cards`, `backorders`.
- Component: `PascalCase.tsx`, ví dụ `JobCardTable.tsx`.
- Hook: `use` + camelCase, ví dụ `useJobCards.ts`.
- API/service: `kebab-case`, ví dụ `job-card-api.ts`.
- Schema: `kebab-case-schema.ts`.
- Type dùng chung đặt ở `packages/types`; type cục bộ đặt trong `types.ts`.
- Không dùng tên mơ hồ như `utils2`, `common-new`, `misc`.

## 9. Quy tắc dữ liệu và API

- Frontend dùng camelCase; snake_case của backend chuyển đổi tại API client.
- Ngày giờ truyền ISO-8601, hiển thị theo timezone Việt Nam.
- Tiền truyền dạng number, chỉ format VND ở lớp hiển thị.
- Trạng thái backend là nguồn sự thật; frontend không tự thêm trạng thái nghiệp vụ.
- DTO dùng chung phải đặt trong `packages/types`.
- API chưa có contract chính thức phải đánh dấu TBD và dùng mock đúng shape.
- JSON text như `intakeImages`, `checklistItems` phải serialize/deserialize tập trung.

## 10. Test

```text
features/<module>/**/__tests__/       # Unit/component gần code
tests/integration/                    # Page + API + permission
tests/e2e/                            # Luồng xuyên hệ thống
tests/fixtures/                       # Mock dùng chung
```

Mỗi feature tối thiểu kiểm tra loading, empty, error, success, forbidden, validation và permission. Luồng chính: Appointment → Job Card → Task → cấp Parts → Backorder nếu thiếu hàng → QC → thanh toán → bàn giao.

## 11. Quy trình tạo tính năng mới

1. Xác định portal, module ownership và route.
2. Kiểm tra DTO, enum, permission và API contract.
3. Tạo feature folder đúng module.
4. Tạo service, hook, schema và component.
5. Tạo page mỏng và đăng ký route.
6. Thêm loading/empty/error/success/forbidden state.
7. Viết test.
8. Chạy type-check, lint, test và build.
9. Cập nhật tài liệu nếu thay đổi route, DTO, permission hoặc API.

## 12. Checklist trước khi merge

- [ ] Code nằm đúng ownership của FE.
- [ ] Không tạo app riêng cho Sales, Service hoặc Parts.
- [ ] Không gọi API trực tiếp trong JSX.
- [ ] Không tạo enum trùng.
- [ ] Không copy component dùng chung.
- [ ] Có permission guard.
- [ ] Có đầy đủ các trạng thái UI.
- [ ] Không hard-code URL hoặc secret.
- [ ] Có test phù hợp.
- [ ] Đã chạy lint, type-check, test và build.

## 13. Nguyên tắc quyết định nhanh

- Chỉ dùng trong một feature → đặt trong feature đó.
- Dùng trong nhiều feature của một app → đặt trong `src/shared`.
- Dùng từ hai app trở lên → đặt trong `packages/`.
- Có kiến thức nghiệp vụ → đặt trong feature, không đặt vào `packages/ui`.
- Là bootstrap, route hoặc layout → đặt ở cấp app.

Với cấu trúc này, ba FE có thể phát triển song song trên cùng `staff-portal`, giảm xung đột code và vẫn đủ khả năng mở rộng toàn bộ hệ thống Mekong Auto.

