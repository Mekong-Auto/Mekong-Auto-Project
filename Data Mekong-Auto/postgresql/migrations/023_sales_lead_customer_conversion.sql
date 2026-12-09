-- Record explicit Lead -> Customer conversion metadata idempotently.
BEGIN;

DO $$
DECLARE
    v_relid REGCLASS;
    v_col_type TEXT;
    v_not_null BOOLEAN;
BEGIN
    IF current_database() <> 'mekong_sales' THEN
        RAISE EXCEPTION 'MIGRATION-023: wrong database %, expected mekong_sales', current_database();
    END IF;

    v_relid := to_regclass('public.leads');
    IF v_relid IS NULL THEN
        RAISE EXCEPTION 'MIGRATION-023: public.leads table does not exist';
    END IF;

    SELECT format_type(a.atttypid, a.atttypmod), a.attnotnull
    INTO v_col_type, v_not_null
    FROM pg_attribute a
    WHERE a.attrelid = v_relid
      AND a.attname = 'customer_converted_at'
      AND a.attnum > 0
      AND NOT a.attisdropped;
    IF NOT FOUND THEN
        ALTER TABLE public.leads ADD COLUMN customer_converted_at TIMESTAMPTZ NULL;
    ELSIF v_col_type <> 'timestamp with time zone' OR v_not_null THEN
        RAISE EXCEPTION 'MIGRATION-023: invalid customer_converted_at (type %, not-null %)', v_col_type, v_not_null;
    END IF;

    SELECT format_type(a.atttypid, a.atttypmod), a.attnotnull
    INTO v_col_type, v_not_null
    FROM pg_attribute a
    WHERE a.attrelid = v_relid
      AND a.attname = 'customer_converted_by'
      AND a.attnum > 0
      AND NOT a.attisdropped;
    IF NOT FOUND THEN
        ALTER TABLE public.leads ADD COLUMN customer_converted_by UUID NULL;
    ELSIF v_col_type <> 'uuid' OR v_not_null THEN
        RAISE EXCEPTION 'MIGRATION-023: invalid customer_converted_by (type %, not-null %)', v_col_type, v_not_null;
    END IF;
END
$$;

COMMIT;
