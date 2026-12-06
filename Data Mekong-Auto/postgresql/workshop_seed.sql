-- Workshop sample VINs use canonical Toyota model codes.
-- Uses existing workshop tables only.
INSERT INTO public.customer_vehicles
    (vin, license_plate, customer_id, brand, model, variant, color, production_year,
     current_mileage, warranty_end_date, warranty_km_limit, delivered_at, model_code)
VALUES
    ('RL4BZ3CDX00000001', '51A-TEST01', '11111111-1111-4111-8111-111111111201', 'Toyota', 'Vios',
     '1.5G CVT', 'Bạc', 2026, 15000, CURRENT_DATE + INTERVAL '3 years', 100000,
     CURRENT_DATE - INTERVAL '30 days', 'COROLLA-ALTIS'),
    ('RL4BZ3CDX00000002', '51A-TEST02', '11111111-1111-4111-8111-111111111201', 'Toyota', 'Fortuner',
     '2.4G 4x2', 'Trắng', 2026, 10000, CURRENT_DATE + INTERVAL '3 years', 100000,
     CURRENT_DATE - INTERVAL '45 days', 'COROLLA-CROSS'),
    ('RL4BZ3CDX00000003', '51A-TEST03', '11111111-1111-4111-8111-111111111201', 'Toyota', 'Hilux',
     '2.4E 4x2', 'Xám', 2026, 12000, CURRENT_DATE + INTERVAL '3 years', 100000,
     CURRENT_DATE - INTERVAL '60 days', 'HILUX-REVO')
ON CONFLICT (vin) DO UPDATE SET
    license_plate = EXCLUDED.license_plate,
    customer_id = EXCLUDED.customer_id,
    brand = EXCLUDED.brand,
    model = EXCLUDED.model,
    variant = EXCLUDED.variant,
    color = EXCLUDED.color,
    production_year = EXCLUDED.production_year,
    current_mileage = EXCLUDED.current_mileage,
    warranty_end_date = COALESCE(customer_vehicles.warranty_end_date, EXCLUDED.warranty_end_date),
    warranty_km_limit = COALESCE(customer_vehicles.warranty_km_limit, EXCLUDED.warranty_km_limit),
    delivered_at = CURRENT_DATE - ((CASE customer_vehicles.vin
        WHEN 'RL4BZ3CDX00000001' THEN 30
        WHEN 'RL4BZ3CDX00000002' THEN 45
        WHEN 'RL4BZ3CDX00000003' THEN 60
        ELSE 0 END) || ' days')::interval,
    model_code = CASE customer_vehicles.vin
        WHEN 'RL4BZ3CDX00000001' THEN 'COROLLA-ALTIS'
        WHEN 'RL4BZ3CDX00000002' THEN 'COROLLA-CROSS'
        WHEN 'RL4BZ3CDX00000003' THEN 'HILUX-REVO'
        ELSE customer_vehicles.model_code
    END;

INSERT INTO public.customer_vehicles
    (vin, license_plate, customer_id, brand, model, variant, color, production_year,
     current_mileage, warranty_end_date, warranty_km_limit, delivered_at, model_code)
SELECT
    'RL4BZ3CDX' || LPAD(seed_number::text, 8, '0'),
    '51A-TEST' || LPAD(seed_number::text, 2, '0'),
    '11111111-1111-4111-8111-111111111201',
    'Toyota',
    CASE (seed_number - 4) % 5
        WHEN 0 THEN 'Vios'
        WHEN 1 THEN 'Fortuner'
        WHEN 2 THEN 'Hilux'
        WHEN 3 THEN 'Camry'
        ELSE 'Innova Cross'
    END,
    CASE (seed_number - 4) % 5
        WHEN 0 THEN '1.5G CVT'
        WHEN 1 THEN '2.4G 4x2'
        WHEN 2 THEN '2.4E 4x2'
        WHEN 3 THEN '2.0G'
        ELSE '2.0G HEV'
    END,
    CASE (seed_number - 4) % 5
        WHEN 0 THEN 'Bạc'
        WHEN 1 THEN 'Trắng'
        WHEN 2 THEN 'Xám'
        WHEN 3 THEN 'Đen'
        ELSE 'Nâu'
    END,
    2026::smallint,
    (5000 + seed_number * 250),
    CURRENT_DATE + INTERVAL '3 years',
    100000,
    CURRENT_DATE - ((seed_number % 24) || ' days')::interval,
    CASE (seed_number - 4) % 5
        WHEN 0 THEN 'COROLLA-ALTIS'
        WHEN 1 THEN 'COROLLA-CROSS'
        WHEN 2 THEN 'HILUX-REVO'
        WHEN 3 THEN 'COROLLA-ALTIS'
        ELSE 'COROLLA-CROSS'
    END
FROM generate_series(4, 50) AS g(seed_number)
ON CONFLICT (vin) DO UPDATE SET
    license_plate = EXCLUDED.license_plate,
    customer_id = EXCLUDED.customer_id,
    brand = EXCLUDED.brand,
    model = EXCLUDED.model,
    variant = EXCLUDED.variant,
    color = EXCLUDED.color,
    production_year = EXCLUDED.production_year,
    current_mileage = EXCLUDED.current_mileage,
    warranty_end_date = COALESCE(customer_vehicles.warranty_end_date, EXCLUDED.warranty_end_date),
    warranty_km_limit = COALESCE(customer_vehicles.warranty_km_limit, EXCLUDED.warranty_km_limit),
    delivered_at = COALESCE(customer_vehicles.delivered_at, EXCLUDED.delivered_at),
    model_code = EXCLUDED.model_code;

INSERT INTO public.service_appointments
    (appointment_id, vin, customer_id, service_advisor_id, scheduled_time, mileage_milestone, appointment_type, status,
     note, license_plate, appointment_code)
VALUES
    ('11111111-1111-1111-1111-111111111111', 'RL4BZ3CDX00000001', '11111111-1111-4111-8111-111111111201',
     '11111111-1111-4111-8111-111111111106', CURRENT_TIMESTAMP + INTERVAL '1 day', 15000, 'GENERAL_REPAIR', 'CONFIRMED',
     'Kiểm tra phanh', '51A-TEST01', 'APT-20260101-0001'),
    ('22222222-2222-2222-2222-222222222222', 'RL4BZ3CDX00000002', '11111111-1111-4111-8111-111111111201',
     '11111111-1111-4111-8111-111111111106', CURRENT_TIMESTAMP + INTERVAL '2 day', 10000, 'PERIODIC_MAINTENANCE', 'ARRIVED',
     'Bảo dưỡng định kỳ', '51A-TEST02', 'APT-20260101-0002'),
    ('55555555-5555-5555-5555-555555555555', 'RL4BZ3CDX00000003', '11111111-1111-4111-8111-111111111201',
     '11111111-1111-4111-8111-111111111106', CURRENT_TIMESTAMP + INTERVAL '3 day', 12000, 'GENERAL_REPAIR', 'CONFIRMED',
     'Kiểm tra hệ thống treo', '51A-TEST03', 'APT-20260101-0003')
ON CONFLICT (appointment_id) DO UPDATE SET
    vin = EXCLUDED.vin,
    customer_id = EXCLUDED.customer_id,
    service_advisor_id = EXCLUDED.service_advisor_id,
    scheduled_time = EXCLUDED.scheduled_time,
    mileage_milestone = EXCLUDED.mileage_milestone,
    appointment_type = EXCLUDED.appointment_type,
    status = EXCLUDED.status,
    note = EXCLUDED.note,
    license_plate = EXCLUDED.license_plate,
    appointment_code = EXCLUDED.appointment_code;

INSERT INTO public.job_cards
    (job_card_id, job_card_number, vin, customer_id, service_advisor_id, foreman_id,
     intake_odometer, fuel_level, intake_images, initial_symptoms, service_type, status,
     start_time, end_time, promised_at, created_at)
VALUES
    ('33333333-3333-3333-3333-333333333333', 'JC-DEMO-VIOS-001', 'RL4BZ3CDX00000001',
     '11111111-1111-4111-8111-111111111201', '11111111-1111-4111-8111-111111111106',
     '11111111-1111-4111-8111-111111111107', 15000, 'HALF', '[]',
     'Toyota Vios: kiem tra phanh va tieng keu khi duong bo.',
     'GENERAL_REPAIR', 'IN_PROGRESS', CURRENT_TIMESTAMP - INTERVAL '3 hours', NULL,
     CURRENT_TIMESTAMP + INTERVAL '1 day', CURRENT_TIMESTAMP - INTERVAL '4 hours'),
    ('44444444-4444-4444-4444-444444444444', 'JC-DEMO-FORTUNER-001', 'RL4BZ3CDX00000002',
     '11111111-1111-4111-8111-111111111201', '11111111-1111-4111-8111-111111111106',
     '11111111-1111-4111-8111-111111111107', 10000, 'FULL', '[]',
     'Toyota Fortuner: bao duong dinh ky 10000 km.',
     'PERIODIC_MAINTENANCE', 'QC_PASSED', CURRENT_TIMESTAMP - INTERVAL '2 days', NULL,
     CURRENT_TIMESTAMP - INTERVAL '1 hour', CURRENT_TIMESTAMP - INTERVAL '2 days'),
    ('77777777-7777-7777-7777-777777777777', 'JC-DEMO-HILUX-001', 'RL4BZ3CDX00000003',
     '11111111-1111-4111-8111-111111111201', '11111111-1111-4111-8111-111111111106',
     '11111111-1111-4111-8111-111111111107', 12000, 'THREE_QUARTER', '[]',
     'Toyota Hilux: kiem tra he thong treo va ban tai.',
     'GENERAL_REPAIR', 'COMPLETED', CURRENT_TIMESTAMP - INTERVAL '5 days',
     CURRENT_TIMESTAMP - INTERVAL '4 days', CURRENT_TIMESTAMP - INTERVAL '4 days',
     CURRENT_TIMESTAMP - INTERVAL '5 days'),
    ('88888888-8888-4888-8888-888888888804', 'JC-QUOTATION-DEMO-004', 'RL4BZ3CDX00000004',
     '11111111-1111-4111-8111-111111111201', '11111111-1111-4111-8111-111111111106',
     '11111111-1111-4111-8111-111111111107', 6000, 'FULL', '[]',
     'Báo giá mẫu độc lập VIN 00000004.', 'GENERAL_REPAIR', 'INTAKE',
     CURRENT_TIMESTAMP - INTERVAL '3 hours', NULL, CURRENT_TIMESTAMP + INTERVAL '1 day',
     CURRENT_TIMESTAMP - INTERVAL '4 hours'),
    ('88888888-8888-4888-8888-888888888805', 'JC-QUOTATION-DEMO-005', 'RL4BZ3CDX00000005',
     '11111111-1111-4111-8111-111111111201', '11111111-1111-4111-8111-111111111106',
     '11111111-1111-4111-8111-111111111107', 6250, 'FULL', '[]',
     'Báo giá mẫu độc lập VIN 00000005.', 'PERIODIC_MAINTENANCE', 'INTAKE',
     CURRENT_TIMESTAMP - INTERVAL '3 hours', NULL, CURRENT_TIMESTAMP + INTERVAL '1 day',
     CURRENT_TIMESTAMP - INTERVAL '4 hours'),
    ('88888888-8888-4888-8888-888888888806', 'JC-QUOTATION-DEMO-006', 'RL4BZ3CDX00000006',
     '11111111-1111-4111-8111-111111111201', '11111111-1111-4111-8111-111111111106',
     '11111111-1111-4111-8111-111111111107', 6500, 'THREE_QUARTER', '[]',
     'Báo giá mẫu độc lập VIN 00000006.', 'GENERAL_REPAIR', 'INTAKE',
     CURRENT_TIMESTAMP - INTERVAL '3 hours', NULL, CURRENT_TIMESTAMP + INTERVAL '1 day',
     CURRENT_TIMESTAMP - INTERVAL '4 hours'),
    ('88888888-8888-4888-8888-888888888807', 'JC-QUOTATION-DEMO-007', 'RL4BZ3CDX00000007',
     '11111111-1111-4111-8111-111111111201', '11111111-1111-4111-8111-111111111106',
     '11111111-1111-4111-8111-111111111107', 6750, 'THREE_QUARTER', '[]',
     'Báo giá mẫu độc lập VIN 00000007.', 'PERIODIC_MAINTENANCE', 'INTAKE',
     CURRENT_TIMESTAMP - INTERVAL '3 hours', NULL, CURRENT_TIMESTAMP + INTERVAL '1 day',
     CURRENT_TIMESTAMP - INTERVAL '4 hours'),
    ('88888888-8888-4888-8888-888888888808', 'JC-QUOTATION-DEMO-008', 'RL4BZ3CDX00000008',
     '11111111-1111-4111-8111-111111111201', '11111111-1111-4111-8111-111111111106',
     '11111111-1111-4111-8111-111111111107', 7000, 'HALF', '[]',
     'Báo giá mẫu độc lập VIN 00000008.', 'GENERAL_REPAIR', 'INTAKE',
     CURRENT_TIMESTAMP - INTERVAL '3 hours', NULL, CURRENT_TIMESTAMP + INTERVAL '1 day',
     CURRENT_TIMESTAMP - INTERVAL '4 hours'),
    ('88888888-8888-4888-8888-888888888809', 'JC-QUOTATION-DEMO-009', 'RL4BZ3CDX00000009',
     '11111111-1111-4111-8111-111111111201', '11111111-1111-4111-8111-111111111106',
     '11111111-1111-4111-8111-111111111107', 7250, 'HALF', '[]',
     'Báo giá mẫu độc lập VIN 00000009.', 'PERIODIC_MAINTENANCE', 'INTAKE',
     CURRENT_TIMESTAMP - INTERVAL '3 hours', NULL, CURRENT_TIMESTAMP + INTERVAL '1 day',
     CURRENT_TIMESTAMP - INTERVAL '4 hours')
ON CONFLICT (job_card_id) DO UPDATE SET
    job_card_number = EXCLUDED.job_card_number,
    vin = EXCLUDED.vin,
    customer_id = EXCLUDED.customer_id,
    service_advisor_id = EXCLUDED.service_advisor_id,
    foreman_id = EXCLUDED.foreman_id,
    intake_odometer = EXCLUDED.intake_odometer,
    fuel_level = EXCLUDED.fuel_level,
    intake_images = EXCLUDED.intake_images,
    initial_symptoms = EXCLUDED.initial_symptoms,
    service_type = EXCLUDED.service_type,
    status = EXCLUDED.status,
    start_time = EXCLUDED.start_time,
    end_time = EXCLUDED.end_time,
    promised_at = EXCLUDED.promised_at,
    created_at = EXCLUDED.created_at;

INSERT INTO public.workshop_personnel(personnel_id, full_name, role_code, phone, login_username)
VALUES
    ('11111111-1111-4111-8111-111111111106', 'Cố vấn dịch vụ demo', 'SERVICE_ADVISOR', '0900000001', 'service.advisor'),
    ('11111111-1111-4111-8111-111111111107', 'Quản đốc xưởng demo', 'FOREMAN_QC', '0900000002', 'foreman.qc'),
    ('11111111-1111-4111-8111-111111111108', 'Kỹ thuật viên A demo', 'TECHNICIAN', '0900000003', 'tech.staff01'),
    ('11111111-1111-4111-8111-111111111112', 'Kỹ thuật viên B demo', 'TECHNICIAN', '0900000004', 'tech.staff02')
ON CONFLICT (personnel_id) DO UPDATE SET
    full_name = EXCLUDED.full_name,
    role_code = EXCLUDED.role_code,
    phone = EXCLUDED.phone,
    login_username = EXCLUDED.login_username;

INSERT INTO public.job_tasks
    (task_id, job_card_id, bay_id, technician_id, task_name, standard_labor_hours,
     hourly_rate, status, started_at, finished_at)
SELECT seed.task_id, seed.job_card_id, bay.bay_id, seed.technician_id, seed.task_name,
       seed.standard_labor_hours, seed.hourly_rate, seed.status, seed.started_at, seed.finished_at
FROM (VALUES
    ('a1000001-1000-4000-8000-000000000001'::uuid, '33333333-3333-3333-3333-333333333333'::uuid,
     '11111111-1111-4111-8111-111111111108'::uuid, 'Chẩn đoán hệ thống phanh', 0.80::numeric, 350000::numeric,
     'IN_PROGRESS', 'BAY-01', (CURRENT_TIMESTAMP AT TIME ZONE 'UTC') - INTERVAL '2 hours', NULL::timestamp),
    ('a1000001-1000-4000-8000-000000000002'::uuid, '33333333-3333-3333-3333-333333333333'::uuid,
     '11111111-1111-4111-8111-111111111112'::uuid, 'Kiểm tra má phanh trước', 0.60::numeric, 350000::numeric,
     'PENDING', 'BAY-02', NULL::timestamp, NULL::timestamp),
    ('a1000001-1000-4000-8000-000000000003'::uuid, '33333333-3333-3333-3333-333333333333'::uuid,
     '11111111-1111-4111-8111-111111111108'::uuid, 'Kiểm tra độ mòn đĩa phanh', 0.50::numeric, 350000::numeric,
     'PENDING', 'BAY-03', NULL::timestamp, NULL::timestamp),
    ('a1000001-1000-4000-8000-000000000004'::uuid, '33333333-3333-3333-3333-333333333333'::uuid,
     '11111111-1111-4111-8111-111111111108'::uuid, 'Kiểm tra tiếng ồn khi lái', 0.70::numeric, 350000::numeric,
     'PENDING', 'BAY-04', NULL::timestamp, NULL::timestamp),
    ('a1000001-1000-4000-8000-000000000005'::uuid, '33333333-3333-3333-3333-333333333333'::uuid,
     '11111111-1111-4111-8111-111111111108'::uuid, 'Lái thử kiểm tra xe', 0.40::numeric, 350000::numeric,
     'PENDING', 'BAY-05', NULL::timestamp, NULL::timestamp),
    ('b1000002-1000-4000-8000-000000000001'::uuid, '44444444-4444-4444-4444-444444444444'::uuid,
     '11111111-1111-4111-8111-111111111108'::uuid, 'Thay dầu động cơ và lọc dầu', 0.50::numeric, 450000::numeric,
     'FINISHED', 'BAY-06', (CURRENT_TIMESTAMP AT TIME ZONE 'UTC') - INTERVAL '2 days',
     (CURRENT_TIMESTAMP AT TIME ZONE 'UTC') - INTERVAL '47 hours'),
    ('b1000002-1000-4000-8000-000000000002'::uuid, '44444444-4444-4444-4444-444444444444'::uuid,
     '11111111-1111-4111-8111-111111111108'::uuid, 'Luân chuyển vị trí lốp', 0.50::numeric, 450000::numeric,
     'FINISHED', 'BAY-07', (CURRENT_TIMESTAMP AT TIME ZONE 'UTC') - INTERVAL '2 days',
     (CURRENT_TIMESTAMP AT TIME ZONE 'UTC') - INTERVAL '46 hours'),
    ('b1000002-1000-4000-8000-000000000003'::uuid, '44444444-4444-4444-4444-444444444444'::uuid,
     '11111111-1111-4111-8111-111111111108'::uuid, 'Kiểm tra hệ thống phanh', 0.75::numeric, 450000::numeric,
     'FINISHED', 'BAY-08', (CURRENT_TIMESTAMP AT TIME ZONE 'UTC') - INTERVAL '2 days',
     (CURRENT_TIMESTAMP AT TIME ZONE 'UTC') - INTERVAL '45 hours'),
    ('b1000002-1000-4000-8000-000000000004'::uuid, '44444444-4444-4444-4444-444444444444'::uuid,
     '11111111-1111-4111-8111-111111111108'::uuid, 'Chẩn đoán lỗi bằng máy', 0.50::numeric, 450000::numeric,
     'FINISHED', 'BAY-09', (CURRENT_TIMESTAMP AT TIME ZONE 'UTC') - INTERVAL '2 days',
     (CURRENT_TIMESTAMP AT TIME ZONE 'UTC') - INTERVAL '44 hours'),
    ('b1000002-1000-4000-8000-000000000005'::uuid, '44444444-4444-4444-4444-444444444444'::uuid,
     '11111111-1111-4111-8111-111111111108'::uuid, 'Lái thử kiểm tra xe', 0.50::numeric, 450000::numeric,
     'FINISHED', 'BAY-10', (CURRENT_TIMESTAMP AT TIME ZONE 'UTC') - INTERVAL '2 days',
     (CURRENT_TIMESTAMP AT TIME ZONE 'UTC') - INTERVAL '43 hours'),
    ('c1000003-1000-4000-8000-000000000001'::uuid, '77777777-7777-7777-7777-777777777777'::uuid,
     '11111111-1111-4111-8111-111111111108'::uuid, 'Kiểm tra hệ thống treo', 0.75::numeric, 450000::numeric,
     'FINISHED', 'BAY-11', (CURRENT_TIMESTAMP AT TIME ZONE 'UTC') - INTERVAL '5 days',
     (CURRENT_TIMESTAMP AT TIME ZONE 'UTC') - INTERVAL '119 hours'),
    ('c1000003-1000-4000-8000-000000000002'::uuid, '77777777-7777-7777-7777-777777777777'::uuid,
     '11111111-1111-4111-8111-111111111108'::uuid, 'Thay lọc gió động cơ', 0.50::numeric, 450000::numeric,
     'FINISHED', 'BAY-12', (CURRENT_TIMESTAMP AT TIME ZONE 'UTC') - INTERVAL '5 days',
     (CURRENT_TIMESTAMP AT TIME ZONE 'UTC') - INTERVAL '118 hours'),
    ('c1000003-1000-4000-8000-000000000003'::uuid, '77777777-7777-7777-7777-777777777777'::uuid,
     '11111111-1111-4111-8111-111111111108'::uuid, 'Cân chỉnh góc đặt bánh xe', 1.00::numeric, 450000::numeric,
     'FINISHED', 'BAY-13', (CURRENT_TIMESTAMP AT TIME ZONE 'UTC') - INTERVAL '5 days',
     (CURRENT_TIMESTAMP AT TIME ZONE 'UTC') - INTERVAL '117 hours'),
    ('c1000003-1000-4000-8000-000000000004'::uuid, '77777777-7777-7777-7777-777777777777'::uuid,
     '11111111-1111-4111-8111-111111111108'::uuid, 'Kiểm tra tình trạng ắc quy', 0.50::numeric, 450000::numeric,
     'FINISHED', 'BAY-14', (CURRENT_TIMESTAMP AT TIME ZONE 'UTC') - INTERVAL '5 days',
     (CURRENT_TIMESTAMP AT TIME ZONE 'UTC') - INTERVAL '116 hours'),
    ('c1000003-1000-4000-8000-000000000005'::uuid, '77777777-7777-7777-7777-777777777777'::uuid,
     '11111111-1111-4111-8111-111111111108'::uuid, 'Lái thử kiểm tra xe', 0.75::numeric, 450000::numeric,
     'FINISHED', 'BAY-15', (CURRENT_TIMESTAMP AT TIME ZONE 'UTC') - INTERVAL '5 days',
     (CURRENT_TIMESTAMP AT TIME ZONE 'UTC') - INTERVAL '115 hours')
) AS seed(task_id, job_card_id, technician_id, task_name, standard_labor_hours, hourly_rate,
          status, bay_number, started_at, finished_at)
JOIN public.service_bays bay ON bay.bay_number = seed.bay_number
WHERE TRUE
ON CONFLICT (task_id) DO UPDATE SET
    job_card_id = EXCLUDED.job_card_id,
    bay_id = EXCLUDED.bay_id,
    technician_id = EXCLUDED.technician_id,
    task_name = EXCLUDED.task_name,
    standard_labor_hours = EXCLUDED.standard_labor_hours,
    hourly_rate = EXCLUDED.hourly_rate,
    status = EXCLUDED.status,
    started_at = EXCLUDED.started_at,
    finished_at = EXCLUDED.finished_at;

INSERT INTO public.service_quotations
    (quotation_id, job_card_id, total_labor_cost, total_parts_cost, tax_amount, grand_total,
     customer_approved_at, parts_items, rejection_reason, status,
     quotation_version, is_current, created_at, updated_at)
VALUES
    ('50000001-1000-4000-8000-000000000001', '33333333-3333-3333-3333-333333333333',
     350000, 550000, 90000, 990000, NULL,
     '[{"partNumber":"PT-000008","partName":"[Vios] Dây curoa tổng 7PK1930 - Aisin","quantity":1,"unitPrice":550000}]'::jsonb,
     NULL, 'SENT_TO_CUSTOMER', 1, TRUE, CURRENT_TIMESTAMP - INTERVAL '2 hours', CURRENT_TIMESTAMP - INTERVAL '1 hour'),
    ('51000001-1000-4000-8000-000000000001', '88888888-8888-4888-8888-888888888804',
     1050000, 1850000, 290000, 3190000, CURRENT_TIMESTAMP - INTERVAL '4 hours',
     '[{"partNumber":"PT-000001","partName":"[Corolla Cross] Bộ má phanh trước chính hãng - Akebono","quantity":1,"unitPrice":1850000}]'::jsonb,
     NULL, 'APPROVED', 4, TRUE, CURRENT_TIMESTAMP - INTERVAL '5 hours', CURRENT_TIMESTAMP - INTERVAL '4 hours'),
    ('51000001-1000-4000-8000-000000000002', '88888888-8888-4888-8888-888888888805',
     1050000, 1850000, 290000, 3190000, NULL,
     '[{"partNumber":"PT-000001","partName":"[Corolla Cross] Bộ má phanh trước chính hãng - Akebono","quantity":1,"unitPrice":1850000}]'::jsonb,
     NULL, 'SENT_TO_CUSTOMER', 4, TRUE, CURRENT_TIMESTAMP - INTERVAL '5 hours', CURRENT_TIMESTAMP - INTERVAL '3 hours'),
    ('51000002-1000-4000-8000-000000000001', '88888888-8888-4888-8888-888888888806',
     1237500, 1990000, 322750, 3550250, CURRENT_TIMESTAMP - INTERVAL '46 hours',
     '[{"partNumber":"PT-000002","partName":"[Fortuner] Bugi bạch kim Platinum chân dài - Denso","quantity":4,"unitPrice":410000},{"partNumber":"PT-000003","partName":"[Hilux] Lọc nhớt động cơ hiệu suất cao - Denso","quantity":1,"unitPrice":350000}]'::jsonb,
     NULL, 'APPROVED', 4, TRUE, CURRENT_TIMESTAMP - INTERVAL '47 hours', CURRENT_TIMESTAMP - INTERVAL '46 hours'),
    ('51000002-1000-4000-8000-000000000002', '88888888-8888-4888-8888-888888888807',
     1237500, 1990000, 322750, 3550250, NULL,
     '[{"partNumber":"PT-000002","partName":"[Fortuner] Bugi bạch kim Platinum chân dài - Denso","quantity":4,"unitPrice":410000},{"partNumber":"PT-000003","partName":"[Hilux] Lọc nhớt động cơ hiệu suất cao - Denso","quantity":1,"unitPrice":350000}]'::jsonb,
     NULL, 'SENT_TO_CUSTOMER', 4, TRUE, CURRENT_TIMESTAMP - INTERVAL '47 hours', CURRENT_TIMESTAMP - INTERVAL '45 hours'),
    ('51000003-1000-4000-8000-000000000001', '88888888-8888-4888-8888-888888888808',
     1575000, 7310000, 888500, 9773500, CURRENT_TIMESTAMP - INTERVAL '118 hours',
     '[{"partNumber":"PT-000004","partName":"[Camry] Giảm xóc trước bên lái - Tokico","quantity":1,"unitPrice":4070000},{"partNumber":"PT-000005","partName":"[Innova Cross] Bơm nước trục cơ tăng áp - Toyota Genuine Parts","quantity":1,"unitPrice":3240000}]'::jsonb,
     NULL, 'APPROVED', 4, TRUE, CURRENT_TIMESTAMP - INTERVAL '119 hours', CURRENT_TIMESTAMP - INTERVAL '118 hours'),
    ('51000003-1000-4000-8000-000000000002', '88888888-8888-4888-8888-888888888809',
     1575000, 7310000, 888500, 9773500, NULL,
     '[{"partNumber":"PT-000004","partName":"[Camry] Giảm xóc trước bên lái - Tokico","quantity":1,"unitPrice":4070000},{"partNumber":"PT-000005","partName":"[Innova Cross] Bơm nước trục cơ tăng áp - Toyota Genuine Parts","quantity":1,"unitPrice":3240000}]'::jsonb,
     'Customer requested a revised estimate before approval.', 'REJECTED', 4, TRUE,
     CURRENT_TIMESTAMP - INTERVAL '119 hours', CURRENT_TIMESTAMP - INTERVAL '117 hours')
ON CONFLICT (quotation_id) DO UPDATE SET
    job_card_id = EXCLUDED.job_card_id,
    total_labor_cost = EXCLUDED.total_labor_cost,
    total_parts_cost = EXCLUDED.total_parts_cost,
    tax_amount = EXCLUDED.tax_amount,
    grand_total = EXCLUDED.grand_total,
    customer_approved_at = EXCLUDED.customer_approved_at,
    parts_items = EXCLUDED.parts_items,
    rejection_reason = EXCLUDED.rejection_reason,
    status = EXCLUDED.status,
    quotation_version = EXCLUDED.quotation_version,
    is_current = EXCLUDED.is_current,
    created_at = EXCLUDED.created_at,
    updated_at = EXCLUDED.updated_at;

WITH ranked AS (
    SELECT quotation_id,
           ROW_NUMBER() OVER (
               PARTITION BY job_card_id
               ORDER BY quotation_version DESC, updated_at DESC NULLS LAST, created_at DESC NULLS LAST, quotation_id DESC
           ) AS rn
    FROM public.service_quotations
)
UPDATE public.service_quotations q
SET is_current = (r.rn = 1)
FROM ranked r
WHERE q.quotation_id = r.quotation_id;

INSERT INTO public.qc_inspections
    (qc_id, job_card_id, inspector_id, test_drive_required, checklist_items, result, failure_reason, inspected_at)
VALUES
    ('61000001-1000-4000-8000-000000000001', '33333333-3333-3333-3333-333333333333',
     '11111111-1111-4111-8111-111111111107', TRUE,
     '[{"item":"Brake pedal feel","passed":false},{"item":"Road noise","passed":false},{"item":"Dashboard warning lights","passed":true}]'::jsonb,
     'FAILED', 'Brake noise remains during the initial road test.',
     CURRENT_TIMESTAMP - INTERVAL '2 hours'),
    ('61000002-1000-4000-8000-000000000001', '44444444-4444-4444-4444-444444444444',
     '11111111-1111-4111-8111-111111111107', TRUE,
     '[{"item":"Rò rỉ dầu/nhớt","passed":true},{"item":"Hoạt động phanh","passed":true},{"item":"Lái thử kiểm tra xe","passed":true}]'::jsonb,
     'PASSED', NULL, CURRENT_TIMESTAMP - INTERVAL '1 hour'),
    ('61000003-1000-4000-8000-000000000001', '77777777-7777-7777-7777-777777777777',
     '11111111-1111-4111-8111-111111111107', TRUE,
     '[{"item":"Bu-lông hệ thống treo","passed":true},{"item":"Cân chỉnh góc đặt bánh xe","passed":true},{"item":"Lái thử kiểm tra xe","passed":true}]'::jsonb,
     'PASSED', NULL, CURRENT_TIMESTAMP - INTERVAL '4 days')
ON CONFLICT (qc_id) DO UPDATE SET
    job_card_id = EXCLUDED.job_card_id,
    inspector_id = EXCLUDED.inspector_id,
    test_drive_required = EXCLUDED.test_drive_required,
    checklist_items = EXCLUDED.checklist_items,
    result = EXCLUDED.result,
    failure_reason = EXCLUDED.failure_reason,
    inspected_at = EXCLUDED.inspected_at;

DELETE FROM public.csat_surveys
WHERE job_card_id IN (
    '33333333-3333-3333-3333-333333333333',
    '44444444-4444-4444-4444-444444444444',
    '77777777-7777-7777-7777-777777777777'
);

INSERT INTO public.warranty_claims
    (id, vin, customer_name, issue_description, status, claim_date, evidence_images)
VALUES
    (10001, 'RL4BZ3CDX00000001', 'Khách hàng demo', 'Brake noise during low-speed braking.',
     'SUBMITTED', CURRENT_TIMESTAMP - INTERVAL '1 day', '[]'::jsonb),
    (10002, 'RL4BZ3CDX00000002', 'Khách hàng demo', 'Oil seepage observed near the engine cover.',
     'APPROVED', CURRENT_TIMESTAMP - INTERVAL '3 days', '[]'::jsonb),
    (10003, 'RL4BZ3CDX00000003', 'Khách hàng demo', 'Premature wear on a suspension component.',
     'PAID', CURRENT_TIMESTAMP - INTERVAL '5 days', '[]'::jsonb)
ON CONFLICT (id) DO UPDATE SET
    vin = EXCLUDED.vin,
    customer_name = EXCLUDED.customer_name,
    issue_description = EXCLUDED.issue_description,
    status = EXCLUDED.status,
    claim_date = EXCLUDED.claim_date,
    evidence_images = EXCLUDED.evidence_images;

SELECT setval(
    pg_get_serial_sequence('public.warranty_claims', 'id'),
    GREATEST(COALESCE((SELECT MAX(id) FROM public.warranty_claims), 1), 1),
    TRUE);

WITH seed_history(job_card_id, status, changed_at) AS (
    VALUES
        ('33333333-3333-3333-3333-333333333333'::uuid, 'INTAKE',
         (CURRENT_TIMESTAMP AT TIME ZONE 'UTC') - INTERVAL '8 hours'),
        ('33333333-3333-3333-3333-333333333333'::uuid, 'QUOTED',
         (CURRENT_TIMESTAMP AT TIME ZONE 'UTC') - INTERVAL '6 hours'),
        ('33333333-3333-3333-3333-333333333333'::uuid, 'CUSTOMER_APPROVED',
         (CURRENT_TIMESTAMP AT TIME ZONE 'UTC') - INTERVAL '4 hours'),
        ('33333333-3333-3333-3333-333333333333'::uuid, 'IN_PROGRESS',
         (CURRENT_TIMESTAMP AT TIME ZONE 'UTC') - INTERVAL '3 hours'),
        ('44444444-4444-4444-4444-444444444444'::uuid, 'INTAKE',
         (CURRENT_TIMESTAMP AT TIME ZONE 'UTC') - INTERVAL '50 hours'),
        ('44444444-4444-4444-4444-444444444444'::uuid, 'QUOTED',
         (CURRENT_TIMESTAMP AT TIME ZONE 'UTC') - INTERVAL '48 hours'),
        ('44444444-4444-4444-4444-444444444444'::uuid, 'CUSTOMER_APPROVED',
         (CURRENT_TIMESTAMP AT TIME ZONE 'UTC') - INTERVAL '46 hours'),
        ('44444444-4444-4444-4444-444444444444'::uuid, 'IN_PROGRESS',
         (CURRENT_TIMESTAMP AT TIME ZONE 'UTC') - INTERVAL '44 hours'),
        ('44444444-4444-4444-4444-444444444444'::uuid, 'QC_PENDING',
         (CURRENT_TIMESTAMP AT TIME ZONE 'UTC') - INTERVAL '42 hours'),
        ('44444444-4444-4444-4444-444444444444'::uuid, 'QC_PASSED',
         (CURRENT_TIMESTAMP AT TIME ZONE 'UTC') - INTERVAL '1 hour'),
        ('77777777-7777-7777-7777-777777777777'::uuid, 'INTAKE',
         (CURRENT_TIMESTAMP AT TIME ZONE 'UTC') - INTERVAL '122 hours'),
        ('77777777-7777-7777-7777-777777777777'::uuid, 'QUOTED',
         (CURRENT_TIMESTAMP AT TIME ZONE 'UTC') - INTERVAL '120 hours'),
        ('77777777-7777-7777-7777-777777777777'::uuid, 'CUSTOMER_APPROVED',
         (CURRENT_TIMESTAMP AT TIME ZONE 'UTC') - INTERVAL '118 hours'),
        ('77777777-7777-7777-7777-777777777777'::uuid, 'IN_PROGRESS',
         (CURRENT_TIMESTAMP AT TIME ZONE 'UTC') - INTERVAL '116 hours'),
        ('77777777-7777-7777-7777-777777777777'::uuid, 'QC_PENDING',
         (CURRENT_TIMESTAMP AT TIME ZONE 'UTC') - INTERVAL '114 hours'),
        ('77777777-7777-7777-7777-777777777777'::uuid, 'QC_PASSED',
         (CURRENT_TIMESTAMP AT TIME ZONE 'UTC') - INTERVAL '112 hours'),
        ('77777777-7777-7777-7777-777777777777'::uuid, 'PAYMENT_PENDING',
         (CURRENT_TIMESTAMP AT TIME ZONE 'UTC') - INTERVAL '110 hours'),
        ('77777777-7777-7777-7777-777777777777'::uuid, 'COMPLETED',
         (CURRENT_TIMESTAMP AT TIME ZONE 'UTC') - INTERVAL '4 days')
),
resolved_history AS (
    SELECT COALESCE(
        (
            SELECT h.status_history_id
            FROM public.job_card_status_history h
            WHERE h.job_card_id = seed_history.job_card_id
              AND (
                    (h.changed_by = 'seed' AND h.status = seed_history.status)
                    OR (seed_history.status = 'INTAKE' AND h.changed_by = 'migration')
              )
            ORDER BY h.status_history_id
            LIMIT 1
        ),
        nextval(pg_get_serial_sequence('public.job_card_status_history', 'status_history_id')::regclass)
    ) AS status_history_id,
    seed_history.job_card_id,
    seed_history.status,
    seed_history.changed_at
    FROM seed_history
)
INSERT INTO public.job_card_status_history
    (status_history_id, job_card_id, status, changed_at, changed_by)
SELECT status_history_id, job_card_id, status, changed_at, 'seed'
FROM resolved_history
ON CONFLICT (status_history_id) DO UPDATE SET
    job_card_id = EXCLUDED.job_card_id,
    status = EXCLUDED.status,
    changed_at = EXCLUDED.changed_at,
    changed_by = EXCLUDED.changed_by;

UPDATE public.customer_vehicles
SET customer_name = CASE customer_id
        WHEN '11111111-1111-4111-8111-111111111201' THEN 'Nguyễn Văn An'
        WHEN '11111111-1111-4111-8111-111111111202' THEN 'Trần Thị Bích Ngọc'
        ELSE customer_name
    END,
    customer_phone = CASE customer_id
        WHEN '11111111-1111-4111-8111-111111111201' THEN '0908111222'
        WHEN '11111111-1111-4111-8111-111111111202' THEN '0919333444'
        ELSE customer_phone
    END
WHERE customer_id IN (
    '11111111-1111-4111-8111-111111111201',
    '11111111-1111-4111-8111-111111111202'
);
