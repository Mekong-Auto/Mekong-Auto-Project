BEGIN;

DO $$
DECLARE
    v_database TEXT := current_database();
BEGIN
    IF v_database <> 'mekong_sales' THEN
        RAISE EXCEPTION 'MIGRATION-029: wrong database %, expected mekong_sales', v_database;
    END IF;
    IF to_regclass('public.sales_contracts') IS NULL THEN
        RAISE EXCEPTION 'MIGRATION-029: public.sales_contracts table does not exist';
    END IF;
END
$$;

ALTER TABLE public.sales_contracts
    ADD COLUMN IF NOT EXISTS workflow_status VARCHAR(40) NOT NULL DEFAULT 'DRAFT';

UPDATE public.sales_contracts
SET workflow_status = 'VERIFIED'
WHERE signed_at IS NOT NULL
  AND workflow_status = 'DRAFT';

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conrelid = 'public.sales_contracts'::regclass
          AND conname = 'chk_sales_contracts_workflow_status'
    ) THEN
        ALTER TABLE public.sales_contracts
            ADD CONSTRAINT chk_sales_contracts_workflow_status
            CHECK (workflow_status IN (
                'DRAFT', 'PENDING_REVIEW', 'CHANGES_REQUESTED', 'APPROVED',
                'PENDING_SIGNATURE_VERIFICATION', 'VERIFIED'
            ));
    END IF;
END
$$;

CREATE INDEX IF NOT EXISTS idx_sales_contracts_workflow_status
    ON public.sales_contracts(workflow_status, created_at DESC);

CREATE TABLE IF NOT EXISTS public.sales_contract_workflow_events (
    event_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    contract_id UUID NOT NULL REFERENCES public.sales_contracts(contract_id) ON DELETE RESTRICT,
    action VARCHAR(48) NOT NULL CHECK (action IN (
        'CONTRACT_CREATED', 'SUBMITTED_FOR_REVIEW', 'APPROVED', 'CHANGES_REQUESTED',
        'SIGNED_DOCUMENT_UPLOADED', 'DOCUMENT_RESUBMISSION_REQUESTED', 'SIGNATURE_VERIFIED'
    )),
    previous_status VARCHAR(40) NOT NULL,
    next_status VARCHAR(40) NOT NULL,
    actor_id UUID NOT NULL,
    note VARCHAR(1000),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_sales_contract_workflow_events_contract
    ON public.sales_contract_workflow_events(contract_id, created_at);

CREATE TABLE IF NOT EXISTS public.sales_contract_signed_documents (
    document_id UUID PRIMARY KEY,
    contract_id UUID NOT NULL REFERENCES public.sales_contracts(contract_id) ON DELETE RESTRICT,
    storage_key VARCHAR(512) NOT NULL UNIQUE,
    content_type VARCHAR(100) NOT NULL CHECK (content_type IN ('application/pdf', 'image/jpeg', 'image/png')),
    size_bytes BIGINT NOT NULL CHECK (size_bytes > 0 AND size_bytes <= 10485760),
    uploaded_by UUID NOT NULL,
    uploaded_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    document_status VARCHAR(16) NOT NULL DEFAULT 'PENDING'
        CHECK (document_status IN ('PENDING', 'VERIFIED', 'REJECTED')),
    verified_by UUID,
    verified_at TIMESTAMPTZ,
    verification_note VARCHAR(1000),
    CHECK (
        (document_status = 'VERIFIED' AND verified_at IS NOT NULL AND verified_by IS NOT NULL)
        OR (document_status <> 'VERIFIED' AND verified_at IS NULL AND verified_by IS NULL)
    )
);
CREATE INDEX IF NOT EXISTS idx_sales_contract_signed_documents_contract
    ON public.sales_contract_signed_documents(contract_id, uploaded_at DESC);

COMMIT;
