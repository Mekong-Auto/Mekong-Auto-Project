ALTER TABLE public.customer_vehicles
    ADD COLUMN IF NOT EXISTS customer_name VARCHAR(160),
    ADD COLUMN IF NOT EXISTS customer_phone VARCHAR(20);

ALTER TABLE public.service_appointments
    ADD COLUMN IF NOT EXISTS checked_in_at TIMESTAMP(3) WITHOUT TIME ZONE;

ALTER TABLE public.job_cards
    ADD COLUMN IF NOT EXISTS appointment_id UUID;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'fk_job_cards_appointment'
          AND conrelid = 'public.job_cards'::regclass
    ) THEN
        ALTER TABLE public.job_cards
            ADD CONSTRAINT fk_job_cards_appointment
            FOREIGN KEY (appointment_id)
            REFERENCES public.service_appointments(appointment_id);
    END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS ux_job_cards_appointment_id
    ON public.job_cards(appointment_id)
    WHERE appointment_id IS NOT NULL;

ALTER TABLE public.job_cards
    DROP CONSTRAINT IF EXISTS ck_job_cards_fuel_level;

ALTER TABLE public.job_cards
    ADD CONSTRAINT ck_job_cards_fuel_level
    CHECK (fuel_level IN ('FULL', 'THREE_QUARTER', 'HALF', 'QUARTER', 'EMPTY'));

ALTER TABLE public.workshop_personnel
    ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE;

UPDATE public.customer_vehicles
SET customer_name = CASE customer_id
        WHEN '11111111-1111-4111-8111-111111111201' THEN 'Nguyễn Văn An'
        WHEN '11111111-1111-4111-8111-111111111202' THEN 'Trần Thị Bích Ngọc'
        ELSE customer_name
    END,
    customer_phone = CASE customer_id
        WHEN '11111111-1111-4111-8111-111111111201' THEN '0908111222'
        WHEN '11111111-1111-4111-8111-111111111202' THEN '0919333444'
        ELSE customer_phone
    END
WHERE customer_id IN (
    '11111111-1111-4111-8111-111111111201',
    '11111111-1111-4111-8111-111111111202'
);
