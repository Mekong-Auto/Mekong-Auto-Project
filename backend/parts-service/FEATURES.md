# Mekong Auto 3S — Spare Parts Backend Service (FEATURES.md)

Tài liệu tra cứu nhanh kiến trúc, chức năng, danh mục file và trạng thái triển khai của phân hệ **Spare Parts Backend**.
> **Mục tiêu:** Giúp thành viên mới và AI coding assistant nắm bắt toàn bộ module trong 1–2 phút mà không phải đọc toàn bộ mã nguồn.

---

## 1. Tổng quan Module

* **Tên module:** Spare Parts Backend Service (`parts-service`).
* **Công nghệ cốt lõi:** Java 21, Spring Boot 3.4.x, Spring Data JPA / Hibernate (`ddl-auto: validate`), PostgreSQL 17, HikariCP, Maven.
* **Cổng dịch vụ (Port):** `8085`.
* **Phạm vi nghiệp vụ:**
  * Quản lý Danh mục phụ tùng xe chính hãng (Parts Catalog).
  * Quản lý Kho linh kiện & Tồn kho phụ tùng (`quantityOnHand`, `quantityReserved`, `quantityAvailable`, `warehouseLocation`).
  * Định mức an toàn và tính toán trạng thái tồn kho chuẩn hóa (`stockStatus`).
  * Cung cấp REST API cho cổng Nhân viên (Staff Portal) và tích hợp các phân hệ Dịch vụ xưởng (Workshop) & Bán lẻ (Counter Sales).
* **Trạng thái triển khai hiện tại:** Hoàn thành Feature 1 (Kết nối PostgreSQL thật) và Feature 2 (Parts Catalog: Entity, Repository, DTO, Service, REST Controller, Unit Tests, Integration Tests và CI Workflow).

---

## 2. Chức năng đã hoàn thành

| Chức năng | Mô tả ngắn | API (nếu có) | File liên quan | Trạng thái |
| :--- | :--- | :--- | :--- | :---: |
| **Kết nối PostgreSQL thật & Health Check** | Kết nối database `mekong_parts` qua Docker, kiểm tra tình trạng kết nối và số lượng bảng thực tế trong schema public | `GET /api/v1/parts/health` | `DatabaseHealthController.java`, `application.yml` | ĐÃ HOÀN THÀNH |
| **Parts Catalog: Danh sách, phân trang & tìm kiếm** | Lấy danh mục phụ tùng phân trang LIMIT/OFFSET tại database, tìm kiếm linh hoạt theo từ khóa trong mã hoặc tên phụ tùng, sắp xếp đa trường | `GET /api/v1/parts` | `PartCatalogController.java`, `PartCatalogServiceImpl.java`, `PartRepository.java` | ĐÃ HOÀN THÀNH |
| **Catalog CRUD: Thêm mới phụ tùng (T01)** | Thêm phụ tùng mới vào danh mục, kiểm tra trùng SKU, check retailPrice >= unitCost, khởi tạo vị trí kho và tồn kho ban đầu | `POST /api/v1/parts` | `CreatePartRequestDTO.java`, `PartCatalogController.java`, `PartCatalogServiceImpl.java` | ĐÃ HOÀN THÀNH |
| **Catalog CRUD: Tra cứu chi tiết theo UUID (T02)** | Lấy thông số kỹ thuật, giá vốn, giá bán lẻ, thời hạn bảo hành, vị trí kho và số lượng tồn theo UUID phụ tùng | `GET /api/v1/parts/{id}` | `PartCatalogController.java`, `PartCatalogServiceImpl.java`, `PartRepository.java` | ĐÃ HOÀN THÀNH |
| **Catalog CRUD: Cập nhật phụ tùng (T03)** | Chỉnh sửa tên, đơn vị, giá vốn, giá niêm yết, thời hạn bảo hành, định mức an toàn, vị trí lưu kho | `PUT /api/v1/parts/{id}` | `UpdatePartRequestDTO.java`, `PartCatalogController.java`, `PartCatalogServiceImpl.java` | ĐÃ HOÀN THÀNH |
| **Catalog CRUD: Ngừng kinh doanh (T04)** | Ngừng kinh doanh phụ tùng (Soft Delete), bảo lưu toàn bộ lịch sử kho và đơn hàng cũ an toàn tuyệt đối | `DELETE /api/v1/parts/{id}` | `PartCommercialStatus.java`, `PartCatalogController.java`, `PartCatalogServiceImpl.java` | ĐÃ HOÀN THÀNH |
| **Catalog CRUD: Kích hoạt lại / Lọc trạng thái (T05)** | Mở bán lại phụ tùng và hỗ trợ lọc danh mục theo trạng thái ACTIVE / DISCONTINUED | `PATCH /api/v1/parts/{id}/status` | `PartCommercialStatus.java`, `PartCatalogController.java`, `PartCatalogServiceImpl.java` | ĐÃ HOÀN THÀNH |
| **Tra cứu chi tiết theo mã phụ tùng (SKU)** | Tra cứu nhanh theo mã định danh duy nhất (`partNumber`) phục vụ quét barcode và bán lẻ tại quầy POS | `GET /api/v1/parts/code/{partNumber}` | `PartCatalogController.java`, `PartCatalogServiceImpl.java`, `PartRepository.java` | ĐÃ HOÀN THÀNH |
| **Tính toán tồn kho & Chống N+1 query** | Tính toán tự động `quantityAvailable` và trạng thái `stockStatus`; gom batch lookup danh sách kho bằng một truy vấn `IN (...)` cố định 2 queries / request | Nghiệp vụ nội bộ | `PartCatalogServiceImpl.java`, `PartInventoryRepository.java`, `StockStatus.java` | ĐÃ HOÀN THÀNH |
| **Chuẩn hóa API Envelope & Bắt lỗi toàn cục** | Đóng gói JSON chuẩn hóa `ApiResponse<T>`, bắt lỗi tập trung (400, 404, 500) kèm timestamp và thông điệp tiếng Việt | Dùng chung | `ApiResponse.java`, `GlobalExceptionHandler.java`, `ResourceNotFoundException.java` | ĐÃ HOÀN THÀNH |
| **Cấu hình CORS nội bộ** | Cho phép các cổng Frontend phát triển nội bộ (`3000`, `5173`, `5174`) gọi API | Cấu hình | `CorsConfig.java` | ĐÃ HOÀN THÀNH |
| **Bộ kiểm thử Unit & Integration (CI)** | 22 Unit Tests (Surefire độc lập) + 14 Integration Tests (Failsafe kết nối PostgreSQL 17 thật) | Kiểm thử | `src/test/java/com/mekong/parts/**` | ĐÃ HOÀN THÀNH |

---

## 3. Danh sách File và Trách nhiệm

Toàn bộ đường dẫn tương đối tính từ thư mục `backend/parts-service/`:

| Đường dẫn file | Phân loại | Chức năng / Trách nhiệm |
| :--- | :--- | :--- |
| `pom.xml` | Cấu hình | Quản lý dependencies (Spring Boot, JPA, PostgreSQL, Validation, Mockito) và cấu hình plugin kiểm thử Surefire / Failsafe. |
| `src/main/resources/application.yml` | Cấu hình | Khai báo server port `8085`, cấu hình kết nối PostgreSQL qua biến môi trường, pool HikariCP và `ddl-auto: validate`. |
| `src/main/resources/data/mekong_parts_6000sp.sql` | Dữ liệu Test | Bộ dữ liệu mẫu gồm 6.000 mã phụ tùng Toyota/Lexus và 6.000 bản ghi tồn kho phục vụ dev và test môi trường local. |
| `src/main/java/com/mekong/parts/PartsServiceApplication.java` | Ứng dụng | Điểm khởi chạy (Main Entrypoint) của ứng dụng Spring Boot 3. |
| `src/main/java/com/mekong/parts/controller/DatabaseHealthController.java` | Controller | Endpoint `GET /api/v1/parts/health` xác nhận tình trạng kết nối PostgreSQL và kiểm tra 8 bảng phân hệ phụ tùng. |
| `src/main/java/com/mekong/parts/controller/PartCatalogController.java` | Controller | REST Controller cung cấp 3 endpoint đọc dữ liệu danh mục phụ tùng: danh sách phân trang, chi tiết theo ID, chi tiết theo SKU. |
| `src/main/java/com/mekong/parts/service/PartCatalogService.java` | Service | Interface định nghĩa hợp đồng nghiệp vụ cho danh mục phụ tùng và thông tin kho hàng. |
| `src/main/java/com/mekong/parts/service/impl/PartCatalogServiceImpl.java` | Service | Hiện thực hóa nghiệp vụ: phân trang, kiểm tra tính hợp lệ tham số, triệt tiêu N+1 query, ghép dữ liệu tồn kho vào DTO. |
| `src/main/java/com/mekong/parts/entity/Part.java` | Entity | Ánh xạ bảng `parts` (UUID, partNumber, partName, unit, unitCost, retailPrice, warrantyMonths, minSafetyStock). |
| `src/main/java/com/mekong/parts/entity/PartInventory.java` | Entity | Ánh xạ bảng `part_inventory` (inventoryId, partId, warehouseLocation, quantityOnHand, quantityReserved, quantityAvailable). |
| `src/main/java/com/mekong/parts/repository/PartRepository.java` | Repository | Spring Data JPA Repository quản lý truy vấn bảng `parts` (tìm kiếm theo SKU, tìm kiếm theo từ khóa tên hoặc mã, phân trang). |
| `src/main/java/com/mekong/parts/repository/PartInventoryRepository.java` | Repository | Spring Data JPA Repository quản lý truy vấn bảng `part_inventory` (tra cứu theo partId, batch lookup `findByPartIdIn`). |
| `src/main/java/com/mekong/parts/dto/PartSummaryDTO.java` | DTO | Đối tượng truyền tải dữ liệu tóm tắt cho bảng danh mục phụ tùng kèm tồn kho khả dụng và stockStatus. |
| `src/main/java/com/mekong/parts/dto/PartDetailDTO.java` | DTO | Đối tượng truyền tải dữ liệu chi tiết phụ tùng kèm giá vốn nhập kho, vị trí kệ kho và thời hạn bảo hành. |
| `src/main/java/com/mekong/parts/dto/PageResponse.java` | DTO | Envelope chuẩn hóa dữ liệu phân trang (`content`, `page`, `size`, `totalElements`, `totalPages`, `first`, `last`). |
| `src/main/java/com/mekong/parts/dto/StockStatus.java` | Enum | Định nghĩa 4 trạng thái tồn kho: `IN_STOCK`, `LOW_STOCK`, `OUT_OF_STOCK`, `NO_INVENTORY_RECORD`. |
| `src/main/java/com/mekong/parts/common/response/ApiResponse.java` | Common | Lớp bao đóng phản hồi RESTful chuẩn (`success`, `message`, `data`, `timestamp`). |
| `src/main/java/com/mekong/parts/common/exception/GlobalExceptionHandler.java` | Exception | Xử lý ngoại lệ tập trung: chuyển đổi IllegalArgumentException, ResourceNotFoundException thành mã lỗi HTTP thích hợp. |
| `src/main/java/com/mekong/parts/common/exception/ResourceNotFoundException.java` | Exception | Ngoại lệ ném ra khi không tìm thấy phụ tùng theo ID hoặc SKU, ánh xạ mã lỗi HTTP 404. |
| `src/main/java/com/mekong/parts/config/CorsConfig.java` | Configuration | Cấu hình CORS cho phép các origin phát triển nội bộ gọi API (`localhost:3000`, `localhost:5173`, `localhost:5174`). |
| `src/test/java/com/mekong/parts/common/response/ApiResponseUnitTest.java` | Unit Test | Kiểm thử serialization và khởi tạo lớp `ApiResponse` (2 tests). |
| `src/test/java/com/mekong/parts/service/PartCatalogServiceUnitTest.java` | Unit Test | Kiểm thử logic nghiệp vụ Service, phân trang, batching và tính toán stockStatus bằng Mockito độc lập (10 tests). |
| `src/test/java/com/mekong/parts/controller/PartCatalogControllerUnitTest.java` | Unit Test | Kiểm thử routing, HTTP status (200, 400, 404) và cấu trúc JSON trả về của Controller bằng MockMvc độc lập (10 tests). |
| `src/test/java/com/mekong/parts/PartsDatabaseIntegrationIT.java` | Integration Test | Kiểm thử kết nối cơ sở dữ liệu PostgreSQL 17 thật và kiểm tra đủ 8 bảng phân hệ phụ tùng (2 tests). |
| `src/test/java/com/mekong/parts/repository/PartsCatalogRepositoryIT.java` | Integration Test | Kiểm thử JPA Mapping và các truy vấn Spring Data JPA trên PostgreSQL thật với `@Transactional` rollback (5 tests). |
| `src/test/java/com/mekong/parts/controller/PartCatalogControllerIT.java` | Integration Test | Kiểm thử tích hợp toàn diện REST API qua MockMvc trên PostgreSQL thật với dữ liệu thực tế (7 tests). |

---

## 4. Danh sách REST API hiện có

Các API đã sẵn sàng nhận request trên cổng `8085`:

| Method | Endpoint | Chức năng chính | Controller phụ trách |
| :---: | :--- | :--- | :--- |
| `GET` | `/api/v1/parts/health` | Kiểm tra kết nối PostgreSQL và đếm số lượng bảng thực tế | `DatabaseHealthController.java` |
| `GET` | `/api/v1/parts` | Danh sách phụ tùng phân trang, tìm kiếm theo từ khóa (`keyword`), lọc trạng thái (`status`) và sắp xếp (`sort`) | `PartCatalogController.java` |
| `GET` | `/api/v1/parts/{id}` | Lấy chi tiết thông số, giá vốn, bảo hành và kho theo `UUID` (T02) | `PartCatalogController.java` |
| `GET` | `/api/v1/parts/code/{partNumber}` | Tra cứu thông số và tồn kho nhanh theo mã định danh duy nhất (SKU) | `PartCatalogController.java` |
| `POST` | `/api/v1/parts` | Thêm mới phụ tùng vào danh mục kèm tồn kho ban đầu (T01) | `PartCatalogController.java` |
| `PUT` | `/api/v1/parts/{id}` | Cập nhật thông số, giá vốn, giá bán, vị trí kho phụ tùng (T03) | `PartCatalogController.java` |
| `DELETE` | `/api/v1/parts/{id}` | Ngừng kinh doanh phụ tùng (Soft Delete bảo lưu lịch sử) (T04) | `PartCatalogController.java` |
| `PATCH` | `/api/v1/parts/{id}/status` | Kích hoạt lại / Chuyển đổi trạng thái kinh doanh thương mại (T05) | `PartCatalogController.java` |

> [!TIP]
> Để xem chi tiết tham số query params, ví dụ JSON Request / Response và quy ước mã lỗi (HTTP 200, 400, 404, 500), vui lòng xem tại **[Tài Liệu REST API Danh Mục Phụ Tùng trong README.md](README.md#tài-liệu-rest-api-danh-mục-phụ-tùng-parts-catalog-api-contract)**.

---

## 5. Cấu trúc Cơ sở Dữ liệu (Database Schema)

Database chính: `mekong_parts` (PostgreSQL 17). Toàn bộ 8 bảng được khởi tạo qua các script SQL chuẩn của dự án:

| Tên bảng | Vai trò nghiệp vụ | Trạng thái ánh xạ JPA |
| :--- | :--- | :---: |
| `parts` | Danh mục thông tin phụ tùng gốc (mã, tên, giá nhập, giá bán lẻ, đơn vị, bảo hành, mức an toàn) | **Đã ánh xạ Entity (`Part.java`)** |
| `part_inventory` | Quản lý kho: số lượng thực có, số lượng giữ chỗ, số lượng khả dụng, vị trí kho | **Đã ánh xạ Entity (`PartInventory.java`)** |
| `job_card_parts` | Lưu vết cấp phát và sử dụng phụ tùng cho từng lệnh sửa chữa (Job Card) của Xưởng dịch vụ | *Đã có schema (Chưa map Entity)* |
| `parts_purchase_orders` | Đơn đặt hàng phụ tùng từ Nhà máy / Hãng sản xuất OEM | *Đã có schema (Chưa map Entity)* |
| `parts_po_items` | Danh sách các dòng phụ tùng chi tiết nằm trong đơn đặt hàng hãng | *Đã có schema (Chưa map Entity)* |
| `part_substitutes` | Bảng quan hệ các mã phụ tùng thay thế tương đương khi mã chính hết hàng | *Đã có schema (Chưa map Entity)* |
| `part_counter_sales` | Đơn bán lẻ phụ tùng trực tiếp tại quầy POS cho khách vãng lai | *Đã có schema (Chưa map Entity)* |
| `part_counter_sale_items`| Chi tiết từng phụ tùng bán ra trong đơn hàng bán lẻ tại quầy | *Đã có schema (Chưa map Entity)* |

> [!NOTE]
> Bộ dữ liệu 6.000 mã phụ tùng trong `src/main/resources/data/mekong_parts_6000sp.sql` là **dataset phục vụ môi trường phát triển và kiểm thử (dev/test)**, không phải dữ liệu môi trường Production.

---

## 6. Chức năng chưa triển khai (Backlog)

Dựa trên đối chiếu mã nguồn thực tế, các chức năng sau thuộc phân hệ Spare Parts **chưa có API** hoặc **chưa triển khai mã nguồn Backend**:

| Nghiệp vụ chưa triển khai | Mô tả chi tiết | Trạng thái hiện tại |
| :--- | :--- | :---: |
| **Thêm / Sửa / Xóa phụ tùng** | Các API `POST /api/v1/parts`, `PUT /api/v1/parts/{id}`, `DELETE /api/v1/parts/{id}` để quản trị viên tạo mới hoặc điều chỉnh thông số phụ tùng | Chưa triển khai API |
| **Nhập kho phụ tùng** | API nhập thêm linh kiện vào kho, tính lại giá vốn bình quân gia quyền và cập nhật vị trí kệ | Chưa triển khai API |
| **Bán lẻ phụ tùng tại quầy POS** | API tạo đơn bán lẻ, trừ kho khả dụng và phát hành hóa đơn tại quầy cho khách vãng lai | Chưa triển khai API |
| **Giữ chỗ & Cấp phát cho Xưởng** | API giữ linh kiện theo Job Card xưởng, chuyển trạng thái từ Giữ chỗ (Reserved) sang Đã xuất kho (Issued) | Chưa triển khai API |
| **Đặt hàng Hãng OEM (Backorder)** | API tự động/thủ công tạo đơn mua hàng gửi sang cổng Hãng (Mockoon :3001) khi tồn kho chạm mức tối thiểu | Chưa triển khai API |

---

## 7. Hướng dẫn Tìm hiểu Nhanh cho Thành viên Mới / AI Agent

* **Muốn tìm hiểu API Contract và định dạng JSON:** Đọc [README.md (Mục API Contract)](README.md#tài-liệu-rest-api-danh-mục-phụ-tùng-parts-catalog-api-contract).
* **Muốn xem luồng nghiệp vụ danh mục (phân trang, batch lookup chống N+1, tính tồn):** Đọc [PartCatalogServiceImpl.java](src/main/java/com/mekong/parts/service/impl/PartCatalogServiceImpl.java).
* **Muốn xem cấu trúc dữ liệu và ràng buộc các cột:** Đọc [Part.java](src/main/java/com/mekong/parts/entity/Part.java) và [PartInventory.java](src/main/java/com/mekong/parts/entity/PartInventory.java).
* **Muốn cài đặt, khởi động và test API từ đầu:** Đọc [README.md (Mục Quickstart for QA)](README.md#hướng-dẫn-cài-đặt-chạy-và-kiểm-thử-backend-dành-cho-qa-quickstart-for-qa).
* **Muốn xem các kịch bản kiểm thử (test cases):** Đọc [PartCatalogServiceUnitTest.java](src/test/java/com/mekong/parts/service/PartCatalogServiceUnitTest.java) và [PartCatalogControllerIT.java](src/test/java/com/mekong/parts/controller/PartCatalogControllerIT.java).

---

## 8. Quy tắc Cập nhật Tài liệu

> **BẮT BUỘC ĐỐI VỚI DEVELOPER:**
> Khi bổ sung hoặc thay đổi chức năng, Developer phải cập nhật `FEATURES.md` trong cùng commit với source code để tài liệu luôn phản ánh đúng trạng thái thực tế.
