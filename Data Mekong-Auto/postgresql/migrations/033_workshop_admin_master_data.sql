ALTER TABLE public.workshop_personnel
    ADD COLUMN IF NOT EXISTS skill_tags JSONB NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE public.inspection_packages
    ADD COLUMN IF NOT EXISTS included_system_codes JSONB NOT NULL DEFAULT '[]'::jsonb;

CREATE TABLE IF NOT EXISTS public.warranty_policies (
    policy_code VARCHAR(64) PRIMARY KEY,
    model_code VARCHAR(64) NOT NULL UNIQUE,
    warranty_months INTEGER NOT NULL CHECK (warranty_months > 0),
    warranty_km_limit INTEGER CHECK (warranty_km_limit IS NULL OR warranty_km_limit > 0),
    active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS ix_warranty_policies_active_model
    ON public.warranty_policies (active, model_code);
