ALTER TABLE public.job_cards
    ADD COLUMN IF NOT EXISTS cancelled_reason VARCHAR(1000) NULL;

ALTER TABLE public.job_cards
    DROP CONSTRAINT IF EXISTS job_cards_status_check;

ALTER TABLE public.job_cards
    ADD CONSTRAINT job_cards_status_check
    CHECK (status IN ('INTAKE','QUOTED','CUSTOMER_APPROVED','IN_PROGRESS','QC_PENDING',
                      'QC_PASSED','PAYMENT_PENDING','COMPLETED','CLOSED','CANCELLED'));
