BEGIN;

ALTER TABLE public.workshop_pre_delivery_accessory_requests
    ADD COLUMN IF NOT EXISTS schedule_change_reason TEXT NULL,
    ADD COLUMN IF NOT EXISTS parts_eta TIMESTAMPTZ NULL,
    ADD COLUMN IF NOT EXISTS shortage_items JSONB NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE public.workshop_pre_delivery_accessory_requests
    DROP CONSTRAINT IF EXISTS ck_workshop_pre_delivery_execution_status;

ALTER TABLE public.workshop_pre_delivery_accessory_requests
    ADD CONSTRAINT ck_workshop_pre_delivery_execution_status
    CHECK (execution_status IN ('NOT_STARTED', 'IN_PROGRESS', 'WAITING_PARTS', 'COMPLETED', 'CANCELLED'));

COMMIT;
