-- Keep customers created or converted by a sales staff member visible to that owner.
BEGIN;

DO $$
DECLARE
    v_relid REGCLASS;
    v_col_type TEXT;
    v_not_null BOOLEAN;
BEGIN
    IF current_database() <> 'mekong_sales' THEN
        RAISE EXCEPTION 'MIGRATION-024: wrong database %, expected mekong_sales', current_database();
    END IF;

    v_relid := to_regclass('public.customers');
    IF v_relid IS NULL THEN
        RAISE EXCEPTION 'MIGRATION-024: public.customers table does not exist';
    END IF;

    SELECT format_type(a.atttypid, a.atttypmod), a.attnotnull
    INTO v_col_type, v_not_null
    FROM pg_attribute a
    WHERE a.attrelid = v_relid
      AND a.attname = 'sales_staff_id'
      AND a.attnum > 0
      AND NOT a.attisdropped;
    IF NOT FOUND THEN
        ALTER TABLE public.customers ADD COLUMN sales_staff_id UUID NULL;
    ELSIF v_col_type <> 'uuid' OR v_not_null THEN
        RAISE EXCEPTION 'MIGRATION-024: invalid sales_staff_id (type %, not-null %)', v_col_type, v_not_null;
    END IF;

    CREATE INDEX IF NOT EXISTS idx_customers_sales_staff_id
        ON public.customers(sales_staff_id);
END
$$;

COMMIT;
