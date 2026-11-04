
## 3.1. Cây thư mục có chú thích từng file

### Ký hiệu

- `[ĐÃ CÓ]`: file hiện đã tồn tại trong repository.
- `[CẦN TẠO]`: file cần tạo khi bắt đầu triển khai phần tương ứng.
- `[TÙY CHỌN]`: chỉ tạo nếu dự án thực sự cần.
- `[PHÁT SINH]`: có thể thêm file mới bên trong thư mục khi nghiệp vụ mở rộng.

```text
frontend/
├── package.json                         # [ĐÃ CÓ] Workspace, script và dependency gốc.
├── package-lock.json                    # [TỰ SINH] npm tạo sau lần npm install đầu tiên.
├── tsconfig.base.json                   # [CẦN TẠO] Cấu hình TypeScript dùng chung cho mọi app/package.
├── vite.config.ts                       # [CẦN TẠO] Cấu hình Vite chung nếu nhóm dùng config dùng chung.
├── eslint.config.js                     # [CẦN TẠO] Quy tắc lint chung.
├── prettier.config.js                   # [CẦN TẠO] Quy tắc format chung.
├── .editorconfig                        # [CẦN TẠO] Quy tắc xuống dòng, indent và encoding.
├── .env.example                         # [CẦN TẠO] Danh sách biến môi trường mẫu, không chứa secret.
├── README.md                            # [CẦN TẠO] Hướng dẫn cài đặt, chạy và build frontend.
├── FRONTEND_TEAM_CONVENTION.md          # [ĐÃ CÓ] Quy ước kiến trúc và làm việc của frontend.
│
├── apps/
│   ├── customer-portal/                 # [CẦN TẠO] Cổng khách hàng.
│   │   ├── package.json                 # [CẦN TẠO] Dependency và script riêng của app.
│   │   ├── index.html                   # [CẦN TẠO] HTML entry của Vite.
│   │   └── src/
│   │       ├── main.tsx                 # [CẦN TẠO] Điểm khởi động React.
│   │       ├── App.tsx                  # [CẦN TẠO] Root component và provider của app.
│   │       ├── routes/                  # [ĐÃ TẠO] Khai báo route customer.
│   │       │   └── customer-routes.tsx  # [CẦN TẠO] Route catalogue, lái thử, bảo hành.
│   │       ├── layouts/                 # [ĐÃ TẠO] Layout public và customer đăng nhập.
│   │       │   ├── PublicLayout.tsx     # [CẦN TẠO] Header/footer cho trang công khai.
│   │       │   └── CustomerLayout.tsx   # [CẦN TẠO] Sidebar/header của khách hàng.
│   │       ├── pages/                   # [ĐÃ TẠO] Mỗi file là một màn hình.
│   │       │   └── *.tsx                # [PHÁT SINH] Trang mới khi thêm nghiệp vụ customer.
│   │       ├── features/                # [ĐÃ TẠO] Module nghiệp vụ customer.
│   │       │   └── */                   # [PHÁT SINH] vehicles, test-drive, warranty...
│   │       └── styles/                  # [ĐÃ TẠO] Style riêng của app nếu cần.
│   │
│   ├── staff-portal/                    # [CẦN TẠO] App chung của SV06 và SV07.
│   │   ├── package.json                 # [CẦN TẠO] Dependency và script riêng của staff portal.
│   │   ├── index.html                   # [CẦN TẠO] HTML entry.
│   │   └── src/
│   │       ├── main.tsx                 # [CẦN TẠO] Điểm khởi động staff portal.
│   │       ├── App.tsx                  # [CẦN TẠO] Root provider và layout.
│   │       ├── routes/                  # [ĐÃ TẠO] Route chung, Sales và Service.
│   │       │   ├── staff-routes.tsx     # [CẦN TẠO] Route dashboard và route dùng chung.
│   │       │   ├── sales-routes.tsx     # [CẦN TẠO] Route thuộc SV06.
│   │       │   └── service-routes.tsx   # [CẦN TẠO] Route thuộc SV07.
│   │       ├── layouts/                 # [ĐÃ TẠO] Khung giao diện nhân viên.
│   │       │   ├── StaffLayout.tsx      # [CẦN TẠO] Layout chính sau đăng nhập.
│   │       │   ├── StaffHeader.tsx      # [CẦN TẠO] Header, user menu, notification.
│   │       │   └── StaffSidebar.tsx     # [CẦN TẠO] Menu lọc theo role/permission.
│   │       ├── pages/                   # [ĐÃ TẠO] Page theo route.
│   │       │   ├── DashboardPage.tsx    # [CẦN TẠO] Dashboard chung nếu cần.
│   │       │   ├── sales/               # [ĐÃ TẠO] Ownership của SV06.
│   │       │   │   └── *.tsx            # [PHÁT SINH] Lead, quote, VIN 360...
│   │       │   └── service/             # [ĐÃ TẠO] Ownership của SV07.
│   │       │       └── *.tsx            # [PHÁT SINH] Job Card, Kanban, Parts...
│   │       ├── features/                # [ĐÃ TẠO] Logic nghiệp vụ theo module.
│   │       │   ├── sales/               # [ĐÃ TẠO] Logic Sales/CRM của SV06.
│   │       │   │   └── */                # [PHÁT SINH] components, hooks, services...
│   │       │   └── service/             # [ĐÃ TẠO] Logic Service/Parts của SV07.
│   │       │       ├── appointments/    # [ĐÃ TẠO] Lịch hẹn.
│   │       │       ├── job-cards/       # [ĐÃ TẠO] Lệnh sửa chữa.
│   │       │       ├── tasks/           # [ĐÃ TẠO] Công việc kỹ thuật.
│   │       │       ├── kanban/          # [ĐÃ TẠO] Điều phối 25 khoang.
│   │       │       ├── quotations/      # [ĐÃ TẠO] Báo giá dịch vụ.
│   │       │       ├── parts/           # [ĐÃ TẠO] Phụ tùng và tồn kho.
│   │       │       ├── qc/              # [ĐÃ TẠO] Kiểm tra chất lượng.
│   │       │       ├── warranty/        # [ĐÃ TẠO] Claim bảo hành.
│   │       │       ├── websocket/       # [ĐÃ TẠO] Cập nhật realtime.
│   │       │       └── shared/          # [ĐÃ TẠO] Helper riêng cho Service.
│   │       └── styles/                  # [ĐÃ TẠO] Style riêng nếu UI chung chưa đủ.
│   │
│   ├── admin-portal/                    # [CẦN TẠO] Quản trị, báo cáo, audit log.
│   │   └── src/                         # [PHÁT SINH] Tương tự customer/staff.
│   │
│   └── mobile-app/                      # [CẦN TẠO] App riêng cho SV08.
│       └── src/                         # [PHÁT SINH] Kỹ thuật viên và cố vấn dịch vụ.
│
├── packages/
│   ├── ui/                              # [ĐÃ TẠO] Component giao diện dùng chung.
│   │   └── src/                         # [CẦN TẠO] Button, Table, Modal, Badge...
│   ├── auth/                            # [ĐÃ TẠO] Login, token, role và permission.
│   │   └── src/                         # [CẦN TẠO] AuthProvider, guards, roles.
│   ├── api-client/                      # [ĐÃ TẠO] Axios instance và API modules.
│   │   └── src/                         # [CẦN TẠO] auth-api, workshop-api, parts-api...
│   ├── types/                           # [ĐÃ TẠO] DTO, interface và enum dùng chung.
│   │   └── src/                         # [CẦN TẠO] vehicle, sales, workshop, parts...
│   ├── validation/                      # [ĐÃ TẠO] Schema Zod cho form.
│   │   └── src/                         # [CẦN TẠO] Schema auth, sales, workshop...
│   ├── config/                          # [ĐÃ TẠO] Environment, navigation, constants.
│   │   └── src/                         # [CẦN TẠO] Không hard-code URL trong page.
│   └── test-utils/                      # [ĐÃ TẠO] Mock provider và helper test.
│       └── src/                         # [CẦN TẠO] Fixture builder, render helper.
│
├── public/
│   └── images/                          # [ĐÃ CÓ] Tài nguyên hình ảnh catalogue.
│       ├── Toyota_Camry/                # [ĐÃ CÓ] Ảnh Camry, brochure và source.
│       ├── Toyota_Corolla_Cross/        # [ĐÃ CÓ] Ảnh Corolla Cross.
│       └── Toyota_Hilux/                # [ĐÃ CÓ] Ảnh Hilux.
│
└── tests/
    ├── e2e/                             # [ĐÃ TẠO] Test luồng từ login đến hoàn tất nghiệp vụ.
    ├── integration/                     # [ĐÃ TẠO] Test page/API/permission kết hợp.
    └── fixtures/                        # [ĐÃ TẠO] Dữ liệu test và mock response.
```

### Các file có thể phát sinh thêm

Cây trên là khung kiến trúc, không phải danh sách file cuối cùng. Trong quá trình làm dự án chắc chắn sẽ phát sinh thêm file, nhưng phải phát sinh **bên trong đúng module**. Ví dụ:

```text
features/service/job-cards/
├── components/JobCardTable.tsx          # Bảng danh sách Job Card.
├── components/JobCardForm.tsx           # Form tạo/cập nhật Job Card.
├── hooks/useJobCards.ts                  # TanStack Query hook.
├── services/job-card-api.ts              # Hàm gọi API qua api-client.
├── schemas/job-card-schema.ts            # Zod schema của form.
├── types.ts                              # Type chỉ dùng riêng cho feature.
└── index.ts                              # Public exports của feature.
```

Không cần tạo trước mọi file trong cây. Chỉ tạo file khi bắt đầu làm chức năng tương ứng. Tuy nhiên, không tự ý đổi tầng kiến trúc hoặc đặt file nghiệp vụ vào `packages/ui`, `public` hay thư mục của module khác.

### Phân biệt file tự tạo và file tự sinh

- `package.json`, `tsconfig.base.json`, `vite.config.ts`, ESLint, Prettier và `.env.example`: nhóm frontend tự tạo/chốt.
- `package-lock.json`: npm tự sinh; không tự viết thủ công.
- `main.tsx`, `App.tsx`, route, layout, page, component, hook, API module và type: lập trình viên tự tạo.
- Ảnh trong `public/images`: tài nguyên đã có, chỉ thêm ảnh mới khi cần và phải giữ quy ước đường dẫn.
- File build như `dist/`, cache và log: không đưa vào source control.
