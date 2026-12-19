-- Migration 048: Seed đủ quy mô Đề tài 16 (>= 300 VIN phủ 8/8 dòng xe + 1 chiến dịch triệu hồi 50 VIN).
-- Idempotent: dùng ON CONFLICT DO NOTHING, chạy lại nhiều lần không lỗi và không ghi đè dữ liệu sẵn có.
BEGIN;

-- 1. Seed đủ 300 VIN trải đều 8/8 dòng xe chuẩn (VIOS, FORTUNER, HILUX, CAMRY, INNOVA-CROSS, COROLLA-CROSS, COROLLA-ALTIS, VELOZ-CROSS)
INSERT INTO public.customer_vehicles
    (vin, license_plate, customer_id, customer_name, customer_phone,
     brand, model, variant, color, production_year,
     current_mileage, warranty_end_date, warranty_km_limit, delivered_at, model_code)
SELECT
    'RL4BZ3CDX' || LPAD(seed_number::text, 8, '0'),
    '51A-DT' || LPAD(seed_number::text, 3, '0'),
    CASE WHEN seed_number <= 150
         THEN '11111111-1111-4111-8111-111111111201'::uuid
         ELSE '11111111-1111-4111-8111-111111111202'::uuid
    END,
    CASE WHEN seed_number <= 150 THEN 'Nguyễn Văn An' ELSE 'Trần Thị Bích Ngọc' END,
    CASE WHEN seed_number <= 150 THEN '0908111222' ELSE '0919333444' END,
    'Toyota',
    CASE (seed_number - 1) % 8
        WHEN 0 THEN 'Vios'
        WHEN 1 THEN 'Fortuner'
        WHEN 2 THEN 'Hilux'
        WHEN 3 THEN 'Camry'
        WHEN 4 THEN 'Innova Cross'
        WHEN 5 THEN 'Corolla Cross'
        WHEN 6 THEN 'Corolla Altis'
        ELSE 'Veloz Cross'
    END,
    CASE (seed_number - 1) % 8
        WHEN 0 THEN '1.5G CVT'
        WHEN 1 THEN '2.4G 4x2'
        WHEN 2 THEN '2.8 Pro'
        WHEN 3 THEN '2.0Q'
        WHEN 4 THEN '2.0HEV Hybrid'
        WHEN 5 THEN '1.8HEV'
        WHEN 6 THEN '1.8V'
        ELSE '1.5 CVT Top'
    END,
    CASE (seed_number - 1) % 8
        WHEN 0 THEN 'Bạc'
        WHEN 1 THEN 'Trắng'
        WHEN 2 THEN 'Xám'
        WHEN 3 THEN 'Đen'
        WHEN 4 THEN 'Nâu'
        WHEN 5 THEN 'Đỏ'
        WHEN 6 THEN 'Trắng Ngọc Trai'
        ELSE 'Bạc Ánh Tím'
    END,
    2026::smallint,
    (5000 + ((seed_number % 40) * 1000)),
    CURRENT_DATE + INTERVAL '3 years',
    100000,
    CURRENT_DATE - ((seed_number % 180) || ' days')::interval,
    CASE (seed_number - 1) % 8
        WHEN 0 THEN 'VIOS'
        WHEN 1 THEN 'FORTUNER'
        WHEN 2 THEN 'HILUX'
        WHEN 3 THEN 'CAMRY'
        WHEN 4 THEN 'INNOVA-CROSS'
        WHEN 5 THEN 'COROLLA-CROSS'
        WHEN 6 THEN 'COROLLA-ALTIS'
        ELSE 'VELOZ-CROSS'
    END
FROM generate_series(1, 300) AS g(seed_number)
ON CONFLICT (vin) DO NOTHING;

-- 2. Seed sẵn chiến dịch triệu hồi chuẩn 50 VIN đồng bộ với Mockoon OEM (RC-2026-TAKATA-01)
INSERT INTO public.recall_campaigns
    (campaign_code, title, description, default_task_name, status,
     required_part_code, labor_hours, issued_at, remedy_type)
VALUES
    ('RC-2026-TAKATA-01',
     'Chiến dịch thay thế cụm bơm khí túi khí phía người lái',
     'Chiến dịch triệu hồi 50 VIN theo thông báo hãng xe (đồng bộ Mockoon OEM).',
     'Thay thế cụm bơm khí túi khí phía người lái (Triệu hồi RC-2026-TAKATA-01)',
     'ACTIVE',
     'AIRBAG-MODULE-01',
     1.50,
     NOW(),
     'REPLACE_ALL')
ON CONFLICT (campaign_code) DO NOTHING;

-- 3. Gắn đúng 50 VIN vào chiến dịch RC-2026-TAKATA-01:
--    49 VIN (RL4BZ3CDX00000001..049) đã có trong customer_vehicles + VIN demo Sales của Nguyễn Văn An (MR2KUAAG2N0056519).
--    Lưu ý: không chèn MR2KUAAG2N0056519 vào customer_vehicles để giữ nguyên kịch bản test Sales Delivery Sync.
INSERT INTO public.recall_campaign_vins
    (campaign_id, vin, invited, resolved, completion_status)
SELECT c.id,
       recall_vin.vin,
       FALSE,
       FALSE,
       'NOT_STARTED'
FROM public.recall_campaigns c
CROSS JOIN (
    SELECT 'RL4BZ3CDX' || LPAD(seed_number::text, 8, '0') AS vin
    FROM generate_series(1, 49) AS g(seed_number)
    UNION ALL
    SELECT 'MR2KUAAG2N0056519' AS vin
) AS recall_vin
WHERE c.campaign_code = 'RC-2026-TAKATA-01'
ON CONFLICT (campaign_id, vin) DO NOTHING;

COMMIT;
