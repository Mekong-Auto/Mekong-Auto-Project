# MEKONG AUTO 3S — TÀI LIỆU API CHO CÁC PHÂN HỆ TÍCH HỢP (WORKSHOP & FINANCE)

**Dịch vụ cung cấp:** `parts-service` (Spare Parts Backend)  
**Cổng:** `8085` | Base URL: `http://localhost:8085`  
**Đối tượng sử dụng:** Các kỹ sư phát triển phân hệ **Dịch vụ Xưởng (Workshop)**, **Kế toán & Tài chính (Finance)**.

---

## 1. GIỚI HẠN XÁC THỰC VÀ BẢO MẬT HIỆN TẠI

> [!WARNING]
> Hiện tại, các endpoint trong `parts-service` đang mở ở chế độ phát triển nội bộ mạng nội bộ microservices (`permitAll`), hỗ trợ CORS cho các cổng Frontend `3000`, `5173`, `5174`.
> - Dịch vụ chưa kích hoạt Spring Security Filter hoặc JWT Verification bắt buộc trên từng request HTTP.
> - Các thông tin nhân viên thực hiện (`performedBy`, `warehouseStaffId`) hiện được truyền thông qua trường JSON trong body để phục vụ mục đích kiểm toán (Audit Trail).
> - Trong giai đoạn triển khai Production hoặc tích hợp qua API Gateway (cổng `8080`), các yêu cầu phải được đính kèm Header xác thực `Authorization: Bearer <JWT>` và kiểm soát quyền (`ROLE_WAREHOUSE_STAFF`, `ROLE_SERVICE_ADVISOR`).

---

## 2. DANH SÁCH CONTRACT API CHO PHÂN HỆ WORKSHOP (DỊCH VỤ XƯỞNG)

### 2.1 Tra cứu Tồn kho & Khả năng Cấp phát Phụ tùng
- **Endpoint:** `GET /api/v1/parts/job-cards/{jobCardId}/preview`
- **Mục đích:** Khi Cố vấn dịch vụ (Service Advisor) tạo hoặc cập nhật Lệnh sửa chữa, Workshop gọi API này để biết kho có đủ phụ tùng không.
- **Response Structure:**
  ```json
  {
    "success": true,
    "message": "Kiểm tra khả dụng phụ tùng thành công",
    "data": {
      "jobCardId": "3fa85f64-5717-4562-b3fc-2c963f66afa6",
      "allAvailable": true,
      "items": [
        {
          "partNumber": "OIL-5W30-SN",
          "partName": "Dầu nhớt động cơ Mekong 5W-30",
          "quantityRequested": 4,
          "quantityAvailable": 15,
          "shortage": 0
        }
      ],
      "shortages": []
    }
  }
  ```

### 2.2 Giữ chỗ Phụ tùng khi Khách hàng Duyệt Báo giá (Reserve)
- **Endpoint:** `POST /api/v1/parts/job-cards/{jobCardId}/reserve`
- **Thời điểm gọi:** Ngay khi khách hàng đồng ý ký duyệt Báo giá sửa chữa (Quotation).
- **Quy tắc All-or-Nothing:** Kho sẽ chỉ giữ chỗ nếu toàn bộ danh sách phụ tùng đều có đủ tồn khả dụng. Nếu thiếu dù chỉ 1 món, request trả về `409 Conflict` kèm danh sách món thiếu để Workshop biết và lập đơn đặt hàng bù (Backorder).
- **Hỗ trợ Tăng phiên bản Báo giá (Atomic Version Replacement):**
  - Nếu khách đổi báo giá sang phiên bản mới hơn (`quotationVersion: 2`), Workshop cứ gọi lại API này với `quotationVersion: 2`.
  - Backend phụ tùng sẽ tự động hủy phiếu giữ chỗ cũ và chuyển giao số lượng sang phiên bản mới một cách nguyên tử (ACID).
- **Tự động Chuyển giao Hàng đặt bù (Auto-Hold Adoption):**
  - Nếu phụ tùng trong báo giá trước đó đã về kho từ đơn Backorder và đang được giữ ở trạng thái Auto-Hold, Backend sẽ tự động chuyển sang Báo giá chính thức mà không trừ trùng tồn kho.

### 2.3 Giải phóng Giữ chỗ khi Khách hàng Hủy Báo giá (Release)
- **Endpoint:** `POST /api/v1/parts/job-cards/{jobCardId}/release`
- **Thời điểm gọi:** Khách hàng từ chối làm dịch vụ sau khi đã báo giá, hoặc hủy Job Card.
- **Request Body:**
  ```json
  {
    "quotationId": "00000000-0000-0000-0000-000000000001",
    "quotationVersion": 1,
    "reason": "CUSTOMER_DECLINED",
    "notes": "Khách hàng hủy sửa chữa"
  }
  ```

### 2.4 Xuất kho Thực tế cho Kỹ thuật viên Lắp ráp (Issue)
- **Endpoint:** `POST /api/v1/parts/job-cards/{jobCardId}/issue`
- **Thời điểm gọi:** Kỹ thuật viên đến quầy kho nhận phụ tùng để lắp lên xe.
- **Lưu ý Idempotency:** Workshop **BẮT BUỘC TRUYỀN `requestId` (UUID)** duy nhất cho mỗi đợt xuất kho để đảm bảo khi mạng chập chờn gửi lại không bị trừ kho hai lần.

### 2.5 Tạo Đơn đặt hàng bù khi Phụ tùng Thiếu hụt (Backorder)
- **Endpoint:** `POST /api/v1/parts/job-cards/{jobCardId}/backorders`
- **Thời điểm gọi:** Khi kiểm tra tồn kho thấy thiếu hoặc khách hàng đồng ý chờ đặt phụ tùng từ nhà máy.
- **Request Body:**
  ```json
  {
    "requestId": "a0b1c2d3-e4f5-6789-0123-456789abcdef",
    "expectedDeliveryDate": "2026-12-05T00:00:00Z",
    "notes": "Đặt bù phụ tùng cho xe VinFast VF8",
    "items": [
      {
        "partNumber": "OIL-FILTER-VF8",
        "quantity": 1
      }
    ]
  }
  ```

### 2.6 Giải phóng Hàng giữ bù khi Hủy Job Card trước khi Báo giá (Release Backorder Hold)
- **Endpoint:** `POST /api/v1/parts/job-cards/{jobCardId}/backorder-holds/release`
- **Thời điểm gọi:** Xe đang chờ phụ tùng đặt bù về kho, nhưng khách quyết định kéo xe về hoặc không sửa nữa.
- **Mục đích:** Báo cho kho giải phóng quyền ưu tiên của xe này, chuyển số lượng phụ tùng bù đó thành hàng tự do để xưởng cấp cho xe khác hoặc bán lẻ.

---

## 3. HỢP ĐỒNG TÍCH HỢP ĐỀ XUẤT CHO PHÂN HỆ FINANCE (TÀI CHÍNH / KẾ TOÁN)

> [!IMPORTANT]
> **Phân biệt hiện trạng tích hợp:**
> - Phân hệ `parts-service` hiện tại **CHƯA ĐƯỢC TÍCH HỢP TRỰC TIẾP THỜI GIAN THỰC (DIRECT RUNTIME INTEGRATION)** với phân hệ Finance qua API Gateway / Webhook hay Message Broker (Kafka/RabbitMQ).
> - Mục này mô tả **HỢP ĐỒNG TÍCH HỢP ĐỀ XUẤT & ĐIỂM TRUY VẤN KIỂM TOÁN (PROPOSED INTEGRATION CONTRACT & AUDIT ENDPOINTS)** mà `parts-service` đã triển khai sẵn. Phân hệ Finance có thể sử dụng cơ chế Pull Model (gọi REST API định kỳ) để đối soát doanh thu bán lẻ và giá vốn hàng bán, hoặc đăng ký nhận sự kiện khi phân hệ Finance hoàn thiện.

### 3.1 Đối soát Doanh thu Bán lẻ Phụ tùng tại Quầy (POS Sales Audit - Proposed Contract)
- **Endpoint:** `GET /api/v1/parts/counter-sales`
- **Query Params:** `page`, `size`, `sort=createdAt,desc`.
- **Dữ liệu đối soát:** Mã hóa đơn bán lẻ (`saleNumber` dạng `POS-XXXXXXXXXXXXXXXXX`), ID nhân viên bán hàng (`warehouseStaffId`), khách hàng (`customerId`), tổng tiền thanh toán (`totalAmount`), thời điểm lập (`createdAt`).
- **Endpoint xem chi tiết:** `GET /api/v1/parts/counter-sales/{saleId}` trả về danh sách phụ tùng, số lượng, đơn giá xuất bán.
- **Đối soát Mã định danh Giao dịch Client (`requestId`) [PENDING MERGE — PR #56]:**
  * Hóa đơn chi tiết trả về trường `requestId` (chuỗi UUID client, độ dài tối đa 128 ký tự).
  * Phân hệ Finance / Kế toán có thể đối soát chéo 2 chiều giữa mã phiếu kho (`saleNumber`) và mã giao dịch thanh toán quầy (`requestId`), đảm bảo không có rủi ro ghi nhận doanh thu hai lần hoặc đối soát sai lệch khi có hiện tượng retry mạng.

### 3.2 Đối soát Biến động Kho và Chi phí Xuất kho (COGS - Giá vốn hàng bán - Proposed Contract)
- Phân hệ phụ tùng ghi nhận toàn bộ biến động kho vào bảng `part_stock_transactions` với đầy đủ:
  - `transaction_type`: `INBOUND_MANUAL`, `INBOUND_PO`, `OUTBOUND_WORKSHOP`, `OUTBOUND_POS`.
  - `quantity_changed`: Số lượng âm đối với xuất kho, số lượng dương đối với nhập kho.
  - `unit_cost`: Đơn giá vốn bình quân gia quyền tại thời điểm phát sinh giao dịch.
  - `balance_quantity`: Tồn kho vật lý sau khi hạch toán.
