# Mekong Auto Frontend — Hướng dẫn setup và phát triển

Tài liệu này hướng dẫn setup frontend hiện tại theo [FRONTEND_TEAM_CONVENTION.md](./FRONTEND_TEAM_CONVENTION.md). Frontend dùng React, TypeScript, Vite và npm workspaces.

## 1. Hiện trạng

Đã có scaffold cho `customer-portal`, `staff-portal`, `admin-portal`, `mobile-app`, các package dùng chung và ảnh tại `public/images`.

Chưa có đầy đủ dependency, cấu hình TypeScript/Vite/lint/format và màn hình nghiệp vụ thật. Vì vậy cần cài đặt và cấu hình trước khi code.

## 2. Cài công cụ

Cài các công cụ:

- Node.js LTS, khuyến nghị Node.js 20 hoặc mới hơn trong dòng LTS.
- npm đi kèm Node.js.
- Git.
- Visual Studio Code.

Kiểm tra bằng PowerShell:

```powershell
node --version
npm --version
git --version
```

Extension nên dùng: ESLint, Prettier, Tailwind CSS IntelliSense, Error Lens và GitLens.

## 3. Cài dependency

```powershell
Set-Location 'C:\Users\LENOVO\Downloads\Mekong-Auto-Project\frontend'
npm install
```

Root `package.json` hiện đã có workspaces:

```text
packages/*
apps/*
```

Cài nhóm thư viện thống nhất:

```powershell
npm install react-router-dom axios @tanstack/react-query react-hook-form zod date-fns lucide-react zustand
npm install -D tailwindcss @tailwindcss/vite prettier eslint eslint-plugin-react-hooks eslint-plugin-react-refresh vitest @testing-library/react @testing-library/jest-dom @testing-library/user-event jsdom playwright msw husky lint-staged
npm install -D @typescript-eslint/parser
```

Không cài thêm Ant Design, Material UI hoặc CSS framework khác. Dự án dùng Tailwind CSS + shadcn/ui.

Chỉ cài `socket.io-client` nếu backend xác nhận dùng Socket.IO. Nếu backend dùng WebSocket chuẩn, dùng API WebSocket của trình duyệt.

## 4. Vai trò thư viện

| Thư viện | Mục đích |
|---|---|
| React Router | Route và protected route |
| Axios | HTTP client, interceptor và token |
| TanStack Query | Cache và server state |
| React Hook Form | Form nghiệp vụ |
| Zod | Validate form và DTO |
| Tailwind CSS + shadcn/ui | UI thống nhất |
| Lucide React | Icon |
| Vitest + Testing Library | Unit/component test |
| Playwright | E2E test |
| MSW | Mock API |
| ESLint + Prettier | Kiểm tra và format code |

## 5. Cấu hình môi trường

Tạo `.env.local` ở thư mục `frontend`:

```env
VITE_AUTH_API_URL=http://localhost:8080
VITE_SALES_API_URL=http://localhost:8082
VITE_VEHICLE_API_URL=http://localhost:8083
VITE_WORKSHOP_API_URL=http://localhost:8084
VITE_PARTS_API_URL=http://localhost:8085
VITE_FINANCE_API_URL=http://localhost:8086
VITE_WS_URL=ws://localhost:8084
```

Không commit `.env.local`, token, password hoặc secret.

## 6. Chạy dự án

Từ thư mục `frontend`:

```powershell
npm run dev:customer
npm run dev:staff
npm run dev:admin
```

Nếu chạy đồng thời, cấu hình port riêng cho từng app, ví dụ:

```text
Customer Portal: http://localhost:5173
Staff Portal:    http://localhost:5174
Admin Portal:    http://localhost:5175
```

Port thật phụ thuộc cấu hình Vite.

## 8. Kiểm tra dự án

```powershell
npm run type-check
npm run lint
npm run build
```

Không merge code khi type-check hoặc build lỗi.

## 9. Thứ tự bắt đầu code

### Nền tảng chung

Hoàn thiện trước:

```text
packages/config
packages/types
packages/auth
packages/api-client
packages/ui
```

Các phần cần có: environment, role/permission, HTTP client, error mapping, auth provider, protected route, Button, Input, Modal, Table, Badge và Toast.

### Staff Portal — SV07

Theo thứ tự:

1. Appointment và tiếp nhận xe.
2. Job Card.
3. Job Task.
4. Kanban 25 khoang.
5. Quotation.
6. QC.
7. Warranty Claim.
8. Parts và Backorder.
9. WebSocket realtime.

### Staff Portal — SV06

Theo thứ tự:

1. Lead.
2. Customer.
3. Test Drive.
4. Quote.
5. VIN Hold.
6. VIN 360.
7. Sales Dashboard.

## 10. Quy trình làm một feature

Ví dụ Job Card:

```text
apps/staff-portal/src/features/service/job-cards/
├── components/JobCardTable.tsx
├── components/JobCardForm.tsx
├── hooks/useJobCards.ts
├── services/job-card-api.ts
├── schemas/job-card-schema.ts
├── types.ts
└── index.ts
```

Trình tự:

1. Xác nhận API và permission.
2. Định nghĩa DTO/enum trong `packages/types`.
3. Tạo API adapter trong `packages/api-client`.
4. Tạo Zod schema.
5. Tạo TanStack Query hook.
6. Tạo component và page.
7. Xử lý loading, empty, error, success và forbidden state.
8. Viết test.
9. Chạy type-check, lint và build.

Component không gọi Axios trực tiếp; API phải đi qua `packages/api-client`.

## 11. Khi backend chưa sẵn sàng

Dùng MSW hoặc fixture trong `tests/fixtures`.

- Mock phải giữ đúng shape DTO dự kiến.
- Không đặt mock data trực tiếp trong JSX.
- API chưa có contract phải đánh dấu `TBD`.
- Không tự suy đoán endpoint thật.
- Khi backend có contract, thay mock bằng API adapter.

## 12. Sử dụng ảnh

Ảnh đã đúng vị trí:

```text
frontend/public/images/
```

Sử dụng bằng URL public:

```tsx
<img src="/images/Toyota_Camry/General_Illustrations_2026/exterior/example.jpg" />
```

Không dùng đường dẫn tuyệt đối `C:\...` trong code và không đổi tên ảnh hàng loạt nếu chưa cập nhật mapping.

## 14. Sự cố thường gặp

### Không nhận diện `npm`

Cài Node.js LTS, mở lại VS Code và kiểm tra lại `node --version`.

### Workspace không chạy

```powershell
npm install
```

Sau đó kiểm tra tên `package.json` trong `apps/*`.

### Không gọi được backend

Kiểm tra backend có chạy, URL trong `.env.local`, CORS, Authorization và request có đúng contract hay không.

### Ảnh không hiển thị

Ảnh phải nằm trong `public/images` và URL phải bắt đầu bằng `/images/...`.

## 15. Checklist setup

- [ ] Đã cài Node.js LTS, npm, Git và VS Code.
- [ ] Đã chạy `npm install` tại `frontend`.
- [ ] Đã tạo `.env.local` từ `.env.example`.
- [ ] Đã tạo cấu hình TypeScript, Vite, ESLint và Prettier.
- [ ] Đã cài dependency đã thống nhất.
- [ ] Customer Portal chạy được.
- [ ] Staff Portal chạy được.
- [ ] Admin Portal chạy được.
- [ ] `type-check`, `lint` và `build` chạy được.
- [ ] Ảnh trong `public/images` hiển thị được.
- [ ] Đã thống nhất ownership và API contract với frontend/backend.

## 16. Cập nhật trạng thái setup

Các phần cấu hình ban đầu đã hoàn thành:

- `tsconfig.base.json` đã được điền cấu hình.
- Mỗi app và package đã có `tsconfig.json` kế thừa cấu hình gốc.
- `vite.config.ts`, `eslint.config.js` và `prettier.config.js` đã có cấu hình cơ bản.
- Các workspace đã có script `type-check`, `lint` và `build`.
- Đã cài `@typescript-eslint/parser` để ESLint đọc TypeScript/TSX.
- Root package đã dùng ESM cho các file config.
- `mobile-app/src/index.ts` đã được thêm để TypeScript có input.

Ba lệnh kiểm tra sau đã chạy thành công:

```powershell
npm run type-check
npm run lint
npm run build
```

Npm vẫn báo 7 cảnh báo bảo mật mức moderate từ dependency gián tiếp. Chưa chạy `npm audit fix --force` để tránh tự động nâng version lớn.

## 17. Lệnh nhanh

```powershell
Set-Location 'C:\Users\LENOVO\Downloads\Mekong-Auto-Project\frontend'
npm install
npm run dev:customer
npm run dev:staff
npm run dev:admin
npm run type-check
npm run lint
npm run build
```

