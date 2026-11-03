USE mekong_identity;
GO
IF OBJECT_ID(N'dbo.users', N'U') IS NULL
CREATE TABLE dbo.users (
    user_id UNIQUEIDENTIFIER NOT NULL CONSTRAINT PK_users PRIMARY KEY DEFAULT NEWSEQUENTIALID(),
    username NVARCHAR(64) NOT NULL CONSTRAINT UQ_users_username UNIQUE,
    password_hash NVARCHAR(255) NOT NULL,
    full_name NVARCHAR(100) NOT NULL,
    email NVARCHAR(128) NOT NULL CONSTRAINT UQ_users_email UNIQUE,
    phone NVARCHAR(20) NOT NULL CONSTRAINT UQ_users_phone UNIQUE,
    user_type VARCHAR(20) NOT NULL CONSTRAINT CK_users_type CHECK (user_type IN ('CUSTOMER','INTERNAL')),
    is_active BIT NOT NULL CONSTRAINT DF_users_active DEFAULT 1,
    created_at DATETIME2(3) NOT NULL CONSTRAINT DF_users_created DEFAULT SYSUTCDATETIME(),
    updated_at DATETIME2(3) NOT NULL CONSTRAINT DF_users_updated DEFAULT SYSUTCDATETIME()
);
IF OBJECT_ID(N'dbo.roles', N'U') IS NULL
CREATE TABLE dbo.roles (
    role_id SMALLINT IDENTITY(1,1) NOT NULL CONSTRAINT PK_roles PRIMARY KEY,
    role_code VARCHAR(32) NOT NULL CONSTRAINT UQ_roles_code UNIQUE,
    role_name NVARCHAR(64) NOT NULL,
    description NVARCHAR(500) NULL
);
IF OBJECT_ID(N'dbo.permissions', N'U') IS NULL
CREATE TABLE dbo.permissions (
    permission_id INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_permissions PRIMARY KEY,
    permission_code VARCHAR(64) NOT NULL CONSTRAINT UQ_permissions_code UNIQUE,
    module VARCHAR(32) NOT NULL,
    description NVARCHAR(500) NULL
);
IF OBJECT_ID(N'dbo.role_permissions', N'U') IS NULL
CREATE TABLE dbo.role_permissions (
    role_id SMALLINT NOT NULL,
    permission_id INT NOT NULL,
    CONSTRAINT PK_role_permissions PRIMARY KEY (role_id, permission_id),
    CONSTRAINT FK_role_permissions_role FOREIGN KEY (role_id) REFERENCES dbo.roles(role_id) ON DELETE CASCADE,
    CONSTRAINT FK_role_permissions_permission FOREIGN KEY (permission_id) REFERENCES dbo.permissions(permission_id) ON DELETE CASCADE
);
IF OBJECT_ID(N'dbo.user_roles', N'U') IS NULL
CREATE TABLE dbo.user_roles (
    user_id UNIQUEIDENTIFIER NOT NULL,
    role_id SMALLINT NOT NULL,
    CONSTRAINT PK_user_roles PRIMARY KEY (user_id, role_id),
    CONSTRAINT FK_user_roles_user FOREIGN KEY (user_id) REFERENCES dbo.users(user_id) ON DELETE CASCADE,
    CONSTRAINT FK_user_roles_role FOREIGN KEY (role_id) REFERENCES dbo.roles(role_id) ON DELETE CASCADE
);
IF OBJECT_ID(N'dbo.audit_logs', N'U') IS NULL
CREATE TABLE dbo.audit_logs (
    log_id BIGINT IDENTITY(1,1) NOT NULL CONSTRAINT PK_audit_logs PRIMARY KEY,
    user_id UNIQUEIDENTIFIER NULL,
    action VARCHAR(16) NOT NULL CONSTRAINT CK_audit_action CHECK (action IN ('INSERT','UPDATE','DELETE','OVERRIDE','LOGIN')),
    entity_name VARCHAR(64) NOT NULL,
    entity_id VARCHAR(64) NOT NULL,
    old_values NVARCHAR(MAX) NULL,
    new_values NVARCHAR(MAX) NULL,
    ip_address VARCHAR(45) NULL,
    created_at DATETIME2(3) NOT NULL CONSTRAINT DF_audit_created DEFAULT SYSUTCDATETIME(),
    CONSTRAINT FK_audit_user FOREIGN KEY (user_id) REFERENCES dbo.users(user_id) ON DELETE SET NULL
);
GO

INSERT dbo.roles(role_code, role_name, description)
SELECT v.role_code, v.role_name, v.description
FROM (VALUES
 ('ROLE_SYSTEM_ADMIN',N'Quản trị viên hệ thống',N'Quản trị tài khoản, RBAC, danh mục kỹ thuật và audit log'),
 ('ROLE_GENERAL_MANAGER',N'Giám đốc đại lý',N'Điều hành tổng thể 3S và tra cứu vòng đời VIN'),
 ('ROLE_SALES_MANAGER',N'Trưởng phòng kinh doanh',N'Giám sát bán hàng, tái phân bổ lead và phê duyệt ngoại lệ'),
 ('ROLE_CAR_SALES_STAFF',N'Tư vấn bán xe',N'Quản lý lead, lái thử, báo giá, giữ VIN và bàn giao'),
 ('ROLE_SERVICE_ADVISOR',N'Cố vấn dịch vụ',N'Tiếp nhận xe, lập Job Card, báo giá và claim bảo hành'),
 ('ROLE_FOREMAN_QC',N'Quản đốc / QC',N'Điều phối khoang, kỹ thuật viên và nghiệm thu QC'),
 ('ROLE_TECHNICIAN',N'Kỹ thuật viên',N'Thực hiện và cập nhật trạng thái tác vụ kỹ thuật'),
 ('ROLE_WAREHOUSE_STAFF',N'Thủ kho phụ tùng',N'Giữ/xuất vật tư, bán lẻ và đặt hàng backorder'),
 ('ROLE_VEHICLE_WAREHOUSE',N'Thủ kho xe',N'Nhập VIN, quản lý bãi và kiểm tra PDI'),
 ('ROLE_FINANCE_CASHIER',N'Kế toán / thủ quỹ',N'Đối soát tiền cọc, hóa đơn và tất toán'),
 ('ROLE_CUSTOMER',N'Khách hàng',N'Tra cứu, đặt lịch, duyệt báo giá và đánh giá dịch vụ')
) v(role_code, role_name, description)
WHERE NOT EXISTS (SELECT 1 FROM dbo.roles r WHERE r.role_code = v.role_code);

INSERT dbo.permissions(permission_code, module, description)
SELECT v.permission_code, v.module, v.description
FROM (VALUES
 ('IDENTITY_MANAGE','IDENTITY',N'Tạo tài khoản và gán role'),
 ('AUDIT_READ','IDENTITY',N'Xem nhật ký hoạt động'),
 ('AI_REPORT_READ','AI',N'Xem báo cáo Precision/Recall và tỷ lệ chốt'),
 ('SALES_LEAD_MANAGE','SALES',N'Tạo và chăm sóc lead'),
 ('TEST_DRIVE_MANAGE','SALES',N'Đặt và xử lý lịch lái thử'),
 ('SALES_QUOTE_CREATE','SALES',N'Lập báo giá xe'),
 ('SALES_DISCOUNT_APPROVE','SALES',N'Phê duyệt chiết khấu vượt hạn mức'),
 ('VIN_HOLD_CREATE','VEHICLE',N'Tạo lệnh giữ VIN'),
 ('VIN_HOLD_OVERRIDE','VEHICLE',N'Gia hạn hoặc hủy giữ VIN'),
 ('VEHICLE_PDI','VEHICLE',N'Kiểm tra PDI'),
 ('VEHICLE_INVENTORY_MANAGE','VEHICLE',N'Quản lý kho xe'),
 ('SERVICE_INTAKE','SERVICE',N'Tiếp nhận xe và tạo Job Card'),
 ('SERVICE_QUOTE_APPROVE','SERVICE',N'Phê duyệt báo giá xưởng'),
 ('JOB_CARD_DISPATCH','SERVICE',N'Điều phối Job Card vào khoang'),
 ('JOB_TASK_UPDATE','SERVICE',N'Cập nhật tác vụ kỹ thuật'),
 ('QC_INSPECT','SERVICE',N'Nghiệm thu chất lượng'),
 ('PARTS_STOCK_MANAGE','PARTS',N'Quản lý tồn kho phụ tùng'),
 ('PARTS_ISSUE','PARTS',N'Giữ và xuất vật tư'),
 ('PARTS_BACKORDER_CREATE','PARTS',N'Tạo đơn backorder'),
 ('FINANCE_RECEIVE','FINANCE',N'Thu và xác nhận giao dịch'),
 ('INVOICE_CLEAR','FINANCE',N'Tất toán hóa đơn'),
 ('CUSTOMER_PORTAL_READ','CUSTOMER',N'Tra cứu thông tin cá nhân'),
 ('CUSTOMER_APPROVE_SERVICE','CUSTOMER',N'Duyệt hạng mục dịch vụ'),
 ('CUSTOMER_REVIEW_CREATE','CUSTOMER',N'Gửi đánh giá')
) v(permission_code, module, description)
WHERE NOT EXISTS (SELECT 1 FROM dbo.permissions p WHERE p.permission_code = v.permission_code);

INSERT dbo.role_permissions(role_id, permission_id)
SELECT r.role_id, p.permission_id
FROM dbo.roles r CROSS JOIN dbo.permissions p
WHERE (
 (r.role_code = 'ROLE_SYSTEM_ADMIN' AND p.permission_code IN ('IDENTITY_MANAGE','AUDIT_READ','AI_REPORT_READ')) OR
 (r.role_code = 'ROLE_GENERAL_MANAGER' AND p.permission_code IN ('AI_REPORT_READ','SALES_LEAD_MANAGE','VEHICLE_INVENTORY_MANAGE','INVOICE_CLEAR','AUDIT_READ')) OR
 (r.role_code = 'ROLE_SALES_MANAGER' AND p.permission_code IN ('SALES_LEAD_MANAGE','SALES_DISCOUNT_APPROVE','VIN_HOLD_OVERRIDE','AI_REPORT_READ')) OR
 (r.role_code = 'ROLE_CAR_SALES_STAFF' AND p.permission_code IN ('SALES_LEAD_MANAGE','TEST_DRIVE_MANAGE','SALES_QUOTE_CREATE','VIN_HOLD_CREATE')) OR
 (r.role_code = 'ROLE_SERVICE_ADVISOR' AND p.permission_code IN ('SERVICE_INTAKE','SERVICE_QUOTE_APPROVE','PARTS_ISSUE','CUSTOMER_APPROVE_SERVICE')) OR
 (r.role_code = 'ROLE_FOREMAN_QC' AND p.permission_code IN ('JOB_CARD_DISPATCH','QC_INSPECT')) OR
 (r.role_code = 'ROLE_TECHNICIAN' AND p.permission_code IN ('JOB_TASK_UPDATE')) OR
 (r.role_code = 'ROLE_WAREHOUSE_STAFF' AND p.permission_code IN ('PARTS_STOCK_MANAGE','PARTS_ISSUE','PARTS_BACKORDER_CREATE')) OR
 (r.role_code = 'ROLE_VEHICLE_WAREHOUSE' AND p.permission_code IN ('VEHICLE_PDI','VEHICLE_INVENTORY_MANAGE')) OR
 (r.role_code = 'ROLE_FINANCE_CASHIER' AND p.permission_code IN ('FINANCE_RECEIVE','INVOICE_CLEAR')) OR
 (r.role_code = 'ROLE_CUSTOMER' AND p.permission_code IN ('CUSTOMER_PORTAL_READ','CUSTOMER_APPROVE_SERVICE','CUSTOMER_REVIEW_CREATE'))
)
AND NOT EXISTS (
    SELECT 1 FROM dbo.role_permissions rp
    WHERE rp.role_id = r.role_id AND rp.permission_id = p.permission_id
);
GO
