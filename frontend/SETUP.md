# Hướng dẫn setup và chạy Frontend Mekong Auto

Tài liệu này hướng dẫn setup frontend từ máy mới đến khi chạy được các portal và kiểm tra chất lượng code.

## 1. Công cụ sử dụng

- React + TypeScript.
- Vite.
- npm workspaces.
- React Router.
- TanStack Query.
- Axios.
- React Hook Form.
- Zod.
- Tailwind CSS + shadcn/ui.
- Lucide React.
- date-fns.
- Vitest + Testing Library.
- Playwright.
- ESLint + Prettier.
- Husky + lint-staged.

## 2. Yêu cầu môi trường

Cài Git, Node.js LTS (khuyến nghị Node.js 22 trở lên), npm và VS Code.

Kiểm tra:

    node --version
    npm --version
    git --version

VS Code nên cài ESLint, Prettier, Tailwind CSS IntelliSense, Error Lens và Playwright Test.

## 3. Lấy source code

    git clone <REPOSITORY_URL>
    cd Mekong-Auto-Project\frontend
    git status

Nếu source đã có sẵn, chỉ cần cd tới thư mục frontend và kiểm tra git status trước khi sửa.

## 4. Cài dependency

Đứng tại frontend:

    npm install

Nếu dependency chưa được khai báo đầy đủ, cài nhóm nền tảng:

    npm install react-router-dom axios @tanstack/react-query react-hook-form zod zustand lucide-react date-fns

Cài UI:

    npm install -D tailwindcss @tailwindcss/vite

Cài test:

    npm install -D vitest jsdom @testing-library/react @testing-library/jest-dom @testing-library/user-event playwright msw
    npx playwright install

Cài lint, format và hook:

    npm install -D eslint prettier eslint-config-prettier eslint-plugin-react-hooks eslint-plugin-react-refresh typescript-eslint husky lint-staged

Nếu package đã có trong package.json, chỉ chạy npm install, không cài trùng.

## 5. Tạo biến môi trường

    Copy-Item .env.example .env

Các URL mặc định:

    VITE_AUTH_API_URL=http://localhost:8080
    VITE_SALES_API_URL=http://localhost:8082
    VITE_VEHICLE_API_URL=http://localhost:8083
    VITE_WORKSHOP_API_URL=http://localhost:8084
    VITE_PARTS_API_URL=http://localhost:8085
    VITE_FINANCE_API_URL=http://localhost:8086
    VITE_WS_URL=ws://localhost:8084

Chỉ commit .env.example. Không commit .env hoặc secret.

## 6. Cấu trúc ứng dụng

- apps/customer-portal: cổng khách hàng.
- apps/staff-portal: Sales, Service và Parts.
- apps/admin-portal: quản trị và điều hành.
- apps/mobile-app: app mobile cho kỹ thuật viên/cố vấn.
- packages: UI, auth, API client, types, validation, config và test-utils.
- tests: E2E, integration và fixtures.

Ba FE làm việc như sau:

- FE 1: apps/staff-portal/src/features/sales.
- FE 2: apps/staff-portal/src/features/service.
- FE 3: apps/staff-portal/src/features/parts.

## 7. Chạy portal

Customer Portal:

    npm run dev:customer

Staff Portal:

    npm run dev:staff

Admin Portal:

    npm run dev:admin

Vite sẽ in URL thực tế trong terminal, thường bắt đầu từ http://localhost:5173.

Chạy nhiều portal thì mở ba terminal riêng, cùng đứng tại frontend.

## 8. Mobile App

Mobile app không chạy bằng Vite. Nhóm cần chốt React Native CLI hoặc Expo trước khi triển khai.

Nếu chọn Expo:

    cd apps\mobile-app
    npm install
    npx expo start

Mobile chỉ chia sẻ types, auth, API client và validation khi phù hợp; không chia sẻ page/layout web.

## 9. Kiểm tra TypeScript, lint và format

    npm run type-check
    npm run lint
    npm run format:check

Format toàn bộ:

    npm run format

Kiểm tra riêng Staff Portal:

    npm run type-check --workspace=apps/staff-portal
    npm run lint --workspace=apps/staff-portal

## 10. Test

Unit/component test:

    npm test

Chế độ watch:

    npm run test:watch

E2E:

    npx playwright test
    npx playwright show-report

Luồng E2E chính:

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

## 11. Build

Build toàn bộ:

    npm run build

Build riêng Staff Portal:

    npm run build --workspace=apps/staff-portal

Không commit thư mục dist.

## 12. Thứ tự chạy toàn hệ thống

1. Khởi động PostgreSQL, Redis và Mockoon bằng Docker.
2. Khởi động backend services.
3. Khởi động AI service nếu cần Lead Scoring.
4. Kiểm tra URL API trong .env.
5. Chạy Customer, Staff và Admin Portal.
6. Chạy test khi các service cần thiết đã sẵn sàng.

Nếu backend chưa có API chính thức, dùng mock đúng DTO và đánh dấu TBD.

## 13. Quy trình hằng ngày

    git pull
    npm install
    npm run type-check
    npm run lint
    npm run dev:staff

Trước khi commit:

    npm run format:check
    npm run type-check
    npm run lint
    npm test
    npm run build
    git status

## 14. Lỗi thường gặp

- npm không nhận lệnh: cài Node.js LTS và mở terminal mới.
- Cannot find module: chạy npm install và kiểm tra package workspace.
- API không kết nối: kiểm tra backend, port, CORS và file .env.
- Alias không hoạt động: kiểm tra tsconfig.base.json, Vite config và tên package.
- Playwright lỗi: chạy npx playwright install.
- Port bị chiếm: dừng process cũ hoặc dùng port khác.

## 15. Checklist hoàn tất

- [ ] Node.js và npm đã cài.
- [ ] Đã chạy npm install.
- [ ] Đã tạo .env từ .env.example.
- [ ] Customer Portal chạy được.
- [ ] Staff Portal chạy được.
- [ ] Admin Portal chạy được.
- [ ] npm run type-check không lỗi.
- [ ] npm run lint không lỗi.
- [ ] npm test chạy được.
- [ ] npm run build chạy được.
- [ ] Đã đọc FOLDER.md.
- [ ] Đã đọc FRONTEND_TEAM_CONVENTION.md.

Sau checklist này, nhóm mới bắt đầu phát triển feature nghiệp vụ.
