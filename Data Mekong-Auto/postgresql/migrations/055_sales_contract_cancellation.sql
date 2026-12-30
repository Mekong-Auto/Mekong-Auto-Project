BEGIN;

-- A cancelled contract keeps its original VIN for audit. Only active contracts reserve it.
CREATE UNIQUE INDEX IF NOT EXISTS uq_sales_contracts_active_vin
    ON public.sales_contracts(vin) WHERE contract_status <> 'CANCELLED';

ALTER TABLE public.sales_contracts DROP CONSTRAINT IF EXISTS sales_contracts_vin_key;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conrelid = 'public.sales_contract_workflow_events'::regclass
          AND conname = 'sales_contract_workflow_events_action_check'
          AND pg_get_constraintdef(oid) LIKE '%''CONTRACT_CANCELLED''%'
    ) THEN
        ALTER TABLE public.sales_contract_workflow_events
            DROP CONSTRAINT IF EXISTS sales_contract_workflow_events_action_check,
            ADD CONSTRAINT sales_contract_workflow_events_action_check CHECK (action IN (
                'CONTRACT_CREATED', 'SUBMITTED_FOR_REVIEW', 'APPROVED', 'CHANGES_REQUESTED',
                'SIGNED_DOCUMENT_UPLOADED', 'DOCUMENT_RESUBMISSION_REQUESTED', 'SIGNATURE_VERIFIED',
                'CONTRACT_CANCELLED'
            ));
    END IF;
END $$;

COMMIT;
