ALTER TABLE public.warranty_claims
    ADD COLUMN IF NOT EXISTS status_updated_by VARCHAR(255),
    ADD COLUMN IF NOT EXISTS status_updated_at TIMESTAMP(3) WITHOUT TIME ZONE,
    ADD COLUMN IF NOT EXISTS status_reason VARCHAR(1000);
