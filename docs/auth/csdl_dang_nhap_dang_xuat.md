# Đóng gói CSDL Đăng nhập / Đăng xuất & Phân quyền (Mekong Auto 3S)

Tài liệu này đóng gói toàn bộ cấu trúc cơ sở dữ liệu PostgreSQL (`mekong_identity`), dữ liệu khởi tạo (11 vai trò, 24 quyền, 13 tài khoản mẫu) và cấu trúc lưu trữ phiên trên Redis phục vụ cho chức năng **Đăng ký, Xác thực OTP, Đăng nhập, Đăng xuất, Quên/Đổi mật khẩu, Quản lý phiên thiết bị và RBAC**.

---

## 1. Tổng quan thành phần lưu trữ

| Thành phần | Công nghệ | Mục đích |
| :--- | :--- | :--- |
| **CSDL chính** | PostgreSQL 17 (`mekong_identity`) | Lưu `users`, `roles`, `permissions`, `role_permissions`, `user_roles`, `audit_logs` |
| **Lưu phiên & Bảo mật** | Redis | Tự động quản lý bởi `identity-service` và `api-gateway` (Refresh Token Rotation, JWT Blacklist `jti`, thu hồi phiên `sid`, OTP 5 phút, Rate Limit chống brute-force) |

> **Lưu ý về Redis:** Redis không cần chạy script khởi tạo; `identity-service` và `api-gateway` tự động tạo/xóa các key (`auth:refresh:*`, `auth:blacklist:*`, `auth:session_revoked:*`, `auth:user_revoked_before:*`, `auth:otp:*`, `auth:ratelimit:*`) khi người dùng thao tác.

---

## 2. Cách chạy nhanh khi kéo code về

### Cách 1: Chạy toàn bộ bằng Docker (Khuyên dùng - tự động tạo DB & seed)
Từ thư mục gốc dự án (`Mekong Auto 3S`):

```bash
docker compose -f devops/docker/docker-compose.yml up -d --build
```

Sau khi chạy xong:
- **Customer Portal**: `http://localhost:5173/login` (Đăng ký `/register`, Quên mật khẩu `/forgot-password`)
- **Staff Portal**: `http://localhost:5174/login`
- **API Gateway**: `http://localhost:8080`
- **Identity Service**: `http://localhost:8081`

### Cách 2: Nạp thủ công vào PostgreSQL 17
Nếu bạn cài PostgreSQL riêng bên ngoài (hoặc muốn nạp lại schema + dữ liệu mẫu vào container `mekong-postgres-17`):

1. Tạo database `mekong_identity` (nếu chưa có):
```sql
CREATE DATABASE mekong_identity;
```

2. Nạp toàn bộ SQL ở **Mục 3** bên dưới vào database `mekong_identity` (hoặc chạy trực tiếp file nguồn `Data Mekong-Auto/postgresql/01_identity.sql`):
```bash
# Nếu dùng Docker Postgres hiện có:
docker exec -i mekong-postgres-17 sh -c 'psql -U "$POSTGRES_USER" -d mekong_identity' < "Data Mekong-Auto/postgresql/01_identity.sql"
```

```powershell
# Hoặc trên PowerShell Windows:
Get-Content "Data Mekong-Auto/postgresql/01_identity.sql" -Raw | docker exec -i mekong-postgres-17 sh -c 'psql -U "$POSTGRES_USER" -d mekong_identity'
```

3. Kiểm tra lại dữ liệu đã nạp:
```sql
SELECT u.username, u.email, u.user_type, r.role_code
FROM users u
JOIN user_roles ur ON u.user_id = ur.user_id
JOIN roles r ON ur.role_id = r.role_id
ORDER BY r.role_id, u.username;
```

---

## 3. Toàn bộ SQL đóng gói (`mekong_identity`)

Script dưới đây sử dụng `IF NOT EXISTS` và `ON CONFLICT` nên có thể chạy lại an toàn mà không làm hỏng dữ liệu hiện có.

```sql
-- =============================================================================
-- MEKONG AUTO 3S - ENTERPRISE MICROSERVICES ARCHITECTURE
-- SERVICE: SV01 - Identity & RBAC Service (identity-service)
-- DATABASE: mekong_identity (PostgreSQL 17)
-- CHUẨN HÓA: 3NF | AUTHENTICATION, RBAC & AUDIT LOGS
-- =============================================================================

BEGIN;

-- Kích hoạt extension pgcrypto để hỗ trợ gen_random_uuid() và băm mật khẩu
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- =============================================================================
-- 0. HÀM TRIGGER TỰ ĐỘNG CẬP NHẬT updated_at
-- =============================================================================
CREATE OR REPLACE FUNCTION fn_set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- =============================================================================
-- 1. BẢNG DANH TÍNH NGƯỜI DÙNG TOÀN HỆ THỐNG (users)
-- Lưu trữ cả nhân sự nội bộ (INTERNAL) và tài khoản khách hàng (CUSTOMER)
-- =============================================================================
CREATE TABLE IF NOT EXISTS users (
    user_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    username VARCHAR(64) NOT NULL CONSTRAINT uq_users_username UNIQUE,
    password_hash VARCHAR(255) NOT NULL, -- Argon2id / Bcrypt hash
    full_name VARCHAR(100) NOT NULL,
    email VARCHAR(128) NOT NULL CONSTRAINT uq_users_email UNIQUE,
    phone VARCHAR(20) NOT NULL CONSTRAINT uq_users_phone UNIQUE,
    department VARCHAR(64) NULL, -- Phòng ban: BAN_GIAM_DOC, KINH_DOANH, DICH_VU_XUONG, KHO_XE, KHO_PHU_TUNG, TAI_CHINH, CNTT
    user_type VARCHAR(20) NOT NULL CONSTRAINT ck_users_type CHECK (user_type IN ('CUSTOMER', 'INTERNAL')),
    must_change_password BOOLEAN NOT NULL DEFAULT FALSE,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    locked_at TIMESTAMPTZ NULL,
    last_login_at TIMESTAMPTZ NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_users_type_active ON users(user_type, is_active);
CREATE INDEX IF NOT EXISTS idx_users_department ON users(department);

DROP TRIGGER IF EXISTS trg_users_updated_at ON users;
CREATE TRIGGER trg_users_updated_at
    BEFORE UPDATE ON users
    FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();

-- =============================================================================
-- 2. BẢNG DANH MỤC VAI TRÒ NGHIỆP VỤ (roles)
-- =============================================================================
CREATE TABLE IF NOT EXISTS roles (
    role_id SMALLINT GENERATED BY DEFAULT AS IDENTITY CONSTRAINT pk_roles PRIMARY KEY,
    role_code VARCHAR(32) NOT NULL CONSTRAINT uq_roles_code UNIQUE,
    role_name VARCHAR(64) NOT NULL,
    description VARCHAR(500) NULL
);

-- =============================================================================
-- 3. BẢNG DANH MỤC QUYỀN NGUYÊN TỬ (permissions)
-- =============================================================================
CREATE TABLE IF NOT EXISTS permissions (
    permission_id INT GENERATED BY DEFAULT AS IDENTITY CONSTRAINT pk_permissions PRIMARY KEY,
    permission_code VARCHAR(64) NOT NULL CONSTRAINT uq_permissions_code UNIQUE,
    module VARCHAR(32) NOT NULL,
    description VARCHAR(500) NULL
);

CREATE INDEX IF NOT EXISTS idx_permissions_module ON permissions(module);

-- =============================================================================
-- 4. BẢNG LIÊN KẾT GÁN QUYỀN CHO VAI TRÒ (role_permissions)
-- =============================================================================
CREATE TABLE IF NOT EXISTS role_permissions (
    role_id SMALLINT NOT NULL,
    permission_id INT NOT NULL,
    CONSTRAINT pk_role_permissions PRIMARY KEY (role_id, permission_id),
    CONSTRAINT fk_role_permissions_role FOREIGN KEY (role_id) REFERENCES roles(role_id) ON DELETE CASCADE,
    CONSTRAINT fk_role_permissions_permission FOREIGN KEY (permission_id) REFERENCES permissions(permission_id) ON DELETE CASCADE
);

-- =============================================================================
-- 5. BẢNG LIÊN KẾT GÁN VAI TRÒ CHO NGƯỜI DÙNG (user_roles)
-- =============================================================================
CREATE TABLE IF NOT EXISTS user_roles (
    user_id UUID NOT NULL,
    role_id SMALLINT NOT NULL,
    assigned_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT pk_user_roles PRIMARY KEY (user_id, role_id),
    CONSTRAINT fk_user_roles_user FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE,
    CONSTRAINT fk_user_roles_role FOREIGN KEY (role_id) REFERENCES roles(role_id) ON DELETE CASCADE
);

-- =============================================================================
-- 6. BẢNG NHẬT KÝ HOẠT ĐỘNG & BẢO MẬT HỆ THỐNG (audit_logs)
-- =============================================================================
CREATE TABLE IF NOT EXISTS audit_logs (
    log_id BIGINT GENERATED ALWAYS AS IDENTITY CONSTRAINT pk_audit_logs PRIMARY KEY,
    user_id UUID NULL,
    action VARCHAR(16) NOT NULL CONSTRAINT ck_audit_action CHECK (action IN ('INSERT', 'UPDATE', 'DELETE', 'OVERRIDE', 'LOGIN')),
    entity_name VARCHAR(64) NOT NULL,
    entity_id VARCHAR(64) NOT NULL,
    old_values JSONB NULL,
    new_values JSONB NULL,
    ip_address VARCHAR(45) NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_audit_user FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_audit_entity_time ON audit_logs(entity_name, entity_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_user_time ON audit_logs(user_id, created_at DESC);

-- =============================================================================
-- 7. SEED DATA: 11 VAI TRÒ, 24 QUYỀN & 13 TÀI KHOẢN MẪU
-- =============================================================================

-- 7.1 Danh mục 11 Vai trò chuẩn hệ thống 3S
INSERT INTO roles (role_id, role_code, role_name, description)
VALUES
    (1,  'ROLE_SYSTEM_ADMIN',      'Quản trị viên hệ thống',   'Quản trị tài khoản, RBAC, danh mục kỹ thuật và audit log'),
    (2,  'ROLE_GENERAL_MANAGER',   'Giám đốc đại lý',          'Điều hành tổng thể 3S và tra cứu vòng đời VIN'),
    (3,  'ROLE_SALES_MANAGER',     'Trưởng phòng kinh doanh',  'Giám sát bán hàng, tái phân bổ lead và phê duyệt ngoại lệ'),
    (4,  'ROLE_CAR_SALES_STAFF',   'Tư vấn bán xe',            'Quản lý lead, lái thử, báo giá, giữ VIN và bàn giao'),
    (5,  'ROLE_SERVICE_ADVISOR',   'Cố vấn dịch vụ',           'Tiếp nhận xe, lập Job Card, báo giá và claim bảo hành'),
    (6,  'ROLE_FOREMAN_QC',        'Quản đốc / QC',            'Điều phối khoang, kỹ thuật viên và nghiệm thu QC'),
    (7,  'ROLE_TECHNICIAN',        'Kỹ thuật viên',            'Thực hiện và cập nhật trạng thái tác vụ kỹ thuật'),
    (8,  'ROLE_WAREHOUSE_STAFF',   'Thủ kho phụ tùng',         'Giữ/xuất vật tư, bán lẻ và đặt hàng backorder'),
    (9,  'ROLE_VEHICLE_WAREHOUSE', 'Thủ kho xe',               'Nhập VIN, quản lý bãi và kiểm tra PDI'),
    (10, 'ROLE_FINANCE_CASHIER',   'Kế toán / thủ quỹ',        'Đối soát tiền cọc, hóa đơn và tất toán'),
    (11, 'ROLE_CUSTOMER',          'Khách hàng',               'Tra cứu, đặt lịch, duyệt báo giá và đánh giá dịch vụ')
ON CONFLICT (role_code) DO UPDATE
SET role_name = EXCLUDED.role_name,
    description = EXCLUDED.description;

SELECT setval(pg_get_serial_sequence('roles', 'role_id'), (SELECT MAX(role_id) FROM roles));

-- 7.2 Danh mục 24 Quyền nguyên tử (Atomic Permissions)
INSERT INTO permissions (permission_code, module, description)
VALUES
    ('IDENTITY_MANAGE',          'IDENTITY', 'Tạo tài khoản và gán role'),
    ('AUDIT_READ',               'IDENTITY', 'Xem nhật ký hoạt động'),
    ('AI_REPORT_READ',           'AI',       'Xem báo cáo Precision/Recall và tỷ lệ chốt'),
    ('SALES_LEAD_MANAGE',        'SALES',    'Tạo và chăm sóc lead'),
    ('TEST_DRIVE_MANAGE',        'SALES',    'Đặt và xử lý lịch lái thử'),
    ('SALES_QUOTE_CREATE',       'SALES',    'Lập báo giá xe'),
    ('SALES_DISCOUNT_APPROVE',   'SALES',    'Phê duyệt chiết khấu vượt hạn mức'),
    ('VIN_HOLD_CREATE',          'VEHICLE',  'Tạo lệnh giữ VIN'),
    ('VIN_HOLD_OVERRIDE',        'VEHICLE',  'Gia hạn hoặc hủy giữ VIN'),
    ('VEHICLE_PDI',              'VEHICLE',  'Kiểm tra PDI'),
    ('VEHICLE_INVENTORY_MANAGE', 'VEHICLE',  'Quản lý kho xe'),
    ('SERVICE_INTAKE',           'SERVICE',  'Tiếp nhận xe và tạo Job Card'),
    ('SERVICE_QUOTE_APPROVE',    'SERVICE',  'Phê duyệt báo giá xưởng'),
    ('JOB_CARD_DISPATCH',        'SERVICE',  'Điều phối Job Card vào khoang'),
    ('JOB_TASK_UPDATE',          'SERVICE',  'Cập nhật tác vụ kỹ thuật'),
    ('QC_INSPECT',               'SERVICE',  'Nghiệm thu chất lượng'),
    ('PARTS_STOCK_MANAGE',       'PARTS',    'Quản lý tồn kho phụ tùng'),
    ('PARTS_ISSUE',              'PARTS',    'Giữ và xuất vật tư'),
    ('PARTS_BACKORDER_CREATE',   'PARTS',    'Tạo đơn backorder'),
    ('FINANCE_RECEIVE',          'FINANCE',  'Thu và xác nhận giao dịch'),
    ('INVOICE_CLEAR',            'FINANCE',  'Tất toán hóa đơn'),
    ('CUSTOMER_PORTAL_READ',     'CUSTOMER', 'Tra cứu thông tin cá nhân'),
    ('CUSTOMER_APPROVE_SERVICE', 'CUSTOMER', 'Duyệt hạng mục dịch vụ'),
    ('CUSTOMER_REVIEW_CREATE',   'CUSTOMER', 'Gửi đánh giá')
ON CONFLICT (permission_code) DO UPDATE
SET module = EXCLUDED.module,
    description = EXCLUDED.description;

-- 7.3 Gán quyền cho từng Role (role_permissions)
INSERT INTO role_permissions (role_id, permission_id)
SELECT r.role_id, p.permission_id
FROM roles r
CROSS JOIN permissions p
WHERE (
    (r.role_code = 'ROLE_SYSTEM_ADMIN'      AND p.permission_code IN ('IDENTITY_MANAGE', 'AUDIT_READ', 'AI_REPORT_READ')) OR
    (r.role_code = 'ROLE_GENERAL_MANAGER'   AND p.permission_code IN ('AI_REPORT_READ', 'SALES_LEAD_MANAGE', 'VEHICLE_INVENTORY_MANAGE', 'INVOICE_CLEAR', 'AUDIT_READ')) OR
    (r.role_code = 'ROLE_SALES_MANAGER'     AND p.permission_code IN ('SALES_LEAD_MANAGE', 'SALES_DISCOUNT_APPROVE', 'VIN_HOLD_OVERRIDE', 'AI_REPORT_READ')) OR
    (r.role_code = 'ROLE_CAR_SALES_STAFF'   AND p.permission_code IN ('SALES_LEAD_MANAGE', 'TEST_DRIVE_MANAGE', 'SALES_QUOTE_CREATE', 'VIN_HOLD_CREATE')) OR
    (r.role_code = 'ROLE_SERVICE_ADVISOR'   AND p.permission_code IN ('SERVICE_INTAKE', 'SERVICE_QUOTE_APPROVE', 'PARTS_ISSUE', 'CUSTOMER_APPROVE_SERVICE')) OR
    (r.role_code = 'ROLE_FOREMAN_QC'        AND p.permission_code IN ('JOB_CARD_DISPATCH', 'QC_INSPECT')) OR
    (r.role_code = 'ROLE_TECHNICIAN'        AND p.permission_code IN ('JOB_TASK_UPDATE')) OR
    (r.role_code = 'ROLE_WAREHOUSE_STAFF'   AND p.permission_code IN ('PARTS_STOCK_MANAGE', 'PARTS_ISSUE', 'PARTS_BACKORDER_CREATE')) OR
    (r.role_code = 'ROLE_VEHICLE_WAREHOUSE' AND p.permission_code IN ('VEHICLE_PDI', 'VEHICLE_INVENTORY_MANAGE')) OR
    (r.role_code = 'ROLE_FINANCE_CASHIER'   AND p.permission_code IN ('FINANCE_RECEIVE', 'INVOICE_CLEAR')) OR
    (r.role_code = 'ROLE_CUSTOMER'          AND p.permission_code IN ('CUSTOMER_PORTAL_READ', 'CUSTOMER_APPROVE_SERVICE', 'CUSTOMER_REVIEW_CREATE'))
)
ON CONFLICT (role_id, permission_id) DO NOTHING;

-- 7.4 Danh sách Người dùng mẫu (Đồng bộ 100% UUID với 03_sales.sql & 02_vehicle.sql)
-- Mật khẩu mặc định được băm Bcrypt mẫu cho chuỗi: MekongAuto@2026
INSERT INTO users (user_id, username, password_hash, full_name, email, phone, department, user_type, is_active)
VALUES
    -- Nhân sự nội bộ (INTERNAL)
    ('11111111-1111-4111-8111-111111111101', 'admin.system',    '$2a$12$Y/cIhsYQXHdgu7fjug2p9.TgRCJCejNP0w3MsAJWKjUPPHKpgR.we', 'Đặng Hệ Thống (Admin)',        'admin@mekongauto.vn',        '0901000101', 'CNTT',          'INTERNAL', TRUE),
    ('11111111-1111-4111-8111-111111111102', 'gm.director',     '$2a$12$Y/cIhsYQXHdgu7fjug2p9.TgRCJCejNP0w3MsAJWKjUPPHKpgR.we', 'Võ Đại Lý (Giám Đốc)',         'gm@mekongauto.vn',           '0901000102', 'BAN_GIAM_DOC',  'INTERNAL', TRUE),
    ('11111111-1111-4111-8111-111111111103', 'sales.manager',   '$2a$12$Y/cIhsYQXHdgu7fjug2p9.TgRCJCejNP0w3MsAJWKjUPPHKpgR.we', 'Trần Quốc Quản Lý',            'sales.manager@mekongauto.vn','0901000103', 'KINH_DOANH',    'INTERNAL', TRUE),
    ('11111111-1111-4111-8111-111111111104', 'sales.staff01',   '$2a$12$Y/cIhsYQXHdgu7fjug2p9.TgRCJCejNP0w3MsAJWKjUPPHKpgR.we', 'Nguyễn Minh Tư Vấn 1',         'sales01@mekongauto.vn',      '0901000104', 'KINH_DOANH',    'INTERNAL', TRUE),
    ('11111111-1111-4111-8111-111111111105', 'sales.staff02',   '$2a$12$Y/cIhsYQXHdgu7fjug2p9.TgRCJCejNP0w3MsAJWKjUPPHKpgR.we', 'Lê Hoàng Tư Vấn 2',            'sales02@mekongauto.vn',      '0901000105', 'KINH_DOANH',    'INTERNAL', TRUE),
    ('11111111-1111-4111-8111-111111111106', 'service.advisor', '$2a$12$Y/cIhsYQXHdgu7fjug2p9.TgRCJCejNP0w3MsAJWKjUPPHKpgR.we', 'Phan Thanh Cố Vấn',            'advisor01@mekongauto.vn',    '0901000106', 'DICH_VU_XUONG', 'INTERNAL', TRUE),
    ('11111111-1111-4111-8111-111111111107', 'foreman.qc',      '$2a$12$Y/cIhsYQXHdgu7fjug2p9.TgRCJCejNP0w3MsAJWKjUPPHKpgR.we', 'Hoàng Văn Quản Đốc',           'foreman@mekongauto.vn',      '0901000107', 'DICH_VU_XUONG', 'INTERNAL', TRUE),
    ('11111111-1111-4111-8111-111111111108', 'tech.staff01',    '$2a$12$Y/cIhsYQXHdgu7fjug2p9.TgRCJCejNP0w3MsAJWKjUPPHKpgR.we', 'Đỗ Kỹ Thuật Viên',             'tech01@mekongauto.vn',       '0901000108', 'DICH_VU_XUONG', 'INTERNAL', TRUE),
    ('11111111-1111-4111-8111-111111111109', 'vehicle.wh',      '$2a$12$Y/cIhsYQXHdgu7fjug2p9.TgRCJCejNP0w3MsAJWKjUPPHKpgR.we', 'Bùi Thủ Kho Xe (PDI)',         'vehicle.wh@mekongauto.vn',   '0901000109', 'KHO_XE',        'INTERNAL', TRUE),
    ('11111111-1111-4111-8111-111111111110', 'finance.cashier', '$2a$12$Y/cIhsYQXHdgu7fjug2p9.TgRCJCejNP0w3MsAJWKjUPPHKpgR.we', 'Phạm Thị Thu Quỹ',             'cashier@mekongauto.vn',      '0901000110', 'TAI_CHINH',     'INTERNAL', TRUE),
    ('11111111-1111-4111-8111-111111111111', 'parts.wh',        '$2a$12$Y/cIhsYQXHdgu7fjug2p9.TgRCJCejNP0w3MsAJWKjUPPHKpgR.we', 'Ngô Thủ Kho Phụ Tùng',         'parts.wh@mekongauto.vn',     '0901000111', 'KHO_PHU_TUNG',  'INTERNAL', TRUE),

    -- Tài khoản Cổng khách hàng (CUSTOMER) - khớp với user_id trong mekong_sales.customers
    ('11111111-1111-4111-8111-111111111201', 'kh.nguyenvanan',  '$2a$12$Y/cIhsYQXHdgu7fjug2p9.TgRCJCejNP0w3MsAJWKjUPPHKpgR.we', 'Nguyễn Văn An',                'nguyenvanan.bh@gmail.com',   '0908111222', NULL,            'CUSTOMER', TRUE),
    ('11111111-1111-4111-8111-111111111202', 'kh.bichngoc',     '$2a$12$Y/cIhsYQXHdgu7fjug2p9.TgRCJCejNP0w3MsAJWKjUPPHKpgR.we', 'Trần Thị Bích Ngọc',           'bichngoc.tran@gmail.com',    '0919333444', NULL,            'CUSTOMER', TRUE)
ON CONFLICT (user_id) DO NOTHING;

-- 7.5 Gán vai trò cho người dùng (user_roles)
INSERT INTO user_roles (user_id, role_id)
VALUES
    ('11111111-1111-4111-8111-111111111101', 1),  -- ROLE_SYSTEM_ADMIN
    ('11111111-1111-4111-8111-111111111102', 2),  -- ROLE_GENERAL_MANAGER
    ('11111111-1111-4111-8111-111111111103', 3),  -- ROLE_SALES_MANAGER
    ('11111111-1111-4111-8111-111111111104', 4),  -- ROLE_CAR_SALES_STAFF (Staff 01)
    ('11111111-1111-4111-8111-111111111105', 4),  -- ROLE_CAR_SALES_STAFF (Staff 02)
    ('11111111-1111-4111-8111-111111111106', 5),  -- ROLE_SERVICE_ADVISOR
    ('11111111-1111-4111-8111-111111111107', 6),  -- ROLE_FOREMAN_QC
    ('11111111-1111-4111-8111-111111111108', 7),  -- ROLE_TECHNICIAN
    ('11111111-1111-4111-8111-111111111109', 9),  -- ROLE_VEHICLE_WAREHOUSE
    ('11111111-1111-4111-8111-111111111110', 10), -- ROLE_FINANCE_CASHIER
    ('11111111-1111-4111-8111-111111111111', 8),  -- ROLE_WAREHOUSE_STAFF
    ('11111111-1111-4111-8111-111111111201', 11), -- ROLE_CUSTOMER (Nguyễn Văn An)
    ('11111111-1111-4111-8111-111111111202', 11)  -- ROLE_CUSTOMER (Trần Thị Bích Ngọc)
ON CONFLICT (user_id, role_id) DO NOTHING;

-- 7.6 Nhật ký hoạt động mẫu (audit_logs)
INSERT INTO audit_logs (user_id, action, entity_name, entity_id, old_values, new_values, ip_address)
VALUES
    ('11111111-1111-4111-8111-111111111104', 'INSERT', 'vin_reservations', 'e0000002-0000-4000-8000-000000000002',
     NULL, '{"vin": "VNMAK3S2026PKRED1", "hold_type": "STOCK_HOLD", "status": "LOCKED"}'::jsonb, '192.168.10.24'),
    ('11111111-1111-4111-8111-111111111109', 'UPDATE', 'vehicle_inventory', 'VNMAK3S2026000001',
     '{"pdi_status": "PENDING"}'::jsonb, '{"pdi_status": "PASSED"}'::jsonb, '192.168.10.50');

COMMIT;
```
