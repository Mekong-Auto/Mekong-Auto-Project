# Hướng dẫn triển khai Frontend Sales Staff

> **Dự án:** Mekong Auto 3S  
> **Phụ trách:** SV06 – FE 1 (Sales & CRM)  
> **Ứng dụng:** `frontend/apps/staff-portal`  
> **Công nghệ dự kiến:** React, TypeScript, Vite  
> **Phạm vi:** Giao diện và lớp tích hợp Sales trong Staff Portal

Tài liệu này là đặc tả triển khai cho AI Agent và thành viên SV06. Mục tiêu là
xây dựng một module Sales thống nhất, có đủ giao diện, chức năng và workflow từ
tiếp nhận Lead đến bàn giao xe. Không tạo `sales-portal` riêng.

## 1. Nguyên tắc bắt buộc

1. Đọc source thực tế, `frontend/README.md`,
   `frontend/FRONTEND_TEAM_CONVENTION.md`, SRS và API contract trước khi code.
2. Giữ nguyên kiến trúc, tên file, route và shared package hiện có.
3. Chỉ làm Frontend Sales; không sửa nghiệp vụ Service, Parts, Vehicle,
   Finance/Accounting, Backend hoặc database.
4. Không tự bịa endpoint, DTO, enum, role, công thức giá hoặc trạng thái.
5. Dùng API Gateway/API client chung; frontend không truy cập SQL Server.
6. Mock chỉ dùng khi API chưa sẵn sàng, phải đặt riêng trong `mocks/` và ghi rõ
   `DỮ LIỆU DEMO`; không mô phỏng giao dịch thành công.
7. Không tự xác nhận đã nhận tiền, đã ký hợp đồng, đã duyệt vay, PDI đạt hoặc
   bàn giao hoàn tất. Các kết quả này phải đến từ Backend/Finance hoặc role có
   thẩm quyền.
8. Nếu tài liệu, source, SRS và API contract mâu thuẫn, dừng phần bị ảnh hưởng
   và hỏi người phụ trách. Không tự mở rộng phạm vi.

## 2. Phạm vi chức năng và menu

Sidebar Sales có đúng 10 khu vực, theo đúng thứ tự sau:

| STT | Khu vực | Mục tiêu |
|---:|---|---|
| 1 | Dashboard | Tổng quan KPI, pipeline, lịch hẹn và việc cần làm |
| 2 | Leads | Tiếp nhận, chăm sóc và chuyển đổi khách hàng tiềm năng |
| 3 | Khách hàng | Quản lý hồ sơ và lịch sử Customer 360 |
| 4 | Lái thử | Tạo, điều phối và ghi nhận lịch lái thử |
| 5 | Báo giá | Lập, kiểm tra, gửi và theo dõi báo giá |
| 6 | Hợp đồng | Theo dõi hợp đồng phát sinh từ báo giá |
| 7 | Đặt cọc & TT | Theo dõi yêu cầu thanh toán và trạng thái xác nhận |
| 8 | Bàn giao xe | Theo dõi điều kiện, PDI, lịch và biên bản bàn giao |
| 9 | VIN Hold | Gửi và theo dõi yêu cầu giữ một VIN |
| 10 | VIN 360 | Tra cứu timeline và trạng thái của VIN |

Mười mục trên là mười khu vực giao diện, không có nghĩa Backend phải có đúng
mười service. Contracts, Deposits/Payments và Delivery chỉ được nối API hoặc
tạo page khi SRS, phân công và API contract xác nhận.

### Cây thư mục Sales

Giữ cấu trúc hiện có, ưu tiên các file sau:

```text
frontend/apps/staff-portal/src/
├── routes/
│   ├── staff-routes.tsx
│   └── sales-routes.tsx
├── pages/sales/
│   ├── SalesDashboardPage.tsx
│   ├── LeadPipelinePage.tsx
│   ├── CustomerDetailPage.tsx
│   ├── TestDrivePage.tsx
│   ├── QuotePage.tsx
│   ├── ContractPage.tsx          # chỉ thêm khi được xác nhận
│   ├── PaymentPage.tsx           # chỉ thêm khi được xác nhận
│   ├── VehicleDeliveryPage.tsx   # chỉ thêm khi được xác nhận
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

Tên file thực tế phải ưu tiên source và convention hiện hành. Không tạo file
trùng hoặc đổi tên file đang được nhóm sử dụng.

## 3. Workflow nghiệp vụ tổng thể

```mermaid
flowchart TD
    A[Tiếp nhận Lead] --> B[Chăm sóc và ghi nhận tương tác]
    B --> C{Đủ thông tin khách?}
    C -- Chưa đủ --> B
    C -- Đủ --> D[Chuyển Lead thành Customer]
    D --> E[Đặt lịch lái thử]
    E --> F[Ghi nhận kết quả lái thử]
    F --> G[Tạo báo giá]
    G --> H{Khách tiếp tục mua?}
    H -- Không --> B
    H -- Có --> I[Gửi yêu cầu VIN Hold nếu cần]
    I --> J{VIN được giữ hợp lệ?}
    J -- Chờ hoặc xung đột --> I
    J -- Được giữ --> K[Tạo hợp đồng theo quy trình]
    K --> L[Theo dõi đặt cọc và thanh toán]
    L --> M{Finance xác nhận đủ điều kiện?}
    M -- Chưa đủ --> L
    M -- Đủ --> N[Theo dõi chuẩn bị xe và PDI]
    N --> O[Đặt lịch bàn giao]
    O --> P[Theo dõi kết quả bàn giao từ Backend]
    P --> Q[VIN 360 hiển thị toàn bộ timeline]
```

### Quy tắc chuyển luồng

- Lead có thể được chăm sóc nhiều lần trước khi chuyển đổi.
- Chỉ tạo một Customer theo quy trình Backend; giữ liên kết `leadId` và
  `customerId`.
- Lái thử phải gắn với khách/Lead, xe và khung giờ. Không tự khẳng định xe
  sẵn sàng nếu chưa đọc Vehicle Service.
- Báo giá không đồng nghĩa với giữ xe, hợp đồng hoặc thanh toán.
- VIN Hold là yêu cầu có kiểm tra xung đột; frontend không được sửa tồn kho.
- Hợp đồng chỉ được tạo từ báo giá hợp lệ theo API; không tự đánh dấu đã ký.
- Khoản khách khai đã chuyển phải tách khỏi khoản Finance đã xác nhận.
- Chỉ mở bước PDI/bàn giao khi Backend trả đủ điều kiện.
- VIN 360 là màn hình đọc dữ liệu; không trở thành hệ thống tồn kho riêng.

## 4. Workflow chi tiết theo khu vực

### 4.1. Dashboard

**Mục tiêu:** Cho Sales biết kết quả và việc cần xử lý.

- Hiển thị KPI Leads phụ trách, khách mới, lịch lái thử hôm nay, báo giá chờ
  phản hồi, hợp đồng đang xử lý và doanh thu theo định nghĩa Backend.
- Có lọc thời gian, biểu đồ pipeline, việc cần làm, hoạt động gần đây, cảnh báo
  VIN Hold sắp hết hạn và lịch bàn giao.
- Nhấn KPI hoặc hoạt động phải mở đúng trang/hồ sơ.
- Dùng chung một nguồn dữ liệu cho KPI và danh sách; không cộng phí thu hộ/chi
  hộ vào doanh thu.

### 4.2. Leads

**Luồng:** `Tạo/nhận Lead → Phân công → Liên hệ → Ghi nhận tương tác → Cập nhật
trạng thái → Đặt lịch/báo giá → Chuyển đổi Customer hoặc kết thúc`.

- Bảng/Kanban có mã Lead, thông tin được phép xem, nguồn, xe quan tâm, người
  phụ trách, lần tương tác gần nhất và trạng thái.
- Hỗ trợ tìm kiếm, lọc, phân trang, tạo, xem, sửa và ghi nhận gọi điện/email/
  gặp trực tiếp theo quyền.
- Kiểm tra trùng email/số điện thoại nếu API hỗ trợ; không tự tạo Customer
  trùng.
- Chuyển đổi phải giữ lịch sử và liên kết Lead–Customer.

### 4.3. Khách hàng (Customer CRM)

**Luồng:** `Customer từ Lead → Cập nhật hồ sơ được phép → Chăm sóc → Xem các
nghiệp vụ liên quan`.

- Customer 360 gồm hồ sơ, nhu cầu, tương tác, Lead nguồn, lái thử, báo giá,
  hợp đồng, thanh toán và VIN liên quan khi API cho phép.
- Một Customer có thể có nhiều Lead/Quote/Contract/VIN; Customer ID không phải
  VIN.
- Không xóa khách đã có giao dịch; dùng trạng thái khóa/ẩn/gộp do Backend quy
  định. Che dữ liệu nhạy cảm ngoài quyền.

### 4.4. Lái thử

**Luồng:** `Chọn Customer/Lead → Chọn xe và thời gian → Kiểm tra khả dụng →
Tạo lịch → Đổi/hủy hoặc xác nhận tham gia → Hoàn thành → Ghi nhận kết quả và
việc tiếp theo`.

- Có lịch ngày/tuần, danh sách, bộ lọc ngày/trạng thái/mẫu xe/nhân viên.
- Bắt buộc khách, xe và thời gian; cảnh báo trùng lịch nếu API hỗ trợ.
- Kết quả gồm tối thiểu: quan tâm, cần tư vấn tiếp hoặc không tham dự nếu
  contract có các trạng thái này.
- Không tự giữ khung giờ hoặc xe khi Backend chưa xác nhận.

### 4.5. Báo giá

**Luồng:** `Chọn Customer → Chọn mẫu/phiên bản/màu từ Vehicle Service → Thêm
phụ kiện/bảo hiểm → Áp dụng ưu đãi được phép → Hiển thị phí → Lưu nháp →
Kiểm tra → Gửi → Theo dõi hiệu lực → Tạo hợp đồng nếu đủ điều kiện`.

- Có danh sách, tìm kiếm/lọc, tạo, lưu nháp, xem, nhân bản, gửi/in nếu API hỗ
  trợ.
- Công thức, tỷ lệ, làm tròn, thuế và phí phải lấy từ cấu hình/API; không
  hard-code giá nghiệp vụ.
- Tách rõ giá xe, phụ kiện, bảo hiểm, giảm giá, phí đăng ký và tổng dự kiến.
- Không áp dụng chiết khấu vượt quyền; Quote không tự giữ VIN và không phải
  hợp đồng.

### 4.6. Hợp đồng

**Luồng:** `Quote hợp lệ → Tạo hợp đồng nháp → Kiểm tra Customer/xe/VIN → Theo
  dõi ký → Theo dõi thanh toán → Đọc audit/history`.

- Liên kết `customerId`, `quoteId` và VIN chỉ khi VIN được phân bổ/giữ hợp lệ.
- Hiển thị tổng quan, khách hàng, xe/VIN, điều khoản, thanh toán, hồ sơ vay và
  lịch sử theo quyền.
- Không tự đánh dấu đã ký, sửa/xóa hợp đồng đã phát sinh giao dịch hoặc gắn
  VIN ngoài API.

### 4.7. Đặt cọc & thanh toán

**Luồng:** `Khách gửi thông tin chuyển tiền → Sales gửi/đính kèm chứng từ →
Finance/Kế toán xác minh → Backend trả trạng thái → Đối soát hoặc xử lý hoàn
tiền theo hệ thống có thẩm quyền`.

- Phân biệt rõ: khách khai đã chuyển, chờ xác minh, đã xác nhận, thất bại,
  hoàn tiền.
- Hiển thị hợp đồng, khoản phải thu, đã xác nhận, còn lại, phương thức, mã
  tham chiếu và lịch sử.
- Sales không xác nhận tiền vào tài khoản, sửa/xóa giao dịch hoặc hoàn tiền
  thật.
- Phí trước bạ, biển số, dịch vụ và khoản thu hộ/chi hộ phải là nhóm riêng;
  không tính vào doanh thu bán xe và không tính khoản chưa xác nhận là đã thu.

### 4.8. Bàn giao xe

**Luồng:** `Hợp đồng hợp lệ → Kiểm tra thanh toán → Kiểm tra VIN → PDI → Bổ
  sung giấy tờ/phụ kiện → Đặt lịch → Theo dõi biên bản và kết quả bàn giao`.

- Hiển thị khách, hợp đồng, VIN, xe, thanh toán, PDI, ngày hẹn và trạng thái.
- Theo dõi checklist PDI, lỗi cần xử lý, giấy tờ, phụ kiện và ảnh minh chứng
  nếu API hỗ trợ.
- Không tạo VIN, đổi trạng thái kho, tự đánh dấu PDI đạt hoặc xác nhận bàn
  giao hoàn tất.

### 4.9. VIN Hold

**Luồng:** `Tìm VIN → Đọc trạng thái Vehicle Service → Chọn Customer và
Quote/Contract nếu cần → Nhập lý do/hạn giữ → Gửi yêu cầu → Nhận kết quả →
Theo dõi gia hạn/hết hạn/giải phóng`.

- Hiển thị Hold ID, VIN, xe, khách, tài liệu liên quan, người yêu cầu, thời
  điểm, hạn giữ và trạng thái.
- Trạng thái cụ thể phải lấy từ API contract; tối thiểu UI cần xử lý loading,
  chờ, thành công, bị từ chối, xung đột, hết hạn và đã giải phóng nếu Backend
  có các trạng thái đó.
- HTTP 409 phải báo xung đột và tải lại trạng thái VIN. Không tự retry mutation
  nếu API chưa hỗ trợ idempotency.
- Frontend không sửa tồn kho và không mặc định yêu cầu là đã duyệt.

### 4.10. VIN 360

**Luồng:** `Nhập/nhận VIN → Tra cứu Vehicle Service → Hiển thị thông tin và
timeline được cấp quyền → Liên kết về Customer/Quote/Contract/Hold/Delivery`.

- Chỉ đọc dữ liệu xe, trạng thái, lịch sử giữ/bán/bàn giao và nguồn dữ liệu
  được Backend công bố.
- Không tạo bản sao tồn kho, không chỉnh sửa dữ liệu Vehicle Service và không
  cho phép thao tác ngoài quyền Sales.

## 5. Routing, layout và phân quyền

Route tham khảo, phải đối chiếu router thực tế:

```text
/staff/sales/dashboard
/staff/sales/leads
/staff/sales/customers/:customerId
/staff/sales/test-drives
/staff/sales/quotes
/staff/sales/contracts
/staff/sales/payments
/staff/sales/deliveries
/staff/sales/vin-hold
/staff/sales/vin-360
```

`sales-routes.tsx` là route module Sales. `staff-routes.tsx`, `App.tsx`, layout,
sidebar và header là vùng tích hợp dùng chung, phải phối hợp trước khi sửa.
Route phải có guard theo auth hiện tại, active menu đúng, breadcrumb đúng và
refresh không lỗi.

Dùng `packages/auth` và cơ chế permission hiện có. Ẩn/khóa nút chỉ là UX;
Backend luôn là nơi kiểm tra quyền cuối cùng.

## 6. API, type, validation và trạng thái UI

- Sales dùng `packages/api-client` và endpoint đã có trong contract.
- Vehicle/VIN dùng Vehicle Service; Finance/payment dùng Finance Service được
  công bố; notification dùng Notification Service nếu có.
- Ưu tiên shared types. Type nội bộ đặt tại `features/sales/types.ts`, không
  khai báo trùng type dùng chung.
- Form dùng validation chung hoặc schema trong `features/sales/schemas/`.
- Mọi page/list/form phải có loading, empty, error, success, disabled và
  retry phù hợp. Lỗi 401/403/404/409 phải hiển thị theo quy ước dự án.
- Không dùng localStorage làm nguồn chính thức cho VIN, thanh toán hoặc hợp
  đồng.

## 7. Quy trình triển khai bắt buộc

### Giai đoạn 0 – Khảo sát, chưa code

1. Đọc README, convention, SRS, API contract và package scripts.
2. Kiểm tra source staff portal, routes, layout, pages, features và shared
   packages.
3. Chạy `git status` và `git branch --show-current`; giữ nguyên thay đổi của
   người khác.
4. Lập báo cáo page/route/API đã có, phần thiếu, file dự kiến tạo/sửa, component
   tái sử dụng và câu hỏi cần Backend xác nhận.
5. Chỉ code sau khi người dùng/người tích hợp xác nhận kế hoạch.

### Giai đoạn 1 – Layout và routing

Tích hợp 10 menu, route guard, active menu, breadcrumb và page skeleton. Không
làm hỏng route Service/Parts.

### Giai đoạn 2 – UI và mock

Triển khai theo thứ tự:

`Dashboard → Leads → Khách hàng → Lái thử → Báo giá → Hợp đồng → Đặt cọc & TT
→ Bàn giao xe → VIN Hold → VIN 360`.

Mỗi page phải có workflow tương ứng, form/bảng thực tế, validation, trạng thái
UI và responsive; không tạo nút trang trí.

### Giai đoạn 3 – Tích hợp API

Tích hợp theo thứ tự: auth/permission → Lead/Customer → Test Drive →
Vehicle lookup → Quote/Contract → VIN Hold → Payment/Finance → Delivery/PDI.
Mỗi bước cần mapping DTO, xử lý lỗi, quyền và test.

### Giai đoạn 4 – Kiểm thử xuyên trang

Kiểm thử tối thiểu:

1. Tạo Lead, ghi nhận tương tác và chuyển thành Customer.
2. Tạo lịch lái thử, ghi nhận kết quả và mở việc tiếp theo.
3. Tạo báo giá và kiểm tra tổng tiền theo contract.
4. Gửi VIN Hold; mô phỏng hai request đồng thời để hiển thị xung đột 409.
5. Tạo hợp đồng theo quy trình được duyệt.
6. Gửi thông tin đặt cọc nhưng không hiển thị là đã thu trước khi Finance xác
   nhận.
7. Chỉ mở PDI/bàn giao khi đủ điều kiện.
8. Mở VIN 360 và kiểm tra timeline liên kết.

## 8. Ranh giới file và Git

**Được chủ động phát triển:** `pages/sales/` và `features/sales/`.

**Phải phối hợp trước:** `sales-routes.tsx`, `staff-routes.tsx`, `App.tsx`,
`main.tsx`, `layouts/`, dashboard dùng chung, styles, `frontend/packages/*`,
package/config/lockfile.

**Không tự sửa:** pages/features/routes của Service và Parts, portal khác,
Backend, database, Docker và API Gateway.

Không tự checkout, merge, rebase, reset, force push hoặc `git add .`. Chỉ stage
file thuộc phạm vi SV06 và không commit secret, `.env`, build output hoặc dữ
liệu cá nhân.

## 9. Tiêu chí nghiệm thu và báo cáo

- [ ] Đủ 10 khu vực đúng thứ tự, route và active menu hoạt động.
- [ ] Đúng shared layout, responsive và convention.
- [ ] Đủ loading/empty/error/success/disabled state.
- [ ] Form có validation; bảng có tìm kiếm/lọc/phân trang phù hợp.
- [ ] Workflow liên kết đúng giữa Lead, Customer, Test Drive, Quote, Contract,
      Payment, Delivery, VIN Hold và VIN 360.
- [ ] Không giả lập kết quả giao dịch, quyền hoặc trạng thái Backend.
- [ ] Không cộng khoản thu hộ/chi hộ vào doanh thu.
- [ ] Type-check, lint, test và build dùng script thực tế đạt hoặc đã ghi rõ
      lỗi tồn tại.

Sau mỗi phần, báo cáo:

1. Chức năng hoàn thành.
2. File tạo và file sửa.
3. API thật đã tích hợp; phần còn dùng mock.
4. Permission và trạng thái đã áp dụng.
5. Lệnh kiểm tra và kết quả.
6. Câu hỏi/rủi ro cần nhóm hoặc Backend xác nhận.

## 10. Prompt khởi động cho AI Agent

```text
Đọc frontend/Sale-staff.md, frontend/README.md và
frontend/FRONTEND_TEAM_CONVENTION.md trước khi làm.

Tôi phụ trách SV06 – FE 1 Sales trong staff-portal.
Trước tiên chỉ khảo sát source, Git, routes, layout, shared packages,
features/sales và API contract. Hãy báo cáo page/route/API đã có, phần thiếu,
file dự kiến tạo/sửa, component tái sử dụng và câu hỏi cần Backend xác nhận.
Không code trước khi tôi xác nhận kế hoạch.

Sau khi được xác nhận, triển khai theo thứ tự workflow trong tài liệu:
Dashboard → Leads → Khách hàng → Lái thử → Báo giá → Hợp đồng →
Đặt cọc & TT → Bàn giao xe → VIN Hold → VIN 360.
Giữ nguyên kiến trúc nhóm, không bịa API/DTO/enum/quyền/trạng thái,
không sửa Service/Parts/Backend, không giả lập giao dịch thành công.
Sau mỗi phần báo cáo file, API/mock, quyền, kiểm thử và lỗi còn tồn tại.
```
