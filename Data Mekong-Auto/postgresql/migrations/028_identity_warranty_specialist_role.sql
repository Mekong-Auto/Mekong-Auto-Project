-- =============================================================================
-- Migration 028: Bổ sung vai trò ROLE_WARRANTY_SPECIALIST, quyền & tài khoản mẫu
-- Chỉ thêm dữ liệu vào các bảng hiện có (roles, permissions, role_permissions, users, user_roles).
-- =============================================================================

BEGIN;

INSERT INTO roles (role_id, role_code, role_name, description)
VALUES
    (12, 'ROLE_WARRANTY_SPECIALIST', 'Chuyên viên bảo hành', 'Tiếp nhận và xử lý claim bảo hành, tra cứu chính sách theo VIN, quản lý chiến dịch triệu hồi')
ON CONFLICT (role_code) DO UPDATE
SET role_name = EXCLUDED.role_name,
    description = EXCLUDED.description;

SELECT setval(pg_get_serial_sequence('roles', 'role_id'), (SELECT MAX(role_id) FROM roles));

INSERT INTO permissions (permission_code, module, description)
VALUES
    ('WARRANTY_CLAIM_MANAGE',  'SERVICE', 'Quản lý yêu cầu bảo hành và chính sách bảo hành'),
    ('RECALL_CAMPAIGN_MANAGE', 'SERVICE', 'Quản lý chiến dịch triệu hồi và mời VIN xử lý')
ON CONFLICT (permission_code) DO UPDATE
SET module = EXCLUDED.module,
    description = EXCLUDED.description;

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.role_id, p.permission_id
FROM roles r
CROSS JOIN permissions p
WHERE (
    (r.role_code = 'ROLE_SYSTEM_ADMIN' AND p.permission_code IN ('WARRANTY_CLAIM_MANAGE', 'RECALL_CAMPAIGN_MANAGE')) OR
    (r.role_code = 'ROLE_WARRANTY_SPECIALIST' AND p.permission_code IN ('WARRANTY_CLAIM_MANAGE', 'RECALL_CAMPAIGN_MANAGE', 'SERVICE_INTAKE', 'PARTS_ISSUE'))
)
ON CONFLICT (role_id, permission_id) DO NOTHING;

INSERT INTO users (user_id, username, password_hash, full_name, email, phone, department, user_type, is_active)
VALUES
    ('11111111-1111-4111-8111-111111111112', 'warranty', '$2a$12$Y/cIhsYQXHdgu7fjug2p9.TgRCJCejNP0w3MsAJWKjUPPHKpgR.we', 'Nguyễn Chuyên Viên Bảo Hành', 'warranty@mekongauto.vn', '0901000112', 'DICH_VU_XUONG', 'INTERNAL', TRUE)
ON CONFLICT (user_id) DO NOTHING;

INSERT INTO user_roles (user_id, role_id)
SELECT u.user_id, r.role_id
FROM users u
JOIN roles r ON r.role_code = 'ROLE_WARRANTY_SPECIALIST'
WHERE u.username = 'warranty'
ON CONFLICT (user_id, role_id) DO NOTHING;

COMMIT;
