BEGIN;

CREATE TABLE IF NOT EXISTS public.vehicle_ownership_history (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    vin VARCHAR(17) NOT NULL REFERENCES public.customer_vehicles(vin) ON DELETE RESTRICT,
    from_customer_id UUID NOT NULL,
    to_customer_id UUID NOT NULL,
    from_customer_name VARCHAR(160),
    to_customer_name VARCHAR(160),
    to_customer_phone VARCHAR(20),
    transferred_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    transferred_by VARCHAR(120) NOT NULL,
    reason VARCHAR(500),
    evidence_ref VARCHAR(160),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ix_vehicle_ownership_history_vin_transferred_at
    ON public.vehicle_ownership_history (vin, transferred_at DESC);

CREATE INDEX IF NOT EXISTS ix_vehicle_ownership_history_transferred_at
    ON public.vehicle_ownership_history (transferred_at DESC);

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint
            WHERE conrelid = 'public.vehicle_ownership_history'::regclass
              AND conname = 'ck_045_vehicle_ownership_history_distinct_owner') THEN
        ALTER TABLE public.vehicle_ownership_history
            ADD CONSTRAINT ck_045_vehicle_ownership_history_distinct_owner
            CHECK (from_customer_id <> to_customer_id);
    END IF;
END $$;

COMMIT;
