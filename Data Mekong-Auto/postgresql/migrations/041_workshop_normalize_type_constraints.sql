BEGIN;

ALTER TABLE public.service_appointments
    DROP CONSTRAINT IF EXISTS service_appointments_appointment_type_check;

ALTER TABLE public.service_appointments
    ADD CONSTRAINT service_appointments_appointment_type_check
    CHECK (appointment_type IN (
        'PERIODIC_MAINTENANCE',
        'RECALL',
        'GENERAL_REPAIR',
        'INSPECTION_PACKAGE',
        'WARRANTY_CLAIM',
        'RECALL_SERVICE'
    ));

ALTER TABLE public.job_cards
    DROP CONSTRAINT IF EXISTS ck_job_cards_service_type;

ALTER TABLE public.job_cards
    ADD CONSTRAINT ck_job_cards_service_type
    CHECK (service_type IN (
        'PERIODIC_MAINTENANCE',
        'GENERAL_REPAIR',
        'BODY_PAINT',
        'RECALL_SERVICE',
        'WARRANTY_CLAIM',
        'INSPECTION_PACKAGE'
    ));

COMMIT;
