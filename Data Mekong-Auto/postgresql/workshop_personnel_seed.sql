INSERT INTO public.workshop_personnel(personnel_id, full_name, role_code, phone, login_username)
VALUES
    ('11111111-1111-4111-8111-111111111106', 'Cố vấn dịch vụ demo', 'SERVICE_ADVISOR',
     '0900000001', 'service.advisor'),
    ('11111111-1111-4111-8111-111111111107', 'Quản đốc xưởng demo', 'FOREMAN_QC',
     '0900000002', 'foreman.qc'),
    ('11111111-1111-4111-8111-111111111108', 'Kỹ thuật viên A demo', 'TECHNICIAN',
     '0900000003', 'tech.staff01'),
    ('11111111-1111-4111-8111-111111111113', 'Kỹ thuật viên B demo', 'TECHNICIAN',
     '0900000004', 'tech.staff02')
ON CONFLICT (personnel_id) DO UPDATE SET
    full_name = EXCLUDED.full_name,
    role_code = EXCLUDED.role_code,
    phone = EXCLUDED.phone,
    login_username = EXCLUDED.login_username;
