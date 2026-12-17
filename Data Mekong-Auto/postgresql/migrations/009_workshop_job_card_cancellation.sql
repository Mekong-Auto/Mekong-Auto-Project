ALTER TABLE public.job_cards
    ADD COLUMN IF NOT EXISTS cancelled_reason VARCHAR(1000) NULL;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conrelid = 'public.job_cards'::regclass
          AND conname = 'job_cards_status_check'
          AND (
              pg_get_constraintdef(oid) LIKE '%DRAFT%'
              OR pg_get_constraintdef(oid) LIKE '%INSPECTING%'
          )
    ) THEN
        ALTER TABLE public.job_cards
            DROP CONSTRAINT IF EXISTS job_cards_status_check;

        ALTER TABLE public.job_cards
            ADD CONSTRAINT job_cards_status_check
            CHECK (status IN ('INTAKE','QUOTED','CUSTOMER_APPROVED','IN_PROGRESS','QC_PENDING',
                              'QC_PASSED','PAYMENT_PENDING','COMPLETED','CLOSED','CANCELLED'));
    END IF;
END $$;
