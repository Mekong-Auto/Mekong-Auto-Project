-- Workshop model operations and prices are sample data, not approved production prices.
-- Parts prices are snapshots from mekong_parts; part fitment is not verified for these estimates.
BEGIN;

UPDATE public.service_operations
SET operation_code = 'HILUX_REVO_CHASSIS_LOAD_INSPECTION',
    name = 'Kiểm tra khung gầm và điểm chịu tải Hilux',
    category = 'CHASSIS'
WHERE operation_code = 'HILUX_REVO_SUSPENSION_INSPECTION'
  AND NOT EXISTS (
      SELECT 1
      FROM public.job_tasks
      WHERE operation_code = 'HILUX_REVO_SUSPENSION_INSPECTION'
  );

INSERT INTO public.service_operations
    (operation_code, name, category, standard_labor_hours, default_hourly_rate, model)
VALUES
    ('COROLLA_CROSS_UNDERBODY_INSPECTION', 'Kiểm tra gầm xe Corolla Cross', 'CHASSIS', 0.60, 380000, 'COROLLA-CROSS'),
    ('COROLLA_CROSS_AC_SYSTEM_INSPECTION', 'Kiểm tra hệ thống điều hòa Corolla Cross', 'HVAC', 0.50, 380000, 'COROLLA-CROSS'),
    ('COROLLA_ALTIS_STEERING_INSPECTION', 'Kiểm tra hệ thống lái Corolla Altis', 'STEERING', 0.50, 350000, 'COROLLA-ALTIS'),
    ('COROLLA_ALTIS_AC_SYSTEM_INSPECTION', 'Kiểm tra hệ thống điều hòa Corolla Altis', 'HVAC', 0.40, 350000, 'COROLLA-ALTIS'),
    ('HILUX_REVO_DRIVELINE_INSPECTION', 'Kiểm tra hệ thống truyền động Hilux', 'DRIVETRAIN', 0.80, 450000, 'HILUX-REVO'),
    ('HILUX_REVO_CHASSIS_LOAD_INSPECTION', 'Kiểm tra khung gầm và điểm chịu tải Hilux', 'CHASSIS', 0.70, 450000, 'HILUX-REVO')
ON CONFLICT (operation_code) DO UPDATE SET
    name = EXCLUDED.name,
    category = EXCLUDED.category,
    standard_labor_hours = EXCLUDED.standard_labor_hours,
    default_hourly_rate = EXCLUDED.default_hourly_rate,
    model = EXCLUDED.model,
    active = TRUE;

WITH operation_mapping(package_code, operation_code, sort_order) AS (
    VALUES
        ('MAINT-10000', 'COROLLA_CROSS_AC_SYSTEM_INSPECTION', 60),
        ('MAINT-10000', 'COROLLA_ALTIS_AC_SYSTEM_INSPECTION', 60),
        ('MAINT-10000', 'HILUX_REVO_DRIVELINE_INSPECTION', 60),
        ('MAINT-20000', 'COROLLA_CROSS_UNDERBODY_INSPECTION', 60),
        ('MAINT-20000', 'COROLLA_ALTIS_STEERING_INSPECTION', 60),
        ('MAINT-20000', 'HILUX_REVO_CHASSIS_LOAD_INSPECTION', 60),
        ('MAINT-40000', 'COROLLA_CROSS_AC_SYSTEM_INSPECTION', 70),
        ('MAINT-40000', 'COROLLA_CROSS_UNDERBODY_INSPECTION', 80),
        ('MAINT-40000', 'COROLLA_ALTIS_AC_SYSTEM_INSPECTION', 70),
        ('MAINT-40000', 'COROLLA_ALTIS_STEERING_INSPECTION', 80),
        ('MAINT-40000', 'HILUX_REVO_DRIVELINE_INSPECTION', 70),
        ('MAINT-40000', 'HILUX_REVO_CHASSIS_LOAD_INSPECTION', 80)
)
INSERT INTO public.maintenance_package_operations
    (maintenance_package_id, operation_id, sort_order)
SELECT package.id, operation.id, mapping.sort_order
FROM operation_mapping mapping
JOIN public.maintenance_packages package
  ON package.code = mapping.package_code
JOIN public.service_operations operation
  ON operation.operation_code = mapping.operation_code
ON CONFLICT (maintenance_package_id, operation_id) DO UPDATE SET
    sort_order = EXCLUDED.sort_order;

CREATE TABLE IF NOT EXISTS public.maintenance_package_model_prices (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    maintenance_package_id UUID NOT NULL
        REFERENCES public.maintenance_packages(id) ON DELETE CASCADE,
    model_code VARCHAR(64) NOT NULL,
    labor_cost NUMERIC(15,2) NOT NULL CHECK (labor_cost >= 0),
    parts_cost NUMERIC(15,2) NOT NULL CHECK (parts_cost >= 0),
    estimated_cost NUMERIC(15,2) NOT NULL CHECK (estimated_cost = labor_cost + parts_cost),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_maintenance_package_model_price
        UNIQUE (maintenance_package_id, model_code)
);

CREATE TABLE IF NOT EXISTS public.maintenance_package_model_parts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    maintenance_package_id UUID NOT NULL,
    model_code VARCHAR(64) NOT NULL,
    part_number VARCHAR(64) NOT NULL,
    catalog_model_code VARCHAR(64) NOT NULL,
    quantity INTEGER NOT NULL CHECK (quantity > 0),
    unit_price_snapshot NUMERIC(15,2) NOT NULL CHECK (unit_price_snapshot >= 0),
    fitment_verified BOOLEAN NOT NULL DEFAULT FALSE,
    CONSTRAINT uq_maintenance_package_model_part
        UNIQUE (maintenance_package_id, model_code, part_number),
    CONSTRAINT fk_maintenance_package_model_part_price
        FOREIGN KEY (maintenance_package_id, model_code)
        REFERENCES public.maintenance_package_model_prices(maintenance_package_id, model_code)
        ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS ix_maintenance_package_model_prices_model
    ON public.maintenance_package_model_prices (model_code, maintenance_package_id);

INSERT INTO public.maintenance_package_model_prices
    (maintenance_package_id, model_code, labor_cost, parts_cost, estimated_cost)
SELECT package.id, model.model_code, 0, 0, 0
FROM public.maintenance_packages package
CROSS JOIN (VALUES ('COROLLA-CROSS'), ('COROLLA-ALTIS'), ('HILUX-REVO')) AS model(model_code)
WHERE package.code IN ('MAINT-5000', 'MAINT-10000', 'MAINT-20000', 'MAINT-40000')
ON CONFLICT (maintenance_package_id, model_code) DO NOTHING;

WITH sku_by_model(model_code, part_role, part_number, catalog_model_code, unit_price_snapshot) AS (
    VALUES
        ('COROLLA-CROSS', 'ENGINE_OIL', 'PT-002780', 'CAMRY', 310000.00),
        ('COROLLA-CROSS', 'OIL_FILTER', 'PT-002313', 'COROLLA-CROSS', 130000.00),
        ('COROLLA-CROSS', 'AIR_FILTER', 'PT-003193', 'COROLLA-CROSS', 120000.00),
        ('COROLLA-CROSS', 'TRANSMISSION_FLUID', 'PT-004940', 'CAMRY', 380000.00),
        ('COROLLA-ALTIS', 'ENGINE_OIL', 'PT-002780', 'CAMRY', 310000.00),
        ('COROLLA-ALTIS', 'OIL_FILTER', 'PT-002313', 'COROLLA-CROSS', 130000.00),
        ('COROLLA-ALTIS', 'AIR_FILTER', 'PT-003193', 'COROLLA-CROSS', 120000.00),
        ('COROLLA-ALTIS', 'TRANSMISSION_FLUID', 'PT-004940', 'CAMRY', 380000.00),
        ('HILUX-REVO', 'ENGINE_OIL', 'PT-004010', 'FORTUNER', 260000.00),
        ('HILUX-REVO', 'OIL_FILTER', 'PT-004963', 'HILUX-REVO', 130000.00),
        ('HILUX-REVO', 'AIR_FILTER', 'PT-002083', 'HILUX-REVO', 140000.00),
        ('HILUX-REVO', 'TRANSMISSION_FLUID', 'PT-005850', 'FORTUNER', 870000.00)
),
package_part_roles(package_code, part_role) AS (
    VALUES
        ('MAINT-5000', 'ENGINE_OIL'),
        ('MAINT-5000', 'OIL_FILTER'),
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

WITH model_codes(model_code) AS (
    VALUES ('COROLLA-CROSS'), ('COROLLA-ALTIS'), ('HILUX-REVO')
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

UPDATE public.maintenance_packages package
SET estimated_cost = prices.average_estimated_cost
FROM (
    SELECT maintenance_package_id, ROUND(AVG(estimated_cost), 2) AS average_estimated_cost
    FROM public.maintenance_package_model_prices
    GROUP BY maintenance_package_id
) prices
WHERE package.id = prices.maintenance_package_id
  AND package.code IN ('MAINT-5000', 'MAINT-10000', 'MAINT-20000', 'MAINT-40000');

COMMIT;
