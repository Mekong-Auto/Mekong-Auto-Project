-- Allow test-drive appointments to belong to an active Lead before Customer conversion.
BEGIN;

DO $$
DECLARE
    v_relid REGCLASS;
    v_customer_type TEXT;
    v_customer_not_null BOOLEAN;
BEGIN
    IF current_database() <> 'mekong_sales' THEN
        RAISE EXCEPTION 'MIGRATION-021: wrong database %, expected mekong_sales', current_database();
    END IF;

    v_relid := to_regclass('public.test_drive_appointments');
    IF v_relid IS NULL THEN
        RAISE EXCEPTION 'MIGRATION-021: public.test_drive_appointments table does not exist';
    END IF;

    SELECT format_type(a.atttypid, a.atttypmod), a.attnotnull
    INTO v_customer_type, v_customer_not_null
    FROM pg_attribute a
    WHERE a.attrelid = v_relid
      AND a.attname = 'customer_id'
      AND a.attnum > 0
      AND NOT a.attisdropped;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'MIGRATION-021: customer_id column does not exist';
    END IF;
    IF v_customer_type <> 'uuid' THEN
        RAISE EXCEPTION 'MIGRATION-021: invalid customer_id type %', v_customer_type;
    END IF;

    IF v_customer_not_null THEN
        ALTER TABLE public.test_drive_appointments ALTER COLUMN customer_id DROP NOT NULL;
    END IF;

    IF EXISTS (
        SELECT 1
        FROM pg_attribute a
        WHERE a.attrelid = v_relid
          AND a.attname = 'customer_id'
          AND a.attnum > 0
          AND NOT a.attisdropped
          AND a.attnotnull
    ) THEN
        RAISE EXCEPTION 'MIGRATION-021: customer_id is still NOT NULL';
    END IF;
END
$$;

COMMIT;
