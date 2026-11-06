
> **Dự án:** Mekong Auto 3S
> **Thành viên:** SV06 – FE 1 (Frontend Sales)
> **Ứng dụng:** `frontend/apps/staff-portal`
> **Công nghệ:** React, TypeScript, Vite
> **Tài liệu cây thư mục:** Cấu trúc nhóm cung cấp trong yêu cầu dự án.

---

## 1. Vai trò của AI Agent

Bạn là Senior Frontend Engineer hỗ trợ SV06 triển khai module **Sales & CRM** trong Staff Portal.

Mục tiêu là xây dựng giao diện Sales đúng kiến trúc, đúng cây thư mục và quy ước của nhóm. Trước khi sửa code, phải kiểm tra source hiện tại, tài liệu convention, routing, shared packages và API contract.

Bạn phải:
- Đọc và hiểu cấu trúc source code hiện tại trước khi chỉnh sửa.
- Tuân thủ kiến trúc, quy ước đặt tên, component, style và cách gọi API đang có trong dự án.
- Chỉ triển khai trong phạm vi SV06 được giao.
- Tái sử dụng component và package dùng chung khi phù hợp.
- Không tự ý thay đổi kiến trúc tổng thể hoặc code của thành viên khác.
- Không giả định API, dữ liệu hoặc nghiệp vụ chưa được xác nhận.
- Báo cáo rõ file đã tạo/sửa, chức năng đã hoàn thành và phần còn thiếu.

**Ưu tiên:** SRS, tài liệu phân công, API contract và quy ước chính thức của nhóm luôn có giá trị cao hơn tài liệu hướng dẫn này.

### Nguyên tắc bắt buộc

1. Giữ nguyên cây thư mục chính thức của nhóm được ghi trong tài liệu này.
2. Chỉ triển khai phần **FE 1 – Sales**.
3. Không sửa code thuộc FE 2 – Service hoặc FE 3 – Parts.
4. Không tự ý đổi tên, di chuyển, xóa hoặc ghi đè file đang có.
5. Ưu tiên tái sử dụng `packages/ui`, `packages/auth`, `packages/api-client`, `packages/types`, `packages/validation` và `packages/config`.
6. Không tự bịa API, DTO, enum, trạng thái nghiệp vụ hoặc quyền người dùng.
7. Nếu thiếu API contract hoặc nghiệp vụ chưa rõ, ghi thành câu hỏi cần Backend/nhóm xác nhận.
8. `FRONTEND_TEAM_CONVENTION.md`, SRS, API contract và phân công chính thức của nhóm được ưu tiên hơn tài liệu này.
9. Không bắt đầu chỉnh sửa file cho đến khi đã báo cáo kế hoạch và người dùng xác nhận.

---

## 2. Phạm vi SV06 – FE 1 Sales

SV06 phụ trách module Sales bên trong `staff-portal`, **không tạo ứng dụng `sales-portal` riêng**.

### 2.1. Chín nhóm chức năng nghiệp vụ đã đề xuất

| STT | Nhóm chức năng | Màn hình dự kiến |
|---|---|---|
| 1 | Sales Dashboard – Tổng quan kinh doanh | `SalesDashboardPage.tsx` |
| 2 | Leads – Quản lý khách hàng tiềm năng | `LeadPipelinePage.tsx` |
| 3 | Customer CRM – Quản lý hồ sơ khách hàng | `CustomerDetailPage.tsx` |
| 4 | Test Drives – Quản lý lịch lái thử | `TestDrivePage.tsx` |
| 5 | Quotations – Tạo và quản lý báo giá | `QuotePage.tsx` |
| 6 | Contracts – Theo dõi hợp đồng bán xe | Chưa có page trong cây thư mục hiện tại |
| 7 | Deposits – Theo dõi đặt cọc/thanh toán | Chưa có page trong cây thư mục hiện tại |
| 8 | Financing & Registration Fees – Theo dõi hồ sơ vay và phí đăng ký | Chưa có page trong cây thư mục hiện tại |
| 9 | Vehicle Delivery – Theo dõi chuẩn bị và bàn giao xe | Chưa có page trong cây thư mục hiện tại |

**Quan trọng:** Cây thư mục nhóm hiện khai báo 7 page Sales, gồm 5 page nghiệp vụ chính cùng `VinHoldPage.tsx` và `Vin360Page.tsx`. Chín nhóm ở bảng trên là phạm vi nghiệp vụ đã đề xuất; không được tự động suy ra rằng tất cả đều đã được phân công cho SV06 hoặc được phép tự thêm file. Chỉ bổ sung Contracts, Deposits, Financing, Registration Fees hoặc Vehicle Delivery khi SRS/bảng phân công xác nhận và người phụ trách tích hợp đồng ý.

### 2.2. Hai page hỗ trợ Sales có trong cây thư mục

- **VIN Hold:** gửi và theo dõi yêu cầu giữ VIN theo quy trình Backend.
- **VIN 360:** tra cứu thông tin xe/VIN từ Vehicle Service; chỉ hiển thị dữ liệu và thao tác được cấp quyền.

Sales không xây dựng hệ thống tồn kho hoặc quản lý VIN độc lập. Vehicle Service là nguồn dữ liệu xe và tồn kho.

---

## 3. Cây thư mục chính thức của nhóm

**Giữ nguyên tên folder, file và vị trí như cây dưới đây.** Đây là cấu trúc do nhóm cung cấp; không tự ý chuyển Sales sang app riêng hoặc tạo cấu trúc thay thế.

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
│   │       │   ├── service-routes.tsx
│   │       │   └── parts-routes.tsx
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
│   │       │   ├── service/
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
│   │       │   └── parts/
│   │       │       ├── PartsDashboardPage.tsx
│   │       │       ├── PartsCatalogPage.tsx
│   │       │       ├── PartsInventoryPage.tsx
│   │       │       ├── PartsRequisitionPage.tsx
│   │       │       ├── PartsIssuePage.tsx
│   │       │       ├── PartsCounterPage.tsx
│   │       │       ├── BackordersPage.tsx
│   │       │       └── StocktakePage.tsx
│   │       ├── features/
│   │       │   ├── dashboard/
│   │       │   ├── sales/
│   │       │   │   ├── components/
│   │       │   │   ├── hooks/
│   │       │   │   ├── services/
│   │       │   │   ├── schemas/
│   │       │   │   ├── mocks/
│   │       │   │   ├── types.ts
│   │       │   │   ├── __tests__/
│   │       │   │   └── index.ts
│   │       │   ├── service/
│   │       │   │   ├── components/
│   │       │   │   ├── hooks/
│   │       │   │   ├── services/
│   │       │   │   ├── schemas/
│   │       │   │   ├── mocks/
│   │       │   │   ├── websocket/
│   │       │   │   ├── shared/
│   │       │   │   ├── __tests__/
│   │       │   │   └── index.ts
│   │       │   └── parts/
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

### 3.1. Khu vực SV06 được phép chủ động phát triển

```text
frontend/apps/staff-portal/src/
├── pages/sales/
│   ├── SalesDashboardPage.tsx
│   ├── LeadPipelinePage.tsx
│   ├── CustomerDetailPage.tsx
│   ├── TestDrivePage.tsx
│   ├── QuotePage.tsx
│   ├── VinHoldPage.tsx
│   └── Vin360Page.tsx
└── features/sales/
    ├── components/
    ├── hooks/
    ├── services/
    ├── schemas/
    ├── mocks/
    ├── types.ts
    ├── __tests__/
    └── index.ts
```

### 3.2. File cần phối hợp trước khi chỉnh sửa

Các file sau có thể ảnh hưởng toàn Staff Portal hoặc các thành viên khác:

- `apps/staff-portal/src/App.tsx`
- `apps/staff-portal/src/main.tsx`
- `apps/staff-portal/src/routes/staff-routes.tsx`
- `apps/staff-portal/src/routes/sales-routes.tsx`
- `apps/staff-portal/src/layouts/StaffLayout.tsx`
- `apps/staff-portal/src/layouts/StaffHeader.tsx`
- `apps/staff-portal/src/layouts/StaffSidebar.tsx`
- `apps/staff-portal/src/pages/DashboardPage.tsx`
- `apps/staff-portal/src/features/dashboard/`
- `apps/staff-portal/src/styles/`
- Mọi file trong `frontend/packages/*`
- Các file cấu hình ở root `frontend/`

FE 1 phụ trách module route `sales-routes.tsx`, nhưng phải thống nhất cách export/tích hợp với người quản lý `staff-routes.tsx` trước khi thay đổi router master.

---

## 4. Quy trình bắt buộc trước khi code

### Bước 1 – Đọc tài liệu và kiểm tra source

Nếu tồn tại, đọc:

- `frontend/README.md`
- `frontend/FRONTEND_TEAM_CONVENTION.md`
- `frontend/package.json`
- `frontend/apps/staff-portal/package.json`
- `apps/staff-portal/src/App.tsx`
- `apps/staff-portal/src/main.tsx`
- Các file trong `apps/staff-portal/src/routes/`
- Các layout trong `apps/staff-portal/src/layouts/`
- Các page Sales hiện có
- Các package dùng chung: `ui`, `auth`, `api-client`, `types`, `validation`, `config`

Không giả định source hiện tại giống cây thư mục trên hoàn toàn; hãy kiểm tra thực tế và báo lại nếu có khác biệt.

### Bước 2 – Kiểm tra Git

Chạy:

```bash
git status
git branch --show-current
```

Không xóa, stash, reset, checkout hoặc ghi đè thay đổi chưa commit của người khác.

### Bước 3 – Kiểm tra API

Kiểm tra các API client hiện có:

- `packages/api-client/src/sales-api.ts`
- `packages/api-client/src/vehicle-api.ts`
- `packages/api-client/src/finance-api.ts`
- `packages/api-client/src/notification-api.ts`

Đối chiếu với API contract/Backend. Không đoán endpoint, request body, response DTO hoặc enum. Ghi rõ API nào chưa có hoặc cần Backend xác nhận.

### Bước 4 – Báo cáo kế hoạch, chưa code

Trước khi chỉnh sửa, báo cáo:

1. Page Sales nào đã tồn tại.
2. Page nào còn thiếu.
3. Component/shared package nào có thể tái sử dụng.
4. API nào đã có và API nào còn thiếu.
5. File nào dự kiến tạo mới.
6. File nào dự kiến chỉnh sửa.
7. File dùng chung nào cần người tích hợp cho phép.
8. Rủi ro có thể ảnh hưởng FE 2 hoặc FE 3.

**Ở giai đoạn phân tích, tuyệt đối không tạo, sửa, xóa hoặc di chuyển file. Chỉ bắt đầu khi người dùng xác nhận kế hoạch.**

---

## 5. Triển khai đầu tiên: Sales Dashboard

Page chính xác:

`frontend/apps/staff-portal/src/pages/sales/SalesDashboardPage.tsx`

Component, hook, service, mock và type riêng của Sales đặt trong:

`frontend/apps/staff-portal/src/features/sales/`

Không tự tạo thư mục `features/sales-dashboard` hoặc `apps/sales-portal`.

### Nội dung giao diện

1. **Sidebar:** Dashboard, Leads, Khách hàng, Lái thử, Báo giá, VIN Hold, VIN 360 và các mục khác chỉ khi đã được xác nhận phạm vi.
2. **Header:** tìm kiếm, thông báo, tài khoản nhân viên.
3. **KPI Cards:** tổng Leads, khách hàng mới, xe bán ra, doanh thu.
4. **Biểu đồ doanh số:** theo dõi theo tháng hoặc khoảng thời gian API hỗ trợ.
5. **Cơ cấu sản phẩm:** tỷ lệ xe bán theo dòng xe.
6. **Top nhân viên kinh doanh:** chỉ tiêu dựa trên dữ liệu/API được thống nhất.
7. **Lịch hẹn hôm nay:** lịch lái thử, tư vấn và hoạt động liên quan.
8. **Thông báo mới:** cập nhật từ hệ thống nếu có API.

### Yêu cầu giao diện và kỹ thuật

- Phong cách Modern Automotive Enterprise Dashboard.
- Tông navy/xanh đậm, nền sáng, card rõ ràng và nhất quán.
- Responsive desktop, tablet và mobile.
- Có loading, empty, error và success state phù hợp.
- Tái sử dụng `StaffLayout`, `StaffHeader`, `StaffSidebar` và shared UI hiện có.
- Dùng thư viện biểu đồ đã được dự án cài đặt; không tự thêm dependency nếu chưa cần và chưa được đồng ý.
- Không tạo header/sidebar riêng chỉ dành cho Dashboard.
- Không sửa layout dùng chung nếu chưa phối hợp người tích hợp.

### Quy tắc dữ liệu

- Doanh thu phải theo định nghĩa và API của Sales Backend.
- Không cộng phí đăng ký thu hộ/chi hộ vào doanh thu bán xe.
- Không hiển thị mock như dữ liệu thật.
- Nếu Backend chưa sẵn sàng, đặt mock trong `features/sales/mocks/` và đánh dấu rõ dữ liệu minh họa.
- Không tự đặt công thức KPI hoặc số liệu nghiệp vụ khi chưa được xác nhận.

---

## 6. Yêu cầu các page Sales còn lại

### 6.1. Leads – `LeadPipelinePage.tsx`

- Danh sách Lead dạng bảng hoặc Kanban theo convention/thiết kế nhóm.
- Tìm kiếm, lọc theo trạng thái, nguồn, nhân viên phụ trách và thời gian nếu API hỗ trợ.
- Tạo Lead, xem chi tiết và cập nhật thông tin trong phạm vi quyền.
- Theo dõi ghi chú, lịch sử chăm sóc và lịch liên hệ tiếp theo nếu Backend hỗ trợ.
- Chuyển đổi Lead theo đúng quy trình Backend.
- Dùng type/enum từ shared types hoặc API contract.

### 6.2. Customer CRM – `CustomerDetailPage.tsx`

- Xem hồ sơ và thông tin liên hệ được phép truy cập.
- Hiển thị lịch sử tương tác, lái thử, báo giá và hợp đồng khi API hỗ trợ.
- Cập nhật thông tin trong phạm vi quyền.
- Không hiển thị dữ liệu cá nhân nhạy cảm ngoài phạm vi được cấp.

### 6.3. Test Drives – `TestDrivePage.tsx`

- Danh sách/lịch hẹn lái thử.
- Tạo lịch với khách hàng, xe và thời gian lấy từ API.
- Tìm kiếm/lọc theo ngày, trạng thái, nhân viên nếu API hỗ trợ.
- Theo dõi kết quả và ghi chú sau lái thử.
- Không tự xác nhận xe/khung giờ đã được giữ nếu Backend chưa xác nhận.

### 6.4. Quotations – `QuotePage.tsx`

- Tạo và xem báo giá.
- Chọn mẫu xe, phiên bản, màu từ Vehicle Service.
- Thêm phụ kiện, bảo hiểm, khuyến mãi nếu API hỗ trợ.
- Hiển thị chi tiết giá và tổng tiền theo quy tắc Backend.
- Theo dõi trạng thái và thời hạn báo giá.
- Không tự áp dụng chiết khấu vượt quyền hoặc tự đặt giá, thuế, phí.

### 6.5. VIN Hold – `VinHoldPage.tsx`

- Tạo và theo dõi yêu cầu giữ VIN.
- Hiển thị trạng thái phản hồi từ Backend.
- Không tự thay đổi tồn kho/trạng thái VIN.
- Không mặc định yêu cầu là đã được duyệt.

### 6.6. VIN 360 – `Vin360Page.tsx`

- Tra cứu VIN/xe từ Vehicle Service.
- Hiển thị thông tin xe và trạng thái được phép đọc.
- Không tạo dữ liệu tồn kho riêng.
- Không cho phép sửa dữ liệu xe nếu không thuộc quyền Sales.

### 6.7. Các nghiệp vụ bổ sung cần xác nhận

Contracts, Deposits, Financing, Registration Fees và Vehicle Delivery chưa có page tương ứng trong cây thư mục chính thức. Chỉ triển khai khi:

- Bảng phân công/SRS xác nhận thuộc SV06.
- Nhóm thống nhất tên file và vị trí.
- Backend xác nhận API/DTO.
- Người phụ trách tích hợp đồng ý route và menu.

Nếu được xác nhận, phải tuân thủ:

- **Contracts:** không tự sửa/xóa hợp đồng đã phát sinh hoặc đánh dấu đã ký.
- **Deposits:** không tự xác nhận đã nhận tiền hoặc đánh dấu thanh toán thành công.
- **Financing:** chỉ theo dõi hồ sơ; không phê duyệt/từ chối khoản vay.
- **Registration Fees:** phân biệt phí thu hộ/chi hộ; không cộng vào doanh thu bán xe.
- **Vehicle Delivery:** không tự xác nhận PDI đạt hoặc bàn giao hoàn tất; không tự đổi tồn kho/VIN.

---

## 7. Routing và tích hợp

Route module Sales nằm tại:

`frontend/apps/staff-portal/src/routes/sales-routes.tsx`

Router tổng hợp Staff nằm tại:

`frontend/apps/staff-portal/src/routes/staff-routes.tsx`

FE 1 phụ trách route module Sales, nhưng không tự ý thay đổi router master nếu chưa phối hợp người tích hợp.

Đường dẫn tham khảo, chỉ áp dụng nếu phù hợp convention thực tế:

```text
/staff/sales/dashboard
/staff/sales/leads
/staff/sales/customers/:id
/staff/sales/test-drives
/staff/sales/quotations
/staff/sales/vin-hold
/staff/sales/vin-360
```

Không tạo route cho nghiệp vụ bổ sung trước khi được xác nhận.

---

## 8. API, types, validation và mock

### API

- Ưu tiên `packages/api-client/src/sales-api.ts` cho Sales.
- Dùng `vehicle-api.ts` để lấy xe/VIN.
- Dùng `finance-api.ts` cho dữ liệu Finance được phép truy cập.
- Dùng `notification-api.ts` nếu cần thông báo.
- Frontend không kết nối SQL Server trực tiếp.
- Không tự tạo endpoint hoặc thay đổi API client dùng chung khi chưa thống nhất.

### Types

- Ưu tiên `packages/types/src/sales.ts`, `vehicle.ts`, `finance.ts`, `api.ts`.
- Type chỉ dùng nội bộ Sales có thể đặt tại `features/sales/types.ts`.
- Không khai báo trùng type đã có trong shared packages.

### Validation

- Ưu tiên `packages/validation/src/sales-schemas.ts`.
- Schema riêng của Sales đặt tại `features/sales/schemas/` theo convention.
- Không tự sửa schema dùng chung làm ảnh hưởng module khác.

### Mock data

- Chỉ đặt mock Sales trong `features/sales/mocks/`.
- Tách mock khỏi service gọi API thật.
- Ghi rõ dữ liệu minh họa trên giao diện.
- Không mô phỏng nghiệp vụ tài chính quan trọng thành giao dịch thành công.

---

## 9. Phân quyền và an toàn nghiệp vụ

Dùng cơ chế hiện có trong `packages/auth` như `AuthProvider`, `ProtectedRoute`, `RoleGuard`, `roles.ts`, `permissions.ts` nếu phù hợp. Không tạo hệ thống xác thực/phân quyền thứ hai.

Không mặc nhiên cho nhân viên Sales quyền:

1. Duyệt chiết khấu vượt thẩm quyền.
2. Xác nhận đã nhận tiền hoặc thanh toán thành công.
3. Sửa/xóa hợp đồng hoặc giao dịch đã phát sinh.
4. Phê duyệt hồ sơ vay.
5. Sửa tồn kho hoặc tự đổi trạng thái VIN ngoài quy trình.
6. Truy cập dữ liệu khách hàng nhạy cảm ngoài phạm vi được cấp.
7. Xác nhận PDI hoặc bàn giao xe khi chưa có xác nhận hợp lệ.

Ẩn/khóa nút trên frontend chỉ hỗ trợ trải nghiệm; Backend vẫn phải xác thực quyền.

---

## 10. Ranh giới file và bảo vệ code thành viên khác

### SV06 được chủ động phát triển

- `apps/staff-portal/src/pages/sales/`
- `apps/staff-portal/src/features/sales/`

### Cần phối hợp trước khi sửa

- `apps/staff-portal/src/routes/sales-routes.tsx`
- `apps/staff-portal/src/routes/staff-routes.tsx`
- `apps/staff-portal/src/App.tsx`
- `apps/staff-portal/src/main.tsx`
- `apps/staff-portal/src/layouts/`
- `apps/staff-portal/src/pages/DashboardPage.tsx`
- `apps/staff-portal/src/features/dashboard/`
- `apps/staff-portal/src/styles/`
- Tất cả `frontend/packages/*`
- Cấu hình root `frontend/`

### Không tự ý sửa

- `apps/staff-portal/src/pages/service/`
- `apps/staff-portal/src/features/service/`
- `apps/staff-portal/src/routes/service-routes.tsx`
- `apps/staff-portal/src/pages/parts/`
- `apps/staff-portal/src/features/parts/`
- `apps/staff-portal/src/routes/parts-routes.tsx`
- `customer-portal`, `admin-portal`, `mobile-app`
- Backend, database, Docker hoặc cấu hình hệ thống ngoài phạm vi FE 1.

Nếu phát hiện lỗi ở module khác, ghi nhận và báo người phụ trách; không tự sửa.

---

## 11. Kiểm thử và tiêu chí hoàn thành

Đọc `package.json` trước khi chạy lệnh; chỉ dùng các script thực tế của repository, không đoán tên script.

Checklist:

- [ ] Giữ đúng cây thư mục và convention của nhóm.
- [ ] Chỉ thay đổi file thuộc phạm vi đã thống nhất.
- [ ] Dashboard bám sát ảnh tham chiếu.
- [ ] Routing không trùng và không làm hỏng router master.
- [ ] Tái sử dụng shared UI/API/types/auth phù hợp.
- [ ] Có loading, empty, error và success state.
- [ ] Form có validation.
- [ ] Mock được đánh dấu rõ ràng.
- [ ] Không giả lập thanh toán, ký hợp đồng, duyệt vay hoặc bàn giao thành công.
- [ ] Không cộng phí đăng ký thu hộ/chi hộ vào doanh thu bán xe.
- [ ] Responsive trên các kích thước màn hình.
- [ ] Type-check, lint và build đạt hoặc ghi rõ lỗi.
- [ ] Không có thay đổi ngoài phạm vi SV06.

Sau mỗi phần, báo cáo:

1. File đã tạo.
2. File đã chỉnh sửa.
3. Chức năng đã hoàn thành.
4. API đã kết nối và API còn thiếu.
5. Kết quả type-check/lint/build.
6. Nội dung cần nhóm hoặc Backend xác nhận.

---

## 12. Quy tắc Git

Trước và sau khi code:

```bash
git status
git branch --show-current
```

- Không tự checkout, merge, rebase, reset hoặc push nếu chưa được yêu cầu.
- Chỉ stage file thuộc phạm vi SV06.
- Không dùng `git add .` nếu repository có thay đổi của thành viên khác.
- Không commit `.env`, secret, file build hoặc dữ liệu cá nhân.
- Không force push.
- Nếu có thay đổi chưa commit của người khác, giữ nguyên và báo lại.

---

## 13. Prompt khởi động cho AI Agent trong VS Code

Sao chép prompt sau khi mở repository:

```text
Hãy đọc toàn bộ file sale-staff.md và
frontend/FRONTEND_TEAM_CONVENTION.md trước khi thực hiện.

Tôi phụ trách SV06 – FE 1 Frontend Sales trong dự án Mekong Auto 3S.

Cây thư mục trong sale-staff.md là cấu trúc chính thức nhóm cung cấp.
Không tự ý đổi tên, di chuyển hoặc tạo kiến trúc khác.

Nhiệm vụ đầu tiên:
1. Kiểm tra source hiện tại trong frontend/apps/staff-portal.
2. Đối chiếu page Sales và features/sales với cây thư mục.
3. Kiểm tra routing, layout, shared UI, auth, API client, types và validation.
4. Kiểm tra API Sales, Vehicle, Finance và Notification hiện có.
5. Xác định file đã tồn tại, file còn thiếu và component có thể tái sử dụng.
6. Đề xuất file cần tạo/sửa; chỉ rõ file cần phối hợp với người tích hợp.
7. Liệt kê API/DTO/nghiệp vụ cần hỏi Backend.

Ở bước này CHỈ PHÂN TÍCH. KHÔNG tạo, sửa, xóa hoặc di chuyển file.

Sau khi tôi xác nhận kế hoạch, mới triển khai Sales Dashboard trước.
Chỉ làm trong phạm vi FE 1. Không sửa Service, Parts, Customer Portal,
Admin Portal, Mobile App hoặc Backend.

Khi triển khai:
- Giữ đúng cây thư mục và convention.
- Tái sử dụng shared packages.
- Không tự đoán API hoặc quyền nghiệp vụ.
- Mock data phải tách riêng và ghi rõ là demo.
- Không giả lập xác nhận giao dịch thật.
- Không ghi đè file tích hợp dùng chung khi chưa được phép.
- Sau mỗi phần, báo cáo file đã thay đổi và cách kiểm thử.

Cuối cùng chạy các script type-check, lint, build thực tế trong package.json
và báo cáo kết quả.
```

---

## 14. Nguyên tắc cuối cùng

SV06 xây dựng **module Sales bên trong Staff Portal**, không xây dựng một portal riêng. Hoàn thiện từng trang, bắt đầu từ Sales Dashboard, kiểm thử rồi mới chuyển sang trang tiếp theo.

Nếu cây thư mục thực tế, SRS, API contract hoặc phân công có điểm không thống nhất, hãy dừng và hỏi xác nhận. Không tự mở rộng phạm vi hoặc sửa code của FE 2 – Service và FE 3 – Parts.
"""