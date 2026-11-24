# Mekong Auto 3S — Spare Parts Backend Service (FEATURES.md)

Tài liệu tra cứu nhanh kiến trúc, chức năng, danh mục file và trạng thái triển khai của phân hệ **Spare Parts Backend**.
> **Mục tiêu:** Giúp thành viên mới và AI coding assistant nắm bắt toàn bộ module trong 1–2 phút mà không phải đọc toàn bộ mã nguồn.

---

## 1. Tổng quan Module

* **Tên module:** Spare Parts Backend Service (`parts-service`).
* **Công nghệ cốt lõi:** Java 21, Spring Boot 3.4.x, Spring Data JPA / Hibernate (`ddl-auto: validate`), Bean Validation (Hibernate Validator), PostgreSQL 17, HikariCP, Maven.
* **Cổng dịch vụ (Port):** `8085`.
* **Phạm vi nghiệp vụ:**
  * Quản lý Danh mục phụ tùng xe chính hãng (Parts Catalog) & Nghiệp vụ Catalog CRUD (Thêm, sửa, ngừng kinh doanh, kích hoạt lại).
  * Quản lý Kho linh kiện & Tồn kho phụ tùng (`quantityOnHand`, `quantityReserved`, `quantityAvailable`, `warehouseLocation`).
  * Định mức an toàn và tính toán trạng thái tồn kho chuẩn hóa (`stockStatus`).
  * Nghiệp vụ Nhập kho phụ tùng (Stock Inbound): cập nhật số lượng tồn vật lý, tính giá vốn bình quân gia quyền và khóa bi quan (Pessimistic Locking) chống race condition.
  * Nghiệp vụ Xuất kho & Giữ chỗ phụ tùng cho Xưởng dịch vụ (Stock Outbound & Reservation): kiểm tra khả dụng, giữ chỗ All-or-Nothing, giải phóng giữ chỗ, xuất kho vật lý an toàn chống deadlock.
  * Nghiệp vụ Đặt hàng bù (Backorder): tạo đơn mua bù từ hãng OEM cho Job Card và quản lý danh sách đơn bù toàn kho.
  * Cung cấp REST API cho cổng Nhân viên (Staff Portal) và tích hợp các phân hệ Dịch vụ xưởng (Workshop) & Bán lẻ (Counter Sales).
* **Trạng thái triển khai hiện tại:**
  * **Feature 1 & Feature 2 (Parts Catalog & Catalog CRUD):** ĐÃ HOÀN THÀNH & QA PASS (Entity, Repository, DTO, Service, REST Controller, Thêm/Sửa/Ngừng kinh doanh T01–T05, bộ Unit & Integration Tests độc lập).
  * **Feature 2C (Nhập kho & Tồn kho phụ tùng):** ĐÃ HOÀN THÀNH (TASK 2C.1–2C.11 hoàn thiện migration `007_parts_stock_transactions.sql`, Entity, Repository, kích hoạt API nhập kho thật `POST /api/v1/parts/{id}/stock-in` và preview `POST /api/v1/parts/{id}/stock-in/preview`; 107 tests PASS 100%).
  * **Feature 2D (Xuất kho & Cấp phát phụ tùng cho Xưởng - Stock Outbound):** ĐÃ HOÀN THÀNH TASK V01, V02, V03B, V03C, V03D & V04:
    * TASK V01: Ánh xạ JPA Entity `JobCardPart`, enum 7 trạng thái `JobCardPartStatus`, `JobCardPartResponseDTO`, Spring Data JPA `JobCardPartRepository`.
    * TASK V02: Service `JobCardOutboundService`, DTO xem trước `JobCardOutboundPreviewDTO`, `JobCardPartPreviewItemDTO` và REST Controller cung cấp API tra cứu phụ tùng `GET /api/v1/parts/job-cards/{jobCardId}` cùng API xem trước cấp phát an toàn `GET/POST /api/v1/parts/job-cards/{jobCardId}/preview`.
    * TASK V03B: Hoàn thiện migration `008_parts_reservations.sql` (bảng `part_reservations` và `part_reservation_items`), triển khai API giữ chỗ All-or-Nothing `POST /api/v1/parts/job-cards/{jobCardId}/reserve` với khóa bi quan (`PESSIMISTIC_WRITE`) theo thứ tự định danh chống deadlock, hỗ trợ Idempotency Retry và bảo vệ vượt tồn kho.
    * TASK V03C: Hoàn thiện migration `009_parts_reservation_partial_issue.sql` (thêm `quantity_issued`), triển khai API giải phóng giữ chỗ `POST /api/v1/parts/job-cards/{jobCardId}/release` (giảm `quantity_reserved`, không đổi `quantity_on_hand`, giải phóng chính xác lượng chưa xuất khi xuất một phần, idempotent, chống deadlock canonical lock order).
    * TASK V03D: Mở rộng API Reserve hỗ trợ Atomic Reservation Replacement khi Workshop tăng `quotationVersion`.
    * TASK V04: Hoàn thiện migration `010_parts_outbound_issues.sql` (bảng `part_outbound_issues` và `part_outbound_issue_items`), triển khai API xuất kho thực tế `POST /api/v1/parts/job-cards/{jobCardId}/issue`, trừ tồn vật lý `quantity_on_hand` và tồn giữ chỗ `quantity_reserved`, tăng `quantity_issued`, ghi nhật ký biến động kho `part_stock_transactions` (`OUTBOUND_WORKSHOP`), chuyển trạng thái reservation sang `FULFILLED` khi xuất đủ hoặc giữ `ACTIVE` khi xuất một phần, Idempotency bền vững chống xuất kho trùng lặp theo `requestId`, chuẩn hóa thứ tự khóa toàn hệ thống (Reservation $\rightarrow$ Inventory theo partId tăng dần) triệt tiêu 100% nguy cơ deadlock; 209 tests PASS 100% trên PostgreSQL 17 thật.
  * **Feature 2E (Đặt hàng bù phụ tùng - Backorder):** ĐÃ HOÀN THÀNH TASK V06 (Tạo & tra cứu Backorder theo Job Card và danh sách toàn kho gắn `target_job_card_id`).

---

## 2. Chức năng và Trạng thái Triển khai

| Chức năng | Mô tả ngắn | API (nếu có) | File liên quan | Trạng thái |
| :--- | :--- | :--- | :--- | :---: |
| **Kết nối PostgreSQL thật & Health Check** | Kết nối database `mekong_parts` qua Docker, kiểm tra tình trạng kết nối và số lượng bảng thực tế trong schema public | `GET /api/v1/parts/health` | `DatabaseHealthController.java`, `application.yml` | **ĐÃ HOÀN THÀNH** |
| **Parts Catalog: Danh sách, phân trang & tìm kiếm** | Lấy danh mục phụ tùng phân trang LIMIT/OFFSET tại database, tìm kiếm linh hoạt theo từ khóa trong mã hoặc tên phụ tùng, sắp xếp đa trường | `GET /api/v1/parts` | `PartCatalogController.java`, `PartCatalogServiceImpl.java`, `PartRepository.java` | **ĐÃ HOÀN THÀNH** |
| **Catalog CRUD: Thêm mới phụ tùng (T01)** | Thêm phụ tùng mới vào danh mục, kiểm tra trùng SKU, check retailPrice >= unitCost, khởi tạo vị trí kho và tồn kho ban đầu | `POST /api/v1/parts` | `CreatePartRequestDTO.java`, `PartCatalogController.java`, `PartCatalogServiceImpl.java` | **ĐÃ HOÀN THÀNH (T01)** |
| **Catalog CRUD: Tra cứu chi tiết theo UUID (T02)** | Lấy thông số kỹ thuật, giá vốn, giá bán lẻ, thời hạn bảo hành, vị trí kho và số lượng tồn theo UUID phụ tùng | `GET /api/v1/parts/{id}` | `PartCatalogController.java`, `PartCatalogServiceImpl.java`, `PartRepository.java` | **ĐÃ HOÀN THÀNH (T02)** |
| **Catalog CRUD: Cập nhật phụ tùng (T03)** | Chỉnh sửa tên, đơn vị, giá vốn, giá niêm yết, thời hạn bảo hành, định mức an toàn, vị trí lưu kho | `PUT /api/v1/parts/{id}` | `UpdatePartRequestDTO.java`, `PartCatalogController.java`, `PartCatalogServiceImpl.java` | **ĐÃ HOÀN THÀNH (T03)** |
| **Catalog CRUD: Ngừng kinh doanh (T04)** | Ngừng kinh doanh phụ tùng (Soft Delete), bảo lưu toàn bộ lịch sử kho và đơn hàng cũ an toàn tuyệt đối | `DELETE /api/v1/parts/{id}` | `PartCommercialStatus.java`, `PartCatalogController.java`, `PartCatalogServiceImpl.java` | **ĐÃ HOÀN THÀNH (T04)** |
| **Catalog CRUD: Kích hoạt lại / Lọc trạng thái (T05)** | Mở bán lại phụ tùng và hỗ trợ lọc danh mục theo trạng thái ACTIVE / DISCONTINUED | `PATCH /api/v1/parts/{id}/status` | `PartCommercialStatus.java`, `PartCatalogController.java`, `PartCatalogServiceImpl.java` | **ĐÃ HOÀN THÀNH (T05)** |
| **Tra cứu chi tiết theo mã phụ tùng (SKU)** | Tra cứu nhanh theo mã định danh duy nhất (`partNumber`) phục vụ quét barcode và bán lẻ tại quầy POS | `GET /api/v1/parts/code/{partNumber}` | `PartCatalogController.java`, `PartCatalogServiceImpl.java`, `PartRepository.java` | **ĐÃ HOÀN THÀNH** |
| **Tính toán tồn kho & Chống N+1 query** | Tính toán tự động `quantityAvailable` và trạng thái `stockStatus`; gom batch lookup danh sách kho bằng một truy vấn `IN (...)` cố định 2 queries / request | Nghiệp vụ nội bộ | `PartCatalogServiceImpl.java`, `PartInventoryRepository.java`, `StockStatus.java` | **ĐÃ HOÀN THÀNH** |
| **Chuẩn hóa API Envelope & Bắt lỗi toàn cục** | Đóng gói JSON chuẩn hóa `ApiResponse<T>`, bắt lỗi tập trung (400, 404, 500) kèm timestamp và thông điệp tiếng Việt | Dùng chung | `ApiResponse.java`, `GlobalExceptionHandler.java`, `ResourceNotFoundException.java` | **ĐÃ HOÀN THÀNH** |
| **Cấu hình CORS nội bộ** | Cho phép các cổng Frontend phát triển nội bộ (`3000`, `5173`, `5174`) gọi API | Cấu hình | `CorsConfig.java` | **ĐÃ HOÀN THÀNH** |
| **Bộ kiểm thử Catalog (CI)** | 22 Unit Tests (Surefire độc lập) + 14 Integration Tests (Failsafe kết nối PostgreSQL 17 thật) | Kiểm thử | `src/test/java/com/mekong/parts/**` | **ĐÃ HOÀN THÀNH** |
| **Stock Inbound DTO & Validation** | Định nghĩa `StockInboundRequestDTO` (validate `@Min(1)`, `@DecimalMin("0.0")`, `@Size(max=64)`) và `StockInboundResponseDTO` | Không (DTO tầng dữ liệu) | `StockInboundRequestDTO.java`, `StockInboundResponseDTO.java` | **ĐÃ HOÀN THÀNH (TASK 2C.2)** |
| **Pessimistic Locking Repository** | Khóa bi quan `PESSIMISTIC_WRITE` (`FOR NO KEY UPDATE`) trên `Part` và `PartInventory` chống race condition khi nhập kho đồng thời | Không (Tầng Repository) | `PartRepository.java`, `PartInventoryRepository.java` | **ĐÃ HOÀN THÀNH (TASK 2C.2)** |
| **Công thức Giá vốn Bình quân Gia quyền** | Hàm thuần `StockCostCalculator` tính giá vốn bình quân gia quyền (Scale 2, `RoundingMode.HALF_UP`), kiểm tra ràng buộc `newCost <= retailPrice` (`CK_parts_retail_price`) và chống tràn số nguyên | Nghiệp vụ nội bộ | `StockCostCalculator.java` | **ĐÃ HOÀN THÀNH (TASK 2C.3A)** |
| **Service Nhập kho & Lưu vết Giao dịch (StockInboundService)** | Nghiệp vụ nhập kho toàn diện: tính thử (`previewStockInbound`) và nhập kho thật (`importStock`) với thứ tự khóa `Part -> PartInventory`, cập nhật `quantity_on_hand`, tính lại giá vốn bình quân gia quyền, ghi log lịch sử `part_stock_transactions` và chống nhập trùng lặp `referenceNumber` | Nghiệp vụ nội bộ | `StockInboundService.java`, `StockInboundServiceImpl.java`, `PartStockTransactionRepository.java` | **ĐÃ HOÀN THÀNH (TASK 2C.9)** |
| **Tra cứu tồn kho đa tiêu chí (Inventory View)** | Tra cứu danh sách tồn kho có lọc theo trạng thái (`status`), vị trí kệ kho (`location`), từ khóa (`keyword`), phân trang và sắp xếp đa trường | `GET /api/v1/parts/inventory` | `PartInventoryController.java`, `PartInventoryServiceImpl.java` | **ĐÃ HOÀN THÀNH (TASK 2C.4)** |
| **Cảnh báo thiếu hụt linh kiện / Sắp hết hàng** | Báo cáo danh sách phụ tùng chạm ngưỡng an toàn (`quantityAvailable <= minSafetyStock`) phục vụ lập kế hoạch mua hàng và cảnh báo dashboard | `GET /api/v1/parts/inventory/low-stock` | `PartInventoryController.java`, `PartInventoryServiceImpl.java` | **ĐÃ HOÀN THÀNH (TASK 2C.4)** |
| **API Tính trước Nhập kho (Stock Inbound Preview)** | Endpoint tính toán mô phỏng kết quả nhập kho, số lượng tồn mới và giá vốn dự kiến mà không ghi dữ liệu database | `POST /api/v1/parts/{id}/stock-in/preview` | `StockInboundController.java`, `StockInboundServiceImpl.java` | **ĐÃ HOÀN THÀNH (TASK 2C.9)** |
| **API Nhập kho Phụ tùng (Stock Inbound)** | Endpoint nhận yêu cầu nhập kho, cập nhật tồn kho vật lý, giá vốn bình quân gia quyền và ghi nhận lịch sử giao dịch nguyên tử trong `@Transactional` | `POST /api/v1/parts/{id}/stock-in` | `StockInboundController.java`, `StockInboundServiceImpl.java` | **ĐÃ HOÀN THÀNH (TASK 2C.9)** |
| **Ánh xạ Job Card Parts & Truy vấn Cấp phát (Stock Outbound V01)** | Ánh xạ JPA bảng `job_card_parts`, enum 7 trạng thái, DTO phản hồi và Repository truy vấn vật tư theo lệnh sửa chữa và trạng thái | Nghiệp vụ nội bộ | `JobCardPart.java`, `JobCardPartRepository.java`, `JobCardPartStatus.java`, `JobCardPartResponseDTO.java` | **ĐÃ HOÀN THÀNH (TASK V01)** |
| **Tra cứu danh sách phụ tùng theo Job Card (Stock Outbound V02)** | Lấy toàn bộ danh sách phụ tùng thuộc một lệnh sửa chữa: mã SKU, tên, số lượng yêu cầu, số lượng đã cấp, đơn giá và trạng thái | `GET /api/v1/parts/job-cards/{jobCardId}` | `JobCardOutboundController.java`, `JobCardOutboundServiceImpl.java` | **ĐÃ HOÀN THÀNH (TASK V02)** |
| **Xem trước khả năng cấp phát phụ tùng (Stock Outbound Preview V02)** | Đối chiếu nhu cầu phụ tùng với tồn kho thực tế, phân loại đủ hàng, thiếu hàng, đã cấp phát đủ hoặc chưa duyệt; hoàn toàn không thay đổi dữ liệu database | `GET /api/v1/parts/job-cards/{jobCardId}/preview`<br>`POST /api/v1/parts/job-cards/{jobCardId}/preview` | `JobCardOutboundController.java`, `JobCardOutboundServiceImpl.java` | **ĐÃ HOÀN THÀNH (TASK V02)** |
| **Giữ chỗ phụ tùng All-or-Nothing (Stock Reservation V03B)** | Giữ chỗ phụ tùng khi khách duyệt báo giá với cơ chế All-or-Nothing (thiếu 1 món trả 409 từ chối tất cả), khóa bi quan theo thứ tự canonical chống deadlock, tăng `quantity_reserved`, không đổi `quantity_on_hand`, idempotency retry cùng version | `POST /api/v1/parts/job-cards/{jobCardId}/reserve` | `JobCardOutboundController.java`, `JobCardOutboundServiceImpl.java`, `PartReservationRepository.java`, `008_parts_reservations.sql` | **ĐÃ HOÀN THÀNH (TASK V03B)** |
| **Giải phóng giữ chỗ phụ tùng (Release Reservation V03C)** | Giải phóng phụ tùng khi khách từ chối, hủy báo giá hoặc hủy Job Card; giảm `quantity_reserved` đúng lượng chưa xuất thực tế, không đổi `quantity_on_hand`, idempotent retry, chống deadlock | `POST /api/v1/parts/job-cards/{jobCardId}/release` | `JobCardOutboundController.java`, `JobCardOutboundServiceImpl.java`, `PartReservationRepository.java`, `009_parts_reservation_partial_issue.sql` | **ĐÃ HOÀN THÀNH (TASK V03C)** |
| **Xuất kho thực tế cho Lệnh sửa chữa (Physical Stock Outbound V04)** | Xuất phụ tùng thực tế từ kho cho kỹ thuật viên xưởng: trừ tồn vật lý `quantity_on_hand` và `quantity_reserved`, ghi nhận `part_stock_transactions` (`OUTBOUND_WORKSHOP`), chuyển trạng thái reservation sang `FULFILLED` khi xuất đủ, Idempotency bền vững chống xuất trùng lặp theo `requestId`, khóa bi quan PESSIMISTIC_WRITE canonical order chống deadlock | `POST /api/v1/parts/job-cards/{jobCardId}/issue` | `JobCardOutboundController.java`, `JobCardOutboundServiceImpl.java`, `PartOutboundIssueRepository.java`, `010_parts_outbound_issues.sql` | **ĐÃ HOÀN THÀNH (TASK V04)** |
| **Tạo đơn đặt hàng bù theo Job Card (Backorder Creation V06)** | Tạo đơn đặt hàng bù từ hãng OEM cho Job Card xưởng khi thiếu hàng; validate phụ tùng, liên kết `target_job_card_id`, sinh mã `po_number` duy nhất, Idempotency retry an toàn theo `requestId`, tích hợp Mockoon OEM client lấy `expectedDeliveryDate` | `POST /api/v1/parts/job-cards/{jobCardId}/backorders` | `PartBackorderController.java`, `PartBackorderServiceImpl.java`, `PartPurchaseOrderRepository.java`, `PartPOItemRepository.java`, `OemFactoryClient.java` | **ĐÃ HOÀN THÀNH (TASK V06)** |
| **Tra cứu Backorder theo Job Card (Backorder Query V06)** | Tra cứu tiến độ các đơn đặt hàng bù gắn với một Lệnh sửa chữa cụ thể | `GET /api/v1/parts/job-cards/{jobCardId}/backorders` | `PartBackorderController.java`, `PartBackorderServiceImpl.java` | **ĐÃ HOÀN THÀNH (TASK V06)** |
| **Quản lý danh sách Backorder toàn kho (Backorder List V06)** | Danh sách toàn bộ đơn đặt hàng bù cho màn hình Quản lý Kho của Thủ kho (hỗ trợ lọc theo `orderStatus`) và xem chi tiết theo ID | `GET /api/v1/parts/backorders`<br>`GET /api/v1/parts/backorders/{poId}` | `PartBackorderController.java`, `PartBackorderServiceImpl.java` | **ĐÃ HOÀN THÀNH (TASK V06)** |

---

## 3. Danh sách File và Trách nhiệm

Toàn bộ đường dẫn tương đối tính từ thư mục `backend/parts-service/`:

| Đường dẫn file | Phân loại | Chức năng / Trách nhiệm |
| :--- | :--- | :--- |
| `pom.xml` | Cấu hình | Quản lý dependencies (Spring Boot, JPA, Validation, PostgreSQL, Mockito) và plugin kiểm thử Surefire / Failsafe. |
| `src/main/resources/application.yml` | Cấu hình | Khai báo server port `8085`, cấu hình kết nối PostgreSQL qua biến môi trường, pool HikariCP và `ddl-auto: validate`. |
| `src/main/resources/data/mekong_parts_6000sp.sql` | Dữ liệu Test | Bộ dữ liệu mẫu gồm 6.000 mã phụ tùng Toyota/Lexus và 6.000 bản ghi tồn kho phục vụ dev và test môi trường local. |
| `src/main/java/com/mekong/parts/PartsServiceApplication.java` | Ứng dụng | Điểm khởi chạy (Main Entrypoint) của ứng dụng Spring Boot 3. |
| `src/main/java/com/mekong/parts/controller/DatabaseHealthController.java` | Controller | Endpoint `GET /api/v1/parts/health` xác nhận tình trạng kết nối PostgreSQL và kiểm tra 8 bảng phân hệ phụ tùng. |
| `src/main/java/com/mekong/parts/controller/PartCatalogController.java` | Controller | REST Controller cung cấp các endpoint danh mục: phân trang, chi tiết ID/SKU, tạo mới (T01), cập nhật (T03), ngừng kinh doanh (T04), kích hoạt lại (T05). |
| `src/main/java/com/mekong/parts/controller/PartInventoryController.java` | Controller | REST Controller cung cấp 2 endpoint tra cứu tồn kho cho quản lý kho: tra cứu đa tiêu chí (`/api/v1/parts/inventory`) và cảnh báo thiếu hụt (`/api/v1/parts/inventory/low-stock`). |
| `src/main/java/com/mekong/parts/controller/StockInboundController.java` | Controller | REST Controller cung cấp 2 endpoint nhập kho: tính thử không ghi dữ liệu (`/api/v1/parts/{id}/stock-in/preview`) và nhập kho ghi database thật (`/api/v1/parts/{id}/stock-in`). |
| `src/main/java/com/mekong/parts/controller/JobCardOutboundController.java` | Controller | REST Controller cung cấp các API cấp phát phụ tùng theo Job Card: tra cứu (`/job-cards/{id}`), preview (`/preview`), reserve (`/reserve`), release (`/release`), issue (`/issue`). |
| `src/main/java/com/mekong/parts/controller/PartBackorderController.java` | Controller | REST Controller quản lý đơn đặt hàng bù (Backorder): tạo đơn, tra cứu theo Job Card, danh sách toàn kho và nhận hàng vào kho. |
| `src/main/java/com/mekong/parts/service/PartCatalogService.java` | Service | Interface định nghĩa hợp đồng nghiệp vụ cho danh mục phụ tùng, kho hàng và các thao tác CRUD T01–T05. |
| `src/main/java/com/mekong/parts/service/impl/PartCatalogServiceImpl.java` | Service | Hiện thực hóa nghiệp vụ danh mục: phân trang, chống N+1 query, kiểm tra ràng buộc giá, tạo mới, cập nhật và soft-delete ngừng kinh doanh. |
| `src/main/java/com/mekong/parts/service/PartInventoryService.java` | Service | Interface định nghĩa hợp đồng nghiệp vụ tra cứu tồn kho và cảnh báo thiếu hụt. |
| `src/main/java/com/mekong/parts/service/impl/PartInventoryServiceImpl.java` | Service | Hiện thực hóa nghiệp vụ tra cứu tồn kho: tối ưu 1 query JOIN phân trang bằng EntityManager, lọc status/location/keyword, whitelist sort và map DTO. |
| `src/main/java/com/mekong/parts/service/StockCostCalculator.java` | Service | Lớp hàm thuần tính toán giá vốn bình quân gia quyền (`calculateWeightedAverageCost`), kiểm tra giới hạn giá bán lẻ `CK_parts_retail_price` và chống tràn số nguyên `Integer.MAX_VALUE`. |
| `src/main/java/com/mekong/parts/service/StockInboundService.java` | Service | Interface định nghĩa hợp đồng nghiệp vụ nhập kho: `previewStockInbound` và `importStock`. |
| `src/main/java/com/mekong/parts/service/impl/StockInboundServiceImpl.java` | Service | Hiện thực hóa nghiệp vụ nhập kho: kiểm tra logic, khóa bi quan `Part -> PartInventory`, cập nhật số lượng và giá vốn, chống trùng `referenceNumber`, ghi log vào `part_stock_transactions` trong `@Transactional`. |
| `src/main/java/com/mekong/parts/service/JobCardOutboundService.java` | Service | Interface định nghĩa hợp đồng nghiệp vụ xuất kho phụ tùng xưởng: tra cứu, preview, reserve, release, issue. |
| `src/main/java/com/mekong/parts/service/impl/JobCardOutboundServiceImpl.java` | Service | Hiện thực hóa xuất kho xưởng: batch lookup chống N+1, khóa bi quan chống deadlock, trừ kho vật lý và ghi nhật ký giao dịch. |
| `src/main/java/com/mekong/parts/service/PartBackorderService.java` | Service | Interface định nghĩa nghiệp vụ đặt hàng bù: tạo đơn bù theo Job Card, tra cứu tiến độ, nhận hàng vào kho. |
| `src/main/java/com/mekong/parts/service/impl/PartBackorderServiceImpl.java` | Service | Hiện thực hóa nghiệp vụ Backorder: liên kết OEM client, quản lý vòng đời PO, nhập kho và tự động phân bổ tồn kho. |
| `src/main/java/com/mekong/parts/entity/Part.java` | Entity | Ánh xạ bảng `parts` (UUID, partNumber, partName, unit, unitCost, retailPrice, warrantyMonths, minSafetyStock, transient status). |
| `src/main/java/com/mekong/parts/entity/PartInventory.java` | Entity | Ánh xạ bảng `part_inventory` (inventoryId, partId, warehouseLocation, quantityOnHand, quantityReserved, quantityAvailable). |
| `src/main/java/com/mekong/parts/entity/PartStockTransaction.java` | Entity | Ánh xạ bảng `part_stock_transactions` (transactionId, partId, transactionType, referenceNumber, quantityChanged, unitCost, balanceQuantity, balanceUnitCost, warehouseLocation, performedBy, notes, createdAt). |
| `src/main/java/com/mekong/parts/entity/PartReservation.java` | Entity | Ánh xạ bảng `part_reservations` (reservationId, jobCardId, quotationId, quotationVersion, status, notes, createdAt, updatedAt). |
| `src/main/java/com/mekong/parts/entity/PartReservationItem.java` | Entity | Ánh xạ bảng `part_reservation_items` (itemId, reservationId, partId, partNumber, quantityReserved, quantityIssued). |
| `src/main/java/com/mekong/parts/entity/PartOutboundIssue.java` | Entity | Ánh xạ bảng `part_outbound_issues` (issueId, requestId, jobCardId, quotationId, quotationVersion, reservationId, totalQuantityIssued, performedBy, createdAt). |
| `src/main/java/com/mekong/parts/entity/PartOutboundIssueItem.java` | Entity | Ánh xạ bảng `part_outbound_issue_items` (issueItemId, issueId, reservationItemId, partId, partNumber, quantityIssued, unitCost). |
| `src/main/java/com/mekong/parts/entity/JobCardPart.java` | Entity | Ánh xạ bảng `job_card_parts` (itemId, jobCardId, partId, quantityRequested, quantityIssued, unitPrice, status, issuedBy, issuedAt). |
| `src/main/java/com/mekong/parts/entity/PartPurchaseOrder.java` | Entity | Ánh xạ bảng `parts_purchase_orders` (poId, poNumber, supplierId, orderStatus, totalAmount, expectedDeliveryDate, createdAt). |
| `src/main/java/com/mekong/parts/entity/PartPOItem.java` | Entity | Ánh xạ bảng `parts_po_items` (itemId, poId, partId, quantityOrdered, quantityReceived, unitCost, targetJobCardId). |
| `src/main/java/com/mekong/parts/repository/PartRepository.java` | Repository | Spring Data JPA Repository quản lý bảng `parts` (tìm kiếm theo SKU, tìm kiếm phân trang, và `findByIdForUpdate` với `PESSIMISTIC_WRITE`). |
| `src/main/java/com/mekong/parts/repository/PartInventoryRepository.java` | Repository | Spring Data JPA Repository quản lý bảng `part_inventory` (tra cứu theo partId, batch lookup `findByPartIdIn`, và `findByPartIdForUpdate` với `PESSIMISTIC_WRITE`). |
| `src/main/java/com/mekong/parts/repository/PartStockTransactionRepository.java` | Repository | Spring Data JPA Repository quản lý bảng `part_stock_transactions` (truy vấn theo `partId`, tìm theo `referenceNumber`, kiểm tra trùng lặp `existsByPartIdAndReferenceNumber`). |
| `src/main/java/com/mekong/parts/repository/JobCardPartRepository.java` | Repository | Spring Data JPA Repository quản lý bảng `job_card_parts` (tìm kiếm theo `jobCardId`, theo `status`, theo `partId`). |
| `src/main/java/com/mekong/parts/dto/CreatePartRequestDTO.java` | DTO | Đối tượng nhận dữ liệu yêu cầu thêm mới phụ tùng vào danh mục (validate SKU, tên, giá bán >= giá vốn, số lượng ban đầu). |
| `src/main/java/com/mekong/parts/dto/UpdatePartRequestDTO.java` | DTO | Đối tượng nhận dữ liệu cập nhật phụ tùng (bảo vệ tính bất biến của SKU, cập nhật giá bán, thông số và vị trí kho). |
| `src/main/java/com/mekong/parts/dto/PartCommercialStatus.java` | Enum | Định nghĩa 2 trạng thái kinh doanh thương mại: `ACTIVE` (Đang kinh doanh) và `DISCONTINUED` (Ngừng kinh doanh). |
| `src/main/java/com/mekong/parts/dto/PartSummaryDTO.java` | DTO | Đối tượng truyền tải dữ liệu tóm tắt cho bảng danh mục phụ tùng kèm tồn kho khả dụng, stockStatus và trạng thái kinh doanh. |
| `src/main/java/com/mekong/parts/dto/PartDetailDTO.java` | DTO | Đối tượng truyền tải dữ liệu chi tiết phụ tùng kèm giá vốn nhập kho, vị trí kệ kho, bảo hành và trạng thái kinh doanh. |
| `src/main/java/com/mekong/parts/dto/PartInventoryDTO.java` | DTO | Đối tượng truyền tải dữ liệu tồn kho phụ tùng phục vụ Quản lý Kho: mã, tên, vị trí kệ kho, tồn vật lý, giữ chỗ, khả dụng, mức an toàn và stockStatus. |
| `src/main/java/com/mekong/parts/dto/StockInboundRequestDTO.java` | DTO | Đối tượng nhận dữ liệu yêu cầu nhập kho: `quantity`, `unitCost`, `warehouseLocation`, `referenceNumber`, `notes`, `performedBy` với Bean Validation. |
| `src/main/java/com/mekong/parts/dto/StockInboundResponseDTO.java` | DTO | Đối tượng trả về sau khi nhập kho: `transactionId`, `partId`, `partNumber`, `partName`, số lượng trước/sau, giá vốn cũ/mới, số khả dụng, vị trí kho. |
| `src/main/java/com/mekong/parts/dto/JobCardPartResponseDTO.java` | DTO | Đối tượng truyền tải thông tin phụ tùng trong lệnh sửa chữa: `itemId`, `jobCardId`, `partId`, `partNumber`, `partName`, `unit`, `quantityRequested`, `quantityIssued`, `unitPrice`, `status`. |
| `src/main/java/com/mekong/parts/dto/JobCardOutboundPreviewDTO.java` | DTO | Đối tượng truyền tải tổng quan xem trước cấp phát phụ tùng: tổng số dòng, số dòng đủ điều kiện, đủ hàng, thiếu hàng, đã cấp đủ, canProceedToIssue. |
| `src/main/java/com/mekong/parts/dto/JobCardPartPreviewItemDTO.java` | DTO | Đối tượng chi tiết từng dòng phụ tùng trong xem trước cấp phát: tồn thực tế, tồn giữ chỗ, tồn khả dụng, số lượng thiếu, trạng thái cấp phát. |
| `src/main/java/com/mekong/parts/dto/PageResponse.java` | DTO | Envelope chuẩn hóa dữ liệu phân trang (`content`, `page`, `size`, `totalElements`, `totalPages`, `first`, `last`). |
| `src/main/java/com/mekong/parts/dto/StockStatus.java` | Enum | Định nghĩa 4 trạng thái tồn kho: `IN_STOCK`, `LOW_STOCK`, `OUT_OF_STOCK`, `NO_INVENTORY_RECORD`. |
| `src/main/java/com/mekong/parts/dto/JobCardPartStatus.java` | Enum | Định nghĩa 7 trạng thái phụ tùng trong Job Card: `DRAFT`, `WAITING_APPROVAL`, `APPROVED`, `RESERVED`, `OUT_OF_STOCK`, `ISSUED`, `RETURNED`. |
| `src/main/java/com/mekong/parts/common/response/ApiResponse.java` | Common | Lớp bao đóng phản hồi RESTful chuẩn (`success`, `message`, `data`, `timestamp`). |
| `src/main/java/com/mekong/parts/common/exception/GlobalExceptionHandler.java` | Exception | Xử lý ngoại lệ tập trung: chuyển đổi IllegalArgumentException, ResourceNotFoundException, MethodArgumentNotValidException thành mã lỗi HTTP thích hợp. |
| `src/main/java/com/mekong/parts/common/exception/ResourceNotFoundException.java` | Exception | Ngoại lệ ném ra khi không tìm thấy phụ tùng theo ID hoặc SKU, ánh xạ mã lỗi HTTP 404. |
| `src/main/java/com/mekong/parts/config/CorsConfig.java` | Configuration | Cấu hình CORS cho phép các origin phát triển nội bộ gọi API (`localhost:3000`, `localhost:5173`, `localhost:5174`). |
| `src/test/java/com/mekong/parts/dto/StockInboundRequestDTOValidationTest.java` | Unit Test | Kiểm thử Bean Validation cho `StockInboundRequestDTO` và mapping `StockInboundResponseDTO` (11 tests). |
| `src/test/java/com/mekong/parts/service/StockCostCalculatorUnitTest.java` | Unit Test | Kiểm thử công thức giá vốn bình quân gia quyền: tồn kho = 0, chi phí mới = 0, làm tròn nửa lên, vượt giá bán lẻ, tràn số nguyên (10 tests). |
| `src/test/java/com/mekong/parts/service/StockInboundServiceUnitTest.java` | Unit Test | Kiểm thử tính thử `previewStockInbound`, nhập kho thật `importStock`, thứ tự khóa Part -> PartInventory, kiểm tra chống trùng lặp referenceNumber (9 tests). |
| `src/test/java/com/mekong/parts/controller/StockInboundControllerUnitTest.java` | Unit Test | Kiểm thử REST Controller nhập kho (`/api/v1/parts/{id}/stock-in` và `/preview`) qua MockMvc độc lập (7 tests). |
| `src/test/java/com/mekong/parts/service/PartInventoryServiceUnitTest.java` | Unit Test | Kiểm thử logic nghiệp vụ tra cứu tồn kho, lọc theo status, location, keyword, cảnh báo low-stock và validation phân trang/sắp xếp (9 tests). |
| `src/test/java/com/mekong/parts/controller/PartInventoryControllerUnitTest.java` | Unit Test | Kiểm thử REST Controller tồn kho (`/api/v1/parts/inventory` và `/low-stock`) qua MockMvc độc lập (6 tests). |
| `src/test/java/com/mekong/parts/common/response/ApiResponseUnitTest.java` | Unit Test | Kiểm thử serialization và khởi tạo lớp `ApiResponse` (2 tests). |
| `src/test/java/com/mekong/parts/service/PartCatalogServiceUnitTest.java` | Unit Test | Kiểm thử logic nghiệp vụ Service, phân trang, batching, tính toán stockStatus và các nghiệp vụ CRUD T01–T05 bằng Mockito độc lập (14 tests). |
| `src/test/java/com/mekong/parts/controller/PartCatalogControllerUnitTest.java` | Unit Test | Kiểm thử routing, HTTP status (200, 201, 400, 404) và cấu trúc JSON trả về của Controller CRUD bằng MockMvc độc lập (15 tests). |
| `src/test/java/com/mekong/parts/PartsDatabaseIntegrationIT.java` | Integration Test | Kiểm thử kết nối cơ sở dữ liệu PostgreSQL 17 thật và kiểm tra đủ các bảng phân hệ phụ tùng (bao gồm `part_stock_transactions`) (2 tests). |
| `src/test/java/com/mekong/parts/repository/PartsCatalogRepositoryIT.java` | Integration Test | Kiểm thử JPA Mapping và các truy vấn Spring Data JPA trên PostgreSQL thật với `@Transactional` rollback (5 tests). |
| `src/test/java/com/mekong/parts/controller/PartCatalogControllerIT.java` | Integration Test | Kiểm thử tích hợp toàn diện REST API qua MockMvc trên PostgreSQL thật với dữ liệu thực tế (7 tests). |
| `src/test/java/com/mekong/parts/repository/StockInboundRepositoryLockIT.java` | Integration Test | Kiểm thử cơ chế khóa bi quan `PESSIMISTIC_WRITE` trên PostgreSQL 17 thật và lưu vết giao dịch `part_stock_transactions` (6 tests). |
| `src/test/java/com/mekong/parts/repository/PartInventoryIT.java` | Integration Test | Kiểm thử tra cứu tồn kho, lọc theo `LOW_STOCK` (188 bản ghi), `IN_STOCK` (5.812 bản ghi), tìm kiếm vị trí kệ `KHO-A`, từ khóa `Camry`, cảnh báo sắp hết hàng và sắp xếp trên database thật (7 tests). |
| `src/test/java/com/mekong/parts/service/StockInboundIT.java` | Integration Test | Kiểm thử tích hợp toàn diện Stock Inbound trên PostgreSQL 17 thật: nhập kho thành công, bản ghi lịch sử, chống nhập trùng mã chứng từ, chạy đồng thời chống race condition (6 tests). |
| `src/test/java/com/mekong/parts/entity/JobCardPartMappingUnitTest.java` | Unit Test | Kiểm thử builder, default values, equals/hashCode và giá trị enum của Entity `JobCardPart` (5 tests). |
| `src/test/java/com/mekong/parts/repository/JobCardPartRepositoryIT.java` | Integration Test | Kiểm thử tích hợp `JobCardPartRepository` trên PostgreSQL 17 thật: lưu mới, truy vấn theo jobCardId, lọc theo trạng thái, tra cứu theo partId (4 tests). |
| `src/test/java/com/mekong/parts/service/JobCardOutboundServiceUnitTest.java` | Unit Test | Kiểm thử logic nghiệp vụ Service xuất kho: tra cứu phụ tùng, Job Card rỗng, đủ hàng, thiếu hàng, đã cấp đủ, chưa duyệt (10 tests). |
| `src/test/java/com/mekong/parts/controller/JobCardOutboundControllerUnitTest.java` | Unit Test | Kiểm thử REST Controller xuất kho qua MockMvc độc lập: GET danh sách, GET preview, POST preview và validation UUID (5 tests). |
| `src/test/java/com/mekong/parts/service/JobCardOutboundIT.java` | Integration Test | Kiểm thử tích hợp toàn diện Stock Outbound trên PostgreSQL 17 thật: nhiều dòng, không có dòng, đủ tồn, thiếu tồn, đã xuất đủ, chưa duyệt (8 tests). |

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
| `GET` | `/api/v1/parts/inventory` | Tra cứu tồn kho đa tiêu chí: lọc theo trạng thái (`status`), vị trí kệ (`location`), từ khóa (`keyword`), phân trang và sắp xếp | `PartInventoryController.java` |
| `GET` | `/api/v1/parts/inventory/low-stock` | Báo cáo phụ tùng sắp hết hàng / chạm mức an toàn (`quantityAvailable <= minSafetyStock`) phục vụ cảnh báo và lập kế hoạch mua hàng | `PartInventoryController.java` |
| `POST` | `/api/v1/parts/{id}/stock-in/preview` | Tính thử kết quả nhập kho (số lượng tồn mới, giá vốn bình quân mới) mà không thay đổi database | `StockInboundController.java` |
| `POST` | `/api/v1/parts/{id}/stock-in` | Thực hiện nhập kho phụ tùng, cập nhật số lượng tồn, giá vốn bình quân và ghi lịch sử giao dịch nguyên tử trong database | `StockInboundController.java` |
| `GET` | `/api/v1/parts/job-cards/{jobCardId}` | Tra cứu danh sách phụ tùng thuộc một Lệnh sửa chữa (mã SKU, tên, số lượng yêu cầu, số lượng đã cấp, đơn giá, trạng thái) | `JobCardOutboundController.java` |
| `GET` | `/api/v1/parts/job-cards/{jobCardId}/preview` | Xem trước (Preview) khả năng cấp phát phụ tùng theo tồn kho thực tế (đủ hàng, thiếu hàng, đã cấp đủ, chưa duyệt) an toàn | `JobCardOutboundController.java` |
| `POST` | `/api/v1/parts/job-cards/{jobCardId}/preview` | Hỗ trợ xem trước cấp phát phụ tùng qua phương thức POST theo quy ước API dự án | `JobCardOutboundController.java` |
| `POST` | `/api/v1/parts/job-cards/{jobCardId}/reserve` | Giữ chỗ phụ tùng cho Lệnh sửa chữa khi khách duyệt báo giá (All-or-Nothing, khóa bi quan, chống deadlock) | `JobCardOutboundController.java` |
| `POST` | `/api/v1/parts/job-cards/{jobCardId}/release` | Giải phóng giữ chỗ phụ tùng khi hủy báo giá hoặc hủy Job Card (giảm quantity_reserved an toàn) | `JobCardOutboundController.java` |
| `POST` | `/api/v1/parts/job-cards/{jobCardId}/issue` | Thực hiện xuất kho phụ tùng vật lý cho thợ xưởng, trừ tồn kho và ghi nhật ký giao dịch OUTBOUND_WORKSHOP | `JobCardOutboundController.java` |
| `POST` | `/api/v1/parts/job-cards/{jobCardId}/backorders` | Tạo đơn đặt hàng bù (Backorder) từ hãng OEM khi thiếu phụ tùng cho Job Card | `PartBackorderController.java` |
| `GET` | `/api/v1/parts/job-cards/{jobCardId}/backorders` | Tra cứu danh sách đơn đặt hàng bù gắn với một Lệnh sửa chữa cụ thể | `PartBackorderController.java` |
| `GET` | `/api/v1/parts/backorders` | Tra cứu toàn bộ danh sách đơn đặt hàng bù toàn kho cho Thủ kho (hỗ trợ lọc status) | `PartBackorderController.java` |
| `GET` | `/api/v1/parts/backorders/{poId}` | Tra cứu chi tiết một đơn đặt hàng bù theo mã PO ID | `PartBackorderController.java` |
| `POST` | `/api/v1/parts/backorders/{poId}/receive` | Nhận hàng từ đơn đặt hàng bù từ hãng về kho và tự động phân bổ tồn kho | `PartBackorderController.java` |

> [!TIP]
> Để xem chi tiết tham số query params, ví dụ JSON Request / Response và quy ước mã lỗi (HTTP 200, 201, 400, 404, 409, 500), vui lòng xem tại **[Tài Liệu REST API trong README.md](README.md)**.

---

## 5. Cấu trúc Cơ sở Dữ liệu (Database Schema)

Database chính: `mekong_parts` (PostgreSQL 17). Toàn bộ 13 bảng được quản lý và kiểm toán qua các script SQL chuẩn của dự án:

| Tên bảng | Vai trò nghiệp vụ | Trạng thái ánh xạ JPA |
| :--- | :--- | :---: |
| `parts` | Danh mục thông tin phụ tùng gốc (mã, tên, giá nhập, giá bán lẻ, đơn vị, bảo hành, mức an toàn) | **Đã ánh xạ Entity (`Part.java`)** |
| `part_inventory` | Quản lý kho: số lượng thực có, số lượng giữ chỗ, số lượng khả dụng, vị trí kho | **Đã ánh xạ Entity (`PartInventory.java`)** |
| `part_stock_transactions` | Lưu vết lịch sử giao dịch nhập/xuất kho (số lượng thay đổi, đơn giá, số dư tồn, số dư giá vốn, người thực hiện, chứng từ tham chiếu) | **Đã ánh xạ Entity (`PartStockTransaction.java`)** |
| `part_reservations` | Phiếu giữ chỗ phụ tùng theo Job Card và phiên bản báo giá của Workshop | **Đã ánh xạ Entity (`PartReservation.java`)** |
| `part_reservation_items` | Chi tiết các dòng phụ tùng được giữ chỗ và số lượng đã xuất kho (`quantity_issued`) | **Đã ánh xạ Entity (`PartReservationItem.java`)** |
| `part_outbound_issues` | Phiếu xuất phụ tùng thực tế theo Job Card (kèm `request_id` Idempotency chống xuất trùng) | **Đã ánh xạ Entity (`PartOutboundIssue.java`)** |
| `part_outbound_issue_items` | Chi tiết từng phụ tùng được xuất kho trong phiếu xuất kho thực tế | **Đã ánh xạ Entity (`PartOutboundIssueItem.java`)** |
| `job_card_parts` | Lưu vết cấp phát và sử dụng phụ tùng cho từng lệnh sửa chữa (Job Card) của Xưởng dịch vụ | **Đã ánh xạ Entity (`JobCardPart.java`)** |
| `parts_purchase_orders` | Đơn đặt hàng phụ tùng từ Nhà máy / Hãng sản xuất OEM | **Đã ánh xạ Entity (`PartPurchaseOrder.java`)** |
| `parts_po_items` | Danh sách các dòng phụ tùng chi tiết nằm trong đơn đặt hàng hãng (gắn `target_job_card_id`) | **Đã ánh xạ Entity (`PartPOItem.java`)** |
| `part_substitutes` | Bảng quan hệ các mã phụ tùng thay thế tương đương khi mã chính hết hàng | *Đã có schema (Chưa map Entity)* |
| `part_counter_sales` | Đơn bán lẻ phụ tùng trực tiếp tại quầy POS cho khách vãng lai | *Đã có schema (Chưa map Entity)* |
| `part_counter_sale_items`| Chi tiết từng phụ tùng bán ra trong đơn hàng bán lẻ tại quầy | *Đã có schema (Chưa map Entity)* |

> [!NOTE]
> Bộ dữ liệu 6.000 mã phụ tùng trong `src/main/resources/data/mekong_parts_6000sp.sql` là **dataset phục vụ môi trường phát triển và kiểm thử (dev/test)**, không phải dữ liệu môi trường Production.
> Các bảng lịch sử giao dịch và giữ chỗ được đồng bộ qua các migration: `007_parts_stock_transactions.sql`, `008_parts_reservations.sql`, `009_parts_reservation_partial_issue.sql`, `010_parts_outbound_issues.sql`.

---

## 6. Chức năng đang và chưa triển khai (Backlog)

| Nghiệp vụ | Mô tả chi tiết | Trạng thái hiện tại |
| :--- | :--- | :---: |
| **Catalog CRUD: Thêm / Sửa / Ngừng kinh doanh** | Các API `POST /api/v1/parts`, `PUT /api/v1/parts/{id}`, `DELETE /api/v1/parts/{id}`, `PATCH /api/v1/parts/{id}/status` và giao diện Staff Portal | **ĐÃ HOÀN THÀNH (T01–T05)** |
| **Bán lẻ phụ tùng tại quầy POS** | API tạo đơn bán lẻ (`part_counter_sales`), trừ kho khả dụng (`OUTBOUND_POS`), phát hành hóa đơn tại quầy và giao diện POS quầy | Chưa triển khai (Nhiệm vụ tiếp theo: Thái T06–T10 & Việt V17–V18) |
| **Phụ tùng thay thế (Substitutes)** | Bảng quan hệ `part_substitutes` và API gợi ý phụ tùng tương đương khi hết hàng | Chưa triển khai (Nhiệm vụ Thái T11–T12) |
| **Giữ chỗ & Cấp phát cho Xưởng** | API giữ linh kiện theo Job Card xưởng, chuyển trạng thái từ Giữ chỗ (Reserved) sang Đã xuất kho (Issued) | **ĐÃ HOÀN THÀNH (TASK V01–V04)** |
| **Đặt hàng Hãng OEM (Backorder)** | API tạo đơn đặt hàng bù (Backorder) gắn Job Card, tra cứu tiến độ và nhận hàng tự động giữ chỗ | **ĐÃ HOÀN THÀNH (TASK V06)** |

---

## 7. Hướng dẫn Tìm hiểu Nhanh cho Thành viên Mới / AI Agent

* **Muốn tìm hiểu API Contract và định dạng JSON:** Đọc [README.md (Mục API Contract)](README.md#tài-liệu-rest-api-danh-mục-phụ-tùng-parts-catalog-api-contract).
* **Muốn xem luồng nghiệp vụ danh mục (phân trang, batch lookup chống N+1, CRUD T01–T05):** Đọc [PartCatalogServiceImpl.java](src/main/java/com/mekong/parts/service/impl/PartCatalogServiceImpl.java).
* **Muốn xem API tra cứu tồn kho và cảnh báo thiếu hụt:** Đọc [PartInventoryController.java](src/main/java/com/mekong/parts/controller/PartInventoryController.java) và [PartInventoryServiceImpl.java](src/main/java/com/mekong/parts/service/impl/PartInventoryServiceImpl.java).
* **Muốn xem công thức tính giá vốn bình quân gia quyền và ràng buộc giá:** Đọc [StockCostCalculator.java](src/main/java/com/mekong/parts/service/StockCostCalculator.java).
* **Muốn xem luồng nghiệp vụ nhập kho an toàn và khóa bi quan:** Đọc [StockInboundServiceImpl.java](src/main/java/com/mekong/parts/service/impl/StockInboundServiceImpl.java).
* **Muốn xem luồng xuất kho và giữ chỗ theo Job Card:** Đọc [JobCardOutboundServiceImpl.java](src/main/java/com/mekong/parts/service/impl/JobCardOutboundServiceImpl.java).
* **Muốn xem cấu trúc dữ liệu và ràng buộc các cột:** Đọc [Part.java](src/main/java/com/mekong/parts/entity/Part.java) và [PartInventory.java](src/main/java/com/mekong/parts/entity/PartInventory.java).
* **Muốn cài đặt, khởi động và test API từ đầu:** Đọc [README.md (Mục Quickstart for QA)](README.md#hướng-dẫn-cài-đặt-chạy-và-kiểm-thử-backend-dành-cho-qa-quickstart-for-qa).

---

## 8. Quy tắc Cập nhật Tài liệu

> **BẮT BUỘC ĐỐI VỚI DEVELOPER:**
> Khi bổ sung hoặc thay đổi chức năng, Developer phải cập nhật `FEATURES.md` trong cùng commit với source code để tài liệu luôn phản ánh đúng trạng thái thực tế.
