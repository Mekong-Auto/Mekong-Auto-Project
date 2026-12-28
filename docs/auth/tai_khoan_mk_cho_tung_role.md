# Danh sách Tài khoản & Mật khẩu cho từng Role (Mekong Auto 3S)

Tài liệu này tổng hợp toàn bộ **12 vai trò (Role)** và **14 tài khoản mẫu** có sẵn trong cơ sở dữ liệu `mekong_identity` (`Data Mekong-Auto/postgresql/01_identity.sql`).

- **Mật khẩu mặc định chung cho tất cả tài khoản mẫu:** `MekongAuto@2026`
- **Cổng Quản trị local (`ADMIN`: System Admin, GM, Sales Manager):** `http://localhost:5175/login` (`POST /api/v1/auth/internal/login`)
- **Cổng Nhân sự vận hành (`STAFF`):** `http://localhost:5174/login` (`POST /api/v1/auth/internal/login`). Cổng này vẫn giữ route quản trị tương thích cho môi trường server chưa triển khai Admin Portal.
- **Cổng Khách hàng (`CUSTOMER`):** `http://localhost:5173/login` (`POST /api/v1/auth/customer/login`)

> **Lưu ý:** Khách hàng cũng có thể tự đăng ký tài khoản mới tại `http://localhost:5173/register` và xác thực OTP, hoặc dùng Email / SĐT / Username để đăng nhập.

---

## 1. Tài khoản Nhân sự Nội bộ (`INTERNAL` — 10 Role)

| STT | Role Code | Tên vai trò | Username | Email | SĐT | Mật khẩu | Quyền hạn chính (Permissions) |
| :-: | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | `ROLE_SYSTEM_ADMIN` | Quản trị viên hệ thống | `admin.system` | `admin@mekongauto.vn` | `0901000101` | `MekongAuto@2026` | `IDENTITY_MANAGE`, `AUDIT_READ`, `AI_REPORT_READ` |
| 2 | `ROLE_GENERAL_MANAGER` | Giám đốc đại lý | `gm.director` | `gm@mekongauto.vn` | `0901000102` | `MekongAuto@2026` | `AI_REPORT_READ`, `SALES_LEAD_MANAGE`, `VEHICLE_INVENTORY_MANAGE`, `INVOICE_CLEAR`, `AUDIT_READ` |
| 3 | `ROLE_SALES_MANAGER` | Trưởng phòng kinh doanh | `sales.manager` | `sales.manager@mekongauto.vn` | `0901000103` | `MekongAuto@2026` | `SALES_LEAD_MANAGE`, `SALES_DISCOUNT_APPROVE`, `VIN_HOLD_OVERRIDE`, `AI_REPORT_READ` |
| 4 | `ROLE_CAR_SALES_STAFF` | Tư vấn bán xe (NV 1) | `sales.staff01` | `sales01@mekongauto.vn` | `0901000104` | `MekongAuto@2026` | `SALES_LEAD_MANAGE`, `TEST_DRIVE_MANAGE`, `SALES_QUOTE_CREATE`, `VIN_HOLD_CREATE` |
| 5 | `ROLE_CAR_SALES_STAFF` | Tư vấn bán xe (NV 2) | `sales.staff02` | `sales02@mekongauto.vn` | `0901000105` | `MekongAuto@2026` | `SALES_LEAD_MANAGE`, `TEST_DRIVE_MANAGE`, `SALES_QUOTE_CREATE`, `VIN_HOLD_CREATE` |
| 6 | `ROLE_SERVICE_ADVISOR` | Cố vấn dịch vụ | `service.advisor` | `advisor01@mekongauto.vn` | `0901000106` | `MekongAuto@2026` | `SERVICE_INTAKE`, `SERVICE_QUOTE_APPROVE`, `PARTS_ISSUE`, `CUSTOMER_APPROVE_SERVICE` |
| 7 | `ROLE_FOREMAN_QC` | Quản đốc / QC | `foreman.qc` | `foreman@mekongauto.vn` | `0901000107` | `MekongAuto@2026` | `JOB_CARD_DISPATCH`, `QC_INSPECT` |
| 8 | `ROLE_TECHNICIAN` | Kỹ thuật viên | `tech.staff01` | `tech01@mekongauto.vn` | `0901000108` | `MekongAuto@2026` | `JOB_TASK_UPDATE` |
| 9 | `ROLE_WAREHOUSE_STAFF` | Thủ kho phụ tùng | `parts.wh` | `parts.wh@mekongauto.vn` | `0901000111` | `MekongAuto@2026` | `PARTS_STOCK_MANAGE`, `PARTS_ISSUE`, `PARTS_BACKORDER_CREATE` |
| 10 | `ROLE_VEHICLE_WAREHOUSE` | Thủ kho xe (PDI) | `vehicle.wh` | `vehicle.wh@mekongauto.vn` | `0901000109` | `MekongAuto@2026` | `VEHICLE_PDI`, `VEHICLE_INVENTORY_MANAGE` |
| 11 | `ROLE_FINANCE_CASHIER` | Kế toán / Thủ quỹ | `finance.cashier` | `cashier@mekongauto.vn` | `0901000110` | `MekongAuto@2026` | `FINANCE_RECEIVE`, `INVOICE_CLEAR` |
| 12 | `ROLE_WARRANTY_SPECIALIST` | Chuyên viên bảo hành | `warranty` | `warranty@mekongauto.vn` | `0901000112` | `MekongAuto@2026` | `WARRANTY_CLAIM_MANAGE`, `RECALL_CAMPAIGN_MANAGE`, `SERVICE_INTAKE`, `PARTS_ISSUE` |

---

## 2. Tài khoản Khách hàng (`CUSTOMER` — 1 Role)

| STT | Role Code | Tên vai trò | Họ tên | Username | Email | SĐT | Mật khẩu | Quyền hạn chính (Permissions) |
| :-: | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 12 | `ROLE_CUSTOMER` | Khách hàng | Nguyễn Văn An | `kh.nguyenvanan` | `nguyenvanan.bh@gmail.com` | `0908111222` | `MekongAuto@2026` | `CUSTOMER_PORTAL_READ`, `CUSTOMER_APPROVE_SERVICE`, `CUSTOMER_REVIEW_CREATE` |
| 13 | `ROLE_CUSTOMER` | Khách hàng | Trần Thị Bích Ngọc | `kh.bichngoc` | `bichngoc.tran@gmail.com` | `0919333444` | `MekongAuto@2026` | `CUSTOMER_PORTAL_READ`, `CUSTOMER_APPROVE_SERVICE`, `CUSTOMER_REVIEW_CREATE` |
