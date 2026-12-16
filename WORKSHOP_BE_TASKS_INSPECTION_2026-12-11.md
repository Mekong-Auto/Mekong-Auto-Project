# Workshop BE — Luồng "Chỉ kiểm tra" theo gói (11/12/2026)

Phạm vi đợt này: **chỉ FE** (`frontend/apps/staff-portal`, `frontend/packages/api-client`). Không sửa backend. Tài liệu này liệt kê phần BE cần bổ sung để luồng chạy đúng nghiệp vụ, cùng cách FE đang tạm xử lý để không chặn thao tác.

Đợt này **không chạy build/test** theo quy định người dùng; mọi mục dưới đây là mô tả thay đổi và khoảng trống BE, chưa có bằng chứng runtime.

---

## 0. Tóm tắt nghiệp vụ

Khách đặt lịch **một gói kiểm tra** (không chọn sửa chữa lúc đặt). Sau khi xưởng kiểm tra:

1. Cố vấn/quản đốc nhập kết quả theo từng nhóm hệ thống.
2. Khách chọn **chỉ kiểm tra** (trả xe + thu phí gói) hoặc **đồng ý sửa** (áp chính sách miễn/giảm phí kiểm tra, lập báo giá sửa).
3. Phát sinh ngoài phương án đã duyệt phải xin khách đồng ý trước khi làm.

Có **hai điểm duyệt**:

- **(A) Hạng mục lẻ tại quầy** — ngoài gói, khách duyệt từng mục.
- **(B) Phương án sửa sau kiểm tra / phát sinh giữa chừng** — khách duyệt báo giá hoặc uỷ quyền phát sinh.

---

## 1. Hiện trạng BE đang chặn

| # | Vấn đề | Vị trí | Ảnh hưởng |
| --- | --- | --- | --- |
| 1 | `job_cards.service_type` không có `INSPECTION` | `Data Mekong-Auto/postgresql/migrations/004_workshop.sql` | Không phân biệt được Job Card kiểm tra với sửa chữa; báo cáo/giao diện phải suy luận từ note. |
| 2 | Không có bảng gói/hạng mục kiểm tra | chưa có migration | Gói, phạm vi, giá, chính sách giảm phí đang hard-code trong FE. |
| 3 | Không có nơi lưu kết quả kiểm tra có cấu trúc | `job_tasks.notes` chỉ là text | Không lọc/thống kê được "cần xử lý"; báo cáo kiểm tra phải sinh từ text. |
| 4 | Trạng thái Job Card thiếu `INSPECTING`, `INSPECTION_COMPLETED` | `JobCardService` whitelist | Nhánh chỉ kiểm tra không có trạng thái kết thúc; `COMPLETED` buộc phải qua QC + thanh toán. |
| 5 | Không có trường `resolution` | `job_cards` | Không biết khách đã chốt chỉ kiểm tra hay đồng ý sửa; FE đang giữ trong marker. |
| 6 | `service_request_items`/`job_tasks` không có nguồn duyệt | `022_workshop_reception.sql` | Hạng mục lẻ tại quầy và hạng mục sửa sau kiểm tra không phân biệt được với hạng mục thường. |
| 7 | Duyệt hạng mục chỉ dành cho CUSTOMER | `JobTaskService.approve` | Cố vấn/quản đốc không ghi nhận được khách đồng ý tại quầy; chưa có màn duyệt phía khách cho hạng mục sau kiểm tra. |
| 8 | Không có API nghiệm thu kết quả của quản đốc | — | Không có mốc "kết quả đã được kiểm tra lại" trước khi chốt với khách. |
| 9 | Không có API uỷ quyền phát sinh | — | Phát sinh giữa chừng chỉ ghi chú, không có trạng thái chờ/đồng ý/từ chối và số tiền. |
| 10 | Không có báo cáo kiểm tra cho khách | — | Khách chỉ kiểm tra không nhận được bản báo cáo có cấu trúc/PDF. |
| 11 | Không có lịch sử giá theo thời điểm | — | Đổi giá gói làm sai báo cáo/doanh thu cũ nếu đọc theo giá hiện hành. |

---

## 2. Mô hình dữ liệu đề xuất

### 2.1. Danh mục gói kiểm tra

```sql
-- Nhóm hệ thống (động cơ, phanh, gầm, điện, điều hoà, lốp, thân vỏ, dầu...)
CREATE TABLE inspection_groups (
    code            VARCHAR(32) PRIMARY KEY,
    name            VARCHAR(128) NOT NULL,
    summary         VARCHAR(255),
    display_order   INT NOT NULL DEFAULT 0,
    active          BOOLEAN NOT NULL DEFAULT TRUE
);

-- Hạng mục kiểm tra thuộc nhóm
CREATE TABLE inspection_group_items (
    id              UUID PRIMARY KEY,
    group_code      VARCHAR(32) NOT NULL REFERENCES inspection_groups(code),
    code            VARCHAR(64) NOT NULL,
    name            VARCHAR(255) NOT NULL,
    guidance        TEXT,
    display_order   INT NOT NULL DEFAULT 0,
    active          BOOLEAN NOT NULL DEFAULT TRUE,
    UNIQUE (group_code, code)
);

-- Gói kiểm tra
CREATE TABLE inspection_packages (
    id                  UUID PRIMARY KEY,
    code                VARCHAR(32) UNIQUE NOT NULL,
    name                VARCHAR(128) NOT NULL,
    tier                VARCHAR(16) NOT NULL,          -- GENERAL / TOPIC / ADVANCED
    summary             TEXT,
    duration_minutes    INT NOT NULL,
    system_selection    VARCHAR(16) NOT NULL,          -- ALL / CHOOSE_MULTIPLE
    deep_scan           BOOLEAN NOT NULL DEFAULT FALSE,
    active              BOOLEAN NOT NULL DEFAULT TRUE,
    effective_from      DATE NOT NULL,
    effective_to        DATE
);

-- Nhóm mặc định của gói (khi system_selection = ALL)
CREATE TABLE inspection_package_groups (
    package_id      UUID NOT NULL REFERENCES inspection_packages(id),
    group_code      VARCHAR(32) NOT NULL REFERENCES inspection_groups(code),
    PRIMARY KEY (package_id, group_code)
);

-- Giá gói theo thời điểm (không sửa giá cũ)
CREATE TABLE inspection_package_prices (
    id              UUID PRIMARY KEY,
    package_id      UUID NOT NULL REFERENCES inspection_packages(id),
    price           NUMERIC(14,2) NOT NULL,
    currency        VARCHAR(3) NOT NULL DEFAULT 'VND',
    effective_from  TIMESTAMPTZ NOT NULL,
    effective_to    TIMESTAMPTZ,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_by      VARCHAR(100) NOT NULL
);

-- Chính sách miễn/giảm phí kiểm tra khi khách đồng ý sửa
CREATE TABLE inspection_fee_rules (
    id              UUID PRIMARY KEY,
    package_id      UUID NOT NULL REFERENCES inspection_packages(id),
    discount_type   VARCHAR(16) NOT NULL,              -- FREE / PERCENT / AMOUNT
    discount_value  NUMERIC(14,2) NOT NULL DEFAULT 0,
    applies_when    VARCHAR(32) NOT NULL DEFAULT 'REPAIR', -- REPAIR / ANY
    effective_from  TIMESTAMPTZ NOT NULL,
    effective_to    TIMESTAMPTZ,
    note            VARCHAR(255)
);
```

**Quy tắc:** mọi bảng danh mục có `active` và hiệu lực theo thời gian. Không xoá cứng gói/giá đã dùng; chỉ đóng hiệu lực.

### 2.2. Gắn gói vào lịch hẹn / phiếu tiếp nhận

```sql
ALTER TABLE appointments
    ADD COLUMN inspection_package_id UUID REFERENCES inspection_packages(id),
    ADD COLUMN inspection_systems TEXT,          -- CSV group_code hoặc bảng con
    ADD COLUMN request_mode VARCHAR(24);          -- INSPECTION / REPAIR_REQUEST / INSPECT_THEN_REPAIR

ALTER TABLE receptions
    ADD COLUMN inspection_package_id UUID REFERENCES inspection_packages(id),
    ADD COLUMN inspection_system_codes TEXT,
    ADD COLUMN inspection_fee_quoted NUMERIC(14,2);
```

Nếu muốn chuẩn hoá hơn, thay `inspection_systems` bằng bảng `appointment_inspection_groups(appointment_id, group_code)`.

### 2.3. Kết quả kiểm tra có cấu trúc

```sql
CREATE TABLE inspection_reports (
    id                  UUID PRIMARY KEY,
    job_card_id         UUID NOT NULL REFERENCES job_cards(id),
    package_id          UUID NOT NULL REFERENCES inspection_packages(id),
    package_price       NUMERIC(14,2) NOT NULL,        -- snapshot
    package_name        VARCHAR(128) NOT NULL,          -- snapshot
    discount_type       VARCHAR(16),
    discount_value      NUMERIC(14,2),
    fee_payable         NUMERIC(14,2) NOT NULL,
    resolution          VARCHAR(24) NOT NULL,           -- PENDING / INSPECTION_ONLY / REPAIR
    resolution_at       TIMESTAMPTZ,
    foreman_accepted_by VARCHAR(100),
    foreman_accepted_at TIMESTAMPTZ,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (job_card_id)
);

CREATE TABLE inspection_report_items (
    id              UUID PRIMARY KEY,
    report_id       UUID NOT NULL REFERENCES inspection_reports(id) ON DELETE CASCADE,
    group_code      VARCHAR(32) NOT NULL,
    item_code       VARCHAR(64) NOT NULL,
    item_name       VARCHAR(255) NOT NULL,
    result          VARCHAR(16) NOT NULL,               -- PASS / NEEDS_WORK / NOT_CHECKED
    note            TEXT,
    proposal_name   VARCHAR(255),
    proposal_hours  NUMERIC(6,2),
    proposal_rate   NUMERIC(14,2),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (report_id, group_code, item_code)
);

CREATE TABLE inspection_authorizations (
    id              UUID PRIMARY KEY,
    job_card_id     UUID NOT NULL REFERENCES job_cards(id),
    reason          VARCHAR(500) NOT NULL,
    amount          NUMERIC(14,2) NOT NULL,
    status          VARCHAR(16) NOT NULL,               -- PENDING / APPROVED / REJECTED / EXPIRED
    requested_by    VARCHAR(100) NOT NULL,
    requested_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    decided_by      VARCHAR(100),
    decided_at      TIMESTAMPTZ,
    note            TEXT
);
```

### 2.4. Trường bổ sung trên `job_cards` / `job_tasks`

```sql
ALTER TABLE job_cards
    ADD COLUMN request_mode VARCHAR(24),
    ADD COLUMN promised_at TIMESTAMPTZ,
    ADD COLUMN advisor_note TEXT,
    ADD COLUMN resolution VARCHAR(24),               -- PENDING / INSPECTION_ONLY / REPAIR
    ADD COLUMN resolution_at TIMESTAMPTZ;

ALTER TABLE job_tasks
    ADD COLUMN inspection_group_code VARCHAR(32),
    ADD COLUMN approval_origin VARCHAR(32);          -- RECEPTION_ADDON / INSPECTION_FINDING / EXTRA_WORK

ALTER TABLE service_request_items
    ADD COLUMN approval_origin VARCHAR(32),
    ADD COLUMN approval_reason TEXT,
    ADD COLUMN approval_decided_at TIMESTAMPTZ;
```

`request_mode`, `promised_at`, `resolution` nên thay marker `[WORKSHOP-FLOW]` FE đang dùng. Khi có cột thật, FE chỉ đổi phần đọc/ghi marker.

---

## 3. Trạng thái & chuyển trạng thái

Đề xuất thêm vào whitelist `JobCardService`:

| Trạng thái | Ý nghĩa | Chuyển từ | Chuyển tới |
| --- | --- | --- | --- |
| `INSPECTING` | Đã bàn giao xưởng, đang kiểm tra | `INTAKE` | `QUOTED`, `INSPECTION_COMPLETED` |
| `INSPECTION_COMPLETED` | Hoàn tất nhánh chỉ kiểm tra | `INSPECTING` | `CLOSED` (sau thu phí) |

Quy tắc:

- `INSPECTION_COMPLETED` chỉ hợp lệ khi **có báo cáo kiểm tra** và `resolution = INSPECTION_ONLY`, có `fee_payable`.
- Không được chuyển `INSPECTION_COMPLETED` nếu còn hạng mục sửa đang mở.
- `INSPECTION_COMPLETED` không bắt buộc QC/thanh toán như `COMPLETED`, nhưng phải có chứng từ thu phí (liên kết Finance).
- Nhánh đồng ý sửa đi theo luồng hiện tại: `INSPECTING` → `QUOTED` → `CUSTOMER_APPROVED` → …
- Nếu BE chưa kịp mở trạng thái, cho phép `PATCH /job-cards/{id}/status` nhận `INSPECTION_COMPLETED` tối thiểu để FE không kẹt.

---

## 4. API cần bổ sung

### 4.1. Danh mục & tính phí

| Method | Endpoint | Mục đích |
| --- | --- | --- |
| `GET` | `/api/v1/workshop/inspection-packages?active=true` | Trả gói + nhóm mặc định + giá hiện hành + chính sách giảm. |
| `GET` | `/api/v1/workshop/inspection-packages/{code}` | Chi tiết gói, danh sách nhóm/hạng mục. |
| `GET` | `/api/v1/workshop/inspection-groups` | Nhóm hệ thống + hạng mục để chọn. |
| `POST` | `/api/v1/workshop/inspection-packages/{code}/quote` | Body `{ systems, resolution }` → `{ base, discount, payable, policy, effectiveAt }`. |

**Không** để FE tự tính phí khi đã có BE: mọi báo giá/hoá đơn phải lấy từ server, có snapshot giá tại thời điểm.

### 4.2. Đặt lịch / tiếp nhận

| Method | Endpoint | Mục đích |
| --- | --- | --- |
| `POST` | `/api/v1/workshop/appointments` (mở rộng) | Nhận `inspectionPackageId` + `inspectionSystemCodes` + `requestMode`. Trả lỗi 422 nếu gói không active/không đúng hệ thống. |
| `PATCH` | `/api/v1/workshop/receptions/{id}/inspection` | Đổi gói/hệ thống tại quầy trước khi bàn giao; ghi audit và tính lại phí tạm thu. |
| `POST` | `/api/v1/workshop/receptions/{id}/items` (mở rộng) | Nhận `approvalOrigin=RECEPTION_ADDON`; mặc định `PENDING_APPROVAL`. |
| `POST` | `/api/v1/workshop/receptions/{id}/items/{itemId}/approval` | Cho **cố vấn/quản đốc** ghi nhận khách đồng ý/từ chối tại quầy, kèm lý do và người xác nhận. |

### 4.3. Kiểm tra & nghiệm thu

| Method | Endpoint | Mục đích |
| --- | --- | --- |
| `POST` | `/api/v1/workshop/job-cards/{id}/inspection-report` | Tạo báo cáo từ gói (idempotent theo job card + package snapshot). |
| `PUT` | `/api/v1/workshop/job-cards/{id}/inspection-report/items` | Ghi đè danh sách kết quả; validate `result`, độ dài note, giờ/giá đề xuất > 0. |
| `PATCH` | `/api/v1/workshop/job-cards/{id}/inspection-report/items/{itemId}` | Sửa một dòng; khóa sau khi khách chốt. |
| `POST` | `/api/v1/workshop/job-cards/{id}/inspection-report/foreman-accept` | Quản đốc nghiệm thu; lưu người/thời điểm; chỉ vai trò `FOREMAN_QC`. |
| `POST` | `/api/v1/workshop/job-cards/{id}/inspection-resolution` | Body `{ resolution, feeOverride?, note? }`. Server tự tính phí theo rule; nếu override phải có quyền + lý do + audit. |
| `POST` | `/api/v1/workshop/job-cards/{id}/inspection-report/repair-tasks` | Sinh hạng mục `REPAIR` từ các dòng `NEEDS_WORK`; chống tạo trùng theo `report_item_id`. |
| `GET` | `/api/v1/workshop/job-cards/{id}/inspection-report` | Trả báo cáo đầy đủ cho staff/customer. |
| `GET` | `/api/v1/workshop/job-cards/{id}/inspection-report.pdf` | Báo cáo PDF có logo, VIN, km, kết quả, khuyến nghị, phí. |

### 4.4. Uỷ quyền phát sinh

| Method | Endpoint | Mục đích |
| --- | --- | --- |
| `POST` | `/api/v1/workshop/job-cards/{id}/authorizations` | Cố vấn tạo yêu cầu (nội dung, số tiền) → `PENDING`. |
| `POST` | `/api/v1/workshop/job-cards/{id}/authorizations/{authId}/decision` | Khách/cố vấn ghi nhận `APPROVED/REJECTED`; khách quyết qua customer portal, staff chỉ ghi hộ khi có xác nhận. |
| `GET` | `/api/v1/workshop/job-cards/{id}/authorizations` | Danh sách + trạng thái. |

### 4.5. Cổng khách hàng

| Method | Endpoint | Mục đích |
| --- | --- | --- |
| `GET` | `/api/v1/customer/job-cards/{id}/inspection-report` | Khách xem kết quả + phí + khuyến nghị. |
| `POST` | `/api/v1/customer/job-cards/{id}/inspection-resolution` | Khách chọn chỉ kiểm tra / đồng ý sửa. |
| `POST` | `/api/v1/customer/job-cards/{id}/authorizations/{authId}/decision` | Khách duyệt/từ chối phát sinh. |
| `POST` | `/api/v1/customer/receptions/{id}/items/{itemId}/approval` (nếu cần) | Khách duyệt hạng mục lẻ trước khi xưởng làm. |

---

## 5. Quy tắc phí & hoá đơn

1. **Nguồn giá duy nhất:** `inspection_package_prices` theo thời điểm. Báo giá in `package_price` snapshot.
2. **Giảm phí khi sửa:** áp `inspection_fee_rules` tại thời điểm khách chốt `REPAIR`; lưu `discount_type`, `discount_value`, `fee_payable`.
3. **Thứ tự tính:** `base` → giảm theo rule → làm tròn `HALF_UP`, scale 2 → phí thu.
4. **Override:** chỉ role có quyền (`SERVICE_MANAGER`/`FOREMAN_QC`?) và bắt buộc lý do; lưu audit, không xoá lịch sử.
5. **Hoá đơn:** phí kiểm tra là dòng riêng (mã `INSPECTION_FEE`), không gộp tiền công sửa. Nếu khách đồng ý sửa, dòng phí kiểm tra vẫn xuất hiện với giảm giá tương ứng.
6. **Thuế/phí:** nếu có VAT, cấu hình theo gói; không hard-code trong FE.
7. **Hoàn/ huỷ:** gói đã thu nhưng khách huỷ trước khi kiểm tra → chính sách hoàn theo cấu hình; ghi nhận lý do.
8. **Đối soát:** báo cáo doanh thu tách "phí kiểm tra" và "sửa chữa"; lọc theo gói/hệ thống/trạng thái.

---

## 6. Phân quyền

| Hành động | Role |
| --- | --- |
| Chọn/đổi gói tại quầy | `SERVICE_ADVISOR`, `SERVICE_MANAGER` |
| Nhập/sửa kết quả kiểm tra | `SERVICE_ADVISOR`, `FOREMAN_QC`, `TECHNICIAN` (qua app KTV) |
| Nghiệm thu kết quả | `FOREMAN_QC` |
| Chốt chỉ kiểm tra / đồng ý sửa | `SERVICE_ADVISOR` (ghi nhận ý khách), khách qua portal |
| Override phí | `SERVICE_MANAGER` (có lý do + audit) |
| Duyệt hạng mục lẻ tại quầy | Khách; staff ghi hộ khi khách xác nhận trực tiếp |
| Xem báo cáo | Staff liên quan, khách sở hữu xe |

---

## 7. Cách FE đang tạm xử lý (để BE biết khi thay thế)

| Dữ liệu | Nơi FE giữ | Khi BE có thật |
| --- | --- | --- |
| Gói + hệ thống | Token trong `appointments.note` / `receptions.check_in_note`: `[CHỈ KIỂM TRA] [KIỂM TRA:GENERAL] [HỆ THỐNG:ENGINE,BRAKE]` | Đọc `inspection_package_id`, `inspection_system_codes` |
| Hình thức, hẹn trả, ghi chú | Marker `[WORKSHOP-FLOW]` trong `job_cards.initial_symptoms` | `request_mode`, `promised_at`, `advisor_note` |
| Quyết định + phí + nghiệm thu + uỷ quyền | Cùng marker: `resolution`, `inspectionFee`, `foremanAccepted`, `workAuth=...` | `inspection_reports`, `inspection_authorizations` |
| Duyệt từng hạng mục sửa | Marker `repairChoice=NHÓM \| TRẠNG_THÁI \| HẠNG_MỤC \| THỜI_ĐIỂM`; hạng mục `REPAIR` tạo với `PENDING_APPROVAL` | `inspection_report_items.repair_decision` + API duyệt từng mục |
| Hẹn sửa sau / phát hiện ngoài gói / override phí | Marker `deferredRepair`, `resolutionNote`, `feeOverrideReason`; kết quả nhóm `OTHER` | Cột tương ứng trên báo cáo + audit override |
| Kết quả kiểm tra | Notes hạng mục `DIAGNOSIS`, khối `[KẾT QUẢ KIỂM TRA]...[/KẾT QUẢ KIỂM TRA]`, mỗi dòng `NHÓM|HẠNG MỤC|KẾT QUẢ|GHI CHÚ|ĐỀ XUẤT`; ô đề xuất dùng `;` phân tách `tên; giờ công; đơn giá`, không chứa ký tự phân tách trường | `inspection_report_items` |
| Trạng thái hoàn tất kiểm tra | FE gọi `PATCH /status` với `INSPECTION_COMPLETED`, nếu lỗi thì giữ `INTAKE` + marker | Trạng thái thật + transition |
| Duyệt hạng mục lẻ | Hiển thị badge; BE vẫn để `PENDING_APPROVAL` | API duyệt cho staff/customer |

Marker/token chỉ là cầu nối tạm; **không** dùng làm nguồn dữ liệu chính thức khi BE đã có cột.

---

## 8. Migration & tương thích

1. Tạo bảng danh mục + seed 3 gói mẫu (Tổng quát/Chuyên đề/Chuyên sâu) và nhóm/hạng mục.
2. Thêm cột `job_cards.resolution`, `request_mode`, `promised_at`; backfill từ marker cho Job Card đang mở (script đọc marker, chạy một lần, có log).
3. Thêm `INSPECTING`/`INSPECTION_COMPLETED` vào enum/CHECK; cập nhật `JobCardService` và test chuyển trạng thái.
4. Giữ tương thích: Job Card cũ không có gói vẫn chạy luồng sửa chữa hiện tại.
5. Không seed lại catalog xe/SQL cũ; migration chỉ thêm bảng/cột mới.

---

## 9. Kiểm thử BE đề nghị

- Đặt lịch gói `ALL` và `CHOOSE_MULTIPLE`; thiếu hệ thống → 422.
- Đổi gói tại quầy trước/sau khi chốt tiếp nhận.
- Nhập kết quả đủ/thiếu; sửa sau khi khách chốt → 409.
- Chốt `INSPECTION_ONLY`: phí đúng, trạng thái `INSPECTION_COMPLETED`, không sinh báo giá.
- Chốt `REPAIR`: áp đúng %/số tiền, sinh hạng mục sửa không trùng, đi tiếp luồng báo giá.
- Override phí: đúng quyền, có lý do, audit đầy đủ.
- Uỷ quyền phát sinh: tạo → khách duyệt/từ chối → chặn làm việc khi chưa duyệt.
- Race: hai staff chốt quyết định cùng lúc; hai lần tạo repair tasks; khách duyệt sau khi job đã đóng.
- Báo cáo PDF: đúng snapshot giá, đúng ngôn ngữ, không lộ dữ liệu nội bộ.
- Phân quyền: staff không có quyền override, customer không xem job card người khác.

---

## 10. Ưu tiên triển khai

| Ưu tiên | Hạng mục | Lý do |
| --- | --- | --- |
| P0 | `INSPECTION_COMPLETED` + `resolution` + API chốt quyết định | Không có thì nhánh chỉ kiểm tra không kết thúc được. |
| P0 | Bảng gói/giá + endpoint quote | FE đang hard-code; cần nguồn giá thật. |
| P1 | Kết quả kiểm tra có cấu trúc + nghiệm thu | Báo cáo, thống kê, chuyển hạng mục sửa. |
| P1 | Duyệt hạng mục lẻ cho staff + portal khách | Điểm duyệt (A) hiện chỉ hiển thị, chưa chặn thật. |
| P2 | Uỷ quyền phát sinh | Kiểm soát phát sinh giữa chừng. |
| P2 | Báo cáo PDF + doanh thu tách phí kiểm tra | Trải nghiệm khách và báo cáo quản trị. |

---

## 11. Bổ sung sau khi hoàn thiện FE (11/12/2026)

Đợt này FE đã bổ sung các phần sau; mỗi mục kèm dữ liệu tạm và hợp đồng BE cần có để thay thế.

### 11.1. Khách duyệt từng hạng mục sửa

- FE ghi quyết định từng dòng `Cần xử lý`: `Chưa hỏi khách` / `Khách đồng ý sửa` / `Khách từ chối` / `Hẹn sửa sau`; lưu tạm `repairChoice=NHÓM|TRẠNG_THÁI|HẠNG_MỤC|THỜI_ĐIỂM` trong marker `[WORKSHOP-FLOW]`.
- Chỉ dòng `Khách đồng ý sửa` mới sinh hạng mục `REPAIR`; dòng từ chối/hẹn sau vẫn nằm trong báo cáo nhưng không vào báo giá.
- Hạng mục sửa được tạo với `approvalStatus=PENDING_APPROVAL`, `sourceType=DIAGNOSIS_FINDING`; FE trông đợi khách duyệt **từng hạng mục** trên cổng khách hàng trước khi xưởng thi công.
- BE cần:
  - Bảng/cột lưu quyết định theo dòng báo cáo: `inspection_report_items.repair_decision` (`PENDING/APPROVED/REJECTED/DEFERRED`), `decided_at`, `decided_by`, `decision_source` (`CUSTOMER_PORTAL/STAFF_ON_BEHALF`).
  - API khách duyệt/từ chối từng hạng mục (đã có một phần ở `JobTaskService.approve`, nhưng cần gắn `report_item_id` để chống lệch dòng).
  - API cho cố vấn ghi nhận khách đồng ý trực tiếp tại quầy (`STAFF_ON_BEHALF`), có lý do/người xác nhận và audit; hiện endpoint chỉ cho `CUSTOMER`.
  - Chặn gán/thi công hạng mục `PENDING_APPROVAL`; chỉ hạng mục `APPROVED` vào báo giá và vào tiền công.
  - Khoá sửa quyết định sau khi khách đã duyệt; sửa phải qua quyền quản lý + audit.

### 11.2. Hẹn sửa ngày khác

- FE chốt `resolution=INSPECTION_ONLY` kèm `deferredRepair=true` và `resolutionNote`; không tạo hạng mục sửa, giữ nguyên kết quả/khuyến nghị.
- BE cần cột `deferred_repair BOOLEAN` + `resolution_note` trên Job Card/báo cáo, hoặc trạng thái riêng `INSPECTION_ONLY_DEFERRED_REPAIR`.
- Khi khách quay lại: cần API tra báo cáo kiểm tra gần nhất theo VIN và **sao chép kết quả** sang Job Card mới (không bắt kiểm tra lại), kèm liên kết `previous_report_id`.

### 11.3. Phát hiện ngoài phạm vi gói

- FE có mục «Phát hiện ngoài phạm vi gói»; lưu cùng khối kết quả với `group_code=OTHER`, không tự đưa vào báo giá.
- BE cần cờ `is_out_of_scope` trên `inspection_report_items` (hoặc nhóm hệ thống `OTHER` chính thức) và quy tắc: chỉ sinh hạng mục sửa/báo giá khi khách duyệt đúng dòng đó.
- Báo cáo khách phải tách rõ «trong gói» và «ngoài gói».

### 11.4. Phí kiểm tra thu khác chính sách

- FE cho nhập phí thực thu; nếu khác chính sách bắt buộc nhập `feeOverrideReason`, lưu tạm trong marker.
- BE cần:
  - API override phí với kiểm tra role (`SERVICE_MANAGER`/`FOREMAN_QC`), lý do bắt buộc, audit người/thời điểm/giá cũ/giá mới.
  - Không nhận override từ body khách; khách chỉ xem phí đã chốt.
  - Hoá đơn tách dòng `INSPECTION_FEE`, giữ snapshot giá và mức giảm tại thời điểm chốt.

### 11.5. Đổi gói sau khi đã bàn giao

- FE cho đổi gói trên Job Card **chỉ khi**: trạng thái `INTAKE`, chưa có kết quả kiểm tra, quản đốc chưa nghiệm thu. Khi đổi, FE huỷ các việc kiểm tra cũ còn `PENDING`, cập nhật marker và mở lại việc theo gói mới.
- BE cần endpoint nguyên tử `PATCH /job-cards/{id}/inspection-package`:
  - Chỉ nhận khi chưa có kết quả/nghiệm thu; nếu đã kiểm tra một phần trả `409` kèm hướng dẫn ghi phát sinh.
  - Huỷ/tạo lại việc kiểm tra trong cùng transaction; ghi audit gói cũ → gói mới.
  - Không cho đổi khi Job Card đã sang `QUOTED` trở lên.

### 11.6. Khoá dữ liệu & cạnh tranh

- FE đang khoá nhập liệu khi: quản đốc đã nghiệm thu (kết quả), khách đã chốt (quyết định), hoặc Job Card đã đóng.
- BE cần khớp quy tắc này và trả `409` khi hai người cùng sửa:
  - Kết quả kiểm tra sau nghiệm thu: chỉ mở lại bằng quyền quản lý + lý do.
  - Quyết định sau khi khách chốt: không ghi đè âm thầm.
  - Tạo hạng mục sửa hai lần: idempotent theo `report_item_id` (unique), trả danh sách đã tạo thay vì nhân đôi.
  - Chốt `INSPECTION_COMPLETED` đồng thời với tạo báo giá: một bên thắng, bên còn lại nhận `409`.

### 11.7. Cảnh báo an toàn & bàn giao

- FE đã nối `receptions.safety_note` vào ghi chú việc kiểm tra (`Cảnh báo an toàn: ...`) để KTV thấy.
- BE cần trường an toàn chính thức trên Job Card/báo cáo (`safety_warning`, `customer_acknowledged_at`) để in phiếu và chặn nhận xe khi khách chưa ký nhận.

### 11.8. Thông báo & cổng khách

- Khi có hạng mục `PENDING_APPROVAL`, gửi thông báo cho khách (push/email/SMS) kèm liên kết duyệt từng mục.
- Cổng khách cần màn hình: kết quả kiểm tra, phí, khuyến nghị, duyệt từng mục sửa, duyệt phát sinh, tải phiếu kết quả.
- Sau khi khách quyết, hiển thị trạng thái «Đã chốt chỉ kiểm tra / Hẹn sửa sau / Đã duyệt sửa» đồng bộ với Kanban.

### 11.9. Báo cáo & doanh thu

- `inspection_reports` là nguồn cho phiếu kết quả/PDF; `inspection_report_items` là nguồn thống kê «cần xử lý / khách từ chối / hẹn sau».
- Báo cáo doanh thu tách:
  - Phí kiểm tra (theo gói, mức giảm, override).
  - Tiền sửa chữa (chỉ hạng mục được duyệt).
- Không đọc lại giá hiện hành cho báo cáo cũ; dùng snapshot trong `inspection_package_prices` và `inspection_reports`.

---

## 12. Cập nhật chiều 11/12/2026 — giá theo số hệ thống, phân biệt mục duyệt, chấm đỏ menu khách

### 12.1. Giá gói tính theo số hệ thống chọn (không giới hạn chọn)

- Mỗi gói có `minSystems` (tối thiểu phải chọn) + `includedSystems` (số hệ thống đã gồm trong giá) + `extraSystemPrice` (phụ phí mỗi hệ thống vượt mức). **Không có trần số hệ thống** — khách chọn bao nhiêu cũng được, chỉ cộng phụ phí.
  - Tổng quát: toàn bộ 9 hệ thống, 300.000đ, không phụ phí.
  - Chuyên đề: tối thiểu 1, 2 hệ thống đầu gồm trong 600.000đ, từ hệ thống thứ 3 +50.000đ/hệ thống.
  - Chuyên sâu: tối thiểu 1, 3 hệ thống đầu gồm trong 1.000.000đ, từ hệ thống thứ 4 +100.000đ/hệ thống (OBD/đo sâu).
- Công thức FE đang dùng: `price + max(0, số hệ thống − includedSystems) × extraSystemPrice`; không chặn trần khi đọc dữ liệu cũ.
- Hợp đồng BE cần có:
  - `inspection_packages.system_selection` (đã đề xuất) + trường `min_systems`, `included_systems`, `extra_system_price` (hoặc bảng giá bậc thang `inspection_package_price_tiers` với `included_systems`/`extra_system_price` theo hiệu lực).
  - `POST /inspection-packages/{code}/quote` phải trả `systemCount`, `base`, `extra`, `discount`, `payable`, `policy` để FE bỏ hoàn toàn công thức hard-code.
  - Lưu snapshot khi đặt lịch/tiếp nhận: `inspection_system_codes` (danh sách thật, không CSV tuỳ ý), `inspection_fee_quoted` = giá đã chốt tại thời điểm.

### 12.1b. Danh mục dòng xe hiển thị khi đặt lịch

- FE lọc gợi ý "Chọn nhanh xe trong garage" theo danh mục dòng xe hỗ trợ của workshop-service (`VehicleModelCodes.SUPPORTED`: COROLLA-CROSS, COROLLA-ALTIS, HILUX, CAMRY, VIOS, FORTUNER, INNOVA-CROSS, VELOZ-CROSS), map từ tên `model` trả bởi `GET /vehicles/mine`.
- Dữ liệu demo hiện có xe thuộc dòng không hỗ trợ (Yaris Cross, Raize, Wigo, Land Cruiser Prado) — FE ẩn khỏi gợi ý nhưng DB vẫn còn; cần seed lại xe test theo dòng hỗ trợ (kể cả Fortuner/Corolla Cross/Veloz Cross) nếu muốn test đủ dòng.
- BE nên trả `modelCode` đã chuẩn hoá trong `GET /vehicles/mine` (hiện FE phải map theo tên model) và từ chối đặt lịch với dòng xe ngoài danh mục bằng 422 kèm mã lỗi rõ.

### 12.2. Phân biệt mục trong gói / ngoài gói (ai duyệt)

- Hiện BE tạo **mọi** `service_request_item` mới với `approvalStatus=PENDING_APPROVAL` và không cho FE đặt `NOT_REQUIRED`; không có trường phân biệt "trong gói kiểm tra" và "phát sinh ngoài gói".
- FE ẩn hai loại khỏi luồng duyệt khách: mục `itemCode=CUSTOMER_INSPECTION` và mục `DIAGNOSTIC` không phát sinh phí. Chỉ `REPAIR`, `PARTS`, `OPERATION`, `OUT_OF_SCOPE` còn `PENDING_APPROVAL` mới vào "Cần bạn duyệt" và đếm chấm đỏ.
- Hệ quả cần BE sửa gốc:
  - Thêm `approval_origin` (`IN_PACKAGE / RECEPTION_ADDON / INSPECTION_FINDING / EXTRA_WORK`) và cho phép tạo mục `IN_PACKAGE` với `NOT_REQUIRED`.
  - Không trả mục `NOT_REQUIRED` trong danh sách chờ duyệt của khách; nếu trả thì kèm cờ để FE không hiển thị nút duyệt.
  - Mục lẻ tại quầy cần `amount`/`estimated_amount` để khách thấy giá trước khi duyệt; hiện FE chỉ hiển thị mã/tên mô tả, không có tiền.
- Việc kiểm tra trong gói (task `DIAGNOSIS`) do xưởng tự sinh khi bàn giao; khách **không** duyệt lại từng việc trong gói. Nếu BE vẫn trả `PENDING_APPROVAL` cho task kiểm tra, FE customer lọc bỏ đúng như trên — nhưng trạng thái DB sai sẽ ảnh hưởng báo cáo.

### 12.3. Chấm đỏ/đếm số trên menu khách

- FE dựng thông báo từ dữ liệu thật, không có feed thông báo BE:
  - "Xe trong xưởng": badge số = số mục chờ duyệt theo quy tắc 12.2.
  - "Theo dõi sửa chữa", "Hồ sơ bảo hành", "Lịch hẹn của tôi": chấm đỏ khi fingerprint dữ liệu (`id:status`) khác lần xem trước, lưu localStorage `mekong.customer.nav-seen.v1`.
- Muốn thay bằng thông báo thật, BE cần:
  - `GET /api/v1/customer/notifications?unread=true` trả `{id, type, title, link, entityId, createdAt, readAt}`, mỗi sự kiện nghiệp vụ sinh một bản ghi (có job card mới, đổi trạng thái, báo giá chờ duyệt, phát sinh chờ duyệt, lịch hẹn được xác nhận/hủy).
  - `POST /notifications/{id}/read`, `POST /notifications/read-all`.
  - Badge đếm `unread` theo từng mục menu; cần map `type → route` thống nhất với FE.
  - Đẩy realtime (SSE/WebSocket) hoặc polling ngắn; hiện FE dựa vào refetch theo thời gian stale 30–60 giây.

### 12.4. Bằng chứng kiểm tra đợt này

- Chỉ type-check `tsc --noEmit` cho `customer-portal` và `staff-portal` (không chạy build/test theo quy định).
- Kiểm tra bằng browser trên dev server: gói Chuyên đề chọn 4 hệ thống → tạm tính 700.000đ (600.000 + 2×50.000), không còn ô bị khoá; gói Chuyên sâu hiển thị "3 hệ thống trong giá · +100.000đ/hệ thống thêm"; gợi ý garage chỉ còn 6 xe thuộc dòng hỗ trợ (Vios, Innova Cross, Camry, Corolla Altis, Hilux); sidebar khách hiện chấm đỏ ở "Theo dõi sửa chữa" và "Lịch hẹn của tôi", chấm tự tắt sau khi mở mục; phiếu tiếp nhận REC-20261211-00000010 hiển thị "Chuyên đề · 850.000đ" (giá cũ đã chốt), mục test `DIAGNOSTIC` hiện "Không cần duyệt".
- Khu "Hạng mục lẻ ngoài gói" đã làm lại (11/12/2026): bỏ ô "Trạng thái chẩn đoán" cho mục lẻ, mỗi mục chỉ hiện trạng thái duyệt + giải thích; form thêm mới có chọn loại việc (Sửa chữa/Phụ tùng/Thao tác dịch vụ) kèm gợi ý tên việc, nút "Thêm & gửi khách duyệt". Đã thử trên REC-20261211-00000011: thêm "Thay má phanh trước" → banner "Đã thêm việc ngoài gói — đang chờ khách duyệt", mục hiện badge "Chờ khách duyệt", bộ đếm "2 hạng mục lẻ · 1 chờ khách duyệt"; mục trong gói vẫn "Đã duyệt theo gói".
- Chưa nghiệm thu gì trên DB thật/AI; các endpoint thông báo/quote trong mục 12 vẫn là đề xuất.

### 12.5. Sắp xếp lại bước tiếp nhận + phiếu bàn giao xưởng (11/12/2026)

- Trình tự mới trên trang tiếp nhận (staff): **1 Xe & khách → 2 Chốt tiếp nhận → 3 Gói & hạng mục → 4 Bàn giao xưởng**. Bước tự mở theo trạng thái BE: `CHECKING` → bước 2, `RECEIVED` → bước 3; người dùng vẫn bấm lại từng bước để xem.
- Thêm hạng mục lẻ và huỷ hạng mục mở ở cả `CHECKING`/`RECEIVED` (khớp comment API `addStaffReceptionItem`); gói kiểm tra + hệ thống vẫn chỉ là draft FE, chốt vào marker `[WORKSHOP-FLOW]` khi bàn giao.
- Sau khi tạo Job Card thành công, FE mở **«Phiếu bàn giao xưởng»** dạng snapshot in được (CSS `@media print`, khổ A4) gồm 5 khối: xe & khách; chốt tiếp nhận (km, nhiên liệu, checklist ngoại thất, nội thất, hư hỏng thêm, thời điểm khách ký); nhu cầu & gói (hình thức, làn xử lý, gói, hệ thống, phí, chính sách giảm); hạng mục ngoài gói kèm trạng thái duyệt; chỉ đạo xưởng (hẹn trả, ghi chú bàn giao, chìa khoá, cảnh báo an toàn) + ô ký cố vấn/quản đốc/khách. Có nút «In phiếu» và «Vào Job Card»; phiếu xem lại được trong phiên qua nút «Xem / in phiếu bàn giao» ở bước 4.
- Giới hạn & việc BE cần làm:
  - F5/mở lại: FE dựng lại phiếu từ `GET /receptions/{id}` (chốt tiếp nhận, ảnh, hạng mục) + Job Card tìm theo VIN (`GET /job-cards?vin=`) có marker `[WORKSHOP-FLOW]` với `handedOffAt` (hình thức, làn, giờ hẹn trả, ghi chú, chìa khoá, gói/hệ thống/phí). Trang tự mở bước 4, badge «Đã bàn giao» và hiện «Xem / in phiếu bàn giao» thay vì bắt bàn giao lại.
  - Hạn chế của cách ghép: Job Card không có `receptionId` nên FE ghép theo VIN + `handedOffAt ≥ receivedAt`, chọn bản mới nhất (nhiều Job Card cùng VIN có thể ghép nhầm bản cũ nếu ký ức marker không còn đúng); «Lập lúc» lấy theo `handedOffAt` chứ không phải lần in đầu; nếu bước ghi marker thất bại sau khi tạo Job Card thì không dựng lại được và lần bàn giao sau vẫn nhận lỗi trùng Job Card.
  - Đề xuất field thật trên Job Card/Reception: `request_mode`, `promised_at`, `advisor_note`, `key_received`, `handed_off_at`, `handed_off_by` + snapshot gói (`inspection_package_code`, `inspection_system_codes`, `inspection_fee`, `policy note`) + `reception_id` trên Job Card để ghép chắc chắn.
  - Đề xuất `GET /job-cards/{id}/handover-sheet` (hoặc `/receptions/{id}/handover`) trả đúng dữ liệu đã chốt để in lại/PDF; lý tưởng là render PDF server-side.
  - Reception hiện vẫn ở `RECEIVED` sau bàn giao; nếu BE thêm trạng thái `HANDED_OFF/CLOSED` thì FE cần map thêm bước và chặn bàn giao trùng.
- Bằng chứng (11/12, dev server, chưa chạy test/build): `tsc --noEmit` staff-portal sạch. REC-20261211-00000011 (gói Tổng quát, 3 mục lẻ) bàn giao → Job Card `JC-20261211-A4EDDCF7`, phiếu hiện đủ 5 khối + nút in; REC-20261211-00000010 đã có Job Card mở nên BE trả lỗi trùng, FE chuyển sang Job Card cũ đúng hành vi hiện có.
- Bổ sung cùng ngày (mất phiếu sau reload): mở lại REC-20261211-00000011 và REC-20261211-00000010 bằng URL khi state trong bộ nhớ đã mất — trang tự chuyển bước 4, badge «Đã bàn giao», phiếu dựng lại khớp dữ liệu gốc (VIN, người bàn giao, km/nhiên liệu, checklist, gói + 9/2 hệ thống, phí, hạng mục + trạng thái duyệt, hẹn trả, ghi chú, chìa khoá). REC-10 dựng từ Job Card `JC-20261211-83B2F714` mở từ trước (`handedOffAt` 12:15).

