# Phân Hệ Spare Parts Service - Mekong Auto 3S

Dịch vụ Backend quản lý Phụ tùng, Kho linh kiện, Bán lẻ POS và Cấp phát xưởng dịch vụ.

---

## Feature 1: Kết nối PostgreSQL thật cho Spare Parts Backend

### 1. Mục tiêu và kết quả
- Kết nối thành công tới cơ sở dữ liệu thật `mekong_parts` trên PostgreSQL 17 (chạy qua Docker Compose).
- Xác minh toàn bộ 9 bảng của phân hệ phụ tùng đã sẵn sàng và ban đầu có đúng **0 bản ghi** (hoàn toàn không có dữ liệu giả / mock data / seed data):
  1. `parts`
  2. `part_inventory`
  3. `part_stock_transactions` (bảng lưu vết lịch sử giao dịch kho)
  4. `job_card_parts`
  5. `parts_purchase_orders`
  6. `parts_po_items`
  7. `part_substitutes`
  8. `part_counter_sales`
  9. `part_counter_sale_items`

### 2. Cấu hình Spring Boot (`application.yml`)
- Cổng dịch vụ: `8085`
- Kết nối cơ sở dữ liệu qua biến môi trường (không hardcode mật khẩu):
  - `SPRING_DATASOURCE_URL`: `jdbc:postgresql://${DB_HOST:localhost}:${DB_PORT:5432}/${DB_NAME:mekong_parts}`
  - `SPRING_DATASOURCE_USERNAME`: `${DB_USER:postgres}`
  - `SPRING_DATASOURCE_PASSWORD`: `${DB_PASSWORD}`
  - `OEM_MOCK_URL`: `${OEM_MOCK_URL:http://localhost:3001}` (Cổng Hãng giả lập Mockoon)
- Cấu hình Hibernate: `ddl-auto: validate` đảm bảo an toàn tuyệt đối, không tự ý can thiệp hoặc thay đổi schema cơ sở dữ liệu.

### 3. Cấu trúc mã nguồn khởi tạo
- `com.mekong.parts.PartsServiceApplication`: Entrypoint ứng dụng Spring Boot 3 / Java 21.
- `com.mekong.parts.common.response.ApiResponse<T>`: Chuẩn hóa envelope JSON phản hồi RESTful.
- `com.mekong.parts.common.exception.GlobalExceptionHandler`: Bắt lỗi tập trung và trả mã HTTP thích hợp (400, 404, 500).
- `com.mekong.parts.config.CorsConfig`: Cấu hình CORS chặt chẽ, chỉ cho phép các origin phát triển nội bộ (`localhost:3000`, `localhost:5173`, `localhost:5174`).
- `com.mekong.parts.controller.DatabaseHealthController`: Endpoint xác nhận kết nối cơ sở dữ liệu thật `GET /api/v1/parts/health`.

---

## Feature 2: Parts Catalog - Danh mục Phụ tùng & Tồn kho

### 1. Dữ liệu Danh mục Phụ tùng (`mekong_parts_6000sp.sql`)
- Phân hệ đã tích hợp thành công 6.000 mã phụ tùng Toyota/Lexus chuẩn và 6.000 bản ghi tồn kho tương ứng từ `backend/parts-service/src/main/resources/data/mekong_parts_6000sp.sql`.
- Đã đồng bộ Sequence khóa chính của bảng `part_inventory` (`inventory_id`) lên giá trị `18000`.

### 2. Mô hình Thực thể JPA (Entity Layer)
Ánh xạ chuẩn xác với schema PostgreSQL với `ddl-auto: validate`:
- **`com.mekong.parts.entity.Part`** (ánh xạ bảng `public.parts`):
  - `partId` (`UUID`): Khóa chính, tự sinh qua `gen_random_uuid()`.
  - `partNumber` (`String`, 64 ký tự, Unique): Mã định danh phụ tùng (ví dụ: `PT-000001`).
  - `partName` (`String`, 128 ký tự): Tên phụ tùng và dòng xe tương thích.
  - `unit` (`String`, 16 ký tự): Đơn vị tính (Bộ, Cái, Cặp, Bình, Can, Sợi, ...).
  - `unitCost` (`BigDecimal(15,2)`): Giá vốn nhập kho (Check `unit_cost >= 0`).
  - `retailPrice` (`BigDecimal(15,2)`): Giá niêm yết bán lẻ (Check `retail_price >= unit_cost`).
  - `warrantyMonths` (`Short`): Thời hạn bảo hành tính theo tháng (kiểu `smallint` / `int2` trong PostgreSQL).
  - `minSafetyStock` (`Integer`): Định mức tồn kho an toàn tối thiểu.
- **`com.mekong.parts.entity.PartInventory`** (ánh xạ bảng `public.part_inventory`):
  - `inventoryId` (`Integer`): Khóa chính tự sinh Identity.
  - `partId` (`UUID`, Unique): UUID phụ tùng tương ứng.
  - `warehouseLocation` (`String`, 64 ký tự): Vị trí lưu kho (kệ, dãy, ngăn).
  - `quantityOnHand` (`Integer`): Số lượng phụ tùng thực tế có trong kho.
  - `quantityReserved` (`Integer`): Số lượng phụ tùng đang bị giữ chỗ cho đơn dịch vụ / đơn bán lẻ.
  - `quantityAvailable` (`Integer`): Cột `STORED GENERATED` trong PostgreSQL (`quantity_on_hand - quantity_reserved`). Được cấu hình `insertable = false, updatable = false` để Hibernate không can thiệp ghi đè.

### 3. Tầng Truy xuất Dữ liệu (Repository Layer)
- **`com.mekong.parts.repository.PartRepository`**:
  - `findByPartNumber(String partNumber)`: Tìm kiếm chính xác phụ tùng theo mã định danh duy nhất.
  - `existsByPartNumber(String partNumber)`: Kiểm tra mã phụ tùng đã tồn tại hay chưa.
  - `findByPartNameContainingIgnoreCase(...)`: Tìm kiếm phụ tùng theo tên hỗ trợ phân trang `Pageable`.
  - `findByPartNumberContainingIgnoreCase(...)`: Tìm kiếm phụ tùng theo mã hỗ trợ phân trang `Pageable`.
  - `searchByKeyword(String keyword, Pageable pageable)`: Tìm kiếm linh hoạt xuất hiện trong mã HOẶC tên phụ tùng.
- **`com.mekong.parts.repository.PartInventoryRepository`**:
  - `findByPartId(UUID partId)`: Tra cứu số lượng tồn kho và vị trí lưu kho theo UUID phụ tùng.
  - `existsByPartId(UUID partId)`: Kiểm tra phụ tùng đã có bản ghi kho hàng chưa.
  - `findByWarehouseLocation(String warehouseLocation)`: Danh sách phụ tùng theo vị trí kho.
  - `findByPartIdIn(Collection<UUID> partIds)`: Batch lookup danh sách tồn kho theo tập UUID trang hiện tại, triệt tiêu N+1 query.

### 4. Tầng Đối tượng Truyền tải Dữ liệu (DTO Layer)
- **`com.mekong.parts.dto.StockStatus`**: Enum thể hiện trạng thái tồn kho chuẩn hóa:
  - `IN_STOCK`: Còn hàng sẵn sàng (`quantityAvailable > minSafetyStock`).
  - `LOW_STOCK`: Sắp hết hàng, chạm hoặc dưới mức tối thiểu (`0 < quantityAvailable <= minSafetyStock`).
  - `OUT_OF_STOCK`: Hết hàng (`quantityAvailable <= 0`).
  - `NO_INVENTORY_RECORD`: Chưa có dữ liệu kho (xử lý an toàn, không sinh mock data).
- **`com.mekong.parts.dto.PartSummaryDTO`**: Dữ liệu tóm tắt phục vụ bảng danh mục (Catalog Table View).
- **`com.mekong.parts.dto.PartDetailDTO`**: Dữ liệu đầy đủ kèm giá vốn, bảo hành và vị trí lưu kho.
- **`com.mekong.parts.dto.PageResponse<T>`**: Đối tượng chuẩn hóa bọc dữ liệu phân trang (`content`, `page`, `size`, `totalElements`, `totalPages`, `first`, `last`).

### 5. Tầng Nghiệp vụ (Service Layer - `PartCatalogService`)
- Triển khai tại `com.mekong.parts.service.impl.PartCatalogServiceImpl`:
  - **Phân trang & Tìm kiếm:** Phân trang trực tiếp tại database (LIMIT/OFFSET), không bao giờ load 6.000 bản ghi lên RAM.
  - **Chống N+1 Query:** Thu thập danh sách `partId` của trang kết quả (ví dụ 20 ID), thực hiện đúng 1 truy vấn `findByPartIdIn` nạp thông tin kho vào Map để ánh xạ O(1). Tổng số query cho mỗi request luôn cố định là **2**.
  - **Sắp xếp ổn định (Deterministic Sort):** Tự động bổ sung `partNumber ASC` khi phân trang để tránh hiện tượng trùng lặp/bỏ sót dòng giữa các trang trên PostgreSQL.
  - **Validation chặt chẽ:** Kiểm tra `page >= 0`, `0 < size <= 100`, kiểm tra chuỗi tìm kiếm rỗng/khoảng trắng.
  - **Tra cứu chi tiết:** `getPartDetailById` và `getPartDetailByPartNumber` kèm ném ngoại lệ `ResourceNotFoundException` (HTTP 404).

---

## Tài Liệu REST API Danh Mục Phụ Tùng (Parts Catalog API Contract)

Áp dụng cho Frontend (Staff Portal) tích hợp vào phân hệ Spare Parts:

### 1. `GET /api/v1/parts` — Danh sách phụ tùng phân trang & tìm kiếm

* **Mục đích:** Hiển thị danh mục phụ tùng xe dạng bảng kèm thông tin tồn kho và trạng thái.
* **Query Parameters:**
  | Tên tham số | Kiểu dữ liệu | Bắt buộc | Mặc định | Giới hạn / Mô tả |
  | :--- | :--- | :---: | :---: | :--- |
  | `keyword` | `String` | Không | `null` | Từ khóa tìm kiếm theo mã (`partNumber`) hoặc tên (`partName`). |
  | `page` | `Integer` | Không | `0` | Số thứ tự trang (bắt đầu từ `0`). Không được < 0. |
  | `size` | `Integer` | Không | `20` | Số bản ghi mỗi trang. Giới hạn `1 <= size <= 100`. |
  | `sort` | `String` | Không | `partNumber,asc` | Sắp xếp: `<tên_cột>,<asc\|desc>`. Các cột hỗ trợ: `partNumber`, `partName`, `retailPrice`, `unitCost`, `warrantyMonths`, `minSafetyStock`, `unit`, `partId`. |

* **Ví dụ Request:**
  ```http
  GET /api/v1/parts?keyword=Corolla&page=0&size=20&sort=retailPrice,desc
  ```

* **Ví dụ Response (HTTP 200 OK):**
  ```json
  {
    "success": true,
    "message": "Lấy danh mục phụ tùng thành công",
    "data": {
      "content": [
        {
          "partId": "757ace36-a22f-48e9-bcfd-dc42b092e9c8",
          "partNumber": "PT-000001",
          "partName": "[Corolla Cross] Bộ má phanh trước chính hãng - Akebono",
          "unit": "Bộ",
          "retailPrice": 1850000.0,
          "quantityOnHand": 28,
          "quantityReserved": 0,
          "quantityAvailable": 28,
          "minSafetyStock": 10,
          "stockStatus": "IN_STOCK"
        }
      ],
      "page": 0,
      "size": 20,
      "totalElements": 6000,
      "totalPages": 300,
      "first": true,
      "last": false
    },
    "timestamp": "2026-11-11T07:46:14.07696"
  }
  ```

---

### 2. `GET /api/v1/parts/{id}` — Chi tiết phụ tùng theo UUID

* **Mục đích:** Xem đầy đủ thông số kỹ thuật, giá vốn, bảo hành và vị trí lưu kho khi click vào từng phụ tùng.
* **Path Variable:** `id` (`UUID`) — Ví dụ: `757ace36-a22f-48e9-bcfd-dc42b092e9c8`.
* **Ví dụ Request:**
  ```http
  GET /api/v1/parts/757ace36-a22f-48e9-bcfd-dc42b092e9c8
  ```
* **Ví dụ Response (HTTP 200 OK):**
  ```json
  {
    "success": true,
    "message": "Lấy chi tiết phụ tùng thành công",
    "data": {
      "partId": "757ace36-a22f-48e9-bcfd-dc42b092e9c8",
      "partNumber": "PT-000001",
      "partName": "[Corolla Cross] Bộ má phanh trước chính hãng - Akebono",
      "unit": "Bộ",
      "unitCost": 1350000.0,
      "retailPrice": 1850000.0,
      "warrantyMonths": 12,
      "warehouseLocation": "KHO-D-50-K4",
      "quantityOnHand": 28,
      "quantityReserved": 0,
      "quantityAvailable": 28,
      "minSafetyStock": 10,
      "stockStatus": "IN_STOCK"
    },
    "timestamp": "2026-11-11T07:46:22.823136"
  }
  ```

---

### 3. `GET /api/v1/parts/code/{partNumber}` — Tra cứu chi tiết theo mã phụ tùng

* **Mục đích:** Tra cứu nhanh khi quét mã barcode hoặc nhập SKU trên quầy POS.
* **Path Variable:** `partNumber` (`String`) — Ví dụ: `PT-000001`.
* **Ví dụ Request:**
  ```http
  GET /api/v1/parts/code/PT-000001
  ```
* **Response:** Cấu trúc tương tự endpoint chi tiết theo UUID (HTTP 200 OK).

---

### 4. `GET /api/v1/parts/inventory` — Tra cứu tồn kho phụ tùng đa tiêu chí (Inventory View)

* **Mục đích:** Cung cấp cho Thủ kho và Quản lý Kho góc nhìn vận hành thực tế: theo dõi tồn vật lý (`quantityOnHand`), số đang giữ chỗ (`quantityReserved`), số khả dụng (`quantityAvailable`), vị trí kệ lưu kho (`warehouseLocation`) và trạng thái tồn kho chuẩn hóa (`stockStatus`).
* **Query Parameters:**
  | Tên tham số | Kiểu dữ liệu | Bắt buộc | Mặc định | Mô tả |
  | :--- | :---: | :---: | :---: | :--- |
  | `status` | `String` | Không | `null` | Lọc theo trạng thái: `IN_STOCK`, `LOW_STOCK`, `OUT_OF_STOCK`. |
  | `location` | `String` | Không | `null` | Lọc theo vị trí kệ kho (tìm gần đúng, ví dụ: `KHO-A`, `KHO-B-44`). |
  | `keyword` | `String` | Không | `null` | Tìm kiếm theo mã phụ tùng hoặc tên phụ tùng. |
  | `page` | `Integer` | Không | `0` | Số trang (bắt đầu từ 0). |
  | `size` | `Integer` | Không | `20` | Kích thước trang (tối đa 100). |
  | `sort` | `String` | Không | `partNumber,asc` | Sắp xếp: `<cột>,<asc\|desc>`. Hỗ trợ: `partNumber`, `partName`, `warehouseLocation`, `quantityOnHand`, `quantityReserved`, `quantityAvailable`, `retailPrice`, `minSafetyStock`. |

* **Ví dụ Request:**
  ```http
  GET /api/v1/parts/inventory?status=LOW_STOCK&location=KHO-A&page=0&size=20&sort=quantityAvailable,asc
  ```

* **Ví dụ Response (HTTP 200 OK):**
  ```json
  {
    "success": true,
    "message": "Tra cứu tồn kho thành công",
    "data": {
      "content": [
        {
          "partId": "0c936a71-1f22-4893-9902-f6c038fda46e",
          "partNumber": "PT-004377",
          "partName": "[Corolla Cross] Bóng đèn pha Halogen tăng sáng 150% - Denso",
          "unit": "Cái",
          "retailPrice": 420000.0,
          "warehouseLocation": "KHO-A-17-K4",
          "quantityOnHand": 13,
          "quantityReserved": 4,
          "quantityAvailable": 9,
          "minSafetyStock": 10,
          "stockStatus": "LOW_STOCK"
        }
      ],
      "page": 0,
      "size": 20,
      "totalElements": 188,
      "totalPages": 10,
      "first": true,
      "last": false
    },
    "timestamp": "2026-11-13T00:05:00.000"
  }
  ```

---

### 5. `GET /api/v1/parts/inventory/low-stock` — Báo cáo Cảnh báo thiếu hụt linh kiện / Sắp hết hàng

* **Mục đích:** Endpoint chuyên biệt cho Dashboard Thủ kho và Bộ phận Mua hàng (Procurement), tự động lọc các phụ tùng có `quantityAvailable <= minSafetyStock` để kịp thời lập kế hoạch đặt hàng OEM hoặc nhập thêm phụ tùng.
* **Query Parameters:** `location`, `keyword`, `page`, `size`, `sort` (mặc định ưu tiên hàng còn ít nhất lên trước: `quantityAvailable,asc`).
* **Ví dụ Request:**
  ```http
  GET /api/v1/parts/inventory/low-stock?page=0&size=50
  ```
* **Response:** Cấu trúc tương tự `GET /api/v1/parts/inventory` (HTTP 200 OK).

---

### 6. `POST /api/v1/parts/{id}/stock-in/preview` — Tính trước kết quả nhập kho (Stock Inbound Preview)

* **Mục đích:** Giúp nhân viên kho kiểm tra trước số lượng tồn mới và giá vốn bình quân gia quyền dự kiến trước khi bấm xác nhận nhập kho thật, **hoàn toàn không ghi hay thay đổi dữ liệu** trong cơ sở dữ liệu.
* **Path Variable:** `id` (UUID phụ tùng).
* **Request Headers:** `Content-Type: application/json`
* **Request Body (`StockInboundRequestDTO`):**
  ```json
  {
    "quantity": 50,
    "unitCost": 1850000.00,
    "warehouseLocation": "KHO-A-01-01",
    "referenceNumber": "PNK-2026-0001",
    "notes": "Nhập kho đợt 1 từ Toyota Motor VN",
    "performedBy": "11111111-1111-1111-1111-111111111111"
  }
  ```
  *Lưu ý: `referenceNumber`, `notes` và `performedBy` là tùy chọn.*
* **Response Body (`ApiResponse<StockInboundResponseDTO>` - HTTP 200 OK):**
  ```json
  {
    "success": true,
    "message": "Tính trước nhập kho thành công (chưa cập nhật dữ liệu)",
    "data": {
      "transactionId": null,
      "partId": "0c936a71-1f22-4893-9902-f6c038fda46e",
      "partNumber": "PT-004377",
      "partName": "[Corolla Cross] Bóng đèn pha Halogen tăng sáng 150% - Denso",
      "quantityBefore": 13,
      "quantityInbound": 50,
      "quantityAfter": 63,
      "quantityAvailable": 59,
      "unitCostBefore": 250000.00,
      "unitCostInbound": 260000.00,
      "unitCostAfter": 257936.51,
      "warehouseLocation": "KHO-A-01-01",
      "referenceNumber": "PNK-2026-0001",
      "notes": "Nhập kho đợt 1",
      "performedBy": "11111111-1111-1111-1111-111111111111"
    },
    "timestamp": "2026-11-14T06:00:00.000"
  }
  ```

---

### 7. `POST /api/v1/parts/{id}/stock-in` — Thực hiện nhập kho phụ tùng & Lưu vết lịch sử (Stock Inbound Execution)

* **Mục đích:** Thực hiện nhập kho phụ tùng chính thức với tính toàn vẹn dữ liệu cao nhất:
  - Khóa bi quan `PESSIMISTIC_WRITE` (`FOR NO KEY UPDATE`) theo thứ tự nhất quán `Part -> PartInventory` chống race condition và deadlock.
  - Tăng số lượng thực tế trong kho `quantity_on_hand` (kéo theo cột tự sinh `quantity_available` tự cập nhật).
  - Cập nhật vị trí kho `warehouse_location` nếu có truyền trong request.
  - Tính toán và cập nhật giá vốn bình quân gia quyền `unit_cost` vào bảng `parts` (kiểm tra chặt chẽ điều kiện `unit_cost <= retail_price`).
  - Kiểm tra chống nhập trùng lặp theo `reference_number` cho cùng phụ tùng.
  - Ghi nhận bản ghi lịch sử giao dịch nguyên tử vào bảng `part_stock_transactions`.
  - Toàn bộ thao tác chạy trong một giao dịch duy nhất (`@Transactional`), tự động rollback nếu xảy ra bất kỳ lỗi nào.
* **Path Variable:** `id` (UUID phụ tùng).
* **Request Headers:** `Content-Type: application/json`
* **Request Body (`StockInboundRequestDTO`):**
  ```json
  {
    "quantity": 50,
    "unitCost": 260000.00,
    "warehouseLocation": "KHO-A-01-01",
    "referenceNumber": "PNK-2026-0001",
    "notes": "Nhập bổ sung linh kiện quý 4/2026",
    "performedBy": "11111111-1111-1111-1111-111111111111"
  }
  ```
* **Response Body (`ApiResponse<StockInboundResponseDTO>` - HTTP 200 OK):**
  ```json
  {
    "success": true,
    "message": "Nhập kho phụ tùng thành công",
    "data": {
      "transactionId": "550e8400-e29b-41d4-a716-446655440000",
      "partId": "0c936a71-1f22-4893-9902-f6c038fda46e",
      "partNumber": "PT-004377",
      "partName": "[Corolla Cross] Bóng đèn pha Halogen tăng sáng 150% - Denso",
      "quantityBefore": 13,
      "quantityInbound": 50,
      "quantityAfter": 63,
      "quantityAvailable": 59,
      "unitCostBefore": 250000.00,
      "unitCostInbound": 260000.00,
      "unitCostAfter": 257936.51,
      "warehouseLocation": "KHO-A-01-01",
      "referenceNumber": "PNK-2026-0001",
      "notes": "Nhập bổ sung linh kiện quý 4/2026",
      "performedBy": "11111111-1111-1111-1111-111111111111"
    },
    "timestamp": "2026-11-14T06:00:00.000"
  }
  ```

---

### 8. Quy ước Mã Lỗi HTTP (Error Handling Contract)

Mọi phản hồi lỗi đều tuân thủ envelope `ApiResponse<Void>`:
```json
{
  "success": false,
  "message": "Chi tiết thông điệp lỗi",
  "data": null,
  "timestamp": "2026-11-11T..."
}
```

* **HTTP 400 Bad Request:**
  * Kích thước trang `size > 100` hoặc `<= 0`.
  * Chỉ số trang `page < 0`.
  * Trường sắp xếp `sort` không thuộc danh sách hỗ trợ (ví dụ: `?sort=fakeColumn,asc`).
  * Chiều sắp xếp khác `asc` hoặc `desc`.
  * Định dạng UUID sai cú pháp (ví dụ: `GET /api/v1/parts/invalid-uuid`).
  * Số lượng nhập kho `quantity <= 0` hoặc null (`@Min(1)`).
  * Đơn giá nhập kho `unitCost < 0` hoặc null (`@DecimalMin("0.0")`).
  * Vị trí kho `warehouseLocation` vượt quá 64 ký tự.
  * Số chứng từ `referenceNumber` vượt quá 64 ký tự hoặc đã tồn tại giao dịch nhập trùng lặp (`PNK đã tồn tại`).
  * Ghi chú `notes` vượt quá 255 ký tự.
  * Giá vốn bình quân sau khi tính vượt quá giá niêm yết bán lẻ (vi phạm ràng buộc `CK_parts_retail_price`).
* **HTTP 404 Not Found:**
  * Không tìm thấy phụ tùng theo `id` hoặc `partNumber` tương ứng.
* **HTTP 500 Internal Server Error:**
  * Lỗi máy chủ không mong muốn.

---

## Chiến lược Phân tách Kiểm thử & CI (Testing & CI Strategy)
Dịch vụ áp dụng chuẩn Maven Lifecycle để phân tách rõ ràng giữa Unit Test và Integration Test:
- **Unit Tests (`*Test.java`):** Chạy thông qua `maven-surefire-plugin` ở pha `test`. Không phụ thuộc vào database bên ngoài, giúp CI chung của dự án (`.github/workflows/backend-ci.yml`) luôn PASS.
  - `com.mekong.parts.common.response.ApiResponseUnitTest`: 2 tests.
  - `com.mekong.parts.service.PartCatalogServiceUnitTest`: 10 tests kiểm thử logic service, validation, tính toán trạng thái tồn kho bằng Mockito.
  - `com.mekong.parts.controller.PartCatalogControllerUnitTest`: 10 tests kiểm thử controller, route, status code HTTP (200, 400, 404), serialization JSON bằng MockMvc độc lập.
  - `com.mekong.parts.dto.StockInboundRequestDTOValidationTest`: 11 tests kiểm thử Bean Validation (null, âm, chuỗi quá dài cho quantity, unitCost, warehouseLocation, referenceNumber, notes) và mapping DTO nhập kho.
  - `com.mekong.parts.service.StockCostCalculatorUnitTest`: 10 tests kiểm thử công thức giá vốn bình quân gia quyền pure function, làm tròn nửa lên, ràng buộc CHECK constraint và tràn số nguyên.
  - `com.mekong.parts.service.StockInboundServiceUnitTest`: 9 tests kiểm thử tính thử preview, nhập kho thật, cơ chế khóa bi quan Part -> PartInventory, kiểm tra chống trùng referenceNumber, và rollback khi vi phạm ràng buộc giá.
  - `com.mekong.parts.controller.StockInboundControllerUnitTest`: 7 tests kiểm thử REST endpoints nhập kho (`/api/v1/parts/{id}/stock-in` và `/preview`) qua MockMvc độc lập, kiểm thử HTTP 200, 400, 404 và trùng mã chứng từ.
  - `com.mekong.parts.service.PartInventoryServiceUnitTest`: 9 tests kiểm thử logic nghiệp vụ tra cứu tồn kho, lọc theo status, location, cảnh báo low-stock và validation phân trang/sắp xếp.
  - `com.mekong.parts.controller.PartInventoryControllerUnitTest`: 6 tests kiểm thử REST endpoints tồn kho (`/api/v1/parts/inventory` và `/api/v1/parts/inventory/low-stock`) qua MockMvc độc lập.
  - **Tổng cộng: 74 Unit Tests.**
- **Integration Tests (`*IT.java`):** Chạy thông qua `maven-failsafe-plugin` ở pha `integration-test` / `verify`. Kết nối trực tiếp vào PostgreSQL 17 thật:
  - `com.mekong.parts.PartsDatabaseIntegrationIT`: Xác minh kết nối cơ sở dữ liệu thật, kiểm tra đủ các bảng phân hệ phụ tùng bao gồm `part_stock_transactions` (2 tests).
  - `com.mekong.parts.repository.PartsCatalogRepositoryIT`: Xác thực toàn diện mapping JPA Entity với PostgreSQL thật, thực hiện thao tác lưu và truy vấn trong các `@Transactional` test biệt lập (tự động rollback), hoàn toàn độc lập với dữ liệu sẵn có, không phụ thuộc cứng mã PT-000001 (5 tests).
  - `com.mekong.parts.controller.PartCatalogControllerIT`: Kiểm thử tích hợp toàn diện REST API qua mạng MockMvc trên database PostgreSQL thật, kiểm thử phân trang thật, tìm kiếm thật và các mã lỗi 400/404 (7 tests).
  - `com.mekong.parts.repository.StockInboundRepositoryLockIT`: Kiểm thử cơ chế khóa bi quan `PESSIMISTIC_WRITE` trên PostgreSQL 17 thật cho `PartRepository` và `PartInventoryRepository`, đồng thời kiểm thử lưu vết giao dịch `part_stock_transactions` (6 tests).
  - `com.mekong.parts.repository.PartInventoryIT`: Kiểm thử tra cứu tồn kho, lọc theo `LOW_STOCK`, `IN_STOCK`, `OUT_OF_STOCK`, tìm kiếm theo vị trí kho `KHO-A`, từ khóa `Camry`, cảnh báo sắp hết hàng và sắp xếp trên database thật qua các fixture giao dịch biệt lập (`@Transactional`), độc lập dữ liệu seed (7 tests).
  - `com.mekong.parts.service.StockInboundIT`: Kiểm thử tích hợp toàn diện Stock Inbound trên PostgreSQL 17 thật: nhập kho thành công, bản ghi lịch sử, chống nhập trùng mã chứng từ, đa phụ tùng chung chứng từ, rollback khi vi phạm ràng buộc, chạy đồng thời chống race condition (5 threads), và tính năng preview không thay đổi database (6 tests).
  - **Tổng cộng: 33 Integration Tests.**
- **Dedicated CI Workflow (`.github/workflows/parts-ci.yml`):**
  - Khởi tạo service container `postgres:17-alpine` với mật khẩu riêng biệt cho CI (`parts_ci_secure_2026`).
  - Tự động nạp schema 9 bảng từ các file SQL chuẩn của dự án (`00_create_databases.sql`, `05_parts.sql`, `migrations/005_parts.sql`, `migrations/007_parts_stock_transactions.sql`).
  - Thực thi lệnh `mvn clean verify -pl parts-service -am` để kiểm thử toàn diện (**107 tests PASS 100%**).

---

## Hướng Dẫn Cài Đặt, Chạy và Kiểm Thử Backend Dành Cho QA (Quickstart for QA)

Tài liệu hướng dẫn từng bước dành cho Kỹ sư Kiểm thử phần mềm (QA) clone mã nguồn về máy mới và triển khai dịch vụ Spare Parts Backend từ đầu.

> [!NOTE]
> Địa chỉ `localhost` chỉ có thể truy cập được các dịch vụ đang chạy trên cùng một máy nội bộ. Nếu chạy database trên Docker hoặc máy ảo, đảm bảo port 5432 và 8085 được ánh xạ trực tiếp ra máy host.

### Bước 1: Yêu cầu môi trường (Prerequisites)
Đảm bảo máy kiểm thử đã cài đặt các công cụ sau:
- **Git** (khuyến nghị >= 2.30): `git --version`
- **JDK 21** (Temurin / OpenJDK 21): `java -version`
- **Apache Maven** (khuyến nghị >= 3.9): `mvn -version`
- **Docker & Docker Compose** (Docker Desktop đang chạy): `docker compose version`

### Bước 2: Clone repository và checkout đúng branch
Mở terminal và di chuyển vào thư mục làm việc:
```bash
git clone <REPOSITORY_URL>
cd Mekong-Auto-Project
git checkout feature/parts-stock-inbound
git status
```
*Xác nhận bạn đang ở đúng nhánh `feature/parts-stock-inbound` và working tree sạch sẽ.*

> [!NOTE]
> Nhánh `feature/parts-backend` (commit `e28a695`) là mốc hoàn thành Parts Catalog đã được QA nghiệm thu trước đó. Nhánh `feature/parts-stock-inbound` được tách từ mốc này để phát triển tiếp 2 API Tra cứu Tồn kho (`/inventory` và `/inventory/low-stock`) cùng cấu trúc nghiệp vụ Nhập kho an toàn.

### Bước 3: Khởi động PostgreSQL 17 bằng Docker Compose
Dự án đã định nghĩa sẵn cấu hình PostgreSQL 17 và service khởi tạo schema trong `devops/docker/docker-compose.yml`. Khởi động bằng lệnh:
```bash
docker compose -f devops/docker/docker-compose.yml up -d postgres database-init
```
- Container `mekong-postgres-17` sẽ mở cổng `5432:5432`.
- Container `database-init` sẽ tự động chờ PostgreSQL sẵn sàng và thực thi khởi tạo database.

### Bước 4: Khởi tạo database mekong_parts và schema 9 bảng
- **Nếu đã chạy `database-init` ở Bước 3:** Service này tự động tạo database `mekong_parts` và chạy các file SQL schema.
- **Nếu muốn khởi tạo thủ công bằng lệnh `psql` (hoặc cập nhật database đã có):**
  ```bash
  psql -h localhost -p 5432 -U postgres -d postgres -c "CREATE DATABASE mekong_parts;"
  psql -h localhost -p 5432 -U postgres -d mekong_parts -f "Data Mekong-Auto/postgresql/00_create_databases.sql"
  psql -h localhost -p 5432 -U postgres -d mekong_parts -f "Data Mekong-Auto/postgresql/05_parts.sql"
  psql -h localhost -p 5432 -U postgres -d mekong_parts -f "Data Mekong-Auto/postgresql/migrations/005_parts.sql"
  psql -h localhost -p 5432 -U postgres -d mekong_parts -f "Data Mekong-Auto/postgresql/migrations/007_parts_stock_transactions.sql"
  ```
  *(Lưu ý: Nếu database của bạn đã có sẵn 8 bảng từ các đợt QA trước, bạn chỉ cần thực thi thêm file `007_parts_stock_transactions.sql` để bổ sung bảng lưu vết lịch sử giao dịch).*
  *(Khi được hỏi mật khẩu, nhập mật khẩu database đã cấu hình trong môi trường của bạn, ví dụ: `MekongAuto2026!Secure` theo cấu hình docker-compose của dự án).*

### Bước 5: Kiểm tra database trước khi import dữ liệu 6.000 phụ tùng
> [!IMPORTANT]
> **KHÔNG RESET DATABASE** và **KHÔNG IMPORT LẶP LẠI** nếu database đã có dữ liệu. Hãy kiểm tra số lượng bản ghi thực tế trước:
```bash
docker exec -i mekong-postgres-17 psql -U postgres -d mekong_parts -c "SELECT count(*) AS total_parts FROM parts;"
```
- Nếu `total_parts` trả về `0`: Database đang ở trạng thái nguyên bản sạch sẽ, chuyển sang **Bước 6**.
- Nếu `total_parts` đã có dữ liệu (ví dụ `6000`): **BỎ QUA Bước 6** và chuyển thẳng tới **Bước 7** để tránh lỗi xung đột khóa chính hoặc trùng dữ liệu.

### Bước 6: Import file SQL dữ liệu kiểm thử (Nếu database chưa có dữ liệu)
Nạp bộ dữ liệu 6.000 mã phụ tùng Toyota/Lexus phục vụ kiểm thử từ file `backend/parts-service/src/main/resources/data/mekong_parts_6000sp.sql`:
```bash
# Nạp trực tiếp qua Docker container:
docker exec -i mekong-postgres-17 psql -U postgres -d mekong_parts < backend/parts-service/src/main/resources/data/mekong_parts_6000sp.sql
```
*(Hoặc dùng psql từ máy host nếu có cài sẵn client: `psql -h localhost -p 5432 -U postgres -d mekong_parts -f backend/parts-service/src/main/resources/data/mekong_parts_6000sp.sql`)*.

Sau khi import xong, xác nhận lại:
```bash
docker exec -i mekong-postgres-17 psql -U postgres -d mekong_parts -c "SELECT count(*) FROM parts; SELECT count(*) FROM part_inventory;"
```
*Kết quả phải trả về đúng `6000` cho cả 2 bảng.*

### Bước 7: Cấu hình biến môi trường và chạy Spring Boot (Port 8085)
Backend không hardcode mật khẩu trong mã nguồn. Thiết lập biến môi trường `SPRING_DATASOURCE_PASSWORD` và khởi động ứng dụng:

- **Trên macOS / Linux:**
  ```bash
  SPRING_DATASOURCE_PASSWORD='MekongAuto2026!Secure' mvn -f backend/pom.xml -pl parts-service spring-boot:run
  ```
- **Trên Windows PowerShell:**
  ```powershell
  $env:SPRING_DATASOURCE_PASSWORD="MekongAuto2026!Secure"
  mvn -f backend/pom.xml -pl parts-service spring-boot:run
  ```
*(Ghi chú: Thay `MekongAuto2026!Secure` bằng mật khẩu thực tế nếu bạn tùy biến cấu hình database. Bạn cũng có thể `cd backend/parts-service` rồi chạy `mvn spring-boot:run`).*

Khi thấy dòng log sau xuất hiện, dịch vụ đã sẵn sàng nhận request trên cổng `8085`:
```text
Started PartsServiceApplication in ... seconds (process running for ...)
```

### Bước 8: Kiểm tra API health, 3 API Parts Catalog, 2 API Tồn kho và 2 API Nhập kho (5 GET APIs + 2 POST APIs)
Mở terminal mới (hoặc Postman / trình duyệt) để nghiệm thu các API:

1. **Kiểm tra Health và kết nối PostgreSQL:**
   ```bash
   curl -s http://localhost:8085/api/v1/parts/health
   ```
   *Kết quả mong đợi: `status: "UP"`, `database: "mekong_parts"`, `tableCount: 9` (đã bao gồm bảng `part_stock_transactions`).*

2. **API 1: Danh sách phụ tùng phân trang và sắp xếp:**
   ```bash
   curl -s "http://localhost:8085/api/v1/parts?page=0&size=5&sort=retailPrice,desc"
   ```
   *Kết quả mong đợi: Trả về 5 phụ tùng có giá niêm yết cao nhất, kèm trường `stockStatus` và thông tin phân trang `totalElements: 6000` (trên bộ dữ liệu mẫu 6.000 phụ tùng).*

3. **API 2: Tra cứu nhanh theo mã phụ tùng (SKU):**
   ```bash
   curl -s "http://localhost:8085/api/v1/parts/code/PT-000001"
   ```
   *Kết quả mong đợi: Trả về chi tiết phụ tùng `[Corolla Cross] Bộ má phanh trước chính hãng - Akebono` kèm vị trí kho và số lượng tồn.*

4. **API 3: Tra cứu chi tiết theo UUID phụ tùng:**
   *Lấy giá trị `partId` từ kết quả của API 1 hoặc API 2 (không hardcode UUID giữa các máy):*
   ```bash
   # Cách 1: Copy partId từ response API 1 rồi dán vào URL:
   curl -s "http://localhost:8085/api/v1/parts/<PART_ID_LAY_TU_API_1>"

   # Cách 2: Tự động trích xuất partId bằng curl + grep (trên Linux/macOS):
   SAMPLE_ID=$(curl -s "http://localhost:8085/api/v1/parts?size=1" | grep -o '"partId":"[^"]*' | head -1 | cut -d'"' -f4)
   curl -s "http://localhost:8085/api/v1/parts/${SAMPLE_ID}"
   ```

5. **API 4: Tra cứu tồn kho phụ tùng đa tiêu chí (Inventory View):**
   - *Tra cứu cơ bản phân trang:*
     ```bash
     curl -s "http://localhost:8085/api/v1/parts/inventory?page=0&size=5"
     ```
   - *Lọc theo trạng thái LOW_STOCK (trên bộ dữ liệu mẫu 6.000 phụ tùng có 188 bản ghi):*
     ```bash
     curl -s "http://localhost:8085/api/v1/parts/inventory?status=LOW_STOCK&page=0&size=5"
     ```
   - *Lọc theo trạng thái OUT_OF_STOCK (trên bộ dữ liệu mẫu 6.000 phụ tùng có 0 bản ghi do toàn bộ có tồn > 0):*
     ```bash
     curl -s "http://localhost:8085/api/v1/parts/inventory?status=OUT_OF_STOCK"
     ```
   - *Lọc kết hợp vị trí kho và sắp xếp theo số lượng khả dụng giảm dần:*
     ```bash
     curl -s "http://localhost:8085/api/v1/parts/inventory?location=KHO-A&sort=quantityAvailable,desc&size=5"
     ```
   - *Tìm kiếm linh hoạt theo từ khóa (mã SKU hoặc tên dòng xe):*
     ```bash
     curl -s "http://localhost:8085/api/v1/parts/inventory?keyword=Camry&size=5"
     ```
   - *Kiểm tra Bean Validation & Whitelist (kỳ vọng HTTP 400 Bad Request):*
     ```bash
     # Sắp xếp theo cột không hợp lệ:
     curl -i -s "http://localhost:8085/api/v1/parts/inventory?sort=invalidColumn,asc"

     # Trạng thái tồn kho không hợp lệ:
     curl -i -s "http://localhost:8085/api/v1/parts/inventory?status=UNKNOWN_STATUS"
     ```

6. **API 5: Cảnh báo thiếu hụt linh kiện / Sắp hết hàng (Low-Stock Alert):**
   - *Mục đích:* Endpoint chuyên dụng cho Dashboard Thủ kho và Bộ phận Mua hàng (Procurement). Tự động truy vấn tất cả phụ tùng có `quantityAvailable <= minSafetyStock` (bao gồm cả trạng thái `LOW_STOCK` và `OUT_OF_STOCK`), mặc định ưu tiên sắp xếp tăng dần theo số lượng khả dụng (`quantityAvailable,asc`) để các phụ tùng cạn kiệt nhất hiển thị đầu tiên.
   - *Gọi cảnh báo sắp hết hàng (mặc định ưu tiên hàng còn ít nhất):*
     ```bash
     curl -s "http://localhost:8085/api/v1/parts/inventory/low-stock?page=0&size=10"
     ```
   - *Kết hợp lọc theo khu vực kho:*
     ```bash
     curl -s "http://localhost:8085/api/v1/parts/inventory/low-stock?location=KHO-A&size=5"
     ```

7. **API 6: Tính trước kết quả nhập kho (Stock Inbound Preview):**
   - *Mục đích:* Tính toán mô phỏng số lượng tồn mới và giá vốn bình quân gia quyền mà hoàn toàn không ghi hay thay đổi dữ liệu database.
     ```bash
     curl -s -X POST "http://localhost:8085/api/v1/parts/${SAMPLE_ID}/stock-in/preview" \
       -H "Content-Type: application/json" \
       -d '{"quantity": 10, "unitCost": 260000.00, "warehouseLocation": "KHO-A-01-01", "referenceNumber": "PNK-PREVIEW-001"}'
     ```
   *Kết quả mong đợi: HTTP 200 OK, `transactionId: null`, trả về `quantityBefore`, `quantityInbound`, `quantityAfter`, `unitCostBefore`, `unitCostAfter`.*

8. **API 7: Thực hiện nhập kho phụ tùng & Ghi nhận lịch sử (Stock Inbound Execution):**
   - *Mục đích:* Nhập kho chính thức, khóa bi quan chống race condition, cập nhật tồn kho, tính lại giá vốn bình quân và ghi nhận lịch sử vào bảng `part_stock_transactions`.
     ```bash
     curl -s -X POST "http://localhost:8085/api/v1/parts/${SAMPLE_ID}/stock-in" \
       -H "Content-Type: application/json" \
       -d '{"quantity": 10, "unitCost": 260000.00, "warehouseLocation": "KHO-A-01-01", "referenceNumber": "PNK-TEST-001", "notes": "Nhập kho đợt 1", "performedBy": "11111111-1111-1111-1111-111111111111"}'
     ```
   *Kết quả mong đợi: HTTP 200 OK, `transactionId` có giá trị UUID thật, `quantityOnHand` tăng 10, lịch sử giao dịch được ghi nhận.*

   - *Kiểm tra chống nhập trùng lặp số chứng từ (Duplicate Reference Check - kỳ vọng HTTP 400 Bad Request):*
     ```bash
     # Gửi lại cùng referenceNumber PNK-TEST-001 cho cùng phụ tùng:
     curl -i -s -X POST "http://localhost:8085/api/v1/parts/${SAMPLE_ID}/stock-in" \
       -H "Content-Type: application/json" \
       -d '{"quantity": 5, "unitCost": 260000.00, "referenceNumber": "PNK-TEST-001"}'
     ```
   *Kết quả mong đợi: HTTP 400 Bad Request kèm thông báo `Phiếu nhập kho với số chứng từ 'PNK-TEST-001' đã tồn tại cho phụ tùng này`.*

   - *Kiểm tra Bean Validation (kỳ vọng HTTP 400 Bad Request):*
     ```bash
     # Số lượng âm và đơn giá âm:
     curl -i -s -X POST "http://localhost:8085/api/v1/parts/${SAMPLE_ID}/stock-in" \
       -H "Content-Type: application/json" \
       -d '{"quantity": -5, "unitCost": -100.00}'
     ```

9. **API 8: Tra cứu danh sách phụ tùng theo Lệnh sửa chữa (Job Card Parts Lookup):**
   - *Mục đích:* Lấy toàn bộ các dòng phụ tùng được yêu cầu cho Lệnh sửa chữa xưởng: mã SKU, tên, số lượng yêu cầu, số lượng đã cấp phát, đơn giá và trạng thái (`APPROVED`, `RESERVED`, `ISSUED`, v.v.).
     ```bash
     # Tra cứu phụ tùng của một Job Card (thay UUID bằng mã lệnh sửa chữa thực tế):
     curl -s "http://localhost:8085/api/v1/parts/job-cards/11111111-2222-3333-4444-555555555555"
     ```
   *Kết quả mong đợi: HTTP 200 OK, trả về mảng danh sách phụ tùng kèm tên và SKU (hoặc mảng rỗng nếu Job Card chưa đăng ký phụ tùng).*

10. **API 9: Xem trước khả năng cấp phát phụ tùng (Stock Outbound Preview):**
    - *Mục đích:* Đối chiếu nhu cầu phụ tùng của Job Card với tồn kho thực tế, phân loại chi tiết từng dòng (`SUFFICIENT_STOCK`, `INSUFFICIENT_STOCK`, `ALREADY_COMPLETED`, `NOT_ALLOWED_STATUS`) và tính số lượng thiếu `shortageQuantity` mà hoàn toàn KHÔNG cập nhật kho hay ghi database.
      ```bash
      # Cách 1: Gọi qua GET
      curl -s "http://localhost:8085/api/v1/parts/job-cards/11111111-2222-3333-4444-555555555555/preview"

      # Cách 2: Gọi qua POST
      curl -s -X POST "http://localhost:8085/api/v1/parts/job-cards/11111111-2222-3333-4444-555555555555/preview"
      ```
    *Kết quả mong đợi: HTTP 200 OK, trả về tổng quan `allSufficient`, `canProceedToIssue`, số dòng đủ/thiếu hàng và chi tiết từng dòng.*

11. **API 10: Giữ chỗ phụ tùng cho Lệnh sửa chữa (Job Card Parts Reservation - All-or-Nothing & Atomic Replacement):**
    - *Mục đích:* Khi khách duyệt báo giá, Workshop gửi yêu cầu giữ chỗ phụ tùng sang Parts Service. Hệ thống khóa bi quan `PESSIMISTIC_WRITE` theo thứ tự canonical chống deadlock, kiểm tra tồn kho khả dụng All-or-Nothing (nếu thiếu 1 món trả 409 từ chối tất cả kèm danh sách thiếu; nếu đủ thì tăng `quantity_reserved` trong `part_inventory`, giữ nguyên `quantity_on_hand`, tạo phiếu giữ chỗ trong `part_reservations` và `part_reservation_items`).
    - *Thay thế nguyên tử khi đổi báo giá (Atomic Replacement - V03D):* Khi Workshop tăng `quotationVersion`, hệ thống tự động tính chênh lệch delta theo từng phụ tùng, kiểm tra khả dụng, nếu đủ thì cập nhật inventory, chuyển phiên bản cũ sang `CANCELLED` và kích hoạt phiên bản mới `ACTIVE` trong cùng 1 transaction nguyên tử. Nếu thiếu bất kỳ món nào, tự động rollback toàn bộ và giữ nguyên phiên bản cũ. Chống lại version cũ đến muộn (409) và từ chối thay thế nếu đã phát sinh xuất kho một phần (`quantity_issued > 0`).
    - *Ví dụ Request:*
      ```bash
      curl -s -X POST "http://localhost:8085/api/v1/parts/job-cards/11111111-2222-3333-4444-555555555555/reserve" \
        -H "Content-Type: application/json" \
        -d '{
          "quotationId": "b1a2c3d4-0000-0000-0000-000000000001",
          "quotationVersion": 2,
          "items": [
            { "partNumber": "OIL-5W30", "quantity": 4 },
            { "partNumber": "FILTER-OIL-01", "quantity": 1 }
          ],
          "notes": "Khách duyệt báo giá lần 2 (thay thế nguyên tử V1)"
        }'
      ```
    *Kết quả mong đợi:*
    - *Thành công:* HTTP 201 Created (hoặc 200 OK khi idempotent retry), trả về `reservationId`, danh sách items và tồn kho sau giữ.
    - *Thiếu hàng (All-or-Nothing):* HTTP 409 Conflict, trả về danh sách `shortages` chi tiết.

12. **API 11: Giải phóng giữ chỗ phụ tùng (Job Card Parts Release):**
    - *Mục đích:* Khi khách hàng từ chối báo giá, hủy Job Card hoặc sửa báo giá, Workshop gửi yêu cầu giải phóng sang Parts Service. Hệ thống khóa bi quan theo thứ tự canonical, giảm `quantity_reserved` đúng bằng lượng chưa xuất thực tế (`quantity_reserved - quantity_issued`), giữ nguyên `quantity_on_hand`, không ghi transaction xuất/nhập kho. Hỗ trợ Idempotency (gọi lặp lại không trừ kho lần hai) và bảo vệ an toàn version.
    - *Ví dụ Request:*
      ```bash
      curl -s -X POST "http://localhost:8085/api/v1/parts/job-cards/11111111-2222-3333-4444-555555555555/release" \
        -H "Content-Type: application/json" \
        -d '{
          "quotationId": "b1a2c3d4-0000-0000-0000-000000000001",
          "quotationVersion": 1,
          "reason": "CUSTOMER_REJECTED",
          "notes": "Khách từ chối gói bảo dưỡng"
        }'
      ```
    *Kết quả mong đợi:* HTTP 200 OK, trả về số lượng giải phóng `totalQuantityReleased` và tồn kho sau giải phóng.

13. **API 12: Xuất kho phụ tùng thực tế cho Lệnh sửa chữa (Physical Stock Outbound Issue - V04):**
    - *Mục đích:* Xuất linh kiện thực tế từ kho cho kỹ thuật viên xưởng. Hệ thống khóa bi quan `PESSIMISTIC_WRITE` trên reservation và inventory theo thứ tự định danh (`partId` tăng dần) chống deadlock, trừ tồn thực tế `quantity_on_hand` và tồn giữ chỗ `quantity_reserved`, tăng lũy kế `quantity_issued` trong phiếu giữ chỗ, ghi nhận nhật ký biến động kho `part_stock_transactions` (`OUTBOUND_WORKSHOP`, số lượng âm `-quantity`, số dư `balanceQuantity`), tự động chuyển reservation sang `FULFILLED` khi xuất đủ toàn bộ hoặc giữ `ACTIVE` khi xuất một phần.
    - *Cơ chế Idempotency bền vững:* Nhận `requestId` trong request body, lưu vào bảng `part_outbound_issues` với ràng buộc `UNIQUE (request_id)`. Nếu gửi lại cùng `requestId` & cùng payload $\rightarrow$ trả về kết quả cũ 200 OK không trừ kho lần hai; nếu khác payload $\rightarrow$ trả về HTTP 409 Conflict (Payload Mismatch).
    - *Ví dụ Request:*
      ```bash
      curl -s -X POST "http://localhost:8085/api/v1/parts/job-cards/11111111-2222-3333-4444-555555555555/issue" \
        -H "Content-Type: application/json" \
        -d '{
          "requestId": "a0000000-0000-0000-0000-000000000001",
          "quotationId": "b1a2c3d4-0000-0000-0000-000000000001",
          "quotationVersion": 1,
          "items": [
            { "partNumber": "OIL-5W30", "quantity": 4 },
            { "partNumber": "FILTER-OIL-01", "quantity": 1 }
          ],
          "notes": "Xuất vật tư cho thợ thực hiện lệnh sửa chữa",
          "performedBy": "c0000000-0000-0000-0000-000000000099"
        }'
      ```
    *Kết quả mong đợi:*
    - *Thành công:* HTTP 200 OK, trả về `issueId`, `reservationStatus` (`ACTIVE` hoặc `FULFILLED`), số lượng xuất `totalQuantityIssued`, danh sách chi tiết từng phụ tùng kèm tồn kho sau xuất và ID giao dịch kho `stockTransactionId`.
    - *Xuất vượt lượng giữ chỗ / Không phải trạng thái ACTIVE / Payload Mismatch:* HTTP 409 Conflict.

> [!NOTE]
> Các con số cụ thể trong tài liệu như **6.000 phụ tùng**, **188 LOW_STOCK**, **5.812 IN_STOCK**, **0 OUT_OF_STOCK** là kết quả thống kê dựa trên bộ dữ liệu mẫu khởi tạo `mekong_parts_6000sp.sql`. Đây là số liệu tham chiếu kiểm thử cho tập dữ liệu seed hiện tại, không phải là ràng buộc cứng của hệ thống. Nếu database chạy trên môi trường dữ liệu khác, các con số này sẽ phản ánh chính xác theo dữ liệu thực tế của database đó.

> [!TIP]
> **Về chức năng Nhập kho & Xuất kho (Stock Inbound / Outbound):**
> - **Stock Inbound:** Đã hoàn thiện toàn diện với cơ chế khóa bi quan `PESSIMISTIC_WRITE` (`FOR NO KEY UPDATE`), tính toán giá vốn bình quân gia quyền theo chuẩn kế toán `StockCostCalculator`, kiểm tra chống nhập trùng số chứng từ `referenceNumber`, và lưu vết giao dịch nguyên tử trong bảng `part_stock_transactions`.
> - **Stock Outbound:** Đã hoàn thiện toàn bộ vòng đời cấp phát: tra cứu phụ tùng, xem trước cấp phát (Preview), giữ chỗ All-or-Nothing (Reserve), giải phóng tồn kho (Release), thay thế giữ chỗ nguyên tử (Atomic Replacement), và xuất kho vật lý thực tế (Physical Issue) với cơ chế chống deadlock và bảo vệ dữ liệu tuyệt đối.

### Bước 9: Chạy Unit Tests và Integration Tests
- **Chạy riêng 140 Unit Tests (Không cần database bên ngoài, chạy độc lập và an toàn):**
  ```bash
  mvn -f backend/pom.xml -pl parts-service -am clean test
  ```
  *Kết quả mong đợi: 140 tests PASS (Surefire), 0 failures, 0 errors, 0 skipped.*

- **Chạy toàn bộ 207 bài Test (gồm 140 Unit Tests + 67 Integration Tests kết nối PostgreSQL 17 thật):**
  - macOS / Linux:
    ```bash
    SPRING_DATASOURCE_PASSWORD='MekongAuto2026!Secure' mvn -f backend/pom.xml -pl parts-service -am clean verify
    ```
  - Windows PowerShell:
    ```powershell
    $env:SPRING_DATASOURCE_PASSWORD="MekongAuto2026!Secure"
    mvn -f backend/pom.xml -pl parts-service -am clean verify
    ```
  *Kết quả mong đợi: 207 tests PASS (140 Surefire + 67 Failsafe), 0 failures, 0 errors, 0 skipped.*

### Bước 10: Dừng service và xử lý lỗi thường gặp (Troubleshooting)
- **Dừng Spring Boot:** Nhấn tổ hợp phím `Ctrl + C` tại cửa sổ terminal đang chạy.
- **Dừng hạ tầng Docker:**
  ```bash
  docker compose -f devops/docker/docker-compose.yml down
  ```

#### Xử lý lỗi thường gặp:
1. **Lỗi `Port 8085 is already in use`:**
   - *Nguyên nhân:* Có một tiến trình parts-service cũ đang chiếm dụng port 8085.
   - *Khắc phục:*
     - macOS/Linux: Tìm PID bằng `lsof -i :8085` và tắt bằng `kill -9 <PID>`.
     - Windows PowerShell: `netstat -ano | findstr :8085` và tắt bằng `Stop-Process -Id <PID> -Force`.
2. **Lỗi `SchemaManagementException: Schema-validation: missing table [public.parts]`:**
   - *Nguyên nhân:* Spring Boot cấu hình `ddl-auto: validate` để bảo vệ schema, ứng dụng sẽ báo lỗi ngay nếu database chưa được tạo đủ 9 bảng.
   - *Khắc phục:* Chạy lại Bước 3 (`database-init`) hoặc Bước 4 để nạp đủ schema 9 bảng (bao gồm `007_parts_stock_transactions.sql`) trước khi khởi động ứng dụng.
3. **Lỗi `PSQLException: Connection to localhost:5432 refused`:**
   - *Nguyên nhân:* Container PostgreSQL chưa khởi động hoặc chưa sẵn sàng.
   - *Khắc phục:* Kiểm tra `docker ps`, đảm bảo container `mekong-postgres-17` đang ở trạng thái `healthy` (hoặc `Up`).
4. **Lỗi `password authentication failed for user "postgres"`:**
   - *Nguyên nhân:* Chưa truyền biến môi trường `SPRING_DATASOURCE_PASSWORD` hoặc mật khẩu không khớp.
   - *Khắc phục:* Đảm bảo export đúng mật khẩu trước khi chạy lệnh `mvn spring-boot:run` (mặc định: `MekongAuto2026!Secure`).
