-- Migration 044: Bổ sung cột tax_rate tường minh trên public.service_quotations để khớp contract Finance (WorkshopFinanceSourceReader).
-- Idempotent: có thể chạy lại nhiều lần không lỗi.
BEGIN;

ALTER TABLE public.service_quotations
    ADD COLUMN IF NOT EXISTS tax_rate NUMERIC(5,2) NOT NULL DEFAULT 0.10;

ALTER TABLE public.service_quotations
    DROP CONSTRAINT IF EXISTS ck_service_quotations_tax_rate;

ALTER TABLE public.service_quotations
    ADD CONSTRAINT ck_service_quotations_tax_rate
    CHECK (tax_rate >= 0 AND tax_rate <= 1);

UPDATE public.service_quotations
SET tax_rate = 0.00
WHERE tax_amount = 0
  AND tax_rate IS DISTINCT FROM 0.00;

COMMIT;
