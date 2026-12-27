-- Applies after the historical seed and 029_sales_contract_review_flow.sql.
-- Existing handovers remain intact. Sales also checks object readability in MinIO.
BEGIN;
DO $$
BEGIN
    IF current_database() <> 'mekong_sales'
       OR to_regclass('public.sales_contract_signed_documents') IS NULL THEN
        RAISE EXCEPTION 'MIGRATION-055: expected mekong_sales with contract review workflow';
    END IF;
END $$;

CREATE OR REPLACE FUNCTION public.fn_require_verified_contract_for_handover()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM public.sales_contracts c
        WHERE c.contract_id = NEW.contract_id
          AND c.signed_at IS NOT NULL AND c.workflow_status = 'VERIFIED'
          AND (SELECT d.document_status
               FROM public.sales_contract_signed_documents d
               WHERE d.contract_id = c.contract_id
               ORDER BY d.uploaded_at DESC, d.document_id DESC LIMIT 1) = 'VERIFIED'
    ) THEN
        RAISE EXCEPTION 'HANDOVER_CONTRACT_NOT_VERIFIED' USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_require_verified_contract_for_handover ON public.vehicle_handovers;
CREATE TRIGGER trg_require_verified_contract_for_handover
    BEFORE INSERT OR UPDATE OF status, contract_id ON public.vehicle_handovers
    FOR EACH ROW WHEN (NEW.status = 'COMPLETED')
    EXECUTE FUNCTION public.fn_require_verified_contract_for_handover();
COMMIT;
