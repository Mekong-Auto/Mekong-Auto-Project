BEGIN;

ALTER TABLE public.sales_quotations ADD COLUMN IF NOT EXISTS revision_note VARCHAR(500);

ALTER TABLE public.sales_contracts ADD COLUMN IF NOT EXISTS print_supplement JSONB
    CHECK (jsonb_typeof(print_supplement) = 'object');

COMMIT;
