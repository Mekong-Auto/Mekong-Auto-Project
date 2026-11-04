# Tóm tắt cơ sở dữ liệu Mekong Auto

Hệ thống dùng 6 database PostgreSQL. Mỗi database phụ trách một nhóm chức năng
riêng trong hệ thống đại lý ô tô 3S.

## 1. `mekong_identity` - Tài khoản và phân quyền

**Chứa:** tài khoản người dùng, phòng ban, trạng thái bắt buộc đổi mật khẩu,
vai trò, quyền và nhật ký hoạt động.

**Bảng chính:** `users`, `roles`, `permissions`, `user_roles`,
`role_permissions`, `audit_logs`.

**Dùng để:** đăng nhập, phân quyền RBAC, quản lý nhân viên và kiểm tra lịch sử
thao tác.

## 2. `mekong_sales` - Bán xe và khách hàng

**Chứa:** thông tin khách hàng, khách hàng tiềm năng, lịch lái thử, báo giá,
hợp đồng, phụ kiện, bảo hiểm, phí đăng ký xe và hồ sơ vay ngân hàng.

**Bảng chính:** `customers`, `leads`, `test_drive_appointments`,
`sales_quotations`, `sales_contracts`, `sales_contract_items`,
`registration_expenses`, `bank_loan_dossiers`, `vehicle_handovers`,
`vin_reservations`.

**Dùng để:** quản lý khách hàng từ lúc tạo lead đến báo giá, đặt cọc, giữ VIN,
ký hợp đồng, trả góp và bàn giao xe.

## 3. `mekong_vehicle` - Kho xe và VIN

**Chứa:** dòng xe, phiên bản xe, xe thực tế theo VIN, lô xe đang vận chuyển và
phiếu kiểm tra PDI.

**Bảng chính:** `vehicle_models`, `vehicle_variants`,
`vehicle_inventory`, `vehicle_shipments`, `pdi_inspections`.

**Dùng để:** quản lý xe nhập kho, xe trưng bày, xe lái thử, xe đang về, kiểm tra
chất lượng và tránh trùng VIN.

## 4. `mekong_workshop` - Dịch vụ xưởng

**Chứa:** xe của khách hàng, lịch hẹn, Job Card, báo giá sửa chữa, khoang
xưởng, công việc kỹ thuật, kết quả QC, bảo hành và gói bảo dưỡng định kỳ.

**Bảng chính:** `customer_vehicles`, `service_appointments`, `job_cards`,
`service_quotations`, `service_bays`, `job_tasks`, `qc_inspections`,
`maintenance_packages`, `maintenance_package_items`.

**Dùng để:** tiếp nhận xe, lập lịch, điều phối 25 khoang, giao việc kỹ thuật,
theo dõi sửa chữa, bảo dưỡng và nghiệm thu.

## 5. `mekong_parts` - Phụ tùng

**Chứa:** danh mục phụ tùng, tồn kho, phụ tùng cấp cho Job Card, đơn mua hàng,
mã phụ tùng thay thế và phiếu bán lẻ tại quầy.

**Bảng chính:** `parts`, `part_inventory`, `job_card_parts`,
`parts_purchase_orders`, `parts_po_items`, `part_substitutes`,
`part_counter_sales`, `part_counter_sale_items`.

**Dùng để:** kiểm tra tồn kho, giữ/xuất phụ tùng cho xưởng, xử lý backorder,
thay thế mã tương đương và bán phụ tùng trực tiếp cho khách.

## 6. `mekong_finance` - Tài chính

**Chứa:** hóa đơn, chi tiết hóa đơn, giao dịch thanh toán, bảo hành, triệu hồi
xe, đánh giá khách hàng và phụ tùng lỗi gửi trả nhà máy.

**Bảng chính:** `invoices`, `invoice_items`, `transactions`,
`warranty_records`, `recall_campaigns`, `recall_vins`, `customer_reviews`,
`warranty_returned_parts`.

**Dùng để:** thu tiền, quản lý tiền cọc, thanh toán hợp đồng, xuất hóa đơn,
theo dõi bảo hành, triệu hồi và đánh giá chất lượng dịch vụ.

## Luồng hoạt động đơn giản

1. `mekong_identity`: xác thực người dùng và kiểm tra quyền.
2. `mekong_sales`: tiếp nhận khách hàng và tạo hợp đồng bán xe.
3. `mekong_vehicle`: kiểm tra xe, VIN và tình trạng kho.
4. `mekong_workshop`: xử lý bảo dưỡng/sửa chữa khi khách đưa xe vào xưởng.
5. `mekong_parts`: cấp phụ tùng cho xưởng hoặc bán tại quầy.
6. `mekong_finance`: ghi nhận hóa đơn, thanh toán, bảo hành và đánh giá.

Các database giữ độc lập để phù hợp kiến trúc microservice. Những mã liên kết
giữa các database như `customer_id`, `job_card_id`, `model_id` và `reference_id`
được kiểm tra tại tầng service/API.
