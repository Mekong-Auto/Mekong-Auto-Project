BEGIN;

ALTER TABLE public.job_tasks
    ADD COLUMN IF NOT EXISTS source_sales_item_id UUID NULL;

CREATE INDEX IF NOT EXISTS ix_job_tasks_source_sales_item
    ON public.job_tasks (source_sales_item_id)
    WHERE source_sales_item_id IS NOT NULL;

ALTER TABLE public.job_cards
    DROP CONSTRAINT IF EXISTS job_cards_status_check;

ALTER TABLE public.job_cards
    ADD CONSTRAINT job_cards_status_check
        CHECK (status IN ('DRAFT','INTAKE','INSPECTING','QUOTED','CUSTOMER_APPROVED','IN_PROGRESS',
                          'WAITING_PARTS','QC_PENDING','QC_PASSED','PAYMENT_PENDING',
                          'INSPECTION_COMPLETED','COMPLETED','CLOSED','CANCELLED'));

COMMIT;
