-- Compatible with both Identity v2 (BAN_GIAM_DOC..CNTT, VARCHAR(64)) and legacy (SALES..ADMIN, VARCHAR(32)).
BEGIN;

DO $$
BEGIN
    IF current_database() <> 'mekong_identity' THEN
        RAISE EXCEPTION '001_identity.sql must run on database mekong_identity (actual: %)', current_database();
    END IF;

    IF to_regclass('public.users') IS NULL THEN
        RAISE EXCEPTION '001_identity.sql requires existing table public.users; run 01_identity.sql first on a fresh database';
    END IF;
END $$;

ALTER TABLE public.users
    ADD COLUMN IF NOT EXISTS department VARCHAR(64) NULL,
    ADD COLUMN IF NOT EXISTS must_change_password BOOLEAN NOT NULL DEFAULT FALSE;

DO $$
DECLARE
    v_data_type text;
    v_max_len integer;
BEGIN
    SELECT data_type, character_maximum_length
      INTO v_data_type, v_max_len
      FROM information_schema.columns
     WHERE table_schema = 'public'
       AND table_name = 'users'
       AND column_name = 'department';

    IF v_data_type = 'character varying' AND v_max_len IS NOT NULL AND v_max_len < 64 THEN
        ALTER TABLE public.users ALTER COLUMN department TYPE VARCHAR(64);
    END IF;
END $$;

ALTER TABLE public.users
    DROP CONSTRAINT IF EXISTS ck_users_department;

ALTER TABLE public.users
    ADD CONSTRAINT ck_users_department
    CHECK (department IS NULL OR department IN (
        'BAN_GIAM_DOC', 'KINH_DOANH', 'DICH_VU_XUONG', 'KHO_XE', 'KHO_PHU_TUNG', 'TAI_CHINH', 'CNTT',
        'SALES', 'SERVICE', 'PARTS', 'FINANCE', 'ADMIN'
    ));

COMMIT;
