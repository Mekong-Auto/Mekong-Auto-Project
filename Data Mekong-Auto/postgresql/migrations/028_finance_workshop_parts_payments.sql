-- Migration 028: Finance Workshop & Parts POS invoice/payment contract.
-- Transaction-safe, strict catalog/constraint/index/trigger guards, no auto-mutation on replay.
BEGIN;

CREATE OR REPLACE FUNCTION public.fn_finance_set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DO $$
DECLARE
    v_inv_cols INT := 0;
    v_tx_cols INT := 0;
    v_already_upgraded BOOLEAN := FALSE;
    v_duplicate_sources INT := 0;
    v_orphan_tx_invoices INT := 0;
    v_bad_zero_invoices INT := 0;
    v_unresolvable_cleared INT := 0;
    v_overpaid_cleared INT := 0;
    v_conflicting_uncleared INT := 0;
    v_contradicting_rows INT := 0;
    v_purpose_conname TEXT;
    v_purpose_condef TEXT;
    v_purpose_norm TEXT;
    v_purpose_count INT := 0;
    v_bad_cols TEXT;
    v_fk_ok BOOLEAN := FALSE;
    v_trg_ok BOOLEAN := FALSE;
    v_idx_ok BOOLEAN := FALSE;
BEGIN
    -- 1. Guard đúng database và schema nền
    IF current_database() <> 'mekong_finance' THEN
        RAISE EXCEPTION 'MIGRATION-028: wrong database %, expected mekong_finance', current_database();
    END IF;

    IF to_regclass('public.invoices') IS NULL
       OR to_regclass('public.transactions') IS NULL
       OR to_regclass('public.invoice_items') IS NULL THEN
        RAISE EXCEPTION 'MIGRATION-028: missing base finance tables in schema public';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'transactions'
          AND column_name IN ('reference_type', 'reference_id')
        GROUP BY table_schema, table_name
        HAVING COUNT(*) = 2
    ) THEN
        RAISE EXCEPTION 'MIGRATION-028: 006_finance.sql must be applied before 028';
    END IF;

    -- 2. Khóa bảng trong transaction trước mọi kiểm tra và DDL/DML
    LOCK TABLE public.invoices, public.transactions IN SHARE ROW EXCLUSIVE MODE;

    -- 3. Phân biệt lần nâng cấp đầu với trạng thái đã nâng cấp (kiểm tra cả invoices và transactions)
    SELECT COUNT(*)
    INTO v_inv_cols
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'invoices'
      AND column_name IN (
          'source_revision_id', 'source_version', 'source_reference_number', 'source_fingerprint',
          'currency', 'status', 'paid_amount', 'idempotency_key', 'payload_hash', 'created_at', 'updated_at'
      );

    SELECT COUNT(*)
    INTO v_tx_cols
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'transactions'
      AND column_name IN ('currency', 'idempotency_key', 'payload_hash', 'created_at');

    IF (v_inv_cols > 0 AND v_inv_cols < 11)
       OR (v_tx_cols > 0 AND v_tx_cols < 4)
       OR ((v_inv_cols = 11) <> (v_tx_cols = 4)) THEN
        RAISE EXCEPTION 'MIGRATION-028: partial upgrade state detected (invoices=%/11, transactions=%/4)', v_inv_cols, v_tx_cols;
    END IF;

    v_already_upgraded := (v_inv_cols = 11 AND v_tx_cols = 4);

    -- 4. Guard chung: duplicate nguồn và orphan reference
    SELECT COUNT(*)
    INTO v_duplicate_sources
    FROM (
        SELECT invoice_type, reference_id
        FROM public.invoices
        GROUP BY invoice_type, reference_id
        HAVING COUNT(*) > 1
    ) dup;

    IF v_duplicate_sources > 0 THEN
        RAISE EXCEPTION 'MIGRATION-028: found % duplicate (invoice_type, reference_id) groups in public.invoices', v_duplicate_sources;
    END IF;

    SELECT COUNT(*)
    INTO v_orphan_tx_invoices
    FROM public.transactions t
    WHERE t.invoice_id IS NOT NULL
      AND NOT EXISTS (
          SELECT 1 FROM public.invoices i WHERE i.invoice_id = t.invoice_id
      );

    IF v_orphan_tx_invoices > 0 THEN
        RAISE EXCEPTION 'MIGRATION-028: found % orphan transactions referencing missing invoice_id', v_orphan_tx_invoices;
    END IF;

    IF NOT v_already_upgraded THEN
        -- 5A. Lần nâng cấp đầu: kiểm tra tổ hợp legacy trước DDL, thiếu căn cứ thì dừng sạch
        SELECT COUNT(*)
        INTO v_bad_zero_invoices
        FROM public.invoices i
        WHERE i.final_amount = 0
          AND (
              i.is_cleared = FALSE
              OR COALESCE((
                  SELECT SUM(t.amount)
                  FROM public.transactions t
                  WHERE t.invoice_id = i.invoice_id AND t.status = 'CONFIRMED'
              ), 0) > 0
          );

        IF v_bad_zero_invoices > 0 THEN
            RAISE EXCEPTION 'MIGRATION-028: found % zero-amount legacy invoices with inconsistent cleared/transaction state', v_bad_zero_invoices;
        END IF;

        SELECT COUNT(*)
        INTO v_unresolvable_cleared
        FROM public.invoices i
        WHERE i.is_cleared = TRUE
          AND i.final_amount > 0
          AND COALESCE((
              SELECT SUM(t.amount)
              FROM public.transactions t
              WHERE t.invoice_id = i.invoice_id AND t.status = 'CONFIRMED'
          ), 0) < i.final_amount;

        IF v_unresolvable_cleared > 0 THEN
            RAISE EXCEPTION 'MIGRATION-028: found % cleared invoices without sufficient CONFIRMED transactions', v_unresolvable_cleared;
        END IF;

        SELECT COUNT(*)
        INTO v_overpaid_cleared
        FROM public.invoices i
        WHERE i.is_cleared = TRUE
          AND i.final_amount > 0
          AND COALESCE((
              SELECT SUM(t.amount)
              FROM public.transactions t
              WHERE t.invoice_id = i.invoice_id AND t.status = 'CONFIRMED'
          ), 0) > i.final_amount;

        IF v_overpaid_cleared > 0 THEN
            RAISE EXCEPTION 'MIGRATION-028: found % cleared invoices whose CONFIRMED transactions exceed final_amount', v_overpaid_cleared;
        END IF;

        SELECT COUNT(*)
        INTO v_conflicting_uncleared
        FROM public.invoices i
        WHERE i.is_cleared = FALSE
          AND i.final_amount > 0
          AND COALESCE((
              SELECT SUM(t.amount)
              FROM public.transactions t
              WHERE t.invoice_id = i.invoice_id AND t.status = 'CONFIRMED'
          ), 0) >= i.final_amount;

        IF v_conflicting_uncleared > 0 THEN
            RAISE EXCEPTION 'MIGRATION-028: found % uncleared invoices whose CONFIRMED transactions meet/exceed final_amount', v_conflicting_uncleared;
        END IF;

        -- Kiểm tra CHECK payment_purpose hiện có: chỉ drop nếu đúng tập legacy 5 giá trị; schema lạ thì dừng
        SELECT COUNT(*)
        INTO v_purpose_count
        FROM pg_constraint c
        WHERE c.conrelid = 'public.transactions'::regclass
          AND c.contype = 'c'
          AND pg_get_constraintdef(c.oid) ~ 'payment_purpose';

        IF v_purpose_count > 1 THEN
            RAISE EXCEPTION 'MIGRATION-028: multiple payment_purpose CHECK constraints found; refusing to guess';
        END IF;

        IF v_purpose_count = 1 THEN
            SELECT c.conname, pg_get_constraintdef(c.oid)
            INTO v_purpose_conname, v_purpose_condef
            FROM pg_constraint c
            WHERE c.conrelid = 'public.transactions'::regclass
              AND c.contype = 'c'
              AND pg_get_constraintdef(c.oid) ~ 'payment_purpose';

            v_purpose_norm := regexp_replace(
                replace(replace(replace(v_purpose_condef, '::text[]', ''), '::character varying', ''), '::text', ''),
                '\s+', ' ', 'g'
            );

            IF v_purpose_norm ~ '^CHECK \(+payment_purpose\)* = ANY \(+ARRAY\[''CAR_DEPOSIT'', ''CONTRACT_INSTALLMENT'', ''REGISTRATION_FEE'', ''PLATE_FEE'', ''SERVICE_PAYMENT''\]\)+$' THEN
                EXECUTE format('ALTER TABLE public.transactions DROP CONSTRAINT %I', v_purpose_conname);
            ELSIF v_purpose_norm ~ '^CHECK \(+payment_purpose\)* = ANY \(+ARRAY\[''CAR_DEPOSIT'', ''CONTRACT_INSTALLMENT'', ''REGISTRATION_FEE'', ''PLATE_FEE'', ''SERVICE_PAYMENT'', ''PARTS_RETAIL''\]\)+$' THEN
                NULL; -- Đã đúng tập 6 giá trị
            ELSE
                RAISE EXCEPTION 'MIGRATION-028: unexpected payment_purpose CHECK constraint %: %', v_purpose_conname, v_purpose_condef;
            END IF;
        END IF;

        -- Mở rộng bảng public.invoices (giữ NULL cho created_at/updated_at của dữ liệu legacy)
        ALTER TABLE public.invoices
            ALTER COLUMN customer_id DROP NOT NULL;

        ALTER TABLE public.invoices
            ADD COLUMN source_revision_id UUID NULL,
            ADD COLUMN source_version INT NULL,
            ADD COLUMN source_reference_number VARCHAR(64) NULL,
            ADD COLUMN source_fingerprint VARCHAR(64) NULL,
            ADD COLUMN currency VARCHAR(3) NOT NULL DEFAULT 'VND',
            ADD COLUMN status VARCHAR(20) NOT NULL DEFAULT 'UNPAID',
            ADD COLUMN paid_amount DECIMAL(15,2) NOT NULL DEFAULT 0.00,
            ADD COLUMN idempotency_key VARCHAR(128) NULL,
            ADD COLUMN payload_hash VARCHAR(64) NULL,
            ADD COLUMN created_at TIMESTAMPTZ NULL,
            ADD COLUMN updated_at TIMESTAMPTZ NULL;

        -- Backfill có căn cứ (chỉ chạy 1 lần ở lần nâng cấp đầu)
        UPDATE public.invoices i
        SET paid_amount = COALESCE((
                SELECT SUM(t.amount)
                FROM public.transactions t
                WHERE t.invoice_id = i.invoice_id AND t.status = 'CONFIRMED'
            ), 0.00),
            status = CASE
                WHEN i.is_cleared = TRUE THEN 'PAID'
                WHEN COALESCE((
                    SELECT SUM(t.amount)
                    FROM public.transactions t
                    WHERE t.invoice_id = i.invoice_id AND t.status = 'CONFIRMED'
                ), 0.00) > 0 THEN 'PARTIALLY_PAID'
                ELSE 'UNPAID'
            END
        WHERE i.is_cleared = TRUE
           OR EXISTS (
               SELECT 1 FROM public.transactions t
               WHERE t.invoice_id = i.invoice_id AND t.status = 'CONFIRMED'
           );

        ALTER TABLE public.invoices
            ADD CONSTRAINT CK_invoices_currency CHECK (currency = 'VND'),
            ADD CONSTRAINT CK_invoices_status CHECK (status IN ('UNPAID', 'PARTIALLY_PAID', 'PAID', 'VOIDED')),
            ADD CONSTRAINT CK_invoices_paid_amount CHECK (paid_amount >= 0),
            ADD CONSTRAINT CK_invoices_amounts CHECK (
                subtotal >= 0 AND tax_rate >= 0 AND tax_amount >= 0 AND final_amount >= 0 AND paid_amount <= final_amount
            );

        CREATE UNIQUE INDEX uq_invoices_source
            ON public.invoices (invoice_type, reference_id);

        CREATE UNIQUE INDEX uq_invoices_idempotency_key
            ON public.invoices (idempotency_key)
            WHERE idempotency_key IS NOT NULL;

        CREATE TRIGGER trg_invoices_updated_at
            BEFORE UPDATE ON public.invoices
            FOR EACH ROW EXECUTE FUNCTION public.fn_finance_set_updated_at();

        -- Mở rộng bảng public.transactions (giữ NULL cho created_at của legacy)
        ALTER TABLE public.transactions
            ADD COLUMN currency VARCHAR(3) NOT NULL DEFAULT 'VND',
            ADD COLUMN idempotency_key VARCHAR(128) NULL,
            ADD COLUMN payload_hash VARCHAR(64) NULL,
            ADD COLUMN created_at TIMESTAMPTZ NULL;

        IF NOT EXISTS (
            SELECT 1 FROM pg_constraint
            WHERE conrelid = 'public.transactions'::regclass AND conname = 'CK_transactions_payment_purpose'
        ) THEN
            ALTER TABLE public.transactions
                ADD CONSTRAINT CK_transactions_payment_purpose CHECK (
                    payment_purpose IN (
                        'CAR_DEPOSIT',
                        'CONTRACT_INSTALLMENT',
                        'REGISTRATION_FEE',
                        'PLATE_FEE',
                        'SERVICE_PAYMENT',
                        'PARTS_RETAIL'
                    )
                );
        END IF;

        ALTER TABLE public.transactions
            ADD CONSTRAINT CK_transactions_currency CHECK (currency = 'VND'),
            ADD CONSTRAINT fk_transactions_invoice
                FOREIGN KEY (invoice_id) REFERENCES public.invoices (invoice_id) ON DELETE RESTRICT;

        CREATE INDEX ix_transactions_invoice_id
            ON public.transactions (invoice_id);

        CREATE UNIQUE INDEX uq_transactions_idempotency_key
            ON public.transactions (idempotency_key)
            WHERE idempotency_key IS NOT NULL;

    ELSE
        -- 5B. Replay: không UPDATE dữ liệu; kiểm tra đầy đủ catalog (cột/kiểu/nullability, index, CHECK, FK, trigger) & dữ liệu

        -- 5B.1 Kiểm tra cột, kiểu và nullability của public.invoices
        WITH expected(col, typ, nn) AS (
            VALUES
                ('customer_id',             'uuid',                     false),
                ('source_revision_id',      'uuid',                     false),
                ('source_version',          'integer',                  false),
                ('source_reference_number', 'character varying(64)',    false),
                ('source_fingerprint',      'character varying(64)',    false),
                ('currency',                'character varying(3)',     true),
                ('status',                  'character varying(20)',    true),
                ('paid_amount',             'numeric(15,2)',            true),
                ('idempotency_key',         'character varying(128)',   false),
                ('payload_hash',            'character varying(64)',    false),
                ('created_at',              'timestamp with time zone', false),
                ('updated_at',              'timestamp with time zone', false)
        ),
        actual AS (
            SELECT a.attname, format_type(a.atttypid, a.atttypmod) AS typ, a.attnotnull AS nn
            FROM pg_attribute a
            WHERE a.attrelid = 'public.invoices'::regclass AND a.attnum > 0 AND NOT a.attisdropped
        )
        SELECT string_agg(
            CASE
                WHEN ac.attname IS NULL THEN ex.col || '(missing)'
                WHEN ac.typ <> ex.typ OR ac.nn <> ex.nn THEN format('%s(typ=%s,nn=%s)', ex.col, ac.typ, ac.nn)
                ELSE NULL
            END, ', ' ORDER BY ex.col
        )
        INTO v_bad_cols
        FROM expected ex
        LEFT JOIN actual ac ON ac.attname = ex.col;

        IF v_bad_cols IS NOT NULL THEN
            RAISE EXCEPTION 'MIGRATION-028: public.invoices column mismatch: %', v_bad_cols;
        END IF;

        -- 5B.2 Kiểm tra cột, kiểu và nullability của public.transactions
        WITH expected(col, typ, nn) AS (
            VALUES
                ('invoice_id',      'uuid',                     false),
                ('reference_type',  'character varying(20)',    true),
                ('reference_id',    'uuid',                     true),
                ('currency',        'character varying(3)',     true),
                ('idempotency_key', 'character varying(128)',   false),
                ('payload_hash',    'character varying(64)',    false),
                ('created_at',      'timestamp with time zone', false)
        ),
        actual AS (
            SELECT a.attname, format_type(a.atttypid, a.atttypmod) AS typ, a.attnotnull AS nn
            FROM pg_attribute a
            WHERE a.attrelid = 'public.transactions'::regclass AND a.attnum > 0 AND NOT a.attisdropped
        )
        SELECT string_agg(
            CASE
                WHEN ac.attname IS NULL THEN ex.col || '(missing)'
                WHEN ac.typ <> ex.typ OR ac.nn <> ex.nn THEN format('%s(typ=%s,nn=%s)', ex.col, ac.typ, ac.nn)
                ELSE NULL
            END, ', ' ORDER BY ex.col
        )
        INTO v_bad_cols
        FROM expected ex
        LEFT JOIN actual ac ON ac.attname = ex.col;

        IF v_bad_cols IS NOT NULL THEN
            RAISE EXCEPTION 'MIGRATION-028: public.transactions column mismatch: %', v_bad_cols;
        END IF;

        -- 5B.3 Kiểm tra CHECK payment_purpose đúng tập 6 giá trị và đã validated
        SELECT COUNT(*)
        INTO v_purpose_count
        FROM pg_constraint c
        WHERE c.conrelid = 'public.transactions'::regclass
          AND c.contype = 'c'
          AND pg_get_constraintdef(c.oid) ~ 'payment_purpose';

        IF v_purpose_count <> 1 THEN
            RAISE EXCEPTION 'MIGRATION-028: expected exactly 1 payment_purpose CHECK constraint, found %', v_purpose_count;
        END IF;

        SELECT pg_get_constraintdef(c.oid)
        INTO v_purpose_condef
        FROM pg_constraint c
        WHERE c.conrelid = 'public.transactions'::regclass
          AND c.contype = 'c'
          AND c.convalidated = TRUE
          AND pg_get_constraintdef(c.oid) ~ 'payment_purpose';

        IF v_purpose_condef IS NULL THEN
            RAISE EXCEPTION 'MIGRATION-028: payment_purpose CHECK constraint missing or not validated';
        END IF;

        v_purpose_norm := regexp_replace(
            replace(replace(replace(v_purpose_condef, '::text[]', ''), '::character varying', ''), '::text', ''),
            '\s+', ' ', 'g'
        );

        IF v_purpose_norm !~ '^CHECK \(+payment_purpose\)* = ANY \(+ARRAY\[''CAR_DEPOSIT'', ''CONTRACT_INSTALLMENT'', ''REGISTRATION_FEE'', ''PLATE_FEE'', ''SERVICE_PAYMENT'', ''PARTS_RETAIL''\]\)+$' THEN
            RAISE EXCEPTION 'MIGRATION-028: payment_purpose CHECK constraint invalid definition: %', v_purpose_condef;
        END IF;

        -- 5B.4 Kiểm tra FK transactions.invoice_id -> invoices.invoice_id (ON DELETE RESTRICT, validated)
        SELECT EXISTS (
            SELECT 1
            FROM pg_constraint c
            JOIN pg_attribute a_src ON a_src.attrelid = c.conrelid AND a_src.attnum = c.conkey[1]
            JOIN pg_attribute a_ref ON a_ref.attrelid = c.confrelid AND a_ref.attnum = c.confkey[1]
            WHERE c.conrelid = 'public.transactions'::regclass
              AND c.confrelid = 'public.invoices'::regclass
              AND c.contype = 'f'
              AND c.convalidated = TRUE
              AND c.confdeltype = 'r'
              AND array_length(c.conkey, 1) = 1
              AND array_length(c.confkey, 1) = 1
              AND a_src.attname = 'invoice_id'
              AND a_ref.attname = 'invoice_id'
        ) INTO v_fk_ok;

        IF NOT v_fk_ok THEN
            RAISE EXCEPTION 'MIGRATION-028: FK transactions.invoice_id -> invoices.invoice_id missing, invalid, or wrong delete action';
        END IF;

        -- 5B.5 Kiểm tra trigger trg_invoices_updated_at (BEFORE UPDATE FOR EACH ROW, enabled, đúng hàm)
        SELECT EXISTS (
            SELECT 1
            FROM pg_trigger t
            JOIN pg_proc p ON p.oid = t.tgfoid
            JOIN pg_namespace pn ON pn.oid = p.pronamespace
            WHERE t.tgrelid = 'public.invoices'::regclass
              AND t.tgname = 'trg_invoices_updated_at'
              AND NOT t.tgisinternal
              AND t.tgenabled = 'O'
              AND (t.tgtype & 2) > 0   -- BEFORE
              AND (t.tgtype & 16) > 0  -- UPDATE
              AND (t.tgtype & 1) > 0   -- FOR EACH ROW
              AND pn.nspname = 'public'
              AND p.proname = 'fn_finance_set_updated_at'
        ) INTO v_trg_ok;

        IF NOT v_trg_ok THEN
            RAISE EXCEPTION 'MIGRATION-028: trigger trg_invoices_updated_at missing, disabled, or wrong definition';
        END IF;

        -- 5B.6 Kiểm tra đầy đủ 4 index bằng catalog (unique, cột/thứ tự, valid/ready, không expression, đúng predicate)
        -- uq_invoices_source: toàn phần, indpred IS NULL
        SELECT EXISTS (
            SELECT 1
            FROM pg_index ix
            JOIN pg_class ic ON ic.oid = ix.indexrelid
            JOIN pg_namespace n ON n.oid = ic.relnamespace
            WHERE n.nspname = 'public'
              AND ic.relname = 'uq_invoices_source'
              AND ix.indrelid = 'public.invoices'::regclass
              AND ix.indisunique = TRUE
              AND ix.indisvalid = TRUE
              AND ix.indisready = TRUE
              AND ix.indexprs IS NULL
              AND ix.indpred IS NULL
              AND (
                  SELECT array_agg(a.attname ORDER BY k.ord)
                  FROM unnest(ix.indkey) WITH ORDINALITY AS k(attnum, ord)
                  JOIN pg_attribute a ON a.attrelid = ix.indrelid AND a.attnum = k.attnum
              ) = ARRAY['invoice_type', 'reference_id']::name[]
        ) INTO v_idx_ok;
        IF NOT v_idx_ok THEN
            RAISE EXCEPTION 'MIGRATION-028: index uq_invoices_source missing, invalid, partial, or wrong columns';
        END IF;

        -- uq_invoices_idempotency_key: partial WHERE (idempotency_key IS NOT NULL)
        SELECT EXISTS (
            SELECT 1
            FROM pg_index ix
            JOIN pg_class ic ON ic.oid = ix.indexrelid
            JOIN pg_namespace n ON n.oid = ic.relnamespace
            WHERE n.nspname = 'public'
              AND ic.relname = 'uq_invoices_idempotency_key'
              AND ix.indrelid = 'public.invoices'::regclass
              AND ix.indisunique = TRUE
              AND ix.indisvalid = TRUE
              AND ix.indisready = TRUE
              AND ix.indexprs IS NULL
              AND pg_get_expr(ix.indpred, ix.indrelid) = '(idempotency_key IS NOT NULL)'
              AND (
                  SELECT array_agg(a.attname ORDER BY k.ord)
                  FROM unnest(ix.indkey) WITH ORDINALITY AS k(attnum, ord)
                  JOIN pg_attribute a ON a.attrelid = ix.indrelid AND a.attnum = k.attnum
              ) = ARRAY['idempotency_key']::name[]
        ) INTO v_idx_ok;
        IF NOT v_idx_ok THEN
            RAISE EXCEPTION 'MIGRATION-028: index uq_invoices_idempotency_key missing, invalid, or wrong predicate/columns';
        END IF;

        -- uq_transactions_idempotency_key: partial WHERE (idempotency_key IS NOT NULL)
        SELECT EXISTS (
            SELECT 1
            FROM pg_index ix
            JOIN pg_class ic ON ic.oid = ix.indexrelid
            JOIN pg_namespace n ON n.oid = ic.relnamespace
            WHERE n.nspname = 'public'
              AND ic.relname = 'uq_transactions_idempotency_key'
              AND ix.indrelid = 'public.transactions'::regclass
              AND ix.indisunique = TRUE
              AND ix.indisvalid = TRUE
              AND ix.indisready = TRUE
              AND ix.indexprs IS NULL
              AND pg_get_expr(ix.indpred, ix.indrelid) = '(idempotency_key IS NOT NULL)'
              AND (
                  SELECT array_agg(a.attname ORDER BY k.ord)
                  FROM unnest(ix.indkey) WITH ORDINALITY AS k(attnum, ord)
                  JOIN pg_attribute a ON a.attrelid = ix.indrelid AND a.attnum = k.attnum
              ) = ARRAY['idempotency_key']::name[]
        ) INTO v_idx_ok;
        IF NOT v_idx_ok THEN
            RAISE EXCEPTION 'MIGRATION-028: index uq_transactions_idempotency_key missing, invalid, or wrong predicate/columns';
        END IF;

        -- ix_transactions_invoice_id: non-partial index on invoice_id
        SELECT EXISTS (
            SELECT 1
            FROM pg_index ix
            JOIN pg_class ic ON ic.oid = ix.indexrelid
            JOIN pg_namespace n ON n.oid = ic.relnamespace
            WHERE n.nspname = 'public'
              AND ic.relname = 'ix_transactions_invoice_id'
              AND ix.indrelid = 'public.transactions'::regclass
              AND ix.indisvalid = TRUE
              AND ix.indisready = TRUE
              AND ix.indexprs IS NULL
              AND ix.indpred IS NULL
              AND (
                  SELECT array_agg(a.attname ORDER BY k.ord)
                  FROM unnest(ix.indkey) WITH ORDINALITY AS k(attnum, ord)
                  JOIN pg_attribute a ON a.attrelid = ix.indrelid AND a.attnum = k.attnum
              ) = ARRAY['invoice_id']::name[]
        ) INTO v_idx_ok;
        IF NOT v_idx_ok THEN
            RAISE EXCEPTION 'MIGRATION-028: index ix_transactions_invoice_id missing, invalid, or wrong columns';
        END IF;

        -- 5B.7 Guard dữ liệu replay: đối chiếu paid_amount với tổng transaction CONFIRMED (không tự UPDATE)
        SELECT COUNT(*)
        INTO v_contradicting_rows
        FROM public.invoices i
        CROSS JOIN LATERAL (
            SELECT COALESCE(SUM(t.amount), 0.00) AS confirmed_sum
            FROM public.transactions t
            WHERE t.invoice_id = i.invoice_id
              AND t.status = 'CONFIRMED'
        ) tx
        WHERE (i.status IN ('UNPAID', 'PARTIALLY_PAID', 'PAID') AND i.paid_amount <> tx.confirmed_sum)
           OR (i.status = 'PAID' AND (i.is_cleared = FALSE OR i.paid_amount <> i.final_amount))
           OR (i.status IN ('UNPAID', 'PARTIALLY_PAID') AND i.is_cleared = TRUE)
           OR (i.status = 'UNPAID' AND i.paid_amount <> 0)
           OR (i.status = 'PARTIALLY_PAID' AND (i.paid_amount <= 0 OR i.paid_amount >= i.final_amount));

        IF v_contradicting_rows > 0 THEN
            RAISE EXCEPTION 'MIGRATION-028: replay detected % inconsistent invoice/payment rows; refusing to auto-mutate', v_contradicting_rows;
        END IF;
    END IF;
END $$;

COMMIT;
