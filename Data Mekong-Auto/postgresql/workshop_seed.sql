-- Workshop seed data for Toyota Vios, Fortuner, and Hilux.
-- Uses existing workshop tables only.
INSERT INTO public.customer_vehicles
    (vin, license_plate, customer_id, brand, model, production_year, current_mileage, warranty_end_date)
VALUES
    ('RL4BZ3CDX00000001', '51A-TEST01', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Toyota', 'Vios', 2026, 15000, CURRENT_DATE + INTERVAL '3 years'),
    ('RL4BZ3CDX00000002', '51A-TEST02', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Toyota', 'Fortuner', 2026, 10000, CURRENT_DATE + INTERVAL '3 years'),
    ('RL4BZ3CDX00000003', '51A-TEST03', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Toyota', 'Hilux', 2026, 12000, CURRENT_DATE + INTERVAL '3 years')
ON CONFLICT (vin) DO UPDATE SET
    warranty_end_date = COALESCE(customer_vehicles.warranty_end_date, EXCLUDED.warranty_end_date);

INSERT INTO public.service_appointments
    (appointment_id, vin, customer_id, service_advisor_id, scheduled_time, mileage_milestone, appointment_type, status)
VALUES
    ('11111111-1111-1111-1111-111111111111', 'RL4BZ3CDX00000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
     'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', CURRENT_TIMESTAMP + INTERVAL '1 day', 15000, 'GENERAL_REPAIR', 'BOOKED'),
    ('22222222-2222-2222-2222-222222222222', 'RL4BZ3CDX00000002', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
     'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', CURRENT_TIMESTAMP + INTERVAL '2 day', 10000, 'PERIODIC_MAINTENANCE', 'ARRIVED'),
    ('55555555-5555-5555-5555-555555555555', 'RL4BZ3CDX00000003', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
     'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', CURRENT_TIMESTAMP + INTERVAL '3 day', 12000, 'GENERAL_REPAIR', 'BOOKED')
ON CONFLICT (appointment_id) DO UPDATE SET
    vin = EXCLUDED.vin,
    customer_id = EXCLUDED.customer_id,
    service_advisor_id = EXCLUDED.service_advisor_id,
    scheduled_time = EXCLUDED.scheduled_time,
    mileage_milestone = EXCLUDED.mileage_milestone,
    appointment_type = EXCLUDED.appointment_type,
    status = EXCLUDED.status;

INSERT INTO public.job_cards
    (job_card_id, job_card_number, vin, customer_id, service_advisor_id, foreman_id,
     intake_odometer, fuel_level, intake_images, initial_symptoms, service_type, status,
     start_time, created_at)
VALUES
    ('33333333-3333-3333-3333-333333333333', 'JC-DEMO-VIOS-001', 'RL4BZ3CDX00000001',
     'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
     'cccccccc-cccc-cccc-cccc-cccccccccccc', 15000, 'HALF', '["demo"]',
     'Toyota Vios: kiem tra phanh va tieng keu khi duong bo.',
     'GENERAL_REPAIR', 'IN_PROGRESS', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
    ('44444444-4444-4444-4444-444444444444', 'JC-DEMO-FORTUNER-001', 'RL4BZ3CDX00000002',
     'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
     'cccccccc-cccc-cccc-cccc-cccccccccccc', 10000, 'FULL', '["demo"]',
     'Toyota Fortuner: bao duong dinh ky 10000 km.',
     'PERIODIC_MAINTENANCE', 'INTAKE', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
    ('77777777-7777-7777-7777-777777777777', 'JC-DEMO-HILUX-001', 'RL4BZ3CDX00000003',
     'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
     'cccccccc-cccc-cccc-cccc-cccccccccccc', 12000, 'THREE_QUARTER', '["demo"]',
     'Toyota Hilux: kiem tra he thong treo va ban tai.',
     'GENERAL_REPAIR', 'INTAKE', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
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
    created_at = EXCLUDED.created_at;

INSERT INTO public.workshop_personnel(personnel_id, full_name, role_code)
VALUES
    ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'Cố vấn dịch vụ demo', 'SERVICE_ADVISOR'),
    ('cccccccc-cccc-cccc-cccc-cccccccccccc', 'Quản đốc xưởng demo', 'FOREMAN_QC'),
    ('dddddddd-dddd-dddd-dddd-dddddddddddd', 'Kỹ thuật viên demo', 'TECHNICIAN')
ON CONFLICT (personnel_id) DO UPDATE SET
    full_name = EXCLUDED.full_name,
    role_code = EXCLUDED.role_code;

INSERT INTO public.job_card_status_history(job_card_id, status, changed_at, changed_by)
SELECT jc.job_card_id, jc.status, jc.created_at, 'seed'
FROM public.job_cards jc
WHERE jc.job_card_id IN (
    '33333333-3333-3333-3333-333333333333',
    '44444444-4444-4444-4444-444444444444',
    '77777777-7777-7777-7777-777777777777'
)
AND NOT EXISTS (
    SELECT 1
    FROM public.job_card_status_history h
    WHERE h.job_card_id = jc.job_card_id
      AND h.status = jc.status
);
