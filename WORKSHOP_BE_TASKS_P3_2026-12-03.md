# Workshop BE — P3 Bảng giá dịch vụ & nguồn phụ tùng (2026-12-03)

Tài liệu mới cho phase **P3** (Bảng giá dịch vụ phía Customer + quy trình báo giá theo bảng giá), thay cho `WORKSHOP_BE_TASKS_P2_2026-12-01.md` (đã đóng phần lớn P2).
Bối cảnh: FE đã dựng trang bảng giá customer đọc trực tiếp API hiện có — không cần BE thêm endpoint mới cho luồng cơ bản.

## Bối cảnh FE (đã làm 2026-12-03)

- Trang mới `/customer/service-prices` (public layout): link "Xem bảng giá dịch vụ" trong trang Đặt lịch.
- Dữ liệu lấy trực tiếp: `GET /api/v1/services/maintenance-packages?model=<CODE>` và `GET /api/v1/services/service-operations?model=<CODE>`; đổi model → refetch; đổi giá trong DB là trang tự cập nhật.
- Nút **In / Tải PDF** dùng print stylesheet của trình duyệt (logo Mekong, A4), ẩn navbar/footer khi in.
- Hiển thị: bảng giá công theo nhóm hạng mục (giờ công × đơn giá), 4 gói bảo dưỡng theo mốc km kèm hạng mục + giá, ghi chú giá tham khảo/chưa gồm VAT.
- Smoke 2026-12-03: tài khoản `customer` gọi cả 2 API trả 200; COROLLA-CROSS và HILUX-REVO ra số liệu khác nhau đúng theo model; console không lỗi; build + type-check pass.

**Cập nhật FE 2026-12-04 (Staff Portal — P2-FE đã xong):** `QuotationsPage` gọi thẳng `GET /quotations`; hiện `sentAt` + badge "Đã giữ phụ tùng"; composer chỉ nhập mã + SL phụ tùng (giá theo catalog) và có chọn thao tác từ `GET /service-operations` khi ghi hạng mục; đã kiểm tra thật trên Docker. Không còn phụ thuộc BE cho các mục này.

**Cập nhật FE 2026-12-04 (bỏ mock toàn bộ màn dịch vụ Staff):** theo yêu cầu người dùng ("bỏ hết dữ liệu mock liên quan dịch vụ"), toàn bộ màn Workshop của Staff Portal nay đọc/ghi workshop-service, không còn seed trong `data/mock`: Dashboard (KPI, sơ đồ khoang, việc theo vai trò, nhắc bảo dưỡng), TasksPage, Kanban, Job Card detail (phân công KTV/khoang), Báo giá, Tiếp nhận, QC, Handover, Bảo dưỡng, Bảo hành, Triệu hồi. Chỗ còn phụ thuộc BE được ghi thành BE-P3-12…15 bên dưới; picker cố vấn/quản đốc ở màn Tiếp nhận dùng hằng số UUID trùng seed `workshop_personnel` tạm thời (BE-P3-12). Session demo (SessionBootstrap) và Sales/Parts/Finance pages vẫn mock (ngoài phạm vi dịch vụ).

**Cập nhật FE 2026-12-04 (quy tắc bản nháp):** bản `DRAFT` chỉ cố vấn (`QUOTE_CREATE`) thấy — trang Báo giá và chi tiết Job Card lọc DRAFT với quản đốc/KTV; cổng khách hàng lọc DRAFT trước khi chọn báo giá hiển thị. Cố vấn có nút **Chỉnh sửa nháp** (mở lại composer đã điền phụ tùng + thuế suất, lưu = tạo phiên bản mới thay bản nháp cũ). Lưu ý: đây là lọc phía FE, BE vẫn trả DRAFT cho client khách (xem BE-P3-07).

## Việc BE cần làm

### BE-P3-01 — Công khai 2 API đọc bảng giá (chặn production)

- Hiện `SecurityConfig` để `GET /maintenance-packages` và `GET /service-operations` là `.authenticated()`. Dev proxy của Customer Portal tự gắn Basic `customer:password` nên che mất vấn đề; khách chưa đăng nhập qua gateway sẽ bị 401.
- **Đề nghị:** `permitAll` cho 2 GET này, hoặc tạo endpoint read-only công khai `GET /api/v1/services/price-list?model=` (khuyến nghị: endpoint riêng, chỉ trả field cần cho bảng giá).
- Nếu chọn permitAll: giữ nguyên shape hiện tại, FE không phải đổi.

### BE-P3-02 — Trả phụ tùng của gói bảo dưỡng theo model

- DB đã có `maintenance_package_model_parts` (3 model × 4 gói × 3 phụ tùng = 36 dòng) nhưng **không có API/entity đọc bảng này**.
- **Đề nghị:** thêm `parts[]` vào response `GET /maintenance-packages?model=`: `partNumber, partName, quantity, unitPrice (snapshot), fitmentVerified`.
- FE sẽ hiển thị khối "Phụ tùng trong gói" — hiện chỉ có tên hạng mục nên khách chưa thấy phụ tùng nào được thay.

### BE-P3-03 — Chốt VAT và ý nghĩa giá

- `maintenance_package_model_prices.estimated_cost = labor_cost + parts_cost` (migration 020), không có thuế. FE đang ghi "chưa gồm VAT".
- **Cần xác nhận:** giá bảng này là giá trước VAT đúng không; nếu BE muốn hiển thị giá đã gồm VAT thì phải đổi cách tính hoặc trả thêm field (vd `vatIncluded`).

### BE-P3-04 — Model chưa có giá gói

- Chỉ 3 model có `maintenance_package_model_prices`: `COROLLA-CROSS`, `COROLLA-ALTIS`, `HILUX-REVO`. `VIOS` có 1 thao tác riêng nhưng không có giá gói; gọi `?model=VIOS` sẽ trả giá mặc định (không đúng theo xe).
- FE hiện chỉ mở 3 tab model. Nếu muốn mở thêm dòng xe, cần seed giá gói cho model đó trước.

### BE-P3-05 — Lệch nguồn dữ liệu phụ tùng của Job Card (BE báo 2026-12-03)

- Ghi nhận: reserve ghi vào `part_reservations` / `part_reservation_items`, nhưng API chi tiết phụ tùng Job Card (parts-service) đọc `job_card_parts` — bảng này đang trống → API trả rỗng.
- Đã đối chiếu code: `parts-service` map `@Table(name = "job_card_parts")` (`JobCardPart.java`), không có chỗ ghi vào bảng này khi reserve.
- **Cần chốt nguồn đọc:** đề nghị API đọc từ `part_reservation_items` (nguồn thật của giữ chỗ), rồi FE hiển thị được phụ tùng đã giữ cho Job Card. Việc này ảnh hưởng màn chi tiết Job Card của Staff, không ảnh hưởng trang bảng giá.

### BE-P3-06 — Kỹ thuật viên ghi hạng mục phát hiện + danh sách task theo KTV

Bối cảnh nghiệp vụ: KTV là người ghi hạng mục phát hiện ngay tại xe; quản đốc xem/sửa/bổ sung, phân công và nghiệm thu QC; cố vấn chỉ lập báo giá. Hiện FE chưa có chỗ cho KTV ghi hạng mục vì BE chặn ở cả URL lẫn service.

- **Việc 1 — mở `POST /job-cards/{id}/tasks` cho `TECHNICIAN`:** thêm TECHNICIAN vào rule `SecurityConfig` **và** authorize trong `JobTaskService.create()` (defense-in-depth). Đây là phần còn mở của BE-P2-06.
- **Chính sách cần BE chốt:** KTV được ghi task vào Job Card nào?
  - (a) chỉ Job Card mà KTV đang có task được gán (an toàn nhất, đề xuất), hoặc
  - (b) Job Card đang `INTAKE`/`IN_PROGRESS` thuộc chi nhánh của KTV, hoặc
  - (c) mọi Job Card như advisor/foreman (không khuyến nghị).
  - FE chỉ cần biết lỗi 403 khi ngoài phạm vi; không cần API khác.
- **Việc 2 — endpoint task theo kỹ thuật viên** để màn "Việc của tôi" của Staff không phải gom N+1 qua toàn bộ Job Card:
  - đề nghị `GET /api/v1/services/tasks?technicianId={uuid}&status=` (hoặc `GET /job-tasks/my` lấy theo tài khoản đăng nhập), trả `taskId, jobCardId, jobCardNumber, vin, taskName, standardLaborHours, hourlyRate, status, bayNumber, promisedAt`.
  - Security: TECHNICIAN chỉ thấy task của mình; FOREMAN_QC/ADVISOR xem được toàn xưởng (hoặc bỏ filter `technicianId` nếu role cho phép).
- **Việc 3 (nhỏ, đã có):** PATCH `/{taskId}/status` và `/{taskId}/complete` đã có — FE sẽ nối vào "Bắt đầu/ Hoàn thành" của TasksPage, cần xác nhận TECHNICIAN được phép (hiện đã là `.authenticated()` hay role nào? BE kiểm lại).

**Ảnh hưởng FE khi BE xong:** đổi guard form "Ghi nhận hạng mục" từ `JOB_CARD_ASSIGN` sang `JOB_CARD_UPDATE` (KTV + quản đốc đều có quyền này) và thay mock `TasksPage` bằng API thật. FE không làm trước vì KTV sẽ nhận 403 — đã thống nhất hướng BE-first.

### BE-P3-07 — Sửa hạng mục đã ghi & chặn DRAFT ở nguồn

Bối cảnh: quản đốc ghi hạng mục xong không sửa/xoá được (BE chỉ có PATCH trạng thái, complete, gán KTV — không có PATCH/DELETE nội dung task). Cố vấn muốn "làm nháp tới khi chốt" nhưng BE không có PATCH báo giá: mỗi `POST /quotations/details` tạo phiên bản mới và bỏ `current` của bản cũ. FE đã xử lý tạm (xem cập nhật 2026-12-04), đề nghị BE chốt chính sách:

- **Việc 1 — sửa/xoá hạng mục:** đề nghị `PATCH /job-cards/{jobCardId}/tasks/{taskId}` (taskName, standardLaborHours, hourlyRate, operationCode) và `DELETE` cùng đường dẫn. Điều kiện đề xuất: task còn `PENDING` (chưa bắt đầu) và Job Card chưa có báo giá `SENT_TO_CUSTOMER`/`APPROVED`; quá mốc trả 409 `TASK_NOT_EDITABLE`. Guard: quản đốc (`JOB_CARD_ASSIGN`) + KTV tạo task của mình, kiểm ở cả `SecurityConfig` và service. Nếu task đã nằm trong báo giá nháp, cho phép sửa nhưng báo cố vấn tạo lại bản nháp (BE không tự sửa báo giá).
- **Việc 2 — báo giá nháp:** hiện FE dùng "sửa = tạo phiên bản mới". Nếu BE muốn sửa tại chỗ thật, thêm `PATCH /quotations/{id}` chỉ khi `status=DRAFT && isCurrent`, giữ nguyên `quotationVersion`; cấm PATCH khi đã `SENT_TO_CUSTOMER` trở đi (409 `QUOTATION_LOCKED`). Nếu giữ mô hình version, BE cần bảo đảm bản nháp cũ bị `current=false` và FE tự ẩn bản không hiện hành (hiện FE đang hiện tất cả phiên bản).
- **Việc 3 — cổng khách hàng:** `getByJobCard` (customer) đang trả cả `DRAFT`. FE customer đã lọc, nhưng nên chặn ở BE: endpoint của khách chỉ trả `SENT_TO_CUSTOMER` trở đi (hoặc 404 bản nháp) để client khác không lộ nháp. Đồng thời job detail trả `currentQuotationId` trỏ vào bản nháp sẽ khiến khách thấy "chưa có báo giá" — chấp nhận được, nhưng BE nên trả `currentQuotationId` chỉ khi bản đó đã gửi.

### BE-P3-08 — Hạng mục nháp: quản đốc chốt xong cố vấn mới thấy

Bối cảnh nghiệp vụ (chốt với người dùng 2026-12-04): quản đốc/KTV thêm hạng mục ngay tại xe; **cố vấn chưa được thấy** cho tới khi quản đốc rà lại và bấm **chốt**. Trong lúc còn nháp, quản đốc thêm/sửa/xoá thoải mái. Hiện trạng BE: `JobTaskService.create` gán thẳng `status = PENDING` (`JobTaskService.java:85`), không có cờ nháp/người chốt; mọi role đọc chung danh sách; báo giá tính công từ mọi task → cố vấn thấy hạng mục ngay khi vừa thêm. FE không thể ẩn vì DTO không có dấu hiệu phân biệt.

**Đề xuất A (khuyến nghị):** thêm `DRAFT` làm trạng thái khởi tạo của `job_tasks` (status đang là text, transitions khai báo trong `JobTaskService`), kèm `confirmed_at`, `confirmed_by`:

- `POST /job-cards/{id}/tasks` → task mới `DRAFT` (cả KTV lẫn quản đốc).
- `PATCH`/`DELETE /job-cards/{jobCardId}/tasks/{taskId}`: chỉ khi `DRAFT`; đã chốt/bắt đầu → 409 `TASK_NOT_EDITABLE`.
- `POST /job-cards/{jobCardId}/tasks/{taskId}/confirm` (hoặc PATCH status): quản đốc chốt → `DRAFT → PENDING`, ghi `confirmedBy/confirmedAt`; không phải DRAFT → 409. (Chốt cả cụm: có thể thêm `POST /job-cards/{id}/tasks/confirm-all`.)
- `GET /tasks`: mặc định **ẩn DRAFT**; `includeDraft=true` chỉ có hiệu lực với FOREMAN_QC/TECHNICIAN; cố vấn truyền cờ vẫn không thấy.
- Sinh báo giá: chỉ tính task `status != 'DRAFT'`; nếu còn nháp, response/ FE hiện "còn N hạng mục nháp chưa chốt" thay vì lặng lẽ bỏ.
- `GET /job-cards/{id}`: thêm `draftTaskCount` để quản đốc thấy nhắc nhở; không trả nội dung nháp cho cố vấn.
- Cân nhắc thêm `unconfirm` (PENDING → DRAFT) khi task chưa bắt đầu và chưa nằm trong báo giá đã gửi — để sửa lại sau khi lỡ chốt.

**Phương án B:** bảng `job_task_drafts` riêng rồi merge khi confirm — sạch hơn về audit nhưng FE phải làm hai luồng đọc; chỉ chọn nếu A không đủ. **Phương án C:** cột `is_confirmed boolean` — đơn giản nhất nhưng trùng nghĩa với status.

**Ảnh hưởng FE khi BE xong:** thẻ "Hạng mục công việc" tách nhóm **Nháp** (chỉ quản đốc/KTV thấy, có Sửa/Xoá/Chốt từng dòng + nút "Chốt tất cả") và **Đã chốt**; cố vấn chỉ thấy nhóm đã chốt; composer báo giá chỉ liệt kê hạng mục đã chốt và cảnh báo nếu còn nháp; TasksPage lọc DRAFT. FE chưa code vì thiếu API — sẽ làm ngay khi BE mở.

### BE-P3-09 — Báo giá phát sinh sau khi khách đã duyệt

Bối cảnh: khách duyệt báo giá gốc, xe đang sửa thì KTV/quản đốc phát hiện thêm hạng mục → phải lập **báo giá phát sinh**, khách duyệt thêm lần nữa; công việc gốc vẫn tiếp tục, khách từ chối phát sinh thì chỉ phần đó không làm. Hiện BE chưa phân biệt "gốc" và "phát sinh":

- `generate` cộng công từ **toàn bộ task của Job Card** (`ServiceQuotationService.java:66-70`), nên mỗi bản mới là **tổng luỹ kế**, không phải phần chênh lệch.
- `approve` reserve **toàn bộ phụ tùng trong bản đó** (`:176-185`) → bản phát sinh chứa lại phụ tùng đã reserve ở bản gốc sẽ bị giữ trùng.
- `send/approve` đặt bản mới thành `current` (`:193`, `:223`), bản gốc đã duyệt bị hạ `current=false` → cổng khách nhìn như "giá tăng", mất dấu "đã duyệt phần gốc".

**Đề xuất:** thêm khái niệm vòng báo giá gốc/phát sinh thay vì phiên bản thay thế:

- Cột `quotation_type` (`ORIGINAL`/`SUPPLEMENT`) hoặc `supplement_no` + `parent_quotation_id`; bản phát sinh chỉ chứa **task/phụ tùng mới** (task được đánh dấu thuộc vòng nào, ví dụ `quotation_round` trên task).
- Tiền công của bản phát sinh chỉ tính task của vòng đó; phụ tùng chỉ reserve phần mới (`reserveParts` theo quotationId đã có idempotency — cần chốt không reserve lại món đã giữ).
- Duyệt/từ chối **độc lập từng vòng**: duyệt phát sinh không đổi trạng thái bản gốc; từ chối phát sinh không huỷ công việc gốc.
- Job Card giữ tiến trình đang chạy; gửi/duyệt phát sinh không kéo trạng thái về `QUOTED`. FE hiện chỉ tự chuyển `INTAKE → QUOTED` nên không phá, nhưng BE cần chặn transition ngược.
- Tổng tiền cuối = bản gốc đã duyệt + các phát sinh đã duyệt; bản phát sinh bị từ chối không tính.
- Liên kết BE-P3-08: sau khi khách duyệt, task mới vẫn vào dạng nháp, quản đốc chốt rồi cố vấn mới lập phát sinh.

**Ảnh hưởng FE khi BE xong:** chi tiết Job Card/Báo giá tách khối **Báo giá gốc**, **Phát sinh #1, #2…** và **Điều chỉnh #1…** (trạng thái riêng); cổng khách hiện "Đã duyệt" (gốc) + thẻ vòng mới chờ duyệt kèm chênh lệch (+/−); composer có chế độ "Tạo báo giá phát sinh" (chỉ chọn hạng mục chưa nằm trong vòng trước) và "Điều chỉnh" (chọn dòng đã duyệt còn hiệu lực). FE chưa làm phần phân loại vì cần field từ BE.

**Đã làm tạm phía FE 2026-12-04 (không cần BE):**
- Cổng khách: `JobCard` có `quoteHistory` (mọi vòng không DRAFT, sắp theo phiên bản); khi khách đã duyệt bản gốc mà vòng mới đang `SENT_TO_CUSTOMER`, khối báo giá hiện thêm dòng "Bạn đã duyệt báo giá gốc vN (số tiền)" + chênh lệch `+/−` của vòng mới so với bản gốc.
- Staff: composer ở Job Card đã có báo giá `APPROVED` hiện ghi chú "vòng phát sinh/điều chỉnh — bản gốc giữ nguyên, khách duyệt lại phần thay đổi" thay cho câu "thay thế báo giá hiện hành".
- Giới hạn: BE vẫn tính tổng luỹ kế và reserve lại toàn bộ phụ tùng của vòng mới, nên chênh lệch chỉ là con số hiển thị; muốn đúng bản chất phát sinh/điều chỉnh vẫn cần BE-P3-09.

**Ba loại vòng (đề xuất chốt):** `ORIGINAL` (gốc), `SUPPLEMENT` (phát sinh — chỉ dòng mới, cộng dồn), `ADJUSTMENT` (điều chỉnh — sửa/huỷ dòng đã duyệt, chênh lệch có thể âm). Dòng điều chỉnh tham chiếu dòng trong báo giá gốc (hoặc vòng trước); bản gốc **không bị sửa**, mỗi vòng khách duyệt riêng. Tổng cuối = tổng các vòng đã duyệt.

**Bảng tình huống thực tế (chặn theo mức độ đã thi công của hạng mục):**

| Tình huống | Cách xử lý | Điều kiện |
|---|---|---|
| Chưa gửi khách (DRAFT) | Sửa/xoá trực tiếp trong bản nháp, tạo phiên bản mới | Như hiện tại (BE-P3-07) |
| Đã duyệt, hạng mục **chưa bắt đầu**, cần đổi nội dung/giá/phụ tùng của chính dòng đó | **ADJUSTMENT**: dòng điều chỉnh (+/−) tham chiếu dòng gốc; release phụ tùng cũ đã giữ, reserve mã mới; khách duyệt chênh lệch | Task `PENDING`, phụ tùng chưa xuất kho |
| Đã duyệt, phát hiện hạng mục **mới** | **SUPPLEMENT**: chỉ dòng mới, khách duyệt riêng | Task mới đã chốt (BE-P3-08) |
| Hạng mục **đang/đã thi công** mà cần đổi | Không sửa dòng đã duyệt: huỷ phần chưa làm (ADJUSTMENT âm) + tạo dòng mới (SUPPLEMENT); khách duyệt cả hai | Task đã `IN_PROGRESS`/`FINISHED` |
| Đã hoàn thành & giao xe | Không đổi báo giá; xử lý hậu mãi (bảo hành/CSKH) | — |

Lý do không cho sửa đè bản đã duyệt: đó là chứng từ khách đã xác nhận, cần lưu vết; sửa đè làm lệch phụ tùng đã reserve và không có bằng chứng khách đồng ý giá mới.

### BE-P3-10 — BUG: không tạo được báo giá phiên bản thứ 2 (409 one_current)

Phát hiện 2026-12-04 khi bấm "Chỉnh sửa nháp" → lưu: FE hiện "Dữ liệu vừa thay đổi ở nơi khác" (409), log workshop-service:

```
ERROR: duplicate key value violates unique constraint "ux_service_quotations_one_current"
Detail: Key (job_card_id)=(e0852649-dacf-4af1-ba41-6563b51e3b1a) already exists.
```

- DB có partial unique index `ux_service_quotations_one_current (job_card_id) WHERE is_current`.
- `ServiceQuotationService.generate` (nhánh tạo bản mới) đặt `current=false` cho các bản cũ, `saveAll(previous)`, rồi `save(bản mới current=true)` **mà không flush**. Hibernate xếp INSERT trước UPDATE khi flush → insert vi phạm index vì bản cũ vẫn còn `is_current`.
- Hệ quả: lần tạo đầu (chưa có current) OK; **mọi lần tạo v2+ đều 409** → chặn chỉnh sửa nháp, phát sinh/điều chỉnh, mọi luồng BE-P3-07/08/09. Không phải lỗi dữ liệu người dùng nhập.
- **Fix đề xuất:** `saveAllAndFlush(previous)` (hoặc `entityManager.flush()`) sau khi hạ `current`, trước khi save bản mới; hoặc dùng bulk `@Modifying update ServiceQuotation q set q.current=false where q.jobCardId=:id and q.current=true` chạy ngay. Rà lại `markAsCurrent` dùng ở `send`/`approve` xem có cùng thứ tự insert/update không. Thêm test tạo v2 trên Job Card đã có v1 current.
- Ghi chú dữ liệu: Job Card `e0852649…` còn bản nháp v1 (không có v2), retry không tạo rác.

### BE-P3-11 — Chỉ KTV được cập nhật trạng thái hạng mục

Chính sách chốt 2026-12-04: quản đốc quản lý 25 khoang nên chỉ điều phối/QC/chốt, không bấm tiến độ hạng mục thay KTV; cố vấn chỉ báo giá.

- Hiện trạng (đối chiếu lại code 2026-12-04): `SecurityConfig` cho `PATCH /api/v1/services/job-cards/*/tasks/*/status` và `.../complete` = `TECHNICIAN`, `SERVICE_ADVISOR`, `FOREMAN_QC`.
- Ownership **đã có** trong service: `JobTaskService.authorizeTaskUpdate` (`JobTaskService.java:295-303`) kiểm `technician_id` của task khớp KTV đang đăng nhập — KTV khác task đã bị chặn ở service (không còn là lỗ hổng).
- **Lỗ hổng còn lại:** `authorizeTaskUpdate` chỉ kiểm nhánh `ROLE_TECHNICIAN`; `SERVICE_ADVISOR`/`FOREMAN_QC` đi qua không kiểm gì → vẫn bấm được Bắt đầu/Tạm dừng/Hoàn thành thay KTV đúng như URL cho phép.
- Đề xuất: bỏ `SERVICE_ADVISOR`, `FOREMAN_QC` khỏi rule status/complete (chỉ `TECHNICIAN`); service trả 403 cho hai role này (defense-in-depth như nhánh KTV). Quản đốc vẫn giữ `PATCH .../assignment`.
- Nếu cần quản đốc đánh dấu hộ khi KTV vắng, làm đường riêng có audit (ai bấm hộ), không mở chung endpoint.
- FE: TasksPage đã nối API thật — ẩn nút Bắt đầu/Tạm dừng/Tiếp tục/Hoàn thành với mọi vai trò không phải `TECHNICIAN`; KTV bấm sẽ nhận 403 của BE nếu task không thuộc mình.
- Test: KTV đúng task → 200; KTV khác → 403; advisor/foreman → 403 (sau fix).

### BE-P3-12 — Danh sách cố vấn dịch vụ / quản đốc để chọn khi tạo Job Card

- `GET /technicians` chỉ trả role `TECHNICIAN`; không có API liệt kê `SERVICE_ADVISOR`/`FOREMAN_QC`, trong khi `POST /job-cards` bắt buộc `serviceAdvisorId` + `foremanId` (foreman phải đúng role `FOREMAN_QC`).
- FE tạm dùng hằng số trong `pages/service/reception-personnel.ts` (UUID trùng seed `workshop_personnel`: advisor `…106`, foreman `…107`). Chỉ hoạt động đúng khi seed không đổi — **không dùng được ở production**.
- **Đề nghị:** `GET /personnel?role=SERVICE_ADVISOR|FOREMAN_QC` (hoặc mở rộng `/technicians` với `?role=`), trả `id, fullName, roleCode, status` như `/technicians`. FE thay hằng số bằng query, giữ shape.
- Kèm câu hỏi: cố vấn có nên lấy tự động theo tài khoản đăng nhập (BE tự điền `serviceAdvisorId` từ JWT) thay vì FE gửi lên không?

### BE-P3-13 — QC không đạt: chưa có đường quay lại thi công

- `POST /job-cards/{id}/qc-inspections` với `result=FAILED` chỉ ghi phiếu; BE **không** đổi trạng thái Job Card (vẫn `QC_PENDING`) và không có transition nào cho phép sửa/rework: task `FINISHED` không mở lại được (state machine `FINISHED` là trạng thái cuối), Job Card không có `QC_PENDING → IN_PROGRESS`.
- Hệ quả: xe QC trượt nằm kẹt ở `QC_PENDING`; KTV không nhận việc làm lại; không thể tạo phiếu QC lần 2 có ý nghĩa.
- **Đề nghị chọn một hướng:** (a) QC fail tự đưa Job Card về `IN_PROGRESS` và mở lại (hoặc tạo task mới) các hạng mục cần làm lại, hoặc (b) thêm transition `IN_PROGRESS ← QC_PENDING` do quản đốc bấm, kèm quyền mở lại task `FINISHED → PENDING/IN_PROGRESS` có audit.
- FE hiện ghi phiếu FAILED + thông báo "BE chưa có luồng trả về IN_PROGRESS"; chưa giả lập gì thêm.

### BE-P3-14 — API xác nhận thu tiền quyết toán dịch vụ (Finance)

- HandoverPage cần bước "đã thu tiền" trước khi bàn giao; BE hiện không có API nào cho Finance xác nhận thanh toán dịch vụ (`checkout` chỉ tạo invoice; `handover` chỉ kiểm trạng thái Job Card).
- FE đang **mô phỏng** trạng thái thanh toán trong state phiên (nhãn rõ ràng trên UI) — không ghi gì xuống BE; số liệu mất khi tải lại.
- **Đề nghị:** endpoint Finance → workshop (hoặc service-call) `POST /job-cards/{id}/payment-confirm` (số tiền, ref giao dịch, idempotent); workshop lưu cờ/snapshot và cho `handover` yêu cầu đã xác nhận. Cần chốt ai xác nhận (`FINANCE_CASHIER`), có lưu audit người/thời điểm không, và luồng bù trừ/hoàn tiền.
- Tương tự Sales P14: giữ sổ giao dịch/idempotency ở Finance, workshop chỉ giữ reference + tổng đã thu.

### BE-P3-15 — Gửi nhắc bảo dưỡng & dấu nhắc đã gửi

- `GET /maintenance-reminders` chỉ đọc; không có API đánh dấu/gửi nhắc (email/SMS) và DTO không có `remindedAt`/`lastRemindedAt`.
- FE đã bỏ nút "Nhắc khách" (màn Bảo dưỡng) và ghi chú BE-P3-15; Dashboard hiển thị danh sách nhắc đọc-only.
- **Đề nghị:** `POST /maintenance-reminders/{vin}/remind` (hoặc bulk theo danh sách VIN) trả `remindedAt`, kèm cờ hiển thị "đã nhắc ngày…" trên bảng; nếu gửi qua OEM/email thì ghi log kết quả.

### Auto-assign (đề xuất, không chặn)

- Kanban không còn nút "Phân công tự động" (trước là giả lập). BE chưa có API gợi ý/auto-assign KTV + khoang; hiện phân công thủ công từng task ở Job Card detail (`PATCH .../assignment`).
- Nếu muốn auto-assign: endpoint trả gợi ý dựa trên KTV rảnh + khoang trống + tay nghề; FE sẽ hiển thị gợi ý trước khi áp dụng.

## Điều độ xưởng — mô hình chốt 2026-12-04 (BE-P3-16…21)

Chốt với chủ dự án: phân công theo gói **xe – khoang chính – KTV chính – giờ hứa trả**, điều độ theo công suất giờ; Kanban chỉ để theo dõi, không kéo các bước QC/thu tiền. BE cần các mục dưới đây để mô hình chạy đúng; FE đã làm phương án tạm tương ứng.

### BE-P3-16 — Khoang chính + KTV chính ở cấp Job Card, phân công cả xe trong 1 call

- Hiện chỉ có `job_tasks.technician_id` + `job_tasks.bay_id`; Job Card không có khoang/KTV chính. Muốn gán "một xe một khoang một KTV" FE phải gọi `PATCH .../tasks/{taskId}/assignment` lặp từng hạng mục — không atomic, lỗi giữa chừng để lại phân công dở dang.
- **Đề nghị:** thêm `primary_bay_id`, `primary_technician_id` (nullable) trên `job_cards` + `PATCH /job-cards/{id}/assignment` (technicianId, bayId) áp cho toàn bộ task chưa bắt đầu trong 1 transaction; trả Job Card kèm tên KTV/khoang như DTO hiện tại. Giữ endpoint task-level cho ngoại lệ chia việc.
- Vì các khoang đồng nhất, cho phép `bayId` optional khi phân công — BE tự chọn khoang trống đầu tiên (không có Job Card `IN_PROGRESS`/`QC_PENDING` chiếm khoang) và trả khoang đã chọn; FE hiển thị lại. Khi quản đốc chỉ định khoang thì giữ đúng khoang đó.
- Validate: KTV active, khoang active, không đụng task đã `IN_PROGRESS`/`FINISHED`; chốt có chặn 2 xe cùng một khoang hay không (một xe có thể đổi khoang giữa chừng — cần mốc chặn).
- FE tạm (2026-12-04): khối **"Phân công xe · 1 khoang · 1 KTV chính"** trong Job Card gọi lần lượt endpoint từng task; khi có API mới đổi còn 1 call và bỏ vòng lặp.

### BE-P3-17 — Công suất / tải kỹ thuật viên theo ca

- Cần quỹ giờ ca, giờ còn lại, tải đang giữ (`DISPATCHED/IN_PROGRESS/PAUSED`) để điều độ theo công suất thay vì theo số xe.
- **Đề nghị:** `GET /technicians/workload?date=` trả `{id, fullName, shift, hoursAssigned, hoursAvailable, status}`; hoặc mở rộng `/technicians` bằng `?date`. Kèm quyết định quỹ giờ lấy từ đâu (bảng lịch ca mới hay config).
- FE tạm: Kanban có thẻ **"Tải kỹ thuật viên"** tự cộng `standard_labor_hours` từ `GET /job-cards/technician-tasks`, cảnh báo >8 giờ/ngày; chỉ là ước lượng, không phải quỹ giờ thật.

### BE-P3-18 — Trạng thái "chờ phụ tùng"

- Thiếu trạng thái chờ phụ tùng ở task/Job Card — nút thắt phổ biến nhất của xưởng — nên xe đứng khoang mà bảng điều độ không phản ánh đúng.
- **Đề nghị:** thêm `WAITING_PARTS` (task hoặc Job Card) + liên kết trạng thái reservation của Parts; chốt ai đặt cờ (quản đốc bấm hay Parts tự báo khi thiếu hàng) và khi hàng về tự về trạng thái cũ hay quản đốc bấm.
- Kèm yêu cầu **nhả khoang khi chờ phụ tùng**: xe chờ hàng nhiều ngày không nên giữ khoang — cần cách mở khoang (giải phóng `primary_bay_id` hoặc đánh dấu khoang trống) mà **không đổi trạng thái Job Card**, để bảng điều độ thấy khoang rảnh trong khi xe vẫn chờ.
- FE chưa có UI; chờ chốt nguồn dữ liệu (Parts service) rồi thêm badge/cột.

### BE-P3-19 — Loại khoang & tay nghề KTV

- Khoang cần loại/thiết bị (nâng, cân chỉnh thước lái, rửa…) và KTV cần cấp/chứng chỉ (điện cao áp, gầm…) để gán đúng; hiện cả hai chỉ có id/tên/trạng thái.
- **Đề nghị:** `service_bays.bay_type`, `technicians.skills/certifications`, trả kèm trong DTO; validate khi gán — trước mắt cảnh báo mềm, sau khi dữ liệu đủ thì chặn cứng.
- Điều chỉnh theo mô hình chốt: 25 khoang **đồng nhất** nên `bay_type` **không cần gấp**; ưu tiên `technicians.skills/certifications` để ghép thợ chính – thợ phụ và cảnh báo khi gán việc điện cao áp/gầm cho người chưa có chứng chỉ.

### BE-P3-20 — Bảng điều độ theo thời gian (khoang × giờ)

- Mô hình chốt cần xếp lịch khoang theo giờ hứa trả, không chỉ ảnh chụp hiện tại. Cần API dạng lịch: block (job/task) theo bay + khung giờ + giờ hứa trả + sức chứa còn lại.
- **Đề nghị:** `GET /dispatch-board?date=` trả theo bay danh sách block `{jobCardId, start, end, status}`; hoặc chốt FE tự dựng từ danh sách Job Card nếu BE bổ sung cột kế hoạch `planned_start/planned_end`.
- Làm sau cùng khi nghiệp vụ chốt; trước mắt Kanban tracking-only + tải KTV đã đủ dùng.

### BE-P3-21 — Lịch phân công tuần (roster) + mapping tài khoản ↔ KTV

- Mô hình chốt (cập nhật 2026-12-04, thay mô hình "Chủ nhật trực mỏng"): quản đốc xếp **lịch tuần** trước. **Thợ chính cố định cả tuần cho 1 khoang** (tuần sau mới đổi người, làm cả T2–CN); **thợ phụ đổi theo block**: **B1 = T2–T4**, **B2 = T5–CN** — xưởng mở cả Chủ nhật nên Chủ nhật thuộc block B2. Bỏ khái niệm tổ trực Chủ nhật riêng. Hằng ngày chỉ gán Job Card vào khoang. Đây là **kế hoạch**, khác phân công thực tế trên Job Card/task (BE-P3-16).
- Chưa có API lưu roster nên FE đang lưu localStorage (`mekong.workshop.roster.v3`, tách theo `weekStart`) — mất khi đổi máy/trình duyệt, không chia sẻ giữa quản đốc và KTV. Cấp bậc KTV (thợ chính/thợ phụ) cũng đang gắn tay trên trình duyệt (`mekong.workshop.techLevels.v1`).
- **Đề nghị API (shape v3):**
  - `GET /workshop/roster?weekStart=YYYY-MM-DD` → `{weekStart, blocks:[{id,label,days:[...]}], bays:[{bayId, bayNumber, leadTechnicianId, helpers:{B1: technicianId?, B2: technicianId?}}]}`.
  - `PUT /workshop/roster/{weekStart}` nhận cùng shape, ghi theo tuần; chỉ `FOREMAN_QC`/manager ghi được.
  - Block mặc định: `B1 = T2–T4`, `B2 = T5–CN`; tuần bắt đầu Thứ 2. Cho phép BE trả block khác nếu sau này đổi lịch ca (FE đọc theo `id/label/days`, không hardcode 2 block).
  - `leadTechnicianId` nằm ở cấp khoang (không nằm trong block) vì thợ chính giữ cả tuần; `helpers` chỉ có theo block. Không còn object `sunday` riêng.
  - Validate: KTV active; một KTV **chỉ làm thợ chính 1 khoang trong tuần** (báo 409 nếu trùng — FE hiện chỉ cảnh báo mềm vì demo thiếu người); cảnh báo (không chặn) nếu trùng thợ phụ 2 khoang cùng block hoặc KTV không có mặt theo lịch ca.
- **Mapping tài khoản ↔ KTV:** màn "Lịch của tôi" cần biết KTV đang đăng nhập là ai. Hiện FE cho chọn tay tên KTV (lưu `mekong.workshop.myTechId`) vì JWT chưa nối `technicians`. Đề nghị: `technicians.user_id` (nullable) hoặc endpoint `GET /me/technician`; khi có thì FE tự chọn đúng người, bỏ ô chọn tay.
- FE tạm: màn **Xếp lịch KTV** ghi localStorage; màn **Lịch của tôi** đọc cùng key, kèm việc thật từ `GET /job-cards/technician-tasks`. UI đã đúng shape để chỉ thay nguồn dữ liệu khi API xong.

## Việc FE còn lại (không chặn BE)

- ~~Staff composer: chuyển sang chọn thao tác/gói từ `service-operations`~~ — **đã xong 2026-12-04** (chọn thao tác autofill giờ/giá, phụ tùng theo mã + catalog).
- Trang giá: thêm khối phụ tùng trong gói khi có BE-P3-02; thêm tab model khi có BE-P3-04.
- ~~TasksPage (Việc của tôi) đang dùng mock~~ — **đã xong 2026-12-04**: nối `GET /job-cards/technician-tasks` + `/job-cards`, nút tiến độ chỉ cho `TECHNICIAN`.
- ~~DashboardPage dùng mock~~ — **đã xong 2026-12-04**: KPI, sơ đồ 25 khoang, việc theo vai trò (QC/chờ quyết toán/technician tasks), nhắc bảo dưỡng đều đọc workshop-service; bỏ doanh thu/lead/phụ tùng mock (Sales/Parts/Finance pages vẫn mock, ngoài phạm vi).
- Khi có BE-P3-12: thay hằng số `reception-personnel.ts` bằng query nhân sự.
- Khi có BE-P3-13: thêm nút "Trả xe về thi công" sau phiếu QC không đạt.
- Khi có BE-P3-14: thay state mô phỏng thu tiền ở Handover bằng xác nhận Finance thật.
- Khi có BE-P3-15: thêm nút "Nhắc khách" + cột đã nhắc ở màn Bảo dưỡng.
- ~~Kanban cho kéo mọi bước kế tiếp~~ — **đã xong 2026-12-04**: chỉ còn kéo `CUSTOMER_APPROVED → IN_PROGRESS` và `IN_PROGRESS → QC_PENDING`; bước báo giá/khách duyệt/QC/thu tiền/bàn giao báo "làm ở màn chuyên trách". Thêm thẻ **Tải kỹ thuật viên** (tạm tính FE).
- ~~Phân công từng hạng mục là đường chính~~ — **đã xong 2026-12-04**: Job Card có khối **Phân công xe** (KTV chính + khoang chính áp cho mọi hạng mục chưa bắt đầu); chọn từng dòng giữ lại cho chia việc ngoại lệ.
- **Đã xong 2026-12-04 — Quản đốc có chỗ xếp lịch KTV:** màn **Xếp lịch KTV** (`/staff/service/dispatch`, quyền `JOB_CARD_ASSIGN`) — một màn duy nhất, không trùng chức năng gán xe. Gồm: **hai form riêng** *Phân thợ chính · cả tuần* (khoang + thợ chính) và *Phân thợ phụ · theo block* (block + khoang + thợ phụ); **Danh sách KTV** chia cố định 2 nhóm **Thợ chính / Thợ phụ** (+ nhóm *Chưa phân loại*), chuyển nhóm bằng 1 nút, gỡ phân loại bằng ×; lưới 25 khoang: ô **Chính · cả tuần** và ô **Phụ** theo từng block T2–T4 / T5–CN, dạng chip gỡ bằng ×, bấm + để điền sẵn form tương ứng. Gán Job Card vào khoang vẫn làm ở Điều phối 25 khoang / Job Card. Lưu localStorage (roster v3 + cấp bậc KTV). Thêm lối tắt ở Dashboard và menu Xưởng dịch vụ.
- **Đã xong 2026-12-04 — KTV xem lịch của mình:** màn **Lịch của tôi** (`/staff/service/my-schedule`, quyền `JOB_CARD_UPDATE`) là **bảng tuần T2 → CN**: mỗi ngày một cột, trong cột có thẻ **chỉ ghi khoang** được phân trong ngày (không hiện nhãn chính/phụ — cấp bậc theo tài khoản KTV); thẻ hiện mã Job Card, tên hạng mục, giờ hẹn trả và chấm trạng thái (join `GET /job-cards/technician-tasks` × `job-cards`). Ngày xếp việc ưu tiên `promisedAt`, thiếu thì rơi về `startTime`/`createdAt` để job đã giao vẫn hiện; việc ở khoang ngoài roster gom thành thẻ riêng theo khoang. Đầu trang có 4 ô số liệu tuần (khoang, việc chưa xong, giờ công, ngày có lịch), đầu mỗi cột có số việc trong ngày. Bên dưới là danh sách việc thật đang giao, link sang Job Card.
- Khi có BE-P3-16: đổi khối Phân công xe sang 1 call `PATCH /job-cards/{id}/assignment`, bỏ vòng lặp task.
- Khi có BE-P3-17: thay thẻ tải KTV tạm tính bằng dữ liệu công suất/quỹ giờ ca.
- Khi có BE-P3-18: thêm trạng thái "chờ phụ tùng" vào Kanban/Job Card, kèm hành động nhả khoang.
- Khi có BE-P3-19: hiển thị tay nghề trong picker và cảnh báo gán sai.
- Khi có BE-P3-20: dựng bảng điều độ khoang × giờ; Kanban giữ vai trò theo dõi.
- Khi có BE-P3-21: đổi nguồn roster từ localStorage sang `GET/PUT /workshop/roster`, bỏ ô "Bạn là ai?" khi có mapping tài khoản ↔ KTV.

## Câu hỏi BE cần trả lời

1. Chọn `permitAll` cho 2 endpoint hiện có hay tạo endpoint public mới? (ảnh hưởng FE có phải đổi URL không)
2. Giá gói đã gồm VAT chưa? Trả field `vatIncluded` hay FE tự ghi chú?
3. Có trả `parts[]` trong gói bảo dưỡng trong đợt này không? (FE đã sẵn khối hiển thị)
4. Nguồn đọc phụ tùng Job Card chốt là `part_reservation_items` đúng không, và ai sửa (Parts BE hay Workshop BE)?
5. BE-P3-06: chọn chính sách nào cho KTV ghi task (a/b/c ở trên), và có làm luôn endpoint danh sách task theo KTV trong đợt này không? (FE cần cả hai để mở màn "Việc của tôi" thật)
6. BE-P3-07: có mở PATCH/DELETE hạng mục không, và chặn ở mốc nào (chưa bắt đầu / chưa gửi báo giá)? Báo giá nháp sửa tại chỗ (`PATCH /quotations/{id}`) hay giữ mô hình tạo phiên bản mới?
7. BE-P3-07: endpoint khách hàng sẽ tự loại DRAFT chưa (FE đã lọc tạm)? `currentQuotationId` có trả bản nháp không?
8. BE-P3-08: chọn phương án A (status DRAFT + confirm) hay B (bảng nháp riêng)? Có làm trong đợt này không?
9. BE-P3-08: ai được chốt hạng mục — chỉ quản đốc, hay KTV cũng tự chốt task của mình? Có cần chốt hàng loạt không?
10. BE-P3-08: có cho "mở lại nháp" sau khi chốt (khi task chưa bắt đầu) không, và mốc chặn là gì?
11. BE-P3-08: sau khi báo giá đã gửi, quản đốc thêm hạng mục mới (nháp) — báo giá cũ giữ nguyên, cố vấn tạo bản mới khi cần, đúng không?
12. BE-P3-09: chọn mô hình "phiên bản thay thế" (như hiện tại) hay "gốc + phát sinh độc lập" (đề xuất)? Nếu chọn phát sinh, task có cần cột đánh dấu thuộc vòng nào không?
13. BE-P3-09: duyệt phát sinh có reserve lại phụ tùng đã giữ ở bản gốc không, hay chỉ reserve phần mới? Từ chối phát sinh có release đúng phần đó không?
14. BE-P3-09: Job Card đang `IN_PROGRESS` khi gửi phát sinh — BE có giữ nguyên trạng thái (không về `QUOTED`) không?
15. BE-P3-09: có làm loại **ADJUSTMENT** (sửa/huỷ dòng đã duyệt, chênh lệch có thể âm) trong đợt này không, hay chỉ làm SUPPLEMENT trước? Mốc chặn điều chỉnh dựa trên task status nào (`PENDING` vs đã `IN_PROGRESS`) và trạng thái xuất kho phụ tùng?
16. BE-P3-11: có cho quản đốc đánh dấu hoàn thành hộ KTV (có audit) không, hay tuyệt đối chỉ KTV?
17. BE-P3-12: mở `GET /personnel?role=` hay mở rộng `/technicians`? Cố vấn có tự lấy theo tài khoản đăng nhập không?
18. BE-P3-13: QC fail — Job Card tự về `IN_PROGRESS` hay quản đốc bấm? Task `FINISHED` có được mở lại (rework) không?
19. BE-P3-14: ai xác nhận thu tiền (chỉ `FINANCE_CASHIER`?), có lưu audit/idempotency không, `handover` có bắt buộc đã xác nhận không?
20. BE-P3-15: API nhắc bảo dưỡng gửi qua kênh nào (email/SMS/OEM) và trả `remindedAt` để FE hiển thị?
21. BE-P3-16: chấp nhận `primary_bay_id`/`primary_technician_id` trên Job Card và API phân công cả xe không? Có chặn 2 xe cùng khoang hay không, và mốc nào thì cấm đổi khoang (đã `IN_PROGRESS`/`FINISHED`)?
22. BE-P3-17: quỹ giờ ca lấy từ đâu (bảng lịch ca mới hay config)? Trả kèm `hoursAvailable` hay FE tự tính từ giờ ca?
23. BE-P3-18: ai đặt "chờ phụ tùng" — quản đốc bấm hay Parts tự báo khi thiếu hàng? Hàng về tự thoát trạng thái hay quản đốc bấm?
24. BE-P3-20: có bổ sung `planned_start/planned_end` cho block điều độ không, hay làm endpoint `dispatch-board` riêng?
25. BE-P3-21: lưu roster theo **tuần** (weekStart) như đề nghị được không, hay muốn theo **ngày**? Block T2–T4/T5–CN cố định hay cần bảng cấu hình ca/block?
26. BE-P3-21: thợ chính/thợ phụ là **hai vai trò tách biệt** trên `technicians` (thêm cột `skill_level`/`role`) hay chỉ là cách xếp lịch, không lưu vào hồ sơ KTV?
27. BE-P3-21: mapping tài khoản ↔ KTV làm bằng `technicians.user_id` hay endpoint `GET /me/technician`? KTV demo hiện không đăng nhập được nên FE cần 1 trong hai để bỏ ô chọn tay.
28. BE-P3-21: roster là kế hoạch — khi quản đốc gán Job Card cho khoang khác với roster (xe dồn, khoang hỏng), hệ thống chỉ cảnh báo hay chặn?
29. BE-P3-21: Chủ nhật nay nằm trong block B2 (T5–CN) nên FE đã bỏ tổ trực Chủ nhật riêng. Xưởng có làm đủ ngày Chủ nhật không, hay vẫn cần khái niệm "ngày trực mỏng" cho Chủ nhật/lễ (nếu cần thì lưu riêng ở đâu)?
30. BE-P3-21: cấp bậc thợ chính/thợ phụ — thêm cột `technicians.skill_level` (enum LEAD/HELPER) để FE bỏ gắn tay trong localStorage, hay chỉ là thuộc tính của lịch tuần (một người có thể làm chính tuần này, phụ tuần khác)?
