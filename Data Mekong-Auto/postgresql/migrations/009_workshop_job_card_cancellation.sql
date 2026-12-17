ALTER TABLE public.job_cards
    ADD COLUMN IF NOT EXISTS cancelled_reason VARCHAR(1000) NULL;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'job_cards'
          AND column_name IN ('primary_bay_id', 'resolution')
    ) THEN
        ALTER TABLE public.job_cards
            DROP CONSTRAINT IF EXISTS job_cards_status_check;

        ALTER TABLE public.job_cards
            ADD CONSTRAINT job_cards_status_check
            CHECK (status IN ('INTAKE','QUOTED','CUSTOMER_APPROVED','IN_PROGRESS','QC_PENDING',
                              'QC_PASSED','PAYMENT_PENDING','COMPLETED','CLOSED','CANCELLED'));
    END IF;
END $$;
