-- Migration 049:
-- 1. Bổ sung thao tác đặc thù trong service_operations cho 4 dòng xe còn lại (CAMRY, FORTUNER, INNOVA-CROSS, VELOZ-CROSS)
--    và gắn vào các gói bảo dưỡng MAINT-10000 / MAINT-20000 / MAINT-40000 để đủ 8/8 dòng xe.
-- 2. Tách xung đột UUID 11111111-1111-4111-8111-111111111112 (thuộc tài khoản warranty trong 01_identity.sql):
--    chuyển tech.staff02 sang UUID sạch 11111111-1111-4111-8111-111111111113.
-- Idempotent: có thể chạy lại nhiều lần không lỗi.
BEGIN;

-- =============================================================================
-- 1. Bổ sung thao tác đặc thù cho 4 dòng xe còn lại (CAMRY, FORTUNER, INNOVA-CROSS, VELOZ-CROSS)
-- =============================================================================
INSERT INTO public.service_operations
    (operation_code, name, category, standard_labor_hours, default_hourly_rate, model, active)
VALUES
    ('CAMRY_HYBRID_BATTERY_COOLING_INSPECTION',
     'Kiểm tra hệ thống làm mát pin Hybrid Camry', 'ELECTRICAL', 0.50, 420000.00, 'CAMRY', TRUE),
    ('CAMRY_STEERING_ALIGNMENT_INSPECTION',
     'Kiểm tra hệ thống lái và cân chỉnh Camry', 'STEERING', 0.60, 420000.00, 'CAMRY', TRUE),
    ('FORTUNER_DRIVETRAIN_4WD_INSPECTION',
     'Kiểm tra hệ thống truyền động và cầu xe Fortuner', 'DRIVETRAIN', 0.80, 450000.00, 'FORTUNER', TRUE),
    ('FORTUNER_CHASSIS_FRAME_INSPECTION',
     'Kiểm tra khung gầm rời và hệ thống treo Fortuner', 'CHASSIS', 0.70, 450000.00, 'FORTUNER', TRUE),
    ('INNOVA_CROSS_HYBRID_SYSTEM_INSPECTION',
     'Kiểm tra hệ thống Hybrid và điều hòa Innova Cross', 'HVAC', 0.50, 380000.00, 'INNOVA-CROSS', TRUE),
    ('INNOVA_CROSS_UNDERBODY_INSPECTION',
     'Kiểm tra gầm xe và hệ thống treo Innova Cross', 'CHASSIS', 0.60, 380000.00, 'INNOVA-CROSS', TRUE),
    ('VELOZ_CROSS_AC_SYSTEM_INSPECTION',
     'Kiểm tra hệ thống điều hòa 2 dàn lạnh Veloz Cross', 'HVAC', 0.40, 350000.00, 'VELOZ-CROSS', TRUE),
    ('VELOZ_CROSS_CVT_STEERING_INSPECTION',
     'Kiểm tra hộp số CVT và hệ thống lái Veloz Cross', 'TRANSMISSION', 0.50, 350000.00, 'VELOZ-CROSS', TRUE)
ON CONFLICT (operation_code) DO NOTHING;

WITH operation_mapping(package_code, operation_code, sort_order) AS (
    VALUES
        ('MAINT-10000', 'CAMRY_HYBRID_BATTERY_COOLING_INSPECTION', 60),
        ('MAINT-10000', 'FORTUNER_DRIVETRAIN_4WD_INSPECTION', 60),
        ('MAINT-10000', 'INNOVA_CROSS_HYBRID_SYSTEM_INSPECTION', 60),
        ('MAINT-10000', 'VELOZ_CROSS_AC_SYSTEM_INSPECTION', 60),
        ('MAINT-20000', 'CAMRY_STEERING_ALIGNMENT_INSPECTION', 60),
        ('MAINT-20000', 'FORTUNER_CHASSIS_FRAME_INSPECTION', 60),
        ('MAINT-20000', 'INNOVA_CROSS_UNDERBODY_INSPECTION', 60),
        ('MAINT-20000', 'VELOZ_CROSS_CVT_STEERING_INSPECTION', 60),
        ('MAINT-40000', 'CAMRY_HYBRID_BATTERY_COOLING_INSPECTION', 70),
        ('MAINT-40000', 'CAMRY_STEERING_ALIGNMENT_INSPECTION', 80),
        ('MAINT-40000', 'FORTUNER_DRIVETRAIN_4WD_INSPECTION', 70),
        ('MAINT-40000', 'FORTUNER_CHASSIS_FRAME_INSPECTION', 80),
        ('MAINT-40000', 'INNOVA_CROSS_HYBRID_SYSTEM_INSPECTION', 70),
        ('MAINT-40000', 'INNOVA_CROSS_UNDERBODY_INSPECTION', 80),
        ('MAINT-40000', 'VELOZ_CROSS_AC_SYSTEM_INSPECTION', 70),
        ('MAINT-40000', 'VELOZ_CROSS_CVT_STEERING_INSPECTION', 80)
)
INSERT INTO public.maintenance_package_operations
    (maintenance_package_id, operation_id, sort_order)
SELECT package.id, operation.id, mapping.sort_order
FROM operation_mapping mapping
JOIN public.maintenance_packages package
  ON package.code = mapping.package_code
JOIN public.service_operations operation
  ON operation.operation_code = mapping.operation_code
ON CONFLICT (maintenance_package_id, operation_id) DO NOTHING;

-- Cập nhật lại bảng giá khung theo dòng xe (labor_cost & estimated_cost) cho 4 dòng xe vừa thêm thao tác
WITH model_codes(model_code) AS (
    VALUES ('CAMRY'), ('FORTUNER'), ('INNOVA-CROSS'), ('VELOZ-CROSS')
),
labor_totals AS (
    SELECT package.id AS maintenance_package_id,
           model.model_code,
           ROUND(COALESCE(SUM(operation.standard_labor_hours * operation.default_hourly_rate), 0), 2)
               AS labor_cost
    FROM public.maintenance_packages package
    CROSS JOIN model_codes model
    LEFT JOIN public.maintenance_package_operations link
      ON link.maintenance_package_id = package.id
    LEFT JOIN public.service_operations operation
      ON operation.id = link.operation_id
     AND operation.active = TRUE
     AND (operation.model IS NULL OR UPPER(operation.model) = model.model_code)
    WHERE package.code IN ('MAINT-5000', 'MAINT-10000', 'MAINT-20000', 'MAINT-40000')
    GROUP BY package.id, model.model_code
)
UPDATE public.maintenance_package_model_prices price
SET labor_cost = labor.labor_cost,
    estimated_cost = ROUND(labor.labor_cost + price.parts_cost, 2),
    updated_at = NOW()
FROM labor_totals labor
WHERE price.maintenance_package_id = labor.maintenance_package_id
  AND price.model_code = labor.model_code
  AND (price.labor_cost IS DISTINCT FROM labor.labor_cost
       OR price.estimated_cost IS DISTINCT FROM ROUND(labor.labor_cost + price.parts_cost, 2));

UPDATE public.maintenance_packages package
SET estimated_cost = prices.average_estimated_cost
FROM (
    SELECT maintenance_package_id, ROUND(AVG(estimated_cost), 2) AS average_estimated_cost
    FROM public.maintenance_package_model_prices
    GROUP BY maintenance_package_id
) prices
WHERE package.id = prices.maintenance_package_id
  AND package.code IN ('MAINT-5000', 'MAINT-10000', 'MAINT-20000', 'MAINT-40000');

-- =============================================================================
-- 2. Đồng bộ UUID của tech.staff02 sang 11111111-1111-4111-8111-111111111113
--    (giải phóng 11111111-1111-4111-8111-111111111112 cho tài khoản warranty của 01_identity.sql)
-- =============================================================================
UPDATE public.workshop_personnel
SET login_username = NULL
WHERE personnel_id = '11111111-1111-4111-8111-111111111112'::uuid
  AND login_username = 'tech.staff02';

INSERT INTO public.workshop_personnel
    (personnel_id, full_name, role_code, phone, login_username)
VALUES
    ('11111111-1111-4111-8111-111111111113'::uuid,
     'Kỹ thuật viên B demo',
     'TECHNICIAN',
     '0900000004',
     'tech.staff02')
ON CONFLICT (personnel_id) DO NOTHING;

UPDATE public.job_tasks
SET technician_id = '11111111-1111-4111-8111-111111111113'::uuid
WHERE technician_id = '11111111-1111-4111-8111-111111111112'::uuid;

UPDATE public.job_cards
SET lead_technician_id = '11111111-1111-4111-8111-111111111113'::uuid
WHERE lead_technician_id = '11111111-1111-4111-8111-111111111112'::uuid;

UPDATE public.job_cards
SET helper_technician_id = '11111111-1111-4111-8111-111111111113'::uuid
WHERE helper_technician_id = '11111111-1111-4111-8111-111111111112'::uuid;

DELETE FROM public.workshop_personnel wp
WHERE wp.personnel_id = '11111111-1111-4111-8111-111111111112'::uuid
  AND wp.role_code = 'TECHNICIAN'
  AND NOT EXISTS (
      SELECT 1 FROM public.job_cards jc
      WHERE jc.service_advisor_id = wp.personnel_id
         OR jc.foreman_id = wp.personnel_id
         OR jc.handed_off_by = wp.personnel_id
         OR jc.lead_technician_id = wp.personnel_id
         OR jc.helper_technician_id = wp.personnel_id
  )
  AND NOT EXISTS (
      SELECT 1 FROM public.job_tasks jt
      WHERE jt.technician_id = wp.personnel_id
  );

COMMIT;
