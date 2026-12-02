ALTER TABLE public.workshop_personnel
    ADD COLUMN IF NOT EXISTS login_username VARCHAR(64);

CREATE UNIQUE INDEX IF NOT EXISTS uq_workshop_personnel_login_username
    ON public.workshop_personnel(login_username)
    WHERE login_username IS NOT NULL;
