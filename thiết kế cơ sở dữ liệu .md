# TÀI LIỆU ĐẶC TẢ CƠ SỞ DỮ LIỆU QUAN HỆ HỆ THỐNG 3S (RDBMS 3NF)
**Mô hình:** Sales - Service - Spare Parts (3S Automotive Dealer Management System)  
**Tiêu chuẩn chuẩn hóa:** 3NF (Third Normal Form)  
**Hệ quản trị CSDL mục tiêu:** PostgreSQL 15+ / MySQL 8.0+

---

## 1. PHÂN HỆ TÀI KHOẢN, XÁC THỰC & PHÂN QUYỀN (AUTH & RBAC)

### 1.1 `users`
Bảng lưu trữ danh tính người dùng toàn hệ thống (Nội bộ & Khách hàng).

| Tên Cột | Kiểu Dữ Liệu | Ràng Buộc | Mô Tả |
| :--- | :--- | :--- | :--- |
| `user_id` | UUID | PK, DEFAULT gen_random_uuid() | Định danh duy nhất người dùng |
| `username` | VARCHAR(64) | UNIQUE, NOT NULL | Tên tài khoản đăng nhập |
| `password_hash` | VARCHAR(255) | NOT NULL | Mật khẩu băm (Argon2id/Bcrypt) |
| `full_name` | VARCHAR(100) | NOT NULL | Họ và tên |
| `email` | VARCHAR(128) | UNIQUE, NOT NULL | Địa chỉ email |
| `phone` | VARCHAR(20) | UNIQUE, NOT NULL | Số điện thoại liên hệ |
| `user_type` | VARCHAR(20) | NOT NULL, CHECK in ('CUSTOMER', 'INTERNAL') | Nhóm đối tượng truy cập |
| `is_active` | BOOLEAN | NOT NULL, DEFAULT TRUE | Trạng thái kích hoạt |
| `created_at` | TIMESTAMPTZ | NOT NULL, DEFAULT CURRENT_TIMESTAMP | Thời điểm khởi tạo |
| `updated_at` | TIMESTAMPTZ | NOT NULL, DEFAULT CURRENT_TIMESTAMP | Thời điểm cập nhật cuối |

### 1.2 `roles`
Danh mục vai trò nghiệp vụ (RBAC).

| Tên Cột | Kiểu Dữ Liệu | Ràng Buộc | Mô Tả |
| :--- | :--- | :--- | :--- |
| `role_id` | SMALLINT | PK, GENERATED ALWAYS AS IDENTITY | Khóa chính vai trò |
| `role_code` | VARCHAR(32) | UNIQUE, NOT NULL | Mã vai trò: `SYSTEM_ADMIN`, `GENERAL_MANAGER`, `SALES_MANAGER`, `CAR_SALES_STAFF`, `SERVICE_ADVISOR`, `FOREMAN_QC`, `TECHNICIAN`, `WAREHOUSE_STAFF`, `VEHICLE_WAREHOUSE`, `FINANCE_CASHIER`, `CUSTOMER` |
| `role_name` | VARCHAR(64) | NOT NULL | Tên hiển thị vai trò |
| `description` | TEXT | NULL | Diễn giải chức năng vai trò |

### 1.3 `permissions`
Danh mục quyền nguyên tử (Atomic Permissions).

| Tên Cột | Kiểu Dữ Liệu | Ràng Buộc | Mô Tả |
| :--- | :--- | :--- | :--- |
| `permission_id` | INT | PK, GENERATED ALWAYS AS IDENTITY | Khóa chính quyền |
| `permission_code` | VARCHAR(64) | UNIQUE, NOT NULL | Mã quyền (VD: `VEHICLE_HOLD_OVERRIDE`, `JOB_CARD_DISPATCH`) |
| `module` | VARCHAR(32) | NOT NULL | Phân hệ trực thuộc (SALES, SERVICE,...) |
| `description` | TEXT | NULL | Diễn giải quyền |

### 1.4 `role_permissions`
Bảng liên kết gán quyền cho vai trò.

| Tên Cột | Kiểu Dữ Liệu | Ràng Buộc | Mô Tả |
| :--- | :--- | :--- | :--- |
| `role_id` | SMALLINT | FK $\rightarrow$ `roles(role_id)` ON DELETE CASCADE | ID vai trò |
| `permission_id` | INT | FK $\rightarrow$ `permissions(permission_id)` ON DELETE CASCADE | ID quyền |

*Ràng buộc:* Composite Primary Key (`role_id`, `permission_id`).

### 1.5 `user_roles`
Bảng liên kết gán vai trò cho người dùng.

| Tên Cột | Kiểu Dữ Liệu | Ràng Buộc | Mô Tả |
| :--- | :--- | :--- | :--- |
| `user_id` | UUID | FK $\rightarrow$ `users(user_id)` ON DELETE CASCADE | ID người dùng |
| `role_id` | SMALLINT | FK $\rightarrow$ `roles(role_id)` ON DELETE CASCADE | ID vai trò |

*Ràng buộc:* Composite Primary Key (`user_id`, `role_id`).

### 1.6 `audit_logs`
Bảng nhật ký hoạt động hệ thống (System & Security Audit).

| Tên Cột | Kiểu Dữ Liệu | Ràng Buộc | Mô Tả |
| :--- | :--- | :--- | :--- |
| `log_id` | BIGINT | PK, GENERATED ALWAYS AS IDENTITY | Khóa chính bản ghi log |
| `user_id` | UUID | FK $\rightarrow$ `users(user_id)` ON DELETE SET NULL, NULL | Người thực hiện thao tác |
| `action` | VARCHAR(16) | NOT NULL, CHECK in ('INSERT', 'UPDATE', 'DELETE', 'OVERRIDE', 'LOGIN') | Hành động |
| `entity_name` | VARCHAR(64) | NOT NULL | Bảng/Thực thể chịu tác động |
| `entity_id` | VARCHAR(64) | NOT NULL | ID của thực thể chịu tác động |
| `old_values` | JSONB | NULL | Giá trị trước khi thay đổi |
| `new_values` | JSONB | NULL | Giá trị sau khi thay đổi |
| `ip_address` | VARCHAR(45) | NULL | Địa chỉ IP gửi yêu cầu |
| `created_at` | TIMESTAMPTZ | NOT NULL, DEFAULT CURRENT_TIMESTAMP | Thời điểm ghi log |

---

## 2. PHÂN HỆ KHÁCH HÀNG & CRM (CUSTOMER & LEADS)

### 2.1 `customers`
Hồ sơ pháp lý của khách hàng cá nhân / doanh nghiệp.

| Tên Cột | Kiểu Dữ Liệu | Ràng Buộc | Mô Tả |
| :--- | :--- | :--- | :--- |
| `customer_id` | UUID | PK, DEFAULT gen_random_uuid() | Khóa chính khách hàng |
| `user_id` | UUID | UNIQUE, FK $\rightarrow$ `users(user_id)` ON DELETE SET NULL, NULL | Tài khoản Customer Portal (nếu có) |
| `identity_number` | VARCHAR(32) | UNIQUE, NULL | Số CCCD/Mã số thuế doanh nghiệp |
| `full_name` | VARCHAR(100) | NOT NULL | Họ và tên khách hàng |
| `phone` | VARCHAR(20) | UNIQUE, NOT NULL | Số điện thoại chính |
| `email` | VARCHAR(128) | NULL | Thư điện tử |
| `address` | TEXT | NULL | Địa chỉ hộ khẩu/thường trú |
| `created_at` | TIMESTAMPTZ | NOT NULL, DEFAULT CURRENT_TIMESTAMP | Thời điểm tạo hồ sơ |

### 2.2 `leads`
Phễu chăm sóc khách hàng tiềm năng kèm phân loại AI.

| Tên Cột | Kiểu Dữ Liệu | Ràng Buộc | Mô Tả |
| :--- | :--- | :--- | :--- |
| `lead_id` | UUID | PK, DEFAULT gen_random_uuid() | Khóa chính Lead |
| `customer_id` | UUID | FK $\rightarrow$ `customers(customer_id)` ON DELETE SET NULL, NULL | Khách hàng liên kết (nếu đã tạo hồ sơ) |
| `assigned_sales_staff_id` | UUID | FK $\rightarrow$ `users(user_id)` ON DELETE RESTRICT, NOT NULL | Nhân viên tư vấn phụ trách |
| `source` | VARCHAR(32) | NOT NULL | Nguồn dẫn (`WEB_PORTAL`, `SHOWROOM_DIRECT`, `HOTLINE`, `FACEBOOK`, `EVENT`) |
| `interested_model_id` | INT | FK $\rightarrow$ `vehicle_models(model_id)` ON DELETE RESTRICT, NOT NULL | Dòng xe quan tâm |
| `lead_status` | VARCHAR(24) | NOT NULL, CHECK in ('NEW', 'CONTACTED', 'TEST_DRIVEN', 'NEGOTIATING', 'WON', 'LOST') | Trạng thái phễu |
| `ai_score` | DECIMAL(5,2) | NOT NULL, DEFAULT 0.00, CHECK (ai_score BETWEEN 0.00 AND 100.00) | Điểm đánh giá tiềm năng từ AI |
| `ai_classification` | VARCHAR(8) | NOT NULL, CHECK in ('HOT', 'WARM', 'COLD') | Nhóm xếp loại tiềm năng |
| `last_contact_date` | TIMESTAMPTZ | NULL | Thời điểm tương tác gần nhất |
| `next_follow_up_date`| TIMESTAMPTZ | NULL | Hạn tương tác kế tiếp (quá hạn sẽ bị quản lý điều chuyển) |
| `created_at` | TIMESTAMPTZ | NOT NULL, DEFAULT CURRENT_TIMESTAMP | Thời điểm tạo Lead |
| `updated_at` | TIMESTAMPTZ | NOT NULL, DEFAULT CURRENT_TIMESTAMP | Thời điểm cập nhật |

### 2.3 `test_drive_appointments`
Lịch hẹn lái thử phương tiện.

| Tên Cột | Kiểu Dữ Liệu | Ràng Buộc | Mô Tả |
| :--- | :--- | :--- | :--- |
| `appointment_id` | UUID | PK, DEFAULT gen_random_uuid() | Khóa chính lịch hẹn lái thử |
| `lead_id` | UUID | FK $\rightarrow$ `leads(lead_id)` ON DELETE RESTRICT, NOT NULL | Lead đăng ký |
| `customer_id` | UUID | FK $\rightarrow$ `customers(customer_id)` ON DELETE RESTRICT, NOT NULL | Thông tin người lái thử |
| `vehicle_inventory_id`| VARCHAR(17) | FK $\rightarrow$ `vehicle_inventory(vin)` ON DELETE RESTRICT, NOT NULL | Xe phục vụ lái thử (`vin`) |
| `sales_staff_id` | UUID | FK $\rightarrow$ `users(user_id)` ON DELETE RESTRICT, NOT NULL | Nhân viên đi cùng |
| `appointment_date` | TIMESTAMPTZ | NOT NULL | Thời gian hẹn |
| `license_image_url` | TEXT | NOT NULL | Ảnh bằng lái xe hợp lệ |
| `status` | VARCHAR(16) | NOT NULL, CHECK in ('SCHEDULED', 'COMPLETED', 'CANCELLED') | Trạng thái lịch |
| `feedback_notes` | TEXT | NULL | Nhận xét của khách sau lái thử |

---

## 3. PHÂN HỆ QUẢN LÝ XE & KHO XE (VEHICLE INVENTORY)

### 3.1 `vehicle_models`
Danh mục các dòng sản phẩm chung.

| Tên Cột | Kiểu Dữ Liệu | Ràng Buộc | Mô Tả |
| :--- | :--- | :--- | :--- |
| `model_id` | INT | PK, GENERATED ALWAYS AS IDENTITY | Khóa chính mẫu xe |
| `model_code` | VARCHAR(32) | UNIQUE, NOT NULL | Mã mẫu xe (VD: `CROSS-2026`) |
| `model_name` | VARCHAR(64) | NOT NULL | Tên thương mại dòng xe |
| `segment` | VARCHAR(16) | NOT NULL | Phân khúc (Sedan, SUV, B, C, D) |
| `manufacturer` | VARCHAR(64) | NOT NULL | Hãng sản xuất |

### 3.2 `vehicle_variants`
Chi tiết phiên bản, thông số kỹ thuật và giá niêm yết.

| Tên Cột | Kiểu Dữ Liệu | Ràng Buộc | Mô Tả |
| :--- | :--- | :--- | :--- |
| `variant_id` | INT | PK, GENERATED ALWAYS AS IDENTITY | Khóa chính phiên bản |
| `model_id` | INT | FK $\rightarrow$ `vehicle_models(model_id)` ON DELETE RESTRICT, NOT NULL | Mẫu xe trực thuộc |
| `variant_name` | VARCHAR(64) | NOT NULL | Tên phiên bản (VD: `1.8 HEV Hybrid Premium`) |
| `color_code` | VARCHAR(16) | NOT NULL | Mã màu ngoại thất (VD: `1K9-METALLIC`) |
| `engine_type` | VARCHAR(32) | NOT NULL | Loại động cơ |
| `transmission` | VARCHAR(32) | NOT NULL | Hộp số |
| `listed_price` | DECIMAL(15,2) | NOT NULL, CHECK (listed_price > 0) | Giá niêm yết hãng |

### 3.3 `vehicle_inventory`
Từng chiếc xe vật lý cụ thể (Định danh theo số khung VIN).

| Tên Cột | Kiểu Dữ Liệu | Ràng Buộc | Mô Tả |
| :--- | :--- | :--- | :--- |
| `vin` | VARCHAR(17) | PK | Chuỗi 17 ký tự số khung định danh toàn cầu |
| `variant_id` | INT | FK $\rightarrow$ `vehicle_variants(variant_id)` ON DELETE RESTRICT, NOT NULL | Phiên bản xe |
| `engine_number` | VARCHAR(32) | UNIQUE, NOT NULL | Số máy |
| `color` | VARCHAR(32) | NOT NULL | Màu sơn thực tế |
| `status` | VARCHAR(20) | NOT NULL, CHECK in ('INCOMING', 'IN_WAREHOUSE', 'DISPLAY', 'TEST_DRIVE', 'HOLD', 'SOLD', 'DELIVERED') | Trạng thái luân chuyển |
| `location` | VARCHAR(64) | NOT NULL | Vị trí kho bãi/showroom thực tế |
| `pdi_status` | VARCHAR(16) | NOT NULL, DEFAULT 'PENDING', CHECK in ('PENDING', 'PASSED', 'FAILED') | Trạng thái kiểm tra kỹ thuật tiền bàn giao |
| `pdi_checked_by`| UUID | FK $\rightarrow$ `users(user_id)` ON DELETE SET NULL, NULL | Thủ kho xe/kỹ thuật PDI thực hiện |
| `pdi_checked_at`| TIMESTAMPTZ | NULL | Thời điểm xác nhận PDI |
| `arrival_date` | DATE | NULL | Ngày xe nhập bãi |
| `created_at` | TIMESTAMPTZ | NOT NULL, DEFAULT CURRENT_TIMESTAMP | Thời điểm ghi nhận hệ thống |

### 3.4 `vin_reservations`
Lệnh khóa/giữ xe khi khách hàng đặt cọc hoặc đặt xe sắp về kho.

| Tên Cột | Kiểu Dữ Liệu | Ràng Buộc | Mô Tả |
| :--- | :--- | :--- | :--- |
| `reservation_id` | UUID | PK, DEFAULT gen_random_uuid() | Khóa chính lệnh giữ xe |
| `vin` | VARCHAR(17) | FK $\rightarrow$ `vehicle_inventory(vin)` ON DELETE RESTRICT, NOT NULL | Số VIN được giữ |
| `lead_id` | UUID | FK $\rightarrow$ `leads(lead_id)` ON DELETE RESTRICT, NOT NULL | Khách hàng tiềm năng giữ xe |
| `sales_staff_id` | UUID | FK $\rightarrow$ `users(user_id)` ON DELETE RESTRICT, NOT NULL | Nhân viên lập lệnh |
| `approved_by_manager_id` | UUID | FK $\rightarrow$ `users(user_id)` ON DELETE SET NULL, NULL | Trưởng phòng kinh doanh phê duyệt gia hạn/hủy |
| `deposit_id` | UUID | FK $\rightarrow$ `transactions(transaction_id)` ON DELETE SET NULL, NULL | Giao dịch cọc làm căn cứ khóa cứng |
| `hold_type` | VARCHAR(24) | NOT NULL, CHECK in ('PRE_ORDER_INCOMING', 'STOCK_HOLD') | Loại hình khóa xe |
| `status` | VARCHAR(20) | NOT NULL, CHECK in ('PENDING_DEPOSIT', 'LOCKED', 'EXPIRED', 'CANCELLED', 'CONVERTED_CONTRACT') | Trạng thái giữ xe |
| `expires_at` | TIMESTAMPTZ | NOT NULL | Thời điểm hết hạn hiệu lực giữ xe |
| `created_at` | TIMESTAMPTZ | NOT NULL, DEFAULT CURRENT_TIMESTAMP | Thời điểm lập lệnh |

---

## 4. PHÂN HỆ BÁN HÀNG & BÀN GIAO XE (SALES & HANDOVER)

### 4.1 `sales_quotations`
Báo giá xe và chi phí lăn bánh.

| Tên Cột | Kiểu Dữ Liệu | Ràng Buộc | Mô Tả |
| :--- | :--- | :--- | :--- |
| `quotation_id` | UUID | PK, DEFAULT gen_random_uuid() | Khóa chính báo giá |
| `lead_id` | UUID | FK $\rightarrow$ `leads(lead_id)` ON DELETE RESTRICT, NOT NULL | Lead nhận báo giá |
| `variant_id` | INT | FK $\rightarrow$ `vehicle_variants(variant_id)` ON DELETE RESTRICT, NOT NULL | Phiên bản xe |
| `sales_staff_id` | UUID | FK $\rightarrow$ `users(user_id)` ON DELETE RESTRICT, NOT NULL | Nhân viên lập báo giá |
| `base_price` | DECIMAL(15,2) | NOT NULL | Giá cơ sở thời điểm báo |
| `discount_amount` | DECIMAL(15,2) | NOT NULL, DEFAULT 0.00 | Mức giảm giá/chiết khấu |
| `registration_fee_estimated` | DECIMAL(15,2) | NOT NULL, DEFAULT 0.00 | Thuế trước bạ dự tính |
| `insurance_estimated` | DECIMAL(15,2) | NOT NULL, DEFAULT 0.00 | Chi phí bảo hiểm vật chất dự tính |
| `total_amount` | DECIMAL(15,2) | NOT NULL | Tổng dự toán lăn bánh |
| `requires_manager_approval` | BOOLEAN | NOT NULL, DEFAULT FALSE | Đánh dấu giảm giá vượt hạn mức |
| `approval_status` | VARCHAR(16) | NOT NULL, DEFAULT 'DRAFT', CHECK in ('DRAFT', 'PENDING', 'APPROVED', 'REJECTED') | Trạng thái phê duyệt báo giá |

### 4.2 `sales_contracts`
Hợp đồng mua bán xe pháp lý.

| Tên Cột | Kiểu Dữ Liệu | Ràng Buộc | Mô Tả |
| :--- | :--- | :--- | :--- |
| `lead_id` | UUID | FK $\rightarrow$ `leads(lead_id)` ON DELETE RESTRICT, NOT NULL | Lead phát sinh hợp đồng |
| `contract_id` | UUID | PK, DEFAULT gen_random_uuid() | Khóa chính hợp đồng |
| `contract_number`| VARCHAR(32) | UNIQUE, NOT NULL | Số hiệu hợp đồng (VD: `HDMB-2026-0089`) |
| `customer_id` | UUID | FK $\rightarrow$ `customers(customer_id)` ON DELETE RESTRICT, NOT NULL | Chủ thể ký hợp đồng |
| `vin` | VARCHAR(17) | UNIQUE, FK $\rightarrow$ `vehicle_inventory(vin)` ON DELETE RESTRICT, NOT NULL | Xe gắn liền với hợp đồng |
| `sales_staff_id` | UUID | FK $\rightarrow$ `users(user_id)` ON DELETE RESTRICT, NOT NULL | Nhân viên đại diện bán |
| `total_price` | DECIMAL(15,2) | NOT NULL | Giá trị thanh toán chốt |
| `paid_amount` | DECIMAL(15,2) | NOT NULL, DEFAULT 0.00 | Số tiền đã tích lũy thanh toán |
| `contract_status`| VARCHAR(20) | NOT NULL, CHECK in ('DRAFT', 'DEPOSITED', 'DISBURSED', 'FULLY_PAID', 'CANCELLED') | Tiến độ thanh toán hợp đồng |
| `created_at` | TIMESTAMPTZ | NOT NULL, DEFAULT CURRENT_TIMESTAMP | Thời điểm lập hợp đồng |
| `signed_at` | TIMESTAMPTZ | NULL | Thời điểm ký hợp đồng |

### 4.3 `vehicle_handovers`
Biên bản bàn giao xe chính thức cho khách hàng.

| Tên Cột | Kiểu Dữ Liệu | Ràng Buộc | Mô Tả |
| :--- | :--- | :--- | :--- |
| `handover_id` | UUID | PK, DEFAULT gen_random_uuid() | Khóa chính biên bản giao xe |
| `contract_id` | UUID | UNIQUE, FK $\rightarrow$ `sales_contracts(contract_id)` ON DELETE RESTRICT, NOT NULL | Hợp đồng tham chiếu |
| `vin` | VARCHAR(17) | FK $\rightarrow$ `vehicle_inventory(vin)` ON DELETE RESTRICT, NOT NULL | Số VIN bàn giao |
| `sales_staff_id` | UUID | FK $\rightarrow$ `users(user_id)` ON DELETE RESTRICT, NOT NULL | Nhân viên bàn giao |
| `handover_date` | TIMESTAMPTZ | NOT NULL | Thời điểm thực tế nhận xe |
| `odometer_reading`| INT | NOT NULL, CHECK (odometer_reading >= 0) | Số km trên đồng hồ khi xuất xưởng |
| `checklist_result`| JSONB | NOT NULL | Kết quả kiểm tra phụ kiện/tình trạng xe |
| `customer_signature_url` | TEXT | NOT NULL | Chữ ký điện tử của khách hàng |
| `status` | VARCHAR(16) | NOT NULL, CHECK in ('DRAFT', 'COMPLETED') | Trạng thái biên bản |

---

## 5. PHÂN HỆ XƯỞNG DỊCH VỤ (SERVICE & WORKSHOP)

### 5.1 `customer_vehicles`
Hồ sơ xe lưu hành (Sổ bảo hành điện tử).

| Tên Cột | Kiểu Dữ Liệu | Ràng Buộc | Mô Tả |
| :--- | :--- | :--- | :--- |
| `vin` | VARCHAR(17) | PK | Mã định danh xe làm dịch vụ |
| `license_plate` | VARCHAR(16) | NOT NULL | Biển số xe hiện tại |
| `customer_id` | UUID | FK $\rightarrow$ `customers(customer_id)` ON DELETE RESTRICT, NOT NULL | Chủ sở hữu hiện tại |
| `brand` | VARCHAR(32) | NOT NULL | Nhãn hiệu xe |
| `model` | VARCHAR(64) | NOT NULL | Dòng xe |
| `production_year`| SMALLINT | NOT NULL | Năm sản xuất |
| `current_mileage`| INT | NOT NULL, DEFAULT 0, CHECK (current_mileage >= 0) | Mốc km ghi nhận mới nhất |

*Ghi chú toàn vẹn:* Với xe xuất xưởng từ đại lý, `vin` tồn tại trong `vehicle_inventory`. Với xe bên ngoài vào làm dịch vụ, tạo bản ghi trực tiếp tại đây.

### 5.2 `service_appointments`
Lịch đặt trước dịch vụ sửa chữa/bảo dưỡng.

| Tên Cột | Kiểu Dữ Liệu | Ràng Buộc | Mô Tả |
| :--- | :--- | :--- | :--- |
| `appointment_id` | UUID | PK, DEFAULT gen_random_uuid() | Khóa chính lịch hẹn xưởng |
| `vin` | VARCHAR(17) | FK $\rightarrow$ `customer_vehicles(vin)` ON DELETE RESTRICT, NOT NULL | Xe hẹn bảo dưỡng |
| `customer_id` | UUID | FK $\rightarrow$ `customers(customer_id)` ON DELETE RESTRICT, NOT NULL | Khách hàng hẹn |
| `service_advisor_id` | UUID | FK $\rightarrow$ `users(user_id)` ON DELETE SET NULL, NULL | Cố vấn dịch vụ được chỉ định trước |
| `scheduled_time` | TIMESTAMPTZ | NOT NULL | Thời gian tiếp nhận dự kiến |
| `mileage_milestone` | INT | NULL | Mốc km cần bảo dưỡng (5.000, 10.000...) |
| `appointment_type` | VARCHAR(24) | NOT NULL, CHECK in ('PERIODIC_MAINTENANCE', 'RECALL', 'GENERAL_REPAIR') | Loại hình dịch vụ |
| `status` | VARCHAR(16) | NOT NULL, CHECK in ('BOOKED', 'ARRIVED', 'CANCELLED') | Trạng thái hẹn |

### 5.3 `job_cards`
Lệnh sửa chữa trung tâm (Hạt nhân điều hành xưởng dịch vụ).

| Tên Cột | Kiểu Dữ Liệu | Ràng Buộc | Mô Tả |
| :--- | :--- | :--- | :--- |
| `job_card_id` | UUID | PK, DEFAULT gen_random_uuid() | Khóa chính lệnh sửa chữa |
| `job_card_number`| VARCHAR(32) | UNIQUE, NOT NULL | Số hiệu lệnh xưởng (VD: `JC-2026-1024`) |
| `vin` | VARCHAR(17) | FK $\rightarrow$ `customer_vehicles(vin)` ON DELETE RESTRICT, NOT NULL | Xe đang tiếp nhận |
| `customer_id` | UUID | FK $\rightarrow$ `customers(customer_id)` ON DELETE RESTRICT, NOT NULL | Khách hàng mang xe đến |
| `service_advisor_id` | UUID | FK $\rightarrow$ `users(user_id)` ON DELETE RESTRICT, NOT NULL | Cố vấn dịch vụ tiếp nhận |
| `foreman_id` | UUID | FK $\rightarrow$ `users(user_id)` ON DELETE RESTRICT, NOT NULL | Quản đốc chịu trách nhiệm phân bổ |
| `intake_odometer`| INT | NOT NULL, CHECK (intake_odometer >= 0) | Số km đồng hồ lúc vào xưởng |
| `fuel_level` | VARCHAR(16) | NOT NULL | Mức nhiên liệu tiếp nhận |
| `intake_images` | JSONB | NOT NULL, DEFAULT '[]' | Mảng liên kết hình ảnh hiện trạng xước/móp |
| `initial_symptoms`| TEXT | NOT NULL | Yêu cầu/hiện tượng khách mô tả |
| `status` | VARCHAR(24) | NOT NULL, CHECK in ('INTAKE', 'QUOTED', 'CUSTOMER_APPROVED', 'IN_PROGRESS', 'QC_PENDING', 'QC_PASSED', 'PAYMENT_PENDING', 'COMPLETED', 'CLOSED') | Tiến độ vòng đời lệnh sửa chữa |
| `start_time` | TIMESTAMPTZ | NULL | Thời điểm chính thức bắt đầu sửa |
| `end_time` | TIMESTAMPTZ | NULL | Thời điểm hoàn thành xong xưởng |
| `created_at` | TIMESTAMPTZ | NOT NULL, DEFAULT CURRENT_TIMESTAMP | Thời điểm mở lệnh tiếp nhận |

### 5.4 `service_quotations`
Báo giá điện tử gửi khách hàng phê duyệt các hạng mục công và vật tư.

| Tên Cột | Kiểu Dữ Liệu | Ràng Buộc | Mô Tả |
| :--- | :--- | :--- | :--- |
| `quotation_id` | UUID | PK, DEFAULT gen_random_uuid() | Khóa chính báo giá xưởng |
| `job_card_id` | UUID | FK $\rightarrow$ `job_cards(job_card_id)` ON DELETE CASCADE, NOT NULL | Lệnh xưởng gắn kết |
| `total_labor_cost`| DECIMAL(15,2) | NOT NULL, DEFAULT 0.00 | Tổng tiền công thợ |
| `total_parts_cost`| DECIMAL(15,2) | NOT NULL, DEFAULT 0.00 | Tổng chi phí phụ tùng |
| `tax_amount` | DECIMAL(15,2) | NOT NULL, DEFAULT 0.00 | Tiền thuế VAT |
| `grand_total` | DECIMAL(15,2) | NOT NULL | Tổng tiền phải trả |
| `customer_approved_at` | TIMESTAMPTZ | NULL | Thời điểm khách chốt duyệt trên App |
| `status` | VARCHAR(24) | NOT NULL, CHECK in ('DRAFT', 'SENT_TO_CUSTOMER', 'PARTIALLY_APPROVED', 'APPROVED', 'REJECTED') | Trạng thái đồng thuận |

### 5.5 `service_bays`
Danh mục 25 khoang làm việc kỹ thuật trong xưởng.

| Tên Cột | Kiểu Dữ Liệu | Ràng Buộc | Mô Tả |
| :--- | :--- | :--- | :--- |
| `bay_id` | SMALLINT | PK, GENERATED ALWAYS AS IDENTITY | Khóa chính khoang xưởng |
| `bay_number` | VARCHAR(16) | UNIQUE, NOT NULL | Ký hiệu định danh khoang (VD: `BAY-01` $\rightarrow$ `BAY-25`) |
| `bay_type` | VARCHAR(20) | NOT NULL, CHECK in ('QUICK_SERVICE', 'HEAVY_REPAIR', 'PAINT_BODY', 'WASH') | Phân loại năng lực khoang |
| `is_active` | BOOLEAN | NOT NULL, DEFAULT TRUE | Trạng thái khoang đang hoạt động |

### 5.6 `job_tasks`
Hạng mục công việc kỹ thuật cụ thể (Dữ liệu điều khiển Kanban).

| Tên Cột | Kiểu Dữ Liệu | Ràng Buộc | Mô Tả |
| :--- | :--- | :--- | :--- |
| `task_id` | UUID | PK, DEFAULT gen_random_uuid() | Khóa chính công việc |
| `job_card_id` | UUID | FK $\rightarrow$ `job_cards(job_card_id)` ON DELETE CASCADE, NOT NULL | Lệnh xưởng sở hữu |
| `bay_id` | SMALLINT | FK $\rightarrow$ `service_bays(bay_id)` ON DELETE SET NULL, NULL | Khoang xưởng chỉ định |
| `technician_id` | UUID | FK $\rightarrow$ `users(user_id)` ON DELETE SET NULL, NULL | Kỹ thuật viên phụ trách |
| `task_name` | VARCHAR(128) | NOT NULL | Nội dung thao tác kỹ thuật |
| `standard_labor_hours` | DECIMAL(4,2) | NOT NULL, CHECK (standard_labor_hours >= 0) | Định mức thời gian tiêu chuẩn |
| `hourly_rate` | DECIMAL(15,2) | NOT NULL | Đơn giá nhân công/giờ |
| `status` | VARCHAR(16) | NOT NULL, DEFAULT 'PENDING', CHECK in ('PENDING', 'DISPATCHED', 'IN_PROGRESS', 'PAUSED', 'FINISHED') | Trạng thái thực thi |
| `started_at` | TIMESTAMPTZ | NULL | Thời điểm KTV bấm bắt đầu trên mobile |
| `finished_at` | TIMESTAMPTZ | NULL | Thời điểm KTV bấm kết thúc trên mobile |

### 5.7 `qc_inspections`
Biên bản kiểm tra chất lượng và chạy thử xe trước bàn giao.

| Tên Cột | Kiểu Dữ Liệu | Ràng Buộc | Mô Tả |
| :--- | :--- | :--- | :--- |
| `qc_id` | UUID | PK, DEFAULT gen_random_uuid() | Khóa chính biên bản QC |
| `job_card_id` | UUID | FK $\rightarrow$ `job_cards(job_card_id)` ON DELETE RESTRICT, NOT NULL | Lệnh sửa chữa cần nghiệm thu |
| `inspector_id` | UUID | FK $\rightarrow$ `users(user_id)` ON DELETE RESTRICT, NOT NULL | Quản đốc thực hiện kiểm tra |
| `test_drive_required` | BOOLEAN | NOT NULL, DEFAULT FALSE | Có chạy thử ngoài đường hay không |
| `checklist_items`| JSONB | NOT NULL | Danh sách tiêu chí nghiệm thu |
| `result` | VARCHAR(8) | NOT NULL, CHECK in ('PASSED', 'FAILED') | Đánh giá cuối cùng |
| `failure_reason` | TEXT | NULL | Lý do không đạt (nếu có để làm lại task) |
| `inspected_at` | TIMESTAMPTZ | NOT NULL, DEFAULT CURRENT_TIMESTAMP | Thời điểm nghiệm thu |

---

## 6. PHÂN HỆ PHỤ TÙNG & QUẢN LÝ KHO (SPARE PARTS & INVENTORY)

### 6.1 `parts`
Danh mục chi tiết phụ tùng/vật tư chính hãng.

| Tên Cột | Kiểu Dữ Liệu | Ràng Buộc | Mô Tả |
| :--- | :--- | :--- | :--- |
| `part_id` | UUID | PK, DEFAULT gen_random_uuid() | Khóa chính phụ tùng |
| `part_number` | VARCHAR(64) | UNIQUE, NOT NULL | Mã phụ tùng quy chuẩn toàn cầu của hãng |
| `part_name` | VARCHAR(128) | NOT NULL | Tên linh kiện |
| `unit` | VARCHAR(16) | NOT NULL | Đơn vị tính (Cái, Lít, Bộ, Bình) |
| `unit_cost` | DECIMAL(15,2) | NOT NULL, CHECK (unit_cost >= 0) | Giá nhập kho tiêu chuẩn |
| `retail_price` | DECIMAL(15,2) | NOT NULL, CHECK (retail_price >= unit_cost) | Giá bán lẻ/xuất xưởng |
| `warranty_months`| SMALLINT | NOT NULL, DEFAULT 0 | Thời hạn bảo hành phụ tùng (tháng) |
| `min_safety_stock`| INT | NOT NULL, DEFAULT 0 | Ngưỡng báo động tồn kho tối thiểu |

### 6.2 `part_inventory`
Quản lý tồn kho thực tế và giữ chỗ theo vị trí kho.

| Tên Cột | Kiểu Dữ Liệu | Ràng Buộc | Mô Tả |
| :--- | :--- | :--- | :--- |
| `inventory_id` | INT | PK, GENERATED ALWAYS AS IDENTITY | Khóa chính dòng tồn kho |
| `part_id` | UUID | UNIQUE, FK $\rightarrow$ `parts(part_id)` ON DELETE RESTRICT, NOT NULL | Phụ tùng theo dõi |
| `warehouse_location` | VARCHAR(64) | NOT NULL | Vị trí (Kệ-Dãy-Tầng) |
| `quantity_on_hand` | INT | NOT NULL, DEFAULT 0, CHECK (quantity_on_hand >= 0) | Tồn vật lý trong kho |
| `quantity_reserved`| INT | NOT NULL, DEFAULT 0, CHECK (quantity_reserved >= 0) | Số lượng đã giữ cho lệnh xưởng |
| `quantity_available`| INT | GENERATED ALWAYS AS (quantity_on_hand - quantity_reserved) STORED | Số lượng thực tế sẵn sàng xuất |

*Ràng buộc logic:* `quantity_on_hand` $\ge$ `quantity_reserved`.

### 6.3 `job_card_parts`
Vật tư xuất dùng theo từng lệnh xưởng.

| Tên Cột | Kiểu Dữ Liệu | Ràng Buộc | Mô Tả |
| :--- | :--- | :--- | :--- |
| `item_id` | UUID | PK, DEFAULT gen_random_uuid() | Khóa chính chi tiết cấp phát |
| `job_card_id` | UUID | FK $\rightarrow$ `job_cards(job_card_id)` ON DELETE CASCADE, NOT NULL | Lệnh dịch vụ nhận vật tư |
| `part_id` | UUID | FK $\rightarrow$ `parts(part_id)` ON DELETE RESTRICT, NOT NULL | Phụ tùng yêu cầu |
| `quantity_requested` | INT | NOT NULL, CHECK (quantity_requested > 0) | Số lượng cần dùng |
| `quantity_issued`| INT | NOT NULL, DEFAULT 0, CHECK (quantity_issued >= 0) | Số lượng kho đã xuất thực tế |
| `unit_price` | DECIMAL(15,2) | NOT NULL | Giá tính cho khách tại thời điểm xuất |
| `status` | VARCHAR(20) | NOT NULL, CHECK in ('DRAFT', 'WAITING_APPROVAL', 'APPROVED', 'RESERVED', 'OUT_OF_STOCK', 'ISSUED', 'RETURNED') | Trạng thái cấp phát phụ tùng |
| `issued_by` | UUID | FK $\rightarrow$ `users(user_id)` ON DELETE SET NULL, NULL | Thủ kho xuất vật tư |
| `issued_at` | TIMESTAMPTZ | NULL | Thời điểm giao phụ tùng cho thợ |

### 6.4 `parts_purchase_orders`
Đơn đặt hàng Backorder gửi nhà máy/hãng khi cảnh báo thiếu linh kiện.

| Tên Cột | Kiểu Dữ Liệu | Ràng Buộc | Mô Tả |
| :--- | :--- | :--- | :--- |
| `po_id` | UUID | PK, DEFAULT gen_random_uuid() | Khóa chính đơn mua hàng |
| `po_number` | VARCHAR(32) | UNIQUE, NOT NULL | Số PO (VD: `PO-PARTS-2026-0045`) |
| `created_by` | UUID | FK $\rightarrow$ `users(user_id)` ON DELETE RESTRICT, NOT NULL | Thủ kho tạo yêu cầu |
| `order_status` | VARCHAR(20) | NOT NULL, CHECK in ('DRAFT', 'ORDERED_FACTORY', 'IN_TRANSIT', 'RECEIVED') | Trạng thái đặt hàng nhà máy |
| `expected_delivery_date` | DATE | NULL | Ngày dự kiến hàng cập cảng/kho |
| `created_at` | TIMESTAMPTZ | NOT NULL, DEFAULT CURRENT_TIMESTAMP | Thời điểm tạo đơn đặt |

### 6.5 `parts_po_items`
Chi tiết danh mục phụ tùng cần mua theo đơn Backorder.

| Tên Cột | Kiểu Dữ Liệu | Ràng Buộc | Mô Tả |
| :--- | :--- | :--- | :--- |
| `po_item_id` | INT | PK, GENERATED ALWAYS AS IDENTITY | Khóa chính dòng đặt hàng |
| `po_id` | UUID | FK $\rightarrow$ `parts_purchase_orders(po_id)` ON DELETE CASCADE, NOT NULL | Thuộc đơn mua nào |
| `part_id` | UUID | FK $\rightarrow$ `parts(part_id)` ON DELETE RESTRICT, NOT NULL | Phụ tùng cần mua |
| `quantity_ordered`| INT | NOT NULL, CHECK (quantity_ordered > 0) | Số lượng đặt nhà máy |
| `quantity_received`| INT | NOT NULL, DEFAULT 0, CHECK (quantity_received >= 0) | Số lượng kho đã nhận thực tế |

---

## 7. PHÂN HỆ TÀI CHÍNH, HÓA ĐƠN & THU TIỀN (FINANCE & CASHIER)

### 7.1 `invoices`
Hóa đơn tài chính tổng hợp (Chốt chặn nghiệp vụ trước bàn giao).

| Tên Cột | Kiểu Dữ Liệu | Ràng Buộc | Mô Tả |
| :--- | :--- | :--- | :--- |
| `invoice_id` | UUID | PK, DEFAULT gen_random_uuid() | Khóa chính hóa đơn |
| `invoice_number` | VARCHAR(32) | UNIQUE, NOT NULL | Số hóa đơn tài chính VAT |
| `invoice_type` | VARCHAR(20) | NOT NULL, CHECK in ('VEHICLE_SALES', 'SERVICE_REPAIR', 'PARTS_RETAIL') | Loại hình doanh thu |
| `reference_id` | UUID | NOT NULL | ID đối tượng gốc (`sales_contracts`, `job_cards`) |
| `customer_id` | UUID | FK $\rightarrow$ `customers(customer_id)` ON DELETE RESTRICT, NOT NULL | Đối tượng thanh toán |
| `subtotal` | DECIMAL(15,2) | NOT NULL | Tổng tiền trước thuế |
| `tax_rate` | DECIMAL(4,2) | NOT NULL, DEFAULT 0.10 | Thuế suất (VD: 0.08, 0.10) |
| `tax_amount` | DECIMAL(15,2) | NOT NULL | Giá trị thuế VAT |
| `final_amount` | DECIMAL(15,2) | NOT NULL | Tổng tiền thực thu |
| `is_cleared` | BOOLEAN | NOT NULL, DEFAULT FALSE | Đã thanh toán đủ 100% |
| `cleared_by` | UUID | FK $\rightarrow$ `users(user_id)` ON DELETE SET NULL, NULL | Thu quỹ ký duyệt đối soát |
| `cleared_at` | TIMESTAMPTZ | NULL | Thời điểm thanh toán tất toán |

### 7.2 `transactions`
Các giao dịch tiền mặt, quẹt thẻ POS hoặc chuyển khoản đối soát.

| Tên Cột | Kiểu Dữ Liệu | Ràng Buộc | Mô Tả |
| :--- | :--- | :--- | :--- |
| `transaction_id` | UUID | PK, DEFAULT gen_random_uuid() | Khóa chính giao dịch tiền |
| `invoice_id` | UUID | FK $\rightarrow$ `invoices(invoice_id)` ON DELETE SET NULL, NULL | Gắn vào hóa đơn (nếu có hóa đơn) |
| `payment_purpose`| VARCHAR(24) | NOT NULL, CHECK in ('CAR_DEPOSIT', 'CONTRACT_INSTALLMENT', 'REGISTRATION_FEE', 'PLATE_FEE', 'SERVICE_PAYMENT') | Mục đích thu/chi |
| `amount` | DECIMAL(15,2) | NOT NULL, CHECK (amount > 0) | Số tiền giao dịch |
| `payment_method` | VARCHAR(16) | NOT NULL, CHECK in ('CASH', 'BANK_TRANSFER', 'POS', 'CREDIT') | Phương thức giao dịch |
| `cashier_id` | UUID | FK $\rightarrow$ `users(user_id)` ON DELETE RESTRICT, NOT NULL | Thu quỹ thực hiện giao dịch |
| `transaction_date`| TIMESTAMPTZ | NOT NULL, DEFAULT CURRENT_TIMESTAMP | Thời điểm hạch toán tiền |
| `status` | VARCHAR(16) | NOT NULL, CHECK in ('PENDING', 'CONFIRMED', 'VOIDED') | Trạng thái đối soát |

---

## 8. PHÂN HỆ HẬU MÃI, TRIỆU HỒI & ĐÁNH GIÁ (WARRANTY, RECALL & CSAT)

### 8.1 `warranty_records`
Hồ sơ yêu cầu hãng bảo hành chi trả (Warranty Claim).

| Tên Cột | Kiểu Dữ Liệu | Ràng Buộc | Mô Tả |
| :--- | :--- | :--- | :--- |
| `warranty_id` | UUID | PK, DEFAULT gen_random_uuid() | Khóa chính hồ sơ bảo hành |
| `vin` | VARCHAR(17) | FK $\rightarrow$ `customer_vehicles(vin)` ON DELETE RESTRICT, NOT NULL | Số khung được bảo hành |
| `job_card_id` | UUID | FK $\rightarrow$ `job_cards(job_card_id)` ON DELETE RESTRICT, NOT NULL | Phiếu xưởng phát sinh lỗi bảo hành |
| `part_id` | UUID | FK $\rightarrow$ `parts(part_id)` ON DELETE SET NULL, NULL | Phụ tùng được claim đổi mới |
| `claim_type` | VARCHAR(20) | NOT NULL, CHECK in ('ROUTINE_WARRANTY', 'FACTORY_CLAIM') | Nhóm bảo hành |
| `claim_status` | VARCHAR(32) | NOT NULL, CHECK in ('SUBMITTED_TO_FACTORY', 'APPROVED_BY_FACTORY', 'REJECTED_BY_FACTORY') | Tiến trình phê duyệt từ hãng |
| `claim_amount` | DECIMAL(15,2) | NOT NULL, CHECK (claim_amount >= 0) | Số tiền đề nghị hãng thanh toán |

### 8.2 `recall_campaigns`
Chiến dịch triệu hồi kỹ thuật từ nhà máy sản xuất.

| Tên Cột | Kiểu Dữ Liệu | Ràng Buộc | Mô Tả |
| :--- | :--- | :--- | :--- |
| `campaign_id` | INT | PK, GENERATED ALWAYS AS IDENTITY | Khóa chính chiến dịch |
| `campaign_code` | VARCHAR(32) | UNIQUE, NOT NULL | Mã chiến dịch triệu hồi quốc tế |
| `title` | VARCHAR(128) | NOT NULL | Tên chương trình triệu hồi |
| `description` | TEXT | NOT NULL | Mô tả lỗi kỹ thuật và cách khắc phục |
| `affected_model_id`| INT | FK $\rightarrow$ `vehicle_models(model_id)` ON DELETE RESTRICT, NOT NULL | Dòng xe nằm trong diện ảnh hưởng |
| `start_date` | DATE | NOT NULL | Ngày bắt đầu tiếp nhận triệu hồi |
| `end_date` | DATE | NULL | Ngày kết thúc chiến dịch |

### 8.3 `recall_vins`
Danh sách phương tiện cụ thể nằm trong diện triệu hồi.

| Tên Cột | Kiểu Dữ Liệu | Ràng Buộc | Mô Tả |
| :--- | :--- | :--- | :--- |
| `campaign_id` | INT | FK $\rightarrow$ `recall_campaigns(campaign_id)` ON DELETE CASCADE | ID chiến dịch |
| `vin` | VARCHAR(17) | FK $\rightarrow$ `customer_vehicles(vin)` ON DELETE RESTRICT | Số VIN phương tiện ảnh hưởng |
| `is_serviced` | BOOLEAN | NOT NULL, DEFAULT FALSE | Đã được xử lý khắc phục hay chưa |
| `serviced_job_card_id` | UUID | FK $\rightarrow$ `job_cards(job_card_id)` ON DELETE SET NULL, NULL | Lệnh xưởng đã thực hiện xử lý triệu hồi |

*Ràng buộc:* Composite Primary Key (`campaign_id`, `vin`).

### 8.4 `customer_reviews`
Khảo sát đánh giá mức độ hài lòng (CSAT) về xe và dịch vụ.

| Tên Cột | Kiểu Dữ Liệu | Ràng Buộc | Mô Tả |
| :--- | :--- | :--- | :--- |
| `review_id` | UUID | PK, DEFAULT gen_random_uuid() | Khóa chính bản đánh giá |
| `customer_id` | UUID | FK $\rightarrow$ `customers(customer_id)` ON DELETE RESTRICT, NOT NULL | Khách hàng thực hiện review |
| `reference_type` | VARCHAR(20) | NOT NULL, CHECK in ('VEHICLE_HANDOVER', 'JOB_CARD') | Điểm chạm đánh giá |
| `reference_id` | UUID | NOT NULL | ID của `vehicle_handovers` hoặc `job_cards` |
| `rating_score` | SMALLINT | NOT NULL, CHECK (rating_score BETWEEN 1 AND 5) | Đánh giá sao (1-5) |
| `csat_score` | SMALLINT | NOT NULL, CHECK (csat_score BETWEEN 1 AND 10) | Điểm số hài lòng CSAT (1-10) |
| `comment` | TEXT | NULL | Ý kiến đóng góp chi tiết |
| `created_at` | TIMESTAMPTZ | NOT NULL, DEFAULT CURRENT_TIMESTAMP | Thời điểm gửi đánh giá |

---

## 9. QUY TẮC RÀNG BUỘC NGHIỆP VỤ LIÊN BẢNG (CRITICAL BUSINESS RULES)

1. **Ràng buộc Khóa số VIN (Vehicle Hold Constraint):**
   - Không được phép chuyển `vin_reservations.status = 'LOCKED'` trừ khi `vin_reservations.deposit_id` trỏ tới bản ghi `transactions` có `status = 'CONFIRMED'`.
   - Một số `vin` trong bảng `vehicle_inventory` chỉ có thể có tối đa một bản ghi `vin_reservations` ở trạng thái `LOCKED` tại một thời điểm.

2. **Quy trình Chốt chặn Bàn giao Xe (Vehicle Handover Gate):**
   - Chỉ được tạo hoặc hoàn thành `vehicle_handovers` khi `sales_contracts.contract_status = 'FULLY_PAID'`, tương ứng với việc tổng các giao dịch thành công trong `transactions` phải $\ge$ `sales_contracts.total_price`.
   - `vehicle_inventory.pdi_status` bắt buộc phải là `PASSED` trước khi thực hiện bàn giao.

3. **Cơ chế Backorder Phụ tùng Tự động (Parts Backorder Trigger):**
   - Khi `job_card_parts.quantity_requested > part_inventory.quantity_available`, hệ thống tự động gán `job_card_parts.status = 'OUT_OF_STOCK'`, kích hoạt thông báo real-time tới `SERVICE_ADVISOR` để dời lịch giao xe và đẩy sự kiện cho `WAREHOUSE_STAFF` tạo bản ghi vào `parts_purchase_orders`.

4. **Kiểm soát Chất lượng Xưởng (QC Gate for Invoicing):**
   - Không cho phép xuất hóa đơn xưởng (`invoices` với `invoice_type = 'SERVICE_REPAIR'`) hoặc đóng lệnh `job_cards` sang trạng thái `PAYMENT_PENDING` / `COMPLETED` nếu bản ghi `qc_inspections` tương ứng chưa đạt `result = 'PASSED'`.