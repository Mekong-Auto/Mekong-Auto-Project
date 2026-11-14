# MEKONG AUTO 3S — ĐẶC TẢ TRIỂN KHAI SALES STAFF PORTAL CHO AI AGENT

> **Dự án:** Mekong Auto 3S  
> **Phân hệ:** Sales & CRM – Staff Portal  
> **Người phụ trách:** SV06 / FE 1  
> **Ứng dụng:** `frontend/apps/staff-portal`  
> **Stack hiện có:** React, TypeScript, Vite, React Router, TanStack Query, Axios, React Hook Form, Zod, Zustand, Lucide React  
> **Tài liệu này:** Chỉ đạo AI khảo sát và triển khai Frontend Sales dựa trên repository hiện tại. Đây không phải yêu cầu tạo dự án mới.

---

## 0. CHỈ THỊ QUAN TRỌNG CHO AI AGENT

Bạn đang làm việc trên repository Mekong Auto đã có cấu trúc, code, routes, shared packages, phân quyền và các trang Sales hiện hữu. **Không được tạo mới một ứng dụng Sales riêng, không viết lại toàn bộ Staff Portal và không tự ý thay đổi kiến trúc.**

Trước khi chỉnh sửa bất kỳ file nào, phải:

1. Đọc tài liệu này.
2. Đọc `README.md`, `frontend/README.md`, `frontend/FRONTEND_TEAM_CONVENTION.md`, `frontend/FOLDER.md` và các tài liệu nghiệp vụ liên quan trong repository.
3. Kiểm tra code thực tế trong `frontend/apps/staff-portal/src/pages/sales/`, `features/sales/`, `routes/`, `layouts/` và `frontend/packages/`.
4. Đọc các file SQL liên quan để hiểu schema hiện có; SQL chỉ là căn cứ tham khảo dữ liệu, không phải quyền tự ý sửa database.
5. Kiểm tra `git status`, `git branch --show-current`; tuyệt đối không ghi đè hoặc xóa thay đổi chưa commit của người khác.
6. Lập báo cáo hiện trạng và kế hoạch file sẽ sửa/tạo. **Chưa được code cho đến khi người dùng xác nhận kế hoạch.**

### Các hành vi bị cấm

- Không tạo `sales-portal` riêng; Sales phải nằm trong `staff-portal`.
- Không tự đổi React/Vite sang framework hoặc bundler khác.
- Không tự đổi tên, di chuyển hoặc xóa file đang được sử dụng.
- Không tự sửa Service, Parts, Customer Portal, Admin Portal, Mobile App, Backend, API Gateway hoặc database.
- Không tự bịa endpoint, request/response DTO, enum, role, permission, trạng thái hoặc quy tắc tính giá.
- Không gọi SQL Server trực tiếp từ frontend.
- Không dùng dữ liệu hard-code trong component như dữ liệu thật. Mock phải nằm trong `features/sales/mocks/` và có nhãn **DỮ LIỆU DEMO**.
- Không hiển thị thông báo “đã thu tiền”, “đã ký”, “đã duyệt vay”, “VIN đã khóa”, “PDI đạt” hoặc “đã bàn giao” nếu Backend/Finance chưa trả trạng thái xác nhận.
- Không cho nhân viên Sales tự xác nhận tiền thực nhận, tự duyệt chiết khấu vượt quyền, sửa/xóa giao dịch đã phát sinh hoặc tự sửa tồn kho/VIN.
- Không tự tạo công thức giá, tỷ lệ phí, hạn mức chiết khấu hoặc quy tắc giải ngân.
- Không tự cài thêm thư viện nếu thư viện hiện tại đã đáp ứng; nếu cần thêm phải nêu lý do và xin xác nhận.

Nếu source, SQL, tài liệu nghiệp vụ và API contract không thống nhất, ghi rõ điểm mâu thuẫn, không tự chọn một phương án rồi triển khai nghiệp vụ có rủi ro.

---

## 1. BỐI CẢNH VÀ MỤC TIÊU NGHIỆP VỤ

Mekong Auto là đại lý 3S kinh doanh xe du lịch và xe bán tải tại Đồng Nai. Quy mô giả định:

- 80 nhân viên.
- Khoảng 80 xe bán mỗi tháng.
- Xưởng 25 khoang, khoảng 1.200 lượt xe/tháng.
- Kho phụ tùng khoảng 6.000 mã.

Hiện tại dữ liệu Sales được theo dõi bằng Excel; các bộ phận Sales, Service và Parts sử dụng các phần mềm khác nhau; hồ sơ bảo hành gửi hãng thủ công. Hệ thống mới cần kết nối dữ liệu theo **VIN** để theo dõi vòng đời xe từ bán hàng, bàn giao đến bảo dưỡng, bảo hành và triệu hồi.

### Mục tiêu riêng của Sales Staff

Xây dựng giao diện nghiệp vụ cho nhân viên kinh doanh và trưởng phòng kinh doanh để quản lý quy trình:

`Lead → Customer → Test Drive → Quotation → VIN Hold → Contract → Deposit/Payment → Financing (nếu có) → Registration Fees (nếu sử dụng dịch vụ đăng ký hộ) → Vehicle Delivery/PDI → VIN 360`.

Đây là luồng nghiệp vụ tổng quát. Một số bước là tùy chọn theo tình huống:

- Khách không cần lái thử vẫn có thể tiếp tục báo giá.
- Khách thanh toán toàn bộ không cần hồ sơ vay.
- Khách trả góp phải theo dõi hồ sơ ngân hàng và giải ngân.
- VIN Hold là nghiệp vụ kiểm tra/giữ VIN; không được coi là đã bán xe.
- Dịch vụ đăng ký xe hộ là khoản thu hộ – chi hộ, không phải doanh thu bán xe.
- VIN 360 là màn hình tổng hợp/tra cứu, không phải một bước giao dịch bắt buộc.

---

## 2. HIỆN TRẠNG SOURCE CODE ĐÃ KIỂM TRA TRONG ZIP

AI phải đối chiếu lại với working tree hiện tại trước khi code vì repository có thể đã thay đổi sau thời điểm tạo ZIP.

### 2.1. Các trang Sales đang tồn tại

Đường dẫn: `frontend/apps/staff-portal/src/pages/sales/`

| File hiện có | Vai trò hiện tại cần giữ và khảo sát |
|---|---|
| `SalesDashboardPage.tsx` | Dashboard Sales |
| `LeadPipelinePage.tsx` | Danh sách/pipeline Lead |
| `CustomerDetailPage.tsx` | Trang CRM/chi tiết khách hàng; kiểm tra đúng chức năng trước khi mở rộng |
| `TestDrivePage.tsx` | Lịch và quản lý lái thử |
| `QuotePage.tsx` | Báo giá |
| `VinHoldPage.tsx` | Yêu cầu giữ VIN |
| `ContractPage.tsx` | Danh sách/chi tiết hợp đồng |
| `ContractCreatePage.tsx` | Tạo hợp đồng |
| `DepositPage.tsx` | Đặt cọc và theo dõi thanh toán hiện có |
| `SalesWorkflowPage.tsx` | Workflow hiện có; route đang dùng `type="delivery"` cho bàn giao |
| `Vin360Page.tsx` | Tra cứu hồ sơ VIN |
| `SalesProfilePage.tsx` | Hồ sơ nhân viên Sales |

Các file CSS theo trang hiện có gồm `dashboard.css`, `lead-pipeline.css`, `customer-detail.css`, `test-drive.css`, `quotation-page.css`, `contract-page.css`, `contract-create-page.css`, `deposit-page.css`, `sales-workflow.css`, `vin-pages.css`, `vin-hold-page.css`, `sales-profile.css`, `sales-financial-pages.css`.

**Không tạo trang trùng chức năng.** Ưu tiên mở rộng trang/component hiện có. Chỉ tạo trang mới cho chức năng thực sự chưa có và sau khi kiểm tra route/API.

### 2.2. Các thành phần Sales hiện có

Đường dẫn: `frontend/apps/staff-portal/src/features/sales/`

- `components/SalesLayout.tsx`
- `components/SalesSidebar.tsx`
- `components/SalesHeader.tsx`
- `components/SectionPlaceholder.tsx`
- `components/sales-layout.css`
- `types.ts`
- `index.ts`
- `mocks/dashboard-demo.ts`
- `mocks/leads-demo.ts`
- `mocks/customers-demo.ts`
- `mocks/test-drives-demo.ts`
- các thư mục `hooks/`, `services/`, `schemas/`, `__tests__/` hiện có thể còn trống hoặc chưa hoàn thiện.

Tái sử dụng layout, header, sidebar, style và types hiện tại. Không xây thêm một layout Sales thứ hai.

### 2.3. Routes hiện có

File: `frontend/apps/staff-portal/src/routes/sales-routes.tsx`

Các route đã thấy trong source:

- `/staff/sales/dashboard`
- `/staff/sales/leads`
- `/staff/sales/customers`
- `/staff/sales/test-drives`
- `/staff/sales/quotations`
- `/staff/sales/contracts`
- `/staff/sales/contracts/new`
- `/staff/sales/deposits`
- `/staff/sales/delivery`
- `/staff/sales/vin-hold`
- `/staff/sales/vin-360`
- `/staff/sales/profile`

Route hiện tại có khai báo thêm các mục placeholder trong `salesSections`. AI phải rà soát kỹ nguy cơ route bị khai báo trùng với route đã khai báo trực tiếp, đặc biệt `vin-hold` và `vin-360`, trước khi chỉnh. Không được xóa route đang hoạt động nếu chưa xác định nơi sử dụng.

### 2.4. Sidebar hiện có

File: `frontend/apps/staff-portal/src/features/sales/components/SalesSidebar.tsx`

Sidebar hiện có 10 mục nghiệp vụ:

1. Dashboard
2. Leads
3. Khách hàng
4. Lái thử
5. Báo giá
6. Hợp đồng
7. Đặt cọc & TT
8. Bàn giao xe
9. VIN Hold
10. VIN 360

Ngoài ra có Hồ sơ cá nhân và Đăng xuất. Sidebar đã dùng `useAuth`, `Role`, `Permission` và `NavLink`. Phải giữ cơ chế responsive và phân quyền hiện có.

### 2.5. Shared auth hiện có

`frontend/packages/auth/src/roles.ts` đang khai báo các role:

- `CUSTOMER`
- `CAR_SALES_STAFF`
- `SERVICE_ADVISOR`
- `FOREMAN_QC`
- `TECHNICIAN`
- `WAREHOUSE_STAFF`
- `VEHICLE_WAREHOUSE`
- `FINANCE_CASHIER`
- `SYSTEM_ADMIN`
- `GENERAL_MANAGER`
- `SALES_MANAGER`

`frontend/packages/auth/src/permissions.ts` hiện có:

- `LEAD_VIEW`
- `LEAD_CREATE`
- `LEAD_UPDATE`
- `QUOTE_CREATE`
- `QUOTE_APPROVE`
- `JOB_CARD_VIEW`
- `JOB_CARD_UPDATE`
- `PARTS_VIEW`
- `PARTS_ISSUE`
- `BACKORDER_CREATE`
- `PAYMENT_CONFIRM`
- `USER_MANAGE`

Mapping hiện tại thể hiện `CAR_SALES_STAFF` có quyền Lead và tạo báo giá; `FINANCE_CASHIER` có `PAYMENT_CONFIRM`; `SALES_MANAGER` đã có role nhưng mapping permission hiện tại chưa thể hiện đầy đủ. **Không tự thêm quyền vào shared auth** nếu chưa được người phụ trách xác nhận. Hãy báo cáo permission còn thiếu cho các nghiệp vụ mới.

### 2.6. Các SQL schema liên quan đã thấy

#### `Data Mekong-Auto/03_sales.sql`

Các bảng hiện có:

- `customers`: hồ sơ khách hàng, `customer_id`, `user_id`, `identity_number`, `full_name`, `phone`, `email`, `address`, `created_at`.
- `leads`: `lead_id`, `customer_id`, `assigned_sales_staff_id`, `source`, `interested_model_id`, `lead_status`, `ai_score`, `ai_classification`, `last_contact_date`, `next_follow_up_date`, timestamps.
- `test_drive_appointments`: Lead, Customer, `vehicle_inventory_id`, Sales Staff, ngày hẹn, ảnh giấy phép lái xe, trạng thái, feedback.
- `sales_quotations`: Lead, variant, Sales Staff, base price, discount, registration fee estimate, insurance estimate, total amount, manager approval flag/status.
- `sales_contracts`: Lead, Contract, contract number, Customer, VIN, Sales Staff, total price, paid amount, contract status, created/signed date.
- `vehicle_handovers`: Contract, VIN, Sales Staff, ngày bàn giao, odometer, checklist, chữ ký khách, trạng thái.
- `vin_reservations`: VIN, Lead, Sales Staff, manager approver, deposit reference, hold type, status, expiry.

Enum/check constraint được thấy trong SQL:

- Lead: `NEW`, `CONTACTED`, `TEST_DRIVEN`, `NEGOTIATING`, `WON`, `LOST`.
- AI classification: `HOT`, `WARM`, `COLD`.
- Quotation approval: `DRAFT`, `PENDING`, `APPROVED`, `REJECTED`.
- Contract: `DRAFT`, `DEPOSITED`, `DISBURSED`, `FULLY_PAID`, `CANCELLED`.
- Vehicle handover: `DRAFT`, `COMPLETED`.
- VIN hold type: `PRE_ORDER_INCOMING`, `STOCK_HOLD`.
- VIN reservation: `PENDING_DEPOSIT`, `LOCKED`, `EXPIRED`, `CANCELLED`, `CONVERTED_CONTRACT`.

Test drive SQL đang có các trạng thái `SCHEDULED`, `COMPLETED`, `CANCELLED`.

#### `Data Mekong-Auto/06_finance.sql`

Các bảng đã thấy:

- `invoices`: loại hóa đơn `VEHICLE_SALES`, `SERVICE_REPAIR`, `PARTS_RETAIL`; reference, Customer, subtotal, tax, final amount, cleared flag và thông tin người/thời điểm cleared.
- `transactions`: invoice, payment purpose, amount, payment method, cashier, transaction date, status.
- `payment_purpose`: `CAR_DEPOSIT`, `CONTRACT_INSTALLMENT`, `REGISTRATION_FEE`, `PLATE_FEE`, `SERVICE_PAYMENT`.
- `payment_method`: `CASH`, `BANK_TRANSFER`, `POS`, `CREDIT`.
- `transaction.status`: `PENDING`, `CONFIRMED`, `VOIDED`.

Schema Finance hiện thấy có nghiệp vụ giao dịch thu tiền nhưng chưa đủ căn cứ để kết luận đã có API/DB đầy đủ cho **hồ sơ vay ngân hàng** hoặc **chi tiền đăng ký xe hộ**. Không tự bịa bảng, API hoặc trạng thái cho hai nghiệp vụ này.

### 2.7. Những điểm source hiện tại cần AI lưu ý

- `DepositPage.tsx` và `ContractCreatePage.tsx` có nội dung demo/hard-code. Phải kiểm tra và phân tách dữ liệu demo khỏi nghiệp vụ thật; không coi thông báo toast hoặc thao tác local là giao dịch đã thành công.
- `VinHoldPage.tsx` có dữ liệu gợi ý/demo. Không được coi lựa chọn VIN gõ tay là dữ liệu tồn kho chính thức.
- `SectionPlaceholder.tsx` chỉ là trang placeholder, không được trình bày như tính năng đã hoàn thành.
- Sidebar hiện có dòng mô tả đại lý/địa điểm/nhãn xe. Thông tin này cần được đối chiếu với đề bài và cấu hình dự án; không tự sửa sang một hãng hoặc địa điểm khác khi chưa có xác nhận. Đề bài nghiệp vụ hiện tại xác định đại lý ở Đồng Nai.
- `SALES_FRONTEND_WORK_LOG.md` trong ZIP hiện chưa có nội dung. AI không được giả định đã có log triển khai.

---

## 3. PHẠM VI CHỨC NĂNG SALES STAFF CẦN HOÀN THIỆN

Phân hệ Sales có 10 khu vực hiện hữu và 2 khu vực cần bổ sung theo yêu cầu nghiệp vụ. Có thể nhóm menu để sidebar không quá dài, nhưng phải truy cập được đầy đủ chức năng.

| STT | Khu vực | Trạng thái source trong ZIP | Mục tiêu |
|---:|---|---|---|
| 1 | Dashboard | Đã có page | KPI, pipeline, lịch và việc cần xử lý |
| 2 | Leads | Đã có page | Tiếp nhận, chăm sóc, phân công và chuyển đổi Lead |
| 3 | Khách hàng | Đã có page | Hồ sơ CRM và lịch sử liên quan |
| 4 | Lái thử | Đã có page | Lịch, xe lái thử và kết quả |
| 5 | Báo giá | Đã có page | Cấu hình xe và tính báo giá theo dữ liệu hệ thống |
| 6 | VIN Hold | Đã có page | Yêu cầu giữ VIN và theo dõi kết quả |
| 7 | Hợp đồng | Đã có page | Hợp đồng từ báo giá hợp lệ |
| 8 | Đặt cọc & thanh toán | Đã có page | Theo dõi yêu cầu thu và giao dịch được Finance xác nhận |
| 9 | Hồ sơ trả góp | Chưa thấy page riêng | Theo dõi hồ sơ vay và trạng thái ngân hàng nếu API hỗ trợ |
| 10 | Thu hộ – chi hộ đăng ký | Chưa thấy page riêng | Theo dõi phí đăng ký, thu, chi và đối soát theo API Finance |
| 11 | Bàn giao xe & PDI | Có workflow page | Điều kiện bàn giao, checklist, lịch và biên bản |
| 12 | VIN 360 | Đã có page | Tra cứu hồ sơ xe và timeline liên kết 3S |

**Quy tắc:** Không nhất thiết mỗi khu vực phải có một service hoặc một bảng DB riêng. Menu/page là cách tổ chức giao diện. Backend service và API phải theo kiến trúc thực tế của dự án.

### Gợi ý nhóm Sidebar

**TỔNG QUAN**
- Dashboard

**KHÁCH HÀNG & TƯ VẤN**
- Leads
- Khách hàng
- Lái thử

**QUY TRÌNH BÁN XE**
- Báo giá
- VIN Hold
- Hợp đồng
- Đặt cọc & thanh toán
- Hồ sơ trả góp
- Thu hộ – chi hộ đăng ký
- Bàn giao xe & PDI

**HỒ SƠ XE**
- VIN 360

Có thể giữ các mục đang tồn tại và bổ sung hai route/page còn thiếu. Không thay đổi đường dẫn hiện có nếu không cần thiết. Đề xuất route mới chỉ là tên dự kiến, phải kiểm tra convention và API trước khi chốt:

- `/staff/sales/financing`
- `/staff/sales/registration-fees`

---

## 4. WORKFLOW NGHIỆP VỤ TỔNG THỂ

```mermaid
flowchart TD
    A[Tiếp nhận Lead] --> B[Phân công và chăm sóc]
    B --> C{Khách có nhu cầu tiếp tục?}
    C -- Chưa --> B
    C -- Có --> D[Customer / hồ sơ khách hàng]
    D --> E{Có lái thử?}
    E -- Có --> F[Đặt lịch và ghi nhận kết quả lái thử]
    E -- Không --> G[Lập báo giá]
    F --> G
    G --> H[Khách xem và phản hồi báo giá]
    H --> I{Khách đồng ý mua?}
    I -- Không --> B
    I -- Có --> J[Kiểm tra và gửi yêu cầu VIN Hold]
    J --> K{VIN Hold được xác nhận?}
    K -- Chưa --> J
    K -- Có / theo quy trình --> L[Lập hợp đồng]
    L --> M[Theo dõi đặt cọc và các đợt thanh toán]
    M --> N{Khách trả góp?}
    N -- Có --> O[Theo dõi hồ sơ vay và giải ngân]
    N -- Không --> P[Kiểm tra điều kiện tài chính]
    O --> P
    P --> Q{Finance xác nhận đủ điều kiện?}
    Q -- Chưa --> M
    Q -- Đủ --> R{Có dịch vụ đăng ký hộ?}
    R -- Có --> S[Theo dõi thu hộ - chi hộ và đối soát]
    R -- Không --> T[Chuẩn bị bàn giao]
    S --> T
    T --> U[Kiểm tra VIN và trạng thái PDI]
    U --> V[Đặt lịch và lập hồ sơ bàn giao]
    V --> W[Theo dõi xác nhận bàn giao từ Backend]
    W --> X[VIN 360 cập nhật timeline]
```

### Quy tắc luồng

- Lead có thể có nhiều lần tương tác; cần lưu lịch sử và lịch follow-up.
- Lead và Customer là hai khái niệm khác nhau. Chuyển đổi phải theo API và giữ liên kết.
- Lái thử không bắt buộc trong mọi giao dịch.
- Báo giá không phải hợp đồng và không tự động giữ VIN.
- VIN Hold phải kiểm tra trạng thái VIN từ Vehicle Service; xử lý trường hợp xung đột.
- Hợp đồng chỉ tạo từ báo giá hợp lệ và dữ liệu xe/khách đã được xác nhận theo API.
- Tiền khách báo đã chuyển khác với giao dịch Finance xác nhận đã thu.
- Trả góp là luồng tùy chọn; không tạo hồ sơ vay giả cho khách thanh toán thẳng.
- Thu hộ – chi hộ đăng ký là luồng tùy chọn; không cộng vào doanh thu bán xe.
- Chỉ hiển thị đủ điều kiện bàn giao khi các hệ thống liên quan trả trạng thái xác nhận.
- VIN 360 tổng hợp dữ liệu theo VIN từ các phân hệ; không sở hữu dữ liệu kho, xưởng hoặc phụ tùng.

---

## 5. ĐẶC TẢ CHI TIẾT TỪNG MÀN HÌNH

### 5.1. Dashboard Sales

**Mục tiêu:** Giúp nhân viên và quản lý Sales theo dõi kết quả, pipeline và công việc cần làm.

**Khu vực đề xuất:**

- Bộ lọc thời gian: hôm nay, tuần, tháng, khoảng ngày nếu API hỗ trợ.
- KPI: Lead được giao/phụ trách, Lead mới, lịch lái thử, báo giá chờ phản hồi, hợp đồng đang xử lý, xe đã bán hoặc doanh số theo định nghĩa Backend.
- Pipeline: mới → đã liên hệ → lái thử → thương lượng → thắng/thua. Chỉ dùng đúng trạng thái API/SQL.
- Biểu đồ doanh số theo thời gian và theo tư vấn viên nếu API có dữ liệu.
- Lịch lái thử sắp tới.
- Báo giá cần follow-up.
- Hợp đồng/thu tiền cần xử lý.
- VIN Hold sắp hết hạn hoặc có xung đột.
- Lịch bàn giao sắp tới.
- Hoạt động gần đây và nút thao tác nhanh.

**Quy tắc dữ liệu:**

- Không tự tính doanh thu bằng cách cộng tất cả giao dịch.
- Không tính phí trước bạ, phí biển số hoặc khoản thu hộ – chi hộ vào doanh thu bán xe.
- KPI phải có định nghĩa, nguồn dữ liệu và thời gian thống nhất với Backend.
- Nhấn KPI/card phải điều hướng đến danh sách đã lọc tương ứng nếu có thể.

### 5.2. Leads – Khách hàng tiềm năng

**Nguồn Lead:** showroom, website, sự kiện và các nguồn khác nếu Backend hỗ trợ.

**Danh sách:**

- Mã Lead.
- Tên khách hàng và thông tin liên hệ được phép xem.
- Nguồn Lead.
- Dòng xe/nhu cầu quan tâm.
- Nhân viên phụ trách.
- Trạng thái Lead.
- Phân loại AI Hot/Warm/Cold và điểm AI nếu Backend cung cấp.
- Lần liên hệ gần nhất.
- Lịch follow-up tiếp theo.

**Chức năng:**

- Tạo Lead.
- Xem và cập nhật thông tin được phép.
- Phân công hoặc đề xuất phân công theo quyền.
- Ghi nhận cuộc gọi, email, gặp trực tiếp và ghi chú.
- Đặt lịch follow-up.
- Tìm kiếm, lọc theo nguồn, trạng thái, nhân viên, ngày, phân loại AI.
- Chuyển Lead thành Customer theo API.
- Đánh dấu Won/Lost chỉ khi nghiệp vụ/API cho phép; yêu cầu lý do nếu contract quy định.

**Trạng thái hiện có trong SQL:** `NEW`, `CONTACTED`, `TEST_DRIVEN`, `NEGOTIATING`, `WON`, `LOST`. Không tự thêm enum khác.

### 5.3. Khách hàng – Customer CRM

**Mục tiêu:** Tạo một hồ sơ khách hàng có liên kết với Lead và các nghiệp vụ bán xe.

**Thông tin:**

- Customer ID.
- Họ tên.
- Số điện thoại.
- Email.
- Địa chỉ.
- Mã định danh nếu người dùng có quyền xem.
- Lead nguồn và nhân viên phụ trách.
- Nhu cầu, dòng xe quan tâm.
- Lịch sử tương tác.
- Lịch sử lái thử.
- Báo giá.
- Hợp đồng.
- Các VIN liên quan và liên kết VIN 360.

**UI:** Dùng tab hoặc section: Tổng quan, Hoạt động, Lái thử, Báo giá, Hợp đồng, Xe sở hữu. Không đưa mọi thông tin vào một form dài.

**Bảo mật:** Che số định danh và thông tin nhạy cảm nếu role không có quyền. Không xóa khách hàng đã có giao dịch; xử lý theo quy trình Backend.

### 5.4. Test Drive – Lái thử

**Danh sách và lịch:** Có chế độ Calendar ngày/tuần và bảng danh sách; bộ lọc theo ngày, trạng thái, xe, nhân viên.

**Thông tin lịch:**

- Lead/Customer.
- Xe và phiên bản.
- VIN/xe lái thử từ Vehicle Service nếu được cấp.
- Ngày, giờ và thời lượng.
- Nhân viên phụ trách.
- Ảnh giấy phép lái xe nếu API yêu cầu; dữ liệu này phải được bảo vệ.
- Trạng thái.
- Feedback sau lái thử.

**Chức năng:** tạo lịch, xem, đổi lịch, hủy, xác nhận, ghi nhận hoàn thành và kết quả. Kiểm tra trùng lịch nếu API hỗ trợ.

**Trạng thái SQL hiện có:** `SCHEDULED`, `COMPLETED`, `CANCELLED`. Không tự tạo thêm trạng thái Backend.

### 5.5. Quotation – Báo giá

**Mục tiêu:** Tạo báo giá minh bạch theo dòng xe, phiên bản, màu và các khoản chi phí.

**Bố cục đề xuất:**

- Header: mã báo giá, khách hàng, nhân viên, ngày tạo, hiệu lực và trạng thái.
- Cột nội dung: chọn khách hàng; chọn dòng xe/phiên bản/màu từ Vehicle Catalog; cấu hình phụ kiện và bảo hiểm; ưu đãi/chiết khấu theo quyền.
- Cột tổng hợp: giá xe, phụ kiện, bảo hiểm, giảm giá, phí trước bạ, phí đăng ký và tổng chi phí dự kiến.
- Footer: lưu nháp, xem trước/in, gửi khách, nhân bản hoặc tạo hợp đồng khi đủ điều kiện và API hỗ trợ.

**Yêu cầu bắt buộc:**

- Giá niêm yết phải lấy từ nguồn dữ liệu chính thức.
- Phí trước bạ, phí đăng ký, bảo hiểm, phụ kiện và khuyến mãi phải lấy từ API/cấu hình được duyệt; không hard-code công thức.
- Các tham số phí phải có thời điểm áp dụng/hiệu lực nếu API cung cấp.
- Hiển thị tách biệt giá xe, chi phí tùy chọn, giảm giá, phí thu hộ và tổng dự kiến.
- Phải thể hiện rõ báo giá chỉ là dự toán/đề nghị, chưa phải hợp đồng và chưa xác nhận giao dịch.
- Chiết khấu vượt hạn mức phải chuyển cấp có thẩm quyền; Sales Staff không tự phê duyệt.

**Schema SQL hiện có:** `sales_quotations` có `base_price`, `discount_amount`, `registration_fee_estimated`, `insurance_estimated`, `total_amount`, `requires_manager_approval`, `approval_status`. Chưa thấy cột phụ kiện trong đoạn schema hiện có; không tự suy diễn API/DB.

**Trạng thái approval SQL:** `DRAFT`, `PENDING`, `APPROVED`, `REJECTED`.

### 5.6. VIN Hold – Giữ xe

**Mục tiêu:** Gửi yêu cầu giữ một VIN cụ thể cho Lead/Customer theo chính sách đại lý.

**Danh sách:**

- Hold/Reservation ID.
- VIN.
- Dòng xe, phiên bản, màu.
- Lead/Customer.
- Báo giá/hợp đồng liên quan nếu có.
- Người yêu cầu.
- Người duyệt nếu có.
- Thời điểm tạo, hạn giữ.
- Loại hold.
- Trạng thái.

**Chức năng:** tìm VIN từ Vehicle Service; kiểm tra trạng thái; gửi yêu cầu giữ; xem kết quả; theo dõi hết hạn, hủy, gia hạn hoặc chuyển sang hợp đồng nếu API cho phép.

**Loại hold SQL:** `PRE_ORDER_INCOMING`, `STOCK_HOLD`.

**Trạng thái SQL:** `PENDING_DEPOSIT`, `LOCKED`, `EXPIRED`, `CANCELLED`, `CONVERTED_CONTRACT`.

**Quy tắc cạnh tranh:**

- Backend là nơi khóa VIN thực tế và chống giữ/bán trùng.
- Frontend không được tự cập nhật trạng thái tồn kho.
- Nếu API trả conflict (ví dụ HTTP 409), hiển thị thông báo VIN không còn khả dụng và tải lại dữ liệu.
- Không tự retry lệnh tạo hold nếu API chưa có cơ chế idempotency.
- Không hiển thị “Đã giữ xe” chỉ vì nhân viên bấm Gửi yêu cầu.
- Luồng xe đang về phải phân biệt với xe có sẵn; không coi xe incoming là xe sẵn sàng bàn giao.

### 5.7. Contract – Hợp đồng

**Mục tiêu:** Tạo hợp đồng từ báo giá hợp lệ và theo dõi tình trạng ký.

**Danh sách:**

- Mã hợp đồng.
- Khách hàng.
- Dòng xe/phiên bản/màu.
- VIN nếu đã được phân bổ hợp lệ.
- Giá trị hợp đồng.
- Tổng đã thanh toán được Finance xác nhận.
- Số còn phải thanh toán.
- Nhân viên phụ trách.
- Ngày tạo/ngày ký.
- Trạng thái.

**Chi tiết:** Thông tin hợp đồng, bên mua/bên bán, xe và VIN, cấu phần giá, điều khoản, lịch thanh toán, hồ sơ vay, tài liệu và lịch sử thay đổi.

**Chức năng:** tạo bản nháp từ báo giá hợp lệ; xem/in hợp đồng nếu được phép; theo dõi trạng thái ký; xem lịch sử và liên kết thanh toán.

**Quy tắc:**

- Không tự sinh số hợp đồng nếu Backend chịu trách nhiệm sinh mã.
- Không tự đánh dấu hợp đồng đã ký.
- Không cho phép sửa/xóa hợp đồng đã phát sinh giao dịch.
- Không gắn VIN không hợp lệ hoặc VIN chưa được phân bổ/giữ theo quy trình.
- Không tự coi báo giá được khách đồng ý là hợp đồng đã ký.

**Trạng thái SQL hiện có:** `DRAFT`, `DEPOSITED`, `DISBURSED`, `FULLY_PAID`, `CANCELLED`. Lưu ý: trạng thái `DISBURSED` trong schema cần được Backend giải thích chính xác trước khi UI diễn giải thành “đã giải ngân” hay một ý nghĩa khác.

### 5.8. Deposit & Payment – Đặt cọc và thanh toán

**Mục tiêu:** Theo dõi các khoản khách phải trả và tình trạng xác nhận giao dịch.

**Các trường hợp cần hỗ trợ:**

- Đặt cọc.
- Thanh toán đợt 1, đợt 2, các đợt tiếp theo.
- Thanh toán toàn bộ một lần.
- Thanh toán phần còn lại trước khi giao xe.
- Giao dịch chờ xác nhận, đã xác nhận, bị void/hủy theo Finance.
- Hoàn tiền chỉ hiển thị/theo dõi nếu API và phân quyền cho phép.

**Bố cục:**

- Tóm tắt hợp đồng: giá trị hợp đồng, khoản phải thu, đã xác nhận, còn lại.
- Timeline giao dịch: ngày, mục đích, số tiền, phương thức, mã tham chiếu, trạng thái, người xác nhận.
- Form gửi thông tin thanh toán/chứng từ nếu API hỗ trợ.
- Lọc theo hợp đồng, khách, ngày, phương thức, trạng thái.

**Phân biệt bắt buộc:**

- Khách thông báo đã chuyển tiền.
- Nhân viên Sales gửi thông tin/chứng từ thanh toán.
- Finance/Cashier xác nhận giao dịch thực nhận.
- Chỉ giao dịch `CONFIRMED` mới được tính vào số tiền đã thu; `PENDING` không được tính là đã thu.

**Schema Finance hiện có:** `transactions` với `payment_purpose` gồm `CAR_DEPOSIT`, `CONTRACT_INSTALLMENT`, `REGISTRATION_FEE`, `PLATE_FEE`, `SERVICE_PAYMENT`; `payment_method` gồm `CASH`, `BANK_TRANSFER`, `POS`, `CREDIT`; `status` gồm `PENDING`, `CONFIRMED`, `VOIDED`.

**Quyền:** `FINANCE_CASHIER` hiện có permission `PAYMENT_CONFIRM`. Sales Staff không mặc nhiên có quyền xác nhận tiền thực nhận, void giao dịch hoặc hoàn tiền.

### 5.9. Financing – Hồ sơ trả góp

**Mục tiêu:** Cho Sales theo dõi hồ sơ vay của khách mua xe trả góp. Đây là luồng tùy chọn, không áp dụng với khách thanh toán toàn bộ.

**Thông tin giao diện dự kiến, chỉ triển khai trường nào được API xác nhận:**

- Khách hàng và hợp đồng liên quan.
- Ngân hàng/đơn vị tài trợ.
- Giá trị hợp đồng.
- Số tiền khách tự thanh toán.
- Số tiền đề nghị vay.
- Thời hạn vay.
- Danh mục hồ sơ/tài liệu cần nộp.
- Ngày gửi hồ sơ.
- Trạng thái tiếp nhận/thẩm định/phê duyệt/từ chối.
- Số tiền được duyệt và tình trạng giải ngân nếu API cung cấp.
- Ghi chú và lịch sử cập nhật.

**Quy tắc:**

- Không tự tạo hồ sơ vay giả hoặc tự kết luận khách đã được duyệt.
- Không tự kết luận giải ngân thành công.
- Không lưu file giấy tờ nhạy cảm ở localStorage hoặc log trình duyệt.
- Chỉ hiển thị trạng thái do ngân hàng/Finance/Backend cung cấp.
- Nếu chưa có API contract, chỉ lập UI skeleton hoặc mock có nhãn DEMO sau khi người dùng đồng ý; không mô phỏng quy trình thành công.

**Hiện trạng:** Trong `06_finance.sql` đã thấy invoice/transaction nhưng chưa thấy bảng hồ sơ vay ngân hàng. AI phải báo cáo đây là khoảng trống cần Backend/Finance xác nhận; không tự tạo schema.

### 5.10. Registration Fees – Thu hộ, chi hộ đăng ký xe

**Mục tiêu:** Theo dõi dịch vụ đại lý thực hiện thủ tục đăng ký xe hộ khách. Đây là khoản thu hộ – chi hộ, không phải doanh thu bán xe.

**Thông tin dự kiến:**

- Khách hàng, hợp đồng và VIN liên quan.
- Các khoản phí theo cấu hình: lệ phí trước bạ, phí biển số/đăng ký và khoản hợp lệ khác.
- Số tiền dự kiến thu.
- Số tiền thực tế khách nộp.
- Giao dịch thu đã được Finance xác nhận hay chưa.
- Khoản chi thực tế và chứng từ chi nếu Finance API hỗ trợ.
- Số dư/chênh lệch cần hoàn lại hoặc thu bổ sung.
- Trạng thái đối soát.

**Quy tắc:**

- Phân biệt phí ước tính trong báo giá và khoản thu/chi thực tế.
- Không coi số tiền dự kiến là tiền đã thu.
- Không tự xác nhận khoản chi hoặc hoàn tiền.
- Không cộng các khoản thu hộ – chi hộ vào doanh thu bán xe.
- Giao dịch thu đăng ký có thể liên quan `REGISTRATION_FEE` hoặc `PLATE_FEE` trong Finance SQL; phải mapping đúng theo API.
- SQL hiện thấy transaction thu nhưng chưa thấy cấu trúc riêng thể hiện chi hộ/đối soát chi. Phải yêu cầu Backend/Finance xác nhận API và dữ liệu; không tự tạo endpoint hoặc bảng.

### 5.11. Vehicle Delivery – Giao xe và PDI

**Mục tiêu:** Theo dõi điều kiện và quá trình bàn giao xe đã bán.

**Thông tin:**

- Customer và hợp đồng.
- VIN, số máy và thông tin xe từ Vehicle Service.
- Ngày/giờ hẹn bàn giao.
- Tình trạng thanh toán do Finance xác nhận.
- Trạng thái PDI do bộ phận/kho xe có thẩm quyền cập nhật.
- Checklist PDI, hình ảnh, lỗi cần xử lý nếu API hỗ trợ.
- Phụ kiện, giấy tờ và quà tặng bàn giao.
- Odometer.
- Biên bản bàn giao và chữ ký khách.
- Trạng thái bàn giao.

**Quy tắc:**

- Sales có thể theo dõi và phối hợp lịch bàn giao; không tự xác nhận PDI đạt nếu quyền thuộc Vehicle Warehouse.
- Không tự thay đổi tồn kho hoặc VIN.
- Không cho hoàn tất bàn giao nếu Backend trả điều kiện chưa đạt.
- Không tự giả lập chữ ký khách.
- Handover phải liên kết đúng một hợp đồng/VIN theo API.

**SQL hiện có:** `vehicle_handovers` có `contract_id`, `vin`, `sales_staff_id`, `handover_date`, `odometer_reading`, `checklist_result`, `customer_signature_url`, `status` (`DRAFT`, `COMPLETED`). Không tự suy diễn checklist JSON nếu chưa có contract cụ thể.

### 5.12. VIN 360 – Hồ sơ xe theo VIN

**Mục tiêu:** Tra cứu thông tin và timeline vòng đời xe theo VIN, tạo liên kết Sales với Service/Parts/Warranty/Recall.

**Thông tin có thể hiển thị tùy API và permission:**

- VIN, số máy, dòng xe, phiên bản, màu.
- Trạng thái kho/xe incoming/xe trưng bày/xe lái thử.
- Hold/reservation history.
- Hợp đồng và ngày bán.
- Chủ xe hiện tại.
- Ngày bàn giao và PDI.
- Lịch sử bảo dưỡng/sửa chữa.
- Bảo hành/claim.
- Triệu hồi.
- Lịch sử phụ tùng liên quan nếu API cấp.

**Quy tắc:** VIN 360 là màn hình tra cứu tích hợp. Sales không được chỉnh sửa dữ liệu thuộc Vehicle, Service, Parts hoặc Warranty. Nếu một nguồn dữ liệu chưa có API, hiển thị “Chưa có dữ liệu tích hợp” thay vì tự tạo lịch sử giả.

---

## 6. GIAO DIỆN VÀ DESIGN SYSTEM

### 6.1. Định hướng tổng thể

Giữ nhận diện giao diện hiện có của Sales Staff Portal:

- Sidebar navy/xanh đậm.
- Header sáng, tìm kiếm và thông báo.
- Nền nội dung sáng, card trắng, đường viền nhẹ.
- Typography dễ đọc, phân cấp rõ ràng.
- Màu trạng thái nhất quán; không dùng quá nhiều màu trang trí.
- Responsive cho desktop, tablet và mobile.

Không tạo giao diện khác hẳn với `SalesLayout`, `SalesSidebar`, `SalesHeader` và CSS hiện có.

### 6.2. Quy tắc bố cục

- Dashboard: KPI cards, chart, pipeline, task list.
- Danh sách: page heading + KPI phụ nếu cần + search/filter toolbar + table + pagination.
- Chi tiết: header thông tin chính + status + tab/section.
- Form nhiều bước: chia section rõ, có summary bên cạnh khi phù hợp.
- Báo giá: ưu tiên bố cục hai cột; cấu hình xe ở cột chính, tổng hợp giá ở cột phụ.
- Thanh toán: summary số tiền và timeline giao dịch.
- Financing/Registration: form và timeline/trạng thái, không gộp vào báo giá.
- Không dùng modal khổng lồ cho toàn bộ quy trình; modal chỉ dành cho thao tác ngắn/xác nhận.

### 6.3. Thành phần dùng chung nên tái sử dụng

Trước khi tạo component mới, kiểm tra `packages/ui` và code hiện tại. Có thể cần các component Sales dùng chung:

- PageHeader / Breadcrumb.
- StatCard.
- SearchFilterBar.
- DataTable / Pagination.
- StatusBadge.
- EmptyState / ErrorState / LoadingState.
- ConfirmDialog.
- CustomerPicker.
- VehiclePicker / VINLookup.
- MoneyDisplay / CurrencyInput.
- ActivityTimeline.
- FileUpload nếu có API và bảo mật phù hợp.

Không tạo component chung trong shared package nếu chỉ Sales sử dụng và chưa được nhóm thống nhất; có thể để trong `features/sales/components/`.

### 6.4. Quy tắc tương tác

Mọi nút phải có hành động thực tế. Không để nút trang trí hoặc thông báo thành công giả.

- Nút lưu phải validate và gọi service phù hợp.
- Nút gửi phải có loading/disabled để tránh gửi lặp.
- Thao tác nguy hiểm phải có xác nhận.
- Khi lỗi API, giữ dữ liệu form phù hợp và hiển thị thông báo dễ hiểu.
- Khi không có quyền, ẩn hoặc disable hành động và giải thích phù hợp.
- Không dùng toast “thành công” trước khi API trả thành công.

---

## 7. KIẾN TRÚC FRONTEND VÀ QUY TẮC CODE

### 7.1. Cấu trúc cần giữ

```text
frontend/apps/staff-portal/src/
├── routes/
│   ├── staff-routes.tsx
│   └── sales-routes.tsx
├── layouts/
│   ├── StaffLayout.tsx
│   ├── StaffHeader.tsx
│   └── StaffSidebar.tsx
├── pages/sales/
│   ├── SalesDashboardPage.tsx
│   ├── LeadPipelinePage.tsx
│   ├── CustomerDetailPage.tsx
│   ├── TestDrivePage.tsx
│   ├── QuotePage.tsx
│   ├── VinHoldPage.tsx
│   ├── ContractPage.tsx
│   ├── ContractCreatePage.tsx
│   ├── DepositPage.tsx
│   ├── SalesWorkflowPage.tsx
│   ├── Vin360Page.tsx
│   ├── SalesProfilePage.tsx
│   ├── FinancingPage.tsx              # chỉ tạo sau khi xác nhận phạm vi/API
│   └── RegistrationFeesPage.tsx        # chỉ tạo sau khi xác nhận phạm vi/API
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

Danh sách là định hướng, không phải yêu cầu phải tạo toàn bộ file mới. Ưu tiên tên file và cấu trúc đang có trong source.

### 7.2. Phân lớp trách nhiệm

- `pages/sales/`: composition của màn hình, điều phối component/hook.
- `features/sales/components/`: component UI theo nghiệp vụ Sales.
- `features/sales/hooks/`: query/mutation hooks, state nghiệp vụ phía client.
- `features/sales/services/`: gọi API qua shared API client.
- `features/sales/schemas/`: Zod schema cho form khi cần.
- `features/sales/mocks/`: dữ liệu mock/demo có nhãn rõ.
- `features/sales/types.ts`: type đặc thù Sales; ưu tiên dùng `@mekong/types` cho type dùng chung.
- `features/sales/__tests__/`: unit/component tests.

Không đưa API call trực tiếp vào JSX page nếu có thể tách service/hook theo convention hiện tại.

### 7.3. API integration

- Dùng API client trong `frontend/packages/api-client/`.
- Dùng React Query nếu phù hợp với convention hiện tại.
- Không truy cập SQL Server trực tiếp.
- Không tự tạo URL endpoint dựa trên suy đoán.
- Đọc `api_specialization_document.docx`, API contract và các service hiện có trước khi map API.
- Nếu API chưa tồn tại, ghi rõ `TBD – cần Backend xác nhận`; không giả vờ đã tích hợp.
- Không để mock và API thật trộn lẫn trong cùng một nguồn dữ liệu mà không có cờ cấu hình rõ ràng.

### 7.4. Form và validation

- Ưu tiên React Hook Form + Zod theo dependency hiện có.
- Validation phía frontend hỗ trợ trải nghiệm, Backend vẫn validate cuối cùng.
- Tiền dùng kiểu số ở model; chỉ format VND ở lớp hiển thị.
- Ngày giờ cần thống nhất timezone theo API.
- Không lưu thông tin nhạy cảm trong localStorage/sessionStorage.

### 7.5. Trạng thái UI bắt buộc

Mọi page/list/form phải có trạng thái phù hợp:

- Initial/loading.
- Empty.
- Success.
- Error.
- Disabled/permission denied.
- Submitting.
- Conflict (đặc biệt VIN Hold).

Xử lý đúng lỗi 401, 403, 404, 409 và lỗi validation theo chuẩn dự án. Không tự hiển thị dữ liệu cũ như dữ liệu mới sau lỗi mutation.

---

## 8. RBAC VÀ PHÂN ĐỊNH TRÁCH NHIỆM

Role và permission hiện có phải được đọc từ `packages/auth`; không hard-code role/permission mới trong Sales page.

### 8.1. Nguyên tắc

- `CAR_SALES_STAFF`: chăm sóc Lead, tạo/cập nhật nghiệp vụ Sales trong phạm vi được cấp, lập báo giá trong hạn mức, gửi yêu cầu VIN Hold, theo dõi hợp đồng/thanh toán/bàn giao.
- `SALES_MANAGER`: giám sát Sales, tái phân bổ Lead và phê duyệt chiết khấu vượt hạn mức hoặc ngoại lệ VIN Hold nếu backend policy cho phép.
- `FINANCE_CASHIER`: xác nhận giao dịch thu tiền và xử lý nghiệp vụ tài chính theo permission.
- `VEHICLE_WAREHOUSE`: nghiệp vụ kho xe/PDI theo phân quyền hệ thống.
- `SYSTEM_ADMIN`: quản trị tài khoản, role, permission và cấu hình kỹ thuật; không mặc nhiên có quyền duyệt chiết khấu, xác nhận tiền hoặc sửa giao dịch kinh doanh.
- `GENERAL_MANAGER`: xem báo cáo/tổng quan theo quyền được cấp; không mặc nhiên có quyền sửa giao dịch.

### 8.2. Quyền nhạy cảm

Các hành động sau phải kiểm tra permission từ hệ thống và Backend:

- Approve discount.
- Confirm payment.
- Void/refund transaction.
- Approve/extend/cancel VIN Hold nếu quy trình yêu cầu quản lý.
- Mark contract signed.
- Confirm PDI passed.
- Complete vehicle handover.
- View sensitive customer information.

**Ẩn nút trên UI không thay thế authorization ở Backend.** Nếu permission hiện tại chưa có, báo cáo cần bổ sung; không tự thêm quyền để làm UI chạy được.

---

## 9. DỮ LIỆU DEMO VÀ CÁCH TRÌNH BÀY

Khi API chưa sẵn sàng:

- Chỉ dùng mock trong `features/sales/mocks/`.
- Thêm nhãn hiển thị rõ `DỮ LIỆU DEMO` ở page hoặc vùng dữ liệu.
- Dùng dữ liệu nhất quán giữa các màn hình demo để có thể trình diễn workflow.
- Không giả lập kết quả tài chính, phê duyệt, ký hợp đồng, khóa VIN hoặc bàn giao thành công.
- Không dùng số điện thoại/email/CCCD thật của cá nhân. Chỉ dùng dữ liệu giả.
- Không trộn dữ liệu mock với dữ liệu API thật mà không thể phân biệt.

Nếu tạo demo flow, phải nói rõ hành động chỉ thay đổi state demo và không phát sinh giao dịch thật.

---

## 10. KẾ HOẠCH TRIỂN KHAI THEO GIAI ĐOẠN

### Giai đoạn 0 – Audit, chưa code

1. Kiểm tra Git status/branch.
2. Đọc các tài liệu và source được nêu ở trên.
3. Lập bảng: trang đã có, chức năng đang hoạt động, chức năng demo, API đã có, API còn thiếu.
4. Kiểm tra route trùng, component trùng, permission thiếu và file CSS đang dùng.
5. Xác định rõ Financing và Registration Fees có API/contract chưa.
6. Báo cáo file dự kiến tạo/sửa và rủi ro.
7. Chờ người dùng duyệt kế hoạch.

### Giai đoạn 1 – Chuẩn hóa navigation và trải nghiệm

- Giữ SalesLayout/SalesHeader/SalesSidebar hiện tại.
- Hoàn thiện menu và route cho các trang đã có.
- Bổ sung điều hướng Financing và Registration Fees sau khi được xác nhận.
- Xử lý route trùng nếu có.
- Không ảnh hưởng route Service/Parts.

### Giai đoạn 2 – Hoàn thiện các trang lõi

Thứ tự:

1. Dashboard.
2. Leads.
3. Khách hàng.
4. Lái thử.
5. Báo giá.
6. VIN Hold.
7. Hợp đồng.
8. Đặt cọc & thanh toán.
9. Bàn giao xe & PDI.
10. VIN 360.

Mỗi trang cần có UI thực tế, tìm kiếm/lọc phù hợp, validation, loading/empty/error và workflow liên kết. Không chỉ làm giao diện tĩnh.

### Giai đoạn 3 – Bổ sung nghiệp vụ còn thiếu

1. Financing – chỉ triển khai nghiệp vụ thật khi API contract được cung cấp.
2. Registration Fees – hiển thị tách riêng thu hộ/chi hộ; đối soát chi chỉ làm khi Finance API hỗ trợ.
3. Bổ sung permission theo xác nhận của người phụ trách/backend.

### Giai đoạn 4 – API integration

Tích hợp theo thứ tự:

`Auth/Permission → Lead/Customer → Test Drive → Vehicle Catalog/VIN lookup → Quotation → VIN Hold → Contract → Finance Payment → Financing → Registration Fees → Delivery/PDI → VIN 360`.

Với mỗi API phải ghi rõ endpoint theo contract, method, DTO mapping, permission, loading/error handling và test.

### Giai đoạn 5 – Kiểm thử xuyên quy trình

- Tạo Lead, ghi nhận tương tác và chuyển thành Customer.
- Đặt lịch lái thử và ghi nhận kết quả.
- Tạo báo giá, kiểm tra cấu phần giá và trạng thái duyệt chiết khấu.
- Gửi VIN Hold; mô phỏng hai yêu cầu cùng VIN và xử lý conflict.
- Tạo hợp đồng từ báo giá hợp lệ.
- Gửi thông tin đặt cọc nhưng không ghi nhận đã thu trước khi Finance xác nhận.
- Thanh toán nhiều đợt và thanh toán toàn bộ một lần.
- Hồ sơ trả góp chỉ hiển thị đúng trạng thái ngân hàng/Finance trả về.
- Thu hộ – chi hộ đăng ký được tách khỏi doanh thu bán xe.
- Chỉ cho theo dõi/đặt lịch bàn giao khi Backend trả điều kiện hợp lệ.
- VIN 360 hiển thị timeline liên kết, không tạo dữ liệu giả.

---

## 11. KIỂM THỬ VÀ TIÊU CHÍ NGHIỆM THU

### 11.1. Chất lượng kỹ thuật

- [ ] Không phá cấu trúc monorepo và các app khác.
- [ ] Không tạo Sales Portal riêng.
- [ ] Routes hoạt động, không trùng và refresh không lỗi.
- [ ] Sidebar active đúng route và responsive.
- [ ] Không có TypeScript error.
- [ ] Lint/format theo cấu hình repository.
- [ ] Build Staff Portal thành công.
- [ ] Test các component/hook/service quan trọng.
- [ ] Không có nút giả hoặc thông báo thành công giả.

### 11.2. Chất lượng nghiệp vụ

- [ ] Lead và Customer được liên kết đúng.
- [ ] Test Drive liên kết đúng Lead/Customer và xe.
- [ ] Báo giá tách giá xe, phụ kiện, bảo hiểm, khuyến mãi và phí.
- [ ] Phí/giá lấy từ API/cấu hình, không hard-code.
- [ ] VIN Hold không cho UI tự quyết định khóa VIN; xử lý xung đột.
- [ ] Contract liên kết Quote, Customer và VIN hợp lệ.
- [ ] Thanh toán nhiều đợt và thanh toán toàn bộ được biểu diễn rõ.
- [ ] `PENDING` không bị tính là tiền đã thu.
- [ ] Chỉ Finance/role có quyền mới xác nhận giao dịch.
- [ ] Financing là luồng tùy chọn và không tự kết luận được duyệt/giải ngân.
- [ ] Thu hộ – chi hộ tách riêng, không cộng doanh thu bán xe.
- [ ] PDI/bàn giao lấy trạng thái từ hệ thống có thẩm quyền.
- [ ] VIN 360 liên kết dữ liệu theo VIN, không sở hữu dữ liệu phân hệ khác.
- [ ] Dữ liệu nhạy cảm được che theo permission.

### 11.3. Nghiệm thu đề tài

Phải hỗ trợ trình diễn luồng chính:

`Lead → tư vấn/lái thử → báo giá → VIN Hold → hợp đồng → thanh toán → bàn giao → VIN 360`.

Trong đó phải có thể minh họa:

- Một khách thanh toán nhiều đợt.
- Một khách thanh toán toàn bộ một lần.
- Một khách mua xe trả góp (nếu API/demo được duyệt).
- Một giao dịch có thu hộ – chi hộ đăng ký và được tách khỏi doanh thu.
- Một VIN không thể bị giữ/bán trùng.
- Một hợp đồng không thể tự sửa/xóa sau khi phát sinh giao dịch.

---

## 12. RANH GIỚI FILE VÀ GIT

### Được chủ động làm trong phạm vi SV06

- `frontend/apps/staff-portal/src/pages/sales/**`
- `frontend/apps/staff-portal/src/features/sales/**`
- CSS riêng của Sales trong phạm vi các page Sales.

### Phải phối hợp trước khi sửa

- `frontend/apps/staff-portal/src/routes/sales-routes.tsx`
- `frontend/apps/staff-portal/src/routes/staff-routes.tsx`
- `frontend/apps/staff-portal/src/layouts/**`
- `frontend/apps/staff-portal/src/App.tsx`
- `frontend/packages/**`
- package/config/lockfile.

### Không tự ý sửa

- `features/service/**`, `pages/service/**`, `routes/service-routes.tsx`.
- `features/parts/**`, `pages/parts/**`, `routes/parts-routes.tsx`.
- Backend, SQL scripts, Docker, API Gateway, các portal khác.

### Git

- Không `git reset --hard`, không `git clean -fd`, không force push.
- Không tự checkout/merge/rebase nếu chưa được yêu cầu.
- Không dùng `git add .`; chỉ stage file thuộc phạm vi SV06 và đã kiểm tra diff.
- Không commit `.env`, secret, dữ liệu khách hàng thật, build output.

---

## 13. BÁO CÁO SAU MỖI GIAI ĐOẠN

AI phải trả báo cáo theo cấu trúc:

1. **Đã hoàn thành:** chức năng và luồng đã làm.
2. **File tạo mới:** danh sách đường dẫn và lý do.
3. **File đã sửa:** danh sách đường dẫn và phạm vi thay đổi.
4. **API:** API thật đã tích hợp; API còn TBD.
5. **Mock:** file mock đang dùng và nhãn DEMO ở đâu.
6. **Phân quyền:** permission/role đã dùng; quyền còn thiếu cần xác nhận.
7. **Kiểm thử:** lệnh chạy và kết quả thực tế.
8. **Vấn đề/rủi ro:** các điểm cần người dùng/Backend/Finance xác nhận.
9. **Git:** branch, trạng thái working tree; không tự commit/push nếu chưa được yêu cầu.

Không được báo “hoàn thành” nếu mới chỉ dựng UI hoặc dùng mock.

---

## 14. PROMPT KHỞI ĐỘNG DÀNH CHO AI TRONG VS CODE / CURSOR

Sao chép prompt dưới đây sau khi mở đúng repository:

```text
Bạn là Senior Frontend Engineer phụ trách hỗ trợ tôi triển khai SV06 – Sales & CRM Staff Portal trong dự án Mekong Auto 3S.

Trước tiên, đọc toàn bộ file `MEKONG_AUTO_SALES_STAFF_AI_SPEC.md` (hoặc file đặc tả Sales Staff tôi cung cấp), `frontend/Sale-staff.md` nếu còn tồn tại, `frontend/README.md`, `frontend/FRONTEND_TEAM_CONVENTION.md`, `frontend/FOLDER.md`, API specialization document và source code liên quan.

Đây là repository đã có sẵn. Không tạo dự án mới, không tạo sales-portal riêng, không viết lại toàn bộ Staff Portal và không tự ý thay đổi kiến trúc.

BƯỚC 1 – CHỈ KHẢO SÁT, CHƯA CODE:
- Kiểm tra git status và branch hiện tại.
- Đọc các trang Sales, SalesLayout, SalesSidebar, SalesHeader, sales-routes, types, mocks, shared packages, auth roles/permissions và SQL schema liên quan.
- Liệt kê chức năng đã có, chức năng mới chỉ là placeholder, chức năng đang hard-code/mock và API đã/chưa có.
- Kiểm tra route trùng, permission thiếu và các điểm chưa thống nhất.
- Đưa ra danh sách file sẽ sửa/tạo, thứ tự triển khai và rủi ro.
- Dừng lại và chờ tôi xác nhận. Không chỉnh sửa file trong bước này.

BƯỚC 2 – SAU KHI TÔI DUYỆT:
Triển khai Sales Staff theo đặc tả, giữ nguyên React + TypeScript + Vite và kiến trúc monorepo hiện tại. Tái sử dụng các page và component đang có. Hoàn thiện Lead, Customer, Test Drive, Quotation, VIN Hold, Contract, Deposit/Payment, Delivery/PDI và VIN 360; bổ sung Financing và Registration Fees theo API contract được xác nhận.

Bắt buộc tuân thủ:
- Không bịa endpoint, DTO, enum, role, permission, trạng thái, công thức giá hoặc dữ liệu tồn kho.
- Không gọi SQL trực tiếp từ frontend.
- Không tự xác nhận tiền đã thu, hợp đồng đã ký, khoản vay đã duyệt/giải ngân, PDI đạt hoặc xe đã bàn giao.
- Sales Staff không tự xác nhận giao dịch tài chính, không tự duyệt chiết khấu vượt quyền, không sửa/xóa giao dịch đã phát sinh.
- Thu hộ – chi hộ đăng ký phải tách khỏi doanh thu bán xe.
- VIN Hold phải xử lý xung đột VIN từ Backend; frontend không tự khóa VIN.
- Mock phải nằm trong features/sales/mocks và hiển thị nhãn DỮ LIỆU DEMO.
- Không sửa Service, Parts, Backend, database hoặc portal khác.
- Không ghi đè thay đổi chưa commit của tôi/đồng đội.

Mọi màn hình phải có loading, empty, error, success, disabled/permission state phù hợp; form phải validate; bảng có tìm kiếm/lọc/phân trang khi cần; responsive; mọi nút phải có hành động thật.

Sau mỗi giai đoạn, báo cáo file tạo/sửa, API thật/mock, quyền, kiểm thử và vấn đề cần xác nhận. Chạy đúng script có sẵn trong frontend/package.json; không tự thay đổi package nếu chưa xin phép.
```

---

## 15. CÁC ĐIỂM CẦN XÁC NHẬN TRƯỚC KHI LÀM NGHIỆP VỤ MỚI

Các nội dung sau chưa thể kết luận chỉ từ source hiện tại:

1. API chính thức cho hồ sơ vay ngân hàng và giải ngân.
2. API/DTO cho chi tiền đăng ký hộ và đối soát thu – chi.
3. Cấu hình tham số phí trước bạ, phí đăng ký, bảo hiểm, phụ kiện và khuyến mãi.
4. Hạn mức chiết khấu và permission phê duyệt tương ứng.
5. Quy tắc chính thức về thời điểm VIN Hold được khóa cứng: lúc gửi yêu cầu, lúc duyệt hay sau khi Finance xác nhận đặt cọc.
6. Điều kiện chính thức để hợp đồng được ký và xe được phép bàn giao.
7. API và permission cho trạng thái PDI do Vehicle Warehouse xác nhận.
8. Mapping dữ liệu VIN 360 giữa Vehicle, Sales, Service, Parts và Finance.
9. Tên hãng xe/nhãn hiệu và thông tin showroom hiển thị trong giao diện; phải thống nhất với đề bài và dữ liệu dự án trước khi sửa nội dung thương hiệu.

AI phải liệt kê những điểm này trong báo cáo khảo sát, không tự quyết định thay nhóm.

---

**Kết thúc đặc tả Sales Staff Portal – Mekong Auto 3S.**
