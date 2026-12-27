-- Finance-owned receipts and durable acknowledgement state for the existing Sales P14 APIs.
-- No Sales schema/data changes, no monetary backfill, no JWT/secret storage.
BEGIN;
DO $$
DECLARE
    v_name text;
    v_definition text;
    v_normalized text;
    v_count integer;
    v_existing boolean;
    v_has_registration boolean;
BEGIN
    IF current_database() <> 'mekong_finance' THEN
        RAISE EXCEPTION 'MIGRATION-029: wrong database, expected mekong_finance';
    END IF;
    IF to_regclass('public.transactions') IS NULL OR NOT EXISTS (
        SELECT 1 FROM information_schema.columns WHERE table_schema='public'
        AND table_name='invoices' AND column_name='paid_amount'
    ) THEN RAISE EXCEPTION 'MIGRATION-029: apply Finance migration 028 first'; END IF;
    LOCK TABLE public.transactions IN SHARE ROW EXCLUSIVE MODE;
    SELECT count(*) INTO v_count FROM pg_constraint
        WHERE conrelid='public.transactions'::regclass AND contype='c'
        AND pg_get_constraintdef(oid) LIKE '%reference_type%';
    IF v_count <> 1 THEN RAISE EXCEPTION 'MIGRATION-029: unexpected reference_type CHECK set'; END IF;
    SELECT conname, pg_get_expr(conbin,conrelid) INTO v_name,v_definition
        FROM pg_constraint WHERE conrelid='public.transactions'::regclass
        AND contype='c' AND convalidated AND pg_get_constraintdef(oid) LIKE '%reference_type%';
    v_normalized := regexp_replace(replace(replace(replace(v_definition,
        '::text[]',''),'::character varying',''),'::text',''),'[[:space:]()]','','g');
    v_existing := to_regclass('public.sales_receipt_links') IS NOT NULL;
    v_has_registration := to_regclass('public.registration_expense_transactions') IS NOT NULL;
    -- Upgrade the legacy constraint independently of table creation. If a
    -- pre-existing receipt schema fails validation below, the DDL rolls back.
    IF NOT v_has_registration AND v_normalized = 'reference_type=ANYARRAY[''INVOICE'',''SALES_CONTRACT'',''JOB_CARD'']' THEN
        EXECUTE format('ALTER TABLE public.transactions DROP CONSTRAINT %I',v_name);
        ALTER TABLE public.transactions ADD CONSTRAINT ck_transactions_reference_type CHECK (
            reference_type IN ('INVOICE','SALES_CONTRACT','JOB_CARD','SALES_RESERVATION')
        );
    ELSIF NOT v_existing THEN
        RAISE EXCEPTION 'MIGRATION-029: unsupported legacy reference_type CHECK';
    ELSIF v_has_registration THEN
        IF v_normalized IS DISTINCT FROM 'reference_type=ANYARRAY[''INVOICE'',''SALES_CONTRACT'',''JOB_CARD'',''SALES_RESERVATION'',''REGISTRATION_EXPENSE'']' THEN
            RAISE EXCEPTION 'MIGRATION-029: reference_type CHECK mismatch on replay';
        END IF;
    ELSIF v_normalized IS DISTINCT FROM 'reference_type=ANYARRAY[''INVOICE'',''SALES_CONTRACT'',''JOB_CARD'',''SALES_RESERVATION'']' THEN
        RAISE EXCEPTION 'MIGRATION-029: reference_type CHECK mismatch on replay';
    END IF;

    IF NOT v_existing THEN
        CREATE TABLE public.sales_receipt_links (
            transaction_id uuid PRIMARY KEY REFERENCES public.transactions(transaction_id) ON DELETE RESTRICT,
            kind varchar(24) NOT NULL CHECK (kind IN ('DEPOSIT','CONTRACT_PAYMENT')),
            reservation_id uuid NOT NULL,
            contract_id uuid NULL,
            lead_id uuid NOT NULL,
            vin varchar(17) NOT NULL CHECK (vin ~ '^[A-HJ-NPR-Z0-9]{17}$'),
            sync_status varchar(12) NOT NULL DEFAULT 'PENDING' CHECK (sync_status IN ('PENDING','APPLIED')),
            last_error_code varchar(80) NULL,
            synced_paid_amount numeric(15,2) NULL CHECK (synced_paid_amount >= 0),
            created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
            CONSTRAINT ck_sales_receipt_kind_reference CHECK (
                (kind='DEPOSIT' AND contract_id IS NULL) OR (kind='CONTRACT_PAYMENT' AND contract_id IS NOT NULL)
            )
        );
        CREATE UNIQUE INDEX uq_sales_receipt_deposit ON public.sales_receipt_links(reservation_id) WHERE kind='DEPOSIT';
        CREATE INDEX ix_sales_receipt_contract ON public.sales_receipt_links(contract_id);
    END IF;
    -- Refuse partial/drifted receipt schemas rather than silently repairing them.
    SELECT count(*) INTO v_count FROM (VALUES
        ('transaction_id','uuid',true),('kind','character varying(24)',true),
        ('reservation_id','uuid',true),('contract_id','uuid',false),('lead_id','uuid',true),
        ('vin','character varying(17)',true),('sync_status','character varying(12)',true),
        ('last_error_code','character varying(80)',false),('synced_paid_amount','numeric(15,2)',false),
        ('created_at','timestamp with time zone',true),('updated_at','timestamp with time zone',true)
    ) e(col,typ,nn) LEFT JOIN pg_attribute a ON a.attrelid='public.sales_receipt_links'::regclass
        AND a.attname=e.col AND NOT a.attisdropped
        WHERE a.attname IS NULL OR format_type(a.atttypid,a.atttypmod)<>e.typ OR a.attnotnull<>e.nn;
    IF v_count<>0 THEN RAISE EXCEPTION 'MIGRATION-029: sales receipt column mismatch'; END IF;
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint c WHERE c.conrelid='public.sales_receipt_links'::regclass
        AND c.confrelid='public.transactions'::regclass AND c.contype='f' AND c.convalidated
        AND c.confdeltype='r' AND c.conkey=ARRAY[(SELECT attnum FROM pg_attribute
            WHERE attrelid='public.sales_receipt_links'::regclass AND attname='transaction_id')]::smallint[]
        AND c.confkey=ARRAY[(SELECT attnum FROM pg_attribute
            WHERE attrelid='public.transactions'::regclass AND attname='transaction_id')]::smallint[]
    ) THEN RAISE EXCEPTION 'MIGRATION-029: sales receipt transaction FK mismatch'; END IF;
    IF NOT EXISTS (
        SELECT 1 FROM pg_index i JOIN pg_class n ON n.oid=i.indexrelid
        WHERE i.indrelid='public.sales_receipt_links'::regclass AND n.relname='uq_sales_receipt_deposit'
        AND i.indisunique AND i.indisvalid AND i.indisready AND i.indexprs IS NULL
        AND regexp_replace(replace(replace(pg_get_expr(i.indpred,i.indrelid),'::character varying',''),'::text',''),
            '[[:space:]()]','','g')='kind=''DEPOSIT'''
        AND i.indkey::text=(SELECT attnum::text FROM pg_attribute
            WHERE attrelid='public.sales_receipt_links'::regclass AND attname='reservation_id')
    ) THEN RAISE EXCEPTION 'MIGRATION-029: deposit uniqueness index mismatch'; END IF;
END $$;
COMMIT;
