# Mekong Auto 3S

## Điều phối hiện tại — 27/11/2026

- Theo yêu cầu người dùng, tạm đưa upload ảnh GPLX mobile vào backlog; chưa triển khai upload, thêm dependency storage hoặc cấu hình HTTPS. Kết quả khảo sát đã xác định thiếu API upload/private storage/HTTPS và mobile lệch contract tạo lịch (`vin`/`id` so với `vehicleInventoryId`/`appointmentId`, request thừa `customerId`). Khi mở lại phải chốt storage, quyền đọc ảnh, retry và vòng đời ảnh; không coi blocker đã được giải quyết.
- P19-B đã nghiệm thu phạm vi Customers chỉ đọc: danh sách/chi tiết, tìm kiếm, sort và paging 1-based từ API thật. Người dùng đã xác nhận quyền tác động FE Sales. Baseline do Agent 1 báo: build/type-check đạt, 74 test đạt; lint Customer Portal có lỗi sẵn. Bản cuối đạt 13 file / 93 test, Staff type-check/lint/build đạt trên Node portable `22.14.0`. Bàn giao trên nhánh `feature/sales-p19-customers-api`; chưa merge vào nhánh khác.
- Quyết định kỹ thuật P19 đã áp dụng: giữ shared permissions và Workshop/Parts; client riêng trong Staff Sales lấy auth qua callback/context; dev-auth chỉ khi DEV + `VITE_SALES_DEV_AUTH_ENABLED=true`, chọn một actor/role rõ ràng, không gửi đồng thời Bearer và dev headers. Chỉ shell `SalesLayout` dọn cache actor cũ; test dùng shell/guard thật và MSW. Không mở thêm 13 màn hình còn lại hoặc thao tác ghi Customers.
- Môi trường FE đã chuẩn bị bằng `npm ci` và Node portable `22.14.0`, không đổi Node toàn máy/package/lockfile. Node mặc định `20.18.0` vẫn không đáp ứng engines của `jsdom 29.1.1`; dùng portable cho các lệnh P19.
- Browser smoke đã đạt 12/12 bước: 4 role đọc tải dữ liệu thật, anonymous/sai role bị guard chặn, logout/sai role không còn dòng dữ liệu cũ. 9/9 request GET trả 200, không request ghi, không trộn auth, không CORS_REJECTED. Request GET same-origin quan sát không có Origin; không suy rộng kết quả này sang POST/PATCH hoặc JWT upstream. Vite dev server đã dừng sau smoke.
- Hiện trạng Git: nhánh `feature/sales-p19-customers-api`, HEAD nền `1de096c`. Agent 1/2 triển khai, Agent 3 kết luận READY FOR ACCEPTANCE; Technical Lead đã đối chiếu hash năm file trọng tâm, log cuối và evidence trước khi chốt. Chỉ stage chọn lọc khi đóng gói; giữ nguyên các thay đổi ngoài P19 có sẵn.
- P18: Docker/test/tài liệu và smoke runtime container dev đã nghiệm thu; phần cập nhật nghiệm thu runtime trong `backend/sales-service/DOCKER.md` còn ở working tree. JWT upstream/Compose end-to-end, migration legacy `002_sales.sql` và xác minh xoay credential vẫn chưa hoàn thành. Không ghi đè thay đổi bàn giao hiện có.

### Bằng chứng nghiệm thu P19-B

- Log bản cuối: `%TEMP%\mekong-sales-baselines\p19-fe-agent2-verify.log` — targeted 13/13 test, full frontend 93/93 test, Staff type-check/lint/build đạt.
- Browser smoke: `%TEMP%\mekong-sales-smoke-p19\smoke-evidence.json` và script `smoke.mjs`; chỉ method/path đã che ID/status/auth type/role, không lưu hồ sơ hoặc token thật.
- Hash bản cuối đã đối chiếu: `customers.ts` = `8F86651FB823A07F34CFB2F296C366735E385210494ACA72ABF81A5CBDBE44DF`; `CustomerDetailPage.tsx` = `E4B874CD791A52D21301CAB8FCEDC5DFA714D7447D90997E45F5B848119116AD`; `CustomerDetailPage.test.tsx` = `7D63FDD22658DE471B583A6704CA2BC0CD7E35D1FDA987D89A1A2F1C7EAD99F6`.
- Giới hạn: nghiệm thu local dev-header qua Vite proxy, chưa nghiệm thu JWT Identity thật hoặc production deployment; không có quyền ghi Customers trong đợt này. Upload GPLX tiếp tục backlog. Không tự bắt đầu phase tiếp theo.

## Current status after P17 and develop sync

- Current branch: `feature/sales-p17-contract-item-snapshots`.
- P17 closed and pushed at `167938d`: contract item snapshots from quotation.
- `origin/develop` (`73c4dfe`) was merged at `4223e2d` to prevent drift; no merge into `feature/backend-sales`.
- P0 Identity migration hotfix `48c5beb` fixed `001_identity.sql`; isolated Docker init for all 6 databases exited 0.
- P17: 373/373 tests pass, real PostgreSQL rollback pass, smoke 6/6, two race rounds, 37 fixture UUIDs cleaned, 15/15 table checksums match.
- Evidence: `%TEMP%\mekong-sales-baselines\phase17\live-20261125-215300\`.

### Priority backlog after P17

1. Rotate and verify the historical `SALES_DB_PASSWORD` exposure.
2. Define contract cancellation, VIN release and Finance refund handling.
3. Define safe Customer-to-Identity linking for new accounts.
4. Make the environment reproducible: Sales Dockerfile, v2/legacy migration plan and clean Compose init.
5. Integrate real Finance/Vehicle/Identity; only then start AI, leadCode and Incoming work.
6. Promotions and VIN 360 remain later scope.

These items are backlog or open decisions; no new phase starts automatically.

## Sales P16 - security, log filtering and runtime measurement (closed, historical)

- Historical P16 milestone: commit `7e62079`; P17 is now the latest Sales milestone after merge `4223e2d`.
- **Thay đổi kỹ thuật P16 (5 file):**
  - [SecurityConfig.java](backend/sales-service/src/main/java/com/mekong/sales/security/SecurityConfig.java): thêm `GET` matcher tường minh cho `/api/v1/sales/registration-expenses`, `/api/v1/sales/registration-expenses/*`, `/api/v1/sales/bank-loan-dossiers`, `/api/v1/sales/bank-loan-dossiers/*` (`4` role đọc), chặn `403` cho `CUSTOMER`/`SYSTEM_ADMIN` trước khi interceptor cờ trả `503`.
  - [GlobalExceptionHandler.java](backend/sales-service/src/main/java/com/mekong/sales/exception/GlobalExceptionHandler.java): bỏ truyền `Throwable` gốc vào `log.error` của `unexpected`; chỉ log `class`, top frame `location` và `sanitize(message)`, giữ response `500 INTERNAL_ERROR` generic 6 field.
  - Test mới: [P16SecurityDisabledOrderingTest.java](backend/sales-service/src/test/java/com/mekong/sales/P16SecurityDisabledOrderingTest.java), [P16SecurityEnabledOrderingTest.java](backend/sales-service/src/test/java/com/mekong/sales/P16SecurityEnabledOrderingTest.java), [P16GlobalExceptionHandlerLogTest.java](backend/sales-service/src/test/java/com/mekong/sales/P16GlobalExceptionHandlerLogTest.java).
- **Kiểm thử & bằng chứng P16:**
  - Maven trên **JDK 21.0.10**: **359 test, 0 failure, 0 error, 0 skip** (unit/Mockito/MockMvc và test context; không thay thế kiểm chứng PostgreSQL thật).
  - JAR P16 (`SHA-256: 76CC071ED9517A61F07B624A568001F4D031D16F94BDCAC7A0129E14AC9F7A8F`) chạy thật trên PostgreSQL 17:
    - **Turn A (flags bật + `StatisticalLoggingSessionEventListener`):** **24/24** case PASS (`failures=0`), **15/15 bảng** khớp baseline. Số prepared statement runtime đo được: `staff-conversion` **1–2** (`2` khi có data, `1` khi short-circuit), `lead-classification` **1**, `me/contracts` **1–4** tùy nhánh (`4` khi `pageSize=1` do `Page` chạy thêm `COUNT`, `3` khi `pageSize=20`, `2` khi short-circuit, `1` khi unlinked), `progress` **7** (hoặc **2** khi `404`), `403` bị chặn tại `SecurityConfig` (**0** session).
    - **Turn B (flags tắt P11/P12/P15):** **20/20** case PASS (`failures=0`), anonymous `401` → role sai `403` → role đúng `503` (6 field, `reenablePhase` `P11`/`P12`/`P15`).
  - P16 chạy GET-only nên không tạo fixture ghi/cleanup; không chạy lại write E2E P13/P14 (giữ kết quả P14/P15 làm bằng chứng lịch sử). Bằng chứng lưu ngoài repo tại `%TEMP%\mekong-sales-baselines\phase16\live-20261125-094800\`.

## Sales P15 — Analytics cho Manager/GM & Customer Progress (đã đóng)

- P15 đã đóng và **đã push** lên `origin/feature/sales-p15-analytics-customer-progress` tại commit `b146092` (parent: `8abb9a6`).
- Đã thêm 4 API read-only (`@Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)`):
  - `GET /api/v1/sales/analytics/staff-conversion` và `GET /api/v1/sales/analytics/lead-classification` (chỉ `SALES_MANAGER`, `GENERAL_MANAGER`; cờ `sales.features.analytics-enabled` mặc định `false`, dev `true`).
  - `GET /api/v1/sales/me/contracts` và `GET /api/v1/sales/me/contracts/{contractId}/progress` (chỉ `CUSTOMER`; ownership `actor.userId → customers.user_id → sales_contracts.customer_id`; `404 CONTRACT_NOT_FOUND` đồng nhất; DTO whitelist; cờ `sales.features.customer-progress-enabled` mặc định `false`, dev `true`).
- **Kiểm thử & cleanup P15:**
  - Maven trên **JDK 21.0.10**: **342 test, 0 failure, 0 error, 0 skip**.
  - JAR P15 (`SHA-256: 7A77847BBD262D9FA46A67E38738A7C035CA93F5C8911E4E0B06D46639106032`) qua smoke RBAC 6 role + anon, validation/biên Analytics, đối chiếu SQL độc lập trên seed, ownership/whitelist Customer, và E2E `TEST-P15-LIVE` đến `COMPLETED`.
  - Cleanup **7/7 UUID** (`customers`, `leads`, `lead_assignments`, `sales_quotations`, `vin_reservations`, `sales_contracts`, `vehicle_handovers`) đã `COMMIT` với checksum 13 bảng trong transaction và **15/15 bảng** khớp baseline sau `COMMIT`. Bằng chứng tại `%TEMP%\mekong-sales-baselines\phase15\live-20261125-073800\`.
- **File liên quan P15:** [SalesAnalyticsController.java](backend/sales-service/src/main/java/com/mekong/sales/controller/SalesAnalyticsController.java), [SalesAnalyticsService.java](backend/sales-service/src/main/java/com/mekong/sales/service/SalesAnalyticsService.java), [SalesAnalyticsRepository.java](backend/sales-service/src/main/java/com/mekong/sales/repository/SalesAnalyticsRepository.java), [CustomerProgressController.java](backend/sales-service/src/main/java/com/mekong/sales/controller/CustomerProgressController.java), [CustomerProgressService.java](backend/sales-service/src/main/java/com/mekong/sales/service/CustomerProgressService.java).

## Sales P14 — xác nhận cọc và thanh toán (đã đóng)

- P14 đã đóng và merge vào `feature/backend-sales` tại `8abb9a6`. Commit triển khai là `24d2910`, nhánh triển khai `feature/sales-p14-deposit-payment-confirm`.
- Đã thêm hai API chỉ `FINANCE_CASHIER` được ghi:
  - `POST /api/v1/sales/vin-reservations/{reservationId}/confirm-deposit`, body `{depositId}`: chuyển reservation còn hạn từ `PENDING_DEPOSIT` sang `LOCKED`; chống dùng lại reference trên reservation khác bằng advisory lock và kiểm tra trong transaction.
  - `POST /api/v1/sales/contracts/{contractId}/confirm-payment`, body `{confirmedPaidAmount}`: cập nhật tổng đã thu tuyệt đối gồm cọc, không giảm/không vượt giá hợp đồng; dẫn xuất `DEPOSITED` hoặc `FULLY_PAID`, cho phép thanh toán đủ trực tiếp từ `DRAFT`.
- Cùng reference cọc hoặc cùng snapshot tiền khi còn hợp lệ là no-op, giữ `xmin`/`updated_at`. Reservation đã hủy/hết hạn/chuyển hợp đồng, contract đã hủy hoặc handover hoàn tất được chặn theo quy tắc P14. Kiểm quyền ở URL, controller và service; không mở quyền xác nhận cho Manager/GM/Staff/Admin/Customer.
- Cờ `sales.features.finance-confirmations-enabled`: false trong `application.yml`, true trong dev; 401/403 được xử lý trước 503 do cờ tắt. Không đổi schema/dependency hoặc chính sách tạo contract, hủy/gia hạn/hết hạn, PDI và bàn giao P13; không mở lại P11/P12.
- Sales chỉ lưu snapshot và reference Finance, chưa có sổ giao dịch/audit confirmation. Không kiểm số tiền cọc tối thiểu, không tự gán `signed_at`, không dùng `DISBURSED` trong xác nhận thanh toán.

### Kiểm thử và cleanup P14

- Maven toàn bộ Sales trên **JDK 21.0.10** sau cleanup đạt **306 test, 0 failure, 0 error, 0 skip**, tăng 53 test so với baseline P13 (253).
- JAR Java 21 qua hồi quy P13 và E2E hoàn toàn qua API: Customer → Lead → Quotation (Staff submit/Manager approve) → giữ VIN → xác nhận cọc → contract → thanh toán thiếu 0.01 (chặn bàn giao) → thanh toán đủ → handover `COMPLETED`, reservation `CONVERTED_CONTRACT`. Kiểm thêm PDI chưa đạt, no-op và lỗi 400/401/403/404/409/422; tổng **141 request** đạt kỳ vọng, không 500.
- Race thật **4 loại × 2 lượt**, mỗi lượt dùng reservation/VIN riêng, payment có contract riêng: cùng depositId (`200+200`), khác depositId (`200+409`), hai snapshot 600/1000 (cuối cùng `FULLY_PAID`, 1000.00), confirm/cancel (quan sát cả hai thứ tự thắng khóa). Cả 8 cặp HTTP chồng thời gian, có SELECT trạng thái cuối và `xmin`/`updated_at`.
- Không dùng SQL dựng trạng thái tiền/PDI. Case hết hạn duy nhất đặt `expires_at` quá khứ trên fixture sau khi in SQL, diễn tập `ROLLBACK` và được người dùng duyệt; confirm sau đó trả `422 RESERVATION_EXPIRED` và không UPDATE.
- Cleanup đã được duyệt và COMMIT, `RETURNING` khớp **56/56 UUID**: 12 customers, 12 leads, 12 quotations, 12 reservations, 5 contracts, 3 handovers. SELECT ngoài transaction xác nhận cả 56 UUID đã mất và **0 dòng TEST-P14 trên 13 bảng Sales**.
- **15/15 bảng** khớp baseline về count, checksum PK/`updated_at` và toàn dòng: 13 bảng Sales + `vehicle_inventory`, `pdi_inspections`. Vehicle không bị ghi. Bằng chứng local và báo cáo cuối ở `%TEMP%\mekong-sales-baselines\phase14\live-20261125-045803\` (`P14_FINAL_REPORT.md`, `final-summary.json`, manifest, checksum trước/sau, log test và cleanup).
- JAR SHA-256: `428AD3B28802C546B84A75E21A4EF9970500207F65F492EE5F907EDD04B36FDD`. Script baseline giữ nguyên hash: `checksum.ps1` = `ACAF81803285930216E322DED7A32C2119122AA84B88E4E4C5CDC3801FF24952`, `checksum.sql` = `0B0F025DC51FA486138BECC9B51DE2656981DEE770A9A30B7CC4362E75601E6E`.

### File liên quan P14

- API và nghiệp vụ: [FinanceConfirmationController.java](backend/sales-service/src/main/java/com/mekong/sales/controller/FinanceConfirmationController.java), [FinanceConfirmationService.java](backend/sales-service/src/main/java/com/mekong/sales/service/FinanceConfirmationService.java), [FinanceConfirmationLockRepository.java](backend/sales-service/src/main/java/com/mekong/sales/repository/FinanceConfirmationLockRepository.java).
- DTO: [ConfirmDepositRequest.java](backend/sales-service/src/main/java/com/mekong/sales/dto/request/ConfirmDepositRequest.java), [ConfirmPaymentRequest.java](backend/sales-service/src/main/java/com/mekong/sales/dto/request/ConfirmPaymentRequest.java).
- Test mới: [FinanceConfirmationServiceTest.java](backend/sales-service/src/test/java/com/mekong/sales/FinanceConfirmationServiceTest.java), [FinanceConfirmationControllerTest.java](backend/sales-service/src/test/java/com/mekong/sales/FinanceConfirmationControllerTest.java), [FinanceConfirmationDisabledTest.java](backend/sales-service/src/test/java/com/mekong/sales/FinanceConfirmationDisabledTest.java).

### Kế tiếp và backlog sau P16

- **Mốc chuỗi nhánh:** Code Sales đã nghiệm thu tới `7e62079` (P16). Nhánh tài liệu `docs/sales-post-p16-progress-correction` chứa cả code P16 và 4 tài liệu cập nhật sau P16; phase tiếp theo tạo từ **HEAD mới nhất của chuỗi này** để giữ cả code lẫn `AGENTS.md`/tiến độ.
- **Đề xuất bước tiếp theo (chờ giao phạm vi trước khi code):**
  - **Bước tiếp theo:** P18 Bước A đánh giá backlog backend Sales sau P17; không mở phạm vi frontend trong phase hiện tại.
  - **Lựa chọn backend-only (nếu chưa mở phạm vi FE):** Đặc tả ghi snapshot `sales_contract_items` khi tạo hợp đồng và luồng ghi nhận `signed_at` (không tự chạy cả hai lựa chọn cùng lúc).
- **Backlog ưu tiên sau P16 (phân biệt Hiện trạng / Khoảng trống / Đề xuất / Quyết định còn mở):**
  1. **P1:**
     - *Hủy hợp đồng & hoàn tiền:* Hiện trạng chưa có API hủy hợp đồng và DB có `UNIQUE(vin)` toàn bảng; partial unique index (`WHERE contract_status <> 'CANCELLED'`) là **phương án đề xuất** cần đánh giá và duyệt SQL riêng; quy trình hoàn cọc khi hủy `LOCKED` còn mở.
     - *Liên kết Customer Identity:* Hiện trạng `Customer.userId` `insertable=false/updatable=false`; **chưa chốt** cơ chế xác minh, actor, endpoint hay mã lỗi (không coi `409` hay xác minh SĐT/email là đủ chống chiếm hồ sơ).
     - *Tái lập môi trường:* Dọn migration legacy `001..003` + `Dockerfile` `sales-service` (hiện trạng chưa có).
  2. **P1–P2 (FE):** Nối FE vào API hiện có theo từng đợt nhỏ (CRM → Deal flow → Contract/Handover/Customer Progress → Finance-linked/Analytics).
  3. **P2:**
     - *Hợp đồng `items` & `signed_at`:* Hiện trạng chưa ghi `items` và chưa có API gán `signed_at`; mọi công thức tách dòng, endpoint và policy idempotency là **đề xuất** cho tới khi đặc tả ở phase tương ứng.
     - *AI / `leadCode` / `WON`:* `leadCode` chưa tự sinh (**TD-06**); tự chuyển `LeadStatus.WON` **chưa chốt** mốc chuyển, phải xét trường hợp nhiều contract, hủy và lock graph (không tự giả định thêm khóa lead cuối là không có chu trình); tích hợp `ai-service` (`POST /api/ai/lead-score`) **chưa chốt** trigger/timeout/fallback (phân biệt lead mới với chấm lại lead đã có điểm, không mặc định ghi đè điểm cũ bằng `0/COLD` khi upstream lỗi).
     - *Incoming Vehicles:* `/incoming` và `eta` là **contract đề xuất**, chưa phải cam kết của `vehicle-service`; mở rộng `VehicleClient` phụ thuộc SV03.
     - *Tích hợp liên service:* `identity-service` (JWT RS256), `vehicle-service` (HTTP), `finance-service` (**TD-04**, **TD-05**).
  4. **P3:** Mở rộng `promotions` và `VIN 360`.

## Sales P13 — bàn giao xe

- P13 đã merge vào `feature/backend-sales` tại `4e995b0`. Commit triển khai là `3bb683d`.
- Đã thêm API tạo, đọc, sửa `DRAFT` và hoàn tất bàn giao. Staff phụ trách hoặc Manager có thể hoàn tất khi hợp đồng `FULLY_PAID`, số tiền đã thu đủ và PDI `PASSED`. Luồng hoàn tất cập nhật snapshot PDI, chuyển reservation sang `CONVERTED_CONTRACT` và hỗ trợ gọi lặp.
- JAR chạy trên Java 21 đã qua smoke và bốn lượt race trên PostgreSQL thật. Maven đạt **253 test, 0 failure, 0 error, 0 skip** trên JDK 21.0.10.
- Cleanup đã xóa **46/46 UUID fixture**. SELECT xác nhận 0 dòng TEST-P13 còn lại và **15/15 bảng** khớp số dòng, checksum khóa chính/`updated_at` và checksum toàn dòng. Bằng chứng local ở `%TEMP%\mekong-sales-baselines\phase13\b21-verified\`.

### File liên quan

- Route, quyền và luồng nghiệp vụ. [VehicleHandoverController.java](backend/sales-service/src/main/java/com/mekong/sales/controller/VehicleHandoverController.java), [VehicleHandoverService.java](backend/sales-service/src/main/java/com/mekong/sales/service/VehicleHandoverService.java)
- Mapping DB, khóa dòng và cấu hình. [VehicleHandover.java](backend/sales-service/src/main/java/com/mekong/sales/entity/VehicleHandover.java), [VehicleHandoverRepository.java](backend/sales-service/src/main/java/com/mekong/sales/repository/VehicleHandoverRepository.java), [application.yml](backend/sales-service/src/main/resources/application.yml), [application-dev.yml](backend/sales-service/src/main/resources/application-dev.yml)
- Test nghiệp vụ và HTTP. [VehicleHandoverServiceTest.java](backend/sales-service/src/test/java/com/mekong/sales/VehicleHandoverServiceTest.java), [VehicleHandoverControllerTest.java](backend/sales-service/src/test/java/com/mekong/sales/VehicleHandoverControllerTest.java)

### Còn mở

- P14 đã bổ sung API Finance xác nhận cọc và snapshot thanh toán, giúp chạy E2E đến bàn giao. Tích hợp sổ giao dịch/Finance thật vẫn còn mở; P13 dùng trạng thái thanh toán phản chiếu vào hợp đồng.
- Tích hợp API bàn giao với màn hình Staff đang dùng mock và luồng Garage của Customer. Lịch hẹn, người nhận, địa điểm, ghi chú và hủy biên bản vẫn trong backlog. [SalesWorkflowPage.tsx](frontend/apps/staff-portal/src/pages/sales/SalesWorkflowPage.tsx)
- Rà migration legacy `001_identity.sql`, `002_sales.sql`, `003_vehicle.sql` trước khi kiểm init Compose với schema v2. Compose đang tham chiếu Dockerfile Sales chưa có.

## Sales P1–P12 — tóm tắt bàn giao

Các route trong bảng dùng prefix `/api/v1/sales`, riêng health dùng `GET /health`. Sau khi chuyển sang PostgreSQL v2, P8.5a–c đã đồng bộ mapping và mở lại các luồng Customer, Lead, lịch lái thử và báo giá. Hợp đồng hiện theo P8′ và giữ VIN theo P9a.

| Phase | Phần đã triển khai | Điểm vào trong source |
|---|---|---|
| P1 · Nền tảng | Kết nối PostgreSQL với `ddl-auto=validate`, health, JWT, dev auth giới hạn ở loopback, CORS và format lỗi chung. | [HealthController](backend/sales-service/src/main/java/com/mekong/sales/controller/HealthController.java), [SecurityConfig](backend/sales-service/src/main/java/com/mekong/sales/security/SecurityConfig.java) |
| P2 · Customer | Tạo, xem, sửa khách hàng qua `/customers`, có tìm kiếm và phân trang. Trùng SĐT hoặc giấy tờ trả `409`. | [CustomerController](backend/sales-service/src/main/java/com/mekong/sales/controller/CustomerController.java) |
| P3 · Lead | Tạo, xem, sửa và đổi trạng thái qua `/leads`. Staff chỉ thao tác lead mình phụ trách, PATCH cùng giá trị giữ timestamp. P3b thêm hoạt động bất biến tại `/leads/{leadId}/activities` và cập nhật mốc chăm sóc dưới khóa lead. | [LeadController](backend/sales-service/src/main/java/com/mekong/sales/controller/LeadController.java), [LeadActivityController](backend/sales-service/src/main/java/com/mekong/sales/controller/LeadActivityController.java) |
| P4 · Phân công Lead | Manager gán lại lead và lưu lịch sử vào `lead_assignments`. Lead `WON/LOST` bị khóa gán. Có lọc `overdue` và sắp xếp `aiScore`. | [LeadService](backend/sales-service/src/main/java/com/mekong/sales/service/LeadService.java) |
| P5 · Lái thử | API `/test-drives` quản lý lịch, trạng thái và feedback. Khóa advisory chống trùng khung giờ theo VIN và Staff. Bản v2 dùng Vehicle adapter chỉ đọc để kiểm VIN và PDI. | [TestDriveController](backend/sales-service/src/main/java/com/mekong/sales/controller/TestDriveController.java), [TestDriveLockRepository](backend/sales-service/src/main/java/com/mekong/sales/repository/TestDriveLockRepository.java) |
| P6 · Báo giá nháp | Tạo, xem và sửa `DRAFT` qua `/quotations`. Tổng tiền dùng `BigDecimal`, gồm giá cơ sở, phụ kiện, phí đăng ký ước tính và bảo hiểm sau khi trừ chiết khấu. | [QuotationController](backend/sales-service/src/main/java/com/mekong/sales/controller/QuotationController.java), [QuotationPricingPolicy](backend/sales-service/src/main/java/com/mekong/sales/service/QuotationPricingPolicy.java) |
| P7 · Duyệt báo giá | Có `submit`, `approve` và `reject`. Submit tính lại hạn mức, tự duyệt trong hạn mức và gửi Manager khi vượt. Chặn tự duyệt và kiểm thời hạn báo giá. Mã `BG-YYYY-NNNN` được cấp dưới khóa advisory trên v2. | [QuotationService](backend/sales-service/src/main/java/com/mekong/sales/service/QuotationService.java), [QuotationCodeGenerator](backend/sales-service/src/main/java/com/mekong/sales/service/QuotationCodeGenerator.java) |
| P8 · Hợp đồng | Bản P8′ tạo `DRAFT` từ reservation hợp lệ qua `/contracts`. Giá hợp đồng bằng tổng báo giá trừ phí đăng ký ước tính. PATCH chỉ đổi phương thức thanh toán khi còn nháp. API trả items hiện có trong chi tiết, ghi items và hủy hợp đồng là backlog. | [ContractController](backend/sales-service/src/main/java/com/mekong/sales/controller/ContractController.java), [ContractService](backend/sales-service/src/main/java/com/mekong/sales/service/ContractService.java) |
| P9 · Giữ VIN | P9a tạo `PENDING_DEPOSIT` từ báo giá `APPROVED`, đối chiếu variant và tồn kho qua Vehicle, khóa theo VIN để chặn giữ trùng. Có `STOCK_HOLD` và `PRE_ORDER_INCOMING`. Xác nhận cọc và snapshot thanh toán được triển khai sau ở P14. | [VinReservationController](backend/sales-service/src/main/java/com/mekong/sales/controller/VinReservationController.java), [VinReservationService](backend/sales-service/src/main/java/com/mekong/sales/service/VinReservationService.java) |
| P10 · Ngoại lệ giữ VIN | Đã gộp vào P9a, gồm gia hạn, hủy, hết hạn khi truy cập và job có cờ bật riêng. Reservation đang gắn hợp đồng hoạt động được bảo vệ khỏi hủy hoặc hết hạn tự động. | [VinReservationPolicy](backend/sales-service/src/main/java/com/mekong/sales/service/VinReservationPolicy.java), [VinReservationExpiryRepository](backend/sales-service/src/main/java/com/mekong/sales/repository/VinReservationExpiryRepository.java) |
| P11 · Thu chi hộ | Đã đóng phạm vi Sales. Mỗi hợp đồng có một hồ sơ qua `/registration-expenses`. Sales nhập các khoản ước tính, kiểm trần tổng sau khi gộp PATCH và chuyển `PREPARING → SUBMITTED`. Thu/chi thực tế và quyết toán thuộc Finance. Kiểm thử thật đã chạy, số dòng sau dọn khớp baseline. | [RegistrationExpenseController](backend/sales-service/src/main/java/com/mekong/sales/controller/RegistrationExpenseController.java), [RegistrationExpenseService](backend/sales-service/src/main/java/com/mekong/sales/service/RegistrationExpenseService.java) |
| P12 · Hồ sơ vay | Đã đóng về chức năng. Mỗi hợp đồng `FINANCING` có một hồ sơ qua `/bank-loan-dossiers`. Staff phụ trách hoặc Manager gửi hồ sơ, Manager xét duyệt. Hồ sơ active chặn đổi khỏi `FINANCING`. `DISBURSED` chỉ đọc. Đạt 227 test Maven ở mốc P12, 13 lượt race, cleanup 41 UUID và 15/15 bảng khớp baseline. | [BankLoanDossierController](backend/sales-service/src/main/java/com/mekong/sales/controller/BankLoanDossierController.java), [BankLoanDossierService](backend/sales-service/src/main/java/com/mekong/sales/service/BankLoanDossierService.java) |

Bằng chứng P11 xác nhận số dòng sau dọn khớp và có đối chiếu gián tiếp qua `updated_at`. Checksum toàn dòng P11 còn bỏ ngỏ. P12 có bằng chứng HTTP và SQL trên PostgreSQL thật, còn bộ Maven dùng test với DB giả lập. UNIQUE theo `contract_id` của hồ sơ vay vẫn chờ duyệt.
