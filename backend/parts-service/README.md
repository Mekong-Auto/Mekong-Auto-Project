# Phân Hệ Spare Parts Service - Mekong Auto 3S

Dịch vụ Backend quản lý Phụ tùng, Kho linh kiện, Bán lẻ POS và Cấp phát xưởng dịch vụ.

---

## Feature 1: Kết nối PostgreSQL thật cho Spare Parts Backend

### 1. Mục tiêu và kết quả
- Kết nối thành công tới cơ sở dữ liệu thật `mekong_parts` trên PostgreSQL 17 (chạy qua Docker Compose).
- Xác minh toàn bộ 8 bảng của phân hệ phụ tùng đã sẵn sàng và ban đầu có đúng **0 bản ghi** (hoàn toàn không có dữ liệu giả / mock data / seed data):
  1. `parts`
  2. `part_inventory`
  3. `job_card_parts`
  4. `parts_purchase_orders`
  5. `parts_po_items`
  6. `part_substitutes`
  7. `part_counter_sales`
  8. `part_counter_sale_items`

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

### 4. Quy ước Mã Lỗi HTTP (Error Handling Contract)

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
  - **Tổng cộng: 22 Unit Tests.**
- **Integration Tests (`*IT.java`):** Chạy thông qua `maven-failsafe-plugin` ở pha `integration-test` / `verify`. Kết nối trực tiếp vào PostgreSQL 17 thật:
  - `com.mekong.parts.PartsDatabaseIntegrationIT`: Xác minh kết nối cơ sở dữ liệu thật, kiểm tra đủ 8 bảng phân hệ phụ tùng (2 tests).
  - `com.mekong.parts.repository.PartsCatalogRepositoryIT`: Xác thực toàn diện mapping JPA Entity với PostgreSQL thật, thực hiện thao tác lưu và truy vấn trong các `@Transactional` test biệt lập (tự động rollback), hoàn toàn độc lập với dữ liệu sẵn có, không phụ thuộc cứng mã PT-000001 (5 tests).
  - `com.mekong.parts.controller.PartCatalogControllerIT`: Kiểm thử tích hợp toàn diện REST API qua mạng MockMvc trên database PostgreSQL thật, kiểm thử phân trang thật, tìm kiếm thật và các mã lỗi 400/404 (7 tests).
  - **Tổng cộng: 14 Integration Tests.**
- **Dedicated CI Workflow (`.github/workflows/parts-ci.yml`):**
  - Khởi tạo service container `postgres:17-alpine` với mật khẩu riêng biệt cho CI (`parts_ci_secure_2026`).
  - Tự động nạp schema 8 bảng từ các file SQL chuẩn của dự án (`00_create_databases.sql`, `05_parts.sql`, `migrations/005_parts.sql`).
  - Thực thi lệnh `mvn clean verify -pl parts-service -am` để kiểm thử toàn diện (36 tests).

---

## Hướng dẫn Chạy Kiểm thử ở Môi trường Local
- **Chạy riêng Unit Test (không cần database):**
  ```bash
  mvn -f backend/pom.xml -pl parts-service -am clean test
  ```
- **Chạy toàn bộ Unit Test & Integration Test (yêu cầu PostgreSQL Docker đang chạy):**
  ```bash
  SPRING_DATASOURCE_PASSWORD='MekongAuto2026!Secure' mvn -f backend/pom.xml -pl parts-service -am clean verify
  ```
- **Kiểm tra endpoint API danh mục:**
  ```bash
  curl -s "http://localhost:8085/api/v1/parts?size=5"
  curl -s "http://localhost:8085/api/v1/parts/code/PT-000001"
  ```
