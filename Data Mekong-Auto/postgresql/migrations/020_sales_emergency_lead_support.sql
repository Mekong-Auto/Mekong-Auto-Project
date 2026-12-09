-- =============================================================================
-- Migration 020: Emergency Lead Support (P25)
-- - Allow unassigned leads (assigned_sales_staff_id NULL)
-- - Add standalone/snapshot contact columns on public.leads
-- - Strict pre-DDL catalog validation (type, nullability, default/generated/identity)
-- - Single transaction: any guard failure raises P0001 and rolls back cleanly
-- - Does NOT backfill or modify existing rows
-- =============================================================================

BEGIN;

DO $$
DECLARE
    v_relid REGCLASS;
    v_staff_type TEXT;
    v_staff_identity "char";
    v_staff_generated "char";
    v_present_count INT;
    v_bad_cols TEXT;
BEGIN
    IF current_database() <> 'mekong_sales' THEN
        RAISE EXCEPTION 'MIGRATION-020: wrong database %, expected mekong_sales', current_database();
    END IF;

    v_relid := to_regclass('public.leads');
    IF v_relid IS NULL THEN
        RAISE EXCEPTION 'MIGRATION-020: public.leads table does not exist';
    END IF;

    -- Verify assigned_sales_staff_id is UUID (NOT NULL before upgrade or nullable after)
    SELECT format_type(a.atttypid, a.atttypmod), a.attidentity, a.attgenerated
    INTO v_staff_type, v_staff_identity, v_staff_generated
    FROM pg_attribute a
    WHERE a.attrelid = v_relid
      AND a.attname = 'assigned_sales_staff_id'
      AND a.attnum > 0
      AND NOT a.attisdropped;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'MIGRATION-020: public.leads.assigned_sales_staff_id does not exist';
    END IF;
    IF v_staff_type <> 'uuid' OR v_staff_identity <> '' OR v_staff_generated <> '' THEN
        RAISE EXCEPTION 'MIGRATION-020: invalid assigned_sales_staff_id definition (type=%, identity=%, generated=%)',
            v_staff_type, v_staff_identity, v_staff_generated;
    END IF;

    -- Pre-DDL check on the 3 contact columns: either 0 present (upgrade) or all 3 exact match (replay/fresh)
    WITH expected(col_name, expected_type) AS (
        VALUES
            ('contact_full_name', 'character varying(160)'),
            ('contact_phone',     'character varying(20)'),
            ('contact_email',     'character varying(128)')
    ),
    actual AS (
        SELECT a.attname,
               format_type(a.atttypid, a.atttypmod) AS actual_type,
               a.attnotnull,
               a.attidentity,
               a.attgenerated,
               EXISTS (
                   SELECT 1 FROM pg_attrdef d
                   WHERE d.adrelid = a.attrelid AND d.adnum = a.attnum
               ) AS has_default
        FROM pg_attribute a
        WHERE a.attrelid = v_relid
          AND a.attname IN ('contact_full_name', 'contact_phone', 'contact_email')
          AND a.attnum > 0
          AND NOT a.attisdropped
    )
    SELECT COUNT(ac.attname),
           string_agg(
               CASE
                   WHEN ac.attname IS NULL THEN NULL
                   WHEN ac.actual_type <> ex.expected_type
                     OR ac.attnotnull
                     OR ac.attidentity <> ''
                     OR ac.attgenerated <> ''
                     OR ac.has_default
                   THEN format('%s(type=%s,notnull=%s,id=%s,gen=%s,def=%s)',
                               ac.attname, ac.actual_type, ac.attnotnull, ac.attidentity, ac.attgenerated, ac.has_default)
                   ELSE NULL
               END,
               ', ' ORDER BY ex.col_name
           )
    INTO v_present_count, v_bad_cols
    FROM expected ex
    LEFT JOIN actual ac ON ac.attname = ex.col_name;

    IF v_bad_cols IS NOT NULL THEN
        RAISE EXCEPTION 'MIGRATION-020: invalid contact column definition on public.leads: %', v_bad_cols;
    END IF;

    IF v_present_count NOT IN (0, 3) THEN
        RAISE EXCEPTION 'MIGRATION-020: partial contact columns on public.leads (found % of 3)', v_present_count;
    END IF;

    IF v_present_count = 0 THEN
        ALTER TABLE public.leads
            ADD COLUMN contact_full_name VARCHAR(160) NULL,
            ADD COLUMN contact_phone VARCHAR(20) NULL,
            ADD COLUMN contact_email VARCHAR(128) NULL;
    END IF;

    IF EXISTS (
        SELECT 1
        FROM pg_attribute a
        WHERE a.attrelid = v_relid
          AND a.attname = 'assigned_sales_staff_id'
          AND a.attnum > 0
          AND NOT a.attisdropped
          AND a.attnotnull
    ) THEN
        ALTER TABLE public.leads ALTER COLUMN assigned_sales_staff_id DROP NOT NULL;
    END IF;

    -- Post-DDL verification
    IF EXISTS (
        SELECT 1
        FROM pg_attribute a
        WHERE a.attrelid = v_relid
          AND a.attname = 'assigned_sales_staff_id'
          AND a.attnum > 0
          AND NOT a.attisdropped
          AND a.attnotnull
    ) THEN
        RAISE EXCEPTION 'MIGRATION-020: assigned_sales_staff_id is still NOT NULL';
    END IF;
END
$$;

COMMIT;
