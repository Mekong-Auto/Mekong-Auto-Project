# HƯỚNG DẪN TRIỂN KHAI FRONTEND SALES STAFF – MEKONG AUTO 3S

> **Phụ trách:** SV06 – FE 1 (Sales & CRM)  
> **Ứng dụng:** `frontend/apps/staff-portal`  
> **Công nghệ:** React, TypeScript, Vite (xác nhận trong source trước khi thay đổi)  
> **File hướng dẫn:** `sale-staff.md`

## 1. Mục tiêu và phạm vi

Xây dựng khu vực Sales Staff hỗ trợ quy trình từ tiếp nhận khách tiềm năng đến tư vấn, lái thử, báo giá, ký hợp đồng, đặt cọc/thanh toán, giữ VIN và bàn giao xe.

Sidebar phải có đúng 10 mục:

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

Đây là 10 khu vực giao diện, không có nghĩa Backend phải có đúng 10 service/API.

SV06 chỉ làm frontend Sales trong Staff Portal và lớp tích hợp được giao. Không xây lại Vehicle Inventory, Workshop, Parts, Warranty/Recall, Finance/Accounting, Identity, Admin Portal, Customer Portal, Mobile App. Được đọc dữ liệu các module khác qua API được công bố; không được sửa nghiệp vụ thuộc module khác.

Quy mô dữ liệu dự án dùng khi kiểm thử tích hợp (nếu nhóm xác nhận): 1 đại lý, 3 dòng xe, 12 phiên bản, 300 VIN, 1.000 Leads, 200 hợp đồng, 3.000 lệnh sửa chữa, 6.000 mã phụ tùng và 1 chiến dịch Recall cho 50 VIN. Không tự tạo toàn bộ dữ liệu này ở frontend.

## 2. Quy định bắt buộc trước khi code

### 2.1. Khảo sát

Trước khi sửa file, AI phải:

1. Đọc README gốc, README frontend và `FRONTEND_TEAM_CONVENTION.md`.
2. Kiểm tra cấu trúc `frontend/apps/staff-portal`.
3. Đọc `package.json`, lockfile, Vite/TypeScript config và scripts.
4. Đọc `App.tsx`, `main.tsx`, `staff-routes.tsx`, `sales-routes.tsx`, layout, sidebar và header.
5. Kiểm tra các page, component, hooks, services, schemas, types, mocks đang có.
6. Kiểm tra `packages/ui`, `packages/auth`, `packages/api-client`, `packages/types`, `packages/validation`, `packages/config`.
7. Đọc API contract/OpenAPI/Swagger và xác định endpoint/DTO thực tế.
8. Chạy `git status`, kiểm tra branch và thay đổi chưa commit.
9. Lập danh sách file dự kiến tạo/sửa và rủi ro trước khi triển khai.

Nếu source khác tài liệu, ưu tiên source và convention hiện hành; không ép dự án chuyển sang kiến trúc mẫu.

### 2.2. Phạm vi file

Có thể chủ động làm trong phạm vi Sales sau khi khảo sát:
- `frontend/apps/staff-portal/src/pages/sales/`
- `frontend/apps/staff-portal/src/features/sales/`
- `frontend/apps/staff-portal/src/routes/sales-routes.tsx` (phối hợp người tích hợp).

Phải trao đổi trước khi sửa:
- `App.tsx`, `main.tsx`, `staff-routes.tsx`.
- `StaffLayout.tsx`, `StaffHeader.tsx`, `StaffSidebar.tsx`.
- Dashboard tổng, global styles/theme.
- Bất kỳ file nào trong `frontend/packages/*`.
- package.json, lockfile, Vite/TypeScript/ESLint config.

Không sửa `pages/service`, `features/service`, `service-routes.tsx`, `pages/parts`, `features/parts`, `parts-routes.tsx`, portal khác, Backend, SQL, Docker hoặc API Gateway.

Không tạo file/thư mục trùng; không tự đổi tên file chuẩn. Các page Contracts, Payments, Delivery nếu chưa có phải đối chiếu SRS và phân công trước khi thêm. Không ghi đè thay đổi hiện có.

### 2.3. Git

- Làm trên branch SV06 được nhóm thống nhất, ví dụ `feature/sv06-staff`.
- Trước khi làm: `git status`, `git branch --show-current`, đồng bộ theo quy trình nhóm.
- Không tự xử lý rebase/merge conflict khi chưa rõ; báo người tích hợp.
- Không dùng `git reset --hard`, `git clean -fd`, force push.
- Không `git add .` nếu workspace có thay đổi của người khác; chỉ stage file SV06.
- Không commit/push khi chưa được yêu cầu.

## 3. Thiết kế và trải nghiệm

Phong cách **Modern Automotive Enterprise Dashboard**:
- Sidebar navy đậm, nhận diện Mekong Auto 3S.
- Nền trắng/xanh xám nhạt, điểm nhấn xanh dương.
- Card viền mảnh, bo góc vừa, shadow nhẹ; không lạm dụng gradient.
- Typography rõ ràng, icon thống nhất theo thư viện sẵn có.
- Bảng có tìm kiếm/lọc/sắp xếp/phân trang phù hợp.
- Form có label, validate, lỗi cạnh trường nhập.
- Responsive desktop/laptop/tablet.
- Dùng chung StaffLayout, Header, Sidebar, Breadcrumb; mỗi trang có bố cục riêng theo nghiệp vụ, không sao chép y hệt.

Mọi trang phải có loading, empty, error, success feedback và disabled state phù hợp. Thao tác quan trọng cần confirm. Không tạo nút trang trí. Mock phải gắn nhãn **DỮ LIỆU DEMO**, không giả vờ đã ghi nhận giao dịch thật.

## 4. Đặc tả 10 trang

### 4.1. Dashboard

**Mục tiêu:** Tổng quan kết quả và việc cần làm.

**Giao diện:** lời chào/ngày làm việc; KPI Leads phụ trách, lịch lái thử hôm nay, báo giá chờ phản hồi, hợp đồng đang xử lý; biểu đồ pipeline; việc cần làm; hoạt động gần đây; cảnh báo VIN Hold sắp hết hạn và lịch bàn giao.

**Chức năng:** lọc thời gian; nhấn KPI mở trang tương ứng; nhấn hoạt động mở đúng hồ sơ; cập nhật việc cần làm theo quyền.

**Quy tắc:** KPI và danh sách dùng cùng nguồn dữ liệu; không cộng phí thu hộ/chi hộ vào doanh thu; không hiển thị số demo như dữ liệu thật.

### 4.2. Leads – Khách hàng tiềm năng

**Giao diện:** KPI Lead mới/đang tư vấn/cần liên hệ/đã chuyển đổi; bảng mã Lead, tên, liên hệ được phép xem, nguồn, xe quan tâm, nhân viên, lần tương tác, trạng thái; lọc nguồn, trạng thái, dòng xe, nhân viên, thời gian; drawer chi tiết với nhu cầu và lịch sử tư vấn.

**Chức năng:** tạo/xem/sửa Lead theo quyền; tìm kiếm; ghi nhận gọi điện/email/gặp trực tiếp; cập nhật pipeline; tạo lịch lái thử/báo giá; chuyển đổi Lead thành Customer.

**Quy tắc:** kiểm tra trùng số điện thoại/email nếu API hỗ trợ; giữ liên kết Lead ID–Customer ID và lịch sử tương tác; không tạo Customer trùng cho cùng người ngoài quy trình.

### 4.3. Khách hàng – Customer CRM

**Mục tiêu:** Quản lý hồ sơ khách hàng đã xác định và quan hệ dài hạn. Khác Leads: Leads tập trung chuyển đổi; Customer tập trung hồ sơ, lịch sử, hợp đồng và chăm sóc.

**Giao diện:** danh sách Customer có phân khúc, trạng thái, nguồn, nhân viên phụ trách, lần tương tác gần nhất; trang Customer 360 gồm hồ sơ, nhu cầu, lịch sử tương tác, Lead nguồn, lái thử, báo giá, hợp đồng, thanh toán, xe/VIN liên quan và ghi chú.

**Chức năng:** xem/sửa thông tin được phép; gọi điện/ghi nhận tương tác; xem lịch sử; mở báo giá, hợp đồng và VIN liên quan; tạo lịch chăm sóc.

**Quy tắc:** Customer ID khác VIN; một khách có thể có nhiều Lead/Quote/Contract/VIN. Không lộ giấy tờ, hồ sơ vay hoặc dữ liệu nhạy cảm ngoài quyền. Không xóa khách đã có giao dịch; dùng quy trình khóa/ẩn/gộp do Backend quy định.

### 4.4. Lái thử – Test Drive

**Giao diện:** lịch ngày/tuần và danh sách; bộ lọc ngày, trạng thái, mẫu xe, nhân viên; form khách/Lead, xe/phiên bản, thời gian, địa điểm, nhân viên, ghi chú; chi tiết lịch.

**Chức năng:** tạo/đổi/hủy lịch theo quyền; xác nhận tham gia; ghi nhận hoàn thành, khách quan tâm, cần tư vấn tiếp hoặc không tham dự; tạo tương tác, báo giá hoặc nhiệm vụ tiếp theo.

**Quy tắc:** bắt buộc khách/Lead, xe và thời gian; cảnh báo trùng lịch nếu API hỗ trợ; không tự khẳng định xe sẵn sàng khi chưa đọc Vehicle Service.

### 4.5. Báo giá – Quotations

**Giao diện:** danh sách Quote No., khách, dòng xe/phiên bản, ngày tạo, hiệu lực, tổng tiền, trạng thái; wizard gồm chọn khách → chọn xe/phiên bản/màu → phụ kiện/bảo hiểm → khuyến mãi/giảm giá → phí đăng ký dự kiến → bảng tổng hợp.

**Chức năng:** tạo/lưu nháp/xem/nhân bản/gửi/in nếu API hỗ trợ; kiểm tra hiệu lực và điều kiện khuyến mãi; tạo hợp đồng từ báo giá.

**Công thức tham khảo:** giá cấu hình = giá xe + phụ kiện + bảo hiểm + khoản cộng hợp lệ; giá sau ưu đãi = giá cấu hình − giảm giá được phép; phí trước bạ = giá tính phí × tỷ lệ áp dụng; tổng dự kiến = giá sau ưu đãi + các khoản phí được liệt kê.

**Quy tắc:** công thức, tỷ lệ, giá tính phí và làm tròn phải theo cấu hình/nghiệp vụ được xác nhận; không hard-code phí bất biến; không tự duyệt giảm giá vượt hạn mức; Quote không đồng nghĩa giữ xe/hợp đồng.

### 4.6. Hợp đồng – Contracts

**Giao diện:** bảng mã hợp đồng, khách, Quote nguồn, xe/phiên bản, VIN (nếu đã phân bổ), giá trị, ngày, trạng thái; chi tiết theo tab Tổng quan, Khách hàng, Xe/VIN, Điều khoản, Thanh toán, Hồ sơ vay, Lịch sử.

**Chức năng:** tạo hợp đồng nháp từ Quote; xem chi tiết; theo dõi ký; in/xem bản hợp đồng nếu API hỗ trợ.

**Quy tắc:** liên kết Customer ID và Quote ID; chỉ gắn VIN khi phân bổ/giữ xe hợp lệ; không tự đánh dấu đã ký; không sửa/xóa hợp đồng đã phát sinh giao dịch; mọi điều chỉnh phải theo quy trình và audit log.

### 4.7. Đặt cọc & TT – Deposits & Payments

**Giao diện:** KPI chờ thanh toán/chờ xác nhận/đã xác nhận/cần đối soát; bảng mã giao dịch, hợp đồng, khách, loại khoản thu, số tiền, phương thức, ngày, trạng thái, mã tham chiếu; chi tiết giá trị hợp đồng, tổng đã xác nhận, còn phải thu, lịch thanh toán.

**Chức năng:** xem lịch thanh toán; gửi thông tin khách đã chuyển; tải/xem chứng từ nếu có; theo dõi xác nhận từ Finance/Kế toán; xem lịch sử và đối soát.

**Quy tắc:** Sales không mặc nhiên xác nhận tiền đã vào tài khoản. Phân biệt khách khai đã chuyển, chờ xác minh, đã xác nhận, thất bại/hoàn tiền. Chỉ Backend/Finance hoặc role có thẩm quyền xác nhận. Không sửa/xóa giao dịch đã phát sinh hoặc thực hiện hoàn tiền thật từ UI Sales. Không tính khoản chưa xác nhận vào tiền đã thu.

**Thu hộ–chi hộ:** phí đăng ký (trước bạ, biển số, dịch vụ...) phải là nhóm khoản riêng; tách số dự kiến, đã thu, đã chi hộ, chứng từ và số còn phải quyết toán. Không cộng vào doanh thu bán xe.

### 4.8. Bàn giao xe – Vehicle Delivery / PDI

**Giao diện:** danh sách hợp đồng/khách/VIN/mẫu xe/ngày hẹn/trạng thái thanh toán/PDI/bàn giao; chi tiết tiến trình kiểm tra hợp đồng → điều kiện thanh toán → VIN → PDI → giấy tờ/phụ kiện → hẹn khách → biên bản bàn giao.

**Checklist PDI gợi ý:** ngoại thất, nội thất, khoang máy, lốp, đèn/điện, phụ kiện, giấy tờ, nhiên liệu/sạc nếu phù hợp, vệ sinh, ảnh minh chứng.

**Chức năng:** xem xe chờ bàn giao; xem hợp đồng/VIN; theo dõi PDI; ghi nhận lỗi và yêu cầu xử lý; tạo lịch hẹn; xem biên bản và kết quả bàn giao.

**Quy tắc:** không tự tạo VIN/đổi trạng thái kho; không hoàn tất PDI khi thiếu mục bắt buộc; không xác nhận bàn giao thật nếu chưa có xác nhận hợp lệ; chỉ mở bước bàn giao khi Backend xác nhận đủ điều kiện.

### 4.9. VIN Hold – Yêu cầu giữ xe theo VIN

**Mục tiêu:** yêu cầu giữ một chiếc xe cụ thể cho giao dịch; không phải công cụ chỉnh sửa kho.

**Giao diện:** KPI chờ duyệt/đang giữ/sắp hết hạn/đã hết hạn/đã giải phóng; bảng Hold ID, VIN, dòng xe/phiên bản/màu, khách, Quote/Contract liên quan, người yêu cầu, thời điểm, hạn giữ, trạng thái; form tìm VIN từ Vehicle Service, chọn khách, lý do và thời hạn đề nghị; chi tiết lịch sử tạo/duyệt/từ chối/giải phóng.

**Luồng:** (1) tìm VIN; (2) đọc trạng thái từ Vehicle Service; (3) nếu không đủ điều kiện thì hiển thị lý do; (4) chọn khách và Quote/Contract nếu quy trình yêu cầu; (5) nhập lý do/hạn đề nghị; (6) gửi yêu cầu; (7) Backend kiểm tra quyền, trạng thái và xung đột đồng thời; (8) hiển thị kết quả; (9) VIN 360 đọc trạng thái mới; (10) khi bán/hết hạn/giải phóng, Backend cập nhật lịch sử.

**Trạng thái tham khảo:** Draft, Pending, Held, Rejected, Expired, Released, Converted. Chỉ dùng enum chính thức từ API.

**Quy tắc bắt buộc:** Frontend không tự đổi AVAILABLE → RESERVED. Backend phải giữ VIN nguyên tử; một VIN không thể bị giữ/bán hai lần. Khi xung đột (ví dụ HTTP 409 theo contract), báo xe vừa đổi trạng thái và tải lại. Không tự duyệt/gia hạn/giải phóng khi không có quyền. Mọi thao tác cần người thực hiện, thời gian, lý do và audit.

### 4.10. VIN 360 – Hồ sơ vòng đời xe

**Mục tiêu:** tra cứu toàn bộ thông tin một xe qua VIN; đây là trang tổng hợp chỉ đọc, không phải màn hình quản lý kho.

**Giao diện:** ô tìm VIN; thẻ tổng quan VIN, dòng xe, phiên bản, màu, đại lý, trạng thái kho/giữ/bán; timeline nhập xe → sẵn sàng bán → VIN Hold → hợp đồng → giao xe → sau bán; tab Tổng quan, Cấu hình, Tồn/Giữ/Bán, Hợp đồng/Khách hàng, PDI/Bàn giao, Bảo dưỡng/Sửa chữa, Bảo hành/Recall, Lịch sử thay đổi (theo quyền).

**Chức năng:** tìm VIN chính xác; đọc dữ liệu từ Vehicle và các module sở hữu; hiển thị trạng thái và mốc thời gian; điều hướng sang VIN Hold, Contract, Delivery; làm mới dữ liệu.

**Quy tắc:** VIN là định danh xe, không phải Customer ID/Contract ID. VIN 360 chỉ đọc; không sửa cấu hình, tồn kho, trạng thái hoặc lịch sử. Nếu service chưa tích hợp, hiển thị “Chưa có dữ liệu/kết nối”, không tự bịa. Ẩn dữ liệu khách nhạy cảm ngoài quyền.

## 5. Luồng nghiệp vụ tổng thể

```mermaid
flowchart TD
    A[Dashboard] --> B[Leads]
    B --> C[Chuyển đổi Lead]
    C --> D[Khách hàng / Customer CRM]
    D --> E[Lái thử]
    E --> F[Báo giá]
    F --> G{Khách đồng ý?}
    G -- Chưa --> D
    G -- Rồi --> H[VIN Hold]
    H --> I{Giữ VIN hợp lệ?}
    I -- Không --> H
    I -- Có --> J[Hợp đồng]
    J --> K[Đặt cọc & Thanh toán]
    K --> L{Đủ điều kiện bàn giao?}
    L -- Chưa --> K
    L -- Rồi --> M[Bàn giao xe / PDI]
    M --> N[VIN 360 cập nhật timeline]
```

Sơ đồ là luồng tham khảo. Thứ tự VIN Hold và Contract phải theo SRS/API chính thức (có thể giữ VIN trước hợp đồng hoặc từ hợp đồng). Không ép luồng nếu quy trình nhóm chốt khác.

### 5.1. Quan hệ dữ liệu

| Đối tượng | Liên kết |
|---|---|
| Lead | Customer ID sau chuyển đổi; giữ nguồn và lịch sử |
| Customer | Nhiều Lead, Test Drive, Quote, Contract và VIN |
| Test Drive | Customer/Lead, mẫu xe, nhân viên |
| Quote | Customer/Lead, phiên bản xe, khuyến mãi |
| VIN Hold | VIN, Customer, Quote/Contract, nhân viên |
| Contract | Customer, Quote, VIN khi phân bổ hợp lệ |
| Deposit/Payment | Contract, Customer, Finance transaction |
| Delivery | Contract, VIN, PDI, Customer |
| VIN 360 | VIN và các sự kiện vòng đời |

ID minh họa: `leadId`, `customerId`, `testDriveId`, `quoteId`, `contractId`, `paymentId`, `holdId`, `vin`. Tên field thực tế phải theo DTO/API contract.

### 5.2. Điều hướng liên trang

- Lead → Customer sau chuyển đổi; tạo Test Drive/Quote từ Lead.
- Customer → lịch lái thử, Quote, Contract, Payment và VIN liên quan.
- Test Drive → Customer/Lead và tạo Quote.
- Quote → Contract; chuyển VIN Hold nếu cần giữ xe cụ thể.
- VIN Hold → VIN 360 và Customer/Quote/Contract liên quan.
- Contract → lịch thanh toán, giao dịch, VIN và Delivery.
- Payment → hợp đồng gốc và Customer.
- Delivery → VIN 360, Contract và Customer.
- VIN 360 → VIN Hold, Contract, Delivery (chỉ điều hướng, không sửa dữ liệu nguồn).

Dùng ID ổn định trên route hoặc state chuẩn. Không truyền dữ liệu nhạy cảm trong query string.

## 6. Phân quyền và kiểm soát

Backend là nơi kiểm tra quyền cuối cùng. Ẩn/disable nút ở frontend chỉ cải thiện UX, không phải bảo mật.

Role tham khảo (phải khớp Identity Service): `SALES_STAFF`, `SALES_MANAGER`, `ACCOUNTANT`/Finance, `ADMIN`.

| Nghiệp vụ | Sales Staff | Sales Manager | Accountant/Finance | Admin |
|---|---|---|---|---|
| Quản lý Lead được giao | Có | Theo phạm vi | Không mặc định | Theo quyền cấp |
| Customer profile | Theo phạm vi | Theo phạm vi | Phần cần thiết | Theo quyền cấp |
| Dữ liệu nhạy cảm | Không mặc định | Không mặc định | Phần cần thiết | Không mặc định |
| Lịch lái thử/Quote | Có | Có | Không mặc định | Theo quyền cấp |
| Duyệt giảm giá vượt hạn mức | Không | Theo hạn mức | Không | Không mặc định |
| Tạo hợp đồng nháp | Có | Có | Không | Không mặc định |
| Sửa/xóa hợp đồng đã phát sinh | Không | Theo quy trình riêng | Không mặc định | Không mặc định |
| Ghi thông tin khách đã chuyển tiền | Có thể gửi yêu cầu | Theo quyền | Có | Theo quyền |
| Xác nhận tiền đã nhận | Không mặc định | Không mặc định | Có | Không mặc định |
| Phê duyệt khoản vay | Không | Không | Theo Finance/bank workflow | Không mặc định |
| Tạo yêu cầu VIN Hold | Có | Có | Không | Theo quyền |
| Duyệt/giải phóng VIN Hold | Theo quyền cụ thể | Theo quyền cụ thể | Không | Không mặc định |
| Sửa tồn kho/VIN | Không | Không | Không | Thuộc Vehicle Service |
| Bàn giao xe | Gửi yêu cầu/theo quyền | Theo quyền | Xác nhận phần tiền theo quyền | Không mặc định |

Admin không mặc nhiên được duyệt chiết khấu, xác nhận tiền, sửa giao dịch đã phát sinh hoặc xem toàn bộ dữ liệu khách. Quyền phải được cấp tường minh và có audit. Không tự tạo role/permission nếu chưa có matrix chính thức.

## 7. Tích hợp module và API

| Dữ liệu | Nguồn sở hữu | Sales UI |
|---|---|---|
| Lead, Quote, Contract, Hold request (nếu thuộc Sales) | Sales Service | Tạo/xem/cập nhật theo API |
| Customer profile | Customer/CRM hoặc Sales domain theo kiến trúc thực tế | Đọc/sửa phần được phép |
| Dòng xe, phiên bản, màu, VIN, tồn kho | Vehicle Service | Tra cứu; không chỉnh tồn |
| Thanh toán, xác nhận, đối soát | Finance Service | Gửi thông tin/xem trạng thái |
| PDI, sửa chữa, lịch sử xưởng | Workshop Service | Đọc dữ liệu cần thiết |
| User/role/permission | Identity Service | Dùng auth hiện có |

Sơ đồ tham khảo:

```mermaid
flowchart LR
    UI[Sales Staff React UI] --> GW[API Gateway]
    GW --> ID[Identity Service]
    GW --> S[Sales Service]
    GW --> V[Vehicle Service]
    GW --> F[Finance Service]
    GW --> W[Workshop Service]
    GW --> P[Parts Service]
```

Quy tắc:
- Frontend chỉ gọi API Gateway; không truy cập SQL Server.
- Base URL lấy từ config/env hiện có. Gateway từng được dự kiến ở `localhost:8080`, nhưng phải xác nhận lại.
- Không hard-code endpoint chưa xác nhận; không tự bịa DTO/enum.
- Dùng API client chung nếu repo đã có; service theo domain; xử lý loading/error thống nhất.
- 401/403 theo auth hiện có; 404 báo không tìm thấy; 409 ở VIN Hold báo xung đột và tải lại.
- Không tự retry lệnh tạo giao dịch/giữ VIN nếu API không hỗ trợ idempotency.
- Khi API chưa có, dùng mock tách riêng, cùng type phù hợp, gắn nhãn DEMO và liệt kê API còn thiếu.
- Không dùng localStorage làm nguồn dữ liệu VIN/payment chính thức.

## 8. Cấu trúc code và routing

Ưu tiên cấu trúc chính thức của repo, không ép tạo kiến trúc mới. Cấu trúc đã được mô tả:

```text
frontend/apps/staff-portal/src/
├── routes/
│   ├── staff-routes.tsx
│   ├── sales-routes.tsx
│   ├── service-routes.tsx
│   └── parts-routes.tsx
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

Các trang Contract, Payments, Delivery có thể chưa có trong scaffold. Chỉ thêm khi SRS/phân công xác nhận thuộc SV06; tuân thủ convention hiện hành và không đổi tên file có sẵn.

Trách nhiệm:
- Page: ghép component, điều phối dữ liệu.
- Component: trình bày và tương tác UI.
- Hook: query/mutation/state theo thư viện dự án.
- Service: gọi API qua API client.
- Schema: validate form.
- Types: DTO/type theo contract.
- Mocks: dữ liệu demo.
- Tests: kiểm thử logic, form, luồng.

Route minh họa (phải đối chiếu router thực tế):

```text
/staff/sales/dashboard
/staff/sales/leads
/staff/sales/customers
/staff/sales/test-drives
/staff/sales/quotes
/staff/sales/contracts
/staff/sales/payments
/staff/sales/deliveries
/staff/sales/vin-hold
/staff/sales/vin-360
```

Route detail có thể dùng `/customers/:customerId`, `/contracts/:contractId`, `/vin-360/:vin`. Route cần guard theo auth hiện có; Sidebar phải active đúng; refresh route không lỗi. Không sửa route tổng nếu chưa phối hợp người tích hợp.

## 9. Tiến trình phát triển và quy định nghiệm thu

### Giai đoạn 0 – Khảo sát và chốt nghiệp vụ
- Kiểm tra branch/Git status/source/convention.
- Liệt kê page, component, route hiện có.
- Đối chiếu 10 menu với SRS và phân công.
- Liệt kê API đã có/chưa có, module sở hữu.
- Chốt permission và trạng thái chưa rõ.

**Đầu ra:** báo cáo source, file dự kiến sửa/tạo, câu hỏi cần Backend xác nhận. Chưa code trước khi xác định phạm vi.

### Giai đoạn 1 – Layout và routing
- Sidebar đủ 10 mục.
- Dùng StaffLayout/Header chung.
- Breadcrumb, active menu, route guard.
- Page skeleton cho các trang đã xác nhận.

**Nghiệm thu:** chuyển trang/refresh route được; không lỗi Service/Parts.

### Giai đoạn 2 – UI từng trang
Ưu tiên: Dashboard → Leads → Khách hàng → Lái thử → Báo giá → VIN Hold → VIN 360 → Hợp đồng → Đặt cọc & TT → Bàn giao xe.

Mỗi trang phải có tiêu đề, mô tả, bố cục riêng, nội dung nghiệp vụ, form/bảng, trạng thái UI và responsive.

### Giai đoạn 3 – Tương tác demo
- Tìm kiếm/lọc/phân trang thật trên mock.
- Form validate.
- Chuyển trạng thái theo state machine.
- Điều hướng giữa hồ sơ.
- Tính báo giá minh bạch.
- Demo xung đột VIN Hold.
- Payment demo không được giả xác nhận tiền thật.

### Giai đoạn 4 – Tích hợp API
Theo thứ tự: Auth/permission → Lead/Customer → Test Drive → Vehicle lookup → Quote/Contract → VIN Hold → Payment/Finance → Delivery/PDI. Mỗi bước cần contract, mapping DTO, loading/error, quyền và test.

### Giai đoạn 5 – Kiểm thử xuyên trang
Luồng demo:
1. Tạo Lead và ghi nhận tư vấn.
2. Chuyển Lead thành Customer.
3. Đặt lịch lái thử và ghi nhận kết quả.
4. Tạo báo giá.
5. Gửi yêu cầu VIN Hold.
6. Kiểm tra tình huống VIN bị người khác giữ trước.
7. Tạo hợp đồng theo quy trình được duyệt.
8. Ghi nhận đặt cọc/thanh toán.
9. Chỉ khi đủ điều kiện mới làm PDI/bàn giao.
10. Mở VIN 360 kiểm tra timeline.

Phải kiểm tra hai request đồng thời không thể giữ/bán cùng VIN. Backend đảm bảo tính nguyên tử; frontend hiển thị đúng kết quả xung đột.

### Giai đoạn 6 – Hoàn thiện
- Chạy type-check/lint/test/build bằng scripts thực tế.
- Kiểm tra đủ 10 route, quyền, form, nút, responsive.
- Cập nhật README/ghi chú tích hợp.
- Báo cáo hoàn thành, mock, API còn thiếu, lỗi tồn tại.

## 10. Quy định AI làm việc trong VS Code

AI phải:
1. Giải thích bằng tiếng Việt.
2. Đọc tài liệu này và convention trước khi code.
3. Khảo sát source trước khi sửa.
4. Không bịa API, DTO, enum, role, trạng thái, giá/phí.
5. Không tự ý tạo/xóa cấu trúc.
6. Không sửa FE2/FE3 hoặc Backend.
7. Không sửa shared/config nếu chưa được phép.
8. Không thêm thư viện/đổi version nếu chưa duyệt.
9. Không để nút vô tác dụng.
10. Không tuyên bố test/build thành công nếu chưa chạy.
11. Nêu file tạo/sửa và cách kiểm tra sau mỗi tác vụ.
12. Nếu nghiệp vụ chưa rõ, hỏi câu cụ thể và dừng ở phần bị ảnh hưởng.

### Mẫu báo cáo trước khi code

```text
1. Yêu cầu đã hiểu:
2. Source liên quan:
3. File dự kiến tạo:
4. File dự kiến sửa:
5. Component/service/package tái sử dụng:
6. API đã xác nhận:
7. API/nghiệp vụ còn thiếu:
8. Ảnh hưởng thành viên khác:
9. Kế hoạch:
10. Nội dung cần xác nhận:
```

### Mẫu báo cáo sau khi code

```text
1. Chức năng hoàn thành:
2. File đã tạo:
3. File đã sửa:
4. API thật đã tích hợp:
5. Phần đang dùng mock:
6. Quyền đã áp dụng:
7. Lệnh kiểm tra:
8. Kết quả type-check/lint/test/build:
9. Lỗi còn tồn tại:
10. Bước tiếp theo:
```

## 11. Checklist nghiệm thu

### Giao diện
- [ ] Sidebar đủ 10 mục đúng thứ tự.
- [ ] Active menu, breadcrumb, route đồng bộ.
- [ ] Layout chung nhất quán, từng trang có bố cục riêng.
- [ ] Responsive desktop/laptop/tablet.
- [ ] Loading, empty, error, success, disabled state đầy đủ.

### Chức năng
- [ ] Dashboard điều hướng đúng dữ liệu.
- [ ] Leads tạo/tìm/lọc/cập nhật/chuyển đổi theo quyền.
- [ ] Customer CRM xem hồ sơ và lịch sử liên kết.
- [ ] Test Drive tạo/đổi/hủy/ghi nhận kết quả.
- [ ] Quote tính toán rõ từng khoản.
- [ ] Contract liên kết Customer, Quote, VIN hợp lệ.
- [ ] Deposits & TT phân biệt yêu cầu thanh toán và tiền đã xác nhận.
- [ ] Delivery kiểm tra điều kiện và PDI.
- [ ] VIN Hold hiển thị trạng thái và xử lý xung đột.
- [ ] VIN 360 tra cứu timeline, chỉ đọc.

### Nghiệp vụ/bảo mật
- [ ] Không trùng hồ sơ ngoài quy trình.
- [ ] Không giữ/bán trùng VIN.
- [ ] Không xác nhận tiền/phê duyệt vay/duyệt chiết khấu trái quyền.
- [ ] Không sửa/xóa hợp đồng hoặc giao dịch đã phát sinh trái quy trình.
- [ ] Không tự sửa tồn kho/VIN.
- [ ] Không lộ dữ liệu khách hàng nhạy cảm.
- [ ] Phí thu hộ/chi hộ không tính vào doanh thu.
- [ ] Không bàn giao khi điều kiện/PDI chưa đạt.

### Kỹ thuật
- [ ] Type-check/lint/test/build được kiểm tra và báo cáo.
- [ ] Không có API giả được trình bày như API thật.
- [ ] Frontend không truy cập SQL trực tiếp.
- [ ] Không ảnh hưởng module Service/Parts.
- [ ] Không ghi đè công việc thành viên khác.

## 12. Prompt khởi động cho AI Agent

> Bạn là Senior Frontend Engineer hỗ trợ tôi triển khai SV06 – Frontend Sales Staff của Mekong Auto 3S. Hãy đọc toàn bộ `sale-staff.md` và `FRONTEND_TEAM_CONVENTION.md`, khảo sát source thực tế trong `frontend/apps/staff-portal`, package.json, routes, layouts, shared packages, API client và Git status.
>
> Sidebar cần đúng 10 mục: Dashboard, Leads, Khách hàng, Lái thử, Báo giá, Hợp đồng, Đặt cọc & TT, Bàn giao xe, VIN Hold, VIN 360. Hãy xây dựng đầy đủ giao diện, chức năng, luồng dữ liệu và liên kết theo tài liệu.
>
> Chưa sửa code ngay. Trước tiên báo cáo cấu trúc source, component có thể tái sử dụng, route hiện có, API đã xác nhận, file dự kiến tạo/sửa, rủi ro ảnh hưởng thành viên khác và kế hoạch từng giai đoạn. Chờ tôi đồng ý.
>
> Chỉ làm trong phạm vi SV06. Không sửa Backend, SQL, Docker, Service/Parts hoặc portal khác. Không sửa shared/config/route tổng nếu chưa được phép. Không bịa API, DTO, enum, trạng thái, quyền hoặc công thức. API chưa có thì dùng mock tách riêng, gắn nhãn DEMO và báo rõ.
>
> Sales không tự xác nhận tiền đã nhận, phê duyệt khoản vay, duyệt giảm giá vượt hạn mức, sửa/xóa giao dịch đã phát sinh trái quy trình, sửa tồn kho/VIN hoặc xem dữ liệu nhạy cảm vượt quyền. VIN Hold phải xử lý xung đột đồng thời ở Backend; VIN 360 là màn hình tra cứu chỉ đọc.
>
> Triển khai từng giai đoạn, giải thích bằng tiếng Việt, nêu chính xác file tạo/sửa và chạy kiểm tra bằng scripts thực tế. Không tuyên bố thành công nếu chưa kiểm chứng.

## 13. Ghi chú cuối

Tài liệu này là hướng dẫn frontend SV06, không thay thế SRS, API contract, permission matrix hoặc phân công chính thức. Khi có khác biệt, ưu tiên tài liệu chính thức và yêu cầu Backend/giảng viên đã xác nhận.

**Nguyên tắc cốt lõi:** Sales Staff điều phối công việc bán hàng và hiển thị dữ liệu liên module; mỗi service vẫn là nguồn dữ liệu có thẩm quyền của nghiệp vụ mình. Frontend không tự xác nhận giao dịch hoặc trạng thái mà Backend/module sở hữu chưa xác nhận.
