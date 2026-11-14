# BÁO CÁO KẾT QUẢ KIỂM THỬ & NGHIỆM THU (QA REPORT)
**Phân hệ:** Spare Parts Backend Service (`parts-service` - Task 2C: Tra cứu Tồn kho & Kiến trúc Nhập kho An toàn)  
**Nhánh kiểm thử:** `feature/parts-stock-inbound` (tích hợp trên `test/integration`)  
**Cổng dịch vụ:** `8085` | **CSDL:** PostgreSQL 17 (`mekong_parts` - $6.000$ phụ tùng & $6.000$ bản ghi kho)  
**Người thực hiện:** Mai Xuân Hiển — SV10 (Kỹ sư QA / DevOps)  
**Ngày hoàn thành:** 13/11/2026  
**Trạng thái nghiệm thu:** **ĐẠT (PASS 100% — 89/89 Automated Tests & 12/12 Kịch bản API Postman)**

---

## 1. Tóm tắt Phạm vi Kiểm thử

Đợt kiểm thử này nghiệm thu các hạng mục nâng cấp trên nhánh `feature/parts-stock-inbound` theo đúng yêu cầu của Developer:
1. **Kiểm thử tự động (Unit Tests & Integration Tests):** Kiểm tra toàn bộ bộ test mở rộng từ $36$ lên **$89$ bài kiểm thử** (bao gồm kiểm thử thuật toán tính giá vốn bình quân gia quyền `StockCostCalculator`, cơ chế khóa bi quan `PESSIMISTIC_WRITE`, chốt chặn an toàn `StockInboundService`, và tầng Repository/Controller của 2 API tồn kho mới).
2. **Kiểm thử thực tế 2 REST API `GET` mới trên Postman:**
   * `GET /api/v1/parts/inventory`: Tra cứu tồn kho đa tiêu chí, lọc trạng thái (`status`), vị trí kệ kho (`location`), từ khóa (`keyword`), phân trang và sắp xếp.
   * `GET /api/v1/parts/inventory/low-stock`: Cảnh báo danh sách phụ tùng chạm ngưỡng an toàn hoặc hết hàng ($\text{quantityAvailable} \le \text{minSafetyStock}$).
3. **Kiểm thử các trường hợp đặc biệt theo yêu cầu của Dev:** Lọc trạng thái tồn kho, phân trang, truyền tham số đầu vào sai (`400 Bad Request`), kịch bản phụ tùng hết hàng (`OUT_OF_STOCK`) và phụ tùng chưa có bản ghi kho (`NO_INVENTORY_RECORD`).
4. **Tuân thủ giới hạn phạm vi:** Không kiểm thử API `POST` ghi nhập kho thật (do chức năng ghi DB đang được khóa bảo vệ bằng `UnsupportedOperationException` chờ nhóm chốt bảng lịch sử giao dịch kho).

---

## 2. Kết quả Chạy Kiểm thử Tự động (Maven Surefire & Failsafe)

Thực thi lệnh `mvn -pl parts-service -am clean verify` trên container `maven:3.9-eclipse-temurin-21` kết nối trực tiếp vào PostgreSQL 17 (`mekong-postgres-17`):

| Hạng mục kiểm thử | Plugin thực thi | Số lượng Test | Kết quả | Thời gian / Ghi chú |
| :--- | :--- | :---: | :---: | :--- |
| **1. Unit Tests (`*Test.java`)** | `maven-surefire-plugin` | **$63$** | **PASS 100%** | `Failures: 0, Errors: 0, Skipped: 0` |
| — `ApiResponseUnitTest` | Surefire | $2$ | PASS | Kiểm thử chuẩn đóng gói JSON `ApiResponse<T>` |
| — `PartCatalogServiceUnitTest` | Surefire | $10$ | PASS | Logic danh mục, phân trang, chống N+1 query |
| — `PartCatalogControllerUnitTest` | Surefire | $10$ | PASS | Routing & HTTP status 3 API Catalog |
| — `StockInboundRequestDTOValidationTest` | Surefire | $9$ | PASS | Bean Validation DTO nhập kho (`@Min`, `@DecimalMin`, `@Size`) |
| — `StockCostCalculatorUnitTest` | Surefire | $10$ | PASS | Công thức giá vốn bình quân gia quyền, làm tròn `HALF_UP`, chặn vượt giá bán lẻ & tràn số `Integer.MAX_VALUE` |
| — `StockInboundServiceUnitTest` | Surefire | $7$ | PASS | Tính thử `previewStockInbound`, thứ tự khóa `Part -> PartInventory` & chốt chặn `UnsupportedOperationException` |
| — `PartInventoryServiceUnitTest` | Surefire | $9$ | PASS | Nghiệp vụ lọc tồn kho, vị trí kệ, cảnh báo `low-stock` & whitelist sort |
| — `PartInventoryControllerUnitTest` | Surefire | $6$ | PASS | Kiểm thử MockMvc cho 2 endpoint `/inventory` và `/inventory/low-stock` |
| **2. Integration Tests (`*IT.java`)** | `maven-failsafe-plugin` | **$26$** | **PASS 100%** | `Failures: 0, Errors: 0, Skipped: 0` |
| — `PartsDatabaseIntegrationIT` | Failsafe (PostgreSQL 17) | $2$ | PASS | Xác nhận kết nối DB thật & đủ $8$ bảng schema `public` |
| — `PartsCatalogRepositoryIT` | Failsafe (PostgreSQL 17) | $5$ | PASS | Kiểm thử JPA Mapping & truy vấn Catalog với `@Transactional` rollback |
| — `PartCatalogControllerIT` | Failsafe (PostgreSQL 17) | $7$ | PASS | Kiểm thử tích hợp 3 API Catalog trên dữ liệu thật |
| — `StockInboundRepositoryLockIT` | Failsafe (PostgreSQL 17) | $5$ | PASS | Kiểm thử khóa bi quan `PESSIMISTIC_WRITE` (`FOR NO KEY UPDATE`) chống race condition |
| — `PartInventoryIT` | Failsafe (PostgreSQL 17) | $7$ | PASS | Kiểm thử tích hợp lọc `IN_STOCK`, `LOW_STOCK`, `OUT_OF_STOCK`, vị trí kho & cảnh báo trên PostgreSQL 17 |
| **TỔNG CỘNG** | **Surefire + Failsafe** | **$89$** | **PASS 100%** | **`BUILD SUCCESS` (Tổng thời gian: `03:46 min`)** |

---

## 3. Kết quả Kiểm thử Thực tế 2 REST API Mới trên Postman (Port `8085`)

*(Toàn bộ ảnh chụp màn hình JSON Response và bảng trực quan hóa Postman Visualizer được đính kèm đầy đủ trong tài liệu `Test parts-inventory.docx`).*

### 3.1. Nhóm Kịch bản Nghiệp vụ Chính & Lọc Đa tiêu chí (`200 OK`)

| Mã TC | Kịch bản kiểm thử | Endpoint & Tham số gọi trên Postman | Kết quả thực tế ghi nhận | Đánh giá |
| :---: | :--- | :--- | :--- | :---: |
| **TC-01** | **Tra cứu tồn kho cơ bản & phân trang** | `GET /api/v1/parts/inventory?page=0&size=5` | Trả về `200 OK` ($565\text{ ms}$). Hiển thị $5$ mã đầu tiên (`PT-000001` đến `PT-000005`), đầy đủ `warehouseLocation`, `quantityOnHand`, `quantityReserved`, `quantityAvailable`, `minSafetyStock`, `stockStatus`. Phân trang chuẩn xác: `"totalElements": 6000`, `"totalPages": 1200`. | **PASS** |
| **TC-02A** | **Lọc theo trạng thái còn hàng (`IN_STOCK`)** | `GET /api/v1/parts/inventory?status=IN_STOCK&page=0&size=5` | Trả về `200 OK` ($30\text{ ms}$). Tổng số bản ghi khớp: `"totalElements": 5812`, `"totalPages": 1163`. Toàn bộ phụ tùng trả về đều thỏa mãn $\text{quantityAvailable} > \text{minSafetyStock}$ và mang nhãn `"IN_STOCK"`. | **PASS** |
| **TC-02B** | **Lọc theo trạng thái sắp hết hàng (`LOW_STOCK`)** | `GET /api/v1/parts/inventory?status=LOW_STOCK&page=0&size=5` | Trả về `200 OK` ($27\text{ ms}$). Tổng số bản ghi khớp: `"totalElements": 188`, `"totalPages": 38`. Phần tử đầu tiên là `PT-000022` (`[Raize] Bugi Iridium cao cấp - NGK`, kệ `KHO-A-21-K4`, `available: 10`, `minSafetyStock: 10`). Toàn bộ đều thỏa mãn $0 < \text{quantityAvailable} \le \text{minSafetyStock}$. | **PASS** |
| **TC-03** | **Lọc kết hợp Vị trí kệ (`location`) + Từ khóa (`keyword`) + Sắp xếp (`sort`)** | `GET /api/v1/parts/inventory?location=KHO-A&keyword=Camry&sort=quantityAvailable,desc&page=0&size=5` | Trả về `200 OK` ($50\text{ ms}$). Tổng số kết quả khớp: `"totalElements": 110` (`22` trang). Toàn bộ kết quả đều chứa từ khóa `"Camry"`, nằm tại dãy kệ `"KHO-A-*"` và được sắp xếp giảm dần theo số lượng khả dụng (`97`, `95`, `93`, `93`...). | **PASS** |
| **TC-04A** | **Cảnh báo sắp hết hàng mặc định (`/low-stock`)** | `GET /api/v1/parts/inventory/low-stock?page=0&size=5` | Trả về `200 OK` ($55\text{ ms}$), `"message": "Lấy danh sách cảnh báo tồn kho thành công"`, `"totalElements": 188`. Hệ thống tự động ưu tiên sắp xếp tăng dần theo `quantityAvailable` (`PT-000462`, `PT-001910`, `PT-000773`, `PT-002902`, `PT-003772` đều có `"quantityAvailable": 6` nhỏ nhất hiển thị đầu tiên). | **PASS** |
| **TC-04B** | **Cảnh báo sắp hết hàng lọc theo khu vực kho (`location=KHO-A`)** | `GET /api/v1/parts/inventory/low-stock?location=KHO-A&page=0&size=5` | Trả về `200 OK` ($30\text{ ms}$), lọc đúng $33$ mặt hàng chạm ngưỡng cảnh báo tại khu vực `KHO-A` (`"totalElements": 33`, `"totalPages": 7`), dẫn đầu là mã `PT-002902` tại `KHO-A-04-K1` với `"quantityAvailable": 6`. | **PASS** |

---

### 3.2. Nhóm Kịch bản Phụ tùng Hết hàng (`OUT_OF_STOCK`) & Chưa có Bản ghi Kho (`NO_INVENTORY_RECORD`)

| Mã TC | Kịch bản kiểm thử | Cách thức & Đường dẫn kiểm thử | Kết quả thực tế ghi nhận | Đánh giá |
| :---: | :--- | :--- | :--- | :---: |
| **TC-05A** | **Lọc `OUT_OF_STOCK` trên bộ dữ liệu gốc** | `GET /api/v1/parts/inventory?status=OUT_OF_STOCK` | Trả về `200 OK` ($21\text{ ms}$), `"content": []`, `"totalElements": 0` (do $6.000$ mã seed ban đầu đều có tồn khả dụng $> 0$). | **PASS** |
| **TC-05B** | **Lọc `NO_INVENTORY_RECORD` trên màn hình Tồn kho** | `GET /api/v1/parts/inventory?status=NO_INVENTORY_RECORD` | Trả về `200 OK` ($15\text{ ms}$), `"content": []`, `"totalElements": 0`, xử lý an toàn không gây lỗi `500`. | **PASS** |
| **TC-05C** | **Giả lập phụ tùng hết hàng ($\text{quantityAvailable} = 0$) & Kiểm tra đồng bộ cảnh báo** | Tạm thời cập nhật `PT-000001` về `on_hand = 5, reserved = 5` ($\rightarrow \text{available} = 0$), sau đó gọi:<br>1. `GET /api/v1/parts/inventory?status=OUT_OF_STOCK`<br>2. `GET /api/v1/parts/inventory/low-stock?page=0&size=5`<br>*(Đã khôi phục dữ liệu gốc sau khi chụp ảnh)* | 1. API `/inventory?status=OUT_OF_STOCK` lập tức trả về mã `PT-000001` với `"quantityAvailable": 0`, `"stockStatus": "OUT_OF_STOCK"`, `"totalElements": 1`.<br>2. API `/inventory/low-stock` tự động tăng tổng số cảnh báo từ $188$ lên **`"totalElements": 189`** và đẩy `PT-000001` (`OUT_OF_STOCK`) lên vị trí ưu tiên số 1. | **PASS** |

---

### 3.3. Nhóm Kịch bản Kiểm tra Chặn Input Sai (`400 Bad Request`)

| Mã TC | Trường hợp Input sai | Endpoint gọi trên Postman | HTTP Status & Thông điệp phản hồi thực tế | Đánh giá |
| :---: | :--- | :--- | :--- | :---: |
| **TC-06A** | Truyền trạng thái `status` không hợp lệ | `GET /api/v1/parts/inventory?status=UNKNOWN_STATUS` | `400 Bad Request` ($20\text{ ms}$) — `"success": false`, `"message": "Tham số 'status' có giá trị không hợp lệ: 'UNKNOWN_STATUS'"` | **PASS** |
| **TC-06B** | Truyền cột sắp xếp `sort` ngoài danh sách Whitelist | `GET /api/v1/parts/inventory?sort=invalidColumn,asc` | `400 Bad Request` ($9\text{ ms}$) — `"success": false`, `"message": "Trường sắp xếp 'invalidColumn' không hợp lệ. Các trường cho phép: [quantityOnHand, warehouseLocation, retailPrice, quantityReserved, minSafetyStock, quantityAvailable, partName, partNumber]"` | **PASS** |
| **TC-06C** | Kích thước trang vượt giới hạn ($\text{size} > 100$) | `GET /api/v1/parts/inventory?size=150` | `400 Bad Request` ($22\text{ ms}$) — `"success": false`, `"message": "Kích thước trang (size) tối đa cho phép là 100"` | **PASS** |
| **TC-06D** | Chỉ số trang âm ($\text{page} < 0$) | `GET /api/v1/parts/inventory?page=-1` | `400 Bad Request` ($12\text{ ms}$) — `"success": false`, `"message": "Page index must not be less than zero"` | **PASS** |

---

## 4. Kết luận của QA (SV10)

* Toàn bộ **2 REST API tra cứu tồn kho mới** (`GET /api/v1/parts/inventory` và `GET /api/v1/parts/inventory/low-stock`) cùng nền tảng **Service/Repository Nhập kho an toàn** trên nhánh `feature/parts-stock-inbound` hoạt động ổn định, phản hồi cực nhanh ($9\text{ ms} - 55\text{ ms}$), tính toán chính xác trạng thái tồn kho và vượt qua **$89/89$ bài kiểm thử tự động**.
* Tài liệu `README.md` và `FEATURES.md` trong thư mục `backend/parts-service/` được cập nhật rõ ràng, đồng bộ hoàn toàn với mã nguồn.
