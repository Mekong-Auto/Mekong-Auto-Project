# KỊCH BẢN DEMO SÁU NGHIỆP VỤ PHÂN HỆ SPARE PARTS (POSTGRESQL 17)

**Dự án:** Mekong Auto Project  
**Dịch vụ:** `parts-service` (`http://localhost:8085`)  
**Môi trường kiểm thử khuyến nghị:** PostgreSQL 17 test độc lập (Cổng `5434`), Web UI Adminer (`http://localhost:8080`).

---

## DEMO 1 — DANH MỤC PHỤ TÙNG & THEO DÕI TỒN KHO AN TOÀN

### 1. Điều kiện tiền đề
- Cơ sở dữ liệu đã khởi tạo schema đến migration `015`.
- Backend `parts-service` đang chạy trên cổng `8085`.

### 2. Thứ tự gọi API
1. **Tìm kiếm danh mục phân trang:**
   `GET http://localhost:8085/api/v1/parts?keyword=Lọc&status=ACTIVE&page=0&size=10`
   - *Kết quả mong đợi:* HTTP 200 OK, danh sách phụ tùng chứa chữ "Lọc", hiển thị đầy đủ `quantityOnHand`, `quantityReserved`, `quantityAvailable`.
2. **Xem cảnh báo tồn kho an toàn (Low Stock):**
   `GET http://localhost:8085/api/v1/parts/inventory/low-stock?page=0&size=10`
   - *Kết quả mong đợi:* HTTP 200 OK, các phụ tùng có `quantityAvailable <= minSafetyStock`.

### 3. Câu lệnh SQL kiểm tra trên Adminer
```sql
SELECT part_id, part_number, part_name, min_safety_stock, status 
FROM public.parts 
WHERE status = 'ACTIVE' LIMIT 10;

SELECT part_id, quantity_on_hand, quantity_reserved, 
       (quantity_on_hand - quantity_reserved) AS quantity_available, 
       warehouse_location 
FROM public.part_inventory LIMIT 10;
```

---

## DEMO 2 — NHẬP KHO THỦ CÔNG & TÍNH TOÁN GIÁ VỐN BÌNH QUÂN GIA QUYỀN

### 1. Điều kiện tiền đề
- Chọn 1 phụ tùng có sẵn (ví dụ: `partId = {{partId}}`), tồn hiện tại: 10 cái, giá vốn: 100,000 VND.

### 2. Thứ tự gọi API
1. **Tính thử trước khi nhập kho (Preview - Không thay đổi DB):**
   `POST http://localhost:8085/api/v1/parts/{{partId}}/stock-in/preview`
   ```json
   {
     "quantity": 10,
     "unitCost": 120000.00,
     "referenceNumber": "GRN-PREVIEW-01",
     "warehouseLocation": "SHELF-B1-02",
     "notes": "Kiểm tra giá vốn mới"
   }
   ```
   - *Kết quả mong đợi:* HTTP 200 OK. Giá vốn mới tính toán = `(10*100,000 + 10*120,000) / 20 = 110,000 VND`. Tồn mới dự kiến = 20.
2. **Xác nhận nhập kho chính thức (Commit DB):**
   `POST http://localhost:8085/api/v1/parts/{{partId}}/stock-in`
   - Gửi cùng nội dung trên với `referenceNumber: "GRN-ACTUAL-01"`.
   - *Kết quả mong đợi:* HTTP 200 OK.

### 3. Câu lệnh SQL kiểm tra trên Adminer
```sql
-- Kiểm tra tồn kho và giá vốn đã được cập nhật
SELECT part_id, part_number, unit_cost FROM public.parts WHERE part_id = '{{partId}}';
SELECT part_id, quantity_on_hand, quantity_reserved FROM public.part_inventory WHERE part_id = '{{partId}}';

-- Kiểm tra nhật ký giao dịch kho
SELECT * FROM public.part_stock_transactions 
WHERE reference_number = 'GRN-ACTUAL-01';
```

---

## DEMO 3 — XUẤT PHỤ TÙNG CHO LỆNH SỬA CHỮA (WORKSHOP STOCK OUTBOUND)

### 1. Điều kiện tiền đề
- Tạo một `jobCardId` mới (UUID). Kho có sẵn 10 cái bugi (`partNumber: SP-BUG-01`).

### 2. Thứ tự gọi API
1. **Xem trước khả năng giữ chỗ (Preview):**
   `POST http://localhost:8085/api/v1/parts/job-cards/{{jobCardId}}/preview`
   ```json
   {
     "quotationId": "{{quotationId}}",
     "quotationVersion": 1,
     "items": [{ "partNumber": "SP-BUG-01", "quantity": 4 }]
   }
   ```
   - *Kết quả mong đợi:* `allAvailable: true`, `shortages: []`.
2. **Khách duyệt báo giá -> Giữ chỗ All-or-Nothing:**
   `POST http://localhost:8085/api/v1/parts/job-cards/{{jobCardId}}/reserve`
   - *Kết quả mong đợi:* HTTP 200 OK, reservation status `ACTIVE`.
   - *Biến động kho:* `onHand = 10`, `reserved = 4`, `available = 6`.
3. **Kỹ thuật viên nhận hàng -> Xuất kho lắp ráp (Issue):**
   `POST http://localhost:8085/api/v1/parts/job-cards/{{jobCardId}}/issue`
   ```json
   {
     "requestId": "{{requestId}}",
     "quotationId": "{{quotationId}}",
     "performedBy": "11111111-2222-3333-4444-555555555555",
     "items": [{ "partNumber": "SP-BUG-01", "quantity": 4 }]
   }
   ```
   - *Kết quả mong đợi:* HTTP 200 OK, reservation chuyển sang `FULFILLED`.
   - *Biến động kho:* `onHand = 6` (10 - 4), `reserved = 0` (4 - 4), `available = 6`.

### 3. Câu lệnh SQL kiểm tra trên Adminer
```sql
SELECT * FROM public.part_reservations WHERE job_card_id = '{{jobCardId}}';
SELECT * FROM public.part_reservation_items WHERE reservation_id = '{{reservationId}}';
SELECT * FROM public.part_stock_transactions WHERE reference_number LIKE 'ISSUE-%';
```

---

## DEMO 4 — OEM ĐẶT HÀNG BÙ & BACKORDER AUTO-HOLD

### 1. Điều kiện tiền đề
- Phụ tùng đặc chủng tồn kho = 0. Job Card cần 5 cái.

### 2. Thứ tự gọi API
1. **Tạo đơn đặt hàng bù từ nhà máy (Backorder PO):**
   `POST http://localhost:8085/api/v1/parts/job-cards/{{jobCardId}}/backorders`
   - Đặt 8 cái (5 cái cho Job Card, 3 cái thặng dư bán lẻ).
   - *Kết quả mong đợi:* Tạo đơn PO thành công, lưu `targetJobCardId`.
2. **Kho nhận hàng từ nhà máy (Receive & Auto-Hold):**
   `POST http://localhost:8085/api/v1/parts/backorders/{{poId}}/receive`
   - *Kết quả mong đợi:*
     - `onHand = 8`
     - `reserved = 5` (Hệ thống tự động phát hiện và giữ ngay 5 cái cho Job Card!)
     - `available = 3` (Chỉ có 3 cái dư là được phép bán tự do).
     - Bảng `part_backorder_holds` tạo 1 bản ghi `status = 'HELD'`, `quantity_held = 5`.
3. **Khách hàng duyệt báo giá chính thức -> Tự động chuyển giao (Adopt):**
   `POST http://localhost:8085/api/v1/parts/job-cards/{{jobCardId}}/reserve`
   - Gửi yêu cầu giữ chỗ 5 cái cho Job Card này.
   - *Kết quả mong đợi:* Hệ thống kích hoạt Atomic Adoption. `part_backorder_holds` chuyển sang `ADOPTED`.
   - Tồn kho `reserved` vẫn là 5 (không bị cộng dồn lần 2!).
4. **Kịch bản Khách hàng hủy Job Card trước báo giá (Release Hold):**
   `POST http://localhost:8085/api/v1/parts/job-cards/{{jobCardId}}/backorder-holds/release`
   - *Kết quả mong đợi:* `part_backorder_holds` chuyển `RELEASED`. `reserved` giảm 5 về 0, `available` tăng lên 8 (hàng được trả tự do).

### 3. Câu lệnh SQL kiểm tra trên Adminer
```sql
SELECT * FROM public.part_backorder_holds WHERE job_card_id = '{{jobCardId}}';
SELECT * FROM public.part_backorder_hold_allocations WHERE hold_id = '{{holdId}}';
```

---

## DEMO 5 — QUẢN LÝ MÃ PHỤ TÙNG THAY THẾ (PART SUBSTITUTES)

### 1. Điều kiện tiền đề
- Có 2 phụ tùng: `Part A` (mã gốc) và `Part B` (mã thay thế tương đương).

### 2. Thứ tự gọi API
1. **Thiết lập quan hệ thay thế hai chiều:**
   `POST http://localhost:8085/api/v1/parts/{{partIdA}}/substitutes`
   ```json
   {
     "substitutePartId": "{{partIdB}}",
     "bidirectional": true,
     "notes": "Có thể thay thế lẫn nhau cho xe đời 2022-2025"
   }
   ```
   - *Kết quả mong đợi:* HTTP 201 Created. Cả 2 chiều (A $\rightarrow$ B và B $\rightarrow$ A) đều được lưu.
2. **Tra cứu danh sách thay thế theo mã SKU:**
   `GET http://localhost:8085/api/v1/parts/code/{{partNumberA}}/substitutes`
   - *Kết quả mong đợi:* Danh sách trả về chứa `Part B` kèm số lượng tồn khả dụng thực tế của `Part B`.
3. **Xóa quan hệ thay thế:**
   `DELETE http://localhost:8085/api/v1/parts/{{partIdA}}/substitutes/{{partIdB}}?bidirectional=true`
   - *Kết quả mong đợi:* HTTP 200 OK. Cả hai chiều đều bị xóa.

### 3. Câu lệnh SQL kiểm tra trên Adminer
```sql
SELECT * FROM public.part_substitutes 
WHERE part_id = '{{partIdA}}' OR substitute_part_id = '{{partIdA}}';
```

---

## DEMO 6 — BÁN PHỤ TÙNG TẠI QUẦY (POS COUNTER SALES) & CHỐNG TRANH CHẤP TỒN

### 1. Điều kiện tiền đề
- Kho đang có phụ tùng: `onHand = 8`, `reserved = 5` (đang giữ cho Job Card), `available = 3`.

### 2. Thứ tự gọi API
1. **Khách lẻ đến quầy đòi mua 4 cái -> Preview & Thử bán (Chứng minh không cướp hàng đang giữ):**
   `POST http://localhost:8085/api/v1/parts/counter-sales`
   - Yêu cầu mua số lượng: 4.
   - *Kết quả mong đợi:* **BỊ CHẶN VỚI LỖI HTTP 409 CONFLICT** (`Phụ tùng không đủ tồn khả dụng (Yêu cầu: 4, Khả dụng: 3)`). Hàng giữ cho Job Card được bảo vệ an toàn 100%!
2. **Khách lẻ đổi ý mua 3 cái (vừa đúng lượng khả dụng tự do):**
   `POST http://localhost:8085/api/v1/parts/counter-sales`
   - Yêu cầu mua số lượng: 3.
   - *Kết quả mong đợi:* HTTP 201 Created. Sinh mã phiếu bán `POS-XXXXXXXXXXXXXXXXX`.
   - *Biến động kho:* `onHand = 5` (8 - 3), `reserved = 5` (vẫn nguyên vẹn cho Job Card), `available = 0`.
3. **Thử nghiệm Idempotency & Replay / Conflict [PENDING MERGE — PR #56]:**
   - **Bước 3.1 (Tạo ban đầu):** Gọi `POST /api/v1/parts/counter-sales` với `requestId: "pos-req-demo-001"`, số lượng: 3 cái.
     * *Kết quả:* HTTP **201 Created**. Trả về `CounterSaleResponseDTO` chứa `requestId: "pos-req-demo-001"`, mã phiếu `POS-XXXXXXXX`.
   - **Bước 3.2 (Replay an toàn):** Giả lập mạng bị lag / timeout, gửi lại y hệt request trên (cùng `requestId: "pos-req-demo-001"` và cùng payload).
     * *Kết quả mong đợi:* HTTP **201 Created** (do endpoint cấu hình `HttpStatus.CREATED`). Hệ thống trả về đúng phiếu bán cũ mà **không trừ kho thêm một lần nào nữa** (OnHand vẫn là 5, Available vẫn là 0).
   - **Bước 3.3 (Phát hiện Xung đột Payload):** Gửi lại với cùng `requestId: "pos-req-demo-001"` nhưng đổi số lượng sang 2 cái hoặc đổi món khác.
     * *Kết quả mong đợi:* **BỊ CHẶN VỚI LỖI HTTP 409 CONFLICT** (`Mã requestId 'pos-req-demo-001' đã được sử dụng cho một giao dịch khác`). Toàn vẹn dữ liệu được bảo vệ 100%!
   - *Lưu ý về dữ liệu lịch sử:* Cơ chế Replay chỉ áp dụng cho các giao dịch mới sau Migration 016 có lưu `request_id` và `payload_hash`. Các giao dịch trước Migration 016 không hỗ trợ replay qua `requestId`.

### 3. Câu lệnh SQL kiểm tra trên Adminer / PostgreSQL
```sql
-- Kiểm tra hóa đơn bán lẻ, mã requestId và SHA-256 payload_hash
SELECT sale_id, sale_number, request_id, payload_hash, total_amount, created_at 
FROM public.part_counter_sales 
ORDER BY created_at DESC LIMIT 5;

-- Kiểm tra chi tiết các món phụ tùng xuất bán
SELECT item_id, sale_id, part_id, quantity, unit_price, total_price 
FROM public.part_counter_sale_items 
WHERE sale_id = '{{saleId}}';

-- Kiểm tra nhật ký giao dịch xuất kho bán lẻ
SELECT transaction_id, part_id, transaction_type, quantity_changed, unit_cost, balance_quantity, reference_number 
FROM public.part_stock_transactions 
WHERE transaction_type = 'OUTBOUND_POS' 
ORDER BY created_at DESC LIMIT 5;
```
