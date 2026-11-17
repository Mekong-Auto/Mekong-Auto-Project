# BÁO CÁO KẾT QUẢ KIỂM THỬ PHÂN HỆ PHỤ TÙNG (`feature/parts-backend`)

* **Dự án:** Hệ thống quản lý đại lý ô tô 3S (Mekong Auto - DT16)
* **Nhánh kiểm thử:** `feature/parts-backend` (`backend/parts-service` - Cổng `8085`)
* **Cơ sở dữ liệu kiểm thử:** PostgreSQL 17 (`mekong_parts` - 8 bảng, 6.000 mã phụ tùng & 6.000 bản ghi tồn kho)
* **Người thực hiện kiểm thử:** SV10 (Tester / QA)
* **Tài liệu minh chứng đính kèm:** `Test - feature-parts-backend.docx`
* **Kết luận chung:** **ĐẠT 100% (PASS)** trên toàn bộ phạm vi chức năng đã triển khai.

---

## I. KIỂM THỬ TỰ ĐỘNG UNIT TEST & INTEGRATION TEST (MAVEN)

Thực thi bộ kiểm thử tự động của `parts-service` kết nối trực tiếp với container PostgreSQL 17 (`mekong-postgres-17`):

| Mã kiểm thử | Hạng mục kiểm thử | Phạm vi & File kiểm thử | Kết quả thực tế | Trạng thái |
| :--- | :--- | :--- | :--- | :---: |
| **AUTO_PT_01** | **Unit Tests** (Maven Surefire Plugin) | `ApiResponseUnitTest` (2 tests), `PartCatalogServiceUnitTest` (10 tests), `PartCatalogControllerUnitTest` (10 tests) | `Tests run: 22, Failures: 0, Errors: 0, Skipped: 0` | **PASS** |
| **AUTO_PT_02** | **Integration Tests** (Maven Failsafe Plugin trên PostgreSQL 17 thật) | `PartsDatabaseIntegrationIT` (2 tests), `PartsCatalogRepositoryIT` (5 tests), `PartCatalogControllerIT` (7 tests) | `Tests run: 14, Failures: 0, Errors: 0, Skipped: 0` — `BUILD SUCCESS` | **PASS** |
| **AUTO_PT_03** | **Khởi chạy ứng dụng Spring Boot** | `PartsServiceApplication` kết nối PostgreSQL với `ddl-auto: validate` | Khởi động thành công trên cổng `8085` (`Started PartsServiceApplication in 13.514 seconds`) | **PASS** |

---

## II. KIỂM THỬ CHỨC NĂNG REST API TRÊN POSTMAN (HAPPY PATH)

Kiểm thử thực tế các API đã hoàn thành trên dữ liệu 6.000 phụ tùng trong CSDL `mekong_parts`:

| Mã Test | Tên bài kiểm thử | Phương thức & URL | Kết quả thực tế trên Postman | Trạng thái |
| :--- | :--- | :--- | :--- | :---: |
| **TC_PT_01** | Kiểm tra kết nối PostgreSQL thật & Health Check | `GET /api/v1/parts/health` | **`200 OK`** — Trả về `"success": true`, `"database": "mekong_parts"`, `"status": "UP"`, `"tableCount": 8` (đầy đủ 8 bảng). | **PASS** |
| **TC_PT_02** | Lấy danh sách phụ tùng phân trang & sắp xếp giá bán lẻ giảm dần (`API 1`) | `GET /api/v1/parts?page=0&size=5&sort=retailPrice,desc` | **`200 OK`** — Trả về đúng 5 phụ tùng có giá cao nhất xếp giảm dần, `"totalElements": 6000`, `"totalPages": 1200`, `"first": true`, `"last": false`. | **PASS** |
| **TC_PT_03** | Tìm kiếm phụ tùng theo từ khóa tên/mã (`API 1`) | `GET /api/v1/parts?keyword=Corolla&page=0&size=5` | **`200 OK`** — Danh sách trả về lọc đúng các phụ tùng chứa từ khóa `"Corolla"` (VD: `PT-000001`, `PT-000009`). | **PASS** |
| **TC_PT_04** | Tra cứu theo mã phụ tùng ở trạng thái còn hàng `IN_STOCK` (`API 2`) | `GET /api/v1/parts/code/PT-000001` | **`200 OK`** — Trả về `"[Corolla Cross] Bộ má phanh trước chính hãng - Akebono"`, vị trí `"KHO-D-50-K4"`, tồn khả dụng `28` ($> 10$), `"stockStatus": "IN_STOCK"`. | **PASS** |
| **TC_PT_05** | Tra cứu theo mã phụ tùng chạm ngưỡng an toàn `LOW_STOCK` (`API 2`) | `GET /api/v1/parts/code/PT-000022` | **`200 OK`** — Trả về `"[Raize] Bugi Iridium cao cấp - NGK"`, tồn khả dụng `"quantityAvailable": 10` ($\le$ `"minSafetyStock": 10$), tự động gắn nhãn `"stockStatus": "LOW_STOCK"`. | **PASS** |
| **TC_PT_06** | Xem chi tiết phụ tùng theo định danh `UUID` (`API 3`) | `GET /api/v1/parts/757ace36-a22f-48e9-bcfd-dc42b092e9c8` | **`200 OK`** — Trả về đầy đủ thông tin chi tiết của mã `PT-000001` gồm giá vốn `"unitCost": 1350000.00`, giá bán lẻ `"retailPrice": 1850000.00`, bảo hành `"warrantyMonths": 12`. | **PASS** |

---

## III. KIỂM THỬ BẮT LỖI & RÀNG BUỘC DỮ LIỆU ĐẦU VÀO (ERROR HANDLING)

Kiểm thử cơ chế xử lý ngoại lệ của `GlobalExceptionHandler` và kiểm tra tính hợp lệ của tham số:

| Mã Test | Tình huống kiểm thử | Phương thức & URL | Mã HTTP & Thông báo trả về thực tế | Trạng thái |
| :--- | :--- | :--- | :--- | :---: |
| **TC_PT_07A** | Tra cứu mã phụ tùng không tồn tại trong hệ thống | `GET /api/v1/parts/code/PT-999999` | **`404 Not Found`** — `"success": false`, `"message": "Không tìm thấy phụ tùng với mã: PT-999999"`. | **PASS** |
| **TC_PT_07B** | Truyền `id` sai định dạng chuẩn `UUID` | `GET /api/v1/parts/invalid-uuid` | **`400 Bad Request`** — `"success": false`, `"message": "Tham số 'id' có giá trị không hợp lệ: 'invalid-uuid'"`. | **PASS** |
| **TC_PT_07C** | Truyền kích thước trang vượt giới hạn tối đa (`size > 100`) | `GET /api/v1/parts?size=150` | **`400 Bad Request`** — `"success": false`, `"message": "Kích thước trang (size) tối đa cho phép là 100"`. | **PASS** |
| **TC_PT_07D** | Truyền trường sắp xếp (`sort`) không nằm trong danh sách hỗ trợ | `GET /api/v1/parts?sort=fakeColumn,asc` | **`400 Bad Request`** — `"success": false`, `"message": "Trường sắp xếp không hợp lệ: 'fakeColumn'. Các trường được hỗ trợ: [...]"`. | **PASS** |

---

