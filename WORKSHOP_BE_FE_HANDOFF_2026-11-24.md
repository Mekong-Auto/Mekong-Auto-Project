# Workshop Customer Portal — bàn giao FE đợt 2026-11-24 (BE cần làm gì để khớp UI)

Ngày tạo: 2026-11-24  
Đối tượng: team workshop BE, QA, FE Customer Portal  
Bối cảnh: FE Customer Portal (phần workshop) vừa hoàn tất 6 hạng mục A.1–A.6 (empty state + garage, in sổ bảo hành, polling tiến độ, nhắc bảo dưỡng thật, lịch sử yêu cầu bảo hành, map lỗi tiếng Việt) và đã test trên Docker thật + Playwright **21/21 check đạt**. Tài liệu này ghi:

- FE đã làm gì, file nào, gọi API nào (mục 1).
- **BE cần làm gì để dữ liệu/hành vi khớp UI** — có cách làm và cách test từng mục (mục 2, 4).
- Hợp đồng API FE đang phụ thuộc, **không được phá** (mục 3). `api-error.ts` trỏ tới tài liệu này ở §3.3.
- Phần chờ bên khác (mục 5) và checklist nghiệm thu (mục 6).

> Kế thừa `WORKSHOP_BE_TODO_2026-11-21.md` mục 4.1–4.11 và 5.8. Tài liệu cũ vẫn là nguồn cho các quyết định contract đã chốt. Không có thay đổi schema DB nào trong đợt này.
>
> **Bổ sung chiều 2026-11-24:** trang claim đổi thành "Hồ sơ bảo hành" theo góc nhìn khách (không hiện thanh toán nội bộ), và FE hiển thị cách khắc phục triệu hồi qua `remedyType` (có fallback khi BE chưa trả field) — xem §1, §2.6, §2.11.

## 0. Tóm tắt

### 0.1. Sáu hạng mục FE đã xong

| # | Hạng mục | Kết quả FE | Ảnh hưởng BE |
|---|---|---|---|
| A.1 | Empty state + trang "Xe của tôi" | Route `/customer/garage`, chọn xe, sidebar đồng bộ VIN; tài khoản chưa có xe hiện CTA đặt lịch/VIN | Cần `GET /vehicles/mine` trả `[]` (đã có nhánh code), thứ tự ổn định |
| A.2 | In sổ bảo hành (print-to-PDF) | `window.print()` + `@media print` (`print-hide`/`print-only`) | **Không cần API** |
| A.3 | Polling tiến độ 30s | `refetchInterval` khi job `IN_PROGRESS`/`QC_PENDING` | Status enum ổn định, endpoint nhẹ, không cache |
| A.4 | Nhắc bảo dưỡng thật | Đọc `GET /maintenance-reminders/mine`, ghép theo VIN, ưu tiên hơn `nextServiceKm` | Mỗi VIN 1 reminder, status 3 giá trị, `expectedDate` là ngày |
| A.5 | Hồ sơ bảo hành (claim hãng) | Route `/customer/warranty-claims`, đọc `GET /warranty-claims/mine`; chỉ hiện kết quả duyệt + chi phí phía khách | Giữ lọc theo quyền sở hữu; status enum; không phân trang |
| A.6 | Map lỗi API tiếng Việt | `describeApiError()` map `code` + HTTP status | **BE phải thêm `code`** vào body lỗi (§2.1, §3.3) |

### 0.2. Việc BE cần làm (ưu tiên)

| Ưu tiên | Việc | Mục |
|---|---|---|
| **P0 — trước demo** | Thêm `code` vào body lỗi (`ApiError`) + message tiếng Việt cho lỗi nghiệp vụ | 2.1 |
| **P0 — trước demo** | Sửa `nextServiceKm` về mốc bảo dưỡng tròn (`+5000` đang sai: VIN4 6.000 → 11.000) | 2.2 |
| **P1 — trước chạy thật** | Chốt timezone `appointmentDate` / `claimDate` (`LocalDateTime` không offset) | 2.3 |
| **P1 — trước chạy thật** | Check sức chứa khung giờ + `409 SLOT_FULL` | 2.4 |
| **P1** | Mỗi khách mỗi VIN đúng 1 reminder; thống nhất reminder vs `nextServiceKm` | 2.5 |
| **P1** | Chiến dịch triệu hồi: thêm `remedyType` (+ `completionStatus`) để hiện đúng "thay bắt buộc" vs "kiểm tra trước" | 2.11 |
| **P2** | Thứ tự xe trong `vehicles/mine` ổn định; identity gắn `CUSTOMER_ID_` authority | 2.7 |
| **P2** | `Cache-Control: no-store` cho job card khách đang theo dõi; CSAT trùng → code | 2.8, 2.9 |
| Xong, chỉ cần giữ | `vehicles/mine`, `maintenance-reminders/mine`, `warranty-claims/mine` đã lọc quyền sở hữu và trả đúng seed | §3 |

### 0.3. Trạng thái kiểm chứng ngày 2026-11-24 (Docker thật)

- `GET /vehicles/mine` (Basic `customer:password`): **200**, 50 xe; VIN1 `nextServiceKm: 20000`, VIN4 `nextServiceKm: 11000` (**sai công thức**, xem 2.2).
- `GET /maintenance-reminders/mine`: **200**, mỗi VIN 1 dòng, `expectedMileage` 20.000 (VIN1) / 10.000 (VIN4), `status: UPCOMING`.
- `GET /warranty-claims/mine`: **200**, seed #10001 `SUBMITTED`, #10002 `APPROVED`, #10003 `PAID`.
- Body lỗi hiện tại: `{ "status", "message", "timestamp" }` — **chưa có `code`** (`backend/workshop-service/src/main/java/com/mekong/workshop/exception/ApiError.java`).
- Playwright: garage 50 xe, đổi VIN, in sổ (spy `window.print`), polling 4→8 request / 33s, claims #10001–#10003, map 409, empty state (chặn network trả `[]`), không console error.

## 1. FE đã làm gì (để BE đối chiếu)

Tất cả trong `frontend/apps/customer-portal/src`:

| Hạng mục | File chính | Ghi chú hành vi |
|---|---|---|
| A.1 | `pages/GaragePage.tsx`, `components/customer/NoVehicleState.tsx`, `lib/use-preferred-vin.ts`, `layouts/CustomerLayout.tsx` | `usePreferredVin()` **chỉ chấp nhận VIN nằm trong `vehicles/mine`**; bỏ fallback VIN demo. `vehicles/mine` lỗi → màn hình lỗi + Thử lại; `[]` → `NoVehicleState`. Sidebar ưu tiên VIN trên URL (`?vin=`) rồi VIN đã lưu |
| A.2 | `pages/WarrantyPage.tsx`, `styles.css`, `components/site/Navbar.tsx`, `components/site/Footer.tsx` | `.print-hide` / `.print-only`; `@media print` ẩn layout 2 cột thành 1 cột; in đủ VIN, ngày giao, bảo hành, lịch sử, recall |
| A.3 | `pages/RepairTrackingPage.tsx` | `refetchInterval: 30_000` khi `IN_PROGRESS`/`QC_PENDING`, tự dừng khi kết thúc; badge "Tự động cập nhật mỗi 30 giây" |
| A.4 | `pages/WarrantyPage.tsx`, `services/workshop.ts` | `reminder = reminders.find(r => r.vin === vin)`; có reminder thì hiện "Theo nhắc bảo dưỡng…" thay cho `nextServiceKm`; badge OVERDUE/DUE_SOON/UPCOMING |
| A.5 | `pages/WarrantyClaimsPage.tsx`, `services/workshop.ts` | Trang đổi tên **"Hồ sơ bảo hành"**; FE tự sort `claimDate` giảm dần; nhãn trạng thái theo góc khách (PAID → "Đã hoàn tất"); không hiển thị `customerName`/số tiền |
| A.6 | `lib/api-error.ts` + mọi trang | `describeApiError(error, fallback)`: `code` → câu tiếng Việt; không có code thì theo HTTP status; không hiện message tiếng Anh của BE ra UI |
| A.7 | `lib/remedy.ts`, `pages/WarrantyPage.tsx`, `pages/VinLookupPage.tsx` | Hiện cách khắc phục triệu hồi theo `remedyType` (REPLACE_ALL / INSPECT_AND_REPLACE / SOFTWARE_UPDATE / INSPECT_ONLY); chưa có field thì fallback "Liên hệ cố vấn để biết xe thuộc diện thay thế hay kiểm tra trước." + câu "Chi phí do hãng chi trả" |

## 2. Việc BE cần làm

### 2.1. [BE · P0] Thêm `code` vào body lỗi + message tiếng Việt

Hiện `ApiError` chỉ có `(status, message, timestamp)`; FE đã sẵn sàng đọc `code` nhưng chưa có dữ liệu. Cần:

1. Đổi record thành `ApiError(int status, String code, String message, LocalDateTime timestamp)` (code nullable) — **thêm field là backward-compatible**, FE cũ không vỡ.
2. Cho phép ném lỗi có code, ví dụ `BusinessException(HttpStatus, code, messageVi)` hoặc `ResponseStatusException` + map tập trung; `GlobalExceptionHandler` truyền code xuống.
3. Gán code tại các nhánh nghiệp vụ đang có (đối chiếu §3.3):

| Vị trí hiện tại | Lỗi | Code gán |
|---|---|---|
| `ServiceQuotationService.approve/reject` — sai trạng thái ("Only DRAFT, … can be approved") | 409 | `QUOTATION_INVALID_STATE` |
| `RestPartsClient` — reserve/release trả 409 từ parts-service | 409 | `RESERVATION_VERSION_CONFLICT` (version) / `PARTS_RESERVATION_CONFLICT` nếu khác |
| `RestPartsClient` — parts-service không kết nối được (503) | 503 | `PARTS_UNAVAILABLE` |
| `AppointmentService.createAppointment` — slot đầy (sau khi làm 2.4) | 409 | `SLOT_FULL` |
| `CsatService` — "Job card has already been rated" | 409 | `CSAT_ALREADY_EXISTS` |
| `VehicleService.findOwnedVehicle` / claims / appointments — VIN không thuộc khách | 404 | `VEHICLE_NOT_FOUND` |

4. Message trả về nên là **tiếng Việt** (FE ưu tiên code, nhưng message là fallback cho code chưa map).

**Cách test:** curl approve quotation `DRAFT` bằng tài khoản customer → 409 body có `"code":"QUOTATION_INVALID_STATE"`; `docker stop mekong-parts-service` rồi approve quote có parts → 503 `"code":"PARTS_UNAVAILABLE"`; gửi CSAT lần 2 → 409 `"code":"CSAT_ALREADY_EXISTS"`. UI: thao tác tương ứng hiện đúng câu tiếng Việt trong `api-error.ts`, không lộ message gốc.

### 2.2. [BE · P0] Sửa `nextServiceKm` về mốc tròn

Hiện tại `backend/workshop-service/src/main/java/com/mekong/workshop/service/VehicleService.java:56`:

```java
vehicle.getCurrentMileage() == null ? null : vehicle.getCurrentMileage() + 5000
```

→ VIN4 6.000 km trả 11.000 km (lẻ), lệch với reminder (`expectedMileage` 10.000).

**Đề xuất:** tính theo gói bảo dưỡng active như `MaintenanceReminderService` (milestone gần nhất > `currentMileage`), fallback `(floor(km/5000)+1)*5000`. Như vậy sổ bảo hành và nhắc bảo dưỡng không nói hai mốc khác nhau.

**Test:** unit test 0→5.000, 6.000→10.000, 12.000→15.000, 15.000→20.000; `curl /vehicles/RL4BZ3CDX00000004` trả `nextServiceKm: 10000`; UI VIN4 hiện 10.000 km khi không có reminder.

### 2.3. [BE · P1] Chốt timezone cho mốc thời gian

Hiện `appointmentDate`, `claimDate`, `customerApprovedAt`, `statusHistory.changedAt` là `LocalDateTime` serialize **không offset** (vd `2026-11-22T11:54:56.629`). FE đang parse theo giờ máy người dùng.

**Đề xuất (theo 4.2 tài liệu cũ):**

- Contract: các field này là **giờ Việt Nam, không offset** (`yyyy-MM-dd'T'HH:mm:ss`); hoặc tốt hơn: trả ISO có offset `+07:00`.
- BE cấu hình Jackson `Asia/Ho_Chi_Minh`; nếu đổi sang offset thì đổi một lần và ghi vào SPEC để FE cập nhật test.
- Tuyệt đối không để khách hẹn 09:00 mà DB/advisor thấy 02:00.

**Test:** tạo lịch 09:00 qua UI → `GET /appointments/mine` trả 09:00 (+07:00 nếu có); `psql` cột `appointment_date` = 09:00; tạo lịch 23:30 vẫn đúng ngày; claim mới `claimDate` đúng giờ VN.

### 2.4. [BE · P1] Sức chứa khung giờ + `409 SLOT_FULL`

`AppointmentService.createAppointment` chưa check capacity. Luật chốt (4.8): mỗi slot 30 phút, capacity = số service bay active; vượt → 409 `SLOT_FULL` (kèm code theo 2.1).

**Test:** đếm capacity từ `service_bays`; tạo lịch cùng slot đến đủ → request sau trả 409 `SLOT_FULL`, UI hiện câu tiếng Việt + gợi ý giờ khác; slot khác tạo được; huỷ 1 lịch thì slot nhận lại; 2 request song song không vượt capacity.

### 2.5. [BE · P1] Nhắc bảo dưỡng: giữ contract, chốt quan hệ với `nextServiceKm`

`GET /maintenance-reminders/mine` đã đúng hướng (lọc theo `customerId`, trả 1 dòng/VIN, `expectedDate` là ngày). Cần:

- **Đảm bảo 1 reminder/VIN** — FE lấy phần tử đầu tiên khớp VIN (`find`); nếu BE trả trùng, dữ liệu sau bị bỏ.
- `status` chỉ dùng 3 giá trị `OVERDUE | DUE_SOON | UPCOMING`; giá trị lạ vẫn hiển thị (fallback) nhưng không nên phát sinh.
- Chốt: khi có reminder thì FE dùng `expectedMileage`/`expectedDate` của reminder, `nextServiceKm` chỉ là fallback → vì vậy 2.2 phải làm để hai nguồn không xung đột.
- `GET /maintenance-reminders/mine` với khách chưa có xe phải trả `200 []` (nhánh `findByCustomerId` rỗng đã trả list rỗng; QA xác nhận sau khi có tài khoản thật).

**Test:** so `expectedMileage`/`expectedDate` với `psql` (gói bảo dưỡng + ngày hoàn tất job gần nhất); xoá hết job card COMPLETED của VIN → base = `currentMileage` và vẫn ra reminder hợp lệ; response không có VIN trùng.

### 2.6. [BE · P2] `warranty-claims/mine`: giữ lọc quyền sở hữu, chốt enum

Hiện `/mine` gọi `getVisibleClaims(null, customerId)` — lọc theo VIN thuộc khách (đúng). Cần:

- Giữ nguyên: **không** trả claim của VIN không thuộc khách; khách chưa có xe → `200 []`.
- Status enum thống nhất: `SUBMITTED | PENDING | UNDER_REVIEW | APPROVED | REJECTED | PAID | CLOSED` (FE map 7 giá trị; giá trị khác hiện nguyên văn).
- **Không phân trang** endpoint `/mine` (FE đang nhận mảng). Nếu sau này thêm paging phải báo FE đổi parser.
- `customerName` hiện có trong payload — FE **không hiển thị**; có thể bỏ khỏi DTO `/mine` để tránh lộ tên trên client, nhưng không bắt buộc.
- `evidenceImages` đang là string JSON (`"[]"`); FE chưa render ảnh — khi BE chốt format URL phải báo trước.
- Nhãn phía khách (FE đang map): SUBMITTED/PENDING → "Chờ hãng duyệt"; UNDER_REVIEW → "Hãng đang duyệt"; APPROVED → "Được bảo hành" + câu "Hạng mục này được hãng chi trả, bạn không phải trả phí."; REJECTED → "Không được bảo hành" + "Bạn cần thanh toán phần này nếu muốn sửa."; PAID → **"Đã hoàn tất"** (không hiện "Đã thanh toán"); CLOSED → "Đã đóng".
- **Không đưa thanh toán/đối soát vào customer portal**: khách không trả tiền cho hãng; việc hãng chi trả đại lý thuộc staff portal. Nếu cần giải thích thêm cho khách, BE bổ sung `resolutionNote` (lý do từ chối / ghi chú hoàn tất) thay vì số tiền.

**Test:** tạo claim cho VIN không thuộc khách (advisor) → `/mine` không chứa claim đó; PATCH status → UI đổi badge trong lần Làm mới; claim mới có `claimDate` đúng giờ (2.3).

### 2.7. [BE · P2] `vehicles/mine`: thứ tự ổn định + identity

- FE coi **phần tử đầu tiên** là xe mặc định khi localStorage/URL không có VIN. Vì vậy thứ tự trả về phải ổn định (đề xuất sort `deliveredAt DESC, vin ASC`) để khách không bị "nhảy xe" giữa các lần tải.
- `VehicleService.getMine` ném 404 khi `customerId == null`. Với role `CUSTOMER` thiếu authority `CUSTOMER_ID_<uuid>`, `WorkshopCustomerIdentity` ném 403 — FE hiện "Phiên đăng nhập…". Khi identity-service xong, phải gắn authority này cho mọi khách.
- Khách có nhiều xe: FE hiện đủ danh sách, chọn xe ghi localStorage; không cần field `primary`.

**Test:** gọi 3 lần liên tiếp → cùng thứ tự; đăng nhập khách nhiều xe thấy đủ; khách chưa gắn VIN thấy empty state (có thể test bằng cách override `workshop.demo.customer-id` sang UUID không có xe trong `customer_vehicles` rồi restart workshop-service).

### 2.8. [BE · P2] Hỗ trợ polling 30s

- Giữ status chữ hoa đúng enum job card (`IN_PROGRESS`, `QC_PENDING`, `COMPLETED`, …). FE quyết định polling theo chuỗi này.
- Trả `Cache-Control: no-store` cho `GET /job-cards/{id}` (và các endpoint con dùng trong trang theo dõi) để proxy/browser không giữ bản cũ 30s+.
- Payload nên nhẹ: FE gọi 1 lần/30s/khách đang mở; tránh join nặng hoặc gọi parts-service trong mỗi lần đọc.

**Test:** advisor chuyển trạng thái → UI khách tự đổi ≤30s không F5; network tab thấy request lặp 30s; khi `COMPLETED` thì dừng.

### 2.9. [BE · P2] CSAT trùng và lỗi nghiệp vụ khác

`CsatService` đã chặn "Job card has already been rated" (409). Chỉ cần gán `CSAT_ALREADY_EXISTS` (§2.1) và message tiếng Việt để FE hiện đúng câu thay vì câu chung "Dữ liệu vừa được cập nhật…".

### 2.10. [BE] Không cần làm cho A.2

In sổ bảo hành là print-to-PDF ở FE, dùng dữ liệu đã có. Chỉ khi sau này cần PDF có thương hiệu/đánh số mới thêm endpoint server-side và ghi SPEC mới.

### 2.11. [BE · P1] Model triệu hồi theo thực tế: `remedyType` + trạng thái hoàn thành chiến dịch

Thực tế hãng quy định cách khắc phục cho **từng chiến dịch**, đại lý không tự quyết:

| Loại | Ý nghĩa | Xử lý tại xưởng |
|---|---|---|
| `REPLACE_ALL` | Thay bắt buộc toàn bộ VIN trong diện | Thay linh kiện mới, **không cần lỗi/không kiểm tra trước** (ví dụ bơm xăng, airbag) |
| `INSPECT_AND_REPLACE` | Kiểm tra theo checklist hãng, đạt tiêu chí mới thay | Kiểm tra → thay nếu đạt tiêu chí; hãng vẫn trả công kiểm tra |
| `SOFTWARE_UPDATE` | Nạp lại phần mềm điều khiển | Nạp phần mềm, không thay part |
| `INSPECT_ONLY` | Chỉ kiểm tra, xử lý nếu bất thường | Kiểm tra + ghi nhận kết quả |

Yêu cầu BE:

- Thêm `remedyType` vào campaign và trả kèm ở `GET /public/recalls/check/{vin}` (field optional — FE đã sẵn sàng, đọc ở `lib/remedy.ts`).
- Nếu `INSPECT_*`: thêm checklist kiểm tra để job card hiển thị đúng bước.
- Thêm trạng thái hoàn thành theo VIN: `completionStatus = NOT_STARTED | COMPLETED | CUSTOMER_DECLINED` (khách từ chối vẫn treo chiến dịch).
- Phần staff/parts: part triệu hồi là hàng consignment của hãng, part cũ có thể phải giữ/trả để audit; báo cáo hoàn thành chiến dịch (ở VN, chiến dịch an toàn thuộc quản lý của Cục Đăng kiểm).
- **Không thuộc customer portal:** lập claim, mời khách, lọc xe đã bán, đối soát thanh toán, báo cáo hoàn thành.

**Hiện trạng FE:** chưa có `remedyType` → Sổ bảo hành và Tra cứu VIN hiện câu fallback "Liên hệ cố vấn để biết xe thuộc diện thay thế hay kiểm tra trước." + câu "Chi phí do hãng chi trả, bạn không phải trả tiền." Khi BE trả field, UI tự hiện nhãn/mô tả tương ứng, không cần FE đổi thêm.

**Cách test:** seed/khai báo 1 campaign `REPLACE_ALL` cho VIN1 → Sổ bảo hành và Tra cứu VIN hiện "Thay thế miễn phí — không cần kiểm tra"; đổi `INSPECT_AND_REPLACE` → hiện "Kiểm tra trước, thay nếu đạt tiêu chí"; bỏ field → fallback; `INSPECT_*` phải có checklist trong job card staff.

## 3. Hợp đồng FE đang phụ thuộc (không phá)

### 3.1. `GET /api/v1/services/vehicles/mine`

Trả **mảng** `VehicleProfileDTO` (không bọc `data`/paging). Field FE dùng: `vin`, `brand`, `model`, `variant`, `licensePlate`, `productionYear`, `color`, `currentMileage`, `warrantyEndDate`, `warrantyKmLimit`, `deliveredAt`, `modelCode`, `nextServiceKm`.

- Khách chưa có xe → `200 []` (không 404/500).
- Chỉ trả xe thuộc khách đang đăng nhập.
- Thứ tự ổn định (2.7).

### 3.2. `GET /api/v1/services/maintenance-reminders/mine`

Mảng phần tử:

```json
{ "vin": "…", "brand": "Toyota", "model": "Vios",
  "currentMileage": 15000, "expectedMileage": 20000,
  "expectedDate": "2027-05-24", "status": "UPCOMING" }
```

- Một phần tử / VIN; `status` ∈ `OVERDUE | DUE_SOON | UPCOMING`.
- `expectedDate` là ngày (`yyyy-MM-dd`); FE format theo `vi-VN`.
- Khách chưa có xe → `200 []`.

### 3.3. Body lỗi chuẩn + danh sách `code`

FE đọc `code` trong body lỗi (`frontend/apps/customer-portal/src/lib/api-error.ts`). Contract:

```json
{ "status": 409, "code": "QUOTATION_INVALID_STATE", "message": "…", "timestamp": "2026-11-24T10:15:30" }
```

`code` có thể vắng với lỗi hạ tầng; FE khi đó dùng HTTP status. Các code FE đã map:

| code | HTTP gợi ý | Khi nào | Câu FE hiển thị |
|---|---|---|---|
| `PARTS_UNAVAILABLE` | 503 | parts-service down / không giữ được hàng | "Phụ tùng… đang tạm hết. Vui lòng liên hệ cố vấn…" |
| `QUOTATION_INVALID_STATE` | 409 | duyệt/từ chối sai trạng thái | "Báo giá vừa thay đổi trạng thái…" |
| `RESERVATION_VERSION_CONFLICT` | 409 | version reservation lệch | "Phụ tùng vừa được xưởng cập nhật…" |
| `SLOT_FULL` | 409 | khung giờ đầy | "Khung giờ bạn chọn đã đầy…" |
| `CSAT_ALREADY_EXISTS` | 409 | đánh giá lần 2 | "Bạn đã đánh giá lệnh sửa chữa này rồi." |
| `VEHICLE_NOT_FOUND` | 404 | VIN không thuộc khách / không tồn tại | "Không tìm thấy xe này trong tài khoản của bạn." |

FE cũng có câu chung cho `status 0/401/403/404/409/400/422/5xx` khi không có code — không bao giờ hiện message tiếng Anh thô.

### 3.4. `GET /api/v1/services/warranty-claims/mine`

Mảng claim (không paging). Field FE dùng: `id` (number), `vin`, `issueDescription`, `status`, `claimDate`. `customerName`, `evidenceImages` hiện **không dùng** ở UI.

- Lọc theo VIN thuộc khách; khách chưa có xe → `200 []`.
- Status theo enum 2.6.

### 3.5. Các endpoint khác FE đang gọi (giữ nguyên shape)

`GET /vehicles/{vin}`, `GET /vehicles/{vin}/service-history`, `GET /public/recalls/check/{vin}` (chỉ recall, **không** hồ sơ chủ xe), `GET /job-cards?vin=`, `GET /job-cards/{id}`, `GET /job-cards/{id}/tasks`, `GET /job-cards/{id}/quotations`, `PATCH /quotations/{id}/approve|reject`, `POST /appointments`, `GET /appointments/mine`, `PATCH /appointments/{id}/cancel`, `GET|POST /job-cards/{id}/csat`.

`GET /appointments/mine` hiện trả **page** `{ content: [...] }` — FE đã đọc `content`, giữ nguyên.

Riêng recall check (mục 2.11), response FE đang dùng:

```json
{ "vin": "RL4BZ3CDX00000001", "recallFound": true,
  "campaigns": [{ "campaignId": "RC-2026-TAKATA-01", "campaignName": "…",
                  "requiredPartCode": "AIRBAG-MODULE-01", "laborHours": 1.5,
                  "issuedAt": "2026-10-01", "remedyType": "REPLACE_ALL" }] }
```

`remedyType` là field **bổ sung optional** — thiếu field FE không lỗi, chỉ hiện câu fallback.

## 4. Cách test (quy trình chung)

1. Test trên Docker thật, không mock dữ liệu nghiệp vụ ở FE. Seed sạch khi bài test làm mất demo (duyệt báo giá, gửi CSAT) — reset volume theo quy trình đã thống nhất.
2. Sửa BE → `docker compose -f devops/docker/docker-compose.yml up -d --build workshop-service` (hoặc `parts-service`), chờ `healthy`, log không có lỗi `validate`.
3. Warm-up parts-service 1 request trước khi test duyệt báo giá (tránh 503 cold-start).
4. Kiểm 3 lớp: **API** (curl status/body có `code`), **UI** (Playwright nội dung/console/network), **DB** (psql trạng thái cuối).
5. Pass khi: đúng status/JSON, UI đúng câu tiếng Việt, DB đúng, không console error/4xx ngoài case expected.

| Mục | Test nhanh |
|---|---|
| 2.1 | Approve quote sai trạng thái → 409 `QUOTATION_INVALID_STATE`; stop parts → 503 `PARTS_UNAVAILABLE`; UI hiện câu tương ứng |
| 2.2 | `curl /vehicles/RL4BZ3CDX00000004` → `nextServiceKm: 10000`; unit test 4 mốc |
| 2.3 | Đặt lịch 09:00 → API/DB đều 09:00; claim mới đúng giờ VN |
| 2.4 | Điền đầy slot → 409 `SLOT_FULL`; huỷ 1 → tạo lại được |
| 2.5 | psql so `expectedMileage`/`expectedDate`; không trùng VIN; VIN không job vẫn có reminder |
| 2.6 | Claim VIN người khác không xuất hiện ở `/mine`; status đổi → badge đổi |
| 2.7 | Gọi `/vehicles/mine` 3 lần cùng thứ tự; khách 0 xe → empty state |
| 2.8 | Đổi trạng thái job → UI tự cập nhật ≤30s, dừng khi COMPLETED |
| 2.11 | Gắn `remedyType` cho campaign VIN1 → UI 2 trang hiện đúng nhãn; bỏ field → fallback |

## 5. [CHỜ BÊN KHÁC]

| # | Hạng mục | Đang chặn bởi | Ảnh hưởng | Tạm xử lý FE |
|---|---|---|---|---|
| 5.1 | Gán VIN vào tài khoản khi bán xe (mục 5.8 tài liệu cũ) | `sales-service` / `identity-service` | Khách thật chưa thể có xe → empty state chỉ test bằng intercept/override | Empty state + CTA đặt lịch/VIN đã sẵn sàng; dùng customer demo |
| 5.2 | Đăng nhập khách thật, authority `CUSTOMER_ID_<uuid>` | `identity-service` (skeleton) | `/vehicles/mine`, reminders, claims trả 403 nếu thiếu authority | Basic auth `customer:password` gắn demo customer |
| 5.3 | Chuyển nhượng xe / nhiều chủ | sales + vehicle | Chưa quyết lịch sử sở hữu; FE chỉ hiện xe hiện tại | Không hiện lịch sử chủ xe |

## 6. Checklist nghiệm thu

- [x] `ApiError` có `code`; 6 code ở §3.3 trả đúng case và message tiếng Việt.
- [x] `nextServiceKm` tròn mốc, khớp `expectedMileage` của reminder.
- [x] Timezone: tạo lịch/claim 09:00 → API + DB + UI đều 09:00.
- [x] Capacity slot → `409 SLOT_FULL`, UI gợi ý giờ khác.
- [x] `/vehicles/mine`, `/maintenance-reminders/mine`, `/warranty-claims/mine`: `200 []` cho khách 0 xe; không lộ dữ liệu khách khác.
- [x] Mỗi VIN 1 reminder; status 3 giá trị; `expectedDate` là ngày.
- [x] Campaign triệu hồi có `remedyType` (+ checklist nếu INSPECT_*); UI Sổ bảo hành/Tra cứu VIN hiện đúng cách khắc phục hoặc fallback; UI claim dùng nhãn khách-facing (PAID → "Đã hoàn tất").
- [x] Polling: UI khách tự cập nhật ≤30s, dừng khi job kết thúc.
- [ ] Playwright FE 21/21 vẫn đạt sau khi BE đổi (đặc biệt case 409 + empty state).
