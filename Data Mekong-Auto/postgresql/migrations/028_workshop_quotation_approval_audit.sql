ALTER TABLE public.service_quotations
    ADD COLUMN IF NOT EXISTS approved_by UUID,
    ADD COLUMN IF NOT EXISTS approval_channel VARCHAR(16),
    ADD COLUMN IF NOT EXISTS approved_at TIMESTAMP(3);
