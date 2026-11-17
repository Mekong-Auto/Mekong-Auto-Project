# Parts Service ↔ Workshop — ghi chú tích hợp cho BE Parts

Ngày kiểm tra: 2026-11-16  
Phạm vi: chỉ phần **Parts Service phục vụ Workshop** (báo giá, giữ chỗ, xuất kho, hoàn trả, thiếu hàng/backorder). Không gồm bán quầy, nhập kho, báo cáo hay UI danh mục phụ tùng.  
Mục tiêu: Parts Service build/chạy được, có schema + seed đầy đủ, và giữ contract ổn định để Workshop duyệt/từ chối báo giá và xuất phụ tùng end-to-end.

> Nguyên tắc: `mekong_parts` thuộc Parts Service. Workshop chỉ gọi HTTP, không đọc/ghi trực tiếp DB Parts. Các ID `jobCardId`, `quotationId`, `partNumber` là khóa liên service, không phải FK xuyên database.

---

## 1. Kết luận nhanh

| Hạng mục | Hiện trạng | Ảnh hưởng |
|---|---|---|
| API reserve/release | Đã có ở cả Workshop và Parts; payload cơ bản khớp | Có thể gọi khi Parts chạy |
| API issue | Parts đã có `POST /job-cards/{id}/issue`; Workshop gọi best-effort khi Job Card chuyển `IN_PROGRESS` | Cần xác nhận request idempotent và tồn kho bị trừ đúng |
| Build Docker | `backend/parts-service/Dockerfile` không tồn tại | `docker compose build parts-service` thất bại |
| Migration Parts | Migration `007`–`010` không được docker-init chạy | Thiếu bảng reservation/outbound; service `ddl-auto: validate` có thể fail startup |
| Seed 6.000 phụ tùng | Có file SQL nhưng không được nạp tự động | Catalog/tồn kho trống, reserve thất bại |
| Mã phụ tùng demo | Workshop seed dùng mã không có trong catalog Parts | Duyệt báo giá seed luôn lỗi |
| Mô hình dữ liệu | Reserve ghi `part_reservations`; API xem lại đọc `job_card_parts` | Sau khi reserve, màn Parts có thể thấy rỗng |
| Contract lỗi 409 | Parts bọc trong `data`, Workshop đọc root; tên field cũng khác | FE không hiển thị được danh sách thiếu hàng |
| Hoàn trả phụ tùng | Chưa có API return | Không xử lý được phụ tùng xuất dư/sai |
| Backorder/ETA | Chưa có API/contract cho Workshop | Không báo được ngày hàng về cho khách |
| Catalog price lookup | Workshop chưa gọi Parts để lấy giá/tồn | Báo giá có thể dùng giá tay, sai lệch |

---

## 2. Luồng tích hợp mong muốn

| Bước | Trigger | Workshop gọi Parts | Kết quả |
|---|---|---|---|
| 1 | Cố vấn tạo báo giá có phụ tùng | `GET /api/v1/parts/code/{partNumber}` (cần bổ sung vào luồng quotation) | Lấy `retailPrice`, `quantityAvailable`, `unit` |
| 2 | Khách duyệt báo giá | `POST /api/v1/parts/job-cards/{jobCardId}/reserve` | Tăng `quantity_reserved`, tạo reservation `ACTIVE` |
| 3 | Hủy job card / thay báo giá đã reserve | `POST /api/v1/parts/job-cards/{jobCardId}/release` | Giảm `quantity_reserved`, reservation `RELEASED`/`CANCELLED` |
| 4 | Kỹ thuật viên bắt đầu lấy phụ tùng | `POST /api/v1/parts/job-cards/{jobCardId}/issue` | Giảm `quantity_on_hand`, tăng `quantity_issued`, ghi stock transaction |
| 5 | Phụ tùng xuất dư/sai quy cách | `POST /api/v1/parts/job-cards/{jobCardId}/returns` (cần bổ sung) | Tăng lại `quantity_on_hand`, ghi transaction hoàn trả |
| 6 | Reserve thiếu hàng | Parts trả `409` kèm `shortages` + ETA/substitute (cần bổ sung) | Workshop báo khách hoặc tạo backorder |
| 7 | Checkout | Workshop dùng số lượng **đã issue** để quyết toán | Hóa đơn khớp tồn kho thực tế |

---

## 3. Contract hiện tại

### 3.1. Reserve

Workshop gọi tại `RestPartsClient.java:31`, URI `RestPartsClient.java:43`:

```http
POST /api/v1/parts/job-cards/{jobCardId}/reserve
Content-Type: application/json
```

```json
{
  "quotationId": "b1a2c3d4-0000-0000-0000-000000000001",
  "quotationVersion": 1,
  "items": [
    { "partNumber": "PT-000123", "quantity": 2 }
  ],
  "notes": "Quotation approved"
}
```

- Thành công: `201 Created` (kể cả khi retry idempotent, controller vẫn trả `201`), body có `reservationId`, `status`, `items`.
- Thiếu hàng/mã không tồn tại: `409 Conflict`, `shortages` nằm trong `data`.
- Workshop gọi reserve trong `ServiceQuotationService.java:104` **trước khi** lưu quotation `APPROVED`.

### 3.2. Release

Workshop gọi tại `RestPartsClient.java:36`:

```http
POST /api/v1/parts/job-cards/{jobCardId}/release
```

```json
{
  "quotationId": "b1a2c3d4-0000-0000-0000-000000000001",
  "quotationVersion": 1,
  "reason": "JOB_CARD_CANCELLED",
  "notes": "Job card cancelled"
}
```

Workshop gọi release khi hủy job card tại `JobCardService.java:226`. Luồng reject hiện tại (`ServiceQuotationService.java:193`) chỉ đổi trạng thái quotation sang `REJECTED` mà không tạo reservation trước đó, nên chưa cần release. Nếu sau này cho phép reserve trước khi duyệt, hoặc quotation đã từng reserve rồi bị thay thế, phải release đúng `quotationVersion`.

### 3.3. Issue

```http
POST /api/v1/parts/job-cards/{jobCardId}/issue
```

```json
{
  "requestId": "a0000000-0000-0000-0000-000000000001",
  "quotationId": "b1a2c3d4-0000-0000-0000-000000000001",
  "quotationVersion": 1,
  "items": [
    { "partNumber": "PT-000123", "quantity": 2 }
  ],
  "notes": "Xuất vật tư cho thợ",
  "performedBy": "c0000000-0000-0000-0000-000000000099"
}
```

- `requestId` là khóa idempotency, bắt buộc.
- Retry cùng `requestId` + cùng payload: trả kết quả cũ, không trừ kho lần 2.
- Retry cùng `requestId` + payload khác: `409 Conflict`.
- Parts đã có endpoint này tại `JobCardOutboundController.java:114`. Workshop gọi best-effort khi Job Card chuyển sang `IN_PROGRESS`, với `requestId` ổn định theo Job Card, quotation và quotation version. Nếu Parts trả `503`, Workshop chỉ ghi cảnh báo và không làm hỏng luồng chuyển trạng thái xưởng.

### 3.4. Mã lỗi Workshop đang map

`RestPartsClient.java` map:

| Parts trả | Workshop trả | Ghi chú |
|---|---|---|
| `409` | `409` | Cố gắng đọc `shortages` để hiển thị |
| `404` | `404` hoặc lỗi nghiệp vụ tương ứng | Không nên biến lỗi tài nguyên Parts thành `502` |
| `4xx` khác | `502 Bad Gateway` | Chỉ dùng cho lỗi HTTP Parts chưa có mapping nghiệp vụ riêng |
| `5xx` | `502 Bad Gateway` | |
| Không kết nối được | `503 Service Unavailable` | Message “Parts service is unavailable…” |

Lưu ý: thiếu mã phụ tùng trong reserve hiện **không** rơi vào `404`, mà trả `409` như mục 4.6. `404` dùng cho tài nguyên Parts không tồn tại; Workshop cần giữ mã lỗi nghiệp vụ rõ ràng thay vì quy đổi máy móc thành `502`.

---

## 4. P0 — Blocker phải xử lý trước

### 4.1. Bổ sung Dockerfile và chạy được parts-service

**Hiện trạng**

- `devops/docker/docker-compose.yml:213` khai báo service `parts-service` với `dockerfile: parts-service/Dockerfile`.
- File `backend/parts-service/Dockerfile` **không tồn tại**.
- README Parts hướng dẫn chạy local bằng Maven, nhưng Docker Compose không build được.

**Cần**

- Thêm Dockerfile multi-stage (Maven build → JRE runtime), expose `8085`.
- Thêm healthcheck gọi `GET /api/v1/parts/health` nếu muốn Compose chờ service sẵn sàng.
- Bảo đảm các biến `SPRING_DATASOURCE_*`, `OEM_MOCK_URL` đã có trong Compose.
- Không cần Workshop chờ Parts healthy, nhưng Workshop phải nhận `503` rõ ràng khi Parts chưa lên.

**Nghiệm thu**

```bash
docker compose build parts-service
docker compose up -d parts-service
curl http://localhost:8085/api/v1/parts/health
```

---

### 4.2. Chạy migration Parts 007–010

**Hiện trạng**

Docker init hiện chỉ chạy thêm migration Workshop (`devops/docker/docker-compose.yml:61`):

```text
workshop: 007_workshop_completion, 008_workshop_vehicle_job_card_timeline,
          009_workshop_job_card_cancellation, 010_workshop_quotation_version,
          011_workshop_p2_features
```

Các migration Parts dù nằm trong cùng thư mục nhưng **không được gọi**:

- `007_parts_stock_transactions.sql`
- `008_parts_reservations.sql`
- `009_parts_reservation_partial_issue.sql`
- `010_parts_outbound_issues.sql`

**Hệ quả**

Thiếu các bảng/cột:

- `part_stock_transactions`
- `part_reservations`
- `part_reservation_items`
- `quantity_issued` trên `part_reservation_items`
- `part_outbound_issues`
- `part_outbound_issue_items`

Parts Service dùng `spring.jpa.hibernate.ddl-auto: validate`, nên có thể **fail startup** ngay khi thiếu bảng, chứ không chỉ lỗi lúc reserve.

**Cần**

- Thêm nhánh `mekong_parts` vào docker-init, chạy đúng thứ tự `007 → 008 → 009 → 010`.
- Hoặc chuyển Parts sang Flyway/Liquibase và để service tự migrate khi startup.
- Không sửa migration của Workshop.

**Nghiệm thu**

```sql
\dt public.part_reservations
\dt public.part_reservation_items
\dt public.part_outbound_issues
\dt public.part_outbound_issue_items
\dt public.part_stock_transactions
```

---

### 4.3. Nạp seed 6.000 phụ tùng và đồng bộ mã demo

**Hiện trạng**

- `backend/parts-service/src/main/resources/data/mekong_parts_6000sp.sql` có 6.000 dòng nhưng không được docker-init nạp.
- Workshop seed đã dùng trực tiếp 5 mã đầu tiên trong catalog Parts:
  - `PT-000001` — `[Corolla Cross] Bộ má phanh trước chính hãng - Akebono`, tồn kho `28`, giá bán `1.850.000`.
  - `PT-000002` — `[Fortuner] Bugi bạch kim Platinum chân dài - Denso`, tồn kho `88`, giá bán `410.000`.
  - `PT-000003` — `[Hilux] Lọc nhớt động cơ hiệu suất cao - Denso`, tồn kho `84`, giá bán `350.000`.
  - `PT-000004` — `[Camry] Giảm xóc trước bên lái - Tokico`, tồn kho `18`, giá bán `4.070.000`.
  - `PT-000005` — `[Innova Cross] Bơm nước trục cơ tăng áp - Toyota Genuine Parts`, tồn kho `92`, giá bán `3.240.000`.

Các số lượng trong quotation seed đều không vượt quá tồn kho tương ứng.

**Cần**

- Nạp seed Parts sau khi migration chạy xong, idempotent (`ON CONFLICT DO NOTHING` hoặc cơ chế tương đương).
- Bảo đảm chạy lại seed trên volume hiện có không tạo bản ghi trùng hoặc làm sai số lượng tồn kho.
- Không tạo alias hoặc mã demo riêng trong Parts; Workshop seed tham chiếu trực tiếp mã `PT-...` có thật.
- Nếu thêm FK `part_inventory.part_id → parts.part_id`, phải giữ thứ tự seed: insert `parts` trước `part_inventory`.

**Nghiệm thu**

```sql
SELECT count(*) FROM parts;                 -- 6000
SELECT count(*) FROM part_inventory;        -- 6000
SELECT part_number, quantity_available
FROM parts p JOIN part_inventory i USING (part_id)
WHERE p.part_number IN ('PT-000001','PT-000002','PT-000003','PT-000004','PT-000005');
```

Kết quả nghiệm thu phải chứng minh cả 5 mã chuẩn tồn tại và có `quantity_on_hand > 0`.

---

### 4.4. Thống nhất `job_card_parts` và `part_reservations`

**Hiện trạng**

- `POST /job-cards/{id}/reserve` ghi vào `part_reservations` + `part_reservation_items` (`JobCardOutboundServiceImpl.java:289`).
- `GET /api/v1/parts/job-cards/{id}` và `GET /preview` lại đọc `job_card_parts` (`JobCardOutboundServiceImpl.java:99`).
- Workshop không ghi `job_card_parts`.

**Hệ quả**

Sau khi reserve thành công, màn Parts xem lại job card có thể **không thấy phụ tùng nào**, preview cũng rỗng.

**Cần**

- Chọn một nguồn đúng duy nhất. Đề xuất: `part_reservations` là nguồn đúng; `job_card_parts` chỉ là read model hoặc bỏ dần.
- Cập nhật `GET /job-cards/{id}` và `/preview` đọc reservation items, trả trạng thái `RESERVED/ISSUED/RETURNED`.
- Nếu giữ `job_card_parts`, phải projection dữ liệu sang bảng này trong cùng transaction khi reserve/issue/release.

**Nghiệm thu**

1. Reserve 2 phụ tùng.
2. `GET /job-cards/{id}` trả đúng 2 dòng, trạng thái `RESERVED`.
3. `GET /preview` trả `allSufficient=false/true` đúng theo tồn kho.

---

### 4.5. Chốt contract lỗi 409

**Hiện trạng**

Parts trả lỗi qua `ApiResponse`:

```json
{
  "success": false,
  "message": "Thiếu tồn kho",
  "data": {
    "jobCardId": "...",
    "quotationId": "...",
    "quotationVersion": 1,
    "conflictType": "INSUFFICIENT_STOCK_ALL_OR_NOTHING",
    "shortages": [
      {
        "partNumber": "PT-000123",
        "quantityRequested": 2,
        "quantityAvailable": 0,
        "shortageQuantity": 2
      }
    ]
  }
}
```

Workshop lại đọc:

```text
body.shortages[].partNumber
body.shortages[].requestedQuantity
body.shortages[].availableQuantity
```

Có **hai điểm lệch**:

1. `shortages` nằm trong `data`, không phải root.
2. Field là `quantityRequested`/`quantityAvailable`, không phải `requestedQuantity`/`availableQuantity`.

**Hệ quả**

FE nhận raw JSON thay vì câu “Thiếu tồn kho phụ tùng: PT-... (yêu cầu 2, còn 0)”.

**Cần chốt một contract duy nhất**

Parts **giữ nguyên** shape hiện tại, không đổi tên field (vì staff portal cũng đang dùng):

```json
{
  "success": false,
  "message": "Thiếu tồn kho",
  "data": {
    "jobCardId": "...",
    "quotationId": "...",
    "quotationVersion": 1,
    "conflictType": "INSUFFICIENT_STOCK_ALL_OR_NOTHING",
    "shortages": [
      {
        "partId": "...",
        "partNumber": "PT-000123",
        "partName": "Má phanh trước",
        "quantityRequested": 2,
        "quantityAvailable": 0,
        "shortageQuantity": 2,
        "reason": "INSUFFICIENT_STOCK"
      }
    ]
  }
}
```

Workshop sẽ sửa parser đọc `data.shortages` và đúng tên field `quantityRequested`/`quantityAvailable`. Việc này thuộc Workshop, **không yêu cầu Parts đổi DTO**.

Parts chỉ cần đảm bảo:

- `shortages` luôn nằm trong `data`, không khi nào trả ở root.
- Giữ tên field như trên giữa các version; nếu buộc đổi thì báo trước để Workshop cập nhật cùng lúc.
- Mỗi shortage luôn có `partNumber`, `partName`, `quantityRequested`, `quantityAvailable`, `shortageQuantity`, `reason`.

**Nghiệm thu**

- Reserve thiếu hàng → Workshop trả `409` với message có mã phụ tùng, số yêu cầu, số còn.
- FE hiển thị đúng, không hiện JSON thô.

---

### 4.6. Xử lý mã phụ tùng không tồn tại

**Hiện trạng**

- Reserve mã không tồn tại **đã** được xử lý thành `409` với `shortages[].reason = "Mã phụ tùng '...' không tồn tại trong danh mục phụ tùng"` (`JobCardOutboundServiceImpl.java:419`). Đây là hành vi đúng, giữ nguyên.
- Tuy nhiên `conflictType` đang dùng chung `INSUFFICIENT_STOCK_ALL_OR_NOTHING`, dễ gây hiểu nhầm là chỉ thiếu số lượng.
- `release`/`issue` khi không tìm thấy reservation trả `404`; Workshop cần chuyển thành response nghiệp vụ rõ ràng theo contract, không coi mặc định là lỗi kết nối Parts.

**Cần**

- Giữ `409` cho mã phụ tùng không tồn tại, nhưng thêm `reason`/`code` riêng:
  - `PART_NOT_FOUND`
  - `PART_INACTIVE`
- `404` chỉ dùng khi không tìm thấy `jobCardId`/`reservationId`.
- Workshop đã có hướng xử lý lỗi Parts theo nghiệp vụ; khi thay đổi response `404` của Parts cần giữ rõ nguyên nhân để FE phân biệt dữ liệu không tồn tại và lỗi kết nối.

---

### 4.7. Nối issue và bảo đảm trừ kho thực tế

**Hiện trạng**

Workshop đã có luồng gọi `/issue` khi Job Card chuyển sang `IN_PROGRESS`. Cần xác nhận trên Docker Compose rằng:

- `quantity_reserved` tăng khi duyệt báo giá.
- `quantity_on_hand` giảm đúng khi issue thành công.
- Có `part_stock_transactions` cho xuất xưởng.

**Cần**

- Workshop gọi `/issue` tại thời điểm Job Card chuyển `IN_PROGRESS`; nếu sau này có bước kỹ thuật viên xác nhận lấy hàng riêng thì cần thống nhất lại trigger để không issue trùng.
- Workshop sinh `requestId` ổn định cho mỗi lần xuất, lưu lại để retry.
- Parts giữ nguyên semantics:
  - Xuất một phần → reservation `ACTIVE`, `quantity_issued` tăng.
  - Xuất đủ → reservation `FULFILLED`.
  - Retry cùng `requestId` → không trừ lần 2.
- Workshop nên lưu `issueId`, `totalQuantityIssued`, `reservationStatus` để đối soát và làm hóa đơn.

**Nghiệm thu**

```sql
-- trước issue
SELECT quantity_on_hand, quantity_reserved FROM part_inventory WHERE part_id = '...';

-- sau issue
SELECT quantity_on_hand, quantity_reserved FROM part_inventory WHERE part_id = '...';
SELECT * FROM part_stock_transactions WHERE reference_number LIKE '%' ORDER BY created_at DESC;
```

---

## 5. P1 — Cần bổ sung để luồng Workshop đầy đủ

### 5.1. API hoàn trả phụ tùng đã xuất

**Hiện trạng**

- Enum `JobCardPartStatus.RETURNED` có tồn tại.
- Chưa có endpoint return; `release` chỉ giải phóng phần **chưa xuất**, không hoàn lại phần đã xuất.

**Cần**

Đề xuất:

```http
POST /api/v1/parts/job-cards/{jobCardId}/returns
```

```json
{
  "requestId": "d0000000-0000-0000-0000-000000000001",
  "quotationId": "b1a2c3d4-0000-0000-0000-000000000001",
  "quotationVersion": 1,
  "items": [
    { "partNumber": "PT-000123", "quantity": 1 }
  ],
  "reason": "UNUSED",
  "notes": "Thợ không dùng hết",
  "performedBy": "c0000000-0000-0000-0000-000000000099"
}
```

- Tăng `quantity_on_hand`.
- Ghi `part_stock_transactions` loại `RETURN_WORKSHOP`.
- Giảm `quantity_issued` tương ứng, cập nhật trạng thái reservation nếu cần.
- Idempotent theo `requestId`.

### 5.2. Backorder/ETA và phụ tùng thay thế

**Hiện trạng**

- Reserve thiếu hàng chỉ trả `409`.
- Chưa có API tạo backorder từ job card, chưa trả ETA.
- Bảng `parts_purchase_orders`/`parts_po_items` đã có, migration 005 đã thêm `target_job_card_id` nhưng chưa có controller.

**Cần**

- Trong `shortages`, trả thêm:
  - `estimatedRestockDate` (nếu có)
  - `suggestedSubstitutePartNumbers` (nếu có)
- Hoặc thêm endpoint:

```http
POST /api/v1/parts/job-cards/{jobCardId}/backorder
```

với danh sách part + quantity, trả `backorderId`, `expectedDeliveryDate`, trạng thái PO.

- Workshop cần dữ liệu này để báo khách ngày hàng về và giữ chỗ khi hàng về.

### 5.3. Catalog lookup/price cho báo giá

**Hiện trạng**

Workshop nhận `partName` và `unitPrice` từ request tạo quotation, không kiểm tra với Parts. Catalog Parts đã có:

- `GET /api/v1/parts/code/{partNumber}` trả `retailPrice`, `unitCost`, `quantityAvailable`, `stockStatus`.
- `GET /api/v1/parts` tìm kiếm/phân trang.

**Cần**

- Chốt rằng Workshop gọi `GET /code/{partNumber}` trước khi lưu quotation.
- Parts bảo đảm endpoint trả đủ:
  - `partNumber`, `partName`, `unit`
  - `retailPrice`
  - `quantityAvailable`
  - `stockStatus`
- Nếu mã không tồn tại, trả lỗi nghiệp vụ rõ ràng để Workshop chặn dòng báo giá.
- Không để Workshop tự tính giá từ dữ liệu tĩnh.

### 5.4. API xem reservation để đối soát

Workshop/Parts staff cần xem lịch sử giữ chỗ theo job card:

```http
GET /api/v1/parts/job-cards/{jobCardId}/reservations
```

Trả danh sách reservation (ACTIVE/RELEASED/CANCELLED/FULFILLED), version, items, số đã xuất, số còn giữ. Hiện chỉ có `GET /job-cards/{id}` đọc `job_card_parts`, không đủ để đối soát.

### 5.5. Reservation hết hạn / bù trừ khi Workshop lỗi

Workshop gọi reserve **trước** khi lưu quotation `APPROVED`. Nếu Parts reserve thành công nhưng Workshop lưu DB thất bại, reservation bị treo.

**Cần một trong hai**

- Workshop bắt lỗi và gọi release bù trừ.
- Parts có `expires_at` và job tự động release reservation `ACTIVE` quá hạn (ví dụ 30 phút) hoặc endpoint admin release.

Không để tồn kho bị giữ vĩnh viễn.

### 5.6. Timezone và kiểu thời gian

Các timestamp trong response Parts đang là `LocalDateTime` không offset. Workshop/FE đang phải xử lý UTC thủ công. Đề xuất:

- Dùng `Instant`/`OffsetDateTime` trong DTO.
- Trả ISO-8601 có `Z` hoặc offset.
- DB dùng `TIMESTAMPTZ` cho các mốc `reserved_at`, `issued_at`, `released_at`.

### 5.7. Bảo mật service-to-service

- Hiện Parts không yêu cầu auth; Workshop gọi nội bộ bằng `RestClient`.
- `performedBy` đang lấy từ payload, chưa xác thực.
- Tối thiểu: giới hạn network nội bộ, thêm internal token/mTLS.
- Khi có JWT, `performedBy` phải lấy từ security context, không tin payload.

### 5.8. Idempotency và observability

- Reserve/release đã idempotent theo `quotationId + quotationVersion`; issue theo `requestId`.
- Cần log correlation ID (`jobCardId`, `quotationId`, `requestId`, `operation`) để trace khi Workshop nhận `502/503`.
- Trả header hoặc body có `requestId` để đối chiếu.
- Đặt timeout kỳ vọng: Workshop đang cấu hình connect 2s/read 5s (`WorkshopPartsClientConfig.java`); Parts nên phản hồi p95 dưới 2s cho reserve/release.

---

## 6. Dữ liệu và schema Parts cần bảo đảm

### 6.1. Bảng tối thiểu cho Workshop

| Bảng | Vai trò | Trạng thái |
|---|---|---|
| `parts` | Danh mục mã phụ tùng, giá | Có schema, cần seed |
| `part_inventory` | Tồn thực tế/giữ chỗ | Có schema, cần seed |
| `part_reservations` | Giữ chỗ theo job card + quotation version | Migration 008, chưa chạy |
| `part_reservation_items` | Chi tiết giữ chỗ | Migration 008 + 009 |
| `part_outbound_issues` | Phiếu xuất kho | Migration 010, chưa chạy |
| `part_outbound_issue_items` | Chi tiết xuất kho | Migration 010, chưa chạy |
| `part_stock_transactions` | Audit biến động kho | Migration 007, chưa chạy |
| `parts_purchase_orders` / `parts_po_items` | Backorder | Có schema, chưa có API từ job card |
| `job_card_parts` | Read model cũ | Cần thống nhất với reservation |

### 6.2. Ràng buộc dữ liệu nên bổ sung

- FK `part_inventory.part_id → parts.part_id` (nếu thêm, phải sửa thứ tự seed).
- FK `job_card_parts.part_id → parts.part_id`.
- Unique `part_outbound_issues.request_id` (đã có trong migration 010).
- Index `part_reservations(job_card_id, status)` (đã có).
- Index `part_reservation_items(part_id)` (đã có).
- Nếu thêm return: bảng `part_returns`/`part_return_items` hoặc cột `quantity_returned` + transaction type.
- Nếu thêm expiry: cột `expires_at` trên `part_reservations`.

---

## 7. Checklist nghiệm thu cho BE Parts

### Build/DB

- [ ] `docker compose build parts-service` thành công.
- [ ] Container `mekong-parts-service` lên, `GET /api/v1/parts/health` trả 200.
- [ ] `mekong_parts` có đủ bảng migration 007–010.
- [ ] Seed 6.000 `parts` + `part_inventory` chạy idempotent.
- [ ] 5 mã demo của Workshop seed tồn tại và có tồn kho.

### Reserve/release

- [ ] Reserve thành công với quotation seed.
- [ ] Reserve thiếu hàng trả `409` đúng `shortages` (field + wrapper đã chốt).
- [ ] Reserve mã không tồn tại trả `409` với `reason` `PART_NOT_FOUND`, không phải `404`.
- [ ] Retry cùng `quotationId + version` không giữ chỗ lần 2.
- [ ] Version mới thay thế nguyên tử; version cũ trả `409`.
- [ ] Release sau reserve giải phóng đúng; retry không trừ lần 2.
- [ ] Release sau khi đã issue một phần chỉ giải phóng phần chưa xuất.

### Issue

- [ ] Issue một phần: `quantity_on_hand` giảm, `quantity_issued` tăng, reservation `ACTIVE`.
- [ ] Issue đủ: reservation `FULFILLED`.
- [ ] Retry cùng `requestId` không trừ kho lần 2.
- [ ] Cùng `requestId` khác payload trả `409`.
- [ ] Có `part_stock_transactions` tương ứng.

### End-to-end Workshop

- [ ] Khách duyệt báo giá → reserve thành công → quotation `APPROVED`.
- [ ] Khách từ chối quotation chưa reserve → không gọi Parts, quotation `REJECTED` đúng.
- [ ] Hủy job card → release thành công.
- [ ] Job card `IN_PROGRESS` → issue thành công → tồn kho đúng.
- [ ] Checkout dùng số đã issue, không dùng số reserved.
- [ ] Thiếu hàng → FE hiển thị đúng message, không hiện JSON thô.

---

## 8. Thứ tự ưu tiên đề xuất

1. **P0**: Dockerfile + migration 007–010 + seed 6.000 + đồng bộ mã demo.
2. **P0**: Thống nhất `job_card_parts`/`part_reservations`.
3. **P0**: Chốt contract lỗi 409 và mã phụ tùng không tồn tại.
4. **P0**: Xác nhận issue end-to-end, bảo đảm trừ kho thực tế và idempotency.
5. **P1**: Return, backorder/ETA, catalog price lookup.
6. **P1**: Reservation expiry/bù trừ, API đối soát.
7. **P2**: Auth nội bộ, timezone, observability, performance.

---

## 9. File tham chiếu

| Nội dung | File |
|---|---|
| Workshop gọi reserve/release | `backend/workshop-service/src/main/java/com/mekong/workshop/service/RestPartsClient.java` |
| Workshop reserve khi duyệt báo giá | `backend/workshop-service/src/main/java/com/mekong/workshop/service/ServiceQuotationService.java` |
| Workshop release khi hủy job card | `backend/workshop-service/src/main/java/com/mekong/workshop/service/JobCardService.java` |
| Parts reserve/release/issue controller | `backend/parts-service/src/main/java/com/mekong/parts/controller/JobCardOutboundController.java` |
| Parts reservation/issue implementation | `backend/parts-service/src/main/java/com/mekong/parts/service/impl/JobCardOutboundServiceImpl.java` |
| Parts error wrapper | `backend/parts-service/src/main/java/com/mekong/parts/common/response/ApiResponse.java` |
| Parts exception handler | `backend/parts-service/src/main/java/com/mekong/parts/common/exception/GlobalExceptionHandler.java` |
| Reservation schema | `Data Mekong-Auto/postgresql/migrations/008_parts_reservations.sql` |
| Partial issue schema | `Data Mekong-Auto/postgresql/migrations/009_parts_reservation_partial_issue.sql` |
| Outbound schema | `Data Mekong-Auto/postgresql/migrations/010_parts_outbound_issues.sql` |
| Stock transaction schema | `Data Mekong-Auto/postgresql/migrations/007_parts_stock_transactions.sql` |
| Parts base schema | `Data Mekong-Auto/postgresql/05_parts.sql` |
| Parts seed 6.000 | `backend/parts-service/src/main/resources/data/mekong_parts_6000sp.sql` |
| Workshop seed dùng mã demo | `Data Mekong-Auto/postgresql/workshop_seed.sql` |
| Docker Compose | `devops/docker/docker-compose.yml` |

---

## 10. Ghi chú phối hợp

- Tài liệu này **không** yêu cầu Parts sửa DB Workshop hoặc ngược lại.
- Các thay đổi API nên **additive** (thêm field optional) để không phá luồng hiện tại.
- Trước khi đổi contract 409 hoặc kiểu timestamp, cần thông báo Workshop để cập nhật parser và chạy lại checklist end-to-end.

## 11. Definition of Done cho P0

- `backend/parts-service/Dockerfile` build thành công bằng Docker Compose.
- `database-init` chạy migration Parts đúng thứ tự `007 → 008 → 009 → 010` và kết thúc với exit code `0`.
- `/api/v1/parts/health` trả HTTP `200` khi Parts đã sẵn sàng.
- Seed 6.000 phụ tùng và 5 mã demo chạy idempotent; tất cả mã demo có tồn kho lớn hơn `0`.
- Không thay đổi contract reserve/release/issue hoặc wrapper lỗi `409.data.shortages`.
- Kiểm thử end-to-end trên volume mới đạt:
  1. Reserve thành công.
  2. Reserve thiếu hàng trả `409` với `data.shortages`.
  3. Release chuyển reservation về trạng thái phù hợp.
  4. Issue thành công, trừ tồn kho và retry cùng `requestId` không trừ lần hai.
- Gửi kèm log `database-init`, trạng thái healthcheck và request/response hoặc log xác nhận của 4 case trên cho team Workshop chạy regression.