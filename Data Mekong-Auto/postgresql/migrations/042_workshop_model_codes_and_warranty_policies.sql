-- Migration 042: Chuẩn hóa model_code xe thật, seed đủ 8 dòng xe cho gói bảo dưỡng và chính sách bảo hành chuẩn.
-- Idempotent: có thể chạy lại nhiều lần mà không lỗi hay ghi đè dữ liệu cấu hình tùy chỉnh của warranty_policies.
BEGIN;

-- 1. Chuẩn hóa customer_vehicles.model_code về đúng dòng xe thật theo tên dòng xe (model)
UPDATE public.customer_vehicles
SET model_code = derived.canonical_model_code
FROM (
    SELECT vin,
           CASE REGEXP_REPLACE(LOWER(BTRIM(model)), '^toyota\s+', '')
               WHEN 'vios'          THEN 'VIOS'
               WHEN 'camry'         THEN 'CAMRY'
               WHEN 'fortuner'      THEN 'FORTUNER'
               WHEN 'innova cross'  THEN 'INNOVA-CROSS'
               WHEN 'innova-cross'  THEN 'INNOVA-CROSS'
               WHEN 'veloz cross'   THEN 'VELOZ-CROSS'
               WHEN 'veloz-cross'   THEN 'VELOZ-CROSS'
               WHEN 'corolla cross' THEN 'COROLLA-CROSS'
               WHEN 'corolla-cross' THEN 'COROLLA-CROSS'
               WHEN 'corolla altis' THEN 'COROLLA-ALTIS'
               WHEN 'corolla-altis' THEN 'COROLLA-ALTIS'
               WHEN 'hilux'         THEN 'HILUX'
               WHEN 'hilux revo'    THEN 'HILUX'
               WHEN 'hilux-revo'    THEN 'HILUX'
               ELSE NULL
           END AS canonical_model_code
    FROM public.customer_vehicles
) derived
WHERE public.customer_vehicles.vin = derived.vin
  AND derived.canonical_model_code IS NOT NULL
  AND public.customer_vehicles.model_code IS DISTINCT FROM derived.canonical_model_code;

-- 2. Seed bảng giá khung gói bảo dưỡng cho 5 dòng xe còn thiếu để khớp đủ 8 mã trong VehicleModelCodes
INSERT INTO public.maintenance_package_model_prices
    (maintenance_package_id, model_code, labor_cost, parts_cost, estimated_cost)
SELECT package.id, model.model_code, 0, 0, 0
FROM public.maintenance_packages package
CROSS JOIN (
    VALUES ('VIOS'), ('CAMRY'), ('FORTUNER'), ('INNOVA-CROSS'), ('VELOZ-CROSS')
) AS model(model_code)
WHERE package.code IN ('MAINT-5000', 'MAINT-10000', 'MAINT-20000', 'MAINT-40000')
ON CONFLICT (maintenance_package_id, model_code) DO NOTHING;

-- 3. Seed danh mục phụ tùng gói bảo dưỡng (SKU và retail_price đối chiếu từ mekong_parts_6000sp.sql)
WITH sku_by_model(model_code, part_role, part_number, catalog_model_code, unit_price_snapshot) AS (
    VALUES
        ('VIOS',         'ENGINE_OIL',         'PT-003960', 'VIOS',          300000.00),
        ('VIOS',         'OIL_FILTER',         'PT-002313', 'COROLLA-CROSS', 130000.00),
        ('VIOS',         'AIR_FILTER',         'PT-003193', 'COROLLA-CROSS', 120000.00),
        ('VIOS',         'TRANSMISSION_FLUID', 'PT-004040', 'VIOS',          260000.00),
        ('CAMRY',        'ENGINE_OIL',         'PT-002780', 'CAMRY',         310000.00),
        ('CAMRY',        'OIL_FILTER',         'PT-002313', 'COROLLA-CROSS', 130000.00),
        ('CAMRY',        'AIR_FILTER',         'PT-003193', 'COROLLA-CROSS', 120000.00),
        ('CAMRY',        'TRANSMISSION_FLUID', 'PT-004940', 'CAMRY',         380000.00),
        ('FORTUNER',     'ENGINE_OIL',         'PT-004010', 'FORTUNER',      260000.00),
        ('FORTUNER',     'OIL_FILTER',         'PT-004963', 'HILUX',         130000.00),
        ('FORTUNER',     'AIR_FILTER',         'PT-002083', 'HILUX',         140000.00),
        ('FORTUNER',     'TRANSMISSION_FLUID', 'PT-005850', 'FORTUNER',      870000.00),
        ('INNOVA-CROSS', 'ENGINE_OIL',         'PT-002780', 'CAMRY',         310000.00),
        ('INNOVA-CROSS', 'OIL_FILTER',         'PT-004893', 'INNOVA-CROSS',  120000.00),
        ('INNOVA-CROSS', 'AIR_FILTER',         'PT-004693', 'INNOVA-CROSS',  130000.00),
        ('INNOVA-CROSS', 'TRANSMISSION_FLUID', 'PT-004940', 'CAMRY',         380000.00),
        ('VELOZ-CROSS',  'ENGINE_OIL',         'PT-003960', 'VIOS',          300000.00),
        ('VELOZ-CROSS',  'OIL_FILTER',         'PT-004703', 'VELOZ-CROSS',   120000.00),
        ('VELOZ-CROSS',  'AIR_FILTER',         'PT-000903', 'VELOZ-CROSS',   130000.00),
        ('VELOZ-CROSS',  'TRANSMISSION_FLUID', 'PT-004040', 'VIOS',          260000.00)
),
package_part_roles(package_code, part_role) AS (
    VALUES
        ('MAINT-5000',  'ENGINE_OIL'),
        ('MAINT-5000',  'OIL_FILTER'),
        ('MAINT-10000', 'ENGINE_OIL'),
        ('MAINT-10000', 'OIL_FILTER'),
        ('MAINT-10000', 'AIR_FILTER'),
        ('MAINT-20000', 'ENGINE_OIL'),
        ('MAINT-20000', 'OIL_FILTER'),
        ('MAINT-20000', 'AIR_FILTER'),
        ('MAINT-40000', 'ENGINE_OIL'),
        ('MAINT-40000', 'OIL_FILTER'),
        ('MAINT-40000', 'AIR_FILTER'),
        ('MAINT-40000', 'TRANSMISSION_FLUID')
)
INSERT INTO public.maintenance_package_model_parts
    (maintenance_package_id, model_code, part_number, catalog_model_code,
     quantity, unit_price_snapshot, fitment_verified)
SELECT package.id, sku.model_code, sku.part_number, sku.catalog_model_code,
       1, sku.unit_price_snapshot, FALSE
FROM package_part_roles required_part
JOIN public.maintenance_packages package
  ON package.code = required_part.package_code
JOIN sku_by_model sku
  ON sku.part_role = required_part.part_role
ON CONFLICT (maintenance_package_id, model_code, part_number) DO UPDATE SET
    catalog_model_code = EXCLUDED.catalog_model_code,
    quantity = EXCLUDED.quantity,
    unit_price_snapshot = EXCLUDED.unit_price_snapshot,
    fitment_verified = EXCLUDED.fitment_verified;

-- 4. Tính lại labor_cost, parts_cost, estimated_cost cho 5 dòng xe mới
WITH model_codes(model_code) AS (
    VALUES ('VIOS'), ('CAMRY'), ('FORTUNER'), ('INNOVA-CROSS'), ('VELOZ-CROSS')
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
),
parts_totals AS (
    SELECT maintenance_package_id, model_code,
           ROUND(SUM(quantity * unit_price_snapshot), 2) AS parts_cost
    FROM public.maintenance_package_model_parts
    GROUP BY maintenance_package_id, model_code
)
INSERT INTO public.maintenance_package_model_prices
    (maintenance_package_id, model_code, labor_cost, parts_cost, estimated_cost, updated_at)
SELECT labor.maintenance_package_id,
       labor.model_code,
       labor.labor_cost,
       COALESCE(parts.parts_cost, 0),
       ROUND(labor.labor_cost + COALESCE(parts.parts_cost, 0), 2),
       NOW()
FROM labor_totals labor
LEFT JOIN parts_totals parts
  ON parts.maintenance_package_id = labor.maintenance_package_id
 AND parts.model_code = labor.model_code
ON CONFLICT (maintenance_package_id, model_code) DO UPDATE SET
    labor_cost = EXCLUDED.labor_cost,
    parts_cost = EXCLUDED.parts_cost,
    estimated_cost = EXCLUDED.estimated_cost,
    updated_at = EXCLUDED.updated_at;

-- 5. Cập nhật lại maintenance_packages.estimated_cost theo giá trung bình 8 dòng xe
UPDATE public.maintenance_packages package
SET estimated_cost = prices.average_estimated_cost
FROM (
    SELECT maintenance_package_id, ROUND(AVG(estimated_cost), 2) AS average_estimated_cost
    FROM public.maintenance_package_model_prices
    GROUP BY maintenance_package_id
) prices
WHERE package.id = prices.maintenance_package_id
  AND package.code IN ('MAINT-5000', 'MAINT-10000', 'MAINT-20000', 'MAINT-40000');

-- 6. Seed chính sách bảo hành tiêu chuẩn (36 tháng / 100.000 km) cho đủ 8 dòng xe
INSERT INTO public.warranty_policies
    (policy_code, model_code, warranty_months, warranty_km_limit, active)
VALUES
    ('WARRANTY-COROLLA-CROSS', 'COROLLA-CROSS', 36, 100000, TRUE),
    ('WARRANTY-COROLLA-ALTIS', 'COROLLA-ALTIS', 36, 100000, TRUE),
    ('WARRANTY-HILUX',         'HILUX',         36, 100000, TRUE),
    ('WARRANTY-CAMRY',         'CAMRY',         36, 100000, TRUE),
    ('WARRANTY-VIOS',          'VIOS',          36, 100000, TRUE),
    ('WARRANTY-FORTUNER',      'FORTUNER',      36, 100000, TRUE),
    ('WARRANTY-INNOVA-CROSS',  'INNOVA-CROSS',  36, 100000, TRUE),
    ('WARRANTY-VELOZ-CROSS',   'VELOZ-CROSS',   36, 100000, TRUE)
ON CONFLICT DO NOTHING;

COMMIT;
