BEGIN;

CREATE TABLE IF NOT EXISTS public.workshop_business_hours (
    weekday SMALLINT PRIMARY KEY CHECK (weekday BETWEEN 1 AND 7),
    is_open BOOLEAN NOT NULL,
    open_at TIME WITHOUT TIME ZONE,
    close_at TIME WITHOUT TIME ZONE,
    CHECK (
        (is_open AND open_at IS NOT NULL AND close_at IS NOT NULL AND close_at > open_at)
        OR (NOT is_open AND open_at IS NULL AND close_at IS NULL)
    )
);

INSERT INTO public.workshop_business_hours (weekday, is_open, open_at, close_at)
VALUES
    (1, TRUE,  '08:00', '17:30'),
    (2, TRUE,  '08:00', '17:30'),
    (3, TRUE,  '08:00', '17:30'),
    (4, TRUE,  '08:00', '17:30'),
    (5, TRUE,  '08:00', '17:30'),
    (6, TRUE,  '08:00', '17:30'),
    (7, FALSE, NULL, NULL)
ON CONFLICT (weekday) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.workshop_holidays (
    holiday_date DATE PRIMARY KEY,
    name VARCHAR(160) NOT NULL
);

CREATE TABLE IF NOT EXISTS public.appointment_history (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    appointment_id UUID NOT NULL
        REFERENCES public.service_appointments(appointment_id) ON DELETE CASCADE,
    event_type VARCHAR(24) NOT NULL,
    previous_status VARCHAR(24),
    new_status VARCHAR(24),
    previous_scheduled_time TIMESTAMP(3) WITHOUT TIME ZONE,
    new_scheduled_time TIMESTAMP(3) WITHOUT TIME ZONE,
    actor_identifier VARCHAR(128) NOT NULL,
    actor_role VARCHAR(32) NOT NULL,
    reason VARCHAR(1000),
    changed_at TIMESTAMP(3) WITHOUT TIME ZONE NOT NULL
        DEFAULT (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Ho_Chi_Minh')
);

CREATE INDEX IF NOT EXISTS ix_appointment_history_appointment_changed
    ON public.appointment_history (appointment_id, changed_at, id);

ALTER TABLE public.service_appointments
    ADD COLUMN IF NOT EXISTS estimated_duration_minutes INTEGER NOT NULL DEFAULT 30;

ALTER TABLE public.service_appointments
    ALTER COLUMN status TYPE VARCHAR(24);

ALTER TABLE public.service_appointments
    DROP CONSTRAINT IF EXISTS service_appointments_status_check;

CREATE TEMPORARY TABLE workshop_legacy_appointment_states ON COMMIT DROP AS
SELECT appointment_id, status AS previous_status, scheduled_time AS previous_scheduled_time
FROM public.service_appointments;

UPDATE public.service_appointments
SET status = CASE
    WHEN status IN ('BOOKED', 'RESCHEDULED') THEN 'PENDING_CONFIRMATION'
    ELSE status
END;

INSERT INTO public.appointment_history (
    appointment_id, event_type, previous_status, new_status,
    previous_scheduled_time, new_scheduled_time, actor_identifier, actor_role, reason
)
SELECT appointment_id, 'MIGRATED', workshop_legacy_appointment_states.previous_status,
       service_appointments.status, workshop_legacy_appointment_states.previous_scheduled_time,
       service_appointments.scheduled_time,
       'migration-021', 'SYSTEM', 'Preserved legacy appointment during state migration'
FROM public.service_appointments
JOIN workshop_legacy_appointment_states USING (appointment_id)
WHERE workshop_legacy_appointment_states.previous_status IN ('BOOKED', 'RESCHEDULED')
  AND NOT EXISTS (
    SELECT 1
    FROM public.appointment_history history
    WHERE history.appointment_id = service_appointments.appointment_id
      AND history.event_type = 'MIGRATED'
);

ALTER TABLE public.service_appointments
    ADD CONSTRAINT service_appointments_status_check
    CHECK (status IN (
        'PENDING_CONFIRMATION', 'CONFIRMED', 'ARRIVED', 'CANCELLED', 'NO_SHOW'
    ));

ALTER TABLE public.service_appointments
    DROP CONSTRAINT IF EXISTS ck_service_appointments_duration;

ALTER TABLE public.service_appointments
    ADD CONSTRAINT ck_service_appointments_duration
    CHECK (estimated_duration_minutes >= 30 AND estimated_duration_minutes % 30 = 0);

CREATE TABLE IF NOT EXISTS public.appointment_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    appointment_id UUID NOT NULL
        REFERENCES public.service_appointments(appointment_id) ON DELETE CASCADE,
    item_type VARCHAR(24) NOT NULL
        CHECK (item_type IN ('MAINTENANCE_PACKAGE', 'OPERATION')),
    item_code VARCHAR(64) NOT NULL,
    name_snapshot VARCHAR(128) NOT NULL,
    estimated_duration_minutes INTEGER NOT NULL
        CHECK (estimated_duration_minutes >= 30),
    created_at TIMESTAMP(3) WITHOUT TIME ZONE NOT NULL
        DEFAULT (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Ho_Chi_Minh')
);

CREATE INDEX IF NOT EXISTS ix_appointment_items_appointment
    ON public.appointment_items (appointment_id);

CREATE INDEX IF NOT EXISTS ix_service_appointments_schedule_status
    ON public.service_appointments (scheduled_time, status);

COMMIT;
