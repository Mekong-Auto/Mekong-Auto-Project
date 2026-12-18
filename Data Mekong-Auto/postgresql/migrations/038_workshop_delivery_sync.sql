BEGIN;

CREATE TABLE IF NOT EXISTS public.workshop_delivery_sync_state (
    sync_key VARCHAR(64) PRIMARY KEY,
    last_checkpoint_updated_at TIMESTAMPTZ,
    last_checkpoint_handover_id UUID,
    last_poll_at TIMESTAMPTZ,
    last_full_reconcile_at TIMESTAMPTZ,
    last_error_code VARCHAR(64),
    last_error_message VARCHAR(500),
    last_error_at TIMESTAMPTZ,
    last_run_mode VARCHAR(32),
    last_run_fetched INTEGER NOT NULL DEFAULT 0,
    last_run_synced INTEGER NOT NULL DEFAULT 0,
    last_run_updated INTEGER NOT NULL DEFAULT 0,
    last_run_skipped INTEGER NOT NULL DEFAULT 0,
    last_run_conflicts INTEGER NOT NULL DEFAULT 0,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.workshop_delivery_sync_records (
    handover_id UUID PRIMARY KEY,
    contract_id UUID NOT NULL,
    vin VARCHAR(17) NOT NULL,
    sales_customer_id UUID NOT NULL,
    identity_user_id UUID,
    handover_date TIMESTAMPTZ NOT NULL,
    handover_updated_at TIMESTAMPTZ NOT NULL,
    odometer_at_handover INTEGER NOT NULL,
    model_code VARCHAR(64),
    sync_status VARCHAR(40) NOT NULL,
    warranty_policy_code VARCHAR(64),
    warranty_end_date DATE,
    warranty_km_limit INTEGER,
    detail_reason VARCHAR(255),
    first_synced_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    last_synced_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ix_workshop_delivery_sync_records_vin
    ON public.workshop_delivery_sync_records (vin);
CREATE INDEX IF NOT EXISTS ix_workshop_delivery_sync_records_status
    ON public.workshop_delivery_sync_records (sync_status);
CREATE INDEX IF NOT EXISTS ix_workshop_delivery_sync_records_updated_at
    ON public.workshop_delivery_sync_records (handover_updated_at);

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint
            WHERE conrelid = 'public.workshop_delivery_sync_state'::regclass
              AND conname = 'ck_038_workshop_delivery_sync_state_run_counts') THEN
        ALTER TABLE public.workshop_delivery_sync_state
            ADD CONSTRAINT ck_038_workshop_delivery_sync_state_run_counts
            CHECK (last_run_fetched >= 0 AND last_run_synced >= 0 AND last_run_updated >= 0
                AND last_run_skipped >= 0 AND last_run_conflicts >= 0);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint
            WHERE conrelid = 'public.workshop_delivery_sync_state'::regclass
              AND conname = 'ck_038_workshop_delivery_sync_state_run_mode') THEN
        ALTER TABLE public.workshop_delivery_sync_state
            ADD CONSTRAINT ck_038_workshop_delivery_sync_state_run_mode
            CHECK (last_run_mode IS NULL
                OR last_run_mode IN ('INCREMENTAL', 'FULL_RECONCILE', 'SINGLE'));
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint
            WHERE conrelid = 'public.workshop_delivery_sync_records'::regclass
              AND conname = 'ck_038_workshop_delivery_sync_records_odometer') THEN
        ALTER TABLE public.workshop_delivery_sync_records
            ADD CONSTRAINT ck_038_workshop_delivery_sync_records_odometer
            CHECK (odometer_at_handover >= 0);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint
            WHERE conrelid = 'public.workshop_delivery_sync_records'::regclass
              AND conname = 'ck_038_workshop_delivery_sync_records_status') THEN
        ALTER TABLE public.workshop_delivery_sync_records
            ADD CONSTRAINT ck_038_workshop_delivery_sync_records_status
            CHECK (sync_status IN (
                'SYNCED', 'UPDATED', 'SYNCED_NO_WARRANTY_POLICY',
                'SKIPPED_MISSING_IDENTITY', 'SKIPPED_MISSING_PLATE',
                'SKIPPED_INVALID_DATA', 'CONFLICT_OWNERSHIP_DIFF'));
    END IF;
END $$;

COMMIT;
