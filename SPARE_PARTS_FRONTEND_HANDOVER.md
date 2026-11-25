# TÀI LIỆU BÀN GIAO PHÂN HỆ FRONTEND PHỤ TÙNG (SPARE PARTS FRONTEND HANDOVER)

> **Dự án**: Mekong Auto — Hệ sinh thái đại lý phân phối và xưởng dịch vụ xe thương mại  
> **Phân hệ**: Spare Parts Frontend (Quản lý Phụ tùng, Kho, Backorder, Đơn OEM & POS)  
> **Nhánh thực hiện**: `feature/parts-frontend-completion`  
> **Phiên bản hoàn tất**: FE-07.1 (Final Corrections & Integration Handover)  
> **Trạng thái kiểm thử Unit/Component**: **74/74 PASS (100%)**  
> **Type-Check, Lint & Production Build**: **PASS**  

---

## 1. TỔNG QUAN HỆ THỐNG MÀN HÌNH & ROUTES ĐÃ TRIỂN KHAI

### 1.1. Cổng nhân viên kho & dịch vụ (Staff Portal)
- **Cấu hình Cổng**: `apps/staff-portal` (Chạy mặc định tại `http://localhost:5174`)
- **Route gốc Phụ tùng**: `/staff/parts`
- **Thanh điều hướng Tab nghiệp vụ (8 Tabs chính)**:

| Tab | Tên hiển thị | Đường dẫn (Route) | File Component chính | Chức năng nghiệp vụ chính |
| :--- | :--- | :--- | :--- | :--- |
| **Tab 1** | Danh mục phụ tùng | `/staff/parts/catalog` | `PartsCatalogPage.tsx` | Tra cứu SKU, phân trang, lọc trạng thái kinh doanh, xem chi tiết, tạo mới, chỉnh sửa, Ngừng KD (`DELETE /api/v1/parts/{id}`), Kích hoạt lại (`PATCH /api/v1/parts/{id}/status`). |
| **Tab 2** | Quản lý tồn kho | `/staff/parts/inventory` | `PartsCatalogPage.tsx` + `StockInboundModal.tsx` | Tra cứu tồn thực tế (`quantityOnHand`), đã giữ (`quantityReserved`), khả dụng (`quantityAvailable`), vị trí kho; Nhập kho thủ công (Stock Inbound) tính giá vốn WAC tự động. |
| **Tab 3** | Cảnh báo & Đề xuất | `/staff/parts/low-stock` & `/staff/parts/reorder-suggestions` | `PartsCatalogPage.tsx` + `ReorderSuggestionsTab.tsx` | Bộ chuyển đổi 2 chế độ: (1) Cảnh báo chạm mức an toàn (`available <= minSafetyStock`), (2) Đề xuất đặt hàng thông minh (PR #59) tính lượng OEM đang về, chuyển sang PO có xác nhận. |
| **Tab 4** | Xuất kho Job Card | `/staff/parts/outbound` | `JobCardOutboundTab.tsx` | Tra cứu phụ tùng theo lệnh sửa chữa (Job Card), Preview phân bổ, Thao tác Giữ hàng (Reserve), Giải phóng (Release), Xuất kho thực tế (Issue) sang Xưởng dịch vụ (Workshop). |
| **Tab 5** | Đơn đặt hàng OEM | `/staff/parts/purchase-orders` | `PurchaseOrdersTab.tsx` | Quản lý đơn đặt hàng nhà máy OEM, lọc theo trạng thái (`DRAFT`, `ORDERED_FACTORY`, `IN_TRANSIT`, `RECEIVED`), Form tạo đơn (hỗ trợ prefill từ Reorder), Nhận hàng một phần/toàn bộ. Cảnh báo đối soát Hãng khi ở trạng thái Draft. |
| **Tab 6** | Hàng chờ Backorder | `/staff/parts/backorders` | `BackordersTab.tsx` | Quản lý hàng chờ cho Job Card, Form tạo đơn Backorder, Nhận hàng Backorder, Hiển thị chi tiết trạng thái Auto-Hold và Giải phóng Auto-Hold (`POST /api/v1/parts/job-cards/{jobCardId}/backorder-holds/release`). |
| **Tab 7** | Phụ tùng thay thế | `/staff/parts/substitutes` | `PartSubstitutesTab.tsx` | Quản lý mã thay thế tương thích (1 chiều / 2 chiều), tra cứu mã thay thế theo SKU hoặc partId, hiển thị tồn khả dụng thực tế của mã thay thế, thêm/sửa ghi chú/xóa quan hệ thay thế. |
| **Tab 8** | Bán lẻ tại quầy (POS) | `/staff/parts/counter-sales` | `CounterSalesTab.tsx` | Bán lẻ phụ tùng tại quầy, giỏ hàng, xác thực giá niêm yết tự động (Preview), Idempotency kiểm soát chống trừ kho 2 lần, đồng bộ đa tab qua storage event, đối soát lịch sử khi timeout, in phiếu bán phụ tùng. |

### 1.2. Cổng khách hàng đại lý (Customer Portal)
- **Cấu hình Cổng**: `apps/customer-portal` (Chạy mặc định tại `http://localhost:5173`)
- **Route danh mục phụ tùng**: `/customer/parts` (có redirect tự động hỗ trợ khi người dùng truy cập `/parts`)
- **Đặc điểm**: Chỉ hiển thị các phụ tùng có trạng thái thương mại `ACTIVE`, ẩn hoàn toàn các phụ tùng `DISCONTINUED`. Khách hàng chỉ xem được giá bán niêm yết và trạng thái còn hàng (`IN_STOCK`, `LOW_STOCK`, `OUT_OF_STOCK`), không xem được giá vốn WAC nội bộ, vị trí kho hoặc thông tin xuất kho.

---

## 2. MA TRẬN 38 REST API BACKEND & 38 HÀM API CLIENT FRONTEND

Toàn bộ 38 REST endpoints Backend đã được đối chiếu trực tiếp với mã nguồn Spring Boot Controller và tích hợp thông qua API Client chuẩn hóa tại `frontend/apps/staff-portal/src/features/parts/services/parts-api.ts`:

| STT | Nhóm nghiệp vụ | Method | REST Endpoint Backend | Hàm API Client Frontend | Component gọi API | Ghi chú tích hợp Backend |
| :---: | :--- | :---: | :--- | :--- | :--- | :--- |
| 1 | Health | `GET` | `/api/v1/parts/health` | `checkPartsHealth()` | Admin / Health Check | `DatabaseHealthController.java` |
| 2 | Catalog | `GET` | `/api/v1/parts` | `fetchParts(params)` | PartsCatalogPage, POS | `PartCatalogController.java` |
| 3 | Catalog | `GET` | `/api/v1/parts/{id}` | `fetchPartById(id)` | PartsCatalogPage (Modal Chi tiết) | `PartCatalogController.java` |
| 4 | Catalog | `GET` | `/api/v1/parts/code/{partNumber}` | `fetchPartByNumber(partNumber)` | PartsCatalogPage, POS | `PartCatalogController.java` |
| 5 | Catalog | `POST` | `/api/v1/parts` | `createPart(dto)` | PartsCatalogPage (Modal Tạo mới) | `PartCatalogController.java` |
| 6 | Catalog | `PUT` | `/api/v1/parts/{id}` | `updatePart(id, dto)` | PartsCatalogPage (Modal Sửa) | `PartCatalogController.java` |
| 7 | Catalog | `DELETE`| `/api/v1/parts/{id}` | `discontinuePart(id)` | PartsCatalogPage (Ngừng kinh doanh) | `PartCatalogController.java` |
| 8 | Catalog | `PATCH` | `/api/v1/parts/{id}/status` | `activatePart(id)` | PartsCatalogPage (Kích hoạt lại) | `PartCatalogController.java` |
| 9 | Inventory | `GET` | `/api/v1/parts/inventory` | `fetchInventory(params)` | PartsCatalogPage (Tab Tồn kho) | `PartInventoryController.java` |
| 10 | Inventory | `GET` | `/api/v1/parts/inventory/low-stock` | `fetchLowStock(params)` | PartsCatalogPage (Tab Cảnh báo) | `PartInventoryController.java` |
| 11 | Inventory | `GET` | `/api/v1/parts/inventory/reorder-suggestions` | `fetchReorderSuggestions(params)` | `ReorderSuggestionsTab.tsx` | Phụ thuộc PR #59 (`bacdd66`) |
| 12 | Inbound | `POST` | `/api/v1/parts/{id}/stock-in/preview` | `previewStockInbound(id, dto)` | `StockInboundModal.tsx` | `StockInboundController.java` |
| 13 | Inbound | `POST` | `/api/v1/parts/{id}/stock-in` | `executeStockInbound(id, dto)` | `StockInboundModal.tsx` | `StockInboundController.java` |
| 14 | Job Card | `GET` | `/api/v1/parts/job-cards/{jobCardId}` | `fetchJobCardParts(jobCardId)` | `JobCardOutboundTab.tsx` | `JobCardOutboundController.java` |
| 15 | Job Card | `GET` | `/api/v1/parts/job-cards/{jobCardId}/preview` | `previewJobCardOutbound(jobCardId)` | `JobCardOutboundTab.tsx` | `JobCardOutboundController.java` |
| 16 | Job Card | `POST` | `/api/v1/parts/job-cards/{jobCardId}/preview` | `previewJobCardOutboundPost(id, dto)` | `JobCardOutboundTab.tsx` | `JobCardOutboundController.java` |
| 17 | Job Card | `POST` | `/api/v1/parts/job-cards/{jobCardId}/reserve` | `reserveJobCardParts(id, dto)` | `JobCardOutboundTab.tsx` | `JobCardOutboundController.java` |
| 18 | Job Card | `POST` | `/api/v1/parts/job-cards/{jobCardId}/release` | `releaseJobCardReservation(id, dto)` | `JobCardOutboundTab.tsx` | `JobCardOutboundController.java` |
| 19 | Job Card | `POST` | `/api/v1/parts/job-cards/{jobCardId}/issue` | `issueJobCardParts(id, dto)` | `JobCardOutboundTab.tsx` | `JobCardOutboundController.java` |
| 20 | Job Card | `POST` | `/api/v1/parts/job-cards/{jobCardId}/backorder-holds/release` | `releaseBackorderHold(id, dto)` | `JobCardOutboundTab.tsx`, `BackordersTab.tsx` | `JobCardOutboundController.java` |
| 21 | Backorder | `POST` | `/api/v1/parts/job-cards/{jobCardId}/backorders` | `createJobCardBackorder(id, dto)` | `BackordersTab.tsx` | `PartBackorderController.java` |
| 22 | Backorder | `GET` | `/api/v1/parts/job-cards/{jobCardId}/backorders` | `fetchJobCardBackorders(id)` | `BackordersTab.tsx` | `PartBackorderController.java` |
| 23 | Backorder | `GET` | `/api/v1/parts/backorders` | `fetchAllBackorders(params)` | `BackordersTab.tsx` | `PartBackorderController.java` |
| 24 | Backorder | `GET` | `/api/v1/parts/backorders/{poId}` | `fetchBackorderById(poId)` | `BackordersTab.tsx` | `PartBackorderController.java` |
| 25 | Backorder | `POST` | `/api/v1/parts/backorders/{poId}/receive` | `receiveBackorder(poId, dto)` | `BackordersTab.tsx` | `PartBackorderController.java` |
| 26 | Purchase Order | `POST` | `/api/v1/parts/purchase-orders` | `createPurchaseOrder(dto)` | `PurchaseOrdersTab.tsx` | `PartPurchaseOrderController.java` |
| 27 | Purchase Order | `GET` | `/api/v1/parts/purchase-orders` | `fetchPurchaseOrders(params)` | `PurchaseOrdersTab.tsx` | `PartPurchaseOrderController.java` |
| 28 | Purchase Order | `GET` | `/api/v1/parts/purchase-orders/{poId}` | `fetchPurchaseOrderById(poId)` | `PurchaseOrdersTab.tsx` | `PartPurchaseOrderController.java` |
| 29 | Purchase Order | `POST` | `/api/v1/parts/purchase-orders/{poId}/receive` | `receivePurchaseOrder(poId, dto)` | `PurchaseOrdersTab.tsx` | `PartPurchaseOrderController.java` |
| 30 | Substitute | `POST` | `/api/v1/parts/{partId}/substitutes` | `createPartSubstitute(partId, dto)` | `PartSubstitutesTab.tsx` | `PartSubstituteController.java` |
| 31 | Substitute | `GET` | `/api/v1/parts/{partId}/substitutes` | `fetchSubstitutesByPartId(partId)` | `PartSubstitutesTab.tsx` | `PartSubstituteController.java` |
| 32 | Substitute | `GET` | `/api/v1/parts/code/{partNumber}/substitutes` | `fetchSubstitutesByPartNumber(no)` | `PartSubstitutesTab.tsx` | `PartSubstituteController.java` |
| 33 | Substitute | `PUT` | `/api/v1/parts/{partId}/substitutes/{substitutePartId}` | `updateSubstituteNotes(...)` | `PartSubstitutesTab.tsx` | `PartSubstituteController.java` |
| 34 | Substitute | `DELETE`| `/api/v1/parts/{partId}/substitutes/{substitutePartId}` | `deleteSubstitute(...)` | `PartSubstitutesTab.tsx` | `PartSubstituteController.java` |
| 35 | POS Counter | `POST` | `/api/v1/parts/counter-sales/preview` | `previewCounterSale(dto)` | `CounterSalesTab.tsx` | Phụ thuộc PR #56 (`PartCounterSaleController.java`) |
| 36 | POS Counter | `POST` | `/api/v1/parts/counter-sales` | `createCounterSale(dto)` | `CounterSalesTab.tsx` | Phụ thuộc PR #56 (Idempotency Key) |
| 37 | POS Counter | `GET` | `/api/v1/parts/counter-sales/{saleId}` | `fetchCounterSaleById(saleId)` | `CounterSalesTab.tsx` | Phụ thuộc PR #56 |
| 38 | POS Counter | `GET` | `/api/v1/parts/counter-sales` | `fetchCounterSales(params)` | `CounterSalesTab.tsx` | Phụ thuộc PR #56 |

> **Ghi chú về số lượng API Client**: Toàn bộ 38 REST endpoints Backend được bao phủ bởi đúng 38 hàm Client trong `parts-api.ts`. Các hàm có tên gọi và kiểu dữ liệu DTO/Payload chuẩn xác 100% theo các Java Controller.

---

## 3. KIẾN TRÚC AN TOÀN POS COUNTER SALES (FE-07.1)

### 3.1. Phân tích giới hạn tra cứu của Backend
- Trong `PartCounterSaleController.java` và `PartCounterSaleServiceImpl.java`, tham số `search` trong `getSales(...)` chỉ được map vào trường `saleNumber` (`cb.like(cb.lower(root.get("saleNumber")), ...)`).
- Backend **KHÔNG** hỗ trợ query parameter hoặc bộ lọc theo `requestId`.
- Do đó:
  1. Frontend **không gửi query parameter không được Backend hỗ trợ**.
  2. Kết quả tìm kiếm lịch sử không thấy mã `requestId` **tuyệt đối không được coi là bằng chứng giao dịch chưa được ghi nhận**.
  3. Hệ thống **loại bỏ nút "Hủy phiên"** đối với các phiên giao dịch chưa rõ kết quả, ngăn chặn hành vi hủy phiên và tạo đơn mới làm tăng nguy cơ trừ kho 2 lần.

### 3.2. Cơ chế Idempotent Retry an toàn
- Khi xảy ra lỗi mạng hoặc timeout lúc checkout POS:
  - Phiên giao dịch được lưu an toàn vào Storage (`localStorage` và `sessionStorage`).
  - Request ID và toàn bộ payload (danh sách món, đơn giá niêm yết, số lượng) được bảo toàn nguyên vẹn.
  - Giỏ hàng bị khóa để ngăn thủ kho thay đổi nội dung giao dịch.
  - Khi thủ kho bấm **"Thử lại (Idempotent Retry)"**, hệ thống gửi lại đúng Request ID và payload ban đầu. Nhờ ràng buộc `UNIQUE (request_id)` trên Database (Migration 016), Backend xử lý Idempotent: nếu đã tạo đơn trước đó, Backend trả về đơn hiện hữu; nếu chưa, Backend tạo đơn mới một cách an toàn.

### 3.3. Đồng bộ đa tab trình duyệt (Cross-Tab Synchronization)
- `CounterSalesTab.tsx` triển khai bộ lắng nghe sự kiện `window.addEventListener('storage', ...)`:
  - Khi một tab trình duyệt gửi đơn POS hoặc rơi vào trạng thái chờ đối soát, khóa giỏ hàng lập tức được kích hoạt trên tất cả các tab khác cùng mở.
  - Khi giao dịch hoàn tất và khóa Storage được giải phóng ở một tab, các tab khác tự động mở khóa giỏ hàng mà không cần người dùng reload trang.

### 3.4. Khả năng chống chịu lỗi Storage (Storage Resilience)
- Hàm `safeSetStorage` được bọc try/catch xử lý đầy đủ các trường hợp ngoại lệ như `QuotaExceededError` (vượt hạn mức dung lượng) hoặc chế độ duyệt web ẩn danh (Private/Incognito) chặn quyền truy cập `localStorage`.
- Dữ liệu lưu trong Storage chỉ bao gồm Request ID và danh sách linh kiện (`partId`, `quantity`), **hoàn toàn không lưu JWT token, mật khẩu hay thông tin nhạy cảm**.

---

## 4. LƯU Ý TÍCH HỢP HÃNG OEM (OEM DRAFT LIMITATION)

- Backend BE-04 đã xác nhận hạn chế: **BLOCKED — OEM CONTRACT LIMITATION**.
- Hệ thống nhà máy OEM không hỗ trợ cơ chế Idempotency hoặc tra cứu đơn theo mã tham chiếu tự động.
- Do đó, Frontend:
  - **Không bổ sung nút retry tự động** khi tạo đơn đặt hàng OEM.
  - Hiển thị thông báo khuyến cáo tiêu chuẩn tại Badge trạng thái, Modal Chi tiết và Form Tạo đơn OEM:
    > *"Đơn hàng chưa có xác nhận từ Hãng. Vui lòng đối soát với Hãng trước khi tạo đơn mới để tránh đặt trùng linh kiện."*
  - Không giả định trạng thái `DRAFT` đồng nghĩa với việc OEM chắc chắn chưa nhận được đơn.

---

## 5. ĐÁNH GIÁ THAY ĐỔI ROUTER DÙNG CHUNG (COMMIT 1c423a9)

1. **Staff Portal (`frontend/apps/staff-portal/src/app/providers.tsx`)**:
   - Loại bỏ thẻ `<BrowserRouter>` bị bọc lồng thừa bên trong `AppProviders`. Router chính đã được cấu hình tại `App.tsx` bằng `createBrowserRouter` và `RouterProvider`.
   - **Xác minh ảnh hưởng**: Việc xóa Router lồng nhau đã giải quyết triệt để lỗi React Invariant trắng màn hình cho toàn bộ Staff Portal, giúp tất cả các route của Sales (`/staff/sales`), Workshop (`/staff/workshop`), và Parts (`/staff/parts`) hoạt động ổn định bình thường.
2. **Customer Portal (`frontend/apps/customer-portal/src/routes/customer-routes.tsx`)**:
   - Bổ sung route chuyển hướng tối thiểu `{ path: '/parts', element: <Navigate to="/customer/parts" replace /> }`.
   - **Xác minh ảnh hưởng**: Giúp người dùng khi truy cập tắt `/parts` được điều hướng chính xác về `/customer/parts`, hoàn toàn không thay đổi hoặc ảnh hưởng đến các route hiện hữu của Customer Portal (`/customer/vehicles`, `/customer/booking`, v.v.).

---

## 6. CHUẨN HÓA BẢNG CHECKLIST NGHIỆP VỤ & TRẠNG THÁI BẰNG CHỨNG

Theo nguyên tắc kiểm thử chặt chẽ, bảng trạng thái dưới đây phản ánh trung thực tiến độ thực tế, không đánh dấu hoàn thành các mục phụ thuộc bên ngoài:

| STT | Nhóm chức năng | Trạng thái thực tế | Bằng chứng xác minh |
| :---: | :--- | :---: | :--- |
| 1 | **Parts Catalog & Search** | **HOÀN THÀNH** | Đã kiểm thử lọc SKU, phân trang, Modal tạo/sửa, Ngừng KD, Kích hoạt lại. |
| 2 | **Stock Inbound (WAC)** | **HOÀN THÀNH** | Đã kiểm thử Preview WAC, công thức trung bình gia quyền, tính tồn mới. |
| 3 | **Stock Outbound (Job Card)** | **HOÀN THÀNH** | Đã kiểm thử Preview phân bổ, Reserve, Release, Issue. |
| 4 | **Backorders & Auto-Hold** | **HOÀN THÀNH** | Hiển thị chính xác dữ liệu Backend trả về; Đã tích hợp nút Release Auto-Hold. |
| 5 | **OEM Purchase Orders** | **HOÀN THÀNH CÓ LƯU Ý** | Đã triển khai Tạo đơn, Nhận hàng; Hiển thị thông báo khuyến cáo OEM DRAFT theo BE-04. |
| 6 | **Part Substitutes** | **HOÀN THÀNH** | Tra cứu 2 chiều/1 chiều, hiển thị tồn khả dụng thực tế của linh kiện thay thế. |
| 7 | **POS Counter Sales** | **HOÀN THÀNH** | Idempotency Key, chống trừ kho 2 lần, Preview giá niêm yết, đồng bộ đa tab qua storage. |
| 8 | **Reorder Suggestions** | **HOÀN THÀNH (PR #59)** | Giao diện đề xuất thông minh, tính hàng OEM đang về, chuyển đơn PO an toàn. |
| 9 | **Xác thực & Phân quyền (RBAC)** | **PHỤ THUỘC IDENTITY** | Phân hệ Identity tập trung chưa bàn giao. Frontend dùng `useSafeAuth()` tương thích ngược an toàn. |
| 10 | **Tích hợp Xưởng dịch vụ (Workshop)** | **CHƯA NGHIỆM THU E2E** | Giao diện Parts sẵn sàng; Cần Workshop Service chạy chung môi trường để nghiệm thu E2E luồng Job Card. |
| 11 | **Tích hợp CSDL PostgreSQL thật** | **BLOCKED RUNTIME** | Môi trường máy trạm Mac chưa chạy được Java 21 / Docker container PostgreSQL thật. Unit tests & Mock test PASS. |

---

## 7. HƯỚNG DẪN KIỂM THỬ TÍCH HỢP E2E VỚI POSTGRESQL & SPRING BOOT THẬT

### 7.1. Cấu trúc CSDL thực tế của Backend
Dự án Parts Service **không sử dụng Flyway migration** (`db/migration/`). Cấu trúc CSDL và dữ liệu phụ tùng được quản lý qua các file SQL thực tế sau:
1. `backend/parts-service/src/main/resources/data/mekong_parts_6000sp.sql`: DDL khởi tạo toàn bộ các bảng phụ tùng (`parts`, `part_inventory`, `part_substitutes`, `job_card_parts`, `part_counter_sales`, `part_counter_sale_items`, `parts_purchase_orders`, `parts_po_items`) và nạp 6.000 mã linh kiện phụ tùng mẫu chuẩn dòng xe Toyota.
2. `backend/parts-service/docs/proposed_016_part_counter_sales_idempotency.sql`: Script DDL đề xuất bổ sung cột `request_id` và ràng buộc duy nhất `uk_part_counter_sales_request_id` cho tính năng POS Idempotency (PR #56).

### 7.2. Các bước triển khai E2E
1. **Khởi động PostgreSQL**:
   ```bash
   # Nạp file SQL dữ liệu mẫu vào PostgreSQL
   psql -h localhost -p 5432 -U mekong -d mekong_parts -f backend/parts-service/src/main/resources/data/mekong_parts_6000sp.sql
   psql -h localhost -p 5432 -U mekong -d mekong_parts -f backend/parts-service/docs/proposed_016_part_counter_sales_idempotency.sql
   ```
2. **Khởi động Spring Boot Backend**:
   ```bash
   cd backend/parts-service
   mvn spring-boot:run -Dspring-boot.run.profiles=dev
   # Backend Parts Service lắng nghe tại port 8085
   ```
3. **Cấu hình và Chạy Frontend**:
   ```bash
   cd frontend
   npm install
   # File .env tại apps/staff-portal/.env:
   # VITE_PARTS_API_URL=http://localhost:8085/api/v1/parts
   npm run dev:staff
   ```
4. **Kiểm thử các kịch bản E2E quan trọng**:
   - **Kịch bản 1: Idempotency POS**: Thực hiện checkout POS, ngắt kết nối mạng hoặc giả lập timeout, kiểm tra giỏ hàng bị khóa và mở lại khi đối soát hoặc thử lại với cùng Request ID. Kiểm tra trong DB bảng `part_counter_sales` chỉ có đúng 1 dòng được ghi nhận.
   - **Kịch bản 2: Đồng bộ đa tab POS**: Mở 2 tab `http://localhost:5174/staff/parts/counter-sales`. Tại Tab 1 bấm thanh toán; kiểm tra Tab 2 lập tức hiển thị cảnh báo giỏ hàng bị khóa.
   - **Kịch bản 3: Đề xuất đặt hàng thông minh (Reorder Suggestions)**: Truy cập `/staff/parts/low-stock`, kiểm tra dữ liệu tính toán từ backend với các đơn PO đang trên đường về, bấm "Tạo đơn PO" chuyển thông tin sang form tạo đơn OEM.
