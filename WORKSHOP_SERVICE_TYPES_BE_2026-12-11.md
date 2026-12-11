# Workshop — 4 loại dịch vụ: luồng xử lý chi tiết cho BE (11/12/2026)

Tài liệu giải thích **cùng một quy trình xưởng** nhưng khác nhau ở 3 câu hỏi quyết định:

1. **Phạm vi đã biết trước hay phải kiểm tra mới biết?** (gói bảo dưỡng = biết trước; sửa chữa chung = chưa biết)
2. **Ai trả tiền?** (khách / hãng bảo hành / chiến dịch triệu hồi)
3. **Có cần khách duyệt giá không?** (phần trong gói, việc bảo hành/triệu hồi = không; phát sinh ngoài = có)

Trả lời 3 câu này là suy ra được **làn xử lý**, **các bước trên Job Card** và **cách xuất hoá đơn**. Mã việc BE tương ứng nằm trong `BE_TODO.md` (BE-WS-xx); tài liệu này giải thích *vì sao* cần các việc đó.

> Trạng thái triển khai: FE đã dựng đủ 4 luồng và đang mang dữ liệu nghiệp vụ trong marker `[WORKSHOP-FLOW]` + quy ước tên task. BE **chưa** có các cột/API tương ứng. Không chạy test/build/DB trong đợt này; FE mới chỉ `tsc --noEmit` (exit 0).

---

## 0. Tóm tắt trong một khung hình

```
Đặt lịch ──► Tiếp nhận (quầy) ──► Bàn giao xưởng ──► Job Card ──► Thi công ──► QC ──► Quyết toán ──► Bàn giao xe
              │                     │                 │
              │                     │                 ├─ Làn nhanh:        đã rõ việc/giá → báo giá → duyệt → làm
              │                     │                 ├─ Kiểm tra trước:   KTV kiểm tra → báo giá theo phát hiện
              │                     │                 └─ Xác minh chính sách: đối chiếu bảo hành/triệu hồi → việc 0đ
              │                     │
              │                     └─ FE chốt "hình thức" + "làn" + dữ liệu gói/chẩn đoán/chính sách
              └─ Nguồn phạm vi ban đầu: gói bảo dưỡng, gói kiểm tra, triệu chứng, hoặc chính sách theo VIN
```

**Một Job Card = một VIN**, có thể chứa nhiều `job_task`. Job Card có **một làn chính**, nhưng bên trong có thể có **task khách trả** và **task chính sách trả** xen kẽ (trường hợp `MIXED`).

### Ba làn

| Làn (`FlowLane`) | Dùng khi | Đặc điểm |
|---|---|---|
| `FAST_LANE` | Phạm vi + giá đã rõ (gói bảo dưỡng, việc khách chỉ định) | Chốt hạng mục → báo giá → khách duyệt → giao xưởng |
| `INSPECT_FIRST` | Chưa biết phải làm gì (sửa chữa chung, gói kiểm tra) | KTV kiểm tra trước → cố vấn báo giá theo kết quả → khách duyệt |
| `VERIFY_FIRST` | Việc thuộc bảo hành hoặc triệu hồi | Đối chiếu chính sách → tạo việc 0đ → xác minh → thi công; chỉ phát sinh ngoài chính sách mới báo giá |

FE suy làn tự động (`deriveLane`):

- `service_type ∈ {RECALL, RECALL_SERVICE, WARRANTY_CLAIM}` → luôn `VERIFY_FIRST` (bất kể hình thức khách chọn).
- `service_type = GENERAL_REPAIR` → luôn `INSPECT_FIRST` (không có làn nhanh).
- Hình thức `INSPECT_ONLY` / `INSPECT_THEN_REPAIR` → `INSPECT_FIRST`.
- Còn lại (gói bảo dưỡng, sửa theo yêu cầu) → `FAST_LANE`.

### Ba khái niệm dễ nhầm

- **`service_type`** (trên lịch hẹn/tiếp nhận): loại khách đặt — `PERIODIC_MAINTENANCE`, `GENERAL_REPAIR`, `RECALL_SERVICE`, `WARRANTY_CLAIM`… Gói kiểm tra **không phải** `service_type`, mà là lựa chọn gắn trong ghi chú đặt lịch.
- **`request_mode`** (hình thức xử lý): `REPAIR_ON_REQUEST` (đã rõ việc), `INSPECT_THEN_REPAIR` (kiểm tra rồi báo giá), `INSPECT_ONLY` (chỉ kiểm tra). BE đã có trường này từ `2ead83e`, nhưng **chưa lưu cùng gói/hệ thống**.
- **`billing_party`** (nguồn chi trả từng task — BE chưa có): `CUSTOMER`, `WARRANTY`, `RECALL`.

---

## 1. Bảng so sánh nhanh

| | Bảo dưỡng định kỳ | Sửa chữa chung | Kiểm tra theo gói | Bảo hành / Triệu hồi |
|---|---|---|---|---|
| Ví dụ khách đặt | “Bảo dưỡng 20.000 km, gói Cao cấp” | “Xe kêu lạ ở gầm, kiểm tra giúp” | “Kiểm tra gói Chuyên đề 3 hệ thống” | “Xe trong diện triệu hồi” / “Bơm xăng lỗi, xin bảo hành” |
| Phạm vi biết trước? | Có (gói + phát sinh) | Không | Một phần (hệ thống kiểm tra) | Có (theo chiến dịch/hạn bảo hành) |
| Ai xác định việc? | Danh mục gói | KTV sau khi kiểm tra | KTV theo nhóm hệ thống | Chính sách + KTV xác nhận đúng lỗi |
| Khách duyệt giá? | Phần trong gói: không. Phát sinh: có | Có, từng mục sửa | Có: phí kiểm tra + mục sửa khách chọn | Không cho việc chính sách; phát sinh ngoài: có |
| Hoá đơn | Gói + phát sinh | Mục sửa đã duyệt | Phí kiểm tra (có thể giảm) + mục sửa | 0đ (hoặc chỉ phần khách trả) |
| Làn | `FAST_LANE` | `INSPECT_FIRST` | `INSPECT_FIRST` | `VERIFY_FIRST` |
| Trạng thái đặc biệt | Được bỏ `QUOTED` khi không phát sinh | Không | `INSPECTING`, `INSPECTION_COMPLETED` | Bỏ `QUOTED` khi 0đ; ghi hoàn tất chiến dịch |

---

## 2. Kiến trúc chung: một Job Card đi qua những gì

### 2.1 Trạng thái BE hiện có

```
INTAKE ──► QUOTED ──► CUSTOMER_APPROVED ──► IN_PROGRESS ──► QC_PENDING ──► QC_PASSED ──► PAYMENT_PENDING ──► COMPLETED ──► CLOSED
```

- `INSPECTING` / `INSPECTION_COMPLETED` **chưa có** ở BE (FE đang mô phỏng) — BE-WS-17.
- `checkout` hiện bắt buộc có báo giá `APPROVED` — chặn mọi job 0đ (BE-WS-13, BE-WS-34).
- `handover` chỉ chạy từ `PAYMENT_PENDING` — job không thu tiền bị kẹt (BE-WS-34).
- Job Card 0đ hiện phải “giả” đi qua `QUOTED → CUSTOMER_APPROVED` bằng PATCH tay.

### 2.2 Các mốc dữ liệu

| Mốc | Nơi lưu hiện tại | Nơi BE cần lưu |
|---|---|---|
| Loại dịch vụ, hình thức | `appointment.service_type`, `request_mode` (đã có) | giữ nguyên + nhận thêm gói/hệ thống (BE-WS-37) |
| Gói bảo dưỡng / gói kiểm tra | item `MAINTENANCE_PACKAGE` / token trong `check_in_note`; chi tiết trong marker | cột thật trên Reception/Job Card (BE-WS-14/16/21) |
| Chẩn đoán sơ bộ | marker `prediag*` | cột `preliminary_*` (BE-WS-08) |
| Kết quả kiểm tra | notes task `DIAGNOSIS`, marker `repairChoices` | bảng `inspection_reports/_items` (BE-WS-18) |
| Nhánh chính sách, claim, chiến dịch | marker `verifyBranch`, `warrantyClaimId`, `recallCampaignId` | FK trên Job Card (BE-WS-31/32/33/35) |
| Nguồn chi trả | quy ước task 0đ | `job_tasks.billing_party` (BE-WS-31) |

### 2.3 Nguyên tắc xuyên suốt

1. **Việc đã có giá và đã được duyệt thì không hỏi lại.** Gói bảo dưỡng, việc bảo hành/triệu hồi là “đã duyệt theo nguồn”.
2. **Chỉ phần khách trả mới vào báo giá/duyệt/quyết toán.** Báo giá tổng phải loại task `NOT_REQUIRED`, task chính sách, task `APPROVED` từ trước.
3. **Job Card không sang Thi công khi còn mục chờ duyệt** (BE hiện chưa chặn ở cấp phiếu).
4. **Cố vấn bàn giao → quản đốc thấy phiếu; quản đốc phân công → KTV thấy phiếu.** Hiện BE trả hết cho mọi staff (BE-WS-05).

---

## 3. Loại 1 — Bảo dưỡng định kỳ (`PERIODIC_MAINTENANCE`)

### 3.1 Câu chuyện mẫu

> Khách đặt lịch bảo dưỡng 20.000 km, chọn gói “Bảo dưỡng tiêu chuẩn” (thay dầu, lọc, kiểm tra 9 hạng mục). Khi tiếp nhận, cố vấn thấy má phanh trước mòn, ghi thêm “Thay má phanh trước”. Bàn giao xưởng: phần gói chạy ngay, phần má phanh chờ khách duyệt giá.

### 3.2 Sơ đồ

```
Đặt lịch (gói) ──► Tiếp nhận: xác nhận gói + ghi phát sinh ──► Bàn giao
                                                              │
                        ┌─────────────────────────────────────┴──────────────────────────┐
                        ▼                                                                ▼
             Task thuộc gói (NOT_REQUIRED)                              Task phát sinh (PENDING_APPROVAL)
                        │                                                                │
                        │                                                        Báo giá → khách duyệt
                        └────────────────► Phân công KTV/khoang ──► Thi công ◄──────────┘
                                                              │
                                                    QC ──► Quyết toán (gói + phát sinh đã duyệt) ──► Bàn giao
```

### 3.3 Từng bước

| # | Ai | Việc | Dữ liệu/API | BE hiện tại | BE cần |
|---|---|---|---|---|---|
| 1 | Khách | Chọn gói khi đặt lịch | `appointment` + item `MAINTENANCE_PACKAGE` (`itemCode`) | Có | Trả snapshot gói (BE-WS-14) |
| 2 | Cố vấn | Check-in, chốt km/nhiên liệu/ảnh, xác nhận gói, ghi phát sinh | `POST /receptions/{id}/items` | Item mới mặc định `PENDING_APPROVAL`, kể cả dòng gói | Dòng gói `NOT_REQUIRED`; phát sinh `PENDING_APPROVAL` (BE-WS-13) |
| 3 | Cố vấn | Bàn giao xưởng | `POST /job-cards/from-reception` | Task gói 0 giờ/0đ, trạng thái map nguyên từ item | Bung gói thành task có mã/giờ/giá từ `service_operations` (BE-WS-28) |
| 4 | Hệ thống | Xác định Job Card có cần báo giá không | — | Bắt buộc `INTAKE→QUOTED→CUSTOMER_APPROVED` | Cho `INTAKE→CUSTOMER_APPROVED` khi chỉ có hạng mục gói (BE-WS-13) |
| 5 | Quản đốc | Phân 1 khoang + 1–2 KTV cho cả xe | `PATCH .../dispatch` (chưa có) | Chỉ gán từng task, chặn task 2 cùng xe | `/dispatch` atomic + kiểm bận theo xe (BE-WS-01/02) |
| 6 | KTV | Làm việc trong gói; báo phát sinh mới nếu thấy thêm | Ghi notes/complete task | KTV không ghi được notes | Cho KTV ghi kết quả (BE-WS-06) |
| 7 | Cố vấn | Nếu có phát sinh: báo giá **chỉ phần phát sinh** | `POST quotations` | Tổng báo giá cộng cả task `PENDING_APPROVAL` và task gói | Chỉ cộng `APPROVED/NOT_REQUIRED` (BE-WS-11) |
| 8 | Khách | Duyệt/từ chối từng mục phát sinh | API duyệt | Chỉ duyệt cả báo giá một lần | Duyệt từng dòng (BE-WS-11) |
| 9 | Quản đốc/QC | QC, chuyển `PAYMENT_PENDING` | `PATCH status` | Có | Giữ |
| 10 | Cố vấn/Kế toán | Quyết toán: gói + phát sinh đã duyệt | `POST checkout` | Cần quotation `APPROVED`; phiếu gói không có báo giá sẽ kẹt | Chấp nhận consent gói (BE-WS-13) |
| 11 | Cố vấn | Bàn giao xe, đóng hồ sơ | `handover`, `PATCH status=CLOSED` | Có | Giữ |

### 3.4 Quy tắc quyết định

- **Trong gói:** khách đã đồng ý phạm vi + giá lúc đặt lịch ⇒ `approval_origin = IN_PACKAGE`, `approval_status = NOT_REQUIRED`, không hiện trong “Cần bạn duyệt”.
- **Ngoài gói:** luôn `PENDING_APPROVAL`, kể cả việc kiểm tra/chẩn đoán phát sinh. Không duyệt thì không phân công, không thi công, không tính tiền.
- **Có phát sinh:** báo giá chỉ chứa phần phát sinh; phần gói giữ nguyên, không đưa lại vào vòng duyệt.
- **Không phát sinh:** Job Card có thể đi thẳng `INTAKE → CUSTOMER_APPROVED`; vẫn phải có báo giá/consent để `checkout` không trả `QUOTATION_NOT_APPROVED`.

### 3.5 Ngoại lệ

- Gói đổi sau khi đã chốt tiếp nhận nhưng **trước** bàn giao: BE-WS-36 (đổi gói tại quầy) — hiện FE chỉ giữ draft.
- Thêm hạng mục sau khi Reception `RECEIVED`: hiện 409 `RECEPTION_NOT_OPEN` (BE-WS-15).
- Gói không có giá trong catalog ⇒ FE chặn gửi báo giá với lỗi “Hạng mục chưa có giờ công”; BE phải tra catalog thay vì để 0đ (BE-WS-28).

### 3.6 Việc BE và nghiệm thu

BE-WS-13, 14, 15, 28, 27, 29. Nghiệm thu:

- Gói không phát sinh → **1 thao tác** sang `CUSTOMER_APPROVED`; checkout được; hoá đơn đúng giá gói.
- Có phát sinh → phần gói chạy song song; phần phát sinh chờ khách; không phân công/thi công/thanh toán phần chưa duyệt.
- Khách duyệt sau khi Job Card đã tạo → task tương ứng chuyển `APPROVED` ngay (BE-WS-29).

---

## 4. Loại 2 — Sửa chữa chung (`GENERAL_REPAIR`)

### 4.1 Câu chuyện mẫu

> Khách nói “xe kêu lạ ở gầm, không biết bị gì”. Cố vấn ghi triệu chứng + 3 điểm cần kiểm tra. Xưởng kiểm tra, phát hiện cao su cân bằng rách và bạc đạn rơ. Cố vấn báo giá 2 mục; khách đồng ý 1, từ chối 1. Chỉ mục đồng ý được thi công.

### 4.2 Sơ đồ

```
Tiếp nhận: triệu chứng + chẩn đoán sơ bộ (bắt buộc)
        │
Bàn giao ──► Task DIAGNOSIS (0đ, NOT_REQUIRED) ──► Phân công KTV
        │
KTV kiểm tra, ghi kết quả
        │
Cố vấn tạo task REPAIR từ từng phát hiện (PENDING_APPROVAL)
        │
Báo giá ──► Khách duyệt từng mục ──► Chỉ mục APPROVED mới thi công
        │
QC ──► Quyết toán (chỉ mục đã duyệt) ──► Bàn giao
```

### 4.3 Từng bước

| # | Ai | Việc | Dữ liệu | BE hiện tại | BE cần |
|---|---|---|---|---|---|
| 1 | Khách | Mô tả triệu chứng khi đặt lịch | `appointment.note`, `service_type=GENERAL_REPAIR` | Có | Giữ |
| 2 | Cố vấn | Ghi **chẩn đoán sơ bộ tại quầy**: triệu chứng, hướng kiểm tra, đánh giá ban đầu | marker `prediagSymptoms/prediagFindings/prediagChecks/prediagAt` | Không có cột | `preliminary_*` (BE-WS-08) |
| 3 | Cố vấn | Bàn giao | `from-reception` | Chỉ tạo DIAGNOSIS nếu note chứa `[CHỈ KIỂM TRA]` | Bắt buộc chẩn đoán; tự tạo ≥1 task `DIAGNOSIS` 0đ (BE-WS-09) |
| 4 | Quản đốc | Phân công KTV | `/dispatch` | Chưa có | BE-WS-01/02 |
| 5 | KTV | Kiểm tra, ghi kết quả | notes/complete | KTV không ghi được | BE-WS-06 |
| 6 | Cố vấn | Mỗi phát hiện → task `REPAIR` `PENDING_APPROVAL` | `POST tasks` | FE tự tạo, không chống trùng | `source_type=DIAGNOSIS_FINDING` + idempotent (BE-WS-10) |
| 7 | Cố vấn | Lập báo giá | `POST quotations` | Cộng cả mục chưa duyệt | Chỉ `APPROVED/NOT_REQUIRED` (BE-WS-11) |
| 8 | Khách | Duyệt/từ chối từng mục | API duyệt | Chỉ duyệt cả báo giá | Từng dòng + lý do (BE-WS-11/25) |
| 9 | Quản đốc | Chỉ giao việc đã duyệt | assignment | Đã chặn task `PENDING_APPROVAL` | Giữ |
| 10 | QC → Kế toán → Cố vấn | QC, thu tiền, bàn giao | như luồng chuẩn | Có | Giữ |

### 4.4 Quy tắc quyết định

- **Không có làn nhanh**: `GENERAL_REPAIR` luôn `INSPECT_FIRST`, kể cả khi khách chọn “sửa theo yêu cầu”.
- **Chẩn đoán sơ bộ là điều kiện bàn giao**, không phải tuỳ chọn: thiếu → 422.
- **Task `DIAGNOSIS` không vào tiền công**; đây là việc nội bộ để KTV kiểm tra.
- **Kết quả kiểm tra là nguồn sinh báo giá**: mỗi dòng `NEEDS_WORK` mới được chuyển thành task `REPAIR`, có `report_item_id` để chống trùng.
- **Khách từ chối một mục**: mục đó không thi công/không tính tiền; Job Card vẫn chạy các mục đã duyệt.
- **Không áp giá gói/phí kiểm tra** cho nhánh này (BE-WS-12).

### 4.5 Ngoại lệ

- Khách duyệt một phần → giữ nguyên version báo giá hay tạo version mới: **cần chốt** (câu 6).
- Khách từ chối toàn bộ → mở lại `QUOTED → INSPECTING/INTAKE` để sửa và báo giá lại (BE-WS-27).
- KTV phát hiện thêm giữa chừng → tạo báo giá phát sinh/uỷ quyền (BE-WS-19; hiện chưa có `quotation_type`).

### 4.6 Việc BE và nghiệm thu

BE-WS-08…12, 27, 29, 30. Nghiệm thu:

- Thiếu chẩn đoán sơ bộ → không tạo được Job Card.
- Có 3 phát hiện, khách duyệt 2 → chỉ 2 task được phân công/thi công; hoá đơn chỉ 2 mục.
- Gửi báo giá khi còn mục chưa có giờ công → 422/409 với thông báo rõ.

---

## 5. Loại 3 — Kiểm tra theo gói (gói kiểm tra)

Đây **không phải `service_type` riêng**: là lựa chọn gắn vào lịch hẹn (token trong ghi chú), có thể đổi tại quầy, và quyết định làn `INSPECT_FIRST`. Dùng chung Job Card với luồng sửa chữa.

### 5.1 Danh mục gói hiện FE đang dùng

| Mã | Tên | Giá gốc | Hệ thống trong giá | Phụ phí mỗi hệ thống thêm | Giảm khi khách sửa |
|---|---|---|---|---|---|
| `GENERAL` | Tổng quát | 300.000đ | Toàn bộ 9 hệ thống (bắt buộc chọn đủ) | 0 | Miễn 100% phí kiểm tra |
| `TOPIC` | Chuyên đề | 600.000đ | 2 hệ thống đầu | +50.000đ/hệ thống từ thứ 3 | Giảm 50% |
| `ADVANCED` | Chuyên sâu | 1.000.000đ | 3 hệ thống đầu | +100.000đ/hệ thống từ thứ 4 | Giảm 30% |

Công thức: `phí = giá gói + max(0, sốHệThống − includedSystems) × extraSystemPrice`. **Không có trần** số hệ thống.

Ví dụ: Chuyên đề chọn 4 hệ thống → `600.000 + 2 × 50.000 = 700.000đ`.

> Đây là dữ liệu hard-code FE; BE phải trả từ bảng giá/rule (BE-WS-16) và quote API. Cần chốt: dùng `service_operations` mã `INSPECTION_FEE` (chốt 57) hay bảng gói riêng (câu 7).

### 5.2 Sơ đồ

```
Đặt lịch (gói + hệ thống) ──► Tiếp nhận (có thể đổi gói tại quầy) ──► Bàn giao
                                                                        │
                                        ┌───────────────────────────────┴──────────────────────────┐
                                        ▼                                                          ▼
                          Mỗi hệ thống = 1 task DIAGNOSIS (0đ, NOT_REQUIRED)          (phát sinh ngoài gói nếu có)
                                        │                                                          │
                              KTV kiểm tra, ghi PASS/NEEDS_WORK/NOT_CHECKED                báo giá/duyệt như sửa chữa
                                        │
                              Quản đốc nghiệm thu kết quả
                                        │
                         ┌──────────────┴───────────────┐
                         ▼                              ▼
              Khách chọn CHỈ KIỂM TRA           Khách chọn SỬA
              thu phí kiểm tra (có giảm?)      phí kiểm tra áp giảm theo gói
              INSPECTION_COMPLETED             các NEEDS_WORK → task REPAIR chờ duyệt
                                               → luồng báo giá/duyệt/thi công/QC/quyết toán
```

### 5.3 Từng bước

| # | Ai | Việc | Dữ liệu | BE hiện tại | BE cần |
|---|---|---|---|---|---|
| 1 | Khách | Chọn gói + hệ thống khi đặt lịch | note chứa `[CHỈ KIỂM TRA] [KIỂM TRA:TOPIC] [HỆ THỐNG:ENGINE,BRAKE]` | BE chỉ đọc token `[CHỈ KIỂM TRA]`; không lưu gói/hệ thống | nhận `inspectionPackageId/systemCodes` + validate 422 (BE-WS-37) |
| 2 | Cố vấn | Check-in, xác nhận/đổi gói, thu phí tạm tính | `PATCH /receptions/{id}/inspection` | Không có endpoint | BE-WS-36 |
| 3 | Cố vấn | Bàn giao | `from-reception` | Tạo 1 task DIAGNOSIS fallback | Tự tạo **1 task/nhóm hệ thống**, notes có `[NHÓM:CODE]`, `NOT_REQUIRED` (BE-WS-16) |
| 4 | Quản đốc | Phân công KTV theo nhóm | `/dispatch` | Chưa có | BE-WS-01/02 |
| 5 | KTV | Ghi kết quả từng hạng mục | notes (FE mã hoá `PASS/NEEDS_WORK/NOT_CHECKED`) | KTV không ghi được; không có bảng kết quả | `inspection_reports/_items` (BE-WS-18) + quyền KTV (BE-WS-06) |
| 6 | Quản đốc | Nghiệm thu kết quả kỹ thuật | marker `foremanAccepted` | FE mô phỏng | API `foreman-accept`, chỉ `FOREMAN_QC` (BE-WS-18) |
| 7 | Khách | Quyết định: chỉ kiểm tra / đồng ý sửa / hẹn sau, theo từng mục | marker `resolution`, `repairChoices[]`, `deferredRepair` | FE mô phỏng | `inspection-resolution` + `repair-tasks` (BE-WS-17/18/20) |
| 8 | Hệ thống | Tính phí kiểm tra | `inspectionFeeQuote` | FE tính | Server tính + snapshot (BE-WS-16/18) |
| 9a | Cố vấn | Chỉ kiểm tra: thu phí, trả báo cáo, đóng | `PATCH status=INSPECTION_COMPLETED` | Không có trạng thái → FE gọi lỗi | BE-WS-17 |
| 9b | Cố vấn | Đồng ý sửa: sinh task từ mục `NEEDS_WORK`, báo giá | `POST .../repair-tasks`, quotation | FE tự tạo | idempotent theo `report_item_id` (BE-WS-10/18) |
| 10 | Khách | Duyệt từng mục sửa | API duyệt | Chỉ duyệt cả báo giá | BE-WS-11 |
| 11 | Cố vấn | Phát sinh giữa chừng | marker `workAuth[]` | FE mô phỏng | `inspection_authorizations` (BE-WS-19) |
| 12 | Kế toán | Quyết toán: dòng `INSPECTION_FEE` + tiền sửa | checkout | Bắt buộc báo giá `APPROVED` | Cho dòng phí riêng, giữ snapshot giảm giá (BE-WS-18/20) |

### 5.4 Quy tắc phí

- **Chưa quyết định hoặc chỉ kiểm tra:** thu đủ giá gói (đã cộng phụ phí hệ thống).
- **Đồng ý sửa:** áp chính sách giảm của gói trên tổng giá đó (miễn/%/số tiền), làm tròn `HALF_UP`, scale 2.
- **Phí kiểm tra là dòng riêng** (`INSPECTION_FEE`), không gộp tiền công sửa.
- **Override phí** chỉ `SERVICE_MANAGER/FOREMAN_QC`, bắt buộc lý do + audit.
- **Huỷ gói đã thu** trước khi kiểm tra: chính sách hoàn theo cấu hình (BE-WS-38).

### 5.5 Quy tắc duyệt

- Việc **trong gói** (task `DIAGNOSIS` theo nhóm) là `NOT_REQUIRED` — khách không duyệt lại từng việc.
- Mục **ngoài gói** hoặc **phát hiện cần sửa** là `PENDING_APPROVAL`.
- Khách chọn “chỉ kiểm tra” ⇒ không sinh báo giá sửa; Job Card kết thúc bằng `INSPECTION_COMPLETED` + chứng từ thu phí.
- Khách “hẹn sửa sau” ⇒ kết thúc nhánh kiểm tra nhưng lưu khuyến nghị để lần sau copy sang Job Card mới (`previous_report_id`).

### 5.6 Ngoại lệ

- Đổi gói **sau** bàn giao: chỉ khi chưa có kết quả/nghiệm thu; 409 nếu đã kiểm tra một phần (BE-WS-20).
- Phát hiện ngoài phạm vi gói: nhóm `OTHER`, báo cáo tách “trong gói/ngoài gói”.
- Hai staff sửa kết quả cùng lúc: 409, khoá sau nghiệm thu/khách chốt.

### 5.7 Việc BE và nghiệm thu

BE-WS-16…20, 36…42. Nghiệm thu:

- Đặt lịch thiếu hệ thống bắt buộc → 422; đổi gói tại quầy cập nhật đúng phí.
- Chốt `INSPECTION_ONLY` → `INSPECTION_COMPLETED`, không có báo giá, hoá đơn chỉ có phí kiểm tra.
- Chốt `REPAIR` → phí giảm đúng rule; task sửa không trùng; đi tiếp luồng báo giá.
- Khách không xem được báo cáo của xe người khác.

---

## 6. Loại 4 — Bảo hành (`WARRANTY_CLAIM`) / Triệu hồi (`RECALL_SERVICE`)

### 6.1 Hai nguồn chính sách

**Triệu hồi** (BE đã có dữ liệu):

- `recall_campaigns` + `recall_campaign_vins`; VIN thuộc chiến dịch nào, trạng thái mời/hoàn tất.
- Biện pháp (`remedyType`): `REPLACE_ALL` (thay toàn bộ), `INSPECT_AND_REPLACE` (kiểm tra & thay thế), `SOFTWARE_UPDATE` (cập nhật phần mềm), `INSPECT_ONLY` (chỉ kiểm tra).
- Có `laborHours`, `requiredPartCode` (phụ tùng thu hồi), `defaultTaskName`.
- FE ưu tiên chiến dịch `ACTIVE`, sau đó mới tới chiến dịch cũ (sắp theo ngày ban hành).

**Bảo hành** (BE chưa có API chính sách):

- Đọc hồ sơ xe: `warrantyEndDate`, `warrantyKmLimit`, `currentMileage`.
- FE kết luận:
  - Không có `warrantyEndDate` → `UNKNOWN` (không được tự kết luận còn hạn).
  - Quá ngày hết hạn **hoặc** số km vượt hạn mức → `EXPIRED` (kèm lý do).
  - Còn lại → `ACTIVE`.
- Claim đang mở: claim có status không thuộc `{CLOSED, COMPLETED, REJECTED, DENIED, CANCELLED, PAID}` → tái sử dụng, không tạo trùng.

### 6.2 Cách chọn nhánh

| Loại đặt lịch | Chiến dịch triệu hồi? | Hạn bảo hành? | Nhánh FE gợi ý |
|---|---|---|---|
| `RECALL_SERVICE` / `RECALL` | Có | bất kỳ | `RECALL` (không có chiến dịch → bắt cố vấn bổ sung) |
| `WARRANTY_CLAIM` | bất kỳ | `ACTIVE/EXPIRED` | `WARRANTY` |
| `WARRANTY_CLAIM` | Có | `UNKNOWN` | `RECALL` |
| Loại khác | Có | bất kỳ | `RECALL` |
| Loại khác | Không | `ACTIVE/EXPIRED` | `WARRANTY` |

Cố vấn luôn có thể đổi nhánh; FE **chặn bàn giao** nếu: chưa chọn nhánh; chọn triệu hồi mà chưa gắn chiến dịch; chọn bảo hành mà hạn bảo hành `UNKNOWN`.

### 6.3 Sơ đồ

```
Tiếp nhận ──► Bàn giao: chọn nhánh chính sách
                   │
     ┌─────────────┴──────────────┐
     ▼                            ▼
  TRIỆU HỒI                    BẢO HÀNH
  chọn chiến dịch              tái dùng/tạo claim
  task RECALL 0đ               task [BẢO HÀNH] 0đ
  (giờ công = laborHours)      (1 giờ, 0đ)
     │                            │
     └─────────────┬──────────────┘
                   ▼
        Có phát sinh khách tự trả? (customerPayExtras)
          ├─ Không: Thi công → QC → (miễn quyết toán) → Bàn giao
          └─ Có:   Báo giá phần phát sinh → khách duyệt → Thi công → QC → Quyết toán phần khách trả → Bàn giao
```

### 6.4 Từng bước

| # | Ai | Việc | Dữ liệu | BE hiện tại | BE cần |
|---|---|---|---|---|---|
| 1 | Khách | Đặt lịch bảo hành/triệu hồi | `service_type` | Có | Giữ |
| 2 | Cố vấn | Tra cứu chính sách theo VIN | `GET /recalls/check-by-vin`; hồ sơ xe | Có dữ liệu triệu hồi; chưa có API chính sách bảo hành | `GET /vehicles/{vin}/warranty-policy` (BE-WS-33) |
| 3 | Cố vấn | Chọn nhánh + chiến dịch/claim | marker `verifyBranch`, `recallCampaignId`, `warrantyClaimId` | FE tự suy | DTO chính sách + validate server (BE-WS-35) |
| 4 | Hệ thống | Tạo claim trước khi tạo Job Card (nhánh bảo hành) | `POST /warranty-claims` | Có API, chưa gắn Job Card | FK hai chiều (BE-WS-33) |
| 5 | Cố vấn | Bàn giao | `from-reception` | — | Nhận nhánh/claim/campaign trong request (BE-WS-35) |
| 6 | Hệ thống | Tạo task 0đ | `POST tasks` | FE tự tạo | Server tự tạo theo `billing_party` (BE-WS-31) |
| 7 | Quản đốc | Phân công KTV | `/dispatch` | Chưa có | BE-WS-01/02 |
| 8 | KTV | Xác nhận đúng lỗi/chiến dịch, thi công | notes/complete | KTV không ghi được | BE-WS-06 |
| 9 | Cố vấn | Nếu có việc khách tự trả: thêm hạng mục + báo giá | `POST items/tasks`, quotation | Có | Chỉ phần `CUSTOMER` vào báo giá (BE-WS-31) |
| 10 | Khách | Duyệt phần phát sinh (nếu có) | API duyệt | Có | Giữ |
| 11 | QC | QC như thường | `PATCH status` | Có | Giữ |
| 12 | Cố vấn | Quyết toán | checkout | Bắt buộc quotation `APPROVED` → job 0đ kẹt | 0đ hợp lệ; miễn cashier (BE-WS-34) |
| 13 | Cố vấn | Bàn giao | handover | Chỉ từ `PAYMENT_PENDING` | Cho `PAYMENT_PENDING→COMPLETED` khi 0đ (BE-WS-34) |
| 14 | Hệ thống | Ghi hoàn tất chiến dịch | — | Không có | Cập nhật `recall_campaign_vins` idempotent (BE-WS-32) |

### 6.5 Chi tiết task 0đ FE đang tạo

**Triệu hồi** (`taskType = RECALL`):

- Tên: `[TRIỆU HỒI] {defaultTaskName hoặc "Xử lý triệu hồi {code}"}`.
- Giờ công: `laborHours` của chiến dịch (nếu ≤ 0 thì 1); đơn giá **0đ**.
- `approvalStatus = NOT_REQUIRED`, `sourceType = ADVISOR_ADDED`.
- Notes: mã + tên chiến dịch, biện pháp, phụ tùng thu hồi (nếu có), “chi phí do chính sách chi trả”, dặn dò bàn giao.

**Bảo hành**:

- Tên: `[BẢO HÀNH] {mô tả lỗi}`; `taskType = REPAIR`, **1 giờ, 0đ**, `NOT_REQUIRED`.
- Notes: `[WARRANTY] Claim #… · hạn bảo hành …`, số km hiện tại/hạn mức, “chi phí do bảo hành chi trả”.

FE nhận diện task 0đ bằng: `taskType = RECALL` **hoặc** tên bắt đầu `[BẢO HÀNH]` **hoặc** notes chứa `[WARRANTY]`. Quy ước này **chỉ để hiển thị**; BE phải thay bằng `billing_party`.

### 6.6 Quy tắc tiền & trạng thái

| Tình huống | Ai trả | Báo giá khách | Quyết toán | Trạng thái |
|---|---|---|---|---|
| Chỉ có việc chính sách (`WARRANTY_ONLY`/`RECALL_ONLY`) | Hãng/chiến dịch | Không | Hoá đơn 0đ, không cần cashier | Bỏ `QUOTED`; `PAYMENT_PENDING → COMPLETED` |
| Có phát sinh khách trả (`MIXED`) | Khách trả phần phát sinh | Chỉ phần `CUSTOMER` | Thu phần khách trả | Luồng thường cho phần phát sinh |
| Xe hết hạn/vượt km | — | — | — | Tạo Job Card bảo hành → 422 `WARRANTY_EXPIRED` (trừ override) |
| Claim bị từ chối | Khách | Phải báo giá lại như sửa chữa | Theo phần khách trả | Task bảo hành không được thi công |

FE quy ước “chính sách chi trả toàn bộ” khi `verifyBranch` có giá trị **và** `customerPayExtras !== true`. Khi đó trang Quyết toán tự coi đã thu tiền, ẩn nút mô phỏng, cho bàn giao ngay ở `PAYMENT_PENDING`, và nút lập hoá đơn ghi “Lập hoá đơn 0đ (chờ BE)”. Đây là **giả lập** — BE phải thực hiện đúng ở BE-WS-34.

### 6.7 Việc BE và nghiệm thu

BE-WS-31…35 (+05, 06, 21). Nghiệm thu:

- Job Card triệu hồi 0đ: `INTAKE → CUSTOMER_APPROVED → IN_PROGRESS → QC → PAYMENT_PENDING → COMPLETED` không cần báo giá/cashier.
- Bàn giao xong → VIN chuyển “Đã xử lý” trên chiến dịch; chạy lại không tạo trùng.
- Xe hết hạn bảo hành → 422; claim `APPROVED` → phân công được; claim `REJECTED` → không thi công.
- Job Card có phát sinh → khách chỉ thấy/duyệt dòng khách trả; checkout chặn nếu phần khách trả chưa xong.

---

## 7. Ma trận trạng thái theo loại

| Trạng thái | Bảo dưỡng | Sửa chữa chung | Kiểm tra gói | Bảo hành/Triệu hồi |
|---|---|---|---|---|
| `INTAKE` | Nhận xe, gói có sẵn | Nhận xe + chẩn đoán sơ bộ | Nhận xe + phí kiểm tra | Nhận xe + chọn nhánh chính sách |
| `INSPECTING` (FE) | — | Kiểm tra/chẩn đoán | Kiểm tra theo nhóm hệ thống | Xác minh đúng lỗi/chiến dịch |
| `QUOTED` | Chỉ khi có phát sinh | Sau khi có báo giá | Sau khi có báo giá phần sửa | **Bỏ qua** nếu 0đ |
| `CUSTOMER_APPROVED` | Gói đã duyệt sẵn / duyệt phát sinh | Khách duyệt từng mục | Khách chọn sửa + duyệt mục | Cố vấn xác nhận chính sách |
| `IN_PROGRESS` | Làm gói + phát sinh | Làm mục đã duyệt | Làm mục đã duyệt | Làm việc chính sách (+ phát sinh) |
| `QC_PENDING/PASSED` | Có | Có | Có | Có |
| `INSPECTION_COMPLETED` (FE) | — | — | Khách chọn chỉ kiểm tra | — |
| `PAYMENT_PENDING` | Có | Có | Có | Chỉ khi có phát sinh khách trả |
| `COMPLETED` | Bàn giao | Bàn giao | Bàn giao | Bàn giao + ghi hoàn tất chiến dịch |
| `CLOSED` | Đóng hồ sơ | Đóng hồ sơ | Đóng hồ sơ | Đóng hồ sơ |

---

## 8. Dữ liệu FE đang giữ trong marker → BE cần cột/API

Tất cả nằm trong `job_cards.initial_symptoms` giữa `[WORKSHOP-FLOW]…[/WORKSHOP-FLOW]`; phần triệu chứng gốc được giữ nguyên bên ngoài.

| Field | Ý nghĩa | BE thay bằng |
|---|---|---|
| `requestMode`, `lane` | Hình thức/làn | `job_cards.request_mode` (đã có) + suy làn |
| `promisedAt`, `advisorNote`, `keyReceived`, `handedOffAt` | Bàn giao | cột thật (BE-WS-21) |
| `packagePreapproved`, `packageName`, `packageExtras` | Gói bảo dưỡng | `approval_origin`, snapshot gói (BE-WS-13/14) |
| `prediagSymptoms/Findings/Checks/At` | Chẩn đoán sơ bộ | `preliminary_*` (BE-WS-08) |
| `inspectionPackage`, `inspectionSystems`, `inspectionFee` | Gói kiểm tra | cột + bảng giá (BE-WS-16/21) |
| `resolution`, `resolutionAt`, `deferredRepair`, `feeOverrideReason` | Quyết định sau kiểm tra | `job_cards.resolution` (BE-WS-17/20) |
| `foremanAccepted`, `foremanAcceptedAt` | Nghiệm thu kỹ thuật | `inspection_reports` (BE-WS-18) |
| `repairChoices[]`, `repairTasksAt` | Duyệt từng mục sửa | `report_item` decisions (BE-WS-18) |
| `workAuth[]` | Uỷ quyền phát sinh | `inspection_authorizations` (BE-WS-19) |
| `verifyBranch`, `recallCampaignId/Name/Remedy`, `warrantyClaimId`, `warrantyEndDate`, `verifiedAt`, `verifyNote`, `customerPayExtras` | Chính sách | FK + DTO chính sách (BE-WS-31…35) |

Kết quả kiểm tra (`PASS/NEEDS_WORK/NOT_CHECKED`) và tag nhóm hệ thống (`[NHÓM:CODE]`) hiện nằm trong notes task `DIAGNOSIS`; BE cần bảng `inspection_report_items` (BE-WS-18).

---

## 9. Ranh giới FE/BE — FE đang “giả lập” gì

| Việc | FE hiện làm | BE phải sở hữu |
|---|---|---|
| Chuyển trạng thái Job Card 0đ | PATCH `INTAKE→QUOTED→CUSTOMER_APPROVED` thủ công | Đường tắt + audit nguồn duyệt |
| Thu tiền job chính sách | Nút “mô phỏng” + tự coi đã thu | Hoá đơn 0đ + miễn cashier |
| Phí kiểm tra | Công thức hard-code | Quote API + snapshot |
| Kết quả kiểm tra | Notes task | Báo cáo có cấu trúc + nghiệm thu |
| Chọn nhánh bảo hành | Đọc hồ sơ xe + tự kết luận hạn/km | API chính sách + kiểm server |
| Hoàn tất triệu hồi | Không làm được | Ghi nhận khi bàn giao |
| Quyền nhìn phiếu | Ẩn/hiện theo danh sách | Lọc theo vai trò ở mọi endpoint |
| Duyệt từng mục | Lọc hiển thị | Quyết định từng dòng + tổng tiền đúng |

Nếu BE chỉ làm phần giao diện mà không làm các mục trên, luồng sẽ “trông đúng” nhưng dữ liệu sai (báo giá phình, hoá đơn 0đ không hợp lệ, chiến dịch không đóng, KTV thấy phiếu người khác).

---

## 10. Nghiệm thu end-to-end tối thiểu

1. **Bảo dưỡng không phát sinh:** đặt gói → tiếp nhận → bàn giao → checkout 1 thao tác → bàn giao xe; hoá đơn = giá gói.
2. **Bảo dưỡng có phát sinh:** thêm 1 mục ngoài gói → khách chưa duyệt thì không phân công được; duyệt xong → thi công → hoá đơn = gói + mục đó.
3. **Sửa chữa chung:** thiếu chẩn đoán sơ bộ → 422; có 3 phát hiện, duyệt 2 → chỉ 2 mục vào thi công/hoá đơn.
4. **Kiểm tra chỉ đọc báo cáo:** chốt `INSPECTION_ONLY` → `INSPECTION_COMPLETED`, hoá đơn chỉ phí kiểm tra, không có báo giá sửa.
5. **Kiểm tra đồng ý sửa:** phí giảm đúng rule; task sửa sinh từ `NEEDS_WORK`, không trùng; đi tiếp luồng bình thường.
6. **Triệu hồi 0đ:** bỏ `QUOTED`, không cashier; bàn giao xong VIN “Đã xử lý”.
7. **Bảo hành hết hạn:** 422 `WARRANTY_EXPIRED`; claim duyệt → thi công; claim từ chối → chuyển khách trả.
8. **Quyền:** KTV chỉ thấy phiếu được phân công; khách chỉ thấy xe mình.

---

## 11. Câu hỏi cần chốt

1. Job Card bảo hành: claim phải `APPROVED` trước khi thi công, hay cho chạy song song khi `PENDING_APPROVAL`?
2. Triệu hồi `INSPECT_AND_REPLACE`: kiểm tra xong không cần thay thì VIN ghi “đã xử lý” hay “không áp dụng”?
3. Job Card `MIXED`: một hoá đơn tách dòng người trả, hay hai chứng từ (hoá đơn khách + đề nghị thanh toán hãng)?
4. Ai được override khi xe hết hạn bảo hành/vượt km (quản lý/GM) và ghi ở đâu?
5. Có tách `service_type = INSPECTION_PACKAGE` thay vì token trong ghi chú đặt lịch không?
6. Nguồn giá kiểm tra: `service_operations` mã `INSPECTION_FEE` hay bảng gói/giá riêng?
7. Khách duyệt một phần báo giá sửa chữa: giữ version hay tạo version mới?
8. Reception sau bàn giao: thêm `HANDED_OFF/CLOSED` hay giữ `RECEIVED` + `handed_off_at`?

## 12. Giới hạn bằng chứng

- Mô tả theo code FE tại working tree 11/12 (`reception-flow.ts`, `inspection.ts`, `warranty-recall.ts`, các trang Reception/JobCard/Handover).
- Không chạy build/test/DB/runtime; `tsc --noEmit` exit 0 không thay cho kiểm thử chức năng.
- Các API/cột nêu ở đây là **đề xuất**, chưa có xác nhận BE triển khai. Mã việc và mức ưu tiên xem `BE_TODO.md`.
