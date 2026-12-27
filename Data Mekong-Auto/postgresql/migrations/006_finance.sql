ALTER TABLE public.recall_vins
    DROP CONSTRAINT IF EXISTS FK_recall_vins_customer_vehicle;

ALTER TABLE public.transactions
    ADD COLUMN IF NOT EXISTS reference_type VARCHAR(20),
    ADD COLUMN IF NOT EXISTS reference_id UUID;

UPDATE public.transactions
SET reference_type = 'INVOICE'
WHERE reference_type IS NULL;

ALTER TABLE public.transactions
    ALTER COLUMN reference_type SET NOT NULL,
    ALTER COLUMN reference_id SET NOT NULL;

-- Bootstrap replays 006 after 029 and 053. Match each validated CHECK to
-- its ledger tables and never replace a newer constraint with the legacy one.
DO $$
DECLARE
    v_count integer;
    v_definition text;
    v_normalized text;
    v_has_receipts boolean := to_regclass('public.sales_receipt_links') IS NOT NULL;
    v_has_registration boolean := to_regclass('public.registration_expense_transactions') IS NOT NULL;
BEGIN
    SELECT count(*) INTO v_count FROM pg_constraint
    WHERE conrelid='public.transactions'::regclass AND contype='c'
      AND pg_get_constraintdef(oid) LIKE '%reference_type%';

    IF v_count = 0 AND NOT v_has_receipts AND NOT v_has_registration THEN
        ALTER TABLE public.transactions ADD CONSTRAINT ck_transactions_reference_type
            CHECK (reference_type IN ('INVOICE', 'SALES_CONTRACT', 'JOB_CARD'));
        RETURN;
    END IF;
    IF v_count <> 1 THEN
        RAISE EXCEPTION 'MIGRATION-006: unexpected reference_type CHECK set; refusing to replace it';
    END IF;
    SELECT pg_get_expr(conbin,conrelid) INTO v_definition FROM pg_constraint
    WHERE conrelid='public.transactions'::regclass AND contype='c' AND convalidated
      AND pg_get_constraintdef(oid) LIKE '%reference_type%';
    v_normalized := regexp_replace(replace(replace(replace(v_definition,
        '::text[]',''),'::character varying',''),'::text',''),'[[:space:]()]','','g');

    IF v_has_registration THEN
        IF v_has_receipts AND v_normalized = 'reference_type=ANYARRAY[''INVOICE'',''SALES_CONTRACT'',''JOB_CARD'',''SALES_RESERVATION'',''REGISTRATION_EXPENSE'']' THEN
            RETURN;
        END IF;
    ELSIF v_has_receipts AND v_normalized = 'reference_type=ANYARRAY[''INVOICE'',''SALES_CONTRACT'',''JOB_CARD'',''SALES_RESERVATION'']' THEN
        RETURN;
    ELSIF v_normalized = 'reference_type=ANYARRAY[''INVOICE'',''SALES_CONTRACT'',''JOB_CARD'']' THEN
        -- Older bootstrap runs restored this exact legacy CHECK even when
        -- sales_receipt_links already existed. 029 validates and upgrades it.
        RETURN;
    END IF;
    RAISE EXCEPTION 'MIGRATION-006: unsupported reference_type CHECK/schema state; manual review required';
END $$;

CREATE TABLE IF NOT EXISTS public.invoice_items (
    item_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    invoice_id UUID NOT NULL,
    item_type VARCHAR(20) NOT NULL CHECK (item_type IN ('VEHICLE', 'LABOR', 'PART', 'ACCESSORY', 'SERVICE_FEE')),
    description VARCHAR(255) NOT NULL,
    quantity INT NOT NULL DEFAULT 1 CHECK (quantity > 0),
    unit_price DECIMAL(15,2) NOT NULL CHECK (unit_price >= 0),
    tax_rate DECIMAL(4,2) NOT NULL DEFAULT 0.10 CHECK (tax_rate >= 0),
    tax_amount DECIMAL(15,2) NOT NULL CHECK (tax_amount >= 0),
    line_total DECIMAL(15,2) NOT NULL CHECK (line_total >= 0),
    CONSTRAINT FK_invoice_items_invoice
        FOREIGN KEY (invoice_id) REFERENCES public.invoices(invoice_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS IX_invoice_items_invoice_id
    ON public.invoice_items(invoice_id);

CREATE TABLE IF NOT EXISTS public.warranty_returned_parts (
    return_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    warranty_id UUID NOT NULL,
    part_id UUID NOT NULL,
    serial_number VARCHAR(64) NULL,
    return_status VARCHAR(24) NOT NULL CHECK (return_status IN ('KEPT_IN_SCRAP', 'RETURNED_TO_FACTORY', 'SCRAPPED')),
    shipped_to_factory_at TIMESTAMPTZ NULL,
    CONSTRAINT FK_warranty_returned_parts_warranty
        FOREIGN KEY (warranty_id) REFERENCES public.warranty_records(warranty_id) ON DELETE CASCADE
);
