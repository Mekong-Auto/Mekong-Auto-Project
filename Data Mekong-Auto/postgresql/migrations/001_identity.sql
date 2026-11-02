ALTER TABLE public.users
    ADD COLUMN IF NOT EXISTS department VARCHAR(32) NULL,
    ADD COLUMN IF NOT EXISTS must_change_password BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE public.users
    DROP CONSTRAINT IF EXISTS CK_users_department;

ALTER TABLE public.users
    ADD CONSTRAINT CK_users_department
    CHECK (department IS NULL OR department IN ('SALES', 'SERVICE', 'PARTS', 'FINANCE', 'ADMIN'));
