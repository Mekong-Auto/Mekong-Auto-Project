# Backend Sales — Hướng dẫn luồng nghiệp vụ theo từng role

Ngày soạn: **15/12/2026**. Phạm vi: `backend/sales-service` tại nhánh `feature/sales-lead-contact-delivery`, HEAD `09c4ebc6a4cce22a12ac594b1c6978d6aefb465e`.

Tài liệu dành cho người trình bày backend, người gọi API và người kiểm chứng dữ liệu. Nội dung được đối chiếu trực tiếp controller, request/response DTO, service, policy, repository và cấu hình. **Lượt chỉnh này chỉ tổ chức lại tài liệu theo role; không chạy thêm Docker, API, test hoặc ghi DB.** Bộ demo đã được khởi động và kiểm GET Lead/JWT ở lượt vận hành trước; các luồng nghiệp vụ dưới đây vẫn là mô tả theo source và tiêu chí cần diễn tập, không mặc định đều đã chạy PASS.

## Mục lục

1. [Phạm vi, kiến trúc và dữ liệu](#phan-1)
2. [Cách gọi API, xác thực và chuẩn bị](#phan-2)
3. [Luồng tổng thể và chuyển vai trò](#phan-3)
4. [Sales Staff — CAR_SALES_STAFF](#role-staff)
5. [Sales Manager — SALES_MANAGER](#role-manager)
6. [Tổng giám đốc — GENERAL_MANAGER](#role-gm)
7. [Thu ngân Finance — FINANCE_CASHIER](#role-cashier)
8. [Khách hàng — CUSTOMER](#role-customer)
9. [System Admin và người chưa đăng nhập](#role-admin)
10. [Vận hành và tác vụ tự động](#role-system)
11. [Kịch bản đổi role xuyên suốt và bằng chứng](#phan-11)
12. [Danh mục đầy đủ 78 API theo role](#phan-12)
13. [Giới hạn cần báo cáo đúng](#phan-13)

**Cách dùng:** đọc phần chuẩn bị chung rồi mở đúng role đang đăng nhập. Mỗi phần chỉ rõ dữ liệu nhận, việc phải làm, kết quả đọc lại và điểm chuyển sang role khác. Giữ số “Luồng 01–37” làm mã tra cứu; thứ tự đọc mới theo role. Thao tác dùng chung có liên kết tới mẫu request chi tiết để tránh lặp và lệch nội dung.

<a id="phan-1"></a>

## 1. Phạm vi, kiến trúc và dữ liệu

Backend Sales quản lý khách hàng tiềm năng, chăm sóc, Customer, lịch lái thử, báo giá/khuyến mãi, giữ VIN, hợp đồng, hồ sơ đăng ký/vay, bàn giao và báo cáo. Các request đi qua `Controller → DTO validation → Service/policy → Repository → PostgreSQL`; một số luồng còn gọi Identity, AI, Vehicle adapter hoặc MinIO.

| Thành phần | Sales sử dụng để làm gì | Giới hạn hiện tại |
|---|---|---|
| Identity | JWT/JWKS, danh sách Sales Staff active | Cần kiểm JWT, role và tài khoản thật trong môi trường chạy |
| AI | Chấm điểm lúc tạo Lead | Mặc định hỗ trợ model 1–3; không tự chấm lại khi sửa/chăm sóc Lead |
| Vehicle | Catalog, trạng thái VIN, PDI | Profile dev dùng `DevJdbcVehicleClient` đọc DB Vehicle bằng kết nối read-only; không phải HTTP Vehicle hoàn chỉnh |
| Finance | Reference cọc và snapshot tổng tiền thu | Có cổng Cashier P14; chưa thay ledger, giao dịch tiền/idempotency upstream hoặc thực chi/giải ngân |
| MinIO | Ảnh GPLX private | Tắt mặc định tới khi đủ cấu hình, credential riêng và public origin HTTPS |
| Workshop/Parts | Phân hệ khác trong hệ thống | Không thuộc nghiệp vụ ghi của Sales; không tự cập nhật các DB này |

Sales có 13 bảng nghiệp vụ tại mốc này:

| Bảng | Dữ liệu chính | Luồng tác động |
|---|---|---|
| `leads` | Contact riêng, owner, status, ngân sách, AI metadata, liên kết Customer | Tạo/sửa/chuyển trạng thái/phân công/chuyển Customer/ký hợp đồng |
| `lead_activities` | Nội dung, loại chăm sóc, thời điểm, người tạo | Ghi hoạt động |
| `lead_assignments` | Owner cũ/mới, Manager, lý do, thời điểm | Phân công Lead |
| `customers` | Hồ sơ khách và liên kết Identity/nhân viên | Tạo/sửa Customer, tạo từ Lead |
| `test_drive_appointments` | Lead, Customer nullable, VIN, nhân viên, thời gian, ảnh, feedback | Lịch lái thử |
| `promotions` | Mã, hiệu lực, discount, terms JSON | Quản lý khuyến mãi |
| `sales_quotations` | Giá, phí, discount, trạng thái duyệt và promotion snapshot | Báo giá |
| `vin_reservations` | VIN, báo giá, hạn giữ, trạng thái, deposit reference | Giữ VIN/xác nhận cọc/bàn giao |
| `sales_contracts` | Snapshot khách/xe/tiền, trạng thái, ngày ký, PDI snapshot | Hợp đồng/xác nhận tiền/bàn giao |
| `sales_contract_items` | Snapshot dòng xe, phụ kiện, bảo hiểm | Tạo hợp đồng; không có API sửa items riêng |
| `registration_expenses` | Phí đăng ký dự tính, thực thu/chi, hồ sơ | Sales chỉ ghi phần được phép |
| `bank_loan_dossiers` | Đề nghị/duyệt vay, lãi suất/kỳ hạn, trạng thái | Hồ sơ vay |
| `vehicle_handovers` | Checklist, ODO, chữ ký URL, trạng thái | Bàn giao |

Ảnh GPLX lưu trong object storage; API upload không tạo một bảng metadata ảnh riêng trong Sales.

<a id="phan-2"></a>

## 2. Cách gọi API, xác thực và chuẩn bị

### 2.1. URL và định dạng

- Sales trực tiếp trên Compose local: `http://localhost:8082`.
- Qua Gateway local: `http://localhost:8080` với route `/api/v1/sales/...`.
- Health trực tiếp là `GET /health`, không phải `/api/v1/sales/health`. Health Gateway chỉ kiểm Gateway; phải kiểm Sales riêng.
- Trong tài liệu, `/leads`, `/contracts`, v.v. là đường tương đối sau **`/api/v1/sales`**. Các khối `http` dùng đường đầy đủ.
- UUID dùng cho ID nghiệp vụ/người dùng; model/variant dùng số nguyên. VIN 17 ký tự, các luồng ghi nhận WMI `MR2`, `MR0`, `RKL`, `RL4`, `JTN`, `MHF`, không chứa I/O/Q.
- Thời gian có offset, ví dụ `2026-12-22T09:00:00+07:00`; điều chỉnh theo ngày thực tế trước khi chạy. Không dùng giờ mẫu đã qua cho lịch hẹn/hạn báo giá.
- Tiền là JSON number, backend dùng `BigDecimal`; không gửi chuỗi đã định dạng `1.000.000 đ`.

Response JSON thông thường:

```json
{"data":{"id":"<UUID do API trả về>"}}
```

List phân trang:

```json
{"data":[],"meta":{"page":1,"pageSize":20,"total":0,"totalPages":0}}
```

Lỗi Sales có `status`, `code`, `message`, `details`, `timestamp`, `path`. Ảnh là response binary, không có envelope JSON. Các ví dụ JSON chứa `{{...}}` là biến của request collection; phải thay đúng kiểu/giá trị trước khi gửi, không phải payload đã chạy.

### 2.2. Vai trò và scope

| Vai trò | Quyền chính | Những việc không được suy ra |
|---|---|---|
| `CAR_SALES_STAFF` | Ghi luồng Sales theo quyền, đọc dữ liệu trong scope | Không xem/sửa mọi Lead; không duyệt báo giá, gia hạn giữ VIN hay xác nhận tiền |
| `SALES_MANAGER` | Quản lý Sales, phân công, duyệt, promotion, gia hạn, quản lý vay | Không xác nhận cọc/tiền thay Cashier |
| `GENERAL_MANAGER` | Đọc quản trị và analytics | Không có quyền ghi chỉ vì là GM |
| `FINANCE_CASHIER` | Đọc Customer/reservation/contract/expense/loan/handover; xác nhận cọc/tiền | Không mặc định đọc Lead, báo giá, lịch lái thử, ảnh, promotion hoặc analytics |
| `CUSTOMER` | `/me/contracts*`; đọc bàn giao đã hoàn tất thuộc hồ sơ mình | Không đọc API nội bộ bằng cách truyền Customer ID tùy ý |
| `SYSTEM_ADMIN` | Không mặc định được cấp toàn bộ nghiệp vụ Sales | Role Admin không thay Manager hoặc Cashier |

Ownership không chỉ nằm ở frontend. Staff thường nhận 404 khi truy cập ID ngoài phạm vi; một số thao tác trả 403. Scope Customer căn cứ `customers.sales_staff_id` **hoặc** có Lead được giao cho Staff theo repository; scope báo giá/lịch/hợp đồng/giữ VIN sử dụng owner riêng của hồ sơ. Đổi owner Lead không đồng nghĩa mọi hồ sơ cũ đổi theo.

Ngoại lệ cần kiểm riêng: GET expense theo ID tại [Luồng 30](#luong-30) chưa thấy scope owner trong service. Không khẳng định mọi API đã kiểm ownership đồng nhất.

### 2.3. JWT, feature flags và Docker

Đăng nhập qua Identity `POST /api/v1/auth/internal/login` với body `identifier`/`password`, lấy `data.accessToken`; Customer dùng endpoint login Customer. Đây là API Identity, không nằm trong 78 API Sales. Gửi `Authorization: Bearer {{token}}` khi gọi Sales. JWT cần `sub` UUID, issuer/audience/roles phù hợp cấu hình Sales; không dùng token `demo.*`.

Profile dev có thể bật các nghiệp vụ Sales nhưng **Compose đã cấu hình JWT thật và tắt dev-auth**. Dev-auth header chỉ được dùng trong profile/bind loopback được guard cho phép, không dùng để thay nghiệm thu JWT trên Docker.

Các cờ dưới `sales.features` gồm `test-drives-enabled`, `quotations-enabled`, `vin-reservations-enabled`, `contracts-enabled`, `registration-expenses-enabled`, `bank-loan-dossiers-enabled`, `vehicle-handovers-enabled`, `finance-confirmations-enabled`, `analytics-enabled`, `customer-progress-enabled`, `promotions-enabled`, `license-image-storage-enabled`.

- Cờ nghiệp vụ trong main mặc định false; dev bật nhiều cờ. Storage ảnh vẫn riêng.
- Upload/đọc ảnh cần cả test drive và storage; apply/remove promotion cần cả quotation và promotion.
- Tắt cờ trả 503 `FEATURE_REALIGNING_IN_PROGRESS`; URL security vẫn trả 401/403 trước cho người không có quyền.
- Catalog còn phụ thuộc điều kiện `sales.vehicle.dev-jdbc-enabled`; không bảo đảm endpoint tồn tại ngoài cấu hình này.
- `.env` không tự chuyển mọi biến vào container; đối chiếu khai báo Compose trước khi thay cờ.

Hướng dẫn chạy, fresh/existing và cổng: [Docker và kịch bản toàn hệ thống](HUONG_DAN_DOCKER_VA_KICH_BAN_BAO_CAO.md). DB existing cần migration đúng version trước JAR `ddl-auto=validate`; xem [Lead contact/Docker upgrade](<Data Mekong-Auto/postgresql/upgrades/LEAD_CONTACT_DELIVERY.md>). Không chạy lại base seed hoặc `down -v` để ép hệ thống lên.

### 2.4. Bộ biến và quy tắc thực thi

Chuẩn bị token Staff A, Staff B, Manager, GM, Cashier, Customer A/B; Staff active khác nhau. Lưu trong môi trường request collection riêng, không commit.

| Biến | Nguồn |
|---|---|
| `leadId`, `customerId`, `appointmentId` | `data.id` của API tương ứng |
| `quotationId`, `reservationId`, `contractId`, `handoverId` | Response tạo hồ sơ, không đoán UUID |
| `promotionId`, `expenseId`, `dossierId` | Response tạo hoặc GET đúng fixture |
| `salesStaffAId`, `salesStaffBId` | Directory Identity qua `/leads/assignees` |
| `modelId`, `variantId` | Catalog hiện có; chọn variant khớp VIN dùng giữ xe |
| `vinTestDrive`, `vinStock`, `vinIncoming` | Vehicle data của đúng môi trường; chọn trạng thái hợp lệ từng luồng |
| `depositId` | UUID reference của fixture xác nhận cọc; không dùng reference của giao dịch khác |
| `futureAt`, `validUntil`, `promotionStart`, `promotionEnd` | Thời gian có offset phù hợp ngày chạy |
| `demoPhone` | SĐT fixture riêng hợp lệ 9–15 chữ số, tránh trùng dữ liệu đang có |

Trước request ghi đầu tiên: baseline 13 bảng Sales và `vehicle_inventory`, `pdi_inspections`; lưu count/checksum và manifest UUID ngoài repo theo quy định dự án. Thêm ID vào manifest ngay khi tạo thành công. Không dọn dữ liệu trong buổi trình diễn bằng SQL tùy ý.

Khi gọi bằng PowerShell/curl, body tiếng Việt cần UTF-8 không BOM. Ví dụ mẫu **để chạy khi diễn tập**, không tự thực thi khi đọc tài liệu:

```powershell
$salesDemoDir = Join-Path $env:TEMP 'mekong-sales-demo-20261215'
New-Item -ItemType Directory -Path $salesDemoDir -Force | Out-Null
$salesBodyPath = Join-Path $salesDemoDir 'request.json'
$salesBodyJson = '{"status":"CONTACTED"}'
[System.IO.File]::WriteAllText($salesBodyPath, $salesBodyJson, [System.Text.UTF8Encoding]::new($false))
# Chỉ chạy sau khi đã có token/fixture/baseline; không in token vào log.
curl.exe -sS -i -X PATCH "$salesBaseUrl/api/v1/sales/leads/$leadId/status" -H "Authorization: Bearer $salesToken" -H 'Content-Type: application/json; charset=utf-8' --data-binary "@$salesBodyPath"
```

`salesBaseUrl`, `salesToken`, `leadId` phải được thiết lập trong phiên riêng trước lệnh cuối. Không gửi lại POST tạo hồ sơ khi mất response mà chưa kiểm xem lần đầu đã tạo hay chưa; nhiều endpoint tạo mới không có idempotency key chung.

<a id="phan-3"></a>

## 3. Luồng tổng thể và chuyển vai trò

Luồng bán xe đề xuất để trình diễn:

```text
JWT → catalog → Lead + AI → chăm sóc → chuyển Customer
    → [nhánh lái thử] → báo giá → [promotion] → submit/duyệt
    → giữ VIN → xác nhận cọc → tạo hợp đồng → ký → xác nhận tổng tiền
    → [thu chi hộ] / [hồ sơ vay] → bàn giao → Customer Progress / analytics
```

Đây là thứ tự dễ trình bày, không phải mọi bước đều bắt buộc ở code: không cần hoàn tất lái thử mới được lập báo giá; tạo hợp đồng chấp nhận reservation active còn hạn dù đang `PENDING_DEPOSIT`, nhưng ký/xác nhận tiền cần `LOCKED` và deposit reference. Các hồ sơ đăng ký/vay là nhánh riêng, không tự đưa vào tổng hợp đồng.

| Đối tượng | Chuyển trạng thái thực hiện qua API hiện tại |
|---|---|
| Lead | Tạo `NEW`; từ một trạng thái mở có thể tiến tới trạng thái mở sau nó hoặc `LOST`; `WON` qua ký hợp đồng |
| Lái thử | `SCHEDULED → COMPLETED` hoặc `CANCELLED`; không mở lại bằng API status |
| Promotion | Tạo `DRAFT`; activate từ `DRAFT/PAUSED → ACTIVE`; pause `ACTIVE → PAUSED` |
| Báo giá | `DRAFT → APPROVED` tự động nếu trong hạn mức; hoặc `DRAFT → PENDING → APPROVED/REJECTED` |
| Reservation | Tạo `PENDING_DEPOSIT`; cọc → `LOCKED`; hoàn tất bàn giao → `CONVERTED_CONTRACT`; hủy/hết hạn theo điều kiện |
| Contract | Tạo `DRAFT`; thanh toán một phần → `DEPOSITED`, đủ → `FULLY_PAID`; ký là field `signedAt` riêng |
| Thu chi hộ | Tạo `PREPARING`; API status Sales chỉ cho `PREPARING → SUBMITTED` |
| Vay | `PREPARING → SUBMITTED → UNDER_REVIEW → APPROVED/REJECTED`; Manager hủy từ `PREPARING/SUBMITTED` |
| Handover | Tạo `DRAFT`; complete → `COMPLETED` |

Enum có `DISBURSED`, `CANCELLED`, `PROCESSING`, `SETTLED`, v.v. không đồng nghĩa Sales có API ghi mọi trạng thái đó. Không dựng endpoint theo tên enum.


### Điểm chuyển phiên khi trình diễn

| Role đang làm | Hoàn thành bước | Chuyển tới | Dữ liệu chuyển tiếp |
|---|---|---|---|
| Staff | Báo giá PENDING | Manager | quotationId, số tiền/discount, Lead/variant |
| Manager | Báo giá APPROVED | Staff | quotationId còn hiệu lực |
| Staff | Reservation PENDING_DEPOSIT | Cashier | reservationId và reference cọc fixture đã chuẩn bị |
| Cashier | Reservation LOCKED | Staff | reservationId đã xác nhận cọc; không chuyển token |
| Staff | Contract đã tạo/ký | Cashier | contractId, totalPrice, paidAmount hiện tại |
| Staff | Dossier SUBMITTED | Manager | contractId/dossierId, thông tin đề nghị vay |
| Cashier | Contract FULLY_PAID | Staff | contractId; vẫn cần PDI PASSED trước complete |
| Staff | Handover COMPLETED | Customer | contractId/handoverId thuộc Customer đã bind user |
| Cả nhóm | Có đủ dữ liệu fixture | GM/Manager | Khoảng cohort để đối chiếu analytics |

Mỗi role dùng tài khoản/token riêng. Có thể mở các cửa sổ trình duyệt riêng hoặc dùng biến token riêng trong request collection. Không dùng một token Manager cho tất cả thao tác, đặc biệt xác nhận tiền.

<a id="role-staff"></a>

## 4. Sales Staff — CAR_SALES_STAFF

**Mục tiêu:** phụ trách khách từ Lead đến bàn giao. **Đầu vào:** token Staff A, contact/catalog/VIN fixture và bộ ID do API trả. Staff B dùng kiểm ownership hoặc nhận phân công, không dùng chung token với A.

### Thứ tự thực hiện của Staff

| Bước | Công việc | Luồng chi tiết | Điểm dừng/chuyển role |
|---|---|---|---|
| S01 | Đọc model/variant, tạo Lead và xem AI | 02–04 | Lưu leadId, owner, score/temperature và provenance |
| S02 | Đọc/lọc/sửa, chăm sóc, tiến trạng thái hoặc LOST | 05–07 | Không tự WON, không tự phân công |
| S03 | Tạo/tra Customer hoặc preview/chuyển từ Lead | 09–11 | Match ngoài scope cần Manager xử lý |
| S04 | Upload GPLX, tạo/đổi lịch, đọc ảnh, hoàn tất/feedback | 12–16 | Đổi Staff phụ trách lịch cần Manager |
| S05 | Tạo draft báo giá, áp/gỡ promotion đã có, submit | 18–20 | PENDING chuyển Manager; APPROVED đi tiếp |
| S06 | Giữ VIN hoặc hủy PENDING_DEPOSIT | 21–23 | Gia hạn/hủy LOCKED chuyển Manager; cọc chuyển Cashier |
| S07 | Tạo/sửa phương thức/ký contract | 24–26 | Ký cần cọc đã xác nhận; thu tiền chuyển Cashier |
| S08 | Lập/nộp expense; lập/nộp dossier nếu FINANCING | 29–32 | Không ghi thực thu/chi/giải ngân; dossier chuyển Manager |
| S09 | Đọc FULLY_PAID, tạo/sửa/complete bàn giao | 33–35 | Complete cần PDI PASSED; sau đó Customer đọc |

Staff được GET `/leads/assignees` và `/leads/{leadId}/assignments` trong scope, nhưng chỉ Manager được đổi assignment. Dùng [Luồng 08](#luong-08) để tra response lịch sử, không thực hiện PATCH bằng token Staff. Quyền đọc bàn giao nội bộ theo owner hợp đồng: [Luồng 35](#luong-35).

<a id="luong-02"></a>

### Luồng 02 — Lấy model/variant trước khi tạo hồ sơ

```http
GET /api/v1/sales/vehicle-catalog/models
GET /api/v1/sales/vehicle-catalog/models/{{modelId}}/variants
Authorization: Bearer {{staffToken}}
```

Staff/Manager/GM đọc; chọn model rồi variant từ response, đối chiếu tên/giá/ID. Không dùng danh mục mẫu frontend làm nguồn cho ID. Đây không phải API list kho VIN và không có API Sales để ghi PDI/kho xe.

Ở profile dev, adapter đọc catalog DB `mekong_vehicle` trên cùng host DB với Sales qua pool riêng read-only. Catalog 8 model/32 variant không mở rộng capability AI mặc định 1–3. Khi adapter/cấu hình không sẵn sàng, ghi rõ chưa chạy được bước phụ thuộc, không ánh xạ ID bằng tay.

<a id="luong-03"></a>

### Luồng 03 — Tạo Lead có contact riêng

**Actor:** Staff A; Manager cũng được nhưng phải gửi `assignedSalesStaffId` của nhân viên active. Staff phải **bỏ hẳn** field này, kể cả không gửi null; service phát hiện field được cung cấp sẽ trả 400.

```http
POST /api/v1/sales/leads
Content-Type: application/json
Authorization: Bearer {{staffToken}}

{
  "contactFullName": "DEMO Sales 20261215",
  "contactPhone": "{{demoPhone}}",
  "contactEmail": "sales-demo@example.test",
  "contactAddress": "Dia chi fixture",
  "interestedModelId": 1,
  "source": "SHOWROOM_DIRECT",
  "budgetMin": 700000000,
  "budgetMax": 1000000000,
  "priority": "HIGH"
}
```

1. DTO yêu cầu `interestedModelId` số nguyên dương và source hợp lệ. Phải có `customerId` **hoặc** tên và SĐT riêng; tên tối đa 160, phone 9–15 chữ số và dấu `+` tùy chọn, email tối đa 128, địa chỉ tối đa 500.
2. Service xác định owner, kiểm active Sales Staff qua directory, kiểm quyền trên Customer nếu có liên kết.
3. Budget nullable; nếu có phải không âm, tối đa `9999999999999.99`, tối đa 2 chữ số thập phân có nghĩa, min ≤ max.
4. AI được gọi trước transaction INSERT. Sau đó cấp mã `LEAD-<năm UTC>-<số thứ tự>`, tạo Lead `NEW`, ghi actor, contact, budget, priority và metadata AI.
5. Chỉ retry tối đa 5 lần cho xung đột unique mã Lead, không gọi AI lại trong các retry này. Hết retry trả `LEAD_CODE_GENERATION_FAILED`.
6. Kỳ vọng 201. Lưu `data.id`, `leadCode`; GET detail/list để xác nhận lại.

Source được hỗ trợ ở enum: `WEB_PORTAL`, `SHOWROOM_DIRECT`, `HOTLINE`, `FACEBOOK`, `EVENT`, `SHOWROOM`, `WEBSITE`, `PHONE`, `REFERRAL`, `OTHER`. Priority: `LOW`, `NORMAL`, `HIGH`, `URGENT`; không thêm nhãn tùy ý.

**Nhánh tạo từ Customer có sẵn:** gửi `customerId` thuộc scope thay contact riêng; service lấy snapshot tên/SĐT/email/địa chỉ từ Customer. `customerId` tồn tại chưa đồng nghĩa đã ghi sự kiện chuyển Customer; summary `customer` chỉ được expose sau chuyển đổi tường minh.

**Case bị chặn:** Manager thiếu owner; Staff gửi owner; người nhận inactive/sai role; Customer ngoài scope; thiếu contact và Customer; budget đảo; field lạ hoặc client cố gán score/status. Không dùng request này để nhập điểm AI từ frontend.

<a id="luong-04"></a>

### Luồng 04 — Giải thích và kiểm kết quả AI

`LeadScoringClient` gọi `POST /api/ai/lead-score`; correlation UUID của inference độc lập với UUID Lead chưa được tạo. Payload không gửi contact/PII; có source, model ID, budget/ratio và các giá trị khởi tạo cho Lead mới.

| Điều kiện | `aiScoringStatus` | Điểm cần trình bày |
|---|---|---|
| Tắt cấu hình AI | `DISABLED` | Không gọi HTTP |
| Model ngoài allowlist, ví dụ 4–8 mặc định | `UNSUPPORTED_INPUT` | Không gọi HTTP; không đổi model để ép chấm |
| Thiếu dữ liệu cần thiết, ví dụ min/max budget | `INSUFFICIENT_DATA` | Không gọi HTTP |
| Response hợp lệ | `SCORED` | Probability 0..1 ×100, HALF_UP scale 2; level hợp lệ và model version |
| Upstream trả HTTP 400/422 | `UNSUPPORTED_INPUT` | Lead vẫn có thể tạo, không coi là SCORED |
| Lỗi mạng/timeout hoặc HTTP lỗi khác theo client | `UNAVAILABLE` | Lead vẫn có thể tạo, đọc status cụ thể từ response |
| Body/correlation/probability/level/version không hợp lệ | `INVALID_RESPONSE` | Không trình bày response lỗi thành inference hợp lệ |
| Dữ liệu Lead cũ chưa có provenance | `NOT_SCORED` | Điểm cũ không chứng minh được chấm bởi model hiện tại |

Response Lead dùng tên field **`score` và `temperature`**, kèm `aiScoringStatus`, `aiModelVersion`, `aiScoredAt`; đừng gọi nhầm response field là `aiScore`/`aiClassification` từ tên cột DB hoặc query filter. Chỉ diễn giải score/temperature là AI xác minh khi `SCORED`.

Timeout mặc định connect/read 500/1500 ms; không retry HTTP. `SALES_AI_SUPPORTED_MODEL_IDS` mặc định `1,2,3`. Sửa Lead, thêm activity hoặc hoàn tất lái thử không tự chấm lại. Không có API rescore riêng ở inventory hiện tại. Case AI chết/timeout diễn tập trên môi trường riêng, không tự tắt AI đang phục vụ nhóm.

<a id="luong-05"></a>

### Luồng 05 — Đọc, lọc và sửa Lead

```http
GET /api/v1/sales/leads?page=1&pageSize=20&sort=createdAt,desc
GET /api/v1/sales/leads/{{leadId}}
PATCH /api/v1/sales/leads/{{leadId}}
Content-Type: application/json

{"budgetMin":750000000,"budgetMax":1050000000,"priority":"HIGH","nextFollowUpDate":"{{futureAt}}"}
```

List hỗ trợ `status`, `source`, `priority`, `aiClassification`, `customerId`, `q`, `overdue`, `assignedSalesStaffId`, `unassignedOnly`. Sort: `createdAt`, `nextFollowUpDate`, `aiScore` + asc/desc. Staff bị ép owner và không được gửi `assignedSalesStaffId`/`unassignedOnly`, kể cả cố lọc chính mình. `unassignedOnly=true` không kết hợp assigned ID. `q` hiện tìm tên/SĐT contact riêng hoặc Customer liên kết, không có điều kiện tìm leadCode trong `LeadSpecifications`. `overdue=true` là follow-up trước cutoff hiện tại và Lead chưa WON/LOST.

PATCH chỉ thay các field được cung cấp: `interestedModelId`, `source`, `budgetMin`, `budgetMax`, `priority`, `lastContactDate`, `nextFollowUpDate`, `contactFullName`, `contactPhone`, `contactEmail`. Không có PATCH `contactAddress`, owner, status, AI hoặc mã qua endpoint này. Contact không cho patch khi Lead đã có `customerId`; cần xử lý hồ sơ đúng nguồn, không dùng endpoint này ghi đè snapshot tùy ý.

Giá trị budget/date nullable theo DTO từng field; bỏ field khác với gửi null. Service tránh save khi giá trị không đổi. Đọc lại `updatedAt`, contact/budget sau PATCH. Không suy sửa budget sẽ cập nhật AI.

<a id="luong-06"></a>

### Luồng 06 — Tiến trạng thái và đánh dấu LOST

```http
PATCH /api/v1/sales/leads/{{leadId}}/status
Content-Type: application/json

{"status":"CONTACTED"}
```

Thứ tự trạng thái mở: `NEW`, `CONTACTED`, `TEST_DRIVEN`, `NEGOTIATING`. Code cho **tiến tới trạng thái phía sau**, có thể bỏ qua bước; không chỉ cho cạnh kề nhau. Không cho lùi hoặc gửi cùng trạng thái như một no-op.

Nhánh mất khách trên fixture riêng:

```json
{"status":"LOST","lostReason":"Khach dung nhu cau trong buoi demo"}
```

LOST bắt buộc lý do tối đa 500; gửi lostReason với status khác bị chặn. `WON` qua PATCH bị 422 `LEAD_STATUS_REQUIRES_SIGNED_CONTRACT`; trạng thái không hợp lệ trả `LEAD_STATUS_TRANSITION_INVALID`. WON/LOST không được mở lại bằng API status hiện có.

<a id="luong-07"></a>

### Luồng 07 — Ghi chăm sóc và cập nhật lịch follow-up

```http
POST /api/v1/sales/leads/{{leadId}}/activities
Content-Type: application/json

{
  "activityType":"CALL",
  "summary":"Xac nhan nhu cau va ngan sach",
  "details":"Noi dung fixture cho buoi demo",
  "outcome":"Hen tu van tiep",
  "nextActionAt":"{{futureAt}}"
}
```

1. Staff owner/Manager tạo; GM chỉ đọc. Có thể bỏ `occurredAt` để DB ghi thời gian, hoặc gửi offset timestamp thực tế.
2. `summary` bắt buộc, tối đa 300; outcome tối đa 300. Type: `CALL`, `EMAIL`, `MEETING`, `CONSULTATION`, `TEST_DRIVE`, `NOTE`, `FOLLOW_UP`, `STATUS_CHANGE`.
3. Thời điểm activity không vượt future skew mặc định 5 phút; next action phải sau occurred time. Lỗi tương ứng `ACTIVITY_IN_FUTURE`, `NEXT_ACTION_NOT_AFTER_ACTIVITY`.
4. Tạo bản ghi `lead_activities`; các loại tiếp xúc trực tiếp (`CALL/EMAIL/MEETING/CONSULTATION/TEST_DRIVE`) có thể tăng `lastContactDate` nếu mới hơn.
5. Follow-up chỉ được cập nhật khi activity đủ mới theo logic latest activity; activity cũ không ghi đè lịch mới. WON/LOST vẫn có thể lưu activity nhưng service không cập nhật lịch contact/follow-up của Lead đóng.
6. `GET /leads/{leadId}/activities?page=1&pageSize=20` đọc lại; có filter `activityType`, `from`, `to`. Không có PATCH/DELETE activity trong bộ API hiện tại.

<a id="luong-09"></a>

### Luồng 09 — Tạo, tìm và sửa Customer trực tiếp

```http
POST /api/v1/sales/customers
Content-Type: application/json

{
  "fullName":"DEMO Customer 20261215",
  "phone":"{{demoPhone}}",
  "email":"customer-demo@example.test",
  "identityNumber":"DEMO20261215",
  "address":"Dia chi fixture",
  "preferredContactMethod":"PHONE",
  "consentMarketing":false
}
```

Tên/phone bắt buộc; giới hạn tương tự contact Lead, identityNumber tối đa 32. `preferredContactMethod`: `PHONE`, `EMAIL`, `SMS`, `OTHER`; consent là boolean. Phone/identity number trùng trả 409 `CUSTOMER_CONFLICT`, gồm xử lý unique race ở DB. Staff tạo được gán `salesStaffId` của chính mình; không tự bind `userId` Identity qua request này. Manager tạo không tự lấy một Staff làm owner.

1. Lưu Customer ID từ 201.
2. GET `/customers?q=DEMO&page=1&pageSize=20&sort=fullName,asc`; GET `/customers/{customerId}`.
3. GET `/customers/resolve?phone={{demoPhone}}` bằng Staff/Manager; response `data.customerId` hoặc null nếu không có trong scope. GM/Cashier đọc Customer thường nhưng không có quyền resolve theo controller WRITE.
4. PATCH `/customers/{customerId}` chỉ các field hồ sơ phía trên. Bỏ field giữ nguyên; optional field có thể xóa theo DTO. Không truyền user ID, owner hoặc timestamp do client tự quản.
5. GET lại để xác nhận. Không giả định sửa Customer tự đồng bộ tất cả contact Lead đã snapshot; code tạo Lead/chuyển đổi có luồng riêng.

Không có DELETE Customer trong inventory. Customer được Staff nhìn thấy nếu owner trực tiếp hoặc có Lead liên quan được giao theo query repository.

<a id="luong-10"></a>

### Luồng 10 — Chuyển Lead thành Customer mới

**Điều kiện:** Lead thuộc scope, không LOST, đủ tên/phone hoặc có Customer link; tạo fixture không trùng contact Customer đang có.

```http
GET /api/v1/sales/leads/{{leadId}}/customer-matches
POST /api/v1/sales/leads/{{leadId}}/convert-to-customer
Content-Type: application/json

{"createNew":true}
```

1. Preview đối chiếu phone chuẩn hóa khoảng trắng, email lowercase và Customer link đã có. Nếu có match ngoài quyền của Staff, response không lộ danh sách và báo `matchesRequireManager`.
2. Nếu không có match và không cần Manager, gửi `createNew:true`.
3. Transaction khóa Lead, kiểm lại match, tạo Customer từ contact Lead, owner Customer là Staff được giao trên Lead.
4. Cùng transaction gán `customerId`, `customerConvertedAt`, `customerConvertedBy` lên Lead.
5. Response 200, không phải endpoint create Customer 201; đọc lại Lead để thấy summary `customer` được expose và GET Customer vừa tạo.

<a id="luong-11"></a>

### Luồng 11 — Gắn Customer đã có, giải quyết match và replay

```json
{"customerId":"{{customerId}}","createNew":false}
```

Phải chọn một ID từ preview được phép; không gắn UUID tùy ý. Request chọn đúng **một** nhánh: có customerId XOR createNew=true. Có match mà vẫn createNew trả `CUSTOMER_MATCH_REQUIRES_SELECTION`; ID không khả dụng trả `CUSTOMER_MATCH_NOT_AVAILABLE`; có match ngoài scope trả `CUSTOMER_MATCH_REQUIRES_MANAGER`; Lead thiếu contact trả `LEAD_CONTACT_INCOMPLETE` khi không có link hỗ trợ; LOST trả `LEAD_NOT_ELIGIBLE_FOR_CUSTOMER`.

Lead đã chuyển đổi có thể trả lại hồ sơ hiện tại khi gọi lại request hợp lệ; không tạo Customer mới. Không gán metadata chuyển đổi bằng seed/backfill contact. Một Lead đã liên kết legacy vẫn cần hiểu khác biệt giữa `customerId` và sự kiện chuyển đổi tường minh.

<a id="luong-12"></a>

### Luồng 12 — Upload ảnh GPLX private

**Actor:** Staff có quyền Lead hoặc Manager. Cần cờ test drive + storage, bucket Sales private khác Workshop, IAM riêng, endpoint storage, public origin HTTPS đúng cấu hình.

```http
POST /api/v1/sales/test-drives/license-images
Authorization: Bearer {{staffToken}}
Content-Type: multipart/form-data

leadId = {{leadId}}
file = <tep JPEG/PNG tren may trinh dien>
```

Không tự đặt boundary khi dùng Postman hoặc `curl -F`. Service kiểm quyền và Lead không WON/LOST, đọc file có giới hạn, kiểm MIME/magic bytes, decode và kích thước ảnh; đổi đuôi file không vượt được kiểm tra.

- Mặc định tối đa 5 MiB, chiều rộng/cao 8.000 pixel, tổng 25 triệu pixel.
- Lỗi: rỗng 400 `TEST_DRIVE_LICENSE_IMAGE_EMPTY`; loại không hỗ trợ 415 `TEST_DRIVE_LICENSE_IMAGE_UNSUPPORTED_MEDIA_TYPE`; quá lớn 413; ảnh hỏng/MIME không khớp/dimension không hợp lệ 422.
- Thiếu storage/public origin hoặc storage lỗi: 503 `STORAGE_SERVICE_UNAVAILABLE`; gate tắt là lỗi feature riêng.

Kỳ vọng 201 có `imageId`, `licenseImageUrl`, `contentType`, `sizeBytes`. URL là endpoint **Sales có auth**, không phải URL public bucket MinIO. Lưu nguyên `licenseImageUrl` để tạo lịch. Upload thành công rồi tạo lịch lỗi không có transaction chung rollback object; không tự upload lại nhiều lần nếu vẫn dùng ảnh đó. Không có API xóa ảnh trong inventory hiện tại.

<a id="luong-13"></a>

### Luồng 13 — Tạo lịch lái thử

```http
POST /api/v1/sales/test-drives
Content-Type: application/json

{
  "leadId":"{{leadId}}",
  "vin":"{{vinTestDrive}}",
  "appointmentDate":"{{futureAt}}",
  "licenseImageUrl":"{{licenseImageUrl}}"
}
```

1. Lead phải đã được giao, chưa WON/LOST, Staff gọi phải có quyền. Nhân viên lịch lấy từ owner Lead, không nhận `salesStaffId` trong body create. Customer ID có thể null.
2. Thời điểm phải sau now. **Backend policy hiện tại không đặt khung 08:00–18:00 như một số demo Mobile.**
3. Vehicle phải có status **`TEST_DRIVE` hoặc `DISPLAY`** và PDI **`PASSED` hoặc `PENDING`**. Không nhầm với cổng bàn giao bắt buộc PASSED.
4. Managed URL ảnh cần đúng Lead/origin/path, object tồn tại/type/size hợp lệ. URL http/https ngoài namespace còn được giữ theo đường tương thích legacy; không coi đó là đã upload an toàn hoặc ảnh có thể proxy đọc qua endpoint mới.
5. Trong transaction: khóa Lead, advisory lock VIN/Staff, kiểm lại thời gian và xung đột, lưu `SCHEDULED`, `endAt = start + slotMinutes` (mặc định 60).
6. Kỳ vọng 201; lưu appointment ID. Tạo/đổi lịch trùng VIN hoặc Staff trả 409 `TEST_DRIVE_CONFLICT`, `details.type` là `vin` hoặc `salesStaff`.

<a id="luong-14"></a>

### Luồng 14 — Staff đọc và đổi lịch lái thử

GET list hỗ trợ `leadId`, `customerId`, `salesStaffId`, `vin`, `status`, `from`, `to`, page/pageSize và `sort=appointmentDate,asc|desc`. Staff không được truyền salesStaffId; response có `endAt`, contact/Customer theo dữ liệu và bốn field xe nullable `modelId`, `modelName`, `variantId`, `variantName` lấy batch lookup.

```http
PATCH /api/v1/sales/test-drives/{{appointmentId}}
Content-Type: application/json

{"appointmentDate":"{{futureAt}}","vin":"{{vinTestDrive}}"}
```

Chỉ lịch `SCHEDULED` được chỉnh; fields là VIN, appointmentDate, licenseImageUrl. Đổi schedule kiểm Vehicle/thời gian/conflict; giá trị không đổi tránh save. Không nhận Lead/owner/status/feedback tại endpoint PATCH chung. Concurrent change không ổn định sau retry có thể trả 409 `TEST_DRIVE_CONCURRENT_CHANGE`.

Đổi nhân viên lịch chuyển [Manager](#luong-14-manager); Staff không tự gọi assignment.

<a id="luong-15"></a>

### Luồng 15 — Đọc ảnh theo Lead hoặc theo lịch

| Endpoint | Scope Staff | Mục đích |
|---|---|---|
| GET `/test-drives/license-images/{leadId}/{imageId}` | Owner **Lead** | Đọc ảnh trong namespace của Lead |
| GET `/test-drives/{id}/license-image` | Owner **lịch** | Chỉ đọc đúng ảnh đang gắn với lịch |

Manager/GM có quyền đọc; Cashier/Customer không có quyền ảnh. Sau khi đổi owner lịch sang B, B có thể đọc đúng ảnh lịch theo endpoint lịch nhưng không vì thế được đọc mọi ảnh của Lead A. URL ngoài namespace legacy qua endpoint lịch trả 422 `TEST_DRIVE_LICENSE_IMAGE_EXTERNAL_URL_UNSUPPORTED`; service không fetch URL tùy ý.

Kiểm binary content type JPEG/PNG, `Cache-Control: no-store`, `X-Content-Type-Options: nosniff` và không cho anonymous MinIO đọc ảnh Sales. Sai Lead/object trả lỗi Lead mismatch/not found tương ứng; browser phải fetch có Bearer token, không chỉ gắn URL vào `<img>` rồi bỏ auth.

<a id="luong-16"></a>

### Luồng 16 — Hoàn tất/hủy và feedback

```http
PATCH /api/v1/sales/test-drives/{{appointmentId}}/status
Content-Type: application/json

{"status":"COMPLETED"}
```

Hoặc `CANCELLED` trên fixture khác. Chỉ từ SCHEDULED sang COMPLETED/CANCELLED; không reopen và không coi cùng status là replay no-op. Policy status hiện không kiểm đã đến giờ hẹn mới được COMPLETE; không mô tả thêm điều kiện không có trong code.

Feedback chỉ khi COMPLETED:

```http
PATCH /api/v1/sales/test-drives/{{appointmentId}}/feedback
Content-Type: application/json

{"feedbackNotes":"Khach hai long sau buoi lai thu"}
```

Field phải được cung cấp, tối đa 1.000; null/blank chuẩn hóa thành null theo DTO. Cùng feedback là no-op. Chưa completed trả `TEST_DRIVE_FEEDBACK_NOT_ALLOWED`. Hoàn tất lịch không tự cập nhật Lead TEST_DRIVEN hoặc gọi AI; dùng API Lead status riêng nếu nghiệp vụ cần.

<a id="luong-18"></a>

### Luồng 18 — Tạo và sửa báo giá nháp

```http
POST /api/v1/sales/quotations
Content-Type: application/json

{
  "leadId":"{{leadId}}",
  "variantId":1,
  "basePrice":1000000000,
  "discountAmount":0,
  "accessoriesAmount":10000000,
  "registrationFeeEstimated":120000000,
  "insuranceEstimated":15000000,
  "validUntil":"{{validUntil}}"
}
```

Thay variant và giá bằng dữ liệu demo đã chốt; đây là số minh họa phép tính, không khẳng định giá catalog hiện tại. Lead được giao, chưa WON/LOST; caller đúng scope. Variant phải tồn tại theo Vehicle client. `basePrice` là giá request; code kiểm variant tồn tại, **không tự thay basePrice bằng listedPrice**.

Tiền không âm, base >0, discount ≤base; tổng:

```text
totalAmount = basePrice - discountAmount + accessoriesAmount
              + registrationFeeEstimated + insuranceEstimated
Ví dụ nháp chưa giảm: 1.000.000.000 + 10.000.000 + 120.000.000 + 15.000.000
                   = 1.145.000.000
```

Các khoản không gửi mặc định 0; validUntil có thể null, nếu có phải tương lai. Kỳ vọng 201, DRAFT, mã báo giá/version từ server; lưu quotationId. PATCH `/quotations/{id}` sửa field tài chính/variant/validUntil khi DRAFT, owner không đổi. No-op khi giá trị thực không đổi. Không có API sửa báo giá đã submit/approve/reject về DRAFT trong inventory hiện tại.

<a id="luong-19"></a>

### Luồng 19 — Áp/gỡ promotion và snapshot

```http
POST /api/v1/sales/quotations/{{quotationId}}/apply-promotion
Content-Type: application/json

{"promotionId":"{{promotionId}}"}
```

1. Báo giá DRAFT, chưa hết hạn. Chọn promotion ACTIVE, đã tới startAt, chưa tới endAt, đúng variant/model terms.
2. Nếu đang có manual discount >0 mà chưa có promotion snapshot, trả `MANUAL_DISCOUNT_PRESENT`; cần xử lý manual discount trước.
3. AMOUNT lấy số tiền; PERCENT tính `base×percent/100`, HALF_UP scale 2, rồi áp max_discount nếu có. Discount không vượt base.
4. Ghi `promotionId`, `promotionCodeSnapshot`, `promotionDiscountAmount`, `promotionAppliedAt`, `promotionSnapshot`; snapshot chứa phiên bản schema, terms/giá/variant/model/code và số giảm.
5. Chỉ giữ một promotion; áp promotion khác thay bộ snapshot nếu hợp lệ, không cộng chồng. Replay cùng promotion trên draft còn hạn trả dữ liệu hiện tại, không tự tính lại bằng ưu đãi mới.
6. Khi có snapshot, không đổi variant/base/manual discount sang giá trị khác bằng PATCH (`QUOTATION_PROMOTION_LOCKED`); các khoản phụ kiện/phí/bảo hiểm theo code vẫn xử lý riêng.

Gỡ: `POST /quotations/{id}/remove-promotion`, body `{}` hoặc bỏ body. Chỉ draft còn hạn; xóa snapshot, discount về 0 và tính lại tổng, không khôi phục manual discount cũ. Không có promotion thì no-op.

Với ví dụ base 1 tỷ, giảm 5% nhưng cap 30 triệu: giảm 30 triệu, total báo giá 1,115 tỷ. Đây là phép tính minh họa, chưa phải response đã chạy.

<a id="luong-20"></a>

### Luồng 20 — Staff submit báo giá và chờ quyết định nếu cần

```http
POST /api/v1/sales/quotations/{{quotationId}}/submit
Content-Type: application/json

{}
```

Service kiểm DRAFT, Lead còn hợp lệ, hạn báo giá; nếu có promotion thì khóa/kiểm lại hiệu lực, terms và discount so snapshot. Snapshot lệch → `PROMOTION_SNAPSHOT_MISMATCH`; promotion pause/hết hạn có thể làm submit bị chặn.

`requiresManagerApproval = discountAmount > basePrice × staffDiscountLimitPercent /100`. Mặc định cấu hình hạn mức **0%**, không phải 20 triệu cố định. Không discount có thể submit thành APPROVED ngay; có discount vượt ngưỡng chuyển PENDING. Auto-approved có approvedAt nhưng không giả Manager ID.

GET list/detail kiểm approvalStatus và các khoản tiền. Filter list: leadId, salesStaffId, variantId, approvalStatus, requiresManagerApproval; Staff không gửi salesStaffId. Sort createdAt/totalAmount/basePrice. Không có DELETE quotation.

Nếu PENDING, chuyển quotationId tới [Manager duyệt/từ chối](#luong-20-manager); APPROVED thì tiếp tục giữ VIN.

<a id="luong-21"></a>

### Luồng 21 — Tạo phiếu giữ VIN trong kho hoặc xe đang về

```http
POST /api/v1/sales/vin-reservations
Content-Type: application/json

{"leadId":"{{leadId}}","quotationId":"{{quotationId}}","vin":"{{vinStock}}","holdType":"STOCK_HOLD"}
```

Staff trong scope báo giá hoặc Manager. Báo giá APPROVED, còn hạn nếu có, leadId khớp và Lead chưa WON/LOST. VIN variant phải bằng quotation variant (`VIN_VARIANT_MISMATCH` nếu lệch).

| holdType | Vehicle status được chấp nhận |
|---|---|
| `STOCK_HOLD` (mặc định nếu bỏ) | `IN_WAREHOUSE` hoặc `DISPLAY` |
| `PRE_ORDER_INCOMING` | `INCOMING` |

Không dùng `IN_STOCK`/`HOLD` từ nhãn mock FE làm giá trị nguồn Vehicle cho policy. Tạo giữ VIN không yêu cầu PDI PASSED như bàn giao.

Service khóa quotation và advisory VIN, kiểm contract hiện có, expire pending đủ điều kiện của VIN, chặn quotation đã có active reservation và VIN bị giữ active. Tạo `PENDING_DEPOSIT`, owner lấy từ quotation, hạn mặc định 2.880 phút (48 giờ). Kỳ vọng 201, lưu reservationId; GET detail/list đọc lại.

Lỗi chính: 422 `QUOTATION_NOT_APPROVED`, `QUOTATION_EXPIRED`, `LEAD_NOT_ELIGIBLE_FOR_RESERVATION`, `VEHICLE_NOT_AVAILABLE_FOR_RESERVATION`; 409 `VIN_ALREADY_RESERVED`, `VIN_ALREADY_CONTRACTED`, `QUOTATION_ALREADY_HAS_ACTIVE_RESERVATION`; 503 Vehicle không khả dụng. Không có tổng tiền cọc trong body tạo giữ VIN.

<a id="luong-22"></a>

### Luồng 22 — Tranh chấp VIN và đọc trạng thái

Chuẩn bị **hai** Lead/báo giá đủ điều kiện và đúng variant cho hai Staff; cùng gửi giữ một VIN. Kỳ vọng chỉ một active hold được tạo, yêu cầu còn lại conflict. Nếu cần chứng minh race phải có gửi đồng thời và log thời điểm; hai request tuần tự chỉ chứng minh chặn trùng thông thường.

GET `/vin-reservations` có `status`, `holdType`, `vin`, `leadId`, `quotationId`, `salesStaffId`, `expired`; sort createdAt/expiresAt. Staff bị ép owner, không được salesStaffId. GM/Cashier đọc theo quyền nội bộ. GET không tự chạy job hết hạn; đọc `expiresAt` quá giờ khác với status đã được UPDATE EXPIRED.

<a id="luong-23"></a>

### Luồng 23 — Staff hủy phiếu giữ đang chờ cọc

```http
POST /api/v1/sales/vin-reservations/{{reservationId}}/cancel
Content-Type: application/json

{"reason":"Khach dung giu xe trong fixture"}
```

Staff owner được hủy PENDING_DEPOSIT; LOCKED chỉ Manager. Có contract không CANCELLED thì chặn `RESERVATION_HAS_CONTRACT`; không tự hủy hợp đồng/hoàn cọc kèm theo. Trạng thái terminal không hủy lại như một replay.

Gia hạn hoặc hủy LOCKED chuyển [Manager](#luong-23-manager). Hết hạn thuộc [tác vụ hệ thống](#role-system).

<a id="luong-24"></a>

### Luồng 24 — Tạo hợp đồng từ reservation

```http
POST /api/v1/sales/contracts
Content-Type: application/json

{"reservationId":"{{reservationId}}","paymentMethodExpected":"BANK_TRANSFER"}
```

Staff owner reservation/Manager; payment method `CASH`, `BANK_TRANSFER`, `FINANCING`, `OTHER`, mặc định BANK_TRANSFER.

1. Khóa quotation và reservation; reservation phải active, **còn hạn** (PENDING_DEPOSIT hoặc LOCKED), quotation APPROVED/còn hạn.
2. Reservation/quotation cùng Lead; Lead đã được giao, chưa WON/LOST và có customerId. Không bắt buộc customerConvertedAt để vượt điều kiện customerId.
3. Không có hợp đồng cho reservation hoặc VIN. Service hiện kiểm tồn tại VIN kể cả hợp đồng hủy; không hứa tái sử dụng VIN của contract CANCELLED qua create.
4. Cấp số hợp đồng server, retry riêng xung đột mã tối đa 5 lần; lưu DRAFT, paidAmount ban đầu và snapshot items trong cùng transaction.
5. Kỳ vọng 201; GET detail đọc items. List có thể không kèm items; response confirmation tiền cũng có thể không kèm customer/items, cần GET detail để đọc đầy đủ.

**Công thức hợp đồng:**

```text
contract.totalPrice = quotation.totalAmount - quotation.registrationFeeEstimated
                    = basePrice - discountAmount + accessoriesAmount + insuranceEstimated
```

Phí đăng ký dự tính đi theo hồ sơ thu chi hộ, không nằm trong totalPrice contract. Ví dụ báo giá sau giảm 1.115.000.000, registration 120.000.000 → contract 995.000.000. Snapshot có VEHICLE (giá trừ discount), ACCESSORY nếu >0, INSURANCE nếu >0; tổng lineTotal phải khớp contract. Không có API client thêm/sửa/xóa items riêng.

Case bị chặn: `CONTRACT_ALREADY_EXISTS_FOR_RESERVATION`, `CONTRACT_VIN_ALREADY_USED` (409); `RESERVATION_NOT_ELIGIBLE_FOR_CONTRACT`, `LEAD_WITHOUT_CUSTOMER`, `QUOTATION_NOT_APPROVED`, `QUOTATION_EXPIRED` (422). Tạo hợp đồng không phải no-op khi POST lại.

<a id="luong-25"></a>

### Luồng 25 — Đọc/sửa phương thức thanh toán

GET `/contracts` filter reservationId, quotationId, leadId, customerId, salesStaffId, paymentMethodExpected, contractStatus, q; sort createdAt/totalPrice. Staff không salesStaffId và bị ép owner.

```http
PATCH /api/v1/sales/contracts/{{contractId}}
Content-Type: application/json

{"paymentMethodExpected":"FINANCING"}
```

Chỉ DRAFT; đổi phương thức sau đã ký bị `CONTRACT_ALREADY_SIGNED`. Nếu đang FINANCING và có loan dossier chưa REJECTED/CANCELLED thì không đổi ra phương thức khác (`LOAN_DOSSIER_EXISTS`). Cùng phương thức trả hiện tại khi điều kiện endpoint cho phép. Không sửa giá, paidAmount, status, signedAt, VIN hoặc Customer bằng PATCH contract.

<a id="luong-26"></a>

### Luồng 26 — Ký hợp đồng và đánh dấu Lead WON

```http
POST /api/v1/sales/contracts/{{contractId}}/sign
Content-Type: application/json

{}
```

1. Staff owner/Manager. Contract không CANCELLED; handover chưa completed ở lần ký đầu.
2. Reservation phải `LOCKED`, có depositId, cùng VIN/Lead; không đủ → `DEPOSIT_NOT_CONFIRMED` hoặc `CONTRACT_RESERVATION_MISMATCH`.
3. Khóa theo contract → handover → reservation; Lead được khóa khi cập nhật WON. `signedAt` lấy DB clock, không nhận actor/thời gian ký từ body.
4. Ghi signedAt và Lead WON cùng transaction; **không tự đổi contractStatus sang FULLY_PAID, không tự cộng tiền**.
5. Replay contract đã ký giữ signedAt, trả lại dữ liệu; service vẫn kiểm Lead và có đường bảo đảm WON. Không mô tả replay là kiểm lại toàn bộ điều kiện ký đầu.

Body chỉ rỗng hoặc `{}`; body có field giả chữ ký/thời gian bị 400. Lock timeout có `CONTRACT_LOCK_TIMEOUT`. Không có API hủy hợp đồng hoặc mở lại Lead WON trong inventory hiện tại.

<a id="luong-29"></a>

### Luồng 29 — Lập và sửa hồ sơ dự tính

```http
POST /api/v1/sales/contracts/{{contractId}}/registration-expense
Content-Type: application/json

{
  "taxFeeEstimated":100000000,
  "plateFeeEstimated":20000000,
  "inspectionFeeEstimated":500000,
  "serviceFee":1000000,
  "assignedStaffId":"{{salesStaffAId}}",
  "notes":"Ho so dang ky fixture"
}
```

Staff owner contract/Manager. Contract không CANCELLED ở create; mỗi contract chỉ một hồ sơ, trùng →409 `REGISTRATION_EXPENSE_ALREADY_EXISTS`. Bốn khoản mặc định 0, không âm, scale/range hợp lệ và tổng không vượt max. Staff chỉ tự gán assignedStaffId của mình hoặc bỏ; không suy service này kiểm active assignee giống Lead directory.

Tạo 201, status PREPARING, caseCode server `DKH-...`; estimatedTotal là tổng bốn khoản, ví dụ 121.500.000. Nếu muốn khớp phí báo giá 120 triệu ở ví dụ trước phải nhập tổng đúng kế hoạch; service không tự copy/đồng bộ phí báo giá sang hồ sơ này.

PATCH `/contracts/{contractId}/registration-expense` cùng bộ field; các khoản và assignee chỉ sửa khi PREPARING. Notes xử lý riêng và không bị khóa như các khoản bởi kiểm status này. Cùng giá trị không save. GET theo contract đọc lại.

<a id="luong-30"></a>

### Luồng 30 — Nộp hồ sơ và đọc phần tiền thực tế

```http
PATCH /api/v1/sales/contracts/{{contractId}}/registration-expense/status
Content-Type: application/json

{"status":"SUBMITTED"}
```

Chỉ PREPARING → SUBMITTED ở Sales; không tự mở tiếp PROCESSING/COMPLETED/SETTLED từ enum. Field `totalCollected`, `totalActualSpent`, `refundOrSupplementAmount`, `licensePlateIssued` là read-only trong entity/request Sales; không PATCH giả tiền thực tế/biển số.

Đọc bằng GET `/registration-expenses`, `/registration-expenses/{expenseId}`, `/contracts/{contractId}/registration-expense`. List filter status, contractId, assignedStaffId; Staff không được truyền assignee filter và service ép lọc **assignedStaffId của hồ sơ expense** bằng Staff đang gọi, khác đường by-contract kiểm owner hợp đồng. Hồ sơ có assignee null có thể không xuất hiện trong list Staff dù được đọc qua contract. Chênh lệch generated ở DB theo `COALESCE(total_collected,0) - COALESCE(total_actual_spent,0)`; response nội bộ có thể trả giá trị generated dù actualSpent null, còn Customer Progress chủ động trả chênh lệch null khi actualSpent chưa có. Không dựng số thực thu/chi để “đủ luồng”.

**Điểm cần kiểm riêng từ source:** `RegistrationExpenseService.get(id)` hiện gọi `repo.findById` và không thấy kiểm contract owner trước khi trả. Controller có role check nhưng role không thay ownership. Đường by-contract có owner check. Do đó không ghi PASS bảo mật GET theo expense ID; cần case Staff B đọc expense của A và xử lý bằng một công việc sửa riêng nếu được giao. Lượt tài liệu này không sửa code. Các kiểm contract CANCELLED ở patch/status cũng không đồng nhất với create; không khẳng định khóa mọi action theo điều kiện create.

<a id="luong-31"></a>

### Luồng 31 — Tạo và sửa đề nghị vay

Contract phải `paymentMethodExpected=FINANCING`; không phù hợp →422 `LOAN_NOT_APPLICABLE_FOR_PAYMENT_METHOD`. Chỉ một dossier/contract; tạo trùng →409.

```http
POST /api/v1/sales/contracts/{{contractId}}/bank-loan-dossier
Content-Type: application/json

{
  "bankName":"Ngan hang fixture",
  "applicationReference":"DEMO-LOAN-20261215",
  "loanAmountRequested":500000000,
  "interestRateAnnual":8.5,
  "loanTermMonths":60,
  "notes":"Ho so demo"
}
```

bankName bắt buộc tối đa 160, reference tối đa 120. Requested >0, ≤totalPrice; rate nếu có 0..100 và scale hợp lệ; term nếu có nguyên dương. `guaranteeLetterUrl` là field tùy chọn được lưu; không có API upload thư bảo lãnh riêng và không suy được kiểm HTTPS/private storage như GPLX.

Tạo 201, PREPARING, updatedBy từ auth. PATCH theo contract: PREPARING sửa field hồ sơ; khi SUBMITTED chỉ còn notes/guaranteeLetterUrl theo kiểm field. UNDER_REVIEW/APPROVED/REJECTED/DISBURSED/CANCELLED không editable qua PATCH này. No-op giữ dữ liệu nếu không đổi.

GET list/detail/by-contract kiểm hồ sơ; Staff scope theo contract owner. List có contractId, salesStaffId, status và sort createdAt/updatedAt/status/bankName/loanAmountRequested; DTO list này clamp page/pageSize theo code, không giả định mọi list validation hoàn toàn giống nhau.

<a id="luong-32"></a>

### Luồng 32 — Staff nộp hồ sơ vay và chờ Manager

Sau khi tạo/sửa dossier PREPARING, Staff owner gửi:

```http
PATCH /api/v1/sales/contracts/{{contractId}}/bank-loan-dossier/status
Content-Type: application/json

{"status":"SUBMITTED"}
```

GET lại dossier kiểm SUBMITTED rồi chuyển contractId/dossierId tới Manager. Staff không gửi approval fields/reason ở bước này, không tự đổi UNDER_REVIEW, APPROVED, REJECTED hoặc CANCELLED. Sau SUBMITTED chỉ sửa notes/guaranteeLetterUrl theo policy. Chi tiết xét duyệt ở [phần Manager](#luong-32-manager).


<a id="luong-33"></a>

### Luồng 33 — Tạo biên bản và sửa khi draft

```http
POST /api/v1/sales/contracts/{{contractId}}/vehicle-handover
Content-Type: application/json

{
  "handoverDate":"{{futureAt}}",
  "odometerReading":25,
  "checklistResult":{"exterior":true,"documents":true,"accessories":true},
  "customerSignatureUrl":"https://demo.example.test/signatures/fixture.png"
}
```

URL chữ ký là ví dụ cú pháp; khi diễn tập dùng URL fixture có nguồn thực tế. Backend này kiểm cấu trúc URL, không upload hoặc xác minh nội dung ảnh chữ ký.

Staff owner contract/Manager; require contract FULLY_PAID **và** paidAmount ≥totalPrice. Reservation tồn tại/khớp VIN, không CANCELLED/EXPIRED; service có xử lý riêng trạng thái pending theo hạn và LOCKED/CONVERTED. **PDI chưa được gọi ở bước tạo draft**, được kiểm lúc complete.

Body create bắt buộc đủ bốn field. ODO nguyên ≥0; handoverDate parse offset (không áp policy tương lai của lái thử); checklist object/array không rỗng, tối đa 16 KiB, không có NUL; signature URL http/https có host, không userinfo. Checklist hiện không bắt buộc một schema “mọi mục true”, nên không khẳng định backend kiểm từng mục kỹ thuật cụ thể.

Lần đầu tạo 201 DRAFT. Cùng contract/details gọi lại có thể trả 200 với hồ sơ cũ; khác details trả 409 `HANDOVER_ALREADY_EXISTS`. PATCH `/vehicle-handovers/{id}` thay một phần bốn field khi DRAFT, giữ điều kiện tiền/reservation, cùng giá trị no-op; COMPLETED không được patch.

<a id="luong-34"></a>

### Luồng 34 — Hoàn tất, đồng bộ trạng thái và replay

```http
POST /api/v1/sales/vehicle-handovers/{{handoverId}}/complete
Content-Type: application/json

{}
```

1. Khóa contract → handover → reservation. Kiểm đúng VIN/owner và chưa hoàn tất; completed replay trả hiện tại.
2. Kiểm FULLY_PAID và tiền; checklist/signature hợp lệ; reservation đủ điều kiện.
3. Gọi Vehicle client để đọc PDI **của đúng VIN**. Không có dữ liệu → `HANDOVER_PDI_DATA_MISSING`; chưa PASSED → `HANDOVER_PDI_NOT_PASSED`; upstream lỗi → `VEHICLE_SERVICE_UNAVAILABLE`.
4. Nếu hợp lệ, ghi `pdiPassedSnapshot=true` trên contract và flush trước để DB trigger đọc; chuyển reservation → CONVERTED_CONTRACT; handover → COMPLETED trong transaction.
5. DB trigger là lớp guard bổ sung; không sửa SQL để vượt cổng hoặc dùng nút PDI mock frontend.
6. GET ba hồ sơ đối chiếu: contract vẫn FULLY_PAID/PDI true, reservation converted, handover completed. Ký hợp đồng không phải điều kiện riêng được kiểm ở complete hiện tại; không mô tả một gate signedAt nếu code không kiểm.

Hoàn tất Sales không tự ghi inventory thành SOLD hoặc cập nhật PDI Vehicle; adapter dev chỉ đọc. Không có API cancel handover trong inventory.

<a id="role-manager"></a>

## 5. Sales Manager — SALES_MANAGER

**Mục tiêu:** điều phối nhân viên, quyết định báo giá, promotion, giữ xe và hồ sơ vay. **Đầu vào:** token Manager riêng, Staff active và ID hồ sơ do Staff gửi. Manager đọc Sales theo phạm vi quản trị, ghi nghiệp vụ dùng chung khi endpoint cho phép; không xác nhận tiền thay Cashier.

### Thứ tự thực hiện của Manager

| Bước | Công việc | Kết quả/chuyển tiếp |
|---|---|---|
| M01 | Nhận/tạo Lead, phân công Staff active | Owner mới và assignment history; tự POST Lead phải thêm assignedSalesStaffId |
| M02 | Xử lý Customer match vượt scope Staff | Đọc preview Luồng 10–11, chọn ID hợp lệ hoặc hướng dẫn Staff |
| M03 | Đổi nhân viên lịch lái thử | SCHEDULED chưa bắt đầu, nhân viên mới active và không trùng |
| M04 | Tạo/sửa DRAFT, bật/tạm dừng promotion | Điều kiện/hiệu lực đúng trước khi Staff áp vào báo giá |
| M05 | Nhận PENDING, duyệt/từ chối báo giá | Đọc lại quyết định, chuyển quotationId về Staff |
| M06 | Gia hạn active còn hạn, hủy LOCKED nếu được phép | Chặn hủy khi còn contract, không tự hoàn tiền |
| M07 | Nhận SUBMITTED, xét duyệt/từ chối/hủy dossier | Đúng transition, approved amount/rate/term hợp lệ |
| M08 | Giám sát contract/handover và analytics | Đọc kết quả, không dùng quyền ghi của Cashier |

### Các thao tác Manager dùng chung với Staff

Manager có thể chăm sóc/chuyển trạng thái/chuyển Customer, tạo/sửa Customer, lịch lái thử, lập/apply/submit báo giá, giữ VIN, contract/ký, expense, dossier và bàn giao theo quyền từng endpoint. Dùng request tại [phần Staff](#role-staff), áp scope quản trị; **POST Lead bắt buộc chọn assignedSalesStaffId**, khác quy tắc Staff phải bỏ field này. Owner các hồ sơ tiếp theo lấy từ Lead/báo giá/reservation theo service, không mặc định là Manager đang gọi.

Đọc analytics tại [Luồng 37](#luong-37). Manager không được confirm-deposit/confirm-payment bằng token của mình. Các request riêng của Manager nằm dưới đây.

<a id="luong-08"></a>

### Luồng 08 — Manager phân công Lead và xem lịch sử

```http
GET /api/v1/sales/leads/assignees
PATCH /api/v1/sales/leads/{{leadId}}/assignment
Content-Type: application/json

{"assignedSalesStaffId":"{{salesStaffBId}}","reason":"Chuyen nguoi phu trach cho demo"}
```

Manager khóa Lead, chặn WON/LOST, kiểm active Sales Staff rồi đổi owner và thêm `lead_assignments` gồm owner cũ/mới, Manager, lý do/thời điểm. Gửi cùng owner là no-op sau kiểm điều kiện trạng thái; DTO không nhận null để bỏ phân công. Lý do tùy chọn tối đa 500.

`GET /leads/{leadId}/assignments?page=1&pageSize=20` xác nhận lịch sử. Staff A thử truy cập sau đổi; B thử truy cập owner mới. Không tự đổi owner báo giá/lịch/reservation/contract/Customer. Không có DELETE/archive Lead trong inventory này.

<a id="luong-14-manager"></a>

### Luồng 14 — Manager phân công lại lịch lái thử

```http
PATCH /api/v1/sales/test-drives/{{appointmentId}}/assignment
Content-Type: application/json

{"salesStaffId":"{{salesStaffBId}}"}
```

Kiểm active Sales, lịch SCHEDULED **chưa bắt đầu**, khóa row và advisory VIN/Staff cũ/mới, kiểm trùng lịch Staff mới. Cùng owner là no-op nhưng vẫn phải qua kiểm thời gian/trạng thái và directory. Lịch đã bắt đầu trả `TEST_DRIVE_ALREADY_STARTED`; lịch đóng trả `TEST_DRIVE_NOT_EDITABLE`. Không đổi owner Lead, không thêm bảng audit lịch hoặc tự ghi Lead assignment.

<a id="luong-17"></a>

### Luồng 17 — Manager tạo, sửa và bật/tạm dừng promotion

```http
POST /api/v1/sales/promotions
Content-Type: application/json

{
  "promotionCode":"DEMO-20261215-PERCENT",
  "promotionName":"Uu dai fixture 5 phan tram",
  "description":"Dung cho buoi dien tap",
  "discountType":"PERCENT",
  "discountValue":5,
  "startAt":"{{promotionStart}}",
  "endAt":"{{promotionEnd}}",
  "terms":{"schema_version":1,"applicable_variants":[1],"max_discount":30000000}
}
```

Thay variant 1 bằng ID thật cần demo. Manager-only ghi; Staff/Manager/GM đọc. Tạo 201 với status DRAFT; code tối đa 50, name 160, description 4.000; code trùng → 409 `PROMOTION_CODE_ALREADY_EXISTS`. `endAt > startAt`; discount không âm; PERCENT ≤100, loại còn lại `AMOUNT` là số tiền.

Terms chỉ nhận `schema_version`, `applicable_variants`, `applicable_models`, `max_discount`: version=1; variants array không rỗng gồm số nguyên dương; models tùy chọn là mã uppercase, không phải model ID; max_discount tùy chọn không âm và scale hợp lệ. Field sai/terms sai trả `PROMOTION_TERMS_INVALID`.

1. PATCH `/promotions/{id}` khi DRAFT để sửa nội dung/terms/hiệu lực/discount; không đổi mã bằng PATCH.
2. POST `/promotions/{id}/activate` body `{}` hoặc không body → ACTIVE từ DRAFT/PAUSED nếu chưa hết hạn. ACTIVE chưa chắc đã dùng được nếu chưa tới startAt.
3. POST `/promotions/{id}/pause` → PAUSED từ ACTIVE. Gọi lại activate khi ACTIVE hoặc pause khi PAUSED là no-op theo code.
4. GET `/promotions?activeOnly=true&page=1&pageSize=20` và GET detail. List còn có status/q/sort theo DTO.

Không có API manual set EXPIRED; quá hạn được kiểm khi activate/apply/submit. Không suy có scheduler tự đổi status nếu chỉ hết ngày.

<a id="luong-20-manager"></a>

### Luồng 20 — Manager duyệt hoặc từ chối báo giá PENDING

```http
POST /api/v1/sales/quotations/{{quotationId}}/approve
Content-Type: application/json

{}
```

```http
POST /api/v1/sales/quotations/{{quotationId}}/reject
Content-Type: application/json

{"reason":"Dieu chinh lai muc giam trong fixture"}
```

Phải đang PENDING; actor duyệt/từ chối khác salesStaffId của báo giá. Approve kiểm còn hạn, ghi approvedByManagerId/approvedAt; reject yêu cầu reason không rỗng tối đa 500 và ghi rejectionReason. Không coi submit/approve/reject lặp là no-op.

<a id="luong-23-manager"></a>

### Luồng 23 — Manager gia hạn hoặc hủy phiếu đã khóa

```http
POST /api/v1/sales/vin-reservations/{{reservationId}}/extend
Content-Type: application/json

{"minutes":60,"reason":"Gia han phuc vu dien tap"}
```

`minutes` số nguyên dương, không quá 4.320 phút/lần và hạn tổng không quá 14 ngày từ createdAt theo mặc định. Chỉ reservation active còn hạn; vượt → `RESERVATION_EXTENSION_LIMIT_EXCEEDED`, quá hạn → `RESERVATION_EXPIRED`. DTO nhận reason nhưng service extend hiện dùng minutes và Manager ID, không truyền reason vào phương thức extend; không khẳng định lý do gia hạn đã được lưu.

Manager hủy qua cùng endpoint/body ở [phần hủy phiếu Staff](#luong-23), nhưng có thể xử lý LOCKED nếu các guard cho phép. Có contract chưa hủy vẫn bị chặn; không tạo giao dịch hoàn cọc.

<a id="luong-32-manager"></a>

### Luồng 32 — Manager xét duyệt, từ chối hoặc hủy vay

Đều gọi `PATCH /contracts/{contractId}/bank-loan-dossier/status`:

| Bước | Actor | Body | Điều kiện |
|---|---|---|---|
| Nhận xét duyệt | Manager | `{"status":"UNDER_REVIEW"}` | SUBMITTED |
| Duyệt | Manager | `{"status":"APPROVED","loanAmountApproved":450000000,"interestRateAnnual":8.5,"loanTermMonths":60}` | UNDER_REVIEW; approved >0 và ≤requested; đủ rate/term |
| Từ chối | Manager | `{"status":"REJECTED","reason":"Khong du dieu kien fixture"}` | UNDER_REVIEW; reason bắt buộc, ghi vào notes với tiền tố REJECTED |
| Hủy | Manager | `{"status":"CANCELLED"}` | PREPARING hoặc SUBMITTED |

Không gửi approval fields cho status khác APPROVED; không gửi reason khi target khác REJECTED. Staff không tự approve/reject/cancel bằng endpoint này. Đường duyệt và từ chối phải dùng dossier khác nhau để kiểm đầy đủ; terminal không tự mở lại.

Không có quyền Sales ghi DISBURSED/disbursedAt bằng status; có lỗi `BANK_LOAN_DOSSIER_STATUS_NOT_WRITABLE` theo nhánh tương ứng. APPROVED chưa phải giải ngân và chưa phải tiền được ghi vào paidAmount contract. Không hứa có tích hợp ngân hàng/Finance thực tế chỉ vì dossier đổi trạng thái.

<a id="role-gm"></a>

## 6. Tổng giám đốc — GENERAL_MANAGER

**Mục tiêu:** giám sát dữ liệu và báo cáo, chỉ đọc. Dùng token GM riêng; không kế thừa quyền ghi của Manager.

### Thứ tự thực hiện của GM

| Bước | Request/nhóm dữ liệu | Cách đối chiếu |
|---|---|---|
| G01 | GET Lead, detail, assignees, assignments, activities | Owner, contact, AI/lịch chăm sóc; filter quản trị đúng DTO |
| G02 | GET Customer list/detail | Hồ sơ khách; resolve không thuộc quyền GM theo controller WRITE |
| G03 | GET catalog, lịch lái thử/detail/ảnh | Staff/VIN/time; ảnh chịu gate/auth, không đổi assignment |
| G04 | GET promotion/quotation list/detail | Hiệu lực, snapshot/giá/quyết định duyệt; không ghi |
| G05 | GET reservation/contract list/detail | Hạn giữ, cọc, tiền, signedAt, items contract; không extend/sign/confirm |
| G06 | GET expense/dossier và by-contract | Tách dự tính khỏi thực thu/chi/giải ngân |
| G07 | GET handover list/detail | Đọc nội bộ draft/completed; không tạo/complete |
| G08 | GET hai báo cáo analytics | Theo định nghĩa Luồng 37 phía dưới |

Dùng đường dẫn/query mẫu trong [phụ lục API](#phan-12) với `gmToken`. GM không được `/me/contracts*` chỉ vì đọc được contract quản trị: API `/me` cần role CUSTOMER. Kiểm đối chứng bằng một request ghi trên fixture, token chỉ có GM phải bị từ chối. Không dùng token đa role để kết luận quyền GM-only.

<a id="luong-37"></a>

### Luồng 37 — Chuyển đổi theo nhân viên và phân loại Lead

Manager/GM-only. Cả hai API yêu cầu `from`, `to` có offset, `from < to`, khoảng tối đa 366 ngày. URL query có `+07:00` cần encode dấu `+` (`%2B`) hoặc dùng UTC `Z` để tránh bị đọc thành khoảng trắng.

```http
GET /api/v1/sales/analytics/staff-conversion?from=2026-12-01T00:00:00Z&to=2027-01-01T00:00:00Z&page=1&pageSize=20&sort=conversionRate,desc
GET /api/v1/sales/analytics/lead-classification?from=2026-12-01T00:00:00Z&to=2027-01-01T00:00:00Z
```

Thay khoảng thời gian theo fixture thực tế. Cách đọc số liệu theo SQL hiện tại:

| Chỉ tiêu | Định nghĩa theo code |
|---|---|
| Cohort | Lead có createdAt ≥from và <to; không phải hợp đồng được ký/thu tiền trong khoảng đó |
| Staff grouping | assignedSalesStaffId hiện tại của Lead, bỏ nhóm chưa phân công |
| totalLeads | Số Lead trong cohort |
| closedLeads | Lead có ít nhất một contract status DEPOSITED/DISBURSED/FULLY_PAID; EXISTS tránh nhân đôi |
| handedOverLeads | Như closed và có handover COMPLETED |
| conversionRate | closed/total ×100, HALF_UP 2 chữ số; mẫu số 0 trả null |
| Classification | Bucket HOT/WARM/COLD, bucket không có vẫn trả số 0 |

Staff conversion phân trang và sort salesStaffId/totalLeads/closedLeads/handedOverLeads/conversionRate. Classification trả tổng và ba bucket, không phải list phân trang Staff.

**Giới hạn cần nói rõ:** repository analytics hiện group theo `ai_classification`, **không lọc `ai_scoring_status='SCORED'`**; Lead fallback/legacy vẫn có thể nằm COLD/HOT/WARM theo dữ liệu lưu. Báo cáo này không phải Precision/Recall hay chất lượng inference AI đã xác minh. `closedLeads` cũng không đồng nghĩa Lead WON/signedAt. Phân công lại Lead có thể làm thay đổi nhóm Staff của báo cáo cohort cũ.

<a id="role-cashier"></a>

## 7. Thu ngân Finance — FINANCE_CASHIER

**Mục tiêu:** xác nhận reference cọc và tổng tiền đã thu vào snapshot Sales. **Đầu vào:** token Cashier, reservationId/contractId từ Staff, reference tiền fixture và số tiền cần đối chiếu.

### Thứ tự thực hiện của Cashier

1. GET reservation theo ID để kiểm VIN/Lead, PENDING_DEPOSIT và hạn giữ. Không cần gọi Lead/quotation bằng token Cashier để vượt scope.
2. Confirm cọc theo Luồng 27, GET lại LOCKED và chuyển reservationId về Staff để lập/ký contract. Cọc không tự điền paidAmount contract.
3. Nhận contractId; GET contract để đối chiếu totalPrice và paidAmount. Không lấy tổng báo giá gồm phí đăng ký làm số phải thu contract.
4. Gửi tổng tiền tuyệt đối theo Luồng 28, GET lại DEPOSITED/FULLY_PAID. Chuyển kết quả FULLY_PAID về Staff để chuẩn bị bàn giao.
5. Đọc Customer/expense/dossier/handover nếu cần đối chiếu. Những field thực chi/biển số/disbursedAt không trở thành field ghi qua Sales chỉ vì dùng role Finance.

Cashier không có quyền Lead/activity, catalog Sales, promotion, quotation, lịch/ảnh GPLX, analytics hoặc Customer `/me` chỉ dựa role này. Hai API ghi là confirm-deposit và confirm-payment; không tạo/sửa/ký contract, không tạo/complete handover.

<a id="luong-27"></a>

### Luồng 27 — Cashier xác nhận cọc giữ VIN

```http
POST /api/v1/sales/vin-reservations/{{reservationId}}/confirm-deposit
Authorization: Bearer {{cashierToken}}
Content-Type: application/json

{"depositId":"{{depositId}}"}
```

Chỉ FINANCE_CASHIER, kiểm URL + method + service. Feature finance confirmations phải bật. Sales không nhận số tiền cọc, không kiểm mức cọc tối thiểu và không tạo transaction Finance ở đây.

Service advisory lock theo depositId rồi row lock reservation; kiểm trạng thái, reference đã dùng, hạn theo DB clock sau lock. PENDING_DEPOSIT còn hạn → LOCKED và lưu depositId. LOCKED cùng depositId là no-op và không UPDATE; LOCKED reference khác → 409 `RESERVATION_DEPOSIT_CONFLICT`; reference dùng ở reservation khác → `DEPOSIT_ALREADY_USED`. EXPIRED/CANCELLED/CONVERTED_CONTRACT → 422 theo status. Replay LOCKED cùng reference không bị biến thành yêu cầu gia hạn.

Đọc lại reservation và replay kiểm không đổi updatedAt/xmin nếu có quyền đo trên fixture. Manager/GM/Staff/Admin/Customer thử xác nhận phải bị chặn. Deposit reference là liên kết logic, không phải bằng chứng đã có ledger Finance hoặc audit người thu tiền.

<a id="luong-28"></a>

### Luồng 28 — Cashier xác nhận tổng tiền đã thu

```http
POST /api/v1/sales/contracts/{{contractId}}/confirm-payment
Authorization: Bearer {{cashierToken}}
Content-Type: application/json

{"confirmedPaidAmount":200000000}
```

1. Đây là **tổng tiền tuyệt đối đã thu, bao gồm cọc**, không phải khoản thu mới để cộng dồn. Ví dụ đã thu 200 triệu, thu thêm 100 triệu thì gửi 300 triệu.
2. Số dương; phần lẻ có nghĩa ≤2 chữ số (`1.000` chấp nhận, `1.001` từ chối 400). Không vượt max và totalPrice.
3. Khóa contract → handover → reservation. Contract không CANCELLED, handover chưa COMPLETED, reservation LOCKED/có deposit reference và khớp VIN/Lead.
4. Nhỏ hơn paidAmount hiện tại → 409 `PAYMENT_AMOUNT_DECREASE_NOT_ALLOWED`; vượt totalPrice → 422 `PAYMENT_EXCEEDS_TOTAL_PRICE`.
5. Bằng paidAmount → no-op **sau khi** các điều kiện trạng thái được kiểm. Replay sau handover completed vẫn bị chặn.
6. Tiền tăng nhưng chưa đủ → DEPOSITED; bằng totalPrice → FULLY_PAID. Có thể DRAFT lên thẳng FULLY_PAID. Không cần dựng trạng thái DISBURSED ở Sales.
7. GET contract kiểm paidAmount/contractStatus; xác nhận tiền **không tự gán signedAt hoặc Lead WON**. Thứ tự demo nên ký riêng để minh họa cả hai ý nghĩa.

Không nhận actor/source từ JSON. Adapter Finance tương lai cần xác thực upstream, tạo trusted ConfirmationContext rồi dùng lại service, không mở callback bỏ xác thực.

<a id="role-customer"></a>

## 8. Khách hàng — CUSTOMER

**Mục tiêu:** đọc tiến độ và bàn giao thuộc hồ sơ mình. **Đầu vào:** JWT Customer đúng Identity user, mapping `customers.user_id` hợp lệ; không dùng token Staff/Manager để giả khách.

### Thứ tự thực hiện của Customer

1. GET `/me/contracts`, chọn contractId từ danh sách của mình, không truyền customerId tùy ý.
2. GET `/me/contracts/{contractId}/progress`, đối chiếu tiền, items và trạng thái đăng ký/vay/bàn giao.
3. Khi handover COMPLETED, đọc list/detail theo Luồng 35. Customer không được draft dù thuộc contract của mình.
4. Dùng Customer B kiểm contract/handover của A: không được đọc. Chưa bind thì xử lý list rỗng/detail 404, không lấy fallback demo làm dữ liệu thật.

Backend Sales hiện chỉ cấp các đường GET này cho Customer. Form lái thử công khai của portal không tự tạo quyền POST nội bộ Sales cho Customer.

<a id="luong-36"></a>

### Luồng 36 — Customer xem hợp đồng và tiến độ của chính mình

```http
GET /api/v1/sales/me/contracts?page=1&pageSize=20&sort=createdAt,desc
Authorization: Bearer {{customerToken}}

GET /api/v1/sales/me/contracts/{{contractId}}/progress
Authorization: Bearer {{customerToken}}
```

Service map JWT user ID → Customer ID qua `customers.user_id`; API Customer create Sales không tự làm binding này. Customer chưa có mapping nhận list rỗng; đọc progress không có quyền/mapping trả 404 CONTRACT_NOT_FOUND. Staff/Manager không dùng API `/me` của Customer để giả lập người khác.

List lọc contractStatus, sort createdAt/totalPrice, paging 1-based; không nhận customerId để đổi scope. Progress tổng hợp contract, items snapshot, reservation (có depositConfirmed boolean), registrationExpenses, bankLoanDossiers, handover **chỉ khi completed**. Các DTO không trả tùy tiện reference/actor/chữ ký nội bộ; đọc bằng transaction REPEATABLE_READ để giữ snapshot nhất quán.

Kiểm Customer A đọc được hồ sơ A, Customer B không đọc được; draft handover không xuất hiện. Không kết luận UI Customer đã nối đủ chỉ vì API này có sẵn.

<a id="luong-35"></a>

### Luồng 35 — Đọc bàn giao nội bộ/Customer

GET list/detail. Staff scope owner contract; Manager/GM/Cashier đọc nội bộ. Customer chỉ đọc COMPLETED của contract liên kết `customers.user_id` bằng user trong JWT; không được draft của mình hoặc bàn giao người khác.

Customer response rút gọn còn id, VIN, status, handoverDate; không trả signature/checklist/ODO và các field nội bộ bị bỏ qua theo DTO. Filter list: contractId, vin, status, page/pageSize; sort server cố định handoverDate desc, id asc. Không thêm salesStaffId hoặc sort tùy ý nếu DTO không có.

<a id="role-admin"></a>

## 9. System Admin và người chưa đăng nhập

`SYSTEM_ADMIN` không tự có quyền nghiệp vụ Sales trên các endpoint yêu cầu role cụ thể. Kiểm GET Lead, approve quotation hoặc confirm tiền bằng token Admin-only phải theo đúng policy. Nếu token có nhiều role, ghi đủ role khi đánh giá, không kết luận Admin có quyền từ token đồng thời có Manager/Cashier.

Người chưa đăng nhập được GET `/health`; request nghiệp vụ bảo vệ phải kiểm xác thực. Token sai/hết hạn, issuer/audience hoặc CORS origin sai cần ghi response thực tế. Quyền quản trị Docker/DB không tự cấp quyền nghiệp vụ qua HTTP.

<a id="role-system"></a>

## 10. Vận hành và tác vụ tự động

Người vận hành xác định HEAD, Compose/container/volume, cấu hình JWT/gate và baseline trước request ghi. Dùng hướng dẫn Docker đã liên kết; không chạy bootstrap lên volume existing hoặc seed đè để chuẩn bị demo. Đây là công việc vận hành, không phải role JWT thay được Staff/Manager/Cashier.

<a id="luong-01"></a>

### Luồng 01 — Kiểm Sales thực sự nối DB

1. Gọi `GET http://localhost:8082/health`, không cần JWT.
2. Service chạy `SELECT 1` trên datasource Sales. Kỳ vọng 200 với `data.service="sales-service"`, `data.status="UP"`, `data.database="UP"`.
3. Nếu DB không khả dụng, ghi response lỗi thực tế; trang web/Gateway còn mở được không thay kết quả này.
4. Health không chứng minh Identity, MinIO, AI, catalog Vehicle hoặc tất cả migration đều đúng. `ddl-auto=validate` kiểm mapping lúc khởi động, khác với request health.

<a id="luong-23-system"></a>

### Luồng 23 — Hệ thống xử lý giữ VIN hết hạn

Hết hạn tự động:job mặc định **tắt**, interval 60 giây nếu được bật. SQL chỉ chuyển PENDING_DEPOSIT khi `expires_at < now` và **không có contract chưa hủy**; dùng row lock `SKIP LOCKED`, kiểm lại sau lock, ghi release reason HOLD_EXPIRED. LOCKED không bị job này expire. Tạo giữ VIN mới cũng có đường expire pending đủ điều kiện theo VIN. Không có HTTP endpoint expire thủ công trong inventory.

### Những tác động tự động cần phân biệt

- AI chạy khi Staff/Manager tạo Lead đủ điều kiện, không phải tài khoản AI có quyền sửa Lead.
- DB trigger quản lý timestamp/guard bàn giao; không thay phân quyền HTTP.
- Job expire mặc định tắt, không có HTTP endpoint expire riêng. Giờ trên UI quá hạn chưa chứng minh status DB đã EXPIRED.
- Migration, CORS, MinIO và binding Customer–Identity là công việc vận hành riêng; tài liệu role không tự cấp quyền SQL hoặc đổi credential.

<a id="phan-11"></a>

## 11. Kịch bản đổi role xuyên suốt và bằng chứng

### 11.1. Một hồ sơ bán xe hoàn chỉnh

| Thứ tự | Actor | API/thao tác | Giá trị lưu và kiểm tiếp |
|---|---|---|---|
| 1 | Người vận hành | Health Sales, schema/config đúng source | DB UP; không thay full validation bằng health |
| 2 | Staff A | Catalog và Lead create đủ dữ liệu AI | leadId, leadCode, score/temperature/status/provenance |
| 3 | Staff A | Activity và Lead status CONTACTED | activity ID, contact/follow-up, status đọc lại |
| 4 | Staff A/Manager | Customer preview → conversion | customerId, convertedAt/by, Customer summary |
| 5 | Staff A | Upload → create test drive → complete → feedback | Ảnh private, lịch, feedback; status Lead dùng API riêng nếu cần |
| 6 | Manager/Staff A | Promotion fixture → quotation draft/apply/submit | quotationId, snapshot, total, requiresManagerApproval |
| 7 | Manager nếu cần | Approve quotation | APPROVED, actor/time đúng; không dùng trang approvals mock làm bằng chứng |
| 8 | Staff A | Reserve VIN cùng variant | reservationId PENDING_DEPOSIT, hạn giữ |
| 9 | Cashier | Confirm deposit fixture | LOCKED, depositId; reference riêng, không ledger thật |
| 10 | Staff A | Create contract | contractId, total loại phí đăng ký, items snapshot |
| 11 | Staff A | Sign | signedAt, Lead WON; chưa tự nhận đủ tiền |
| 12 | Cashier | Confirm tổng một phần, replay, rồi tổng đủ | DEPOSITED → FULLY_PAID; không cộng nhầm cọc |
| 13 | Staff A/Manager | Expense chuẩn bị/nộp; loan nếu FINANCING | Nhánh tùy hợp đồng; không bịa thực chi/giải ngân |
| 14 | Staff A/Manager | Create handover → complete với PDI PASSED | DRAFT → COMPLETED; reservation converted, contract PDI snapshot |
| 15 | Customer A/B | List/progress/read handover | Scope đúng user binding và dữ liệu được rút gọn |
| 16 | Manager/GM | Analytics cùng cohort fixture | Hiểu đúng định nghĩa và giới hạn scoring/status |

Luồng lái thử trước báo giá và nhánh expense/loan có thể diễn tập tách; không cố đi tất cả nhánh thất bại trên một hồ sơ chính rồi mất điều kiện hoàn tất.

### 11.2. Bộ fixture phụ cho nhánh bị chặn

| Fixture/case | Cần chứng minh |
|---|---|
| Lead B ngoài scope A | GET/PATCH ownership, chuyển Customer không lộ match khác quyền |
| Lead LOST | Có lý do, chặn tạo báo giá/lịch/giữ và phân công theo policy |
| Lead model 4–8 hoặc thiếu budget | AI status đúng, không giả SCORED |
| Lịch cùng VIN/Staff, lịch quá khứ, lịch đã đóng | Conflict, future policy, edit/status/assignment guard |
| Ảnh hỏng/quá dung lượng/khác Lead | MIME/size/managed URL/ownership; MinIO anonymous bị chặn |
| Promotion sai terms/chưa hiệu lực/paused | Apply/submit bị chặn, snapshot mismatch khi dữ liệu thay đổi |
| Quotation PENDING/REJECTED/hết hạn | Không reserve như APPROVED, không PATCH lại draft |
| Hai reservation cạnh tranh VIN | Chỉ một active hold, reference cọc không dùng hai phiếu |
| Reservation hết hạn/hủy/có contract | Extend/cancel/expire không vượt bảo vệ quan hệ |
| Contract chưa có cọc | Có thể create nếu active, nhưng sign/payment bị chặn |
| Payment giảm/vượt/sai decimal/sai role | 409/422/400/403 theo nhánh, replay không UPDATE khi hợp lệ |
| Expense của A đọc bằng B | Kiểm riêng GET ID đang thiếu owner check từ source, chưa ghi PASS |
| Loan bị từ chối/hủy | Transition/actor đúng, không nhầm APPROVED thành DISBURSED |
| Handover thiếu tiền/PDI/URL/checklist | Không complete; replay thành công không tạo dòng mới |

### 11.3. Mẫu chốt cho từng request

```text
Luồng / bước:
Thời điểm + môi trường + HEAD/config:
Actor (role, ID fixture; không token):
Method + URL + body đã lọc dữ liệu nhạy cảm:
HTTP + code + field kết quả chính:
ID ghi vào manifest:
GET đọc lại + các bảng thay đổi:
Case bị chặn/replay và dữ liệu sau lỗi:
Evidence ngoài repo:
Kết quả: NOT RUN / PASS / FAIL / BLOCKED
```

Không suy no-op chỉ từ HTTP 200; kiểm updatedAt/xmin và checksum khi cần. Mỗi endpoint có replay khác nhau; POST tạo thông thường không bảo đảm cùng semantics như confirm tiền. Không dùng log test cũ hoặc artifact JAR cũ thay nghiệm thu đúng HEAD. Cleanup chỉ fixture trong manifest sau guard/rollback và phê duyệt theo quy định; tài liệu này không chứa SQL ghi/cleanup.

<a id="phan-12"></a>

## 12. Danh mục đầy đủ 78 API theo role

Thống kê từ **19 controller / 78 method mappings** tại HEAD đã ghi. Path trong bảng là sau `/api/v1/sales`, riêng `/health` ở root. HTTP tạo thường 201 theo controller, action/PATCH/GET thường 200; handover create có 201 mới/200 replay; ảnh đọc là binary.

Ký hiệu quyền: **S** Staff theo scope, **M** Sales Manager, **G** GM chỉ đọc, **F** Cashier, **C** Customer đúng mapping. Điều kiện/gate ở từng mục phía trên tiếp tục áp dụng, role trong bảng không bỏ qua ownership.

| # | Method | Path | Quyền | Luồng |
|---|---|---|---|---|
| 01 | GET | `/health` (root) | Public | 01 |
| 02 | GET | `/vehicle-catalog/models` | S/M/G | 02 |
| 03 | GET | `/vehicle-catalog/models/{modelId}/variants` | S/M/G | 02 |
| 04 | POST | `/leads` | S/M | 03–04 |
| 05 | GET | `/leads` | S/M/G | 05 |
| 06 | GET | `/leads/assignees` | S/M/G | 08 |
| 07 | GET | `/leads/{leadId}` | S/M/G | 05 |
| 08 | PATCH | `/leads/{leadId}` | S/M | 05 |
| 09 | PATCH | `/leads/{leadId}/status` | S/M | 06 |
| 10 | GET | `/leads/{leadId}/customer-matches` | S/M | 10–11 |
| 11 | POST | `/leads/{leadId}/convert-to-customer` | S/M | 10–11 |
| 12 | PATCH | `/leads/{leadId}/assignment` | M | 08 |
| 13 | GET | `/leads/{leadId}/assignments` | S/M/G | 08 |
| 14 | GET | `/leads/{leadId}/activities` | S/M/G | 07 |
| 15 | POST | `/leads/{leadId}/activities` | S/M | 07 |
| 16 | POST | `/customers` | S/M | 09 |
| 17 | GET | `/customers` | S/M/G/F | 09 |
| 18 | GET | `/customers/resolve` | S/M | 09 |
| 19 | GET | `/customers/{customerId}` | S/M/G/F | 09 |
| 20 | PATCH | `/customers/{customerId}` | S/M | 09 |
| 21 | POST | `/test-drives/license-images` | S/M | 12 |
| 22 | GET | `/test-drives/license-images/{leadId}/{imageId}` | S/M/G | 15 |
| 23 | GET | `/test-drives/{id}/license-image` | S/M/G | 15 |
| 24 | POST | `/test-drives` | S/M | 13 |
| 25 | GET | `/test-drives` | S/M/G | 14 |
| 26 | GET | `/test-drives/{id}` | S/M/G | 14 |
| 27 | PATCH | `/test-drives/{id}` | S/M | 14 |
| 28 | PATCH | `/test-drives/{id}/status` | S/M | 16 |
| 29 | PATCH | `/test-drives/{id}/feedback` | S/M | 16 |
| 30 | PATCH | `/test-drives/{id}/assignment` | M | 14 |
| 31 | GET | `/promotions` | S/M/G | 17 |
| 32 | GET | `/promotions/{id}` | S/M/G | 17 |
| 33 | POST | `/promotions` | M | 17 |
| 34 | PATCH | `/promotions/{id}` | M | 17 |
| 35 | POST | `/promotions/{id}/activate` | M | 17 |
| 36 | POST | `/promotions/{id}/pause` | M | 17 |
| 37 | POST | `/quotations` | S/M | 18 |
| 38 | GET | `/quotations` | S/M/G | 18–20 |
| 39 | GET | `/quotations/{id}` | S/M/G | 18–20 |
| 40 | PATCH | `/quotations/{id}` | S/M | 18 |
| 41 | POST | `/quotations/{id}/submit` | S/M | 20 |
| 42 | POST | `/quotations/{id}/approve` | M | 20 |
| 43 | POST | `/quotations/{id}/reject` | M | 20 |
| 44 | POST | `/quotations/{id}/apply-promotion` | S/M | 19 |
| 45 | POST | `/quotations/{id}/remove-promotion` | S/M | 19 |
| 46 | POST | `/vin-reservations` | S/M | 21 |
| 47 | GET | `/vin-reservations` | S/M/G/F | 22 |
| 48 | GET | `/vin-reservations/{id}` | S/M/G/F | 22 |
| 49 | POST | `/vin-reservations/{id}/extend` | M | 23 |
| 50 | POST | `/vin-reservations/{id}/cancel` | S/M, LOCKED chỉ M | 23 |
| 51 | POST | `/vin-reservations/{reservationId}/confirm-deposit` | F | 27 |
| 52 | POST | `/contracts` | S/M | 24 |
| 53 | GET | `/contracts` | S/M/G/F | 25 |
| 54 | GET | `/contracts/{id}` | S/M/G/F | 25 |
| 55 | PATCH | `/contracts/{id}` | S/M | 25 |
| 56 | POST | `/contracts/{id}/sign` | S/M | 26 |
| 57 | POST | `/contracts/{contractId}/confirm-payment` | F | 28 |
| 58 | GET | `/registration-expenses` | S/M/G/F | 29–30 |
| 59 | GET | `/registration-expenses/{id}` | S/M/G/F; lưu ý scope | 30 |
| 60 | GET | `/contracts/{contractId}/registration-expense` | S/M/G/F | 29–30 |
| 61 | POST | `/contracts/{contractId}/registration-expense` | S/M | 29 |
| 62 | PATCH | `/contracts/{contractId}/registration-expense` | S/M | 29 |
| 63 | PATCH | `/contracts/{contractId}/registration-expense/status` | S/M | 30 |
| 64 | GET | `/bank-loan-dossiers` | S/M/G/F | 31 |
| 65 | GET | `/bank-loan-dossiers/{dossierId}` | S/M/G/F | 31 |
| 66 | GET | `/contracts/{contractId}/bank-loan-dossier` | S/M/G/F | 31 |
| 67 | POST | `/contracts/{contractId}/bank-loan-dossier` | S/M | 31 |
| 68 | PATCH | `/contracts/{contractId}/bank-loan-dossier` | S/M | 31 |
| 69 | PATCH | `/contracts/{contractId}/bank-loan-dossier/status` | S/M, xét duyệt/hủy chỉ M | 32 |
| 70 | GET | `/vehicle-handovers` | S/M/G/F/C | 35 |
| 71 | GET | `/vehicle-handovers/{handoverId}` | S/M/G/F/C | 35 |
| 72 | POST | `/contracts/{contractId}/vehicle-handover` | S/M | 33 |
| 73 | PATCH | `/vehicle-handovers/{handoverId}` | S/M | 33 |
| 74 | POST | `/vehicle-handovers/{handoverId}/complete` | S/M | 34 |
| 75 | GET | `/me/contracts` | C | 36 |
| 76 | GET | `/me/contracts/{contractId}/progress` | C | 36 |
| 77 | GET | `/analytics/staff-conversion` | M/G | 37 |
| 78 | GET | `/analytics/lead-classification` | M/G | 37 |

<a id="phan-13"></a>

## 13. Giới hạn cần báo cáo đúng

1. **Code/API có sẵn khác với đã chạy Docker/JWT thật.** Việc đã khởi động demo và kiểm GET Lead/JWT không nghiệm thu mọi luồng theo role trong tài liệu. Các số 564 BE/55 FE/30 SQL trong bàn giao là bằng chứng lịch sử đúng gói của chúng, không phải test mới.
2. **Không có API ghi mọi trạng thái enum.** Không tự dựng delete Lead/Customer, rescore, cancel contract, edit contract items, ghi PDI, DISBURSED hoặc settle expense khi chưa có endpoint/adapter.
3. **Finance là snapshot/reference ở Sales.** Confirm cọc/tiền không chứng minh có ledger, giải ngân, hoàn tiền hoặc audit transaction Finance đầy đủ.
4. **Vehicle dev chỉ đọc JDBC.** Không tuyên bố Vehicle HTTP, PDI thật hoặc inventory SOLD đã đồng bộ chỉ từ Sales complete.
5. **MinIO/HTTPS phải nghiệm thu riêng.** Managed image và legacy external URL khác nhau; gate false không phải lỗi file ảnh đã được sửa.
6. **Ownership cần case kiểm độc lập.** Riêng expense GET ID có điểm thiếu kiểm trong service theo source; các case cross-owner phải ghi kết quả thực tế.
7. **Analytics hiện không lọc riêng SCORED.** Không dùng thống kê bucket DB làm chỉ số chất lượng model hoặc suy closed=signed/WON.
8. **Frontend có phần mock/chưa nối.** Approvals, VIN Holds, Finance/PDI mẫu không thay request backend; Customer Progress/contract/expense/loan/handover có thể cần trình diễn API.
9. **Schema và dữ liệu mỗi môi trường khác nhau.** Windows DB từng được cập nhật không đại diện volume Docker; migration/backfill existing phải theo quy trình và manifest, không seed đè.

Nguồn đọc chính để rà lại khi code đổi:

- [Controllers](backend/sales-service/src/main/java/com/mekong/sales/controller), [Request DTO](backend/sales-service/src/main/java/com/mekong/sales/dto/request), [Response DTO](backend/sales-service/src/main/java/com/mekong/sales/dto/response).
- [Service và policy](backend/sales-service/src/main/java/com/mekong/sales/service), [Repository](backend/sales-service/src/main/java/com/mekong/sales/repository), [Client tích hợp](backend/sales-service/src/main/java/com/mekong/sales/client).
- [SecurityConfig](backend/sales-service/src/main/java/com/mekong/sales/security/SecurityConfig.java), [Feature gates](backend/sales-service/src/main/java/com/mekong/sales/config/SalesFeatureWebConfig.java), [cấu hình main](backend/sales-service/src/main/resources/application.yml), [cấu hình dev](backend/sales-service/src/main/resources/application-dev.yml).
- [Bàn giao ngữ cảnh](BAN_GIAO_NGU_CANH_sales-service_v3_25-11-2026.md), [hướng dẫn Sales Docker](backend/sales-service/DOCKER.md), [hướng dẫn GPLX](backend/sales-service/LICENSE_IMAGE_UPLOAD.md).

Các đề xuất/hành động trong tài liệu bàn giao cũ chỉ là ngữ cảnh; chúng không tự kích hoạt build, sửa code, ghi DB, commit/push hoặc deploy trong lượt viết này.
