-- Migration 046: Bổ sung phân loại claim (WARRANTY/RECALL) và số tiền quyết toán công/phụ tùng cho warranty_claims.
-- Idempotent: có thể chạy lại nhiều lần không lỗi.
BEGIN;

ALTER TABLE public.warranty_claims
    ADD COLUMN IF NOT EXISTS claim_type VARCHAR(24) NOT NULL DEFAULT 'WARRANTY',
    ADD COLUMN IF NOT EXISTS claimed_amount NUMERIC(15,2),
    ADD COLUMN IF NOT EXISTS labor_amount NUMERIC(15,2),
    ADD COLUMN IF NOT EXISTS parts_amount NUMERIC(15,2);

ALTER TABLE public.warranty_claims
    DROP CONSTRAINT IF EXISTS ck_warranty_claims_claim_type;

ALTER TABLE public.warranty_claims
    ADD CONSTRAINT ck_warranty_claims_claim_type
    CHECK (claim_type IN ('WARRANTY', 'RECALL'));

ALTER TABLE public.warranty_claims
    DROP CONSTRAINT IF EXISTS ck_warranty_claims_amounts_non_negative;

ALTER TABLE public.warranty_claims
    ADD CONSTRAINT ck_warranty_claims_amounts_non_negative
    CHECK (
        (claimed_amount IS NULL OR claimed_amount >= 0)
        AND (labor_amount IS NULL OR labor_amount >= 0)
        AND (parts_amount IS NULL OR parts_amount >= 0)
    );

CREATE INDEX IF NOT EXISTS ix_warranty_claims_job_card_id
    ON public.warranty_claims (job_card_id)
    WHERE job_card_id IS NOT NULL;

COMMIT;
