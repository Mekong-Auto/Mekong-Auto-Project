ALTER TABLE public.service_appointments
    ADD COLUMN IF NOT EXISTS request_mode VARCHAR(24);

UPDATE public.service_appointments
SET request_mode = CASE
    WHEN UPPER(COALESCE(note, '')) LIKE '%[CHỈ KIỂM TRA]%' THEN 'INSPECTION'
    WHEN UPPER(COALESCE(note, '')) LIKE '%[SỬA CHỮA THEO YÊU CẦU]%' THEN 'REPAIR_ON_REQUEST'
    ELSE request_mode
END
WHERE request_mode IS NULL;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'ck_service_appointments_request_mode'
          AND conrelid = 'public.service_appointments'::regclass
    ) THEN
        ALTER TABLE public.service_appointments
            ADD CONSTRAINT ck_service_appointments_request_mode
            CHECK (request_mode IS NULL OR request_mode IN ('INSPECTION', 'REPAIR_ON_REQUEST'));
    END IF;
END
$$;

CREATE TABLE IF NOT EXISTS public.appointment_reminders (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    appointment_id UUID NOT NULL
        REFERENCES public.service_appointments(appointment_id) ON DELETE CASCADE,
    channel VARCHAR(16) NOT NULL
        CHECK (channel IN ('PHONE', 'SMS', 'ZALO')),
    result VARCHAR(24) NOT NULL
        CHECK (result IN ('CONFIRMED', 'NO_ANSWER', 'CALLBACK_LATER', 'WRONG_NUMBER')),
    note VARCHAR(1000),
    reminded_by VARCHAR(128) NOT NULL,
    reminded_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS ix_appointment_reminders_appointment_reminded_at
    ON public.appointment_reminders (appointment_id, reminded_at DESC);

INSERT INTO public.service_operations
    (operation_code, name, category, standard_labor_hours, default_hourly_rate, model)
VALUES
    ('INSPECTION_FEE', 'Phí kiểm tra tổng quát', 'DIAGNOSTIC', 1.00, 350000.00, NULL)
ON CONFLICT (operation_code) DO UPDATE SET
    operation_code = EXCLUDED.operation_code;
