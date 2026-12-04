BEGIN;

ALTER TABLE public.leads
    ADD COLUMN IF NOT EXISTS customer_converted_at TIMESTAMPTZ NULL,
    ADD COLUMN IF NOT EXISTS customer_converted_by UUID NULL;

COMMIT;
