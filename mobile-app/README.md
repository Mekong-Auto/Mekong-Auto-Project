# 🛞 Mekong Auto 3S — Ứng dụng Di động Nội bộ (Staff Mobile App - SV08)

Ứng dụng di động đa nền tảng (**React Native + Expo Router + TypeScript**) thuộc hệ thống quản lý đại lý ô tô chính hãng **Mekong Auto 3S (Sales – Service – Spare Parts)** tại Đồng Nai.

Ứng dụng được thiết kế theo ngôn ngữ **"Luxury Minimalist"** (Trắng – Đen – Xanh dương), phục vụ trực tiếp 3 vai trò tác nghiệp hiện trường tại bãi xe, 25 khoang xưởng dịch vụ và khu vực lái thử ngoài showroom.

---

## 1. Tiến độ Hoàn thành Nhiệm vụ SV08 (Mobile Developer)

### Phân hệ Cố vấn Dịch vụ (`SERVICE_ADVISOR`)

- [X] **Định danh phương tiện & Quét mã VIN:** Tích hợp `expo-camera` quét Barcode/QR số khung (VIN 17 ký tự) và tra cứu hồ sơ xe lưu hành (`customer_vehicles`).
- [X] **Cảnh báo Triệu hồi tự động (Recall Alert):** Tự động kiểm tra chiến dịch triệu hồi (`recall_campaigns`, `recall_vins`), bật khung cảnh báo đỏ và tự động đính kèm hạng mục triệu hồi vào phiếu tiếp nhận.
- [X] **Checklist Tiếp nhận & Lập Lệnh sửa chữa (Job Card):** Kiểm tra ràng buộc số ODO vào xưởng (`intake_odometer >= current_mileage`), chọn mốc bảo dưỡng định kỳ (`5k / 10k / 20k / 40k km`), mức nhiên liệu (`fuel_level`), chụp/chọn nhiều ảnh vết trầy xước thân vỏ (`intake_images` JSONB) và khởi tạo mã lệnh `JC-2026-xxxx`.

### Phân hệ Kỹ thuật viên (`TECHNICIAN`)

- [X] **Điều phối 25 Khoang xưởng (`BAY-01` → `BAY-25`):** Hiển thị danh sách hạng mục kỹ thuật (`job_tasks`) được giao kèm giờ công định mức (`standard_labor_hours`) và biển số xe.
- [X] **Cập nhật tiến độ sửa chữa Real-time:** Thao tác chuyển trạng thái *Chờ nhận việc (`DISPATCHED`)* → *Bắt đầu thực hiện (`IN_PROGRESS`)* → *Tạm dừng (`PAUSED`)* → *Hoàn thành chờ nghiệm thu (`FINISHED` / `QC_PENDING`)*.
- [X] **Đồng bộ WebSocket STOMP (`/ws/service-progress`):** Tích hợp `socketService` tự động lắng nghe lệnh phân công mới từ Quản đốc (`FOREMAN_QC`), hỗ trợ nút giả lập sự kiện Realtime kèm hiệu ứng rung xúc giác (Vibration) và Toast thông báo.

### Phân hệ Tư vấn Bán hàng (`CAR_SALES_STAFF`)

- [X] **Quản lý Lead chấm điểm AI (AI Lead Scoring):** Hiển thị danh sách khách hàng tiềm năng (`leads`) sắp xếp theo điểm số AI (`ai_score` 0–100) và nhãn phân loại `🔥 HOT`, `⚡ WARM`, `❄️ COLD`.
- [X] **Bộ lọc Chip AI & Tìm kiếm Kho VIN thông minh:** Lọc tức thì theo nhóm `HOT / WARM / COLD` (chạm lại để bỏ lọc) và tìm kiếm kho xe VIN không phân biệt hoa thường/dấu tiếng Việt có debounce `250ms`.
- [X] **Đặt lịch lái thử & Ràng buộc Bằng lái xe:** Chụp/đính kèm ảnh Giấy phép lái xe (`license_image_url` bắt buộc `NOT NULL` theo CSDL) trước khi xác nhận lịch hẹn (`test_drive_appointments`).
- [X] **Tra cứu Tồn kho VIN & Chống giữ trùng xe (Tình huống 1):** Khóa giữ số VIN (`STOCK_HOLD` / `PRE_ORDER_INCOMING`), mô phỏng xử lý xung đột khi 2 tư vấn viên cùng giữ chiếc bán tải màu đỏ cuối cùng và tự động đề xuất xe đang vận chuyển từ hãng (`INCOMING`).
- [X] **Báo giá nhanh lăn bánh (`sales_quotations`):** Tự động tính thuế trước bạ (10%), phí biển số, bảo hiểm vật chất và kiểm tra hạn mức chiết khấu tự quyết (20.000.000 VNĐ) để gắn cờ `requires_manager_approval = true` trình `SALES_MANAGER` phê duyệt.

### Nâng cấp UI/UX & Hạ tầng Kỹ thuật

- [X] **Hệ thống Design Tokens tập trung (`src/theme/tokens.ts`):** Đồng bộ toàn bộ bảng màu, bo góc, bóng đổ và typography từ màn hình đăng nhập.
- [X] **Custom `LuxuryModal` & `ReceiptCard`:** Thay thế 100% `Alert.alert` mặc định bằng hộp thoại bo góc lớn, hiệu ứng `Animated` (fade + scale) và phiếu biên lai điện tử (Receipt Card).
- [X] **Trình xem ảnh toàn màn hình (`ImageViewer`):** Hỗ trợ chạm đúp (double-tap zoom `2.4x`), chụm 2 ngón tay (`pinch-to-zoom`) và vuốt dọc để đóng khi kiểm tra ảnh vết xước xe hoặc ảnh bằng lái.
- [X] **Kéo xuống để làm mới (`Pull-to-Refresh`):** Tích hợp hook `useRefresh` (`~800ms`) trên cả 3 màn hình vai trò.
- [X] **Hạ tầng `axiosClient` & Định tuyến Microservices:** Tự động đính kèm `Authorization: Bearer <JWT>` qua `expo-secure-store`, bắt lỗi `401 Unauthorized` / mất mạng bằng tiếng Việt.

---

## 2. Kiến trúc Kết nối Microservices (6 Databases)

Ứng dụng Mobile giao tiếp với hệ thống Backend thông qua **API Gateway** (hoặc cấu hình port rời cho từng Microservice trong `.env`) tương ứng với 6 cơ sở dữ liệu PostgreSQL độc lập:

| Phân hệ Microservice           | Database Đích     | Phụ trách      | Các Endpoint & Kênh kết nối từ Mobile App                                                                                                                                                                        |
| :------------------------------- | :------------------ | :--------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **1. Identity Service**    | `mekong_identity` | SV01 / SV10      | `POST /api/v1/auth/login` (JWT Token & RBAC Roles)                                                                                                                                                                  |
| **2. Sales & CRM Service** | `mekong_sales`    | SV02 + SV09 (AI) | `GET /api/v1/sales/leadsPOST /api/v1/sales/test-drives``POST /api/v1/sales/quotations`                                                                                                                              |
| **3. Vehicle Service**     | `mekong_vehicle`  | SV03             | `GET /api/v1/vehicles/inventoryPOST /api/v1/vehicles/reservations`                                                                                                                                                  |
| **4. Workshop Service**    | `mekong_workshop` | SV04 (Bình)     | `GET /api/v1/vehicles/{vin}POST /api/v1/services/reception``GET /api/v1/services/job-cards/technician-tasksPUT /api/v1/services/job-cards/{id}/status`**WebSocket:** `ws://<HOST>:8080/ws/service-progress` |
| **5. Spare Parts Service** | `mekong_parts`    | SV05             | Đồng bộ trạng thái vật tư qua lệnh sửa chữa (`job_card_parts`)                                                                                                                                            |
| **6. Finance & Recall**    | `mekong_finance`  | SV04 (Bình)     | `GET /api/v1/services/recalls/check/{vin}`                                                                                                                                                                          |

---

## 3. Hướng dẫn Cài đặt & Khởi chạy

### Bước 1: Cài đặt thư viện

Mở Terminal và di chuyển vào thư mục `mobile-app`:

```bash
cd mobile-app
npm install
npx expo install expo-secure-store
npx expo start
```
