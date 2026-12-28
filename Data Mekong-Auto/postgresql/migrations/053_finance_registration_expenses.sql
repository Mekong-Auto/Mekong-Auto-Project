-- Finance-owned registration expense collection & actual-spent ledger (linked by registration_expense_id and contract_id).
-- Keeps actual spent NULL when no disbursement is recorded and isolates registration fees from vehicle contract totals.
BEGIN;
DO $$
DECLARE
    v_name text;
    v_definition text;
    v_normalized text;
    v_count integer;
    v_existing boolean;
BEGIN
    IF current_database() <> 'mekong_finance' THEN
        RAISE EXCEPTION 'MIGRATION-053: wrong database, expected mekong_finance';
    END IF;
    IF to_regclass('public.sales_receipt_links') IS NULL THEN
        RAISE EXCEPTION 'MIGRATION-053: apply Finance migration 029 first';
    END IF;

    LOCK TABLE public.transactions IN SHARE ROW EXCLUSIVE MODE;
    SELECT count(*) INTO v_count FROM pg_constraint
        WHERE conrelid='public.transactions'::regclass AND contype='c'
        AND pg_get_constraintdef(oid) LIKE '%reference_type%';
    IF v_count <> 1 THEN
        RAISE EXCEPTION 'MIGRATION-053: unexpected reference_type CHECK set';
    END IF;
    SELECT conname, pg_get_expr(conbin,conrelid) INTO v_name,v_definition
        FROM pg_constraint WHERE conrelid='public.transactions'::regclass
        AND contype='c' AND convalidated AND pg_get_constraintdef(oid) LIKE '%reference_type%';
    v_normalized := regexp_replace(replace(replace(replace(v_definition,
        '::text[]',''),'::character varying',''),'::text',''),'[[:space:]()]','','g');

    v_existing := to_regclass('public.registration_expense_transactions') IS NOT NULL;
    IF NOT v_existing THEN
        IF v_normalized IS DISTINCT FROM 'reference_type=ANYARRAY[''INVOICE'',''SALES_CONTRACT'',''JOB_CARD'',''SALES_RESERVATION'']' THEN
            RAISE EXCEPTION 'MIGRATION-053: unsupported reference_type CHECK';
        END IF;
        EXECUTE format('ALTER TABLE public.transactions DROP CONSTRAINT %I', v_name);
        ALTER TABLE public.transactions ADD CONSTRAINT ck_transactions_reference_type CHECK (
            reference_type IN ('INVOICE','SALES_CONTRACT','JOB_CARD','SALES_RESERVATION','REGISTRATION_EXPENSE')
        );

        CREATE TABLE public.registration_expense_transactions (
            transaction_id uuid PRIMARY KEY,
            registration_expense_id uuid NOT NULL,
            contract_id uuid NOT NULL,
            entry_type varchar(20) NOT NULL CHECK (entry_type IN ('COLLECTION','ACTUAL_SPENT')),
            amount numeric(15,2) NOT NULL CHECK (amount > 0),
            currency varchar(3) NOT NULL DEFAULT 'VND' CHECK (currency = 'VND'),
            payment_method varchar(16) NOT NULL CHECK (payment_method IN ('CASH','BANK_TRANSFER','POS','CREDIT')),
            cashier_id uuid NOT NULL,
            occurred_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
            reference_doc_no varchar(80) NULL,
            note varchar(500) NULL,
            idempotency_key varchar(128) NOT NULL UNIQUE,
            payload_hash varchar(64) NOT NULL,
            sync_status varchar(12) NOT NULL DEFAULT 'PENDING' CHECK (sync_status IN ('PENDING','APPLIED')),
            last_error_code varchar(80) NULL,
            synced_total_collected numeric(15,2) NULL CHECK (synced_total_collected IS NULL OR synced_total_collected >= 0),
            synced_total_actual_spent numeric(15,2) NULL CHECK (synced_total_actual_spent IS NULL OR synced_total_actual_spent >= 0),
            created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP
        );
        CREATE INDEX ix_reg_exp_tx_expense
            ON public.registration_expense_transactions(registration_expense_id, entry_type, created_at);
    ELSE
        IF v_normalized IS DISTINCT FROM 'reference_type=ANYARRAY[''INVOICE'',''SALES_CONTRACT'',''JOB_CARD'',''SALES_RESERVATION'',''REGISTRATION_EXPENSE'']' THEN
            RAISE EXCEPTION 'MIGRATION-053: reference_type CHECK mismatch on replay';
        END IF;
    END IF;
END $$;
COMMIT;
