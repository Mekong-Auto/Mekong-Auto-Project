ALTER TABLE public.job_cards
    ADD COLUMN IF NOT EXISTS billing_mode VARCHAR(24) NOT NULL DEFAULT 'CUSTOMER_PAY',
    ADD COLUMN IF NOT EXISTS recall_campaign_id UUID,
    ADD COLUMN IF NOT EXISTS recall_campaign_vin_id UUID,
    ADD COLUMN IF NOT EXISTS warranty_claim_id BIGINT;

ALTER TABLE public.job_tasks
    ADD COLUMN IF NOT EXISTS billing_party VARCHAR(16) NOT NULL DEFAULT 'CUSTOMER';

ALTER TABLE public.warranty_claims
    ADD COLUMN IF NOT EXISTS job_card_id UUID;

ALTER TABLE public.recall_campaign_vins
    ADD COLUMN IF NOT EXISTS completed_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS job_card_number VARCHAR(32);

UPDATE public.job_cards
SET billing_mode = CASE
    WHEN upper(service_type) IN ('WARRANTY', 'WARRANTY_CLAIM') THEN 'WARRANTY_ONLY'
    WHEN upper(service_type) IN ('RECALL', 'RECALL_SERVICE') THEN 'RECALL_ONLY'
    ELSE billing_mode
END
WHERE billing_mode = 'CUSTOMER_PAY'
  AND upper(service_type) IN ('WARRANTY', 'WARRANTY_CLAIM', 'RECALL', 'RECALL_SERVICE');

UPDATE public.job_tasks task
SET billing_party = CASE
        WHEN task.task_type = 'RECALL' THEN 'RECALL'
        WHEN card.billing_mode = 'WARRANTY_ONLY' THEN 'WARRANTY'
        ELSE task.billing_party
    END,
    hourly_rate = CASE
        WHEN task.task_type = 'RECALL' OR card.billing_mode = 'WARRANTY_ONLY' THEN 0
        ELSE task.hourly_rate
    END,
    approval_status = CASE
        WHEN task.task_type = 'RECALL' OR card.billing_mode = 'WARRANTY_ONLY' THEN 'NOT_REQUIRED'
        ELSE task.approval_status
    END
FROM public.job_cards card
WHERE task.job_card_id = card.job_card_id
  AND (
      (task.task_type = 'RECALL'
          AND (task.billing_party IS DISTINCT FROM 'RECALL'
              OR task.hourly_rate IS DISTINCT FROM 0
              OR task.approval_status IS DISTINCT FROM 'NOT_REQUIRED'))
      OR (card.billing_mode = 'WARRANTY_ONLY'
          AND (task.billing_party IS DISTINCT FROM 'WARRANTY'
              OR task.hourly_rate IS DISTINCT FROM 0
              OR task.approval_status IS DISTINCT FROM 'NOT_REQUIRED'))
  );

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'ck_job_cards_billing_mode'
          AND conrelid = 'public.job_cards'::regclass
    ) THEN
        ALTER TABLE public.job_cards
            ADD CONSTRAINT ck_job_cards_billing_mode
            CHECK (billing_mode IN ('CUSTOMER_PAY', 'WARRANTY_ONLY', 'RECALL_ONLY', 'MIXED'));
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'ck_job_tasks_billing_party'
          AND conrelid = 'public.job_tasks'::regclass
    ) THEN
        ALTER TABLE public.job_tasks
            ADD CONSTRAINT ck_job_tasks_billing_party
            CHECK (billing_party IN ('CUSTOMER', 'WARRANTY', 'RECALL'));
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'ck_job_cards_recall_link_pair'
          AND conrelid = 'public.job_cards'::regclass
    ) THEN
        ALTER TABLE public.job_cards
            ADD CONSTRAINT ck_job_cards_recall_link_pair
            CHECK ((recall_campaign_id IS NULL) = (recall_campaign_vin_id IS NULL));
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'fk_job_cards_recall_campaign'
          AND conrelid = 'public.job_cards'::regclass
    ) THEN
        ALTER TABLE public.job_cards
            ADD CONSTRAINT fk_job_cards_recall_campaign
            FOREIGN KEY (recall_campaign_id) REFERENCES public.recall_campaigns(id);
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'fk_job_cards_recall_campaign_vin'
          AND conrelid = 'public.job_cards'::regclass
    ) THEN
        ALTER TABLE public.job_cards
            ADD CONSTRAINT fk_job_cards_recall_campaign_vin
            FOREIGN KEY (recall_campaign_vin_id) REFERENCES public.recall_campaign_vins(id);
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'fk_job_cards_warranty_claim'
          AND conrelid = 'public.job_cards'::regclass
    ) THEN
        ALTER TABLE public.job_cards
            ADD CONSTRAINT fk_job_cards_warranty_claim
            FOREIGN KEY (warranty_claim_id) REFERENCES public.warranty_claims(id);
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'fk_warranty_claims_job_card'
          AND conrelid = 'public.warranty_claims'::regclass
    ) THEN
        ALTER TABLE public.warranty_claims
            ADD CONSTRAINT fk_warranty_claims_job_card
            FOREIGN KEY (job_card_id) REFERENCES public.job_cards(job_card_id);
    END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS ux_job_cards_open_warranty_claim
    ON public.job_cards (warranty_claim_id)
    WHERE warranty_claim_id IS NOT NULL
      AND status NOT IN ('COMPLETED', 'CLOSED', 'CANCELLED');

CREATE UNIQUE INDEX IF NOT EXISTS ux_warranty_claims_job_card
    ON public.warranty_claims (job_card_id)
    WHERE job_card_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS ix_job_cards_recall_campaign_vin
    ON public.job_cards (recall_campaign_vin_id)
    WHERE recall_campaign_vin_id IS NOT NULL;
