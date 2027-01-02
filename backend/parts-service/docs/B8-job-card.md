# B8 · Tra cứu vật tư theo yêu cầu lắp phụ kiện

Workshop dùng cùng endpoint cho sync-execution và kiểm tra trước khi hủy.
Truyền quotationId = salesRequestId và quotationVersion = requestVersion
đúng như lúc reserve. Ví dụ sau minh họa trường data của ApiResponse.

```http
GET /api/v1/parts/job-cards/10000000-0000-4000-8000-000000000001?quotationId=20000000-0000-4000-8000-000000000002&quotationVersion=2
```

```json
{
  "data": [{
    "itemId": "30000000-0000-4000-8000-000000000003",
    "jobCardId": "10000000-0000-4000-8000-000000000001",
    "quotationId": "20000000-0000-4000-8000-000000000002",
    "quotationVersion": 2,
    "partId": "40000000-0000-4000-8000-000000000004",
    "partNumber": "PT-000001",
    "partName": "Lọc dầu",
    "quantityRequested": 1,
    "quantityIssued": 1,
    "status": "ISSUED"
  }]
}
```

- Thiếu một tham số, lặp, rỗng, sai UUID hoặc phiên bản ngoài 1..2147483647 trả 400.
  Không khớp đủ ba khóa trả 200 với data = []. Workshop cần đối chiếu cả partNumber.
- Bỏ cả hai tham số giữ nguyên GET đọc job_card_parts, vẫn có thể trả [] cho
  bảo hành, triệu hồi, hủy task/báo giá và Claim. Các luồng này xử lý sau B8.
- Migration 008 giới hạn một reservation cho mỗi (quotation_id, quotation_version)
  và một dòng mỗi part_id trong phiếu. Sau nhả, đặt lại dùng version mới.
  Đọc đúng version được hỏi, kể cả phiếu đã đóng. Không cộng dồn lịch sử.
  itemId là ID dòng part_reservation_items, quantityRequested là quantity_reserved
  ban đầu, quantityIssued là quantity_issued thực tế, kể cả sau nhả.

| Status | Quy tắc theo dòng, xét từ trên xuống |
| --- | --- |
| RETURNED | Dành cho xác nhận trả hàng vật lý. Hai bảng reservation chưa có dữ liệu này nên B8 chưa trả giá trị này. |
| ISSUED | Đã xuất đủ |
| PARTIALLY_ISSUED | Đã xuất một phần, kể cả khi đã nhả phần còn lại |
| RELEASED | Chưa xuất và phiếu RELEASED hoặc CANCELLED |
| RESERVED | Chưa xuất và phiếu ACTIVE |

Khi JWT bật, GET có bộ lọc giữ các quyền đọc Job Card hiện có và hỗ trợ
các vai trò sync của Workshop (kể cả SERVICE_MANAGER, MANAGER, GM, ADMIN)
và hủy từ Sales (CAR_SALES_STAFF, SALES_MANAGER). Kiểm tra owner vẫn ở Workshop.
Parts kiểm tra vai trò, không xác minh chủ hợp đồng. Chỉ trả thông tin vật tư,
không trả giá hay thông tin nhân viên. Không mở thêm quyền ghi.

## Thứ tự triển khai

1. Hai bên đối chiếu mẫu, tên DTO và phiên bản đã truyền lúc reserve.
2. Merge và deploy Parts trước. Kiểm tra với JWT thật trên dữ liệu đã xuất 1,
   xác nhận đúng version trả quantityIssued = 1 và version không tồn tại trả [].
   Chỉ thấy 200 và [] chưa chứng minh đã nâng cấp vì bản cũ bỏ qua query.
3. Sau xác nhận của Parts, Workshop mới test và deploy tích hợp sync và hủy.
