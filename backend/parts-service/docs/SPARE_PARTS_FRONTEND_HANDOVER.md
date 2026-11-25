# BẢNG ĐỐI CHIẾU VÀ TÀI LIỆU BÀN GIAO FRONTEND SPARE PARTS (CHO THÁI)

**Dự án:** Mekong Auto Project — Staff Portal  
**Phân hệ Frontend:** Spare Parts UI (Phụ trách: Thái)  
**Tài liệu tham khảo Backend:** [SPARE_PARTS_API_REFERENCE.md](./SPARE_PARTS_API_REFERENCE.md)  
**Base URL:** `http://localhost:8085`

---

## 1. BẢNG ĐỐI CHIẾU HIỆN TRẠNG FRONTEND VÀ BACKEND APIs

| Tên màn hình / Khu vực UI | Chức năng Frontend | API Backend cần sử dụng | Trạng thái kết nối | Mock Data còn tồn tại? | DTO Mapping cần lưu ý | Công việc Frontend còn thiếu |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Parts Catalog (Tab Danh mục)** | Tra cứu, tìm kiếm, phân trang phụ tùng | `GET /api/v1/parts` | **ĐÃ KẾT NỐI** | Đã dọn dẹp (fallback nếu timeout) | `PartSummaryDTO` | Hoàn thiện filter theo `status=ACTIVE,DISCONTINUED,ALL` |
| **Parts Catalog (Tab Danh mục)** | Xem chi tiết phụ tùng | `GET /api/v1/parts/{id}` hoặc `/code/{partNumber}` | **ĐÃ KẾT NỐI** | Không | `PartDetailDTO` (chú ý `status` là enum `PartCommercialStatus`) | Hiển thị giá vốn và giá bán rõ ràng |
| **Parts Catalog (Modal Thêm/Sửa)** | Thêm mới phụ tùng | `POST /api/v1/parts` | **ĐÃ KẾT NỐI** | Không | `CreatePartDTO` | Validate `retailPrice >= unitCost >= 0` |
| **Parts Catalog (Modal Thêm/Sửa)** | Cập nhật thông tin | `PUT /api/v1/parts/{id}` | **ĐÃ KẾT NỐI** | Không | `UpdatePartDTO` | Không cho phép sửa `partNumber` |
| **Parts Catalog (Nút Thao tác)** | Ngừng kinh doanh (Soft Delete) | `DELETE /api/v1/parts/{id}` | **ĐÃ KẾT NỐI** | Không | Trả về `PartDetailDTO` | Cập nhật badge sang `DISCONTINUED` |
| **Parts Catalog (Nút Thao tác)** | Kích hoạt lại kinh doanh | `PATCH /api/v1/parts/{id}/status` | **ĐÃ KẾT NỐI** | Không | Body: `{"status": "ACTIVE"}` | Nút "Kích hoạt lại" cho phụ tùng ngừng kinh doanh |
| **Inventory (Tab Tồn kho)** | Xem danh sách tồn kho & vị trí kệ | `GET /api/v1/parts/inventory` | **ĐÃ KẾT NỐI** | Không | `PartInventoryDTO` (`onHand`, `reserved`, `available`) | Hiển thị rõ 3 cột: Thực tế, Đã giữ, Khả dụng |
| **Low Stock (Tab Cảnh báo thiếu)** | Cảnh báo tồn dưới mức an toàn | `GET /api/v1/parts/inventory/low-stock` | **ĐÃ KẾT NỐI** | Không | `PartInventoryDTO` | Nút tạo nhanh đơn đặt hàng bù từ danh sách thiếu |
| **Nhập kho (Modal/Trang Nhập kho)** | Tính thử giá vốn và tồn mới (Preview) | `POST /api/v1/parts/{id}/stock-in/preview` | **CHƯA KẾT NỐI** | Không có UI | `StockInboundRequestDTO` $\rightarrow$ `StockInboundResponseDTO` | Xây dựng Modal Nhập kho thủ công kèm Preview |
| **Nhập kho (Modal/Trang Nhập kho)** | Xác nhận nhập kho vật lý | `POST /api/v1/parts/{id}/stock-in` | **CHƯA KẾT NỐI** | Không có UI | `StockInboundRequestDTO` (bắt buộc `referenceNumber`) | Xử lý lỗi `409 Conflict` khi trùng mã phiếu nhập |
| **Phụ tùng thay thế (Substitutes)** | Xem danh sách mã thay thế | `GET /api/v1/parts/{partId}/substitutes` | **CHƯA KẾT NỐI** | Không có UI | Danh sách `PartSubstituteDTO` | Tab/Bảng phụ tùng thay thế trong modal chi tiết |
| **Phụ tùng thay thế (Substitutes)** | Thêm liên kết thay thế | `POST /api/v1/parts/{partId}/substitutes` | **CHƯA KẾT NỐI** | Không có UI | `CreatePartSubstituteRequestDTO` (`bidirectional`) | Form chọn mã thay thế, checkbox hai chiều |
| **Phụ tùng thay thế (Substitutes)** | Xóa liên kết thay thế | `DELETE /api/v1/parts/{partId}/substitutes/{subId}` | **CHƯA KẾT NỐI** | Không có UI | Query param `bidirectional=true/false` | Nút xóa mã thay thế |
| **Bán lẻ POS (Màn hình POS)** | Xem trước giỏ hàng bán lẻ | `POST /api/v1/parts/counter-sales/preview` | **CHƯA KẾT NỐI** | Không có UI | `CounterSalePreviewRequestDTO` | Màn hình POS quầy: chọn hàng, bấm Preview |
| **Bán lẻ POS (Màn hình POS)** | Xác nhận thanh toán & xuất kho | `POST /api/v1/parts/counter-sales` | **CHƯA KẾT NỐI** | Không có UI | `CreateCounterSaleRequestDTO` (`expectedUnitPrice`, `requestId`) | [PENDING MERGE — PR #56] Gửi `requestId` cố định khi retry, nhận `requestId` từ response |
| **Bán lẻ POS (Màn hình Lịch sử)** | Lịch sử bán lẻ tại quầy | `GET /api/v1/parts/counter-sales` | **CHƯA KẾT NỐI** | Không có UI | Phân trang `CounterSaleSummaryResponseDTO` | Bảng tra cứu lịch sử hóa đơn bán lẻ |
| **Đơn đặt hàng bù (Backorder)** | Danh sách đơn bù toàn kho & theo Job Card | `GET /api/v1/parts/backorders` | **CHƯA KẾT NỐI** | Không có UI | Phân trang `PartBackorderResponseDTO` | Màn hình Quản lý đơn Backorder |
| **Đơn đặt hàng bù (Backorder)** | Nhận hàng bù từ hãng (Auto-Hold) | `POST /api/v1/parts/backorders/{poId}/receive` | **CHƯA KẾT NỐI** | Không có UI | `PartBackorderReceiveRequestDTO` (Đã merge PR #55) | Form nhận hàng, thông báo số lượng tự động giữ |
| **Giải phóng giữ hàng (Release Hold)** | Giải phóng hàng bù về kho tự do | `POST /api/v1/parts/job-cards/{jcId}/backorder-holds/release` | **CHƯA KẾT NỐI** | Không có UI | `PartBackorderHoldReleaseRequestDTO` (Đã merge PR #55) | Nút "Hủy giữ chỗ / Trả hàng về kho khả dụng" |

---

## 2. QUY TẮC BẮT BUỘC KHI TÍCH HỢP FRONTEND (FRONTEND INTEGRATION RULES)

### 2.1 Hiển thị Ba Trường Tồn kho Chuẩn xác
Trên giao diện quản lý tồn kho hoặc danh mục:
- **Tồn thực tế trên tay (OnHand):** Đại diện cho số lượng vật lý đang nằm trong kho.
- **Tồn đã giữ chỗ (Reserved):** Số lượng đã cam kết cho các Lệnh sửa chữa hoặc tự động giữ bởi đơn Backorder.
- **Tồn khả dụng (Available):** Số lượng thực sự có thể bán lẻ tại quầy hoặc cấp phát cho xe mới.
$$\text{Available} = \max(0, \text{OnHand} - \text{Reserved})$$
Tuyệt đối không hiển thị chỉ duy nhất một cột "Tồn kho" gây hiểu nhầm cho nhân viên bán hàng.

### 2.2 Quản lý Khóa Idempotency (`requestId`) & Cơ chế Chống Trùng Lặp [PENDING MERGE — PR #56]
Khi gửi các yêu cầu nhạy cảm làm thay đổi dữ liệu hoặc tồn kho (`POST stock-in`, `POST counter-sales`, `POST backorder-holds/release`, `POST issue`):
- **Chuẩn sinh mã Client:** Frontend phải sinh một chuỗi `UUID v4` gán vào trường `requestId` (hoặc `referenceNumber` đối với nhập kho).
- **Ràng buộc kích thước:** `requestId` có độ dài tối đa **128 ký tự** (`@Size(max = 128)`).
- **Đối soát Response DTO:** Kết quả trả về của `POST /api/v1/parts/counter-sales` (`CounterSaleResponseDTO`) luôn chứa trường `requestId` để Frontend đối soát với request ban đầu.
- **Cơ chế Replay (Phát lại an toàn):** Nếu người dùng bấm "Xác nhận bán hàng" nhiều lần hoặc kết nối mạng bị gián đoạn, khi gửi lại cùng `requestId` và cùng toàn bộ payload (danh sách món, số lượng, đơn giá, khách hàng), Backend sẽ trả lại thông tin hóa đơn đã tạo trước đó với mã **`HTTP 201 Created`** mà **không trừ kho lần hai** và **không thẩm định lại giá niêm yết**.
- **Cơ chế Conflict 409 (Chống nhầm lẫn payload):** Nếu Frontend gửi cùng một `requestId` nhưng lại thay đổi payload (thay đổi món phụ tùng, số lượng hoặc thông tin khách), Backend sẽ lập tức từ chối với HTTP `409 Conflict` để cảnh báo xung đột khóa.
- **Trường hợp không truyền `requestId`:** Hệ thống vẫn xử lý tạo phiếu bán bình thường nhưng **không bảo đảm chống trùng lặp mạng**. Mã số phiếu bán sẽ được sinh ngẫu nhiên.
- **Quy tắc Vàng khi gặp Network Timeout / Lỗi kết nối:**
  1. Frontend **BẮT BUỘC GIỮ NGUYÊN `requestId` BAN ĐẦU VÀ CÙNG PAYLOAD** khi thử lại (retry).
  2. Tuyệt đối **KHÔNG ĐƯỢC TỰ Ý SINH `requestId` MỚI** khi chưa rõ kết quả lần gọi trước, nhằm tránh tạo thành 2 phiếu bán độc lập và làm sai lệch tồn kho vật lý.
- **Giới hạn tương thích với dữ liệu POS lịch sử:**
  * Các hóa đơn bán lẻ tạo trước thời điểm nâng cấp Migration 016 có `request_id = NULL` và `payload_hash = NULL`.
  * **Giới hạn kỹ thuật:** Không thể bảo vệ chống trùng lặp hay replay qua `requestId` cho các hóa đơn lịch sử này. Frontend chỉ có thể tra cứu xem chi tiết hoặc hiển thị trong danh sách lịch sử.
  * Toàn bộ cơ chế chống trùng lặp Idempotency chỉ áp dụng cho các giao dịch mới tạo kể từ Migration 016.
- **Thứ tự Deploy an toàn:** Backend phụ tùng yêu cầu thực hiện migration `016_parts_counter_sales_idempotency.sql` trên PostgreSQL trước khi triển khai bản dựng mã nguồn PR #56.

### 2.3 Cơ chế Bảo vệ Giá trên Màn hình POS Counter Sales
- Khi gọi `POST /api/v1/parts/counter-sales/preview`, Backend trả về đơn giá niêm yết hiện hành (`unitPrice`) cho từng phụ tùng trong giỏ hàng.
- Khi người dùng bấm "Xác nhận bán hàng" (`POST /api/v1/parts/counter-sales`), Frontend nên gửi kèm giá trị này vào trường `expectedUnitPrice`.
- Nếu trong khoảng thời gian nhân viên chọn hàng, giá niêm yết của phụ tùng bị cập nhật, Backend sẽ chủ động từ chối giao dịch với mã `409 Conflict` để bảo vệ quyền lợi khách hàng và cửa hàng.

### 2.4 Không Đánh đồng "Release Backorder Hold" với "Hủy Đơn Hàng PO"
- **Nghiệp vụ Giải phóng Hold (`POST /backorder-holds/release`):** Phụ tùng vật lý **ĐÃ NẰM TRONG KHO**. Chức năng này chỉ giải phóng trạng thái giữ độc quyền của Lệnh sửa chữa để chuyển số lượng đó thành tồn khả dụng (`Available`) phục vụ khách hàng khác.
- Tuyệt đối không đặt nhãn nút bấm là "Hủy đơn hàng PO" hay "Trả hàng về nhà máy" trên giao diện gây hiểu sai quy trình vận hành kho.
