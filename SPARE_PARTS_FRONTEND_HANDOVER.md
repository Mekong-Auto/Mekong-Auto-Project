# TÀI LIỆU BÀN GIAO PHÂN HỆ FRONTEND PHỤ TÙNG (SPARE PARTS FRONTEND HANDOVER)

> **Dự án**: Mekong Auto — Hệ sinh thái đại lý phân phối và xưởng dịch vụ xe thương mại  
> **Phân hệ**: Spare Parts (Quản lý Phụ tùng, Kho & POS)  
> **Nhánh thực hiện**: `feature/parts-frontend-completion`  
> **Commit hoàn tất**: `abc94da`  
> **Trạng thái kiểm thử Unit Tests**: **74/74 PASS (100%)**  
> **Type-Check, Lint & Production Build**: **PASS**  

---

## 1. TỔNG QUAN HỆ THỐNG MÀN HÌNH & ROUTES ĐÃ TRIỂN KHAI

### 1.1. Cổng nhân viên kho & dịch vụ (Staff Portal)
- **Cấu hình Cổng**: `apps/staff-portal` (Chạy mặc định tại `http://localhost:5174`)
- **Route gốc Phụ tùng**: `/staff/parts`
- **Thanh điều hướng Tab nghiệp vụ (8 Tabs chính)**:

| Tab | Tên hiển thị | Đường dẫn (Route) | File Component chính | Chức năng nghiệp vụ chính |
| :--- | :--- | :--- | :--- | :--- |
| **Tab 1** | Danh mục phụ tùng | `/staff/parts/catalog` | `PartsCatalogPage.tsx` | Tra cứu SKU, phân trang, lọc trạng thái kinh doanh, xem chi tiết, tạo mới, chỉnh sửa, Ngừng KD/Kích hoạt lại. |
| **Tab 2** | Quản lý tồn kho | `/staff/parts/inventory` | `PartsCatalogPage.tsx` + `StockInboundModal.tsx` | Tra cứu tồn thực tế (`quantityOnHand`), đã giữ (`quantityReserved`), khả dụng (`quantityAvailable`), vị trí kho; Nhập kho thủ công (Stock Inbound) tính giá vốn WAC. |
| **Tab 3** | Cảnh báo & Đề xuất | `/staff/parts/low-stock` & `/staff/parts/reorder-suggestions` | `PartsCatalogPage.tsx` + `ReorderSuggestionsTab.tsx` | Bộ chuyển đổi 2 chế độ: (1) Cảnh báo chạm mức an toàn (`available <= minSafetyStock`), (2) Đề xuất đặt hàng thông minh (PR #59) tính lượng OEM đang về, chuyển sang PO có xác nhận. |
| **Tab 4** | Xuất kho Job Card | `/staff/parts/outbound` | `JobCardOutboundTab.tsx` | Tra cứu phụ tùng theo lệnh sửa chữa (Job Card), Preview phân bổ, Thao tác Giữ hàng (Reserve), Giải phóng (Release), Xuất kho thực tế (Issue) sang Xưởng dịch vụ (Workshop). |
| **Tab 5** | Đơn đặt hàng OEM | `/staff/parts/purchase-orders` | `PurchaseOrdersTab.tsx` | Quản lý đơn đặt hàng nhà máy OEM, lọc theo trạng thái (`DRAFT`, `ORDERED_FACTORY`, `IN_TRANSIT`, `PARTIALLY_RECEIVED`, `COMPLETED`, `CANCELLED`), Form tạo đơn (hỗ trợ prefill từ Reorder), Nhận hàng một phần/toàn bộ. |
| **Tab 6** | Hàng chờ Backorder | `/staff/parts/backorders` | `BackordersTab.tsx` | Quản lý hàng chờ cho Job Card, Form tạo đơn Backorder, Nhận hàng Backorder, Hiển thị chi tiết trạng thái Auto-Hold và Giải phóng Auto-Hold (Release). |
| **Tab 7** | Phụ tùng thay thế | `/staff/parts/substitutes` | `PartSubstitutesTab.tsx` | Quản lý mã thay thế tương thích (1 chiều / 2 chiều), tra cứu mã thay thế theo SKU gốc, hiển thị tồn khả dụng thực tế của mã thay thế, thêm/sửa/xóa quan hệ thay thế. |
| **Tab 8** | Bán lẻ tại quầy (POS) | `/staff/parts/counter-sales` | `CounterSalesTab.tsx` | Bán lẻ phụ tùng tại quầy, giỏ hàng, xác thực giá niêm yết tự động (Preview), Idempotency kiểm soát chống trừ kho 2 lần, đối soát lịch sử khi timeout, in phiếu bán phụ tùng. |

### 1.2. Cổng khách hàng đại lý (Customer Portal)
- **Cấu hình Cổng**: `apps/customer-portal` (Chạy mặc định tại `http://localhost:5173`)
- **Route danh mục phụ tùng**: `/customer/parts` (có redirect hỗ trợ `/parts`)
- **Đặc điểm**: Chỉ hiển thị các phụ tùng có trạng thái thương mại `ACTIVE`, ẩn hoàn toàn các phụ tùng `DISCONTINUED`. Người dùng bên ngoài chỉ xem được giá bán niêm yết và trạng thái còn hàng (`IN_STOCK`, `LOW_STOCK`, `OUT_OF_STOCK`), không xem được giá vốn nội bộ hoặc thông tin xuất kho.

---

## 2. MA TRẬN 38 REST API BACKEND & API CLIENT FRONTEND

Toàn bộ 38 endpoints Backend đã được tích hợp đầy đủ thông qua API Client chuẩn hóa tại `frontend/apps/staff-portal/src/features/parts/services/parts-api.ts`:

| STT | Nhóm nghiệp vụ | HTTP Method | REST Endpoint Backend | Hàm API Client Frontend | Component gọi API | Trạng thái tích hợp |
| :---: | :--- | :---: | :--- | :--- | :--- | :---: |
| 1 | Catalog | `GET` | `/api/v1/parts` | `fetchParts(params)` | CatalogTab, POS, Inbound | Hoàn thành |
| 2 | Catalog | `GET` | `/api/v1/parts/{partId}` | `fetchPartById(partId)` | PartsCatalogPage (Modal Detail) | Hoàn thành |
| 3 | Catalog | `POST` | `/api/v1/parts` | `createPart(dto)` | PartsCatalogPage (Modal Create) | Hoàn thành |
| 4 | Catalog | `PUT` | `/api/v1/parts/{partId}` | `updatePart(partId, dto)` | PartsCatalogPage (Modal Edit) | Hoàn thành |
| 5 | Catalog | `POST` | `/api/v1/parts/{partId}/discontinue` | `discontinuePart(partId)` | PartsCatalogPage (Dialog) | Hoàn thành |
| 6 | Catalog | `POST` | `/api/v1/parts/{partId}/activate` | `activatePart(partId)` | PartsCatalogPage (Dialog) | Hoàn thành |
| 7 | Inventory | `GET` | `/api/v1/parts/inventory` | `fetchInventory(params)` | PartsCatalogPage (Tab 2) | Hoàn thành |
| 8 | Inventory | `GET` | `/api/v1/parts/inventory/low-stock` | `fetchLowStock(params)` | PartsCatalogPage (Tab 3 alerts) | Hoàn thành |
| 9 | Inventory (BE-03) | `GET` | `/api/v1/parts/inventory/reorder-suggestions` | `fetchReorderSuggestions(params)` | `ReorderSuggestionsTab.tsx` | Hoàn thành (PR #59) |
| 10 | Inbound | `POST` | `/api/v1/parts/stock/inbound/preview` | `previewStockInbound(dto)` | `StockInboundModal.tsx` | Hoàn thành |
| 11 | Inbound | `POST` | `/api/v1/parts/stock/inbound` | `submitStockInbound(dto)` | `StockInboundModal.tsx` | Hoàn thành |
| 12 | Outbound | `GET` | `/api/v1/parts/stock/job-card/{jobCardId}` | `fetchJobCardAllocations(id)` | `JobCardOutboundTab.tsx` | Hoàn thành |
| 13 | Outbound | `POST` | `/api/v1/parts/stock/job-card/preview-allocation` | `previewJobCardAllocation(dto)` | `JobCardOutboundTab.tsx` | Hoàn thành |
| 14 | Outbound | `POST` | `/api/v1/parts/stock/reserve` | `reserveParts(dto)` | `JobCardOutboundTab.tsx` | Hoàn thành |
| 15 | Outbound | `POST` | `/api/v1/parts/stock/release` | `releaseReservedParts(dto)` | `JobCardOutboundTab.tsx` | Hoàn thành |
| 16 | Outbound | `POST` | `/api/v1/parts/stock/issue` | `issueParts(dto)` | `JobCardOutboundTab.tsx` | Hoàn thành |
| 17 | OEM PO | `GET` | `/api/v1/parts/purchase-orders` | `fetchPurchaseOrders(params)` | `PurchaseOrdersTab.tsx` | Hoàn thành |
| 18 | OEM PO | `GET` | `/api/v1/parts/purchase-orders/{poId}` | `fetchPurchaseOrderById(poId)` | `PurchaseOrdersTab.tsx` | Hoàn thành |
| 19 | OEM PO | `POST` | `/api/v1/parts/purchase-orders` | `createPurchaseOrder(dto)` | `PurchaseOrdersTab.tsx` | Hoàn thành |
| 20 | OEM PO | `POST` | `/api/v1/parts/purchase-orders/{poId}/receive` | `receivePurchaseOrder(poId, dto)` | `PurchaseOrdersTab.tsx` | Hoàn thành |
| 21 | Backorder | `GET` | `/api/v1/parts/backorders` | `fetchBackorders(params)` | `BackordersTab.tsx` | Hoàn thành |
| 22 | Backorder | `GET` | `/api/v1/parts/backorders/{id}` | `fetchBackorderById(id)` | `BackordersTab.tsx` | Hoàn thành |
| 23 | Backorder | `POST` | `/api/v1/parts/backorders` | `createBackorder(dto)` | `BackordersTab.tsx` | Hoàn thành |
| 24 | Backorder | `POST` | `/api/v1/parts/backorders/{id}/receive` | `receiveBackorder(id, dto)` | `BackordersTab.tsx` | Hoàn thành |
| 25 | Backorder | `POST` | `/api/v1/parts/backorders/{id}/release-auto-hold` | `releaseAutoHold(id, dto)` | `BackordersTab.tsx` | Hoàn thành |
| 26 | Backorder | `GET` | `/api/v1/parts/backorders/job-card/{jobCardId}` | `fetchBackordersByJobCard(id)` | `BackordersTab.tsx` | Hoàn thành |
| 27 | Substitutes | `GET` | `/api/v1/parts/{partId}/substitutes` | `fetchSubstitutesByPartId(partId)` | `PartSubstitutesTab.tsx` | Hoàn thành |
| 28 | Substitutes | `GET` | `/api/v1/parts/substitutes` | `fetchSubstituteRelations(params)` | `PartSubstitutesTab.tsx` | Hoàn thành |
| 29 | Substitutes | `POST` | `/api/v1/parts/substitutes` | `createSubstituteRelation(dto)` | `PartSubstitutesTab.tsx` | Hoàn thành |
| 30 | Substitutes | `PUT` | `/api/v1/parts/substitutes/{id}` | `updateSubstituteRelation(id, dto)`| `PartSubstitutesTab.tsx` | Hoàn thành |
| 31 | Substitutes | `DELETE`| `/api/v1/parts/substitutes/{id}` | `deleteSubstituteRelation(id)` | `PartSubstitutesTab.tsx` | Hoàn thành |
| 32 | Substitutes | `GET` | `/api/v1/parts/substitutes/by-part-number` | `fetchSubstitutesByPartNumber(no)`| `PartSubstitutesTab.tsx` | Hoàn thành |
| 33 | Substitutes | `GET` | `/api/v1/parts/substitutes/available` | `fetchAvailableSubstitutes(params)`| `PartSubstitutesTab.tsx` | Hoàn thành |
| 34 | POS Counter | `POST` | `/api/v1/parts/counter-sales/preview` | `previewCounterSale(dto)` | `CounterSalesTab.tsx` | Hoàn thành |
| 35 | POS Counter | `POST` | `/api/v1/parts/counter-sales` | `createCounterSale(dto)` | `CounterSalesTab.tsx` | Hoàn thành (PR #56) |
| 36 | POS Counter | `GET` | `/api/v1/parts/counter-sales` | `fetchCounterSales(params)` | `CounterSalesTab.tsx` | Hoàn thành |
| 37 | POS Counter | `GET` | `/api/v1/parts/counter-sales/{saleId}` | `fetchCounterSaleById(saleId)` | `CounterSalesTab.tsx` | Hoàn thành |
| 38 | Outbound/PO | `GET` | `/api/v1/parts/purchase-orders/job-card/{jobCardId}` | `fetchPurchaseOrdersByJobCard(id)` | `PurchaseOrdersTab.tsx` | Hoàn thành |

---

## 3. CẤU HÌNH BIẾN MÔI TRƯỜNG & KẾT NỐI

### 3.1. Biến môi trường
Cấu hình tại `frontend/apps/staff-portal/.env` và `frontend/apps/customer-portal/.env`:

```env
# URL kết nối Backend Parts Service (Mặc định Port 8085)
VITE_PARTS_API_URL=http://localhost:8085/api/v1/parts

# URL Identity Service (khi phân hệ xác thực hoàn tất)
VITE_IDENTITY_API_URL=http://localhost:8081/api/v1/auth
```

### 3.2. Cấu hình Vite Proxy (Hỗ trợ phát triển Local)
Trong `vite.config.ts`, reverse proxy được cấu hình để chuyển tiếp mọi request `/api/v1/parts` sang `http://localhost:8085` nhằm tránh lỗi CORS trong môi trường dev browser.

---

## 4. HƯỚNG DẪN DEMO TỪNG NGHIỆP VỤ (DEMO SCRIPT)

### Nghiệp vụ 1: Nhập kho & Tính giá vốn WAC (Stock Inbound)
1. Truy cập `http://localhost:5174/staff/parts/inventory`.
2. Bấm nút **"Nhập kho phụ tùng"** màu xanh góc phải.
3. Chọn một phụ tùng (Ví dụ: `FL-001`). Hệ thống tự động điền tồn thực tế và giá vốn WAC hiện tại (Ví dụ: tồn 20, giá vốn 80.000 ₫).
4. Nhập số lượng nhập: `10`, đơn giá nhập mới: `110.000 ₫`.
5. Bấm **"Xem trước giá vốn WAC"**: Bảng tính hiển thị công thức `(20 * 80.000 + 10 * 110.000) / 30 = 90.000 ₫`.
6. Bấm **"Xác nhận nhập kho"**: Tồn kho cập nhật lên `30`, giá vốn mới lưu thành công.

### Nghiệp vụ 2: Đề xuất đặt hàng thông minh & Lập đơn OEM (Reorder Suggestions)
1. Truy cập `http://localhost:5174/staff/parts/low-stock`.
2. Bấm chuyển sang tab con: **"Đề xuất đặt hàng thông minh (Reorder Suggestions)"**.
3. Bảng hiển thị danh sách phụ tùng:
   - Cột **"Hàng OEM đang về"**: Hiển thị số lượng hàng đang trên đường về từ các đơn OEM chưa nhập kho.
   - Cột **"Cần đặt thêm"**: Giá trị tính toán từ Backend: `Max(0, (Định mức an toàn - Tồn khả dụng) - Hàng OEM đang về)`.
   - Cột **"Lý do phân tích"**: Giải trình chi tiết từ máy chủ.
4. Bấm **"Tạo đơn PO"** trên dòng linh kiện cần đặt.
5. Modal xác nhận hiển thị thông tin cảnh báo: *"Hệ thống sẽ KHÔNG tự động lưu đơn nếu bạn chưa xác nhận"*.
6. Bấm **"Chuyển sang Đơn OEM"**: Hệ thống tự động chuyển sang Tab Đơn đặt hàng OEM và điền sẵn mã phụ tùng cùng số lượng cần đặt vào form tạo đơn.

### Nghiệp vụ 3: Bán lẻ tại quầy & Cơ chế kiểm soát Idempotency (POS Counter Sales)
1. Truy cập `http://localhost:5174/staff/parts/counter-sales`.
2. Gõ tìm kiếm `FL-001`, bấm **"Thêm"** vào giỏ hàng.
3. Chỉnh sửa số lượng trong giỏ: Hệ thống gắn cờ *"Giỏ hàng có thay đổi"*, yêu cầu bấm **"Xem trước & Kiểm tra tồn (Preview)"**.
4. Bấm **"Xem trước"**: Backend kiểm tra tồn khả dụng và xác thực giá niêm yết.
5. Bấm **"Xác nhận bán lẻ & Xuất kho"**:
   - Nếu kết nối thành công: Hiển thị modal **"Phiếu Bán Lẻ & Xuất Kho Thành Công"**, hiển thị số phiếu `saleNumber`, mã Request ID, và nút **"In phiếu bán phụ tùng"**.
   - Nếu gặp sự cố mạng/timeout: Hệ thống lưu phiên giao dịch vào `localStorage`, khóa giỏ hàng không cho sửa đổi, hiển thị banner **"Giao dịch Idempotency đang chờ đối soát"**.
   - Người dùng bấm **"Đối soát lịch sử"**: Hệ thống tự động kiểm tra xem máy chủ đã nhận phiếu hay chưa để phục hồi phiếu bán an toàn mà không trừ kho 2 lần.

---

## 5. HƯỚNG DẪN KIỂM THỬ E2E VỚI POSTGRESQL THẬT

Khi runtime máy chủ Spring Boot (Java 21) và PostgreSQL 17 được kích hoạt hoàn chỉnh:

1. **Khởi động PostgreSQL & Migration**:
   ```bash
   docker-compose up -d postgres-parts
   # Kiểm tra Flyway migration đã chạy đủ từ V001 đến V016 (POS Idempotency)
   ```
2. **Khởi động Parts Service Spring Boot**:
   ```bash
   cd backend/parts-service
   mvn spring-boot:run -Dspring-boot.run.profiles=dev
   # Đảm bảo Service lắng nghe tại port 8085
   ```
3. **Chạy kiểm thử tích hợp tự động**:
   ```bash
   cd frontend
   npm run test
   ```
4. **Kiểm tra dữ liệu thực tế trong Database**:
   - Truy vấn bảng `parts`: Kiểm tra số lượng `quantity_on_hand`, `quantity_reserved`, `quantity_available`.
   - Truy vấn bảng `parts_counter_sales`: Kiểm tra ràng buộc duy nhất `request_id` (Migration 016).
   - Truy vấn bảng `parts_po_items` & `parts_purchase_orders`: Kiểm tra liên kết hàng đang về trong API Reorder Suggestions.
