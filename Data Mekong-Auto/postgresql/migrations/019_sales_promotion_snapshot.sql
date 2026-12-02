-- =============================================================================
-- Migration 019: P24 Promotion Snapshot on public.sales_quotations
-- & Guarded Legacy Seed Pause (TMV-HEV-2026)
--
-- Derived from B2-verified SQL (SHA-256: 1949D9AC2D9F03F4A29AF50CEC9FD9A1B3BB09D317C50A617250476AF81072DA)
-- Supports:
--   1. Legacy schema (no P24 columns yet) -> applies DDL cleanly.
--   2. Target schema already applied (e.g. fresh 03_sales.sql or replay) -> skips all DDL.
--   3. Partial or mismatched schema -> aborts before any DDL.
--   4. Guarded seed update: pauses legacy TMV-HEV-2026 only if still ACTIVE with non-standard terms.
-- =============================================================================

BEGIN;

DO $$
DECLARE
    v_promo_pk_attnum SMALLINT;
    v_qid_promo_attnum SMALLINT;
    v_existing_cols INT;
    v_exact_cols INT;
    v_existing_cons INT;
    v_exact_cons INT;
    v_has_idx BOOLEAN;
    v_exact_idx BOOLEAN;

    -- Canonical strings aligned with PostgreSQL 17 pg_get_constraintdef(..., true)
    c_chk_non_neg CONSTANT TEXT := 'CHECK (promotion_discount_amount >= 0::numeric)';
    c_chk_le_total CONSTANT TEXT := 'CHECK (promotion_discount_amount <= discount_amount)';
    c_chk_le_base CONSTANT TEXT := 'CHECK (promotion_discount_amount <= base_price)';
    c_chk_snapshot CONSTANT TEXT := $chk$CHECK (COALESCE(promotion_snapshot IS NULL AND promotion_id IS NULL AND promotion_code_snapshot IS NULL AND promotion_applied_at IS NULL AND promotion_discount_amount = 0.00 OR promotion_snapshot IS NOT NULL AND jsonb_typeof(promotion_snapshot) = 'object'::text AND promotion_code_snapshot IS NOT NULL AND length(btrim(promotion_code_snapshot::text)) >= 1 AND length(btrim(promotion_code_snapshot::text)) <= 50 AND promotion_applied_at IS NOT NULL AND promotion_discount_amount = discount_amount AND promotion_discount_amount <= base_price AND jsonb_typeof(promotion_snapshot -> 'schemaVersion'::text) = 'number'::text AND (promotion_snapshot ->> 'schemaVersion'::text) = '1'::text AND jsonb_typeof(promotion_snapshot -> 'promotionId'::text) = 'string'::text AND (promotion_snapshot ->> 'promotionId'::text) ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'::text AND (promotion_id IS NULL OR promotion_id = ((promotion_snapshot ->> 'promotionId'::text)::uuid)) AND jsonb_typeof(promotion_snapshot -> 'promotionCode'::text) = 'string'::text AND (promotion_snapshot ->> 'promotionCode'::text) = promotion_code_snapshot::text AND jsonb_typeof(promotion_snapshot -> 'promotionName'::text) = 'string'::text AND length(btrim(promotion_snapshot ->> 'promotionName'::text)) >= 1 AND length(btrim(promotion_snapshot ->> 'promotionName'::text)) <= 160 AND jsonb_typeof(promotion_snapshot -> 'discountType'::text) = 'string'::text AND ((promotion_snapshot ->> 'discountType'::text) = ANY (ARRAY['AMOUNT'::text, 'PERCENT'::text])) AND jsonb_typeof(promotion_snapshot -> 'discountValue'::text) = 'number'::text AND jsonb_typeof(promotion_snapshot -> 'termsApplied'::text) = 'object'::text AND jsonb_typeof(promotion_snapshot -> 'variantId'::text) = 'number'::text AND (promotion_snapshot ->> 'variantId'::text) ~ '^[1-9][0-9]*$'::text AND ((promotion_snapshot ->> 'variantId'::text)::integer) = variant_id AND jsonb_typeof(promotion_snapshot -> 'modelCode'::text) = 'string'::text AND length(btrim(promotion_snapshot ->> 'modelCode'::text)) > 0 AND jsonb_typeof(promotion_snapshot -> 'basePrice'::text) = 'number'::text AND ((promotion_snapshot ->> 'basePrice'::text))::numeric(15,2) = base_price AND ((promotion_snapshot ->> 'basePrice'::text)::numeric) = base_price AND jsonb_typeof(promotion_snapshot -> 'discountAmount'::text) = 'number'::text AND ((promotion_snapshot ->> 'discountAmount'::text))::numeric(15,2) = promotion_discount_amount AND ((promotion_snapshot ->> 'discountAmount'::text)::numeric) = promotion_discount_amount AND jsonb_typeof(promotion_snapshot -> 'appliedAt'::text) = 'string'::text AND length(btrim(promotion_snapshot ->> 'appliedAt'::text)) > 0, false))$chk$;
BEGIN
    IF current_database() <> 'mekong_sales' THEN
        RAISE EXCEPTION 'MIGRATION-019: wrong database %, expected mekong_sales', current_database();
    END IF;

    IF to_regclass('public.sales_quotations') IS NULL OR to_regclass('public.promotions') IS NULL THEN
        RAISE EXCEPTION 'MIGRATION-019: missing required tables public.sales_quotations or public.promotions';
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'sales_quotations'
          AND column_name = 'discount_amount' AND udt_name = 'numeric'
          AND numeric_precision = 15 AND numeric_scale = 2 AND is_nullable = 'NO'
    ) OR NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'sales_quotations'
          AND column_name = 'base_price' AND udt_name = 'numeric'
          AND numeric_precision = 15 AND numeric_scale = 2 AND is_nullable = 'NO'
    ) OR NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'sales_quotations'
          AND column_name = 'variant_id' AND udt_name = 'int4' AND is_nullable = 'NO'
    ) THEN
        RAISE EXCEPTION 'MIGRATION-019: prerequisite columns on public.sales_quotations mismatch';
    END IF;

    SELECT a.attnum INTO v_promo_pk_attnum
    FROM pg_constraint c
    JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = c.conkey[1]
    WHERE c.conrelid = 'public.promotions'::regclass
      AND c.contype = 'p'
      AND array_length(c.conkey, 1) = 1
      AND a.attname = 'promotion_id';

    IF v_promo_pk_attnum IS NULL THEN
        RAISE EXCEPTION 'MIGRATION-019: prerequisite PK on public.promotions(promotion_id) missing';
    END IF;

    SELECT COUNT(*) INTO v_existing_cols
    FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'sales_quotations'
      AND column_name IN ('promotion_id','promotion_code_snapshot','promotion_discount_amount','promotion_applied_at','promotion_snapshot');

    SELECT COUNT(*) INTO v_exact_cols
    FROM pg_attribute a
    JOIN information_schema.columns c
      ON c.table_schema = 'public' AND c.table_name = 'sales_quotations' AND c.column_name = a.attname
    LEFT JOIN pg_attrdef d ON d.adrelid = a.attrelid AND d.adnum = a.attnum
    WHERE a.attrelid = 'public.sales_quotations'::regclass
      AND NOT a.attisdropped
      AND a.attidentity = ''
      AND a.attgenerated = ''
      AND (
          (a.attname = 'promotion_id' AND c.udt_name = 'uuid' AND c.is_nullable = 'YES' AND d.adbin IS NULL)
          OR (a.attname = 'promotion_code_snapshot' AND c.udt_name = 'varchar' AND c.character_maximum_length = 50 AND c.is_nullable = 'YES' AND d.adbin IS NULL)
          OR (a.attname = 'promotion_discount_amount' AND c.udt_name = 'numeric' AND c.numeric_precision = 15 AND c.numeric_scale = 2 AND c.is_nullable = 'NO' AND pg_get_expr(d.adbin, d.adrelid) = '0.00')
          OR (a.attname = 'promotion_applied_at' AND c.udt_name = 'timestamptz' AND c.is_nullable = 'YES' AND d.adbin IS NULL)
          OR (a.attname = 'promotion_snapshot' AND c.udt_name = 'jsonb' AND c.is_nullable = 'YES' AND d.adbin IS NULL)
      );

    SELECT a.attnum INTO v_qid_promo_attnum
    FROM pg_attribute a
    WHERE a.attrelid = 'public.sales_quotations'::regclass AND a.attname = 'promotion_id' AND NOT a.attisdropped;

    SELECT COUNT(*) INTO v_existing_cons
    FROM pg_constraint
    WHERE conrelid = 'public.sales_quotations'::regclass
      AND conname IN (
          'fk_sales_quotations_promotion',
          'chk_sales_quotations_promo_discount_non_negative',
          'chk_sales_quotations_promo_discount_le_total',
          'chk_sales_quotations_promo_discount_le_base',
          'chk_sales_quotations_promo_snapshot_consistency'
      );

    SELECT COUNT(*) INTO v_exact_cons
    FROM pg_constraint c
    WHERE c.conrelid = 'public.sales_quotations'::regclass
      AND c.convalidated = TRUE
      AND (
          (c.conname = 'fk_sales_quotations_promotion'
           AND c.contype = 'f'
           AND c.confrelid = 'public.promotions'::regclass
           AND c.confdeltype = 'n'
           AND c.confupdtype = 'a'
           AND v_qid_promo_attnum IS NOT NULL
           AND (SELECT array_agg(k ORDER BY ord) FROM unnest(c.conkey) WITH ORDINALITY AS t(k, ord)) = ARRAY[v_qid_promo_attnum]
           AND (SELECT array_agg(k ORDER BY ord) FROM unnest(c.confkey) WITH ORDINALITY AS t(k, ord)) = ARRAY[v_promo_pk_attnum])
          OR (c.conname = 'chk_sales_quotations_promo_discount_non_negative' AND c.contype = 'c'
              AND pg_get_constraintdef(c.oid, true) = c_chk_non_neg)
          OR (c.conname = 'chk_sales_quotations_promo_discount_le_total' AND c.contype = 'c'
              AND pg_get_constraintdef(c.oid, true) = c_chk_le_total)
          OR (c.conname = 'chk_sales_quotations_promo_discount_le_base' AND c.contype = 'c'
              AND pg_get_constraintdef(c.oid, true) = c_chk_le_base)
          OR (c.conname = 'chk_sales_quotations_promo_snapshot_consistency' AND c.contype = 'c'
              AND pg_get_constraintdef(c.oid, true) = c_chk_snapshot)
      );

    SELECT EXISTS (
        SELECT 1 FROM pg_class ic
        JOIN pg_namespace n ON n.oid = ic.relnamespace
        WHERE n.nspname = 'public' AND ic.relname = 'idx_sales_quotations_promotion_id'
    ) INTO v_has_idx;

    SELECT EXISTS (
        SELECT 1 FROM pg_index i
        JOIN pg_class ic ON ic.oid = i.indexrelid
        JOIN pg_namespace n ON n.oid = ic.relnamespace
        JOIN pg_am am ON am.oid = ic.relam
        WHERE n.nspname = 'public'
          AND ic.relname = 'idx_sales_quotations_promotion_id'
          AND i.indrelid = 'public.sales_quotations'::regclass
          AND i.indisvalid = TRUE
          AND i.indisready = TRUE
          AND i.indisunique = FALSE
          AND am.amname = 'btree'
          AND i.indnkeyatts = 1
          AND i.indnatts = 1
          AND v_qid_promo_attnum IS NOT NULL
          AND (SELECT array_agg(k ORDER BY ord) FROM unnest(i.indkey) WITH ORDINALITY AS t(k, ord)) = ARRAY[v_qid_promo_attnum]
          AND pg_get_expr(i.indpred, i.indrelid) = '(promotion_id IS NOT NULL)'
    ) INTO v_exact_idx;

    IF v_existing_cols = 5 AND v_exact_cols = 5
       AND v_existing_cons = 5 AND v_exact_cons = 5
       AND v_has_idx AND v_exact_idx THEN
        RAISE NOTICE 'MIGRATION-019: promotion snapshot schema already verified; skipping all DDL.';
        RETURN;
    END IF;

    IF v_existing_cols <> 0 OR v_existing_cons <> 0 OR v_has_idx THEN
        RAISE EXCEPTION 'MIGRATION-019: partial or mismatched promotion schema detected (cols=%/%, cons=%/%, idx=%/%); aborting before DDL.',
            v_existing_cols, v_exact_cols, v_existing_cons, v_exact_cons, v_has_idx, v_exact_idx;
    END IF;

    EXECUTE $ddl$
        ALTER TABLE public.sales_quotations
            ADD COLUMN promotion_id UUID NULL,
            ADD COLUMN promotion_code_snapshot VARCHAR(50) NULL,
            ADD COLUMN promotion_discount_amount NUMERIC(15,2) NOT NULL DEFAULT 0.00,
            ADD COLUMN promotion_applied_at TIMESTAMPTZ NULL,
            ADD COLUMN promotion_snapshot JSONB NULL;
    $ddl$;

    EXECUTE $ddl$
        ALTER TABLE public.sales_quotations
            ADD CONSTRAINT fk_sales_quotations_promotion
                FOREIGN KEY (promotion_id) REFERENCES public.promotions(promotion_id) ON DELETE SET NULL,
            ADD CONSTRAINT chk_sales_quotations_promo_discount_non_negative
                CHECK (promotion_discount_amount >= 0),
            ADD CONSTRAINT chk_sales_quotations_promo_discount_le_total
                CHECK (promotion_discount_amount <= discount_amount),
            ADD CONSTRAINT chk_sales_quotations_promo_discount_le_base
                CHECK (promotion_discount_amount <= base_price),
            ADD CONSTRAINT chk_sales_quotations_promo_snapshot_consistency
                CHECK (
                    COALESCE(
                        (
                            promotion_snapshot IS NULL
                            AND promotion_id IS NULL
                            AND promotion_code_snapshot IS NULL
                            AND promotion_applied_at IS NULL
                            AND promotion_discount_amount = 0.00
                        )
                        OR
                        (
                            promotion_snapshot IS NOT NULL
                            AND jsonb_typeof(promotion_snapshot) = 'object'
                            AND promotion_code_snapshot IS NOT NULL
                            AND length(btrim(promotion_code_snapshot)) BETWEEN 1 AND 50
                            AND promotion_applied_at IS NOT NULL
                            AND promotion_discount_amount = discount_amount
                            AND promotion_discount_amount <= base_price
                            AND jsonb_typeof(promotion_snapshot->'schemaVersion') = 'number'
                            AND (promotion_snapshot->>'schemaVersion') = '1'
                            AND jsonb_typeof(promotion_snapshot->'promotionId') = 'string'
                            AND (promotion_snapshot->>'promotionId') ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
                            AND (promotion_id IS NULL OR promotion_id = (promotion_snapshot->>'promotionId')::uuid)
                            AND jsonb_typeof(promotion_snapshot->'promotionCode') = 'string'
                            AND (promotion_snapshot->>'promotionCode') = promotion_code_snapshot
                            AND jsonb_typeof(promotion_snapshot->'promotionName') = 'string'
                            AND length(btrim(promotion_snapshot->>'promotionName')) BETWEEN 1 AND 160
                            AND jsonb_typeof(promotion_snapshot->'discountType') = 'string'
                            AND (promotion_snapshot->>'discountType') IN ('AMOUNT', 'PERCENT')
                            AND jsonb_typeof(promotion_snapshot->'discountValue') = 'number'
                            AND jsonb_typeof(promotion_snapshot->'termsApplied') = 'object'
                            AND jsonb_typeof(promotion_snapshot->'variantId') = 'number'
                            AND (promotion_snapshot->>'variantId') ~ '^[1-9][0-9]*$'
                            AND (promotion_snapshot->>'variantId')::integer = variant_id
                            AND jsonb_typeof(promotion_snapshot->'modelCode') = 'string'
                            AND length(btrim(promotion_snapshot->>'modelCode')) > 0
                            AND jsonb_typeof(promotion_snapshot->'basePrice') = 'number'
                            AND (promotion_snapshot->>'basePrice')::numeric(15,2) = base_price
                            AND (promotion_snapshot->>'basePrice')::numeric = base_price
                            AND jsonb_typeof(promotion_snapshot->'discountAmount') = 'number'
                            AND (promotion_snapshot->>'discountAmount')::numeric(15,2) = promotion_discount_amount
                            AND (promotion_snapshot->>'discountAmount')::numeric = promotion_discount_amount
                            AND jsonb_typeof(promotion_snapshot->'appliedAt') = 'string'
                            AND length(btrim(promotion_snapshot->>'appliedAt')) > 0
                        ),
                        FALSE
                    )
                );
    $ddl$;

    EXECUTE $ddl$
        CREATE INDEX idx_sales_quotations_promotion_id
            ON public.sales_quotations(promotion_id)
            WHERE promotion_id IS NOT NULL;
    $ddl$;
END
$$;

-- Guarded seed update: pause legacy TMV-HEV-2026 only when it is still ACTIVE and lacks standard P24 terms
UPDATE public.promotions
SET status = 'PAUSED'
WHERE promotion_id = '60000001-0000-4000-8000-000000000001'::uuid
  AND promotion_code = 'TMV-HEV-2026'
  AND status = 'ACTIVE'
  AND CASE
          WHEN terms IS NULL OR jsonb_typeof(terms) <> 'object' THEN TRUE
          WHEN jsonb_typeof(terms -> 'schema_version') IS DISTINCT FROM 'number' THEN TRUE
          WHEN (terms ->> 'schema_version') IS DISTINCT FROM '1' THEN TRUE
          WHEN jsonb_typeof(terms -> 'applicable_variants') IS DISTINCT FROM 'array' THEN TRUE
          ELSE jsonb_array_length(terms -> 'applicable_variants') = 0
      END;

COMMIT;
