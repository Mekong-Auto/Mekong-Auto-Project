# Mekong Auto Frontend

Monorepo frontend dùng React, TypeScript, Vite và npm workspaces.

## Các ứng dụng

- `apps/customer-portal`: cổng khách hàng.
- `apps/staff-portal`: nghiệp vụ Sales, Service và Parts.
- `apps/admin-portal`: quản trị và điều hành.
- `apps/mobile-app`: ứng dụng mobile cho kỹ thuật viên/cố vấn.

## Lệnh sau khi cài dependency

```bash
npm run dev:customer
npm run dev:staff
npm run dev:admin
npm run type-check
npm run lint
npm run build
```

Xem [FOLDER.md](./FOLDER.md) và [FRONTEND_TEAM_CONVENTION.md](./FRONTEND_TEAM_CONVENTION.md) trước khi tạo feature mới.
