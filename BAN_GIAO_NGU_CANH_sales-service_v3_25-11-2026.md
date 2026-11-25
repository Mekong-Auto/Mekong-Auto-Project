# BÀN GIAO NGỮ CẢNH – sales-service (Mekong Auto 3S)

Cập nhật 25/11/2026 (sau P16). Code Sales đã nghiệm thu tới **Phase 16** (`7e62079` trên `feature/sales-p16-security-logging-verification`, đã push). Nhánh tài liệu `docs/sales-post-p16-progress-correction` mang cả code P16 lẫn 4 tài liệu cập nhật sau P16; các phase tiếp theo tách từ **HEAD mới nhất của chuỗi này** để giữ cả code lẫn `AGENTS.md`/tiến độ. Kế hoạch merge về `feature/backend-sales` đã hủy. Trạng thái xoay `SALES_DB_PASSWORD` (từng lộ ở `9084e41`) hiện **chưa xác minh** trong phiên này. Bước đề xuất kế tiếp: **P17 Bước A** (đối chiếu/lập kế hoạch FE `Customer – Lead – Activity` nếu được giao phạm vi FE, hoặc đặc tả backend-only snapshot `items`/ký hợp đồng).

## 1. Master Prompt và quy tắc cứng

**Vai trò:** Senior Backend Engineer phụ trách DUY NHẤT `sales-service`. Mỗi phase chia BƯỚC A (plan/đề xuất) và BƯỚC B (code + test thật), xong mỗi bước DỪNG chờ duyệt. Báo cáo mẫu A–H (Tóm tắt, File, Endpoint, Test thủ công, Khớp FE, Quyết định/câu hỏi mở, Dọn dẹp, Commit) kèm mục "DB" và, từ P13, mục "CHO TUI TỰ COMMIT".

**Tech stack:** Java 21 (pom: `java.version/source/target=21`, chưa có `maven.compiler.release`), Spring Boot 3.5.x, Spring Data JPA, Spring Security (`@PreAuthorize`), jakarta.validation, PostgreSQL 17, `ddl-auto=validate` (không tắt). `controller → service → repository`, DTO tách entity, mapper thủ công. Không thêm dependency, không H2/Testcontainers.

**Kiểu dữ liệu:**
- ID nội bộ `UUID`. VIN `String` 17 ký tự (regex `^[A-HJ-NPR-Z0-9]{17}$`, uppercase, WMI `MR2/MR0/RKL/RL4/JTN`).
- Tiền `BigDecimal(15,2)`, không `float/double`: scale > 2 → 400 (`1.001`), `1.000` hợp lệ, JSON số dạng thường, vượt phạm vi → 422. **Kiểm giới hạn trên giá trị đã gộp/tổng, không chỉ từng khoản.** Làm tròn `HALF_UP`, scale 2.
- Thời gian `OffsetDateTime/Instant` ↔ `TIMESTAMPTZ`; request bắt buộc offset, response UTC ISO-8601.
- ID liên service (`model_id`, `variant_id`...) không có FK xuyên DB.

**Contract chung:**
- Prefix `/api/v1/sales`; response `{data, message?, meta?}`.
- Paging **1-based** `{page, pageSize, total, totalPages}` (mặc định 20, tối đa 100, sort whitelist + khóa phụ id).
- Lỗi **6 field** `{status, code, message, details, timestamp, path}`; không lộ SQL/constraint/PII, không log dữ liệu cá nhân.
- Status 400/401/403/404/409/422; 503 cho lock timeout, Vehicle lỗi, cờ tắt.
- CORS chỉ `GET, POST, PATCH, OPTIONS` (PUT/DELETE bị chặn 403).

**RBAC (mã trần, converter chuẩn hóa `ROLE_...`):**
- `CAR_SALES_STAFF`: chỉ dữ liệu của mình, người khác → **404** (riêng ghi trên bàn giao của người khác → **403**).
- `SALES_MANAGER`: toàn quyền nghiệp vụ Sales, **nhưng KHÔNG được xác nhận tiền** (chỉ FINANCE_CASHIER).
- `GENERAL_MANAGER`: chỉ đọc.
- `FINANCE_CASHIER`: chỉ đọc ở Sales, **ngoại lệ từ P14: là role DUY NHẤT ghi `confirm-deposit` và `confirm-payment`**.
- `SYSTEM_ADMIN`: 403 hầu hết endpoint, không sửa số liệu kinh doanh/dòng tiền. `CUSTOMER`: 403 hầu hết endpoint, ngoại lệ xem bản rút gọn biên bản bàn giao `COMPLETED` của chính mình.
- Anonymous 401. Staff gửi filter `salesStaffId` → 403.
- Tài liệu Role của Sale (ma trận D): `CAR_SALES_STAFF` (tài liệu ghi `SALES_STAFF`) được hoàn tất bàn giao khi đủ điều kiện, Manager giám sát/xử lý ngoại lệ.

**Dev Auth:** chỉ khi profile `dev` + `sales.security.dev-auth-enabled=true` + bind loopback + không production/staging; header `X-Dev-User-Id` / `X-Dev-Role`; không có role mặc định; có startup guard. UUID seed (prefix `11111111-1111-4111-8111-111111111`): admin `101`, GM `102`, sales.manager `103`, staff01 `104`, staff02 `105`, finance `110`, khách `201`/`202`. Manager 2 fixture: `77777777-7777-4777-8777-777777777777`.

**Cấm tự ý:** đổi schema (chỉ ĐỀ XUẤT SQL), sửa ngoài `backend/sales-service/` (trừ khi được duyệt riêng, vd. di dời SQL), sửa `.env.local`, thêm dependency, làm trước phase. Mơ hồ thì hỏi; tài liệu mâu thuẫn thì liệt kê, không tự chọn. Không để `.phase-tmp/`, không dừng/kill tiến trình Java, xóa script tạm.

**Quy tắc Git (cập nhật sau P16):** phase mới tạo nhánh `feature/sales-p<số>-<tên>` từ HEAD mới nhất của chuỗi Sales hiện tại (giữ cả code đã nghiệm thu `7e62079` lẫn `AGENTS.md`/tiến độ); một đầu mối Git duy nhất khi 3 agent dùng chung working tree; Technical Lead được phép tự review/soạn bước tiếp theo và agent tự `add`, `commit` (đúng phạm vi, không `git add .`) và `push` nhánh phase sau khi hoàn tất kiểm thử/cleanup mà không cần hỏi lại thao tác Git đã ủy quyền; **không merge ngược** vào nhánh phase cũ hoặc `feature/backend-sales`; merge, xóa nhánh và force-push không nằm trong quyền tự động. Giữ nguyên quyền riêng của user với SQL ghi, JAR và giới hạn module.

**Quyền DB ủy quyền:** chỉ `mekong_sales` (và `mekong_vehicle` đọc), không in mật khẩu (nạp biến `SALES_DB_*` từ `.env.local` vào process, không echo). Truy vấn kiểm tra chỉ đọc tự do. Migration chỉ chạy đúng SQL đã "ĐƯỢC DUYỆT" (backup `pg_dump`, một transaction, guard). Cấm DROP/TRUNCATE/CASCADE.

**Quy trình SQL ghi (từ P13, bắt buộc):** (1) mọi SQL ghi (fixture đặc biệt như đặt reservation hết hạn, cleanup) phải được **IN NGUYÊN VĂN trong câu trả lời**, không chỉ link file (người duyệt không mở được file trong `%TEMP%`); (2) **diễn tập bằng `ROLLBACK` trước** rồi mới chạy thật bằng `COMMIT` sau khi được duyệt; (3) có guard `current_database()`, `ROW_COUNT` đúng kỳ vọng, `WHERE` khóa theo UUID manifest + marker; (4) nếu guard/checksum raise lỗi thì DỪNG và báo, không sửa script để ép chạy; (5) **không dùng SQL để dựng trạng thái nghiệp vụ** (vd. `FULLY_PAID`): fixture đi qua API, chỉ trừ đúng các tình huống API không dựng được (reservation hết hạn).

**Seed/baseline/dọn dữ liệu:**
- Trước request đầu tiên chụp baseline 13 bảng sales + `vehicle_inventory`/`pdi_inspections` (số dòng + checksum PK/`updated_at` + checksum toàn dòng). **Lưu script checksum + kết quả bền vững ngoài repo** tại `%TEMP%\mekong-sales-baselines\<phase>\`, không xóa cùng script HTTP tạm, để cuối phase so lại đúng thuật toán. **Nên sao thư mục `%TEMP%\mekong-sales-baselines\` (P11–P14) sang nơi an toàn**, Windows có thể dọn Temp.
- Mọi lệnh ghi chỉ nhắm UUID do agent tạo (ghi manifest ngay khi nhận response), lệnh lên seed chỉ là GET. Khách test tiền tố `TEST-Pxxx` (kèm run-id).
- Cleanup: một transaction có `LOCK TABLE`, guard FK hai chiều, marker kiểm hai chiều (có marker mà không trong manifest, hay ngược lại, đều dừng), chỉ COMMIT khi `RETURNING` khớp manifest, và (từ P14) tính lại checksum 13 bảng Sales ngay trong transaction so với baseline; sau COMMIT so lại 15 bảng ngoài transaction.
- Race: từ P13 chạy **2 lượt** mỗi kịch bản (thay quy ước ≥3 lượt cũ), mỗi lượt dùng contract/reservation/VIN riêng, hai request thật sự đồng thời (có mốc thời gian chồng lấn), kèm SELECT trạng thái/`xmin`/`updated_at` trước và sau.

**Quy tắc kỹ thuật tái dùng:**
- `updated_at` do DB trigger làm chủ: `saveAndFlush` + `refresh` trước khi dựng response. Replay/no-op không đổi `updated_at`.
- PATCH rỗng/giống hệt không UPDATE (chứng minh bằng `xmin`, đọc lại `xmin` ngay trước mỗi case).
- Khóa dòng (kèm owner với Staff) trước khi kiểm trạng thái; advisory lock có namespace riêng; bắt unique violation theo tên constraint thật. Thứ tự khóa luôn **contract → handover → reservation** (hồ sơ con sau contract), trong transaction thật (tránh self-invocation).
- Gọi `VehicleClient` TRƯỚC khi mở transaction ghi.
- Mỗi phase kiểm race (2 lượt) và ma trận 6 role + anonymous.
- **Bài học chỉ lộ khi chạy JAR/PostgreSQL thật (mock test không bắt được):** (1) `@PathVariable/@RequestParam/@RequestHeader` phải có tên tường minh; (2) `@ConditionalOnBean` trên service khiến service vắng mặt → 500 (sửa bằng wiring tường minh + wiring test); (3) DTO PATCH phân biệt field vắng với `null` tường minh, field bắt buộc gửi null → 400; (4) `GlobalExceptionHandler` phải log class + message đã lọc cho 400/500; (5) PATCH `{}` kiểm bằng Jackson thật; (6) JSON body test phải hợp lệ (đã có lần mẫu thiếu dấu nháy), luôn gửi bằng file `--data-binary`.

**Giao thức chạy app (đã chốt):** user TỰ chạy app trong terminal PowerShell riêng (Ctrl+C app cũ, kiểm cổng 8082 trống, nạp `SALES_DB_URL/USERNAME/PASSWORD` từ `backend/sales-service/.env.local` vào process, chạy `C:\Users\pc\.jdks\jbr-21.0.10\bin\java.exe -jar backend\sales-service\target\sales-service-1.0.0-SNAPSHOT.jar`) và tự kiểm `curl.exe -m 10 http://127.0.0.1:8082/health`; agent chỉ gọi HTTP bằng `curl.exe --data-binary "@file"` (JSON UTF-8 không BOM, timeout 30s, ghi kết quả ra file rồi đọc), không khởi động/dừng/kill Java; build lại JAR thì nhờ user Ctrl+C trước. Cờ khởi động: `--spring.profiles.active=dev --server.address=127.0.0.1 --server.port=8082 --spring.jpa.hibernate.ddl-auto=validate --sales.security.dev-auth-enabled=true --sales.vehicle.dev-jdbc-enabled=true --sales.vin-reservation.expiry-job-enabled=false` và `--sales.features.{test-drives,quotations,vin-reservations,contracts,registration-expenses,bank-loan-dossiers,vehicle-handovers,finance-confirmations}-enabled=true`. Mặc định (application.yml) các cờ handover/finance-confirmations đều **false**, chỉ bật ở profile dev.

## 2. Trạng thái DB (PostgreSQL 17 local)

- **Schema v2 đã nạp** (22/11). Các migration cũ (TIMESTAMPTZ, cột duyệt báo giá, cột hợp đồng) đã **mất** cùng `DROP SCHEMA public CASCADE`. Hiện **không có migration nào chạy thêm** trên v2. (Khảo sát 25/11 ghi container Docker `mekong-postgres-17` đang Exited; DB dùng để kiểm thử ở các phase là PostgreSQL local, cần thống nhất lại khi viết tài liệu cho nhóm.)
- `mekong_identity`: 6 bảng (11 role, 13 user). `mekong_vehicle`: 5 bảng (300 VIN, 12 variant, 185 PDI), sales chỉ đọc qua adapter JDBC read-only (ngoại lệ tạm thời, chỉ profile dev).
- `mekong_sales`: 13 bảng, seed: customers 400, leads 1000, lead_assignments 0, lead_activities 2, test_drive 2, promotions 1, quotations 201, vin_reservations 201, contracts 200, contract_items 3, registration_expenses 199 (49 `PREPARING` / 150 `SETTLED`, `case_code` `DKH-2026-0001..0200`), bank_loan_dossiers 2 (`DISBURSED` + `UNDER_REVIEW`, cả hai contract `FINANCING`), vehicle_handovers 150. **Sau mọi lần dọn Phase 11, 12, 13, 14, 15/15 bảng khớp baseline** (P12, P13, P14 khớp cả count + hai checksum; P11 chỉ khớp count + chứng minh `updated_at` seed không đổi).
- 9 trigger (8 `updated_at` + `trg_enforce_handover_gate`), index `uq_vin_reservations_active_vin`, 34 cột TIMESTAMPTZ. `trg_enforce_handover_gate`: biên bản phải khớp VIN hợp đồng, `contract_status = 'FULLY_PAID'` và `paid_amount >= total_price` ngay từ INSERT `DRAFT`, `COMPLETED` đòi `pdi_passed_snapshot = true`. Có `UNIQUE(vehicle_handovers.contract_id)` và `UNIQUE(sales_contracts.vin)`; `chk_contract_fully_paid_amount` (FULLY_PAID đòi `paid_amount >= total_price`); `chk_locked_requires_deposit` (LOCKED đòi `deposit_id`, chỉ là tham chiếu logic sang Finance, không FK).
- `sales_contracts.reservation_id` nullable ở schema nhưng API tạo hợp đồng yêu cầu reservation.
- Catalog contract status: `DRAFT`, `DEPOSITED`, `DISBURSED`, `FULLY_PAID`, `CANCELLED` (seed chỉ có `DEPOSITED` 15, `FULLY_PAID` 185). Không có trigger kiểm chuyển trạng thái hợp đồng.
- `mekong_finance` **chưa nạp**, `finance-service` chỉ là skeleton, `FinanceClient` chỉ là stub → tiền cọc/thanh toán tạm do `FINANCE_CASHIER` xác nhận trong Sales (P14).
- Bản SQL đã nạp là bản **đã sửa** (`location VARCHAR(100)`; UUID `l000000N`→`5000000N`, `p0000001`→`60000001`), SHA-256 bắt đầu `56f6b1b5fa936194` (02) và `ef66722cb9686cad` (03). Hai file 02/03 trong thư mục upload lần trước có **mã băm khác** (có `NVARCHAR(64)`), đừng nạp nhầm.
- Backup: `mekong_sales-before-v2-20261122-102452426.dump` (`$env:TEMP`).
- Seed bất thường:
  - 1 reservation seed `PENDING_DEPOSIT` (VIN `MR0KB9CD5L5340503`) đã quá hạn nhưng vẫn "hoạt động", nên job hết hạn **tắt** trên DB thật. Vì vậy case "reservation hết hạn" phải dựng bằng SQL fixture có duyệt (đặt `expires_at` quá khứ trên reservation do agent tạo).
  - 600/1000 lead seed có `customer_id` null.
  - VIN vừa `LOCKED` vừa thuộc hợp đồng `DEPOSITED` là dữ liệu minh họa, không dùng trong test.
  - Catalog Vehicle: 0 VIN có PDI `FAILED` → nhánh `FAILED` chỉ kiểm bằng unit test; VIN PDI `PASSED` và `PENDING` đủ dùng.

## 3. Đã hoàn thành

**Package** `com.mekong.sales`: `config`, `security`, `controller`, `service`, `repository`, `entity`, `dto.request/response`, `exception`, `mapper`, `client` (`VehicleClient`, `DevJdbcVehicleClient`, `FinanceClient`, `StubFinanceClient`). Cờ `sales.features.*` + startup guard; cờ tắt → 503 `FEATURE_REALIGNING_IN_PROGRESS`. **359 test Maven đậu (0 failure/error/skip) trên JDK 21.0.10** (227 → 253 P13 → 306 P14 → 342 P15 → 359 P16), gồm unit, `@WebMvcTest` và `@SpringBootTest` mock repository (không thay thế kiểm chứng PostgreSQL thật). Kiểm tích hợp thật làm qua JAR + HTTP + SQL.

**Entity:** Customer, Lead, LeadAssignment, LeadActivity, TestDriveAppointment, SalesQuotation, VinReservation, SalesContract, SalesContractItem, RegistrationExpense, BankLoanDossier, VehicleHandover (+ `HandoverStatus`).

**Customer:** `GET/POST /customers`, `GET/PATCH /customers/{id}`. Staff và Manager ghi, GM và Finance đọc. Có `preferredContactMethod` (mặc định `PHONE`), `consentMarketing`; trùng SĐT/giấy tờ → 409.

**Lead (P3, P4, 8.5a):**
- Endpoint: `/leads`, `/leads/{id}`, `PATCH .../status`, `PATCH .../assignment`.
- Trạng thái `NEW → CONTACTED → TEST_DRIVEN → NEGOTIATING` (không lùi); `LOST` từ trạng thái chưa kết thúc; `WON` không đặt được qua API; `WON/LOST` là cuối.
- Staff tạo thì tự gán owner; Manager phải gửi `assignedSalesStaffId`. `aiScore`/`aiClassification` chỉ đọc (chưa tích hợp `ai-service`).
- Gán lại chỉ Manager, ghi 1 dòng `lead_assignments` cùng transaction; gán lại đúng owner là no-op; lead `WON/LOST` → 422.
- Filter `overdue=true`, sort `aiScore`. Gán lại lead không đổi owner của lịch/báo giá/hợp đồng đã có.
- `lead_code` hiện **không** được sinh khi tạo lead (cột `insertable=false`, schema nullable, không generator) – nợ CRM (TD-06).

**Lead activity (3b):** `GET/POST /leads/{id}/activities`, bất biến (PATCH/DELETE → 405), 8 loại theo CHECK. POST khóa dòng lead → INSERT → chỉ UPDATE lead khi đổi: `lastContactDate` chỉ tăng, `nextFollowUpDate` đặt khi là hoạt động mới nhất. `nextActionAt` phải sau `occurredAt` (422); `occurredAt` không quá tương lai 5 phút. Lead `WON/LOST` vẫn lưu hoạt động nhưng không cập nhật lead.

**Test drive (8.5b):** `/test-drives` (+ `/status`, `/feedback`). `end_at = start + 60 phút`. Chống trùng theo khoảng giao nhau cùng VIN hoặc cùng staff (409 `TEST_DRIVE_CONFLICT`, advisory lock). `SCHEDULED → COMPLETED|CANCELLED`; feedback chỉ khi `COMPLETED`. Chưa có endpoint cho khách vãng lai đặt lịch trên Customer Portal.

**Quotation (8.5c):** `/quotations` (+ `submit`, `approve`, `reject`).
- `total = base + accessories + registrationFee + insurance − discount`; `requiresManagerApproval = discount > base × limit%` (mặc định **0%**, hạn mức thật chưa có).
- Submit tính lại cờ: vượt → `PENDING`, trong hạn mức → tự `APPROVED`. Approve/reject chỉ Manager, cấm tự duyệt (422). Reject cần `reason`.
- `quotationCode` `BG-YYYY-NNNN` (advisory lock). Quá `validUntil` thì submit/approve → 422, reject vẫn được.

**VIN reservation (9a + P13 + P14):** `/vin-reservations` (+ `extend`, `cancel`, **`confirm-deposit` từ P14**).
- Tạo `PENDING_DEPOSIT` từ báo giá `APPROVED`, giữ 48 giờ, mỗi báo giá một lệnh hoạt động. Kiểm variant, trạng thái kho, chưa có hợp đồng dùng VIN.
- Extend chỉ Manager (≤72 giờ/lần, tổng ≤14 ngày). Staff chỉ hủy `PENDING_DEPOSIT` của mình; Manager hủy cả `LOCKED`.
- Reservation đã có hợp đồng thì không hủy/expire được (422 `RESERVATION_HAS_CONTRACT`).
- `LOCKED` nay đạt được qua `confirm-deposit` (P14). `CONVERTED_CONTRACT` đạt khi bàn giao `/complete` (P13).

**Contract (8′ + P12 + P14):** `GET/POST /contracts`, `GET/PATCH /contracts/{id}`, **`POST /contracts/{id}/confirm-payment` (P14)**.
- Tạo `DRAFT` từ `reservationId` (reservation `PENDING_DEPOSIT` còn hạn hoặc `LOCKED` đều được); `totalPrice = quotation.totalAmount − registrationFeeEstimated`. Số hợp đồng `HDMB-YYYY-NNNN`, retry ≤5.
- PATCH chỉ `paymentMethodExpected` (CASH/BANK_TRANSFER/FINANCING/OTHER, mặc định `BANK_TRANSFER`), chỉ khi `DRAFT`. Từ P12: chặn đổi khỏi `FINANCING` khi đã có hồ sơ vay chưa `REJECTED/CANCELLED` → `422 LOAN_DOSSIER_EXISTS`.
- **Chưa có:** hủy hợp đồng (v2 thiếu cột hủy, UNIQUE `vin` toàn bảng nên hợp đồng nháp giữ VIN vĩnh viễn), CRUD item, ký (**không API nào đặt `signed_at`**).

**Registration expenses – thu chi hộ (Phase 11, ĐÃ ĐÓNG):**
- Endpoint: `GET /registration-expenses`, `GET /registration-expenses/{id}`, `GET|POST|PATCH /contracts/{contractId}/registration-expense`, `PATCH .../registration-expense/status`. Cờ `sales.features.registration-expenses-enabled`.
- Sales ghi 4 khoản ước tính (`taxFeeEstimated`, `plateFeeEstimated`, `inspectionFeeEstimated`, `serviceFee`), `assignedStaffId` (Staff chỉ đặt chính mình hoặc bỏ trống, người khác → 403), `notes`. `estimatedTotal` tính khi trả response, không lưu DB; tổng vượt `9999999999999.99` → `422 REGISTRATION_EXPENSE_AMOUNT_OUT_OF_RANGE`.
- Chỉ chuyển `PREPARING → SUBMITTED`. Sau `SUBMITTED` chỉ sửa `notes`; từ `PROCESSING` trở đi khóa (`422 REGISTRATION_EXPENSE_LOCKED`, chỉ kiểm bằng test mock). Finance chỉ đọc các cột thu/chi thực tế, biển số (chưa có API ghi: TD-04, ngoài phạm vi P11 đã duyệt).
- Một hồ sơ mỗi contract bằng service (`409 REGISTRATION_EXPENSE_ALREADY_EXISTS`); `case_code` `DKH-YYYY-NNNN` sinh bằng advisory lock + retry ≤5.
- Kiểm thật: race A/B/C mỗi kịch bản 3 lượt; ma trận role + CORS đạt.

**Bank loan dossiers – hồ sơ vay (Phase 12, ĐÃ ĐÓNG về chức năng):**
- Endpoint: `GET /bank-loan-dossiers`, `GET /bank-loan-dossiers/{dossierId}`, `GET|POST|PATCH /contracts/{contractId}/bank-loan-dossier`, `PATCH .../bank-loan-dossier/status`. Cờ `sales.features.bank-loan-dossiers-enabled`.
- Điều kiện tạo: contract `paymentMethodExpected=FINANCING`; `0 < loanAmountRequested <= contract.totalPrice`; lãi suất `0..100`; `loanTermMonths > 0`; `bankName` và `loanAmountRequested` bắt buộc. Một hồ sơ mỗi contract bằng service (`409 BANK_LOAN_DOSSIER_ALREADY_EXISTS`).
- Máy trạng thái: Staff owner hoặc Manager `PREPARING → SUBMITTED`; chỉ Manager `SUBMITTED → UNDER_REVIEW → APPROVED|REJECTED` và `PREPARING/SUBMITTED → CANCELLED`. `DISBURSED`/`disbursed_at` chỉ đọc (cột `insertable=false, updatable=false`, thuộc Finance, TD-05 phase sau). `REJECTED` bắt buộc `reason`, nối vào `notes`.
- Kiểm thật: 13 lượt race, cleanup 41/41 UUID, 15/15 bảng khớp count + 2 checksum.

**Vehicle handovers – bàn giao xe (Phase 13, ĐÃ ĐÓNG):** nhánh `feature/sales-p13-vehicle-handovers`, commit `3bb683d`, merge vào `feature/backend-sales` ở `4e995b0`.
- Endpoint: `GET /vehicle-handovers`, `GET /vehicle-handovers/{handoverId}`, `POST /contracts/{contractId}/vehicle-handover`, `PATCH /vehicle-handovers/{handoverId}`, `POST /vehicle-handovers/{handoverId}/complete`. Cờ `sales.features.vehicle-handovers-enabled`. Không có `PUT/DELETE/cancel`.
- Quyền: `CAR_SALES_STAFF` phụ trách hợp đồng và `SALES_MANAGER` tạo/sửa `DRAFT`/`complete`; Staff khác → 403; Finance/GM chỉ đọc; `SYSTEM_ADMIN` 403; `CUSTOMER` chỉ xem bản rút gọn (`id, vin, status, handoverDate`) khi `COMPLETED` của chính mình, còn lại 404 (qua `contract.customerId → customer.userId = actor`).
- Máy trạng thái `DRAFT → COMPLETED`. Chữ ký (`customerSignatureUrl`, http/https) bắt buộc ngay khi tạo; `checklistResult` validate lỏng (không rỗng, ≤16 KB, không NUL); cổng thanh toán **`contract_status = FULLY_PAID` và `paid_amount >= total_price`** (HALF_UP scale 2), phản chiếu trigger DB. KHÔNG có công thức gộp cọc/vay/thu hộ.
- Lỗi: `422 HANDOVER_CONTRACT_NOT_FULLY_PAID`, `HANDOVER_RESERVATION_MISSING|EXPIRED|CANCELLED`, `HANDOVER_PDI_DATA_MISSING`, `HANDOVER_PDI_NOT_PASSED`, `HANDOVER_NOT_EDITABLE`; `503 VEHICLE_SERVICE_UNAVAILABLE`; `409 HANDOVER_ALREADY_EXISTS`. PDI qua `VehicleClient.findByVin` (chỉ `PASSED` mới `COMPLETED`, cập nhật `pdi_passed_snapshot` rồi chuyển reservation sang `CONVERTED_CONTRACT` cùng transaction; reservation sẵn `CONVERTED_CONTRACT` giữ nguyên).
- Idempotency: POST lặp cùng payload → 200 bản cũ, khác payload → 409; `/complete` lặp → trả bản `COMPLETED`, giữ timestamp.
- Kiểm thật: smoke 44 request + 4 lượt race (POST cùng/khác payload, `/complete` đồng thời) đạt; cleanup 46/46 UUID, 15/15 bảng khớp. Nhánh PDI `FAILED`, thiếu dữ liệu, reservation thiếu và Vehicle unavailable chỉ kiểm bằng unit test.
- Không có cancel biên bản (cần đổi schema); FE lệch: lịch hẹn, người nhận, địa điểm, ghi chú giao xe không có cột DB.

**Xác nhận cọc và thanh toán (Phase 14, ĐÃ ĐÓNG):** nhánh `feature/sales-p14-deposit-payment-confirm` (20 file: 9 tạo, 11 sửa), user tự commit `feat(sales): confirm deposits and absolute payment snapshots` rồi merge vào `feature/backend-sales` (xác nhận hash khi có).
- **Bối cảnh:** `finance-service` chỉ là skeleton nên Sales mở endpoint tạm cho `FINANCE_CASHIER`. **Phương án A:** giữ nguyên schema; Sales chỉ giữ snapshot (`deposit_id` tham chiếu + `paid_amount` tổng đã thu tuyệt đối), sổ giao dịch thuộc Finance. Cờ `sales.features.finance-confirmations-enabled` (false mặc định, true ở dev); security chặn role sai (401/403) trước khi cờ tắt trả 503.
- `POST /vin-reservations/{reservationId}/confirm-deposit` body `{"depositId":"UUID"}`: `PENDING_DEPOSIT` còn hạn → `LOCKED` + ghi `deposit_id`. Không kiểm số tiền, không mức cọc tối thiểu. Cùng reservation + cùng `depositId` → 200 no-op; khác `depositId` → 409; cùng `depositId` trên reservation khác → 409 (advisory lock theo `depositId`); `EXPIRED/CANCELLED/CONVERTED_CONTRACT` → 422 (`RESERVATION_EXPIRED`...). Chỉ khóa reservation.
- `POST /contracts/{contractId}/confirm-payment` body `{"confirmedPaidAmount":1000.00}` (tổng tuyệt đối đã thu, gồm cả cọc): scale ≤ 2, > 0, ≤ `total_price` (vượt → 422), không nhỏ hơn `paid_amount` hiện tại (409), bằng → 200 no-op. Reservation phải `LOCKED` (không thì `422 DEPOSIT_NOT_CONFIRMED`); chặn khi hợp đồng `CANCELLED` hoặc đã có handover `COMPLETED`. `0 < paid < total` → `DEPOSITED`; `paid = total` → `FULLY_PAID` (cho nhảy thẳng từ `DRAFT`). **Không** gán `signed_at`, không dùng `DISBURSED`, không giảm tổng/hoàn tiền. Khóa contract trước (contract → handover → reservation).
- Thiết kế để adapter Finance sau này xác thực upstream rồi gọi lại cùng `FinanceConfirmationService` (tiếp tục gửi snapshot tuyệt đối). Controller/service/policy tách riêng, không đổi chính sách tạo hợp đồng, hết hạn/hủy/gia hạn hiện có, cổng bàn giao P13.
- Kiểm thật: 141 request HTTP (smoke P13 hồi quy + E2E P14 hoàn toàn qua API + lỗi 400/401/403/404/409/422), 8 lượt race (cùng `depositId` 200+200; khác `depositId` 200+409; tổng 600/1000 kết thúc `FULLY_PAID 1000.00` không mất cập nhật; confirm vs cancel cho cả hai thứ tự tuần tự), case reservation hết hạn bằng SQL fixture có duyệt (`422 RESERVATION_EXPIRED`, `xmin/updated_at` không đổi); cleanup 56/56 UUID, **15/15 bảng khớp baseline** và 0 dòng `TEST-P14`.
- Bằng chứng và báo cáo cuối: `%TEMP%\mekong-sales-baselines\phase14\live-20261125-045803\` (`P14_FINAL_REPORT.md`, `final-summary.json`, `manual-test-guide.ps1`...).

**Analytics & Customer Progress (Phase 15, ĐÃ ĐÓNG & PUSH):** nhánh `feature/sales-p15-analytics-customer-progress`, commit `b146092`.
- `GET /analytics/staff-conversion`, `GET /analytics/lead-classification` (chỉ `SALES_MANAGER`, `GENERAL_MANAGER`; cohort `lead.created_at ∈ [from, to)`, `EXISTS` chống đếm lặp, `DEPOSITED/DISBURSED/FULLY_PAID`, `handedOverLeads` theo phương án b, `BigDecimal` `HALF_UP` scale 2, `0 → null`, `Duration <= 366` ngày, `REPEATABLE_READ`). Cờ `sales.features.analytics-enabled` (false mặc định, true dev).
- `GET /me/contracts`, `GET /me/contracts/{contractId}/progress` (chỉ `CUSTOMER`; `actor.userId → customers.user_id → sales_contracts.customer_id`, `404 CONTRACT_NOT_FOUND` đồng nhất, DTO whitelist, List nhiều hồ sơ con, `handover` ẩn `DRAFT`). Cờ `sales.features.customer-progress-enabled` (false mặc định, true dev).
- Kiểm thật: JAR P15 (`7A77847B...`), 342/342 Maven, smoke RBAC/SQL/E2E `TEST-P15-LIVE` đến `COMPLETED`, cleanup 7/7 UUID đã `COMMIT`, **15/15 bảng** khớp baseline; bằng chứng ở `%TEMP%\mekong-sales-baselines\phase15\live-20261125-073800\`.

**Rà soát Security, Log & Runtime (Phase 16, ĐÃ ĐÓNG & PUSH):** nhánh `feature/sales-p16-security-logging-verification`, commit `7e62079` (**mốc Sales hiện tại**).
- `SecurityConfig`: thêm 4 `GET` matcher cho `/registration-expenses/**` và `/bank-loan-dossiers/**` (chặn `403` cho `CUSTOMER`/`SYSTEM_ADMIN` trước `503`).
- `GlobalExceptionHandler`: bỏ `Throwable` gốc khỏi `log.error` của `unexpected`; chỉ log `class`, top frame `location` và `sanitize(message)`.
- Kiểm thật: 359/359 Maven, JAR P16 (`76CC071E...`), Turn A (`24/24` PASS + đo runtime statement: Analytics `1–2`/`1`, Customer list `1–4` tùy nhánh, Progress `7`/`2` khi `404`, `403` = `0` session), Turn B (`20/20` PASS cờ tắt `401/403` trước `503`), GET-only không fixture/cleanup, **15/15 bảng** khớp baseline; bằng chứng ở `%TEMP%\mekong-sales-baselines\phase16\live-20261125-094800\`. Không chạy lại write E2E P13/P14 trong P16 (giữ kết quả P14/P15 làm bằng chứng lịch sử).

**Thứ tự khóa:** tạo reservation = báo giá → advisory VIN; tạo hợp đồng = báo giá → reservation → advisory số hợp đồng; gia hạn/hủy = dòng reservation; thao tác lead = khóa dòng lead; hồ sơ thu chi hộ / hồ sơ vay = khóa dòng contract → hồ sơ; xác nhận cọc = khóa dòng reservation (+ advisory `depositId`); xác nhận thanh toán và bàn giao = contract → handover → reservation. Không chu trình, không deadlock.

## 4. Git và hạ tầng (cập nhật 25/11/2026)

- Repo `Mekong-Auto-Project`, remote `origin` (GitHub Mekong-Auto), default branch `develop`. Branch làm việc `feature/backend-sales`. Fetch mặc định chỉ theo dõi một ref, nên fetch tường minh `refs/heads/develop:refs/remotes/origin/develop`.
- Hai commit Sales đã push: `9084e41` (sales-service + 3 SQL), `e0cd937` (103 file: contract, giữ VIN, activity, P11, P12 + test).
- **Merge develop** commit local `e448528f37fa97024476c710fb5312fc46e09609` (`merge: sync develop into backend sales and relocate PostgreSQL v2 scripts`), parent 1 `e0cd937…`, parent 2 `4bc7653…` (`origin/develop`). Backup branch local `backup/backend-sales-pre-develop-merge-e0cd937` trỏ `e0cd937`.
- **Commit `.env`** `7e2c2bc95a6d9b430bcff8e86bf837f9be0eb122` (`chore(sales): stop tracking local environment credentials`): `git rm --cached backend/sales-service/.env.local` (file local còn nguyên, bị ignore), thêm `backend/sales-service/.gitignore` và `backend/sales-service/.env.example` (13 tên biến, placeholder `CHANGE_ME`). **`SALES_DB_PASSWORD` đã từng được push** lên `origin/feature/backend-sales` (từ `9084e41`) → **phải xoay mật khẩu DB**; xử lý lịch sử cần duyệt riêng với người quản lý repo. `mobile-app/.env` vẫn tracked trên develop (từ `fec64a5`), thuộc chủ Mobile.
- **P15 & P16:** P15 (`b146092`, `feature/sales-p15-analytics-customer-progress`) và P16 (`7e62079`, `feature/sales-p16-security-logging-verification`) đã đóng và **đã push** lên `origin`. Code Sales đã nghiệm thu ở `7e62079`; nhánh tài liệu `docs/sales-post-p16-progress-correction` mang cả code P16 + 4 tài liệu cập nhật sau P16.
- Phase tiếp theo tạo từ **HEAD mới nhất của chuỗi này** để giữ cả code lẫn `AGENTS.md`/tiến độ (không merge ngược về nhánh phase cũ hoặc `feature/backend-sales`). Hủy kế hoạch merge về `feature/backend-sales`.
- **Lưu ý bảo mật lịch sử:** `SALES_DB_PASSWORD` đã từng bị push lên `origin/feature/backend-sales` (từ `9084e41`, trước `7e2c2bc`); trạng thái xoay mật khẩu DB hiện **chưa xác minh**. `mobile-app/.env` vẫn tracked trên `develop`.
- **Bài học vị trí SQL:** SQL PostgreSQL v2 của Sales nằm đúng `Data Mekong-Auto/postgresql/` (ba file gốc ở `Data Mekong-Auto/` khớp byte với `develop`). Backup + SHA-256 ngoài repo tại `%TEMP%\mekong-sales-sql-relocation-*`.
- Build/test trên **JDK 21.0.10** (JBR `C:\Users\pc\.jdks\jbr-21.0.10`); Maven trước đó chạy JDK 27.0.1.1, app từng chạy Java 25. JAR đã chạy thật bằng Java 21 trong smoke P13 và P14.
- **Lỗi IDE ở module khác (không liên quan Sales):** VS Code báo ~94 lỗi ở `vehicle-service` (`VehicleEntity`) và `workshop-service` (`Appointment`, `JobCard`...): thiếu `import lombok.NoArgsConstructor/AllArgsConstructor` trong working copy (mất do IDE organize imports khi Lombok lỗi nạp; bản trên `HEAD`/`develop` còn đủ import), kèm lỗi `Flexible Constructor Bodies` do language server chạy JDK 25. Maven JDK 21 build `sales-service` đậu; hai module kia chỉ lỗi vì mất import. Cách xử lý: user `git restore` hai file, đặt `java.configuration.runtimes` JavaSE-21 về JBR 21 và Clean Java Language Server Workspace.
- 35 lỗi whitespace trong phần merge từ `develop` là nợ upstream, không sửa ké.

## 5. Việc tiếp theo và backlog

**Trước khi tích hợp chung (cần xác minh/duyệt):**
- Xác minh trạng thái xoay `SALES_DB_PASSWORD` (từng lộ ở `9084e41` trên `origin/feature/backend-sales`, chưa có bằng chứng đã xoay).
- Copy `%TEMP%\mekong-sales-baselines\` (P11–P16) sang nơi lưu trữ an toàn ngoài `%TEMP%`.

**Blocker hạ tầng ngoài Sales (cần DevOps/chủ schema):**
- Migration `001_identity.sql` thêm `CK_users_department` chỉ chấp nhận `SALES/SERVICE/PARTS/FINANCE/ADMIN` nhưng seed v2 có `KINH_DOANH`, `BAN_GIAM_DOC` → lỗi.
- `002_sales.sql`, `003_vehicle.sql` còn DDL legacy (`loan_id`, `approval_status`, `payment_method`, `carrier_name`...) và tạo index/FK dư trên bảng v2 (`002_sales.sql` còn thêm 5 cột vào `sales_contracts` chưa map trong entity); Compose mount `Data Mekong-Auto/postgresql/` rồi chạy file + migration, chưa kiểm init sạch với v2.
- Compose tham chiếu `sales-service/Dockerfile` chưa có; `sales-service` đang `profiles: ["pending"]`.
- `identity-service`, `api-gateway`, `vehicle-service`, `finance-service` mới là skeleton → Sales đang dùng Dev Auth, `DevJdbcVehicleClient`, `StubFinanceClient`.
- FE: toàn bộ màn hình Sales (Staff 14 màn, Customer test drive/catalog) vẫn dùng mock, chưa gọi `sales-service`; `packages/auth/src/permissions.ts` (12 mã quyền) lệch với DB (24 mã quyền); route `/staff/sales/*` chưa bọc `Protected/RoleGuard`; route FE cũ `/financing/dossiers` ↔ backend `/bank-loan-dossiers`; DepositPage cần nối API P14 (tách Staff ghi nhận yêu cầu với Finance xác nhận, cọc trước hợp đồng, gửi tổng đã thu gồm cọc, xử lý 409, lịch sử giao dịch cần nguồn Finance).

**Bước kế tiếp đề xuất (chờ giao phạm vi trước khi code):**
- **Đề xuất chính (P17 Bước A):** Đối chiếu và lập kế hoạch nối **FE `Customer – Lead – Activity`** (`salesHttp`, `RoleGuard`, `CustomerDetailPage`, `LeadPipelinePage` + `LeadActivity`). Cần giao rõ phạm vi `frontend/` và package dùng chung trước khi triển khai.
- **Lựa chọn backend-only (nếu chưa giao phạm vi FE):** Đặc tả ghi snapshot `sales_contract_items` và luồng ghi nhận `signed_at` (không chạy song song cả hai).
- **Backlog tách riêng (không gộp mega-phase):**
  - Hủy hợp đồng `DRAFT` + partial unique index `sales_contracts.vin` (cần duyệt SQL riêng); liên kết `customers.user_id` cho tài khoản `CUSTOMER` mới; phối hợp hoàn cọc khi hủy `LOCKED`; dọn migration legacy `001..003` + `Dockerfile` `sales-service`.
  - Pre-order/Incoming Vehicles (`PRE_ORDER_INCOMING` tìm xe + ETA từ `vehicle-service`), tích hợp `ai-service` (`POST /api/ai/lead-score` cho model ML hoặc `POST /api/v1/ai/lead-scoring` legacy), sinh `lead_code` (TD-06), `LeadStatus.WON`, tích hợp `identity-service`/`vehicle-service`/`finance-service` (**TD-04**, **TD-05**), `promotions` và `VIN 360`.

**Nợ kỹ thuật đang mở:**
- **Đề xuất SQL (CHƯA DUYỆT, chưa chạy):** `ux_registration_expenses_contract`, `ux_bank_loan_dossiers_contract` (UNIQUE theo `contract_id`); cột hủy hợp đồng + UNIQUE một phần cho VIN; UNIQUE `quotation_code`; cột người/thời điểm từ chối báo giá; cột lý do từ chối hồ sơ vay (hiện tạm ghi vào `notes`); **P14: cột người/thời điểm xác nhận cọc/thanh toán** (`vin_reservations.deposit_confirmed_by/at`, `sales_contracts.payment_confirmed_by/at`, chỉ lưu lần xác nhận gần nhất, không thay lịch sử giao dịch); **P13: bỏ NOT NULL `customer_signature_url` + CHECK tại `COMPLETED`, thêm `CANCELLED`/cột hủy cho biên bản** (nếu cần lập nháp trước khi ký hoặc hủy); ứng viên index cho P15 (`leads(created_at, assigned_sales_staff_id)`, `sales_contracts(lead_id) WHERE ... `, `sales_contracts(customer_id, created_at DESC, contract_id)`), chỉ cân nhắc sau EXPLAIN.
- **Backlog nghiệp vụ Finance:** hoàn cọc; Manager vẫn hủy được reservation `LOCKED` dù đã nhận tiền (chưa có quy trình hoàn); giải ngân vay (`DISBURSED`, `disbursed_at`, đồng bộ dossier ↔ contract, TD-05); vòng đời thu chi hộ đầy đủ (`PROCESSING/COMPLETED/SETTLED`, thu/chi thực tế, biển số, TD-04); `FinanceClient` thật (callback/webhook từ `finance-service`, cần transaction ID, target, amount, thời gian); sổ giao dịch bền vững và khử trùng theo mã giao dịch (phương án B bị loại ở P14 vì cần đổi schema/nguồn Finance).
- Sinh `lead_code` khi tạo lead (TD-06).
- Thêm `maven.compiler.release=21` vào pom (CHƯA ÁP DỤNG); thống nhất JDK Maven/app/CI (CI dùng Temurin 21).
- Chưa có integration test PostgreSQL trong Maven (toàn bộ `@SpringBootTest` mock repository); nhánh PDI `FAILED`/thiếu dữ liệu, reservation thiếu, Vehicle unavailable, thu chi hộ `PROCESSING` trở đi chỉ kiểm bằng mock.
- P11: checksum PK/`updated_at` + toàn dòng của baseline không đối chiếu được (chỉ count + chứng minh `updated_at` seed).
- Chưa có hạn mức chiết khấu thật (đang 0%), chưa tích hợp Identity (JWT chỉ RS256), FE vẫn dùng mock.
