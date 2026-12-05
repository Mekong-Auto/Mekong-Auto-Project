-- Persist the Lead contact address independently until explicit Customer conversion.
BEGIN;

DO $$
DECLARE
    v_relid REGCLASS;
    v_column_type TEXT;
    v_column_not_null BOOLEAN;
BEGIN
    IF current_database() <> 'mekong_sales' THEN
        RAISE EXCEPTION 'MIGRATION-022: wrong database %, expected mekong_sales', current_database();
    END IF;

    v_relid := to_regclass('public.leads');
    IF v_relid IS NULL THEN
        RAISE EXCEPTION 'MIGRATION-022: public.leads table does not exist';
    END IF;

    SELECT format_type(a.atttypid, a.atttypmod), a.attnotnull
    INTO v_column_type, v_column_not_null
    FROM pg_attribute a
    WHERE a.attrelid = v_relid
      AND a.attname = 'contact_address'
      AND a.attnum > 0
      AND NOT a.attisdropped;

    IF NOT FOUND THEN
        ALTER TABLE public.leads ADD COLUMN contact_address VARCHAR(500) NULL;
    ELSIF v_column_type <> 'character varying(500)' OR v_column_not_null THEN
        RAISE EXCEPTION 'MIGRATION-022: invalid contact_address definition (type %, not-null %)',
            v_column_type, v_column_not_null;
    END IF;
END
$$;

COMMIT;
