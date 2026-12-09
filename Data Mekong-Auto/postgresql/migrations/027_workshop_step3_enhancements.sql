BEGIN;

DO $$
DECLARE
    constraint_name TEXT;
BEGIN
    FOR constraint_name IN
        SELECT conname
        FROM pg_constraint
        WHERE conrelid = 'public.reception_intake_photos'::regclass
          AND contype = 'c'
          AND pg_get_constraintdef(oid) ILIKE '%content_type%'
    LOOP
        EXECUTE format(
            'ALTER TABLE public.reception_intake_photos DROP CONSTRAINT %I',
            constraint_name
        );
    END LOOP;
END $$;

ALTER TABLE public.reception_intake_photos
    ADD CONSTRAINT ck_reception_intake_photos_content_type
    CHECK (content_type IN ('image/jpeg', 'image/png', 'image/webp'));

ALTER TABLE public.service_appointments
    ADD COLUMN IF NOT EXISTS early_minutes INTEGER,
    ADD COLUMN IF NOT EXISTS late_minutes INTEGER,
    ADD COLUMN IF NOT EXISTS punctuality_status VARCHAR(16);

ALTER TABLE public.appointment_history
    ADD COLUMN IF NOT EXISTS early_minutes INTEGER,
    ADD COLUMN IF NOT EXISTS late_minutes INTEGER,
    ADD COLUMN IF NOT EXISTS punctuality_status VARCHAR(16);

ALTER TABLE public.service_appointments
    DROP CONSTRAINT IF EXISTS ck_service_appointments_early_minutes,
    DROP CONSTRAINT IF EXISTS ck_service_appointments_late_minutes,
    DROP CONSTRAINT IF EXISTS ck_service_appointments_punctuality_status;

ALTER TABLE public.service_appointments
    ADD CONSTRAINT ck_service_appointments_early_minutes
        CHECK (early_minutes IS NULL OR early_minutes >= 0),
    ADD CONSTRAINT ck_service_appointments_late_minutes
        CHECK (late_minutes IS NULL OR late_minutes >= 0),
    ADD CONSTRAINT ck_service_appointments_punctuality_status
        CHECK (punctuality_status IS NULL OR punctuality_status IN ('EARLY', 'ON_TIME', 'LATE'));

ALTER TABLE public.appointment_history
    DROP CONSTRAINT IF EXISTS ck_appointment_history_early_minutes,
    DROP CONSTRAINT IF EXISTS ck_appointment_history_late_minutes,
    DROP CONSTRAINT IF EXISTS ck_appointment_history_punctuality_status;

ALTER TABLE public.appointment_history
    ADD CONSTRAINT ck_appointment_history_early_minutes
        CHECK (early_minutes IS NULL OR early_minutes >= 0),
    ADD CONSTRAINT ck_appointment_history_late_minutes
        CHECK (late_minutes IS NULL OR late_minutes >= 0),
    ADD CONSTRAINT ck_appointment_history_punctuality_status
        CHECK (punctuality_status IS NULL OR punctuality_status IN ('EARLY', 'ON_TIME', 'LATE'));

COMMIT;
