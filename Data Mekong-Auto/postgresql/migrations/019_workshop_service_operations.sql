CREATE TABLE IF NOT EXISTS public.service_operations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    operation_code VARCHAR(64) NOT NULL UNIQUE,
    name VARCHAR(128) NOT NULL,
    category VARCHAR(64) NOT NULL,
    standard_labor_hours NUMERIC(4,2) NOT NULL CHECK (standard_labor_hours >= 0),
    default_hourly_rate NUMERIC(15,2) NOT NULL CHECK (default_hourly_rate >= 0),
    model VARCHAR(64),
    active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS ix_service_operations_active_category_model
    ON public.service_operations (active, category, model);

CREATE TABLE IF NOT EXISTS public.maintenance_package_operations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    maintenance_package_id UUID NOT NULL
        REFERENCES public.maintenance_packages(id) ON DELETE CASCADE,
    operation_id UUID NOT NULL
        REFERENCES public.service_operations(id) ON DELETE RESTRICT,
    sort_order INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT uq_maintenance_package_operations_pair
        UNIQUE (maintenance_package_id, operation_id)
);

CREATE INDEX IF NOT EXISTS ix_maintenance_package_operations_package_sort
    ON public.maintenance_package_operations (maintenance_package_id, sort_order, operation_id);

ALTER TABLE public.job_tasks
    ADD COLUMN IF NOT EXISTS operation_code VARCHAR(64);

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'fk_job_tasks_service_operation_code'
          AND conrelid = 'public.job_tasks'::regclass
    ) THEN
        ALTER TABLE public.job_tasks
            ADD CONSTRAINT fk_job_tasks_service_operation_code
            FOREIGN KEY (operation_code)
            REFERENCES public.service_operations(operation_code)
            ON DELETE SET NULL;
    END IF;
END
$$;

CREATE INDEX IF NOT EXISTS ix_job_tasks_operation_code
    ON public.job_tasks (operation_code)
    WHERE operation_code IS NOT NULL;

INSERT INTO public.service_operations
    (operation_code, name, category, standard_labor_hours, default_hourly_rate, model)
VALUES
    ('OIL_CHANGE', 'Thay dầu động cơ', 'ENGINE', 0.50, 350000, NULL),
    ('OIL_FILTER_REPLACEMENT', 'Thay lọc dầu', 'ENGINE', 0.20, 350000, NULL),
    ('BRAKE_INSPECTION', 'Kiểm tra hệ thống phanh', 'BRAKE', 0.50, 350000, NULL),
    ('AIR_FILTER_REPLACEMENT', 'Thay lọc gió động cơ', 'ENGINE', 0.30, 350000, NULL),
    ('SUSPENSION_INSPECTION', 'Kiểm tra hệ thống treo', 'CHASSIS', 0.60, 350000, NULL),
    ('TRANSMISSION_FLUID_REPLACEMENT', 'Thay dầu hộp số', 'TRANSMISSION', 1.20, 400000, NULL),
    ('VIOS_AIR_CONDITIONING_INSPECTION', 'Kiểm tra hệ thống điều hòa', 'HVAC', 0.40, 350000, 'VIOS')
ON CONFLICT (operation_code) DO UPDATE SET
    name = EXCLUDED.name,
    category = EXCLUDED.category,
    standard_labor_hours = EXCLUDED.standard_labor_hours,
    default_hourly_rate = EXCLUDED.default_hourly_rate,
    model = EXCLUDED.model,
    active = TRUE;

INSERT INTO public.maintenance_package_operations
    (maintenance_package_id, operation_id, sort_order)
SELECT maintenance_package.id, service_operation.id, mapping.sort_order
FROM (VALUES
    ('MAINT-5000', 'OIL_CHANGE', 10),
    ('MAINT-5000', 'OIL_FILTER_REPLACEMENT', 20),
    ('MAINT-5000', 'BRAKE_INSPECTION', 30),
    ('MAINT-10000', 'OIL_CHANGE', 10),
    ('MAINT-10000', 'OIL_FILTER_REPLACEMENT', 20),
    ('MAINT-10000', 'BRAKE_INSPECTION', 30),
    ('MAINT-10000', 'AIR_FILTER_REPLACEMENT', 40),
    ('MAINT-10000', 'VIOS_AIR_CONDITIONING_INSPECTION', 50),
    ('MAINT-20000', 'OIL_CHANGE', 10),
    ('MAINT-20000', 'OIL_FILTER_REPLACEMENT', 20),
    ('MAINT-20000', 'BRAKE_INSPECTION', 30),
    ('MAINT-20000', 'AIR_FILTER_REPLACEMENT', 40),
    ('MAINT-20000', 'SUSPENSION_INSPECTION', 50),
    ('MAINT-40000', 'OIL_CHANGE', 10),
    ('MAINT-40000', 'OIL_FILTER_REPLACEMENT', 20),
    ('MAINT-40000', 'BRAKE_INSPECTION', 30),
    ('MAINT-40000', 'AIR_FILTER_REPLACEMENT', 40),
    ('MAINT-40000', 'SUSPENSION_INSPECTION', 50),
    ('MAINT-40000', 'TRANSMISSION_FLUID_REPLACEMENT', 60)
) AS mapping(package_code, operation_code, sort_order)
JOIN public.maintenance_packages maintenance_package
  ON maintenance_package.code = mapping.package_code
JOIN public.service_operations service_operation
  ON service_operation.operation_code = mapping.operation_code
ON CONFLICT (maintenance_package_id, operation_id) DO UPDATE SET
    sort_order = EXCLUDED.sort_order;
