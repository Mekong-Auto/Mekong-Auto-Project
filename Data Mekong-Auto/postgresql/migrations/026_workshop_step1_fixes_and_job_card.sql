BEGIN;

ALTER TABLE public.receptions
    DROP CONSTRAINT IF EXISTS receptions_appointment_id_key;

DROP INDEX IF EXISTS public.ux_receptions_appointment_active;

CREATE UNIQUE INDEX IF NOT EXISTS ux_receptions_appointment_active
    ON public.receptions (appointment_id)
    WHERE appointment_id IS NOT NULL AND status <> 'CANCELLED';

UPDATE public.customer_vehicles
SET model_code = CASE UPPER(REPLACE(BTRIM(model_code), '_', '-'))
    WHEN 'HILUX-REVO' THEN 'HILUX'
    WHEN 'COROLLA-CROSS' THEN 'COROLLA-CROSS'
    ELSE model_code
END
WHERE model_code IS NOT NULL
  AND UPPER(REPLACE(BTRIM(model_code), '_', '-')) IN ('HILUX-REVO', 'COROLLA-CROSS')
  AND model_code IS DISTINCT FROM CASE UPPER(REPLACE(BTRIM(model_code), '_', '-'))
      WHEN 'HILUX-REVO' THEN 'HILUX'
      ELSE 'COROLLA-CROSS'
  END;

UPDATE public.service_operations
SET model = CASE UPPER(REPLACE(BTRIM(model), '_', '-'))
    WHEN 'HILUX-REVO' THEN 'HILUX'
    WHEN 'COROLLA-CROSS' THEN 'COROLLA-CROSS'
    ELSE model
END
WHERE model IS NOT NULL
  AND UPPER(REPLACE(BTRIM(model), '_', '-')) IN ('HILUX-REVO', 'COROLLA-CROSS')
  AND model IS DISTINCT FROM CASE UPPER(REPLACE(BTRIM(model), '_', '-'))
      WHEN 'HILUX-REVO' THEN 'HILUX'
      ELSE 'COROLLA-CROSS'
  END;

INSERT INTO public.maintenance_package_model_prices
    (maintenance_package_id, model_code, labor_cost, parts_cost, estimated_cost, updated_at)
SELECT old_price.maintenance_package_id,
       CASE
           WHEN UPPER(REPLACE(BTRIM(old_price.model_code), '_', '-')) = 'HILUX-REVO' THEN 'HILUX'
           ELSE 'COROLLA-CROSS'
       END,
       old_price.labor_cost,
       old_price.parts_cost,
       old_price.estimated_cost,
       old_price.updated_at
FROM public.maintenance_package_model_prices old_price
WHERE UPPER(BTRIM(old_price.model_code)) IN ('HILUX-REVO', 'COROLLA_CROSS')
ON CONFLICT (maintenance_package_id, model_code) DO NOTHING;

INSERT INTO public.maintenance_package_model_parts
    (maintenance_package_id, model_code, part_number, catalog_model_code,
     quantity, unit_price_snapshot, fitment_verified)
SELECT old_part.maintenance_package_id,
       CASE
           WHEN UPPER(REPLACE(BTRIM(old_part.model_code), '_', '-')) = 'HILUX-REVO' THEN 'HILUX'
           ELSE 'COROLLA-CROSS'
       END,
       old_part.part_number,
       CASE
           WHEN UPPER(REPLACE(BTRIM(old_part.catalog_model_code), '_', '-')) = 'HILUX-REVO' THEN 'HILUX'
           WHEN UPPER(REPLACE(BTRIM(old_part.catalog_model_code), '_', '-')) = 'COROLLA-CROSS'
               THEN 'COROLLA-CROSS'
           ELSE old_part.catalog_model_code
       END,
       old_part.quantity,
       old_part.unit_price_snapshot,
       old_part.fitment_verified
FROM public.maintenance_package_model_parts old_part
WHERE UPPER(BTRIM(old_part.model_code)) IN ('HILUX-REVO', 'COROLLA_CROSS')
ON CONFLICT (maintenance_package_id, model_code, part_number) DO NOTHING;

DELETE FROM public.maintenance_package_model_parts
WHERE UPPER(BTRIM(model_code)) IN ('HILUX-REVO', 'COROLLA_CROSS');

DELETE FROM public.maintenance_package_model_prices
WHERE UPPER(BTRIM(model_code)) IN ('HILUX-REVO', 'COROLLA_CROSS');

UPDATE public.maintenance_packages package
SET estimated_cost = prices.average_estimated_cost
FROM (
    SELECT maintenance_package_id, ROUND(AVG(estimated_cost), 2) AS average_estimated_cost
    FROM public.maintenance_package_model_prices
    GROUP BY maintenance_package_id
) prices
WHERE package.id = prices.maintenance_package_id
  AND package.code IN ('MAINT-5000', 'MAINT-10000', 'MAINT-20000', 'MAINT-40000');

UPDATE public.maintenance_package_model_parts
SET catalog_model_code = CASE UPPER(REPLACE(BTRIM(catalog_model_code), '_', '-'))
    WHEN 'HILUX-REVO' THEN 'HILUX'
    ELSE 'COROLLA-CROSS'
END
WHERE catalog_model_code IS NOT NULL
  AND UPPER(REPLACE(BTRIM(catalog_model_code), '_', '-')) IN ('HILUX-REVO', 'COROLLA-CROSS')
  AND catalog_model_code IS DISTINCT FROM CASE
      WHEN UPPER(REPLACE(BTRIM(catalog_model_code), '_', '-')) = 'HILUX-REVO' THEN 'HILUX'
      ELSE 'COROLLA-CROSS'
  END;

ALTER TABLE public.job_cards
    ADD COLUMN IF NOT EXISTS reception_id UUID NULL,
    ADD COLUMN IF NOT EXISTS vehicle_variant_id BIGINT NULL;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'fk_job_cards_reception'
          AND conrelid = 'public.job_cards'::regclass
    ) THEN
        ALTER TABLE public.job_cards
            ADD CONSTRAINT fk_job_cards_reception
            FOREIGN KEY (reception_id)
            REFERENCES public.receptions(id) ON DELETE RESTRICT;
    END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS ux_job_cards_open_reception
    ON public.job_cards (reception_id)
    WHERE reception_id IS NOT NULL
      AND status NOT IN ('COMPLETED', 'CLOSED', 'CANCELLED');

CREATE UNIQUE INDEX IF NOT EXISTS ux_job_cards_open_vin
    ON public.job_cards (vin)
    WHERE status NOT IN ('COMPLETED', 'CLOSED', 'CANCELLED');

ALTER TABLE public.job_tasks
    DROP CONSTRAINT IF EXISTS job_tasks_status_check;

ALTER TABLE public.job_tasks
    ADD CONSTRAINT job_tasks_status_check
    CHECK (status IN ('PENDING', 'DISPATCHED', 'IN_PROGRESS', 'PAUSED', 'FINISHED', 'CANCELLED'));

ALTER TABLE public.job_tasks
    ADD COLUMN IF NOT EXISTS task_type VARCHAR(30) NOT NULL DEFAULT 'REPAIR',
    ADD COLUMN IF NOT EXISTS approval_status VARCHAR(30) NOT NULL DEFAULT 'NOT_REQUIRED',
    ADD COLUMN IF NOT EXISTS source_type VARCHAR(30) NOT NULL DEFAULT 'RECEPTION_REQUEST',
    ADD COLUMN IF NOT EXISTS source_request_item_id UUID NULL,
    ADD COLUMN IF NOT EXISTS notes TEXT NULL,
    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

ALTER TABLE public.job_tasks
    DROP CONSTRAINT IF EXISTS ck_job_tasks_task_type,
    DROP CONSTRAINT IF EXISTS ck_job_tasks_approval_status;

ALTER TABLE public.job_tasks
    ADD CONSTRAINT ck_job_tasks_task_type
        CHECK (task_type IN ('MAINTENANCE', 'REPAIR', 'DIAGNOSIS', 'RECALL')),
    ADD CONSTRAINT ck_job_tasks_approval_status
        CHECK (approval_status IN ('NOT_REQUIRED', 'PENDING_APPROVAL', 'APPROVED', 'REJECTED'));

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conrelid = 'public.job_tasks'::regclass
          AND conname = 'ck_job_tasks_source_type'
          AND pg_get_constraintdef(oid) LIKE '%INSPECTION_PACKAGE%'
    ) THEN
        ALTER TABLE public.job_tasks
            DROP CONSTRAINT IF EXISTS ck_job_tasks_source_type;

        ALTER TABLE public.job_tasks
            ADD CONSTRAINT ck_job_tasks_source_type
                CHECK (source_type IN ('RECEPTION_REQUEST', 'DIAGNOSIS_FINDING', 'ADVISOR_ADDED'));
    END IF;
END $$;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'fk_job_tasks_source_request_item'
          AND conrelid = 'public.job_tasks'::regclass
    ) THEN
        ALTER TABLE public.job_tasks
            ADD CONSTRAINT fk_job_tasks_source_request_item
            FOREIGN KEY (source_request_item_id)
            REFERENCES public.service_request_items(id) ON DELETE SET NULL;
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS ix_job_tasks_source_request_item
    ON public.job_tasks (source_request_item_id)
    WHERE source_request_item_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.job_card_change_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    job_card_id UUID NOT NULL
        REFERENCES public.job_cards(job_card_id) ON DELETE CASCADE,
    job_task_id UUID NULL
        REFERENCES public.job_tasks(task_id) ON DELETE SET NULL,
    action_type VARCHAR(32) NOT NULL,
    field_name VARCHAR(64),
    old_value TEXT,
    new_value TEXT,
    reason TEXT,
    changed_by VARCHAR(128) NOT NULL,
    changed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS ix_job_card_change_logs_card_changed
    ON public.job_card_change_logs (job_card_id, changed_at, id);

COMMIT;
