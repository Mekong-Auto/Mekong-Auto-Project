# Mekong Auto 3S — Spare Parts Backend Service (FEATURES.md)

Tài liệu tra cứu nhanh kiến trúc, chức năng, danh mục file và trạng thái triển khai của phân hệ **Spare Parts Backend**.
> **Mục tiêu:** Giúp thành viên mới và AI coding assistant nắm bắt toàn bộ module trong 1–2 phút mà không phải đọc toàn bộ mã nguồn.

---

## 1. Tổng quan Module

* **Tên module:** Spare Parts Backend Service (`parts-service`).
* **Công nghệ cốt lõi:** Java 21, Spring Boot 3.5.16, Spring Data JPA / Hibernate (`ddl-auto: validate`), Bean Validation (Hibernate Validator), PostgreSQL 17, HikariCP, Maven.
* **Cổng dịch vụ (Port):** `8085`.
* **Phạm vi nghiệp vụ:** Toàn bộ 6 nhóm nghiệp vụ chính theo đề tài Mekong Auto:
  1. Quản lý Danh mục phụ tùng xe chính hãng (Parts Catalog) & Nghiệp vụ Catalog CRUD (Thêm, sửa, ngừng kinh doanh, kích hoạt lại).
  2. Quản lý Kho linh kiện & Tồn kho phụ tùng (`quantityOnHand`, `quantityReserved`, `quantityAvailable`, `warehouseLocation`), định mức an toàn (`minSafetyStock`) và cảnh báo Low Stock.
  3. Nghiệp vụ Nhập kho phụ tùng (Stock Inbound): tính trước giá vốn bình quân gia quyền và nhập kho vật lý với khóa bi quan (`PESSIMISTIC_WRITE`).
  4. Nghiệp vụ Xuất kho & Giữ chỗ phụ tùng cho Xưởng dịch vụ (Stock Outbound & Reservation): kiểm tra khả dụng, giữ chỗ All-or-Nothing, giải phóng giữ chỗ, xuất kho thực tế theo `requestId` Idempotency.
  5. Nghiệp vụ Đặt hàng bù (Backorder) & Đơn mua OEM thông thường: tạo PO, nhận hàng, và **Cơ chế Backorder Auto-Hold** tự động giữ hàng cho Job Card ngay khi nhập kho.
  6. Nghiệp vụ Bán phụ tùng tại quầy (POS Counter Sales) & Quản lý Mã phụ tùng thay thế tương đương (Part Substitutes).
* **Trạng thái triển khai hiện tại:**
  * **Feature 1 & Feature 2 (Parts Catalog & Catalog CRUD):** ĐÃ HOÀN THÀNH & MERGED vào develop (PR #50 Catalog Fix).
  * **Feature 2C (Nhập kho & Tồn kho phụ tùng):** ĐÃ HOÀN THÀNH (Migration `007_parts_stock_transactions.sql`, API nhập kho và preview giá vốn bình quân gia quyền).
  * **Feature 2D (Xuất kho & Cấp phát phụ tùng cho Xưởng):** ĐÃ HOÀN THÀNH (Migration `008_parts_reservations.sql`, `009_parts_reservation_partial_issue.sql`, `010_parts_outbound_issues.sql`, API Preview, Reserve All-or-Nothing, Release và Issue).
  * **Feature 3 (OEM Purchase Orders):** ĐÃ HOÀN THÀNH & MERGED vào develop (PR #49).
  * **Feature 4 (Part Substitutes):** ĐÃ HOÀN THÀNH & MERGED vào develop (PR #51).
  * **Feature 5 (POS Counter Sales):** ĐÃ HOÀN THÀNH & MERGED vào develop (PR #53). Đã bổ sung Idempotency Hardening (`requestId`, `payload_hash`, advisory transaction lock) tại PR #56 `[PENDING MERGE — PR #56]`.
  * **Feature 6 (Backorder Auto-Hold & Idempotent Release):** ĐÃ HOÀN THÀNH & MERGED vào develop (PR #55 - Migration `015_parts_backorder_holds.sql`, 433/433 tests PASS).

---

## 2. Bảng Thống kê Chi tiết 15 Nhóm Nghiệp vụ & 37 Endpoints

| Nhóm nghiệp vụ | Tên chức năng | Endpoint thực tế | Phương thức | Trạng thái PR |
| :--- | :--- | :--- | :---: | :---: |
| **1. Health Check** | Kiểm tra kết nối Database PostgreSQL 17 | `/api/v1/parts/health` | `GET` | Đã merge (`develop`) |
| **2. Catalog** | Danh sách phụ tùng (Search, Filter, Page) | `/api/v1/parts` | `GET` | Đã merge (`develop`) |
| **2. Catalog** | Chi tiết phụ tùng theo ID (UUID) | `/api/v1/parts/{id}` | `GET` | Đã merge (`develop`) |
| **2. Catalog** | Chi tiết phụ tùng theo mã SKU | `/api/v1/parts/code/{partNumber}` | `GET` | Đã merge (`develop`) |
| **2. Catalog** | Thêm mới phụ tùng chính hãng | `/api/v1/parts` | `POST` | Đã merge (`develop`) |
| **2. Catalog** | Cập nhật thông tin phụ tùng | `/api/v1/parts/{id}` | `PUT` | Đã merge (`develop`) |
| **2. Catalog** | Ngừng kinh doanh phụ tùng (Soft Delete) | `/api/v1/parts/{id}` | `DELETE` | Đã merge (`develop`) |
| **2. Catalog** | Kích hoạt lại kinh doanh phụ tùng | `/api/v1/parts/{id}/status` | `PATCH` | Đã merge (`develop`) |
| **3. Inventory** | Tra cứu tồn kho chi tiết và vị trí kệ kho | `/api/v1/parts/inventory` | `GET` | Đã merge (`develop`) |
| **4. Low Stock** | Cảnh báo tồn kho dưới định mức an toàn | `/api/v1/parts/inventory/low-stock` | `GET` | Đã merge (`develop`) |
| **5. Stock Inbound**| Tính thử giá vốn và tồn kho mới (Preview) | `/api/v1/parts/{id}/stock-in/preview` | `POST` | Đã merge (`develop`) |
| **5. Stock Inbound**| Nhập kho phụ tùng vật lý (Commit) | `/api/v1/parts/{id}/stock-in` | `POST` | Đã merge (`develop`) |
| **6. Job Card Outbound**| Tra cứu danh sách phụ tùng theo Job Card | `/api/v1/parts/job-cards/{jobCardId}` | `GET` | Đã merge (`develop`) |
| **6. Job Card Outbound**| Xem trước khả năng cấp phát phụ tùng (GET) | `/api/v1/parts/job-cards/{jobCardId}/preview` | `GET` | Đã merge (`develop`) |
| **6. Job Card Outbound**| Xem trước cấp phát theo danh sách chỉ định (POST) | `/api/v1/parts/job-cards/{jobCardId}/preview` | `POST` | Đã merge (`develop`) |
| **7. Reserve** | Giữ chỗ phụ tùng Báo giá (All-or-Nothing) | `/api/v1/parts/job-cards/{jobCardId}/reserve` | `POST` | Đã merge (`develop`) |
| **8. Release** | Giải phóng giữ chỗ phụ tùng Báo giá | `/api/v1/parts/job-cards/{jobCardId}/release` | `POST` | Đã merge (`develop`) |
| **9. Issue** | Xuất kho thực tế phụ tùng cho xe (Idempotent) | `/api/v1/parts/job-cards/{jobCardId}/issue` | `POST` | Đã merge (`develop`) |
| **10. Backorder** | Tạo đơn đặt hàng bù (Backorder PO) cho Job Card | `/api/v1/parts/job-cards/{jobCardId}/backorders` | `POST` | Đã merge (`develop`) |
| **10. Backorder** | Danh sách đơn đặt bù theo Job Card | `/api/v1/parts/job-cards/{jobCardId}/backorders` | `GET` | Đã merge (`develop`) |
| **10. Backorder** | Danh sách toàn bộ đơn đặt hàng bù trong kho | `/api/v1/parts/backorders` | `GET` | Đã merge (`develop`) |
| **10. Backorder** | Chi tiết đơn đặt hàng bù | `/api/v1/parts/backorders/{poId}` | `GET` | Đã merge (`develop`) |
| **11. OEM PO** | Tạo đơn mua hàng OEM bổ sung kho | `/api/v1/parts/purchase-orders` | `POST` | Đã merge (`develop`) |
| **11. OEM PO** | Danh sách đơn mua hàng OEM kho | `/api/v1/parts/purchase-orders` | `GET` | Đã merge (`develop`) |
| **11. OEM PO** | Chi tiết đơn mua hàng OEM kho | `/api/v1/parts/purchase-orders/{poId}` | `GET` | Đã merge (`develop`) |
| **11. OEM PO** | Nhận hàng từ đơn mua OEM kho | `/api/v1/parts/purchase-orders/{poId}/receive` | `POST` | Đã merge (`develop`) |
| **12. Substitutes** | Thiết lập quan hệ thay thế phụ tùng | `/api/v1/parts/{partId}/substitutes` | `POST` | Đã merge (`develop`) |
| **12. Substitutes** | Danh sách mã thay thế theo ID | `/api/v1/parts/{partId}/substitutes` | `GET` | Đã merge (`develop`) |
| **12. Substitutes** | Danh sách mã thay thế theo SKU | `/api/v1/parts/code/{partNumber}/substitutes` | `GET` | Đã merge (`develop`) |
| **12. Substitutes** | Cập nhật ghi chú quan hệ thay thế | `/api/v1/parts/{partId}/substitutes/{subId}` | `PUT` | Đã merge (`develop`) |
| **12. Substitutes** | Xóa quan hệ thay thế | `/api/v1/parts/{partId}/substitutes/{subId}` | `DELETE` | Đã merge (`develop`) |
| **13. POS Sales** | Xem trước giỏ hàng bán lẻ tại quầy (Preview) | `/api/v1/parts/counter-sales/preview` | `POST` | Đã merge (`develop` - PR #53) |
| **13. POS Sales** | Xác nhận bán lẻ phụ tùng & trừ kho vật lý | `/api/v1/parts/counter-sales` | `POST` | Đã merge (PR #53) / Idempotency Hardening: [PENDING MERGE — PR #56] |
| **13. POS Sales** | Xem chi tiết phiếu bán lẻ theo ID | `/api/v1/parts/counter-sales/{saleId}` | `GET` | Đã merge (`develop` - PR #53) |
| **13. POS Sales** | Lịch sử phiếu bán lẻ tại quầy | `/api/v1/parts/counter-sales` | `GET` | Đã merge (`develop` - PR #53) |
| **14. Auto-Hold** | Nhận hàng bù & Tự động giữ hàng cho Job Card | `/api/v1/parts/backorders/{poId}/receive` | `POST` | Đã merge (`develop` - PR #55) |
| **15. Release Hold** | Giải phóng số lượng giữ hàng Backorder Hold | `/api/v1/parts/job-cards/{jobCardId}/backorder-holds/release` | `POST` | Đã merge (`develop` - PR #55) |

---

## 3. Cấu trúc Cơ sở Dữ liệu & Migrations Hiện hành

Cơ sở dữ liệu chính: `mekong_parts` (PostgreSQL 17).
Các script migration quản lý tại `Data Mekong-Auto/postgresql/migrations/`:

| File Migration | Nghiệp vụ quản lý | Bảng / Cột tác động |
| :--- | :--- | :--- |
| `005_parts.sql` | Khởi tạo bảng danh mục và tồn kho gốc | `parts`, `part_inventory` |
| `007_parts_stock_transactions.sql` | Lưu vết biến động kho nhập / xuất | `part_stock_transactions` |
| `008_parts_reservations.sql` | Phiếu giữ chỗ theo Báo giá Job Card | `part_reservations`, `part_reservation_items` |
| `009_parts_reservation_partial_issue.sql`| Hỗ trợ xuất kho một phần | Cột `quantity_issued` trong reservation items |
| `010_parts_outbound_issues.sql` | Phiếu xuất kho thực tế cho xưởng | `part_outbound_issues`, `part_outbound_issue_items` |
| `014_parts_commercial_status.sql` | Trạng thái kinh doanh danh mục | Cột `status` trong `parts` (`ACTIVE`/`DISCONTINUED`) |
| `015_parts_backorder_holds.sql` | Giữ hàng bù độc lập & Sổ cái kiểm toán | `part_backorder_holds`, `part_backorder_hold_allocations`, composite constraint `parts_po_items` (Đã merge PR #55) |
| `016_parts_counter_sales_idempotency.sql` | Idempotency POS Counter Sales [PENDING MERGE — PR #56] | Cột `request_id VARCHAR(128)`, `payload_hash CHAR(64)` và partial unique index `uq_part_counter_sales_request_id` trên `part_counter_sales` |

---

## 4. Hướng dẫn Chạy Backend, Kết nối DB & Import Postman

### 4.1 Khởi động Cơ sở dữ liệu PostgreSQL 17 (Docker)
```bash
docker run -d --name mekong-postgres-parts \
  -e POSTGRES_DB=mekong_parts \
  -e POSTGRES_USER=postgres \
  -e POSTGRES_PASSWORD=postgres \
  -p 5434:5432 \
  postgres:17
```

### 4.2 Khởi động Backend `parts-service`
```bash
cd backend/parts-service
mvn spring-boot:run -Dspring-boot.run.arguments="--DB_PORT=5434 --DB_PASSWORD=postgres"
```
Backend sẽ lắng nghe tại: `http://localhost:8085`.

### 4.3 Thực thi Toàn bộ Test Suite & Regression
```bash
cd backend/parts-service
mvn verify -DDB_PORT=5434 -DDB_PASSWORD=postgres
```
*Kết quả:* **443/443 tests PASS (100%)** trên PR #56 (267 Unit Tests + 176 PostgreSQL Integration Tests) / **433/433 tests PASS** trên develop (PR #55).

### 4.4 Hướng dẫn Import Postman
1. Mở Postman Desktop.
2. Chọn **File -> Import...**
3. Kéo thả 2 file sau trong thư mục `backend/parts-service/docs/`:
   - `Spare_Parts.postman_collection.json`
   - `Spare_Parts_Local.postman_environment.json`
4. Chọn Environment **"Mekong Auto - Spare Parts Local Environment"** ở góc phải màn hình Postman và thực hiện các request mẫu.
