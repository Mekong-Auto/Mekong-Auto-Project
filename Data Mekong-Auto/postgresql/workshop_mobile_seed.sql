BEGIN;

INSERT INTO public.customer_vehicles
    (vin, license_plate, customer_id, brand, model, variant, color, production_year,
     current_mileage, warranty_end_date, warranty_km_limit, delivered_at, model_code)
VALUES
    ('RL4BZ3CDX00000001', '51A-TEST01', '11111111-1111-4111-8111-111111111201',
     'Toyota', 'Vios', '1.5G CVT', 'Bạc', 2026, 15000,
     CURRENT_DATE + INTERVAL '3 years', 100000, CURRENT_DATE - INTERVAL '30 days', 'VIOS')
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

WITH mobile_card AS (
    INSERT INTO public.job_cards
        (job_card_id, job_card_number, vin, customer_id, service_advisor_id, foreman_id,
         intake_odometer, fuel_level, intake_images, initial_symptoms, service_type, status,
         handed_off_at, handed_off_by,
         start_time, end_time, promised_at, created_at)
    VALUES
        ('33333333-3333-3333-3333-333333333333', 'JC-DEMO-VIOS-001', 'RL4BZ3CDX00000001',
         '11111111-1111-4111-8111-111111111201',
         '11111111-1111-4111-8111-111111111106',
         '11111111-1111-4111-8111-111111111107',
         15000, 'HALF', '[]',
         'Toyota Vios: kiểm tra phanh và tiếng kêu khi chạy đường bộ.',
         'GENERAL_REPAIR', 'IN_PROGRESS',
         CURRENT_TIMESTAMP - INTERVAL '3 hours 30 minutes',
         '11111111-1111-4111-8111-111111111106',
         CURRENT_TIMESTAMP - INTERVAL '3 hours', NULL,
         CURRENT_TIMESTAMP + INTERVAL '1 day', CURRENT_TIMESTAMP - INTERVAL '4 hours')
    ON CONFLICT (job_card_number) DO UPDATE SET
        vin = EXCLUDED.vin,
        customer_id = EXCLUDED.customer_id,
        service_advisor_id = EXCLUDED.service_advisor_id,
        foreman_id = EXCLUDED.foreman_id,
        intake_odometer = EXCLUDED.intake_odometer,
        fuel_level = EXCLUDED.fuel_level,
        intake_images = '[]',
        initial_symptoms = EXCLUDED.initial_symptoms,
        service_type = EXCLUDED.service_type,
        status = 'IN_PROGRESS',
        handed_off_at = COALESCE(job_cards.handed_off_at, EXCLUDED.handed_off_at),
        handed_off_by = COALESCE(job_cards.handed_off_by, EXCLUDED.handed_off_by),
        end_time = NULL,
        promised_at = EXCLUDED.promised_at
    RETURNING job_card_id
)
INSERT INTO public.job_tasks
    (task_id, job_card_id, bay_id, technician_id, task_name, standard_labor_hours,
     hourly_rate, status, started_at, finished_at)
SELECT task.task_id, mobile_card.job_card_id, NULL, task.technician_id, task.task_name,
       task.labor_hours, 350000, 'PENDING', NULL, NULL
FROM mobile_card
CROSS JOIN (VALUES
    ('a1000001-1000-4000-8000-000000000001'::uuid,
     '11111111-1111-4111-8111-111111111108'::uuid, 'Chẩn đoán hệ thống phanh', 0.80::numeric),
    ('a1000001-1000-4000-8000-000000000002'::uuid,
     '11111111-1111-4111-8111-111111111113'::uuid, 'Kiểm tra má phanh trước', 0.60::numeric),
    ('a1000001-1000-4000-8000-000000000006'::uuid,
     NULL::uuid, 'Kiểm tra xe sau sửa chữa', 0.50::numeric)
) AS task(task_id, technician_id, task_name, labor_hours)
ON CONFLICT (task_id) DO UPDATE SET
    job_card_id = EXCLUDED.job_card_id,
    bay_id = NULL,
    technician_id = EXCLUDED.technician_id,
    task_name = EXCLUDED.task_name,
    standard_labor_hours = EXCLUDED.standard_labor_hours,
    hourly_rate = EXCLUDED.hourly_rate,
    status = 'PENDING',
    started_at = NULL,
    finished_at = NULL;

WITH mobile_card AS (
    SELECT job_card_id
    FROM public.job_cards
    WHERE job_card_number = 'JC-DEMO-VIOS-001'
),
seed_history(status, changed_at) AS (
    VALUES
        ('INTAKE', (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Ho_Chi_Minh') - INTERVAL '8 hours'),
        ('QUOTED', (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Ho_Chi_Minh') - INTERVAL '6 hours'),
        ('CUSTOMER_APPROVED', (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Ho_Chi_Minh') - INTERVAL '4 hours'),
        ('IN_PROGRESS', (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Ho_Chi_Minh') - INTERVAL '3 hours')
)
INSERT INTO public.job_card_status_history(job_card_id, status, changed_at, changed_by)
SELECT mobile_card.job_card_id, seed_history.status, seed_history.changed_at, 'seed'
FROM mobile_card
CROSS JOIN seed_history
WHERE NOT EXISTS (
    SELECT 1
    FROM public.job_card_status_history existing
    WHERE existing.job_card_id = mobile_card.job_card_id
      AND existing.status = seed_history.status
      AND existing.changed_by = 'seed'
);

UPDATE public.job_cards
SET intake_images = '[]'
WHERE intake_images IN ('["demo"]', '["quotation-demo"]');

WITH mobile_card AS (
    SELECT job_card_id
    FROM public.job_cards
    WHERE job_card_number = 'JC-DEMO-VIOS-001'
),
photo AS (
    SELECT mobile_card.job_card_id,
           'job-cards/' || mobile_card.job_card_id
               || '/intake/90000000-0000-4000-8000-000000000001.png' AS object_key
    FROM mobile_card
)
INSERT INTO public.job_card_intake_photos(id, job_card_id, object_key, photo_url, content_type)
SELECT '90000000-0000-4000-8000-000000000001',
       photo.job_card_id,
       photo.object_key,
       rtrim(:'minio_public_url', '/') || '/mekong-workshop/' || photo.object_key,
       'image/png'
FROM photo
ON CONFLICT (id) DO UPDATE SET
    job_card_id = EXCLUDED.job_card_id,
    object_key = EXCLUDED.object_key,
    photo_url = EXCLUDED.photo_url,
    content_type = EXCLUDED.content_type;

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

COMMIT;
