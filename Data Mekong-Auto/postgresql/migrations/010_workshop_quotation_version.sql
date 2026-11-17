ALTER TABLE public.service_quotations
    ADD COLUMN IF NOT EXISTS quotation_version INTEGER NOT NULL DEFAULT 1;

ALTER TABLE public.service_quotations
    DROP CONSTRAINT IF EXISTS service_quotations_quotation_version_check;

ALTER TABLE public.service_quotations
    ADD CONSTRAINT service_quotations_quotation_version_check
    CHECK (quotation_version > 0);
