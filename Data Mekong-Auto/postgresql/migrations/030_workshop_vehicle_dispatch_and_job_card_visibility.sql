-- Job Card vehicle-level dispatch and workshop hand-off visibility.
ALTER TABLE public.job_cards
    ADD COLUMN IF NOT EXISTS primary_bay_id SMALLINT NULL,
    ADD COLUMN IF NOT EXISTS lead_technician_id UUID NULL,
    ADD COLUMN IF NOT EXISTS helper_technician_id UUID NULL,
    ADD COLUMN IF NOT EXISTS handed_off_at TIMESTAMP(3) WITHOUT TIME ZONE NULL,
    ADD COLUMN IF NOT EXISTS handed_off_by UUID NULL;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conrelid = 'public.job_cards'::regclass
          AND conname = 'job_cards_status_check'
          AND pg_get_constraintdef(oid) LIKE '%INSPECTING%'
    ) THEN
        ALTER TABLE public.job_cards
            DROP CONSTRAINT IF EXISTS job_cards_status_check;

        ALTER TABLE public.job_cards
            ADD CONSTRAINT job_cards_status_check
            CHECK (status IN ('DRAFT','INTAKE','QUOTED','CUSTOMER_APPROVED','IN_PROGRESS','QC_PENDING',
                              'QC_PASSED','PAYMENT_PENDING','COMPLETED','CLOSED','CANCELLED'));
    END IF;
END $$;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conrelid = 'public.job_cards'::regclass
          AND conname = 'fk_job_cards_primary_bay'
    ) THEN
        ALTER TABLE public.job_cards
            ADD CONSTRAINT fk_job_cards_primary_bay
            FOREIGN KEY (primary_bay_id) REFERENCES public.service_bays (bay_id);
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conrelid = 'public.job_cards'::regclass
          AND conname = 'fk_job_cards_lead_technician'
    ) THEN
        ALTER TABLE public.job_cards
            ADD CONSTRAINT fk_job_cards_lead_technician
            FOREIGN KEY (lead_technician_id) REFERENCES public.workshop_personnel (personnel_id);
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conrelid = 'public.job_cards'::regclass
          AND conname = 'fk_job_cards_helper_technician'
    ) THEN
        ALTER TABLE public.job_cards
            ADD CONSTRAINT fk_job_cards_helper_technician
            FOREIGN KEY (helper_technician_id) REFERENCES public.workshop_personnel (personnel_id);
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conrelid = 'public.job_cards'::regclass
          AND conname = 'fk_job_cards_handed_off_by'
    ) THEN
        ALTER TABLE public.job_cards
            ADD CONSTRAINT fk_job_cards_handed_off_by
            FOREIGN KEY (handed_off_by) REFERENCES public.workshop_personnel (personnel_id);
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conrelid = 'public.job_cards'::regclass
          AND conname = 'ck_job_cards_distinct_dispatch_technicians'
    ) THEN
        ALTER TABLE public.job_cards
            ADD CONSTRAINT ck_job_cards_distinct_dispatch_technicians
            CHECK (helper_technician_id IS NULL OR helper_technician_id <> lead_technician_id);
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS ix_job_cards_lead_technician
    ON public.job_cards (lead_technician_id);

CREATE INDEX IF NOT EXISTS ix_job_cards_helper_technician
    ON public.job_cards (helper_technician_id);

CREATE INDEX IF NOT EXISTS ix_job_cards_handed_off
    ON public.job_cards (handed_off_at, handed_off_by)
    WHERE handed_off_at IS NOT NULL;
