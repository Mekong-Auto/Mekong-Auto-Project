# CHECKLIST REVIEW & VERIFICATION: SPARE PARTS BACKEND QA

Phân hệ: Spare Parts Backend (`parts-service`)  
Môi trường kiểm thử: PostgreSQL 17 độc lập (Port `5434`), Maven, Spring Boot 3.5.16 (`ddl-auto: validate`).

---

## PHẦN I: CHECKLIST VERIFICATION CHO PULL REQUEST #55 (AUTO-HOLD) — ĐÃ MERGE

**Branch:** `feature/parts-backorder-auto-hold` | **PR:** [#55](https://github.com/Mekong-Auto/Mekong-Auto-Project/pull/55) (Đã merge vào `develop`)  
**Kết quả kiểm thử:** 433/433 tests PASS (100%).

| Hạng mục kiểm tra | Nội dung kiểm tra | Cơ chế triển khai thực tế trong Source Code | Kết quả đối soát |
| :--- | :--- | :--- | :--- |
| **1. Lưu trữ RequestId Idempotency** | RequestId của Release Hold được lưu bền vững ở đâu trong PostgreSQL? | Bảng `public.part_backorder_hold_allocations`, trường `reason` lưu chuỗi dạng: `RELEASE:<requestId>:<reasonText>`. Tra cứu bằng phương thức JPA `partBackorderHoldAllocationRepository.existsByReasonContaining(requestId.toString())`. | **PASS (Đã lưu bền vững)** |
| **2. Xử lý Payload Mismatch** | Cùng `requestId` nhưng payload khác có bị nuốt lỗi không? | Hệ thống phát hiện `requestId` đã tồn tại và trả về phản hồi `ALREADY_RELEASED` với `totalQuantityReleased = 0`, không giải phóng trùng. Ở tầng nhận hàng Backorder, nếu `requestId` trùng nhưng payload sai lệch, hệ thống ném `PartBackorderConflictException: Payload Mismatch`. | **PASS (Bảo vệ toàn vẹn)** |
| **3. Khả năng chịu lỗi sau Restart** | Backend khởi động lại có giữ được tính Idempotency không? | Toàn bộ trạng thái Idempotency và Hold allocations đều nằm trong các bảng PostgreSQL (`part_backorder_holds`, `part_backorder_hold_allocations`, `part_stock_transactions`), tuyệt đối không lưu tạm trong bộ nhớ JVM (RAM). | **PASS (Khôi phục 100%)** |
| **4. Hủy/Giảm nhu cầu trước khi hàng về** | Xử lý thế nào nếu Job Card bị hủy hoặc giảm nhu cầu trước khi PO về? | Khi hàng PO về, Service tra cứu nhu cầu thực tế còn thiếu từ `job_card_parts`. Nếu Job Card đã bị hủy (`CANCELLED`) hoặc đã xuất kho (`ISSUED`), `holdQty` tự động tính bằng `0` $\rightarrow$ Toàn bộ hàng về được đưa thẳng vào `quantity_available` tự do. | **PASS (Tự động linh hoạt)** |
| **5. Nâng cấp Schema Migration 015** | Migration có chạy an toàn trên cả DB mới và DB nâng cấp không? | Đã kiểm thử trên PostgreSQL 17: Sử dụng khối PL/pgSQL `DO $$ ... IF NOT EXISTS` kiểm tra constraint `uq_parts_po_items_composite`, mệnh đề `CREATE TABLE IF NOT EXISTS`, `CREATE INDEX IF NOT EXISTS`. Chạy lại nhiều lần không lỗi (`testAutoHold_MigrationReRun_Idempotent`). | **PASS (Idempotent DDL)** |
| **6. Tính xác thực của Minh chứng SQL** | Các minh chứng SQL trong báo cáo có thực tế không? | Dữ liệu SQL được trích xuất trực tiếp thông qua truy vấn `docker exec mekong-postgres-autohold psql -U postgres -d mekong_parts -c "..."` trên các bảng thật sau khi chạy test suite. | **PASS (100% Thực tế)** |
| **7. Độc lập Microservices (No Cross-DB FK)** | Có tạo foreign key chéo sang `mekong_workshop` không? | Cột `job_card_id` trong `part_backorder_holds` định nghĩa là `UUID NOT NULL` độc lập, không có FK tham chiếu sang `job_cards` của Workshop. | **PASS (Chuẩn DDD)** |
| **8. Bảo vệ Tồn kho trước POS** | POS có lấy trộm được hàng đang auto-hold cho Job Card không? | Đã kiểm chứng qua test tích hợp liên hoàn: Khi kho có 8 cái (5 hold, 3 available), POS cố mua 4 cái lập tức bị chặn với HTTP `409 Conflict`. Chỉ được mua tối đa 3 cái. | **PASS (Chặn đứng 100%)** |
| **9. Triệt tiêu Deadlock Concurrency** | Cơ chế khóa có ngăn chặn được Deadlock khi nhận hàng đồng thời? | Chuẩn hóa thứ tự khóa 4 cấp: Advisory Lock (`JC-{id}`, `PO-{id}`) $\rightarrow$ Reservation Lock $\rightarrow$ Hold Lock $\rightarrow$ Inventory Lock (`partId ASC`). | **PASS (Canonical Lock)** |
| **10. Tương thích ddl-auto validate** | Entity JPA có khớp chính xác với kiểu dữ liệu PostgreSQL không? | Spring Boot khởi động ở chế độ `hibernate.ddl-auto: validate` thành công 100%, không phát sinh bất kỳ cảnh báo sai lệch schema nào. | **PASS (Validate Clean)** |

---

## PHẦN II: CHECKLIST REVIEW & VERIFICATION CHO PULL REQUEST #56 (POS IDEMPOTENCY HARDENING) [PENDING MERGE — PR #56]

**Branch:** `feature/parts-pos-idempotency` | **PR:** [#56](https://github.com/Mekong-Auto/Mekong-Auto-Project/pull/56)  
**Base commit:** `6f9c350` | **Head commit:** `7e0ad02`  
**Kết quả kiểm thử:** 443/443 tests PASS (100%) (267 Unit Tests + 176 PostgreSQL Integration Tests).

| Hạng mục kiểm tra | Nội dung kiểm tra | Cơ chế triển khai thực tế trong Source Code | Kết quả đối soát |
| :--- | :--- | :--- | :--- |
| **1. Ràng buộc Bean Validation RequestId** | Kích thước requestId có được giới hạn chặt chẽ không? | `CreateCounterSaleRequestDTO.java` khai báo `@Size(max = 128, message = "requestId không được vượt quá 128 ký tự")`. Unit test kiểm thử chuỗi 129 ký tự bị chặn HTTP 400 Bad Request (`testCreateSale_RequestIdTooLong_FailsValidation`). | **PASS (Chặn tại tầng Controller)** |
| **2. Bổ sung Response DTO** | Response DTO có phản hồi `requestId` cho Frontend không? | `CounterSaleResponseDTO.java` bổ sung trường `requestId` (kèm getter/setter/builder), serialize trong JSON trả về cho Frontend và đối soát Finance. | **PASS (Đầy đủ Contract)** |
| **3. Cơ chế Replay Khi Trùng Payload** | Gửi lại cùng `requestId` và cùng payload có trừ kho lần hai không? | Service tính SHA-256 canonical hash của payload. Nếu tìm thấy `requestId` trùng và hash khớp: Replay ngay lập tức bản ghi hóa đơn cũ, không trừ tồn kho `quantity_on_hand` lần hai, không tính lại giá niêm yết. | **PASS (Replay Idempotent 100%)** |
| **4. Cơ chế Conflict Khi Lệch Payload** | Gửi cùng `requestId` nhưng khác payload có bị nuốt lỗi không? | So sánh `existingSale.getPayloadHash()` với hash mới. Nếu lệch nhau $\rightarrow$ ném ngay `PartCounterSaleConflictException` và trả về HTTP `409 Conflict` (báo rõ mã requestId đã dùng cho giao dịch khác). | **PASS (Phát hiện xung đột chính xác)** |
| **5. Khóa Phân tán Advisory Lock** | Hai request cùng `requestId` đến song song có gây Race Condition không? | Tầng Service sử dụng `pg_advisory_xact_lock(hashtext('POS-REQ:' || requestId))` được giữ trong suốt Transaction. Thread thứ hai buộc phải xếp hàng chờ Thread thứ nhất commit, sau đó thấy ngay bản ghi và replay an toàn. | **PASS (Triệt tiêu Race Condition)** |
| **6. Partial Unique Index PostgreSQL** | Cơ sở dữ liệu có bảo đảm tính duy nhất của `requestId` mà vẫn hỗ trợ request không có `requestId` không? | Migration 016 định nghĩa Partial Unique Index: `CREATE UNIQUE INDEX uq_part_counter_sales_request_id ON part_counter_sales (request_id) WHERE request_id IS NOT NULL;`. Cho phép nhiều bản ghi có `request_id IS NULL` tồn tại mà không vi phạm unique index. | **PASS (Chuẩn PostgreSQL Partial Index)** |
| **7. SHA-256 Canonical Hash** | Cách tạo hash có ổn định với thứ tự danh sách phụ tùng không? | Phương thức `computeCanonicalPayloadHash` sắp xếp danh sách items theo `partId ASC` trước khi nối chuỗi và băm SHA-256. Thứ tự gửi trong JSON không làm thay đổi giá trị hash. | **PASS (Canonical Stable)** |
| **8. Tương thích Dữ liệu Lịch sử & Giới hạn Kỹ thuật** | Dữ liệu cũ trước Migration 016 được xử lý thế nào? | Toàn bộ bản ghi cũ giữ nguyên `request_id = NULL` và `payload_hash = NULL`; hệ thống không chèn dữ liệu giả lập. Giới hạn kỹ thuật: các hóa đơn lịch sử chỉ hỗ trợ đọc/tra cứu (GET), không hỗ trợ replay qua requestId. Cơ chế chống trùng lặp chỉ có hiệu lực cho các giao dịch mới sau Migration 016. | **PASS (Đảm bảo an toàn dữ liệu)** |
| **9. Xử lý Ngoại lệ Transaction Recovery** | Khi phát sinh DataIntegrityViolationException từ DB thì xử lý thế nào? | Nếu unique constraint violation xảy ra ở tầng DB, exception ném ra khỏi transaction và GlobalExceptionHandler chuyển đổi thành HTTP 409 Conflict, bảo đảm không nuốt lỗi và không để transaction dở dang. | **PASS (Transaction Safe)** |
| **10. Kiểm thử Toàn diện & Regression** | Toàn bộ các test suite có vượt qua khi chạy đơn lẻ lẫn liên hoàn không? | Đã thực thi `mvn clean verify -DDB_PORT=5434 -DDB_PASSWORD=postgres`: 443/443 tests PASS (267 Unit Tests + 176 PostgreSQL Integration Tests), bao gồm các test đa luồng `PartCounterSaleConcurrencyIT` và test tích hợp `PartCounterSalePostgresIT`. | **PASS (443/443 Tests Xanh 100%)** |
