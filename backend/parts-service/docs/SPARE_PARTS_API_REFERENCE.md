# MEKONG AUTO 3S — SPARE PARTS BACKEND API REFERENCE

**Dịch vụ:** `parts-service`  
**Cổng mặc định:** `8085`  
**Base URL:** `http://localhost:8085`  
**Công nghệ:** Java 21, Spring Boot 3.5.16, PostgreSQL 17, Hibernate (`ddl-auto: validate`)  
**Envelope Response Chuẩn:**
Tất cả các API thành công trả về cấu trúc:
```json
{
  "success": true,
  "message": "Thông báo thành công",
  "data": { ... },
  "timestamp": "2026-11-25T11:40:00"
}
```
Khi có lỗi nghiệp vụ hoặc dữ liệu không hợp lệ:
```json
{
  "success": false,
  "message": "Thông báo chi tiết lỗi",
  "data": null,
  "timestamp": "2026-11-25T11:40:00"
}
```

---

## MỤC LỤC 15 NHÓM NGHIỆP VỤ & 39 ENDPOINTS THỰC TẾ

1. [Database Health Check](#1-database-health-check) (1 API)
2. [Parts Catalog CRUD](#2-parts-catalog-crud) (7 APIs)
3. [Inventory](#3-inventory) (1 API)
4. [Low Stock & Reorder Suggestions](#4-low-stock) (2 APIs)
5. [Stock Inbound](#5-stock-inbound) (2 APIs)
6. [Job Card Preview](#6-job-card-preview) (3 APIs)
7. [Reserve](#7-reserve) (1 API)
8. [Release](#8-release) (1 API)
9. [Issue](#9-issue) (1 API)
10. [Backorder](#10-backorder) (5 APIs)
11. [OEM Purchase Orders](#11-oem-purchase-orders) (4 APIs)
12. [Part Substitutes](#12-part-substitutes) (5 APIs)
13. [POS Counter Sales](#13-pos-counter-sales) (4 APIs)
14. [Backorder Auto-Hold](#14-backorder-auto-hold) (1 API)
15. [Release Backorder Hold](#15-release-backorder-hold) (1 API)

---

## 1. Database Health Check

### 1.1 Kiểm tra kết nối Cơ sở dữ liệu
- **HTTP Method:** `GET`
- **Endpoint:** `/api/v1/parts/health`
- **Mục đích:** Giám sát trạng thái hoạt động kết nối cơ sở dữ liệu PostgreSQL của parts-service.
- **Headers:** `Accept: application/json`
- **Response 200 OK:**
  ```json
  {
    "success": true,
    "message": "Kết nối cơ sở dữ liệu hoạt động bình thường",
    "data": {
      "status": "UP",
      "database": "PostgreSQL 17",
      "timestamp": "2026-11-25T11:40:00"
    }
  }
  ```
- **Tồn kho:** Không thay đổi.
- **Trạng thái:** Đã merge (`origin/develop`).

---

## 2. Parts Catalog CRUD

### 2.1 Danh sách phụ tùng (Tìm kiếm & Phân trang)
- **HTTP Method:** `GET`
- **Endpoint:** `/api/v1/parts`
- **Query Params:**
  - `keyword` (string, optional): Tìm kiếm theo mã SKU (`partNumber`) hoặc tên (`partName`).
  - `status` (string, optional): `ACTIVE`, `DISCONTINUED`, hoặc `ALL`. Mặc định `ACTIVE`.
  - `page` (int, default 0): Chỉ số trang.
  - `size` (int, default 20): Kích thước trang.
  - `sort` (string, default `partNumber,asc`): Sắp xếp.
- **Response 200 OK:**
  ```json
  {
    "success": true,
    "message": "Lấy danh sách phụ tùng thành công",
    "data": {
      "content": [
        {
          "partId": "9e78e888-c107-4125-ac04-92748a6fd217",
          "partNumber": "OIL-5W30-SN",
          "partName": "Dầu nhớt động cơ Mekong 5W-30",
          "unit": "Can 4L",
          "retailPrice": 250000.00,
          "status": "ACTIVE",
          "quantityOnHand": 20,
          "quantityReserved": 5,
          "quantityAvailable": 15,
          "stockStatus": "IN_STOCK"
        }
      ],
      "pageNumber": 0,
      "pageSize": 20,
      "totalElements": 1,
      "totalPages": 1,
      "last": true
    }
  }
  ```
- **Tồn kho:** Không thay đổi.
- **Trạng thái:** Đã merge.

### 2.2 Xem chi tiết phụ tùng theo ID
- **HTTP Method:** `GET`
- **Endpoint:** `/api/v1/parts/{id}`
- **Path Params:** `id` (UUID) - Định danh phụ tùng.
- **Response 200 OK:** `PartDetailDTO` (chứa chi tiết giá vốn `unitCost`, giá bán lẻ `retailPrice`, định mức an toàn `minSafetyStock`, thời gian bảo hành `warrantyMonths`).
- **Response 404 Not Found:** `ResourceNotFoundException`.
- **Trạng thái:** Đã merge.

### 2.3 Xem chi tiết phụ tùng theo mã SKU
- **HTTP Method:** `GET`
- **Endpoint:** `/api/v1/parts/code/{partNumber}`
- **Path Params:** `partNumber` (string) - Mã SKU phụ tùng (case-insensitive).
- **Response 200 OK:** `PartDetailDTO`.
- **Response 404 Not Found:** `ResourceNotFoundException`.
- **Trạng thái:** Đã merge.

### 2.4 Tạo mới phụ tùng
- **HTTP Method:** `POST`
- **Endpoint:** `/api/v1/parts`
- **Request Body (`CreatePartRequestDTO`):**
  ```json
  {
    "partNumber": "SP-00129",
    "partName": "Lọc gió điều hòa",
    "unit": "Cái",
    "unitCost": 120000.00,
    "retailPrice": 180000.00,
    "warrantyMonths": 6,
    "minSafetyStock": 5
  }
  ```
- **Validation:** `partNumber`, `partName`, `unit` không để trống; `retailPrice >= unitCost >= 0`.
- **Response 201 Created:** `PartDetailDTO`.
- **Response 400 Bad Request / 409 Conflict:** Khi mã `partNumber` đã tồn tại.
- **Trạng thái:** Đã merge.

### 2.5 Cập nhật thông tin phụ tùng
- **HTTP Method:** `PUT`
- **Endpoint:** `/api/v1/parts/{id}`
- **Path Params:** `id` (UUID).
- **Request Body (`UpdatePartRequestDTO`):** `partName`, `unit`, `unitCost`, `retailPrice`, `warrantyMonths`, `minSafetyStock`.
- **Response 200 OK:** `PartDetailDTO`.
- **Trạng thái:** Đã merge.

### 2.6 Ngừng kinh doanh phụ tùng (Soft Delete)
- **HTTP Method:** `DELETE`
- **Endpoint:** `/api/v1/parts/{id}`
- **Mục đích:** Chuyển trạng thái sang `DISCONTINUED`.
- **Response 200 OK:** `PartDetailDTO`.
- **Trạng thái:** Đã merge.

### 2.7 Kích hoạt lại phụ tùng
- **HTTP Method:** `PATCH`
- **Endpoint:** `/api/v1/parts/{id}/status`
- **Request Body:** `{"status": "ACTIVE"}`.
- **Response 200 OK:** `PartDetailDTO`.
- **Trạng thái:** Đã merge.

---

## 3. Inventory

### 3.1 Tra cứu danh sách tồn kho
- **HTTP Method:** `GET`
- **Endpoint:** `/api/v1/parts/inventory`
- **Query Params:** `keyword`, `location`, `status`, `page`, `size`, `sort`.
- **Response 200 OK:** Danh sách `PartInventoryDTO` kèm thông tin chi tiết vị trí kệ (`warehouseLocation`), số lượng trên tay (`quantityOnHand`), giữ chỗ (`quantityReserved`), khả dụng (`quantityAvailable`), trạng thái định mức (`IN_STOCK`, `LOW_STOCK`, `OUT_OF_STOCK`).
- **Trạng thái:** Đã merge.

---

## 4. Low Stock

### 4.1 Cảnh báo tồn kho dưới định mức an toàn
- **HTTP Method:** `GET`
- **Endpoint:** `/api/v1/parts/inventory/low-stock`
- **Query Params:** `page`, `size`.
- **Mục đích:** Trả về các phụ tùng có `quantityAvailable <= minSafetyStock` hoặc `quantityAvailable == 0`.
- **Response 200 OK:** Danh sách phụ tùng thiếu hụt phục vụ nhân viên phụ tùng lập đơn đặt hàng bù.
- **Trạng thái:** Đã merge.

---

## 5. Stock Inbound

### 5.1 Xem trước nhập kho (Stock Inbound Preview)
- **HTTP Method:** `POST`
- **Endpoint:** `/api/v1/parts/{id}/stock-in/preview`
- **Path Params:** `id` (UUID) - ID phụ tùng.
- **Request Body (`StockInboundRequestDTO`):**
  ```json
  {
    "quantity": 10,
    "unitCost": 150000.00,
    "referenceNumber": "GRN-20261125-01",
    "warehouseLocation": "KHO-A1-02",
    "notes": "Kiểm tra tính thử giá vốn"
  }
  ```
- **Mục đích:** Tính toán giá vốn bình quân gia quyền dự kiến và tồn kho sau nhập mà không ghi dữ liệu vào PostgreSQL.
- **Response 200 OK:** `StockInboundResponseDTO`.
- **Tồn kho:** Không đổi.
- **Trạng thái:** Đã merge.

### 5.2 Thực hiện Nhập kho (Stock Inbound)
- **HTTP Method:** `POST`
- **Endpoint:** `/api/v1/parts/{id}/stock-in`
- **Path Params:** `id` (UUID).
- **Request Body (`StockInboundRequestDTO`):** Như trên.
- **Khóa dữ liệu:** Khóa bi quan `PESSIMISTIC_WRITE` trên `Part` và `PartInventory`.
- **Ảnh hưởng tồn kho:** `quantityOnHand += quantity`, tính lại `unitCost` theo bình quân gia quyền. Ghi 1 bản ghi vào `part_stock_transactions` loại `INBOUND_MANUAL`.
- **Response 200 OK:** `StockInboundResponseDTO`.
- **Response 409 Conflict:** Trùng lặp `referenceNumber`.
- **Trạng thái:** Đã merge.

---

## 6. Job Card Preview

### 6.1 Tra cứu danh sách phụ tùng của Lệnh sửa chữa
- **HTTP Method:** `GET`
- **Endpoint:** `/api/v1/parts/job-cards/{jobCardId}`
- **Path Params:** `jobCardId` (UUID).
- **Response 200 OK:** Danh sách `JobCardPartResponseDTO` (số lượng yêu cầu, số lượng đã cấp, trạng thái `REQUESTED`, `RESERVED`, `WAITING_PO`, `ISSUED`,...).
- **Trạng thái:** Đã merge.

### 6.2 Xem trước khả năng cấp phát theo Job Card (GET)
- **HTTP Method:** `GET`
- **Endpoint:** `/api/v1/parts/job-cards/{jobCardId}/preview`
- **Mục đích:** Tự động lấy danh sách phụ tùng cần thiết của Job Card từ database để đối soát với tồn khả dụng.
- **Response 200 OK:** `JobCardOutboundPreviewDTO` (`allAvailable: boolean`, danh sách món đủ hàng, danh sách món thiếu hụt `shortages`).
- **Trạng thái:** Đã merge.

### 6.3 Xem trước cấp phát theo danh sách chỉ định (POST)
- **HTTP Method:** `POST`
- **Endpoint:** `/api/v1/parts/job-cards/{jobCardId}/preview`
- **Request Body (`PartReservationRequestDTO`):** Cho phép client gửi danh sách mã phụ tùng và số lượng cụ thể để kiểm tra trước.
- **Response 200 OK:** `JobCardOutboundPreviewDTO`.
- **Trạng thái:** Đã merge.

---

## 7. Reserve

### 7.1 Giữ chỗ phụ tùng theo Báo giá Job Card (All-or-Nothing)
- **HTTP Method:** `POST`
- **Endpoint:** `/api/v1/parts/job-cards/{jobCardId}/reserve`
- **Path Params:** `jobCardId` (UUID).
- **Request Body (`PartReservationRequestDTO`):**
  ```json
  {
    "quotationId": "00000000-0000-0000-0000-000000000001",
    "quotationVersion": 1,
    "notes": "Giữ chỗ theo báo giá duyệt lần 1",
    "items": [
      {
        "partNumber": "OIL-5W30-SN",
        "quantity": 4
      }
    ]
  }
  ```
- **Quy tắc:**
  - All-or-Nothing: Nếu 1 phụ tùng không đủ khả dụng -> Trả về `409 Conflict` kèm danh sách chi tiết `shortages`.
  - Hỗ trợ Atomic Reservation Replacement: Nếu `quotationVersion` mới hơn -> Tự động hủy reservation cũ và chuyển giao số lượng.
  - Tự động nhận diện hàng đang giữ từ Backorder Hold -> Kích hoạt cơ chế Chuyển giao (Adoption) mà không tăng `quantity_reserved` lần hai.
- **Ảnh hưởng tồn kho:** `quantityReserved += quantity`, `quantityAvailable -= quantity`. `quantityOnHand` giữ nguyên.
- **Response 200 OK:** `PartReservationResponseDTO`.
- **Trạng thái:** Đã merge.

---

## 8. Release

### 8.1 Giải phóng giữ chỗ phụ tùng Báo giá
- **HTTP Method:** `POST`
- **Endpoint:** `/api/v1/parts/job-cards/{jobCardId}/release`
- **Path Params:** `jobCardId` (UUID).
- **Request Body (`PartReservationReleaseRequestDTO`):**
  ```json
  {
    "quotationId": "00000000-0000-0000-0000-000000000001",
    "quotationVersion": 1,
    "reason": "CUSTOMER_REJECTED",
    "notes": "Khách từ chối báo giá sửa chữa"
  }
  ```
- **Ảnh hưởng tồn kho:** `quantityReserved -= toRelease`, số lượng phụ tùng chưa xuất kho lập tức trở lại `quantityAvailable`. `quantityOnHand` không đổi.
- **Idempotency:** Replay khi reservation đã `RELEASED` trả về kết quả thành công mà không trừ kho lần hai.
- **Response 200 OK:** `PartReservationReleaseResponseDTO`.
- **Trạng thái:** Đã merge.

---

## 9. Issue

### 9.1 Xuất kho thực tế cho xe tại Xưởng
- **HTTP Method:** `POST`
- **Endpoint:** `/api/v1/parts/job-cards/{jobCardId}/issue`
- **Path Params:** `jobCardId` (UUID).
- **Request Body (`PartOutboundIssueRequestDTO`):**
  ```json
  {
    "requestId": "e1f2a3b4-c5d6-7890-abcd-ef1234567890",
    "quotationId": "00000000-0000-0000-0000-000000000001",
    "performedBy": "11111111-2222-3333-4444-555555555555",
    "notes": "Xuất kho thay nhớt",
    "items": [
      {
        "partNumber": "OIL-5W30-SN",
        "quantity": 4
      }
    ]
  }
  ```
- **Ảnh hưởng tồn kho:**
  - `quantityOnHand -= quantity`
  - `quantityReserved -= quantity`
  - Ghi 1 bản ghi vào `part_stock_transactions` loại `OUTBOUND_WORKSHOP`.
  - Cập nhật số lượng đã xuất `quantity_issued` trong `part_reservation_items` và `job_card_parts`.
- **Idempotency:** Khóa theo `requestId`. Nếu gửi lại cùng `requestId`, trả về phiếu xuất kho đã lưu mà không trừ kho lặp lại.
- **Response 200 OK:** `PartOutboundIssueResponseDTO`.
- **Response 409 Conflict:** Nếu phụ tùng không nằm trong Báo giá hoặc số lượng yêu cầu vượt quá số lượng giữ chỗ còn lại.
- **Trạng thái:** Đã merge.

---

## 10. Backorder

### 10.1 Tạo đơn đặt hàng bù (Backorder PO) cho Job Card
- **HTTP Method:** `POST`
- **Endpoint:** `/api/v1/parts/job-cards/{jobCardId}/backorders`
- **Path Params:** `jobCardId` (UUID).
- **Request Body (`PartBackorderCreateRequestDTO`):**
  ```json
  {
    "requestId": "a0b1c2d3-e4f5-6789-0123-456789abcdef",
    "expectedDeliveryDate": "2026-12-05T00:00:00Z",
    "notes": "Đặt bù phụ tùng thiếu",
    "items": [
      {
        "partNumber": "OIL-5W30-SN",
        "quantity": 5
      }
    ]
  }
  ```
- **Response 201 Created:** `PartBackorderResponseDTO` (PO Number dạng `BO-YYYYMMDD-XXXX`).
- **Trạng thái:** Đã merge.

### 10.2 Danh sách đơn đặt hàng bù theo Job Card
- **HTTP Method:** `GET`
- **Endpoint:** `/api/v1/parts/job-cards/{jobCardId}/backorders`
- **Response 200 OK:** Danh sách các PO đặt bù cho Job Card này.
- **Trạng thái:** Đã merge.

### 10.3 Danh sách toàn bộ đơn đặt hàng bù trong kho
- **HTTP Method:** `GET`
- **Endpoint:** `/api/v1/parts/backorders`
- **Query Params:** `page`, `size`, `status` (`ORDERED_FACTORY`, `IN_TRANSIT`, `RECEIVED`, `CANCELLED`).
- **Response 200 OK:** Phân trang danh sách đơn đặt hàng bù.
- **Trạng thái:** Đã merge.

### 10.4 Chi tiết đơn đặt hàng bù
- **HTTP Method:** `GET`
- **Endpoint:** `/api/v1/parts/backorders/{poId}`
- **Path Params:** `poId` (UUID).
- **Response 200 OK:** `PartBackorderResponseDTO`.
- **Trạng thái:** Đã merge.

### 10.5 Hủy đơn đặt hàng bù (Backorder Cancel - Trước khi hàng về)
- **HTTP Method:** `POST`
- **Endpoint:** `/api/v1/parts/backorders/{poId}/cancel`
- **Path Params:** `poId` (UUID).
- **Request Body (`PartBackorderCancelRequestDTO`, optional):**
  ```json
  {
    "cancelReason": "Khách hàng hủy lệnh sửa chữa",
    "cancelledBy": "c1d2e3f4-1111-2222-3333-444455556666"
  }
  ```
- **Quy tắc nghiệp vụ:**
  - Cho phép hủy khi đơn Backorder đang ở trạng thái `DRAFT` hoặc `ORDERED_FACTORY` -> chuyển `orderStatus` sang `CANCELLED`, lưu `cancelledAt` (UTC) và `cancelReason`.
  - **Idempotent:** Nếu đơn đã ở trạng thái `CANCELLED`, trả về `200 OK` giữ nguyên dữ liệu đã hủy.
  - **409 Conflict:** Từ chối nếu đơn đã chuyển sang `IN_TRANSIT` / `RECEIVED` hoặc nếu `poId` là đơn nhập kho thông thường (`PO-*` không gắn Job Card).
  - Migration: `Data Mekong-Auto/postgresql/migrations/021_parts_backorder_cancel.sql`.
- **Response 200 OK:** `PartBackorderResponseDTO` (`orderStatus: "CANCELLED"`, `cancelledAt`, `cancelReason`).

---

## 11. OEM Purchase Orders

### 11.1 Tạo đơn mua hàng OEM bổ sung kho thông thường
- **HTTP Method:** `POST`
- **Endpoint:** `/api/v1/parts/purchase-orders`
- **Request Body (`CreatePartPurchaseOrderRequestDTO`):**
  ```json
  {
    "requestId": "f1e2d3c4-b5a6-7890-1234-567890abcdef",
    "expectedDeliveryDate": "2026-12-10T00:00:00Z",
    "notes": "Nhập kho định kỳ",
    "items": [
      {
        "partId": "9e78e888-c107-4125-ac04-92748a6fd217",
        "quantityOrdered": 50,
        "unitCost": 180000.00
      }
    ]
  }
  ```
- **Response 201 Created:** `PartPurchaseOrderResponseDTO`.
- **Trạng thái:** Đã merge.

### 11.2 Danh sách đơn mua hàng OEM
- **HTTP Method:** `GET`
- **Endpoint:** `/api/v1/parts/purchase-orders`
- **Query Params:** `status`, `page`, `size`, `sort`.
- **Response 200 OK:** Phân trang danh sách đơn OEM PO.
- **Trạng thái:** Đã merge.

### 11.3 Chi tiết đơn mua hàng OEM
- **HTTP Method:** `GET`
- **Endpoint:** `/api/v1/parts/purchase-orders/{poId}`
- **Response 200 OK:** `PartPurchaseOrderResponseDTO`.
- **Trạng thái:** Đã merge.

### 11.4 Nhận hàng từ đơn mua hàng OEM thông thường
- **HTTP Method:** `POST`
- **Endpoint:** `/api/v1/parts/purchase-orders/{poId}/receive`
- **Request Body (`ReceivePurchaseOrderPartsRequestDTO`):** Danh sách món nhận, số lượng thực nhận, giá vốn.
- **Ảnh hưởng tồn kho:** `quantityOnHand += receivedQty`, cập nhật giá vốn, ghi `part_stock_transactions` loại `INBOUND_PO`.
- **Response 200 OK:** `PartPurchaseOrderResponseDTO`.
- **Trạng thái:** Đã merge.

---

## 12. Part Substitutes

### 12.1 Thiết lập quan hệ thay thế phụ tùng
- **HTTP Method:** `POST`
- **Endpoint:** `/api/v1/parts/{partId}/substitutes`
- **Path Params:** `partId` (UUID) - Mã phụ tùng gốc.
- **Request Body (`CreatePartSubstituteRequestDTO`):**
  ```json
  {
    "substitutePartId": "a1b2c3d4-e5f6-7890-abcd-1234567890ab",
    "bidirectional": true,
    "notes": "Có thể thay thế lẫn nhau cho xe đời 2022-2025"
  }
  ```
- **Validation:** Không cho phép self-substitution (`partId != substitutePartId`).
- **Response 201 Created:** `PartSubstituteDTO`.
- **Response 409 Conflict:** Quan hệ thay thế đã tồn tại.
- **Trạng thái:** Đã merge.

### 12.2 Danh sách phụ tùng thay thế theo ID
- **HTTP Method:** `GET`
- **Endpoint:** `/api/v1/parts/{partId}/substitutes`
- **Response 200 OK:** Danh sách `PartSubstituteDTO` (chứa tên, giá, số lượng tồn khả dụng `availableQuantity`, trạng thái kinh doanh của phụ tùng thay thế).
- **Trạng thái:** Đã merge.

### 12.3 Danh sách phụ tùng thay thế theo mã SKU
- **HTTP Method:** `GET`
- **Endpoint:** `/api/v1/parts/code/{partNumber}/substitutes`
- **Response 200 OK:** Danh sách `PartSubstituteDTO`.
- **Trạng thái:** Đã merge.

### 12.4 Cập nhật ghi chú quan hệ thay thế
- **HTTP Method:** `PUT`
- **Endpoint:** `/api/v1/parts/{partId}/substitutes/{substitutePartId}`
- **Request Body (`UpdatePartSubstituteRequestDTO`):** `{"notes": "Cập nhật tương thích động cơ mới"}`.
- **Response 200 OK:** `PartSubstituteDTO`.
- **Trạng thái:** Đã merge.

### 12.5 Xóa quan hệ thay thế
- **HTTP Method:** `DELETE`
- **Endpoint:** `/api/v1/parts/{partId}/substitutes/{substitutePartId}`
- **Query Params:** `bidirectional` (boolean, default false): Nếu true sẽ xóa cả chiều ngược lại.
- **Response 200 OK:** Thông báo xóa thành công.
- **Trạng thái:** Đã merge.

---

## 13. POS Counter Sales

### 13.1 Xem trước giỏ hàng bán lẻ tại quầy (Preview)
- **HTTP Method:** `POST`
- **Endpoint:** `/api/v1/parts/counter-sales/preview`
- **Request Body (`CounterSalePreviewRequestDTO`):**
  ```json
  {
    "items": [
      {
        "partId": "9e78e888-c107-4125-ac04-92748a6fd217",
        "quantity": 2
      }
    ]
  }
  ```
- **Mục đích:** Tính trước tổng tiền, kiểm tra tồn khả dụng, trả về đơn giá niêm yết hiện hành mà không trừ kho.
- **Response 200 OK:** `CounterSalePreviewResponseDTO` (`allAvailable: boolean`, `totalAmount: BigDecimal`, `items: [...]`).
- **Trạng thái:** Đã merge.

### 13.2 Tạo và xác nhận phiếu bán lẻ (Create Sale)
- **HTTP Method:** `POST`
- **Endpoint:** `/api/v1/parts/counter-sales`
- **Request Body (`CreateCounterSaleRequestDTO`):**
  ```json
  {
    "requestId": "e1f2a3b4-c5d6-4890-abcd-ef1234567890",
    "warehouseStaffId": "d290f1ee-6c54-4b01-90e6-d701748f0851",
    "customerId": "8a7b6c5d-4e3f-4a2b-1c0d-9e8f7a6b5c4d",
    "customerName": "Nguyễn Văn A",
    "customerPhone": "0988111222",
    "notes": "Khách lẻ mua tại quầy",
    "items": [
      {
        "partId": "9e78e888-c107-4125-ac04-92748a6fd217",
        "quantity": 2,
        "expectedUnitPrice": 250000.00
      }
    ]
  }
  ```
- **Khóa dữ liệu & Đồng thời:** 
  - Khóa phân tán PostgreSQL Advisory Lock dựa trên mã băm `requestId`: `pg_advisory_xact_lock(hashtext('POS-REQ:' || requestId))` ngăn chặn 100% race condition khi hai request trùng tới cùng mili-giây.
  - Khóa bi quan `PESSIMISTIC_WRITE` trên `Part` và `PartInventory` theo thứ tự `partId ASC` để triệt tiêu hoàn toàn Deadlock.
- **Ảnh hưởng tồn kho:**
  - `quantityOnHand -= quantity`.
  - `quantityReserved` giữ nguyên.
  - Ghi 1 bản ghi `part_counter_sales` (mã phiếu dạng `POS-XXXXXXXXXXXXXXXXX`, lưu kèm `request_id` và `payload_hash`).
  - Ghi `part_stock_transactions` loại `OUTBOUND_POS`.
- **Response 201 Created:** `CounterSaleResponseDTO` (bao gồm trường `requestId`). Do Controller được định nghĩa `HttpStatus.CREATED`, cả lần tạo mới đầu tiên và các lần Idempotent Replay hợp lệ tiếp theo đều trả về đúng mã trạng thái `201 Created`.
  ```json
  {
    "success": true,
    "message": "Tạo phiếu bán lẻ và xuất kho thành công",
    "data": {
      "saleId": "f438ed5f-1403-4ef8-a6fa-2c44557a158b",
      "saleNumber": "POS-20261125-8FA3",
      "requestId": "e1f2a3b4-c5d6-4890-abcd-ef1234567890",
      "customerId": "8a7b6c5d-4e3f-4a2b-1c0d-9e8f7a6b5c4d",
      "warehouseStaffId": "d290f1ee-6c54-4b01-90e6-d701748f0851",
      "totalAmount": 500000.00,
      "createdAt": "2026-11-25T14:00:00",
      "items": [
        {
          "itemId": "b7c8d9e0-f1a2-3b4c-5d6e-7f8a9b0c1d2e",
          "partId": "9e78e888-c107-4125-ac04-92748a6fd217",
          "partNumber": "OIL-5W30-SN",
          "partName": "Dầu nhớt động cơ Mekong 5W-30",
          "quantity": 2,
          "unitPrice": 250000.00,
          "totalPrice": 500000.00
        }
      ]
    }
  }
  ```
- **Cơ chế Idempotency Hardening [PENDING MERGE — PR #56]:**
  - **Quy tắc độ dài `requestId`:** Tối đa 128 ký tự (`@Size(max = 128)`).
  - **Replay Behavior (Phát lại giao dịch):** Khi client gửi lại yêu cầu có cùng `requestId` và cùng nội dung payload (tính bằng SHA-256 canonical hash gồm danh sách món phụ tùng, số lượng, đơn giá kỳ vọng, mã khách hàng, mã nhân viên), hệ thống nhận diện đây là replay hợp lệ. Backend trả về thông tin hóa đơn đã tạo trước đó với HTTP `201 Created` mà **không trừ tồn kho thêm lần nữa** và **không thẩm định lại giá niêm yết**.
  - **Conflict Behavior (Xung đột mã yêu cầu):** Khi client gửi cùng một `requestId` nhưng thay đổi payload (ví dụ sửa số lượng hoặc đổi sang món phụ tùng khác), hệ thống lập tức từ chối và trả về HTTP `409 Conflict` với thông báo: `Mã requestId '...' đã được sử dụng cho một giao dịch khác`.
  - **Trường hợp không truyền `requestId`:** Hệ thống vẫn chấp nhận xử lý tạo hóa đơn bình thường nhưng **không bảo đảm khả năng chống lặp**. Mã số phiếu bán sẽ được sinh ngẫu nhiên. Frontend được khuyến nghị luôn sinh chuỗi UUID v4 truyền vào `requestId`.
  - **Quy tắc Retry khi gặp sự cố mạng (Network Timeout):**
    - Khi client gọi API nhưng bị timeout, mất kết nối hoặc nhận phản hồi 5xx, Frontend **PHẢI GIỮ NGUYÊN `requestId` BAN ĐẦU VÀ CÙNG PAYLOAD** khi thực hiện retry.
    - Tuyệt đối không sinh `requestId` mới khi chưa nắm rõ trạng thái của giao dịch trước đó.
  - **Giới hạn tương thích với dữ liệu POS lịch sử:**
    - Các hóa đơn POS tạo trước thời điểm áp dụng Migration 016 có `request_id = NULL` và `payload_hash = NULL`.
    - **Giới hạn kỹ thuật:** Hệ thống **KHÔNG THỂ** bảo vệ chống trùng lặp hoặc replay qua `requestId` cho các hóa đơn lịch sử này vì không lưu vết `request_id` hay `payload_hash` trong cơ sở dữ liệu.
    - Các giao dịch lịch sử này vẫn được hỗ trợ tra cứu bình thường qua `GET /counter-sales/{saleId}` và `GET /counter-sales`, hệ thống không tự ý ghi đè dữ liệu giả lập.
    - Toàn bộ cơ chế bảo vệ Idempotency (Advisory Lock, Partial Unique Index, SHA-256 Canonical Hash, Replay) chỉ có hiệu lực đầy đủ đối với các giao dịch được tạo mới kể từ sau khi áp dụng Migration 016.
  - **Chi tiết Migration 016 & Quy trình Deploy an toàn:**
    - Migration: `Data Mekong-Auto/postgresql/migrations/016_parts_counter_sales_idempotency.sql`.
    - DDL:
      ```sql
      ALTER TABLE public.part_counter_sales
          ADD COLUMN IF NOT EXISTS request_id VARCHAR(128) NULL,
          ADD COLUMN IF NOT EXISTS payload_hash CHAR(64) NULL;

      CREATE UNIQUE INDEX IF NOT EXISTS uq_part_counter_sales_request_id
          ON public.part_counter_sales (request_id)
          WHERE request_id IS NOT NULL;
      ```
    - Trình tự deploy zero-downtime: (1) Thực thi migration 016 trên PostgreSQL 17 -> (2) Deploy mã nguồn Backend mới PR #56.
- **Response 409 Conflict:** Thiếu tồn khả dụng, đơn giá kỳ vọng bị lệch giá niêm yết, hoặc xung đột `requestId` khác payload.
- **Trạng thái:** Tính năng cơ bản đã merge (PR #53); Idempotency Hardening: **[PENDING MERGE — PR #56]**.

### 13.3 Xem chi tiết phiếu bán lẻ theo ID
- **HTTP Method:** `GET`
- **Endpoint:** `/api/v1/parts/counter-sales/{saleId}`
- **Path Params:** `saleId` (UUID).
- **Response 200 OK:** `CounterSaleResponseDTO`.
- **Trạng thái:** Đã merge.

### 13.4 Lịch sử phiếu bán lẻ tại quầy
- **HTTP Method:** `GET`
- **Endpoint:** `/api/v1/parts/counter-sales`
- **Query Params:** `page`, `size`, `sort`.
- **Response 200 OK:** Phân trang danh sách phiếu bán lẻ (`CounterSaleSummaryResponseDTO`).
- **Trạng thái:** Đã merge.

---

## 14. Backorder Auto-Hold

### 14.1 Nhận hàng đơn Backorder & Tự động Giữ hàng cho Job Card
- **HTTP Method:** `POST`
- **Endpoint:** `/api/v1/parts/backorders/{poId}/receive`
- **Path Params:** `poId` (UUID) - ID đơn đặt hàng bù.
- **Request Body (`PartBackorderReceiveRequestDTO`):**
  ```json
  {
    "requestId": "b1c2d3e4-f5a6-7890-1234-567890abcdef",
    "referenceNumber": "GRN-BO-20261125-01",
    "notes": "Nhận hàng bù từ hãng",
    "performedBy": "11111111-2222-3333-4444-555555555555",
    "items": [
      {
        "poItemId": 1,
        "partId": "9e78e888-c107-4125-ac04-92748a6fd217",
        "quantity": 8,
        "unitCost": 180000.00
      }
    ]
  }
  ```
- **Cơ chế hoạt động:**
  1. Tự động nhận diện `targetJobCardId` liên kết trên `PartPOItem`.
  2. Xác định nhu cầu thiếu thực tế của Job Card (chẳng hạn cần 5 cái).
  3. Cập nhật tồn kho:
     - `quantityOnHand += 8` (tổng số lượng nhận vật lý).
     - `quantityReserved += 5` (bảo vệ ngay 5 cái cho Job Card).
     - `quantityAvailable` chỉ tăng 3 cái thặng dư ngoài nhu cầu.
  4. Tạo bản ghi độc lập `part_backorder_holds` (status: `HELD`, `quantity_held = 5`).
  5. Ghi nhận giao dịch `part_stock_transactions` loại `INBOUND_PO`.
- **Response 200 OK:** `PartBackorderReceiveResponseDTO`.
- **Trạng thái:** Đã merge vào develop (PR #55).

---

## 15. Release Backorder Hold

### 15.1 Giải phóng số lượng giữ Backorder Hold
- **HTTP Method:** `POST`
- **Endpoint:** `/api/v1/parts/job-cards/{jobCardId}/backorder-holds/release`
- **Path Params:** `jobCardId` (UUID).
- **Request Body (`PartBackorderHoldReleaseRequestDTO`):**
  ```json
  {
    "requestId": "c2d3e4f5-a6b7-8901-2345-678901abcdef",
    "holdId": "355ee395-7d97-46d2-bc67-a849ee6541ab",
    "partId": "9e78e888-c107-4125-ac04-92748a6fd217",
    "quantity": 5,
    "reason": "JOB_CARD_CANCELLED",
    "notes": "Khách hàng hủy sửa chữa, giải phóng hàng bù về kho tự do"
  }
  ```
- **Cơ chế hoạt động:**
  1. Khóa Advisory Lock trên Job Card `JC-{jobCardId}`.
  2. Khóa bi quan các bản ghi hold `HELD` và `PartInventory`.
  3. Cập nhật `quantity_released += 5`, chuyển status sang `RELEASED` (hoặc `CLOSED` nếu đã có đợt adopt trước đó).
  4. Trừ tồn kho giữ chỗ: `quantityReserved -= 5`.
  5. Toàn bộ 5 cái lập tức trở lại `quantityAvailable` tự do. `quantityOnHand` giữ nguyên.
  6. Ghi nhật ký vào sổ cái kiểm toán `part_backorder_hold_allocations` loại `RELEASE`.
- **Idempotency:** Replay cùng `requestId` trả về trạng thái `ALREADY_RELEASED` mà không trừ kho lặp lại.
- **Response 200 OK:** `PartBackorderHoldReleaseResponseDTO`.
- **Trạng thái:** Đã merge vào develop (PR #55).
