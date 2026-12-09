# MEKONG AUTO 3S — ĐẶC TẢ NGHIỆP VỤ SALES STAFF PORTAL

**Phiên bản:** 1.0
**Phân hệ:** Sales & CRM
**Ứng dụng:** `frontend/apps/staff-portal`
**Vai trò phụ trách:** Nhân viên tư vấn bán hàng, Trưởng phòng kinh doanh
**Tài liệu tham chiếu:** Sales Service, Vehicle Service, Finance Service và dữ liệu VIN 360

---

## 1. Mục đích tài liệu

Tài liệu này quy định phạm vi giao diện và luồng nghiệp vụ dành cho nhân viên kinh doanh trong Staff Portal. Nội dung được xây dựng dựa trên hệ thống Mekong Auto 3S hiện có và API Sales Service đã triển khai.

Mục tiêu:

- Quản lý toàn bộ hành trình khách hàng từ Lead đến bàn giao xe.
- Theo dõi hồ sơ khách hàng, nhu cầu, lịch lái thử, báo giá và hợp đồng.
- Kết nối dữ liệu xe theo số khung VIN.
- Đảm bảo nhân viên chỉ thực hiện thao tác được phân quyền.
- Hiển thị rõ trạng thái hệ thống, không diễn giải trạng thái giả hoặc thao tác thành công khi Backend chưa xác nhận.

Tài liệu không yêu cầu tạo ứng dụng riêng, viết lại Staff Portal hoặc thay đổi backend, database, phân quyền shared hoặc API công khai.

---

## 2. Bối cảnh kinh doanh

Mekong Auto là đại lý ô tô 3S tại Đồng Nai, quản lý:

- Khoảng 80 nhân viên.
- Khoảng 80 xe bán mỗi tháng.
- Xưởng 25 khoang.
- Khoảng 1.200 lượt xe vào xưởng mỗi tháng.
- Kho phụ tùng khoảng 6.000 mã.

Hệ thống cần thay Excel và các phần mềm rời rạc bằng quy trình thống nhất, trong đó VIN là mã định danh trung tâm để liên kết bán xe, hợp đồng, bàn giao, bảo dưỡng, bảo hành và triệu hồi.

---

## 3. Phạm vi Sales Staff

### 3.1. Người dùng

| Vai trò | Trách nhiệm chính |
|---|---|
| `CAR_SALES_STAFF` | Quản lý Lead, khách hàng, lái thử, báo giá, VIN Hold, hợp đồng, hồ sơ vay, thu chi hộ và bàn giao |
| `SALES_MANAGER` | Giám sát, phân công Lead, duyệt/từ chối báo giá, xử lý ngoại lệ theo quyền |
| `GENERAL_MANAGER` | Theo dõi, xem dữ liệu Sales và báo cáo |
| `FINANCE_CASHIER` | Xác nhận giao dịch tiền trong backend; Sales không thay vai trò này |

`SYSTEM_ADMIN` không được xem là vai trò nghiệp vụ Sales. Không cho phép tài khoản hệ thống tự sửa số liệu bán hàng hoặc dòng tiền.

### 3.2. Quy tắc chung

- Nhân viên Sales chỉ xem và thao tác dữ liệu thuộc phạm vi quyền của mình.
- Một Lead có thể có nhiều lần tương tác.
- Lead và Customer là hai thực thể khác nhau; `CreateLeadRequest` yêu cầu `customerId` đã tồn tại.
- API tạo Lead hiện yêu cầu `customerId` có sẵn; chưa thấy endpoint chuyển đổi Lead thành Customer riêng. Luồng nhập mới cần tạo/đối chiếu Customer trước rồi mới tạo Lead, hoặc chờ Backend xác nhận thay đổi.
- Báo giá không đồng nghĩa hợp đồng.
- VIN Hold không đồng nghĩa VIN đã bán.
- Đặt cọc chưa được xác nhận không được hiển thị là tiền đã thu.
- Hợp đồng chỉ được tạo từ báo giá hợp lệ và Reservation hợp lệ.
- Hồ sơ vay là luồng tùy chọn; không tạo với hợp đồng thanh toán tiền mặt.
- Thu hộ – chi hộ đăng ký xe không tính vào doanh thu bán xe.
- PDI và bàn giao xe chỉ hoàn tất khi Backend xác nhận điều kiện đủ.
- VIN 360 chỉ là màn hình tổng hợp; không cho phép chỉnh dữ liệu Service, Parts hoặc Vehicle.

---

## 4. Luồng nghiệp vụ chuẩn

```mermaid
flowchart TD
    A[Tiếp nhận thông tin khách] --> B[Đối chiếu hoặc tạo Customer]
    B --> C[Tạo Lead gắn customerId]
    C --> D[Phân công và chăm sóc]
    D --> E{Có nhu cầu tiếp tục?}
    E -- Không --> F[Đánh dấu Lost]
    E -- Có --> G{Có lái thử?}
    G -- Có --> H[Đặt lịch và ghi nhận kết quả]
    G -- Không --> I[Lập báo giá]
    H --> I
    I --> J[Khách xem và phản hồi]
    J --> K{Khách đồng ý?}
    K -- Không --> D
    K -- Có --> L[Kiểm tra VIN khả dụng]
    L --> M[Tạo VIN Reservation]
    M --> N[Tạo hợp đồng theo điều kiện Backend]
    N --> O{Thanh toán trả góp?}
    O -- Có --> P[Theo dõi hồ sơ vay]
    O -- Không --> Q[Theo dõi thanh toán]
    P --> Q
    Q --> R{Có đăng ký xe hộ?}
    R -- Có --> S[Theo dõi hồ sơ thu chi hộ]
    R -- Không --> T[Chuẩn bị bàn giao]
    S --> T
    T --> U[Kiểm tra thanh toán và PDI]
    U --> V[Hoàn tất bàn giao]
    V --> W[Cập nhật VIN 360 nếu có API tích hợp]
```

Luồng lái thử, hồ sơ vay và dịch vụ đăng ký hộ là luồng tùy chọn. API hiện yêu cầu Customer tồn tại trước khi tạo Lead; đây là thứ tự kỹ thuật của contract hiện tại, dù giao diện có thể bắt đầu từ thao tác “tiếp nhận Lead”. Thứ tự hợp đồng/đặt cọc phải xác nhận với Backend/Business owner; không được suy diễn ở frontend.

---

## 5. Điều hướng Sales trong Staff Portal

### 5.1. Quy tắc mục tiêu

- Sales là một phân hệ của Staff Portal, dùng sidebar, header và `StaffLayout` chung.
- Theo Phương án A, nhóm Kinh doanh có Khách tiềm năng, Hồ sơ khách hàng và Lịch lái thử. Hồ sơ khách hàng dành cho `CAR_SALES_STAFF` và `SALES_MANAGER`; Báo cáo của tôi ở nhóm Quản lý và chỉ dành cho `CAR_SALES_STAFF`.
- Sidebar là navigation dùng chung. Hồ sơ khách hàng chỉ thêm vào nhóm Kinh doanh cho hai vai trò Sales được yêu cầu; Báo cáo của tôi chỉ thêm vào nhóm Quản lý cho `CAR_SALES_STAFF`. Không đổi menu Service/Parts hoặc quyền báo cáo 3S.

### 5.2. Trạng thái source tại thời điểm rà soát

- `app/nav.ts` hiện khai báo năm mục trong nhóm Kinh doanh: Khách tiềm năng (`/staff/sales/leads`), Hồ sơ khách hàng (`/staff/sales/customers`), Lịch lái thử (`/staff/sales/test-drives`), Báo giá (`/staff/sales/quotes`) và Giữ VIN (`/staff/sales/vin-holds`).
- Nhóm Quản lý có Hàng chờ duyệt (`/staff/sales/approvals`), Báo cáo của tôi (`/staff/sales/reports`, chỉ `CAR_SALES_STAFF`) và Báo cáo 3S (`/staff/reports`, yêu cầu `REPORT_VIEW`).
- Router master đã ghép `salesRoutes`; Sales route module đăng ký `/staff/sales/leads`, `/staff/sales/customers`, `/staff/sales/customers/:customerId` và `/staff/sales/reports`.
- Hồ sơ khách hàng dùng Customer API; mục và route chỉ dành cho `CAR_SALES_STAFF` và `SALES_MANAGER`.
- Báo cáo của tôi trong nhóm Quản lý đi tới báo cáo riêng của nhân viên Sales, không phải báo cáo 3S. Menu Test Drive/Báo giá/Giữ VIN/Duyệt báo giá vẫn chưa có route tương ứng được ghép vào router master. Không coi các URL đó là page đang hoạt động.

### 5.3. Route đã đăng ký và route dự kiến

| Route | Trạng thái source |
|---|---|
| `/staff/sales/leads` | Đã đăng ký; yêu cầu `LEAD_VIEW` cho dữ liệu thật; demo cho phép thử tạo/sửa/đánh dấu Lost trong state phiên, không ghi Backend |
| `/staff/sales/customers` | Đã đăng ký; danh sách hồ sơ khách hàng, tìm kiếm/phân trang qua Customer API; chỉ `CAR_SALES_STAFF` và `SALES_MANAGER` |
| `/staff/sales/customers/:customerId` | Đã đăng ký; trang chi tiết hồ sơ khách hàng; chỉ `CAR_SALES_STAFF` và `SALES_MANAGER` |
| `/staff/sales/reports` | Đã đăng ký; chỉ `CAR_SALES_STAFF` xem dữ liệu thật; tổng hợp Lead được giao cho nhân viên đó; phiên demo chỉ xem dữ liệu minh họa |
| `/staff/reports` | Báo cáo 3S toàn chi nhánh; yêu cầu `REPORT_VIEW`, không cấp quyền này cho `CAR_SALES_STAFF` |
| `/staff/sales/test-drives` | Có menu/page source, nhưng chưa đăng ký trong router master |
| `/staff/sales/quotes` | Có menu/page source, nhưng chưa đăng ký trong router master |
| `/staff/sales/vin-holds` | Có menu/page source, nhưng chưa đăng ký trong router master |
| `/staff/sales/approvals` | Có menu/page source, nhưng chưa đăng ký trong router master |
| Customer create/update, Dashboard Sales, hợp đồng, thanh toán, hồ sơ vay, đăng ký hộ, bàn giao, VIN 360 | Route cần xác minh/tạo khi page, API, permission và owner đã thống nhất |

Không đổi tên route hiện hành chỉ để đồng nhất với tài liệu. Mọi route mới cần có page thật, guard/permission đúng và được ghép trong Sales route module; chỉ sau đó mới bật menu hoặc liên kết phù hợp.

---

## 6. Dashboard Sales

### 6.1. Mục tiêu

Dashboard cung cấp bức tranh nhanh về công việc và hiệu quả bán hàng trong khoảng thời gian được chọn.

### 6.2. KPI

- Lead mới.
- Lead đang được phụ trách.
- Lead quá hạn follow-up.
- Lịch lái thử sắp diễn ra.
- Báo giá đang chờ phản hồi hoặc duyệt.
- VIN Reservation sắp hết hạn.
- Hợp đồng đang xử lý.
- Khoản thanh toán cần theo dõi.
- Hồ sơ vay đang thẩm định.
- Lịch bàn giao sắp tới.
- Doanh số xe và tỷ lệ chuyển đổi theo định nghĩa Backend.

### 6.3. Dữ liệu và quy tắc

- Doanh thu và doanh số lấy từ API; không cộng giao dịch hoặc báo giá ở frontend.
- Phí trước bạ, phí đăng ký, bảo hiểm và thu hộ – chi hộ không tính vào doanh thu bán xe.
- Biểu đồ theo nhân viên phải tuân thủ quyền truy cập.
- Card chỉ điều hướng đến danh sách đã lọc khi danh sách tương ứng có route và API.
- Mục chưa được Backend cung cấp phải hiển thị `Chưa có dữ liệu tích hợp`, không dùng số 0 giả.

### 6.4. API hiện có

- `GET /api/v1/sales/analytics/staff-conversion`
- `GET /api/v1/sales/analytics/lead-classification`

Hai endpoint có trong source nhưng `sales.features.analytics-enabled` mặc định tắt. Chỉ hiển thị dữ liệu khi Backend bật feature, auth/permission hợp lệ và endpoint trả dữ liệu; các widget còn lại chỉ kết nối khi có API tương ứng.

---

## 7. Lead – Khách hàng tiềm năng

### 7.1. Trạng thái

Backend hỗ trợ các trạng thái:

- `NEW`
- `CONTACTED`
- `TEST_DRIVEN`
- `NEGOTIATING`
- `WON`
- `LOST`

Frontend không tự thêm hoặc tự dịch sang trạng thái không có trong API.

### 7.2. Bộ lọc và bảng Kanban

- Từ khóa `q` hiện tìm theo tên hoặc số điện thoại Customer liên kết; chưa tìm theo mã Lead.
- Trạng thái được biểu diễn thành các cột; bộ lọc nâng cao có thể lọc một trạng thái cụ thể bằng `status`.
- Nhân viên phụ trách (Manager/role được phép lọc; với Staff, Backend tự giới hạn theo owner và không gửi `assignedSalesStaffId`).
- Nguồn Lead và mức ưu tiên.
- Follow-up quá hạn.
- `customerId`.
- Phân trang `page`/`pageSize`; sort hỗ trợ `createdAt`, `nextFollowUpDate` hoặc `aiScore`.
- API hiện chưa có filter theo dòng xe/phiên bản hoặc khoảng ngày tạo/ngày liên hệ.

Giao diện Khách tiềm năng là bàn làm việc Sales, có tìm kiếm ở đầu trang và bốn KPI: tổng Lead, Lead cần chăm sóc (hôm nay hoặc quá hạn), khách HOT và Lead đang thương lượng. Danh sách mặc định ưu tiên lịch chăm sóc gần nhất. Hồ sơ Lead đang chọn đặt các thao tác Gọi điện, Đặt lịch, Lái thử và Báo giá ở đầu panel; timeline hoạt động nằm bên dưới.

Kanban có bốn nhóm:

- `NEW` — Mới.
- `CONTACTED` — Đang chăm sóc.
- `TEST_DRIVEN` và `NEGOTIATING` — Đang cân nhắc.
- `WON` và `LOST` — Kết quả.

Thẻ vẫn hiển thị đúng trạng thái backend, mã Lead, khách hàng, nguồn, dòng xe quan tâm, ngân sách, mã nhân viên phụ trách và lịch follow-up có ngày giờ. `WON` được hiển thị là `Thành công` và chỉ được ghi nhận sau khi hợp đồng hợp lệ đã ký cùng khoản đặt cọc được xác nhận; đây là kết quả Sales, không đồng nghĩa với chuyển đổi Customer. `LOST` hiển thị là `Không tiềm năng`. Các thẻ được chọn để xem hồ sơ, lịch hẹn/báo giá liên quan và nhật ký hoạt động ở khung bên cạnh; nếu màn hình hẹp, bảng có thể cuộn ngang.

Trang hỗ trợ tìm kiếm, lọc trạng thái/nguồn/mức ưu tiên/quá hạn/chăm sóc hôm nay, sắp xếp và phân trang. Bộ lọc hôm nay được áp dụng trên toàn bộ Lead đã tải, theo múi giờ máy người dùng; KPI tổng hợp theo bộ lọc hiện tại. Kanban không hiển thị KPI chuyển đổi riêng. Không dùng kéo-thả để đổi trạng thái.

### 7.3. Tạo Lead

Request tạo Lead:

- Bắt buộc: `contactFullName`, `contactPhone`, `contactEmail`, `contactAddress`, `interestedModelId`, `source`.
- Tuỳ chọn: `budgetMin`, `budgetMax`, `priority`.
- `assignedSalesStaffId` chỉ gửi theo luồng Manager; Staff không được gửi field này vì Backend tự gán owner.

Staff Portal gửi `POST /api/v1/sales/leads` để tạo Lead độc lập. Tạo Lead không tạo hoặc liên kết hồ sơ Customer; trường `customerId` không được chấp nhận trong request tạo.

Contract hiện tại khai báo:

- `source`: `WEB_PORTAL`, `SHOWROOM_DIRECT`, `HOTLINE`, `FACEBOOK`, `EVENT`, `SHOWROOM`, `WEBSITE`, `PHONE`, `REFERRAL`, `OTHER`.
- `priority`: `LOW`, `NORMAL`, `HIGH`, `URGENT`.
- `temperature`/AI classification: `HOT`, `WARM`, `COLD`.

### 7.4. Chức năng

- Trang Kanban hỗ trợ xem/chọn Lead; xem thông tin nhu cầu, mở hồ sơ Customer, sửa mã dòng xe/nguồn/ưu tiên/ngân sách/lịch chăm sóc bằng `PATCH /api/v1/sales/leads/{leadId}`.
- Nhân viên `CAR_SALES_STAFF` có thể tạo Lead; Sales Manager có thể tạo và phân công Lead qua danh mục nhân viên từ `GET /api/v1/sales/leads/assignees`.
- Có thể đánh dấu `LOST` bằng `PATCH /api/v1/sales/leads/{leadId}/status`; giao diện yêu cầu lý do trước khi gửi.
- Có thể chuyển từng bước `NEW` → `CONTACTED` → `TEST_DRIVEN` → `NEGOTIATING` qua status API. Chỉ chọn `TEST_DRIVEN` sau khi khách hoàn tất lái thử; không thể đánh dấu `WON` thủ công.
- Panel hồ sơ có thao tác gọi điện, đặt lịch chăm sóc, lái thử và tạo báo giá. Đặt lịch chăm sóc mở form hoạt động `FOLLOW_UP`, yêu cầu ngày giờ và gắn với nhân viên đang đăng nhập; có thể dùng khi Lead còn đang hoạt động. API lưu thời điểm follow-up nhưng chưa có dịch vụ nhắc việc tự động. Nút `Ghi hoạt động` cho phép ghi cuộc gọi, ghi chú hoặc tương tác khác vào timeline.
- Báo giá nháp (`POST/GET /api/v1/sales/quotations`) và lịch lái thử (`POST/GET /api/v1/sales/test-drives`) có thể tạo cho Lead đang hoạt động mà chưa cần chuyển thành Customer; Lead `WON` hoặc `LOST` bị chặn. Lịch lái thử yêu cầu VIN và URL ảnh GPLX; hiện chưa có API tải ảnh hoặc nhận địa điểm. Báo giá yêu cầu mã phiên bản và giá, trong khi danh mục phiên bản chưa có API cho Staff Portal.
- Chuyển Lead thành Customer là thao tác riêng, không đổi trạng thái Sales của Lead. Giao diện gọi `GET /api/v1/sales/leads/{leadId}/customer-matches` để tìm hồ sơ theo số điện thoại và email đã chuẩn hóa. Nếu có kết quả, nhân viên chọn Customer cần liên kết; nếu không có kết quả, nhân viên xác nhận tạo hồ sơ mới bằng `POST /api/v1/sales/leads/{leadId}/convert-to-customer` với `{ "createNew": true }`. Khi liên kết hồ sơ có sẵn, request dùng `{ "customerId": "...", "createNew": false }`. Backend kiểm tra lại lựa chọn trước khi lưu `customerId`, `customerConvertedAt` và `customerConvertedBy`; không khớp tên đơn thuần để xác định trùng lặp. Nếu hồ sơ trùng khớp nằm ngoài quyền xem của nhân viên, hệ thống chặn tạo Customer mới và yêu cầu quản lý xử lý để tránh trùng lặp.
- `assignedSalesStaffId` trên Lead là nguồn phân công. Màn quản lý Lead, danh sách/hồ sơ Customer dùng chung danh mục `leads/assignees` để hiển thị cùng tên nhân viên; Customer không có trường phân công riêng. Customer tải tiến độ qua Lead được lọc theo `customerId` lưu trong quan hệ, không suy luận liên kết theo tên/số điện thoại; Customer hiển thị Lead được cập nhật gần nhất.
- Form Lead tải danh mục dòng xe đang hoạt động từ `GET /api/v1/vehicles/models` (Vehicle Service, bảng `mekong_vehicle.public.vehicle_models`) và gửi `model_id` làm `interestedModelId`. Giao diện yêu cầu email và địa chỉ khi tạo Lead; địa chỉ chỉ được sao chép vào Customer khi người dùng chuyển đổi Lead tường minh. Nếu Vehicle API chưa sẵn sàng, giao diện dùng ba dòng xe Toyota chuẩn (Corolla Cross, Corolla Altis, Hilux).
- Báo giá cần mã phiên bản; danh mục phiên bản chưa có API cho Staff Portal.

### 7.5. Lead Activity

API:

- `GET /api/v1/sales/leads/{leadId}/activities`
- `POST /api/v1/sales/leads/{leadId}/activities`

Hoạt động hiển thị theo timeline, gồm loại, thời gian, nội dung và kết quả. `LeadActivityResponse` chỉ trả `createdBy` dạng user ID; muốn hiện tên nhân viên cần API tra cứu thông tin nhân sự.

Staff Portal tải toàn bộ trang hoạt động của Lead đang chọn (100 bản ghi mỗi trang API). Khi ghi hoạt động thành công, trang làm mới timeline, danh sách và KPI từ API. Timeline thể hiện cuộc gọi, ghi chú, tư vấn và lịch chăm sóc; lịch lái thử và báo giá liên quan được hiển thị trong các mục riêng cùng hồ sơ Lead. Trong chế độ demo, thao tác tạo/sửa/đánh dấu Lost chỉ tồn tại trong phiên hiện tại; không gửi thay đổi nghiệp vụ lên Backend.

Backend cho phép `CAR_SALES_STAFF` và `SALES_MANAGER` tạo hoạt động; `GENERAL_MANAGER` chỉ xem. Giao diện ẩn thao tác ghi nhận với vai trò chỉ đọc.

---

## 8. Customer CRM

### 8.1. Thông tin khách hàng

- Customer ID.
- Họ tên.
- Số điện thoại.
- Email.
- Địa chỉ.
- Giấy tờ định danh với điều kiện quyền xem.
- Phương thức liên hệ ưu tiên.
- Đồng ý tiếp thị.
- Nhân viên phụ trách nếu có thể suy ra từ Lead/hợp đồng liên quan; `CustomerResponse` hiện không có trường assigned staff riêng.

### 8.2. Giao diện chi tiết

Sử dụng tab hoặc section:

- Tổng quan.
- Hoạt động.
- Lái thử.
- Báo giá.
- Hợp đồng.
- Xe liên quan.
- VIN 360.

Không đặt toàn bộ thông tin lịch sử trong một form dài.

### 8.3. API

- `POST /api/v1/sales/customers`
- `GET /api/v1/sales/customers`
- `GET /api/v1/sales/customers/{customerId}`
- `PATCH /api/v1/sales/customers/{customerId}`

`POST` yêu cầu `fullName` và `phone`; danh sách nhận `page`, `pageSize`, `q` và `sort` (`createdAt` hoặc `fullName`). Customer API không có field nhân viên phụ trách trong request/response hiện tại.

Không xóa Customer đã phát sinh giao dịch. Không hiển thị giấy tờ đầy đủ cho role không có quyền.

Lưu ý bảo mật: `CustomerResponse` hiện có `identityNumber`, và controller chưa thể hiện cơ chế che field theo permission riêng. Không coi việc ẩn field trên UI là bảo vệ API; cần Backend owner xác nhận hoặc bổ sung field-level authorization trước khi hiển thị giấy tờ cho Staff.

---

## 9. Lái thử

### 9.1. Chức năng

- Xem lịch lái thử theo ngày, tuần và dạng bảng.
- Tạo lịch lái thử.
- Đổi lịch hoặc hủy.
- Ghi trạng thái hoàn thành.
- Ghi feedback sau lái thử.
- Kiểm tra trùng lịch theo VIN và nhân viên.

### 9.2. Thông tin lịch

- `leadId` liên kết Lead.
- `vin` xe lái thử.
- `appointmentDate`.
- `licenseImageUrl` hợp lệ theo yêu cầu API hiện tại.
- Thời lượng do Backend quy định.
- Trạng thái.
- Feedback.

Contract `CreateTestDriveRequest` hiện yêu cầu Lead ID, VIN, ngày giờ hẹn và URL ảnh giấy phép lái xe; không gửi `customerId` thay cho `leadId`.

### 9.3. Trạng thái

- `SCHEDULED`
- `COMPLETED`
- `CANCELLED`

Frontend không đổi trạng thái bằng thao tác local. Chỉ dùng response hoặc dữ liệu refresh từ API.

### 9.4. API

- `POST /api/v1/sales/test-drives`
- `GET /api/v1/sales/test-drives`
- `GET /api/v1/sales/test-drives/{id}`
- `PATCH /api/v1/sales/test-drives/{id}`
- `PATCH /api/v1/sales/test-drives/{id}/status`
- `PATCH /api/v1/sales/test-drives/{id}/feedback`

---

## 10. Báo giá

### 10.1. Mục tiêu

Báo giá thể hiện rõ giá xe, phụ kiện, bảo hiểm, giảm giá, phí đăng ký ước tính và tổng chi phí dự kiến.

### 10.2. Dữ liệu cấu hình

- `leadId`; customer được suy ra từ Lead trong API. `CreateQuotationRequest` hiện không nhận `customerId` riêng.
- Dòng xe, variant và màu từ nguồn Vehicle Catalog.
- Giá xe.
- Phụ kiện.
- Bảo hiểm.
- Chiết khấu.
- Phí đăng ký ước tính.
- Ngày hiệu lực báo giá.

Frontend không được hard-code giá niêm yết, công thức phí, tỷ lệ khuyến mãi hoặc hạn mức chiết khấu.
Quotation API hiện nhận `leadId`, `variantId`, `basePrice`, `discountAmount`, `accessoriesAmount`, `registrationFeeEstimated`, `insuranceEstimated` và `validUntil`; không thấy itemized accessory/insurance catalog fields trong DTO hiện tại. Xác nhận nguồn giá/variant với Vehicle owner trước khi dựng form.

### 10.3. Tính năng

- Tạo bản nháp.
- Xem trước.
- Sửa các trường trong trạng thái cho phép.
- Gửi xem xét.
- Gửi duyệt nếu discount vượt hạn mức.
- Từ chối hoặc duyệt do Sales Manager.
- Tạo hợp đồng sau khi báo giá được duyệt và VIN Reservation đủ điều kiện.

Sales API hiện không có endpoint clone báo giá; không hiển thị thao tác này như chức năng backend.

### 10.4. Trạng thái

- `DRAFT`
- `PENDING`
- `APPROVED`
- `REJECTED`

### 10.5. Request tạo

```json
{
  "leadId": "uuid",
  "variantId": 1,
  "basePrice": "100000000.00",
  "discountAmount": "0.00",
  "accessoriesAmount": "0.00",
  "registrationFeeEstimated": "0.00",
  "insuranceEstimated": "0.00",
  "validUntil": "2026-12-31T17:00:00+07:00"
}
```

Tất cả số tiền dùng chuỗi hoặc `BigDecimal` theo contract backend. Không dùng số thập phân JavaScript làm nguồn tính toán nghiệp vụ.

### 10.6. API

- `POST /api/v1/sales/quotations`
- `GET /api/v1/sales/quotations`
- `GET /api/v1/sales/quotations/{id}`
- `PATCH /api/v1/sales/quotations/{id}`
- `POST /api/v1/sales/quotations/{id}/submit`
- `POST /api/v1/sales/quotations/{id}/approve`
- `POST /api/v1/sales/quotations/{id}/reject`

Mã approval của Manager chỉ được thực hiện qua role `SALES_MANAGER`.

---

## 11. VIN Hold – Giữ xe

### 11.1. Mục tiêu

Giữ một VIN cụ thể trong thời gian cho phép, chống cùng một lúc nhiều người giữ hoặc bán trùng VIN.

### 11.2. Loại giữ

- `PRE_ORDER_INCOMING`: xe hãng đang về.
- `STOCK_HOLD`: xe có trong tồn kho.

Xe đang về không được hiển thị là xe sẵn sàng bàn giao.

### 11.3. Trạng thái

- `PENDING_DEPOSIT`
- `LOCKED`
- `EXPIRED`
- `CANCELLED`
- `CONVERTED_CONTRACT`

### 11.4. Request tạo

```json
{
  "leadId": "uuid",
  "quotationId": "uuid",
  "vin": "RL4BZ3CDX99900101",
  "holdType": "STOCK_HOLD"
}
```

VIN phải là chuỗi 17 ký tự hợp lệ.

### 11.5. Chức năng

- Tìm VIN từ Vehicle Service.
- Kiểm tra trạng thái VIN.
- Tạo Reservation.
- Gia hạn nếu được quyền và API cho phép.
- Hủy.
- Xác nhận đặt cọc.
- Chuyển sang hợp đồng.

### 11.6. API

- `GET /api/v1/sales/vin-reservations`
- `POST /api/v1/sales/vin-reservations`
- `GET /api/v1/sales/vin-reservations/{id}`
- `POST /api/v1/sales/vin-reservations/{id}/extend`
- `POST /api/v1/sales/vin-reservations/{id}/cancel`
- `POST /api/v1/sales/vin-reservations/{id}/confirm-deposit`

Frontend phải xử lý HTTP `409` khi VIN không còn khả dụng, không tự retry tạo giữ khi chưa có idempotency và không hiển thị “Đã giữ VIN” chỉ sau thao tác người dùng.

---

## 12. Hợp đồng mua bán

### 12.1. Điều kiện

Hợp đồng chỉ được tạo từ:

- Báo giá có trạng thái hợp lệ.
- VIN Reservation còn hiệu lực hoặc đã khóa.
- Customer và Lead đã được xác nhận theo API.

### 12.2. Request tạo

```json
{
  "reservationId": "uuid",
  "paymentMethodExpected": "BANK_TRANSFER"
}
```

Giá trị phương thức thanh toán hỗ trợ từ backend:

- `CASH`
- `BANK_TRANSFER`
- `FINANCING`
- `OTHER`

### 12.3. Thông tin hiển thị

- Mã hợp đồng.
- Khách hàng.
- Lead liên quan.
- VIN.
- Dòng xe, variant và màu.
- Giá trị hợp đồng.
- Số tiền đã xác nhận.
- Số còn phải thanh toán.
- Nhân viên phụ trách.
- Ngày tạo.
- Ngày ký nếu Backend cung cấp.
- Trạng thái.

### 12.4. Trạng thái

- `DRAFT`
- `DEPOSITED`
- `DISBURSED`
- `FULLY_PAID`
- `CANCELLED`

Không tự diễn giải `DISBURSED` là “đã giải ngân” trừ khi contract backend và Finance xác nhận cùng ý nghĩa.

### 12.5. API

- `POST /api/v1/sales/contracts`
- `GET /api/v1/sales/contracts`
- `GET /api/v1/sales/contracts/{id}`
- `PATCH /api/v1/sales/contracts/{id}`

Frontend không tự sinh số hợp đồng, không đánh dấu đã ký, không sửa hoặc xóa hợp đồng đã phát sinh giao dịch.

---

## 13. Đặt cọc và thanh toán

### 13.1. Mục tiêu

Theo dõi yêu cầu thu, chứng từ chuyển tiền và giao dịch đã được Finance xác nhận.

### 13.2. Bố cục

- Tóm tắt giá trị hợp đồng.
- Tổng đã xác nhận.
- Số còn lại.
- Timeline giao dịch chỉ hiển thị nếu Finance/API cung cấp dữ liệu giao dịch.
- Sales Service hiện có endpoint xác nhận tiền nhưng chưa thấy API list payment transaction riêng; không tự dựng lịch sử từ số tổng.

### 13.3. Phân biệt trạng thái

- Khách nói đã chuyển tiền: chưa phải giao dịch xác nhận.
- Sales gửi thông tin/chứng từ: yêu cầu hoặc bản ghi chờ xử lý.
- Finance xác nhận: giao dịch thực nhận.
- Chỉ tính khoản tiền đã được Finance xác nhận theo response Backend.
- Không tự thêm trạng thái `CONFIRMED`, `PENDING` hoặc `VOIDED` nếu endpoint/DTO tích hợp không trả các trạng thái này.

### 13.4. Quyền

- `FINANCE_CASHIER` là role duy nhất xác nhận tiền.
- Sales Staff không xác nhận tiền thực nhận.
- Sales Manager không xác nhận tiền nếu Backend quy định role hiện tại.
- Không cho void hoặc hoàn tiền nếu không có API và permission.

### 13.5. API

- `POST /api/v1/sales/vin-reservations/{reservationId}/confirm-deposit`
- `POST /api/v1/sales/contracts/{contractId}/confirm-payment`

Hai endpoint yêu cầu role `FINANCE_CASHIER` và feature flag `sales.features.finance-confirmations-enabled` (mặc định tắt). Không tạo màn hình xác nhận cho Sales Staff.

---

## 14. Hồ sơ trả góp

### 14.1. Điều kiện hiển thị

Chỉ hiển thị hồ sơ vay cho hợp đồng có `paymentMethodExpected = FINANCING`.

### 14.2. Thông tin

- Khách hàng.
- Hợp đồng.
- Ngân hàng.
- Mã hồ sơ ngân hàng.
- Số tiền vay đề nghị.
- Lãi suất.
- Kỳ hạn vay.
- Giấy bảo lãnh nếu Backend cung cấp URL an toàn.
- Ghi chú.
- Trạng thái.

### 14.3. Trạng thái cần lấy đúng từ API

Frontend không tự suy diễn tên trạng thái từ nghiệp vụ ngân hàng. Chỉ render enum Backend trả về.

### 14.4. API

- `GET /api/v1/sales/bank-loan-dossiers`
- `GET /api/v1/sales/bank-loan-dossiers/{dossierId}`
- `GET /api/v1/sales/contracts/{contractId}/bank-loan-dossier`
- `POST /api/v1/sales/contracts/{contractId}/bank-loan-dossier`
- `PATCH /api/v1/sales/contracts/{contractId}/bank-loan-dossier`
- `PATCH /api/v1/sales/contracts/{contractId}/bank-loan-dossier/status`

Các endpoint hồ sơ vay đã có trong source nhưng feature flag `sales.features.bank-loan-dossiers-enabled` mặc định tắt. Chỉ kết nối thật sau khi Backend owner xác nhận flag/dependency của môi trường. Không tự kết luận giải ngân thành công khi API chưa cập nhật trạng thái.

---

## 15. Thu hộ – chi hộ đăng ký xe

### 15.1. Nguyên tắc

Đây là khoản đại lý thu hoặc chi thay cho khách để thực hiện thủ tục đăng ký xe.

- Không cộng vào doanh thu bán xe.
- Phân biệt số tiền ước tính và số tiền thực thu/chi.
- Không hiển thị số thực thu nếu không có giao dịch xác nhận.
- Không cho Sales xác nhận chi hộ hoặc hoàn tiền.

### 15.2. Trường dữ liệu

- Hợp đồng liên quan.
- VIN.
- Khách hàng.
- Lệ phí trước bạ ước tính.
- Phí biển số ước tính.
- Phí đăng kiểm ước tính.
- Phí dịch vụ.
- Nhân viên phụ trách.
- Ghi chú.
- Trạng thái hồ sơ.
- Mã hồ sơ đăng ký nếu Backend cấp.

### 15.3. API

- `GET /api/v1/sales/registration-expenses`
- `GET /api/v1/sales/registration-expenses/{id}`
- `GET /api/v1/sales/contracts/{contractId}/registration-expense`
- `POST /api/v1/sales/contracts/{contractId}/registration-expense`
- `PATCH /api/v1/sales/contracts/{contractId}/registration-expense`
- `PATCH /api/v1/sales/contracts/{contractId}/registration-expense/status`

Phần thu/chi thực tế và đối soát chỉ hiển thị trường Backend trả về; không tự tạo.

---

## 16. Bàn giao xe và PDI

### 16.1. Điều kiện bàn giao

Chỉ cho phép hoàn tất khi Backend xác nhận:

- Hợp đồng ở trạng thái đủ điều kiện thanh toán.
- Số tiền đã xác nhận đủ theo contract.
- VIN trùng hợp đồng.
- PDI đạt.
- Checklist bắt buộc hoàn thành.
- Dữ liệu chữ ký hợp lệ nếu có.

Frontend không tự xác nhận PDI hoặc thanh toán.

### 16.2. Thông tin

- Contract.
- VIN.
- Khách hàng.
- Nhân viên Sales.
- `handoverDate`.
- `odometerReading`.
- `checklistResult`.
- `customerSignatureUrl`.
- Trạng thái.

Contract hiện yêu cầu đủ bốn trường này để tạo handover. Khi hoàn tất, Backend kiểm tra hợp đồng đã thanh toán đủ, reservation còn hợp lệ, checklist/signature hợp lệ và PDI từ Vehicle Service ở trạng thái `PASSED`; nếu Vehicle Service không khả dụng, thao tác bị từ chối.

### 16.3. Trạng thái

- `DRAFT`
- `COMPLETED`

### 16.4. API

- `GET /api/v1/sales/vehicle-handovers`
- `GET /api/v1/sales/vehicle-handovers/{handoverId}`
- `POST /api/v1/sales/contracts/{contractId}/vehicle-handover`
- `PATCH /api/v1/sales/vehicle-handovers/{handoverId}`
- `POST /api/v1/sales/vehicle-handovers/{handoverId}/complete`

Không thay đổi tồn kho hoặc VIN từ frontend.

---

## 17. VIN 360

### 17.1. Mục tiêu

Tạo hồ sơ tổng hợp vòng đời một xe theo VIN.

### 17.2. Phần dữ liệu

- Thông tin VIN và số máy.
- Dòng xe, phiên bản, màu.
- Trạng thái kho.
- Lịch sử giữ xe.
- Hợp đồng và ngày bán.
- Chủ xe.
- Ngày bàn giao và PDI.
- Lịch sử bảo dưỡng.
- Claim bảo hành.
- Triệu hồi.
- Phụ tùng liên quan.

### 17.3. Quy tắc

- Chỉ hiển thị dữ liệu từ API được phân quyền.
- Không chỉnh dữ liệu Vehicle, Service, Parts hoặc Warranty.
- Khi nguồn chưa tích hợp, hiển thị `Chưa có dữ liệu tích hợp`.
- Không tạo timeline giả bằng dữ liệu demo.

---

## 18. Thiết kế giao diện

### 18.1. Nguyên tắc

- Tái sử dụng `StaffLayout`, `StaffSidebar`, `StaffHeader` và component/design token hiện có; không tạo shell riêng cho Sales.
- Nền sáng, card trắng, đường viền nhẹ.
- Tuân theo màu sắc và kích thước sidebar/header của Staff Portal hiện tại; không tự tạo sidebar thứ hai.
- Màu trạng thái nhất quán.
- Desktop là nền tảng chính; hỗ trợ tablet và mobile cơ bản.
- Không dùng modal lớn cho toàn bộ quy trình.

### 18.2. Bố cục trang

- Dashboard: KPI, pipeline, task và lịch.
- Danh sách: heading, filter, search, bảng, phân trang.
- Chi tiết: header, trạng thái, tab/section.
- Form: chia nhóm rõ ràng; thiếu dữ liệu bắt buộc phải chỉ ra.
- Báo giá: cột cấu hình xe và cột tổng tiền.
- Thanh toán: tóm tắt tiền và timeline.
- Giao dịch vay/đăng ký: section form và timeline riêng.

### 18.3. Trạng thái component

Mỗi trang danh sách hoặc chi tiết cần có:

- Loading state.
- Empty state.
- Error state.
- Retry hoặc refresh.
- Pagination.
- Confirm dialog trước thao tác không thể hoàn tác.
- Disabled state trước khi backend xác nhận hoặc khi thiếu quyền.

---

## 19. Tích hợp API frontend

### 19.1. API Base

Môi trường frontend sử dụng biến:

- `VITE_SALES_API_URL`
- `VITE_VEHICLE_API_URL`
- `VITE_FINANCE_API_URL`
- `VITE_WORKSHOP_API_URL`

Không nối thẳng PostgreSQL hoặc database khác từ browser.

### 19.2. Response contract

Backend trả dữ liệu theo contract có envelope:

```json
{
  "data": {},
  "message": "",
  "meta": {}
}
```

Frontend phải đọc theo contract thực tế của từng endpoint, không tự đoán shape.

### 19.3. Error contract

Lỗi có thông tin:

- `status`
- `code`
- `message`
- `details`
- `timestamp`
- `path`

Giao diện cần ánh xạ:

- `400/422`: dữ liệu không hợp lệ.
- `401`: phiên đăng nhập hết hạn.
- `403`: không có quyền.
- `404`: dữ liệu không tồn tại hoặc ngoài phạm vi Staff.
- `409`: xung đột nghiệp vụ hoặc race condition.
- `503`: tính năng đang bảo trì hoặc service liên kết lỗi.

Không che lỗi bằng thông báo thành công mặc định.

### 19.4. RBAC

Frontend chỉ là lớp trải nghiệm:

- Ẩn thao tác không đủ quyền.
- Backend là lớp phân quyền cuối cùng.
- Không cache kết quả quyền ngoài auth store.
- Nếu backend trả `403/404`, hiển thị theo contract thay vì cố gắng retry.

---

## 20. Dữ liệu demo

Dữ liệu demo phải nằm tách khỏi service/API thật theo convention đang dùng trong Staff Portal. Ví dụ hiện tại: mock chung trong `src/data/mock.ts`; demo riêng của màn Leads trong `src/features/sales/data/demo-leads.ts`. Mọi demo phải được gắn nhãn rõ:

- `DỮ LIỆU DEMO`

Các dữ liệu sau không được hiển thị như dữ liệu thật:

- VIN chưa lấy từ Vehicle Inventory.
- Giá xe hoặc phí chưa lấy từ cấu hình Backend.
- Trạng thái giữ VIN, ký hợp đồng, thanh toán, PDI hoặc bàn giao.
- Timeline Service/Parts/Warranty nếu API chưa có dữ liệu.

---

## 21. Thứ tự triển khai đề xuất

### Giai đoạn 1 – Nền tảng

- Hoàn thiện auth và permission cho màn hình Sales.
- Chuẩn hóa API client, envelope response và error handling.
- Hoàn thiện type và schema cho DTO được backend hỗ trợ.
- Tái sử dụng layout/sidebar/header hiện có.

### Giai đoạn 2 – CRM và tư vấn

- Lead list/detail/create/update.
- Lead activity timeline.
- Customer detail với các tab liên quan.
- Test drive lịch và feedback.
- Dashboard Sales cơ bản.

### Giai đoạn 3 – Chốt giao dịch

- Tạo và submit báo giá.
- Quy trình duyệt/từ chối do Sales Manager.
- VIN lookup và tạo Reservation.
- Tạo hợp đồng.
- Theo dõi đặt cọc.

### Giai đoạn 4 – Tài chính và bàn giao

- Hồ sơ vay.
- Hồ sơ thu chi hộ đăng ký.
- Theo dõi giao dịch thanh toán.
- Vehicle handover và PDI.
- VIN 360.

---

## 22. Tiêu chí nghiệm thu

Một tính năng Sales được xem là hoàn thành khi:

- Có route hợp lệ trong Staff Portal.
- Kết nối đúng API Sales hoặc service liên kết.
- Xử lý loading, empty, error, 400, 401, 403, 404, 409 và 503.
- Không hiển thị trạng thái giả.
- Không cho role không được phép gọi hoặc thực hiện thao tác.
- Cập nhật dữ liệu sau thao tác từ Backend, không chỉ đóng modal.
- Phân biệt số tiền dự kiến, số tiền đã xác nhận và số còn lại.
- Chỉ dùng VIN hợp lệ lấy từ nguồn Vehicle Service.
- Không sửa dữ liệu Service, Parts, Finance, Vehicle hoặc database ngoài scope.
- Có test tối thiểu cho render, validation, error và trạng thái phân quyền.

---

## 23. Các chỗ chưa có API hoặc chưa được xác nhận

Không được triển khai mô phỏng thành chức năng thật khi chưa có contract backend:

- Hồ sơ vay và registration expense có endpoint trong Sales Service source, nhưng feature flag mặc định tắt; xác nhận contract, môi trường và flag với Backend owner trước khi tích hợp thật.
- Chứng từ ký hợp đồng điện tử.
- Hủy hợp đồng.
- CRUD item trong hợp đồng.
- Chức năng ghi chi hộ thực tế hoặc đối soát đăng ký trong Finance.
- Checklist PDI chi tiết nếu Vehicle chưa cung cấp API.
- VIN 360 tổng hợp đa service nếu chưa có endpoint tích hợp.
- AI Lead score thay đổi nếu AI Service chưa cung cấp API được xác nhận.

Các điểm trên phải được ghi rõ trong UI hoặc backlog thay vì tự tạo schema, trạng thái hoặc endpoint.

---

## 24. Hướng dẫn thực hiện phần FE Sales trong repository

Phần này bổ sung cách biến đặc tả nghiệp vụ ở trên thành công việc cụ thể trong source hiện tại. Nội dung các mục trước vẫn được giữ nguyên.

### 24.1. Ranh giới file và trách nhiệm

| Khu vực | Người thực hiện | Quy tắc |
|---|---|---|
| `apps/staff-portal/src/pages/sales/**` | FE Sales | Xây trang Sales và các page composition thuộc Sales |
| `apps/staff-portal/src/features/sales/**` | FE Sales | Chứa component, hook, API service, schema, type và test chỉ dùng cho Sales |
| `apps/staff-portal/src/routes/sales-routes.tsx` | FE Sales | Route module hiện có, đang đăng ký Leads; bổ sung page route vào module này theo permission đã xác minh |
| `apps/staff-portal/src/routes/staff-routes.tsx` | Người tích hợp Staff | Router master hiện đã ghép `salesRoutes`; thay đổi mount thêm route vẫn cần phối hợp owner |
| `apps/staff-portal/src/app/nav.ts` | Người quản lý navigation chung | Menu đang dùng chung cho Staff; thay đổi này chỉ thêm mục báo cáo Sales, không đổi mục Service/Parts |
| `layouts/StaffLayout.tsx`, `StaffHeader.tsx`, `StaffSidebar.tsx` | Chủ sở hữu Staff shell | FE Sales dùng lại; không tạo shell/header/sidebar Sales riêng |
| `apps/staff-portal/src/pages/service/**`, `pages/parts/**` và feature tương ứng | FE Service/Parts | Không sửa, di chuyển hoặc format lại |
| `frontend/packages/**` | Chủ sở hữu package/shared | Không sửa Auth, API client, types hoặc UI package chỉ để làm riêng Sales nếu chưa được duyệt |
| `backend/**`, `Data Mekong-Auto/**` | Backend/DB owner | FE Sales chỉ đọc contract; không sửa code, schema, migration hoặc dữ liệu |

Nếu một tính năng Sales cần thay đổi file dùng chung, FE Sales mô tả thay đổi cần thiết và phối hợp đúng owner. Không đưa thay đổi đó vào cùng một patch với phần page Sales nếu chưa được thống nhất.

### 24.2. Staff shell và header/taskbar

- Header/taskbar dùng chung **chỉ trong Staff Portal**, bao phủ các module Sales, Service và Parts.
- Không áp dụng yêu cầu này sang Customer Portal hoặc Admin Portal.
- Source Staff Portal hiện dùng `StaffLayout`, `StaffHeader` và `StaffSidebar`. Sales phải render trong layout này.
- `SalesLayout`, `SalesSidebar`, `SalesHeader` được nhắc trong một số mô tả giao diện trước đó không phải lý do để tạo thêm các shell riêng; đối chiếu source hiện tại và tái sử dụng Staff shell.
- Nếu Sales cần action riêng như “Tạo Lead”, đặt trong heading/action của trang Sales. Chỉ đưa action lên header chung khi owner Staff shell đồng ý và action có quy tắc permission rõ.

### 24.3. Cách menu, route và page liên kết

Quan hệ giữa các phần:

```text
NAV item trong app/nav.ts
  → URL, ví dụ /staff/sales/leads
  → route Sales được khai báo
  → page tương ứng, ví dụ LeadsPage
  → page nằm trong <Outlet /> của StaffLayout
```

Trạng thái source đã kiểm tra:

- `app/nav.ts` có Hồ sơ khách hàng trong nhóm Kinh doanh; mục chỉ hiển thị cho `CAR_SALES_STAFF` và `SALES_MANAGER` có quyền `LEAD_VIEW`.
- Báo cáo của tôi (`/staff/sales/reports`) nằm trong nhóm Quản lý, giới hạn cho `CAR_SALES_STAFF`.
- Báo cáo 3S (`/staff/reports`) vẫn yêu cầu `REPORT_VIEW`; không cấp quyền này cho Sales Staff.
- Nhóm Kinh doanh có Leads (`/staff/sales/leads`), Hồ sơ khách hàng (`/staff/sales/customers`), Lái thử (`/staff/sales/test-drives`), Báo giá (`/staff/sales/quotes`) và Giữ VIN (`/staff/sales/vin-holds`); Duyệt báo giá vẫn thuộc nhóm Quản lý và yêu cầu `QUOTE_APPROVE`.
- Router master `staff-routes.tsx` đã import `salesRoutes`; `sales-routes.tsx` đăng ký danh sách/chi tiết khách hàng cùng các route Leads và báo cáo.
- Các page Test Drives, Quotes, VIN Holds và Approvals có file trong source, nhưng vẫn dùng dữ liệu/mock local và chưa có route tương ứng được ghép. Các path trong menu không chứng minh rằng route đã hoạt động.
- Báo cáo của tôi dùng GET danh sách Leads, lấy phân bố trạng thái/phân loại và số Lead quá hạn theo API. Sales API giới hạn `CAR_SALES_STAFF` vào Lead được giao cho chính nhân viên; không gọi Sales Analytics, không hiển thị doanh thu/hợp đồng và chưa có lọc ngày.
- Customer list/detail đã nối `GET /api/v1/sales/customers` và `GET /api/v1/sales/customers/{id}`; create/update, Sales Dashboard, Contracts, Payments, Financing, Registration, Delivery và VIN 360 vẫn là route cần triển khai/xác minh.

Quy trình lắp route:

1. FE Sales thêm route vào `sales-routes.tsx`, tham chiếu đúng page và permission đã xác minh.
2. Router master hiện đã ghép `...salesRoutes`; không cần thêm router/app thứ hai.
3. Nếu cấu trúc mount hoặc file router master cần đổi, phối hợp owner Staff trước khi sửa.
4. Chủ sở hữu `app/nav.ts` xác nhận các mục menu và permission tương ứng; hiện menu có một số link chưa có route.
5. Kiểm tra URL trực tiếp và click menu sau khi route được đăng ký; không bật menu cho placeholder.

Không thêm route giả trỏ tới placeholder chỉ để menu không báo lỗi. Nếu page/API chưa sẵn sàng, ghi trạng thái chưa triển khai và thống nhất với người tích hợp trước khi đưa mục đó lên menu.

### 24.4. Cấu trúc kết nối API trong feature Sales

Mỗi page nên theo luồng:

```text
Page
  → hook/query mutation trong features/sales/hooks/
  → hàm HTTP trong features/sales/services/
  → Sales Service tại VITE_SALES_API_URL
```

Ví dụ tổ chức khi bắt đầu làm Lead:

```text
features/sales/
├── services/
│   └── leads.ts
├── hooks/
│   ├── use-leads.ts
│   └── use-sales-report.ts
├── data/
│   └── demo-leads.ts
├── types.ts
```

Đây là ví dụ tổ chức, không bắt buộc tạo toàn bộ file nếu pattern hiện tại khác. Không tạo request trực tiếp trong JSX và không sao chép cùng một endpoint vào nhiều page.

Base URL đã được cấu hình:

- `.env.example` có `VITE_SALES_API_URL=http://localhost:8082`.
- `@mekong/config` cung cấp `env.salesApiUrl`.
- `@mekong/api-client` có `apiEndpoints.sales`.
- Sales feature hiện đã có service/hook riêng để gọi GET danh sách Leads; chưa có client/service hoàn chỉnh cho toàn bộ nghiệp vụ Sales.

API adapter riêng nằm dưới `features/sales/services/`. Trước khi mở rộng sang endpoint khác, kiểm tra pattern về timeout, error và auth; không sửa package dùng chung nếu chưa thống nhất với owner.

### 24.5. Cách triển khai một thao tác API

Lát cắt đầu tiên đã triển khai GET danh sách Lead:

1. DTO/type khớp các trường Lead hiện dùng.
2. `features/sales/services/leads.ts` gọi `GET /api/v1/sales/leads`; `features/sales/hooks/use-leads.ts` dùng TanStack Query.
3. Leads page hiển thị loading/error/empty, search/filter/sort/pagination và nhãn dữ liệu minh họa.
4. Chưa xác minh live E2E vì phiên Staff Portal mặc định là demo, auth/CORS của môi trường cần được xác nhận.

Báo cáo của tôi chỉ dành cho `CAR_SALES_STAFF`, dùng GET Leads đã được Backend giới hạn theo nhân viên đang đăng nhập; phân trang để tổng hợp Lead được giao và gọi bộ lọc `overdue` để lấy tổng Lead quá hạn. Đây không phải Sales Analytics endpoint; không suy ra doanh thu, tỷ lệ chốt xe hoặc dữ liệu 3S từ Lead.

Quy tắc tương tự áp dụng cho tạo/sửa Lead, activity, lái thử, báo giá, VIN reservation và hợp đồng. Tên field, enum, query parameter và response shape phải lấy từ DTO/service Backend đang có. Không dùng trạng thái local để giả lập mutation thành công.

### 24.6. Auth khi chạy local

- Staff Portal hiện tạo demo session trong `app/providers.tsx`; demo session không tự động chứng minh rằng Sales Backend đã nhận được token hoặc role phù hợp.
- Không tự thêm `Authorization`, `X-Dev-User-Id`, `X-Dev-Role` hoặc header khác khi chưa xác nhận cấu hình backend local.
- Nếu cần Sales dev-auth, thống nhất user/role, profile và header với người phụ trách Sales Backend. Chỉ dùng trong local/dev.
- Không thay `packages/auth`, `SessionBootstrap` hoặc role mapping để làm API chạy được cho một màn Sales.
- Nếu backend trả `401` hoặc `403`, hiển thị lỗi và báo thiếu cấu hình/permission; không giả lập response thành công.

### 24.7. Thứ tự ưu tiên để bắt đầu

Nên làm theo lát cắt nhỏ từ UI đến Backend:

1. **Leads list:** đã có UI và GET service; cần xác minh live E2E bằng token/role thật và CORS đúng.
2. **Báo cáo của tôi:** đã có route và tổng hợp Leads API dành riêng cho `CAR_SALES_STAFF`; xác minh live bằng tài khoản Sales thật, không mở `/staff/reports` hoặc `REPORT_VIEW`.
3. **Lead detail/activity:** nối GET chi tiết, GET/POST activity.
4. **Lead create/update:** hiện API bắt buộc có Customer trước; không dựng luồng “convert Lead” khi chưa có endpoint.
5. **Customer CRM:** xác minh list/detail/create/update và cách chống trùng.
6. **Test drives:** chỉ làm tiếp khi feature flag/dependency bật; request yêu cầu `leadId`, VIN, appointmentDate và licenseImageUrl.
7. **Quotations:** create/patch/submit; Manager approve/reject; flag mặc định tắt.
8. **VIN reservations/contracts/payments:** xác nhận feature flags, Vehicle dependency và thứ tự đặt cọc/hợp đồng.
9. **Các luồng tùy chọn:** hồ sơ vay, registration expense, handover, analytics và VIN 360 theo contract/flag thực tế.

Không cần chờ hoàn thành toàn bộ Sales mới có thể demo. Mỗi lát cắt chỉ được đánh dấu “đã nối backend” sau khi kiểm thử request và response thật.

---

## 25. Chạy thử FE Sales trong Staff Portal

### 25.1. Khởi động giao diện

Mở terminal tại `frontend`:

```powershell
npm run dev:staff
```

Mở `http://localhost:5174`. Đây là Staff Portal; Sales không có URL host/port riêng.

### 25.2. Kiểm tra backend

- Sales Service mặc định chạy ở `http://localhost:8082`.
- Health endpoint hiện có: `http://localhost:8082/health`.
- Nếu gọi endpoint nghiệp vụ bị `401/403/503`, kiểm tra trạng thái service, profile/feature flag và cấu hình auth với Backend owner; không thay bằng mock thành công.

### 25.3. Kiểm tra đường dẫn Sales

Route Sales đã đăng ký trong router tại thời điểm rà soát:

- `http://localhost:5174/staff/sales/leads`

Các link sau đang được khai báo trong navigation hoặc tài liệu nhưng chưa có route Sales được ghép; hiện có thể rơi vào Not Found:

- `http://localhost:5174/staff/sales/test-drives`
- `http://localhost:5174/staff/sales/quotes`
- `http://localhost:5174/staff/sales/vin-holds`
- `http://localhost:5174/staff/sales/approvals`

Nếu URL hiển thị Not Found:

1. Kiểm tra route module Sales đã được import vào router master chưa.
2. Kiểm tra path trong route có prefix phù hợp với children của `/staff` không.
3. Kiểm tra menu path có khớp route không.
4. Không giải quyết bằng cách tạo một router/ứng dụng độc lập cho Sales.

---

## 26. Kiểm tra trước khi bàn giao cho nhóm

Trước khi gửi code:

- Chạy `git status` và chỉ đưa vào thay đổi các file thuộc Sales được phép sửa.
- Kiểm tra diff để chắc chắn không có thay đổi trong Service, Parts, shared shell, auth hoặc backend.
- Chạy type-check, lint và build của Staff Portal.
- Mở từng route Sales trực tiếp và qua sidebar.
- Kiểm tra bằng tài khoản/role phù hợp; ghi rõ nếu môi trường hiện chỉ dùng demo session.
- Xác nhận GET trả dữ liệu từ Sales Service và mutation thực sự được Backend ghi nhận trước khi báo hoàn tất.
- Ghi rõ endpoint, permission, feature flag và các vấn đề cần owner khác xử lý.

Thông tin bàn giao tối thiểu:

```text
Trang/luồng Sales:
Route:
File Sales đã sửa:
API Sales đã nối:
Quyền cần:
Phần còn demo/TBD:
Type-check/lint/build/test:
Thay đổi cần người tích hợp thực hiện:
```

---

## 27. Bảng theo dõi triển khai Sales Staff

Bảng này theo dõi phạm vi FE Sales trong Staff Portal. Phần trăm tính theo số hạng mục đã hoàn thành về code trên tổng 12 hạng mục; E2E với Backend thật được theo dõi riêng. Các luồng ngoài Sales UI không nằm trong checklist này.

| # | Hạng mục | Trạng thái | Tiến độ | Ghi chú |
|---|---|---|---:|---|
| 1 | Route danh sách Leads trong Staff Portal và quyền `LEAD_VIEW` | Hoàn thành | 100% | `/staff/sales/leads`; dữ liệu demo được gắn nhãn riêng |
| 2 | Gọi GET danh sách Leads theo response DTO và pagination backend | Hoàn thành | 100% | Dùng `VITE_SALES_API_URL`, không coi dữ liệu local là response thật |
| 3 | Tìm kiếm, lọc trạng thái/nguồn/ưu tiên/quá hạn và sắp xếp | Hoàn thành | 100% | Tham số khớp `LeadListRequest` |
| 4 | Giao diện loading, lỗi, rỗng, phân trang và làm mới | Hoàn thành | 100% | Lỗi xác thực/quyền được hiển thị rõ |
| 5 | Chế độ dữ liệu minh họa có cảnh báo riêng | Hoàn thành | 100% | Tạo/sửa/đánh dấu Lost chỉ đổi state phiên; không ghi Backend |
| 6 | Xác minh end-to-end bằng tài khoản Sales thật | Chưa làm | 0% | Phiên Staff hiện là demo; cần token hợp lệ và quyền `LEAD_VIEW` |
| 7 | Chi tiết Lead và lịch sử hoạt động | Hoàn thành | 100% | Timeline tải đủ các trang hoạt động; lịch lái thử/báo giá liên quan tải từ API riêng |
| 8 | Tạo/cập nhật Lead và đánh dấu Lost | Hoàn thành | 100% | Đã nối API; chưa có API chuyển đổi Lead thành Customer |
| 9 | Lịch lái thử | Hoàn thành một phần | 60% | Tạo/xem lịch từ Lead đã nối API; còn thiếu danh mục VIN, tải ảnh GPLX và địa điểm |
| 10 | Báo giá, giữ VIN, hợp đồng và bàn giao | Hoàn thành một phần | 25% | Lead tạo/xem báo giá nháp qua API; chưa có danh mục phiên bản, gửi/duyệt tại màn hình Lead, giữ VIN, hợp đồng và bàn giao |
| 11 | Báo cáo bán hàng cá nhân từ Leads API | Hoàn thành về code | 100% | `/staff/sales/reports`; chưa xác minh E2E bằng tài khoản Sales thật; không bao gồm doanh thu/3S |
| 12 | Danh sách và chi tiết Hồ sơ khách hàng | Hoàn thành về code | 100% | `/staff/sales/customers`; Customer API; dành cho `CAR_SALES_STAFF` và `SALES_MANAGER`; E2E còn chờ |

**Tổng tiến độ code: 75% (9/12 hạng mục hoàn thành đầy đủ).** Hạng mục 9–10 mới hoàn thành một phần. Hạng mục 2–5, 7–12 có phần code tích hợp nhưng chưa được xác nhận bằng phiên đăng nhập thật; vì vậy E2E vẫn cần kiểm tra riêng.

### Điều kiện để kiểm tra dữ liệu thật

- Khởi động Staff Portal ở `http://localhost:5174` và Sales Service ở `http://localhost:8082`.
- Đăng nhập bằng tài khoản có quyền `LEAD_VIEW`. Phiên demo tự tạo của Staff Portal không phải token có thể dùng với Sales API; dùng nút **Xem dữ liệu minh họa** nếu chỉ cần kiểm tra giao diện.
- Khi đang dùng phiên demo hiện tại không có `LEAD_VIEW`, mở trực tiếp `http://localhost:5174/staff/sales/leads` để thử giao diện với dữ liệu minh họa; tạo/sửa/đánh dấu Lost chỉ thay đổi state trong phiên. Lịch lái thử và báo giá không được giả lập trong demo.
- Mở `http://localhost:5174/staff/sales/reports` trong phiên demo để xem giao diện báo cáo minh họa; dữ liệu mẫu không đại diện cho tài khoản thật.
- Nếu trình duyệt báo CORS khi gọi trực tiếp từ cổng `5174`, Backend owner cần cho phép origin `http://localhost:5174` trong `SALES_CORS_ALLOWED_ORIGINS` (giữ lại các origin đang dùng của môi trường khác).
- Không bật dev-auth hoặc giả lập token trong UI để làm cho request trông như thành công.

---

## 28. Bổ sung quyết định phạm vi và điều hướng Sales

Mục này làm rõ phạm vi SV06 và cách truy cập để tránh hiểu rằng sidebar gọn đồng nghĩa với việc bỏ các nghiệp vụ còn lại. Nội dung này bổ sung cho các mục trước; không xóa luồng nghiệp vụ đã mô tả.

### 28.1. Phương án A giữ menu gọn, có báo cáo Sales cá nhân

SV06 vẫn triển khai đầy đủ hành trình Sales:

1. Dashboard kinh doanh.
2. Lead và Customer CRM.
3. Lịch lái thử.
4. Báo giá và duyệt báo giá.
5. Tra cứu tồn kho và giữ VIN.
6. Hợp đồng.
7. Đặt cọc và theo dõi thanh toán.
8. Hồ sơ trả góp.
9. Thu hộ – chi hộ đăng ký xe.
10. Bàn giao/PDI.
11. VIN 360.

Theo Phương án A, nhóm **Kinh doanh** trên sidebar có **Khách tiềm năng**, **Hồ sơ khách hàng** và **Lịch lái thử**. Hồ sơ khách hàng hiển thị cho `CAR_SALES_STAFF` và `SALES_MANAGER`. Nhóm **Quản lý** hiển thị **Báo cáo của tôi** cho `CAR_SALES_STAFF`; dữ liệu chỉ gồm Lead được giao cho nhân viên đó. **Báo cáo 3S** toàn chi nhánh vẫn chỉ dành cho vai trò có `REPORT_VIEW`. Những nghiệp vụ Sales khác vẫn mở từ hồ sơ Lead/Customer, bước giao dịch, widget hoặc liên kết nội bộ; route riêng không đồng nghĩa với mục sidebar riêng.

### 28.2. Phân biệt dashboard

- **Dashboard chung** là trang Staff Portal dùng chung; SV06 không thay thế hoặc đổi quyền sở hữu.
- **Dashboard kinh doanh** là trang nội dung Sales trong vùng main content, thuộc phạm vi SV06. Có thể đi tới bằng widget/link nội bộ nếu không nằm trên sidebar.
- Chỉ hiển thị KPI có API và quyền phù hợp. Widget chưa có dữ liệu phải ghi `Chưa tích hợp dữ liệu`, không hiển thị số demo như số thực.

### 28.3. Staff shell và page Sales

Khung dùng chung cần giữ nguyên:

- Sidebar Staff Portal.
- Header/taskbar, breadcrumb, thông tin tài khoản và layout/Outlet.
- Điều hướng các module Staff Portal khác.

SV06 xây phần nội dung nằm trong main content: Dashboard kinh doanh, CRM, lái thử, báo giá, VIN Reservation, hợp đồng, thanh toán, hồ sơ vay, đăng ký hộ, bàn giao/PDI và VIN 360. Tái sử dụng `StaffLayout`, `StaffHeader`, `StaffSidebar` và component/design token sẵn có; không tạo `SalesLayout`, `SalesSidebar` hoặc `SalesHeader`.

Khi chuyển giữa các trang Sales, sidebar/header dùng chung phải giữ nguyên; chỉ nội dung theo route thay đổi. Không sửa shell, navigation hoặc page Service/Parts nếu chưa có owner đồng ý.

### 28.4. Nguyên tắc route và deep-link

Các path trong tài liệu là gợi ý/định hướng; trước khi thêm hoặc đổi route phải kiểm tra `app/nav.ts`, `sales-routes.tsx`, `staff-routes.tsx` và page hiện tại. Source có thể đang dùng `/quotes`, `/vin-holds`, `/approvals` thay vì tên route nghiệp vụ đầy đủ.

Không đổi route đang dùng chỉ để đồng nhất tên. Không tạo menu trỏ tới placeholder. Các trang chưa nằm trên sidebar phải có lối đi rõ ràng từ hồ sơ khách hàng, quy trình giao dịch hoặc liên kết nội bộ và phải hỗ trợ deep-link nếu có yêu cầu nghiệp vụ.

---

## 29. Kế hoạch triển khai tham khảo theo 15 ngày

Kế hoạch dưới đây là trình tự tham khảo cho một người làm khoảng 4–6 giờ tập trung mỗi ngày. Có thể điều chỉnh lịch theo tiến độ nhóm nhưng không bỏ qua điều kiện nghiệm thu hoặc dependency backend.

| Ngày | Trọng tâm | Công việc và kết quả cần đạt |
|---|---|---|
| 1 | Khảo sát repository | Chạy Staff Portal; đọc package scripts, routes, navigation, Staff shell, Sales pages, auth/roles/permissions, API client. Lập danh sách file được phép sửa, route/page/API hiện trạng. |
| 2 | Nền tảng Sales | Xác nhận Phương án A; tạo/cập nhật Sales route module trong phạm vi được phân công; tổ chức `features/sales` theo pattern hiện có; render Sales trong Staff shell. |
| 3 | Dashboard kinh doanh | Dựng KPI, pipeline, task và lịch cần xử lý; có loading/empty/error. Chỉ nối analytics khi API được bật và có quyền; widget chưa có nguồn dữ liệu phải được đánh dấu. |
| 4 | Lead list | Tìm kiếm, lọc, sort, pagination; tạo Lead và validation chỉ khi DTO/endpoint/backend auth đã xác minh. |
| 5 | Lead detail/activity | Chi tiết Lead, activity timeline, ghi nhận tương tác/follow-up, cập nhật trạng thái theo API; không đổi trạng thái chỉ ở local state. |
| 6 | Customer CRM | Tìm kiếm và chi tiết khách; hoạt động, lái thử, báo giá, hợp đồng và xe liên quan theo API có thật; tránh tạo Customer trùng. |
| 7 | Lịch lái thử | List/calendar, tạo/sửa/hủy, kết quả và feedback; xử lý conflict lịch theo lỗi Backend. |
| 8 | Báo giá – tạo và xem trước | Chọn Customer/model/variant/màu từ nguồn hợp lệ; thể hiện giá, phụ kiện, bảo hiểm, chiết khấu, phí ước tính và thời hạn. Không hard-code giá hoặc công thức phí. |
| 9 | Báo giá – submit và duyệt | Danh sách/chi tiết, submit, trạng thái; Sales Manager approve/reject theo permission và hạn mức Backend. |
| 10 | Tra cứu và giữ VIN | Tìm VIN/trạng thái từ nguồn xe; tạo, gia hạn/hủy reservation theo API; xử lý VIN conflict `409`. |
| 11 | Hợp đồng | Tạo từ quotation/reservation đủ điều kiện; list/detail và trạng thái lấy từ Backend; không tự sinh mã hay đánh dấu ký. |
| 12 | Đặt cọc/thanh toán | Phân biệt yêu cầu/chứng từ với giao dịch Finance đã xác nhận; thể hiện tổng đã thu và còn phải thu theo response chuẩn. |
| 13 | Vay và đăng ký hộ | Hồ sơ vay và phí đăng ký theo API/feature flag; phân tách thu hộ–chi hộ khỏi doanh thu xe. |
| 14 | Bàn giao/PDI và VIN 360 | Hoàn tất bàn giao chỉ qua API khi đủ điều kiện; VIN 360 chỉ tổng hợp nguồn đã tích hợp, không giả dữ liệu Service/Parts/Warranty. |
| 15 | Tích hợp và bàn giao | Kiểm tra RBAC, direct route/menu, lỗi `400/401/403/404/409/503`, type-check/lint/build; rà diff và ghi rõ phần blocked. |

### 29.1. Chu trình làm việc hằng ngày

1. Chọn một lát cắt nhỏ; đọc component/page, DTO, controller và permission liên quan.
2. Xác nhận file, route và owner trước khi sửa file dùng chung.
3. Hoàn thiện loading/empty/error/validation; sau đó nối API.
4. Chạy kiểm tra nhỏ phù hợp và thử luồng vừa làm.
5. Xem diff để tránh lẫn thay đổi Service/Parts/shared shell.
6. Ghi rõ UI hoàn tất, API đã gọi, role đã thử, kết quả test và phần còn blocked.

### 29.2. Nhật ký cuối ngày

```text
Ngày:
Mục tiêu:
Đã hoàn thành:
File đã sửa:
Route đã kiểm tra:
API đã gọi:
Role/permission đã thử:
Test đã chạy:
DEMO_ONLY hoặc BLOCKED_BACKEND:
Commit:
Việc tiếp theo:
```

---

## 30. Bổ sung tiêu chí xác nhận mức hoàn thành

Không dùng một nhãn “Hoàn thành” chung cho giao diện mock và chức năng chạy thật. Ghi riêng một trong các mức sau:

| Nhãn | Ý nghĩa |
|---|---|
| `UI_DONE` | Giao diện, validation phía client và các trạng thái loading/empty/error đã có. |
| `API_CONNECTED` | Đã gọi đúng endpoint, DTO/query parameter và xử lý response/error thật. |
| `E2E_VERIFIED` | Đã kiểm thử luồng với Backend đang hoạt động và tài khoản/role thực tế phù hợp. |
| `DEMO_ONLY` | Chỉ dùng dữ liệu minh họa; không ghi hoặc cập nhật nghiệp vụ thật. |
| `BLOCKED_BACKEND` | Thiếu API/DTO/permission/config hoặc dependency nên chưa thể tích hợp thật. |

Một hạng mục chỉ được coi là `E2E_VERIFIED` sau khi thực hiện được luồng tương ứng từ UI đến Backend. Với mutation, cần xác nhận response hoặc đọc lại dữ liệu; không chỉ đóng dialog hay đổi local state.

### 30.1. Luồng nghiệm thu tổng thể

Lead → hoạt động/follow-up → Customer → lái thử (nếu cần) → báo giá/duyệt → kiểm tra VIN/Reservation → hợp đồng → đặt cọc/thanh toán → hồ sơ vay nếu chọn FINANCING → đăng ký hộ nếu có → PDI/bàn giao → VIN 360.

Thứ tự chính xác giữa đặt cọc và tạo hợp đồng cần khớp contract API/Business đã xác nhận. Không tự suy diễn thứ tự nếu nghiệp vụ hoặc tài liệu Backend chưa thống nhất.

---

## 31. Hiện trạng Sales Backend và điều kiện tích hợp

Phần này ghi nhận source Sales Service đã có API nào và phân biệt API có trong code với API đang bật ở môi trường. Việc có controller/service không đồng nghĩa frontend gọi được ở runtime.

### 31.1. API cốt lõi

| Nghiệp vụ | API hiện có | Ghi chú |
|---|---|---|
| Health | `GET /health` | Endpoint kiểm tra service. |
| Customer | `POST/GET /api/v1/sales/customers`, `GET/PATCH /api/v1/sales/customers/{customerId}` | CRUD cơ bản; có phân quyền role. |
| Lead | `POST/GET /api/v1/sales/leads`, `GET/PATCH /api/v1/sales/leads/{leadId}`, `PATCH .../{leadId}/status`, `PATCH .../{leadId}/assignment` | Có filter/pagination; phân công chỉ dành cho Manager. |
| Lead activity | `GET/POST /api/v1/sales/leads/{leadId}/activities` | Đọc và ghi lịch sử hoạt động. |

Các endpoint Lead/Customer/Activity không nằm trong danh sách controller bị chặn bởi feature flag ở [SalesFeatureWebConfig.java](../backend/sales-service/src/main/java/com/mekong/sales/config/SalesFeatureWebConfig.java), nhưng vẫn cần database, auth, role và cấu hình môi trường hợp lệ.

### 31.2. Luồng có controller/service nhưng feature flag mặc định tắt

Theo cấu hình source trong [application.yml](../backend/sales-service/src/main/resources/application.yml), các flag sau mặc định là `false`:

| Nghiệp vụ | Flag |
|---|---|
| Lái thử | `sales.features.test-drives-enabled` |
| Báo giá | `sales.features.quotations-enabled` |
| Hợp đồng | `sales.features.contracts-enabled` |
| Giữ VIN | `sales.features.vin-reservations-enabled` |
| Thu chi hộ đăng ký | `sales.features.registration-expenses-enabled` |
| Hồ sơ vay | `sales.features.bank-loan-dossiers-enabled` |
| Bàn giao xe | `sales.features.vehicle-handovers-enabled` |
| Xác nhận tiền | `sales.features.finance-confirmations-enabled` |
| Analytics Sales | `sales.features.analytics-enabled` |
| Tiến độ hợp đồng khách hàng | `sales.features.customer-progress-enabled` |

Khi flag đang tắt, các API tương ứng bị feature gate chặn; kiểm tra [SalesFeatureWebConfig.java](../backend/sales-service/src/main/java/com/mekong/sales/config/SalesFeatureWebConfig.java). Trước khi làm UI kết nối thật, hỏi Backend owner flag nào được bật trong môi trường tích hợp, dependency nào cần chạy và permission/DTO nào đang được dùng. Không tự bật tất cả flag trên môi trường dùng chung.

### 31.3. Nhóm endpoint đã có trong source

- **Lái thử:** `/api/v1/sales/test-drives` — list/create/detail/update/status/feedback.
- **Báo giá:** `/api/v1/sales/quotations` — list/create/detail/update/submit/approve/reject.
- **VIN Reservation:** `/api/v1/sales/vin-reservations` — list/create/detail/extend/cancel; xác nhận đặt cọc nằm ở Finance Confirmation.
- **Hợp đồng:** `/api/v1/sales/contracts` — list/create/detail/update; thanh toán xác nhận qua endpoint riêng.
- **Hồ sơ vay:** `/api/v1/sales/bank-loan-dossiers` và endpoint theo contract — list/detail/create/update/status.
- **Thu chi hộ:** `/api/v1/sales/registration-expenses` và endpoint theo contract — list/detail/create/update/status.
- **Finance confirmation:** `POST /api/v1/sales/vin-reservations/{reservationId}/confirm-deposit` và `POST /api/v1/sales/contracts/{contractId}/confirm-payment`; role xác nhận là `FINANCE_CASHIER`.
- **Bàn giao:** `/api/v1/sales/vehicle-handovers` và endpoint tạo theo contract; list/detail/create/update/complete.
- **Analytics:** `/api/v1/sales/analytics/staff-conversion` và `/api/v1/sales/analytics/lead-classification`.
- **Customer progress:** `/api/v1/sales/me/contracts` và `/api/v1/sales/me/contracts/{contractId}/progress`; dành cho role `CUSTOMER`.

Danh sách trên mô tả source hiện tại, không khẳng định môi trường đang chạy đã bật các feature flag hoặc đã sẵn sàng mọi service phụ thuộc.

### 31.4. Giới hạn và dependency

- Sales Service có luồng reservation theo VIN nhưng không thay thế Vehicle Service làm hệ thống quản lý toàn bộ tồn kho xe.
- Chưa xác nhận được một API tổng hợp VIN 360 ở Sales Service. Chỉ xây VIN 360 khi xác định rõ nguồn dữ liệu và endpoint tổng hợp/đọc từ các service khác.
- Trong Sales Service không thấy API trực tiếp cho bảo hành/triệu hồi, workshop hoặc parts; các nội dung này phải kết nối service/owner tương ứng, không tạo endpoint giả trong FE Sales.
- `sales.security.dev-auth-enabled` mặc định `false`; cần auth/JWT hoặc cấu hình dev-auth được Backend owner duyệt.
- CORS mặc định trong source cho `http://localhost:5173`, trong khi Staff Portal dùng `http://localhost:5174`. Muốn gọi API trực tiếp từ Staff Portal phải cấu hình thêm origin `5174` mà không xóa các origin môi trường khác.
- Các rule role/permission và feature gate phải kiểm tra ở Backend; ẩn nút trên FE không thay thế authorization.

---

## 32. Bảng theo dõi toàn bộ phạm vi SV06

**Lưu ý:** Con số 58% ở mục 27 chỉ tính checklist của lát cắt đầu tiên đã định nghĩa tại mục đó, không đại diện cho toàn bộ hành trình Sales dưới đây.

| Nhóm việc | Hiện trạng cần ghi | Điều kiện để chuyển `E2E_VERIFIED` |
|---|---|---|
| Leads list | `UI_DONE`; API client đã được viết; live E2E còn chờ auth/CORS | Đọc được dữ liệu thật bằng token role Sales và test lọc/phân trang |
| Báo cáo bán hàng cá nhân | `UI_DONE`; tổng hợp GET Leads và overdue; live E2E còn chờ auth/CORS | Kiểm tra bằng tài khoản Sales thật, đối chiếu tổng/trạng thái/quá hạn theo phạm vi API; xác nhận không truy cập `/staff/reports` |
| Lead detail, activity, create/update | Chưa hoàn tất FE | GET/POST/PATCH đúng DTO; kiểm tra owner/permission và đọc lại dữ liệu |
| Customer CRM | `UI_DONE`; list/detail gọi Customer API; live E2E còn chờ auth/CORS | Đăng nhập bằng `CAR_SALES_STAFF` và `SALES_MANAGER`; test tìm kiếm, phân trang, chi tiết và quyền truy cập |
| Lái thử | Backend API có nhưng flag mặc định tắt; page FE cần xác minh | Flag/dependency được bật; test tạo, đổi trạng thái, feedback và conflict |
| Báo giá/duyệt | Backend API có nhưng flag mặc định tắt; page hiện có cần phân biệt demo/live | Test create/submit và quyền Manager approve/reject |
| VIN Reservation | Backend API có nhưng flag mặc định tắt; cần Vehicle dependency | Test trạng thái VIN, race/conflict, extend/cancel và deposit condition |
| Hợp đồng/thanh toán | Backend API có nhưng flags mặc định tắt; xác nhận thứ tự nghiệp vụ | Tạo từ dữ liệu hợp lệ; chỉ Finance xác nhận tiền; kiểm tra tổng đã thu |
| Vay/đăng ký hộ | Backend API có nhưng flags mặc định tắt | Test điều kiện FINANCING; tách thu hộ khỏi doanh thu; xác nhận role |
| Bàn giao/PDI | Backend API có nhưng flag mặc định tắt; checklist phụ thuộc contract thực tế | Test điều kiện thanh toán, checklist/PDI và complete response |
| Dashboard/Analytics | Backend analytics có nhưng flag mặc định tắt; UI/API coverage cần kiểm tra | Nguồn KPI, khoảng ngày và role đúng; không tính KPI từ mock |
| VIN 360, bảo hành, triệu hồi, workshop, parts | Chưa xác định API tổng hợp/không thuộc Sales Service | Chỉ tích hợp khi owner cung cấp contract và quyền truy cập |

Baseline kiểm tra repository tại lần rà soát này: Vite build và lint các file Leads đã sửa thành công; full Staff Portal type-check vẫn báo lỗi import/type ở một số trang Sales/Staff khác (Finance, Approvals, Quotes, Test Drives, VIN Holds, Vehicles). Đây không phải lý do để sửa file ngoài phạm vi SV06; ghi lại và phối hợp owner tương ứng.

Mỗi lần cập nhật, ghi riêng `UI_DONE`, `API_CONNECTED`, `E2E_VERIFIED`, `DEMO_ONLY` hoặc `BLOCKED_BACKEND`; không cộng phần trăm chỉ dựa trên số lượng màn hình đã dựng.

---

## 33. Các câu hỏi nghiệp vụ/backend còn cần xác nhận

| Câu hỏi | Tác động nếu chưa xác nhận |
|---|---|
| Hợp đồng được tạo trước hay sau khi xác nhận đặt cọc? Reservation nào cần deposit trước? | Có thể khóa sai thứ tự màn hình và điều kiện tạo hợp đồng. |
| Deposit thuộc Reservation hay Contract; endpoint nào là nguồn chuẩn? | Tránh ghi nhận trùng hoặc liên kết sai giao dịch. |
| Role nào tạo yêu cầu thanh toán, role nào xác nhận tiền thực thu? | Tránh để Sales thực hiện quyền của Finance. |
| Hạn mức chiết khấu và luồng approval lấy từ config/API nào? | Không hard-code hạn mức hoặc tự duyệt. |
| Thời hạn giữ VIN, gia hạn và tự giải phóng được quy định thế nào? | Tránh giữ xe trùng hoặc quá hạn. |
| Checklist PDI lấy từ Vehicle hay Sales Service; ai có quyền đánh dấu? | Không để Sales xác nhận hạng mục kỹ thuật sai quyền. |
| VIN 360 có endpoint tổng hợp hay FE cần gọi nhiều service? | Quyết định kiến trúc, permission và trạng thái thiếu dữ liệu. |
| Feature flag nào được bật trong môi trường tích hợp và dependency nào đang chạy? | Tránh nhầm controller có code với API khả dụng. |

Khi chưa có câu trả lời, ghi `OPEN_QUESTION` hoặc `BLOCKED_BACKEND`. Có thể làm prototype chỉ đọc nếu cần, nhưng phải gắn `DEMO_ONLY`; không tự thêm endpoint, enum, trạng thái hoặc mutation giả.

---

## 34. Hướng dẫn ngắn cho AI khi triển khai từng lát cắt

Trước khi code, yêu cầu AI:

1. Đọc phần tài liệu và source liên quan; xác minh route, DTO, permission, feature flag và dependency hiện tại.
2. Chỉ sửa file Sales trong phạm vi được giao; không dựng lại Staff shell hoặc sửa page Service/Parts.
3. Không bịa API, enum, quyền, giá, dữ liệu hoặc kết quả nghiệp vụ.
4. Nếu backend chưa sẵn sàng, ghi `BLOCKED_BACKEND` và chỉ dùng `DEMO_ONLY` cho prototype có nhãn rõ.
5. Sau khi code, báo file đã sửa, route/API đã kiểm tra, role đã thử, lệnh test và lỗi còn lại.
6. Không tuyên bố `E2E_VERIFIED` nếu chưa chạy với Backend và tài khoản/role phù hợp.
