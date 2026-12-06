BEGIN;

CREATE SEQUENCE IF NOT EXISTS public.workshop_reception_code_seq;

CREATE TABLE IF NOT EXISTS public.receptions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    reception_code VARCHAR(32) NOT NULL UNIQUE,
    reception_type VARCHAR(16) NOT NULL
        CHECK (reception_type IN ('APPOINTMENT', 'WALK_IN')),
    appointment_id UUID UNIQUE
        REFERENCES public.service_appointments(appointment_id) ON DELETE RESTRICT,
    vin VARCHAR(17) NOT NULL
        REFERENCES public.customer_vehicles(vin) ON UPDATE CASCADE ON DELETE RESTRICT,
    customer_id UUID NOT NULL,
    status VARCHAR(16) NOT NULL DEFAULT 'CHECKING'
        CHECK (status IN ('CHECKING', 'WAITING', 'RECEIVED', 'CANCELLED')),
    check_in_note TEXT,
    handed_over_by VARCHAR(160),
    safety_warning_flag BOOLEAN NOT NULL DEFAULT FALSE,
    safety_note TEXT,
    exterior_checklist JSONB NOT NULL DEFAULT '[]'::jsonb
        CHECK (jsonb_typeof(exterior_checklist) = 'array'),
    interior_note TEXT,
    odometer_at_reception INTEGER CHECK (odometer_at_reception IS NULL OR odometer_at_reception >= 0),
    fuel_level VARCHAR(16)
        CHECK (fuel_level IS NULL OR fuel_level IN ('FULL', 'THREE_QUARTER', 'HALF', 'QUARTER', 'EMPTY')),
    additional_damage_note TEXT,
    created_by VARCHAR(128) NOT NULL,
    customer_acknowledged BOOLEAN NOT NULL DEFAULT FALSE,
    customer_acknowledged_by VARCHAR(128),
    customer_acknowledged_at TIMESTAMP(3) WITHOUT TIME ZONE,
    received_at TIMESTAMP(3) WITHOUT TIME ZONE,
    received_by VARCHAR(128),
    cancelled_at TIMESTAMP(3) WITHOUT TIME ZONE,
    cancelled_by VARCHAR(128),
    cancellation_reason VARCHAR(1000),
    vehicle_updated_at TIMESTAMP(3) WITHOUT TIME ZONE,
    vehicle_updated_by VARCHAR(128),
    created_at TIMESTAMP(3) WITHOUT TIME ZONE NOT NULL
        DEFAULT (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Ho_Chi_Minh'),
    updated_at TIMESTAMP(3) WITHOUT TIME ZONE NOT NULL
        DEFAULT (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Ho_Chi_Minh'),
    CONSTRAINT ck_receptions_received_audit CHECK (
        (status <> 'RECEIVED' OR (
            received_at IS NOT NULL
            AND received_by IS NOT NULL
            AND length(btrim(received_by)) > 0
            AND customer_acknowledged
            AND customer_acknowledged_by IS NOT NULL
            AND customer_acknowledged_at IS NOT NULL
            AND handed_over_by IS NOT NULL
            AND length(btrim(handed_over_by)) > 0
            AND odometer_at_reception IS NOT NULL
            AND fuel_level IS NOT NULL
            AND jsonb_array_length(exterior_checklist) > 0
        ))
    ),
    CONSTRAINT ck_receptions_cancelled_audit CHECK (
        (status <> 'CANCELLED' OR (
            cancelled_at IS NOT NULL AND cancelled_by IS NOT NULL
            AND cancellation_reason IS NOT NULL AND length(btrim(cancellation_reason)) > 0
        ))
    ),
    CONSTRAINT ck_receptions_type_appointment CHECK (
        (reception_type = 'APPOINTMENT' AND appointment_id IS NOT NULL)
        OR (reception_type = 'WALK_IN' AND appointment_id IS NULL)
    ),
    CONSTRAINT ck_receptions_safety_note CHECK (
        NOT safety_warning_flag
        OR (safety_note IS NOT NULL AND length(btrim(safety_note)) > 0)
    )
);

CREATE INDEX IF NOT EXISTS ix_receptions_customer_created
    ON public.receptions (customer_id, created_at DESC);

CREATE INDEX IF NOT EXISTS ix_receptions_status_created
    ON public.receptions (status, created_at DESC);

CREATE UNIQUE INDEX IF NOT EXISTS ux_receptions_vin_open
    ON public.receptions (vin)
    WHERE status IN ('CHECKING', 'WAITING');

CREATE TABLE IF NOT EXISTS public.reception_status_history (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    reception_id UUID NOT NULL
        REFERENCES public.receptions(id) ON DELETE CASCADE,
    event_type VARCHAR(24) NOT NULL,
    previous_status VARCHAR(16),
    new_status VARCHAR(16) NOT NULL,
    actor_identifier VARCHAR(128) NOT NULL,
    actor_role VARCHAR(32) NOT NULL,
    reason VARCHAR(1000),
    changed_at TIMESTAMP(3) WITHOUT TIME ZONE NOT NULL
        DEFAULT (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Ho_Chi_Minh')
);

CREATE INDEX IF NOT EXISTS ix_reception_status_history_reception_changed
    ON public.reception_status_history (reception_id, changed_at, id);

CREATE TABLE IF NOT EXISTS public.service_request_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    reception_id UUID NOT NULL
        REFERENCES public.receptions(id) ON DELETE CASCADE,
    item_type VARCHAR(24) NOT NULL
        CHECK (item_type IN (
            'MAINTENANCE_PACKAGE', 'OPERATION', 'REPAIR', 'DIAGNOSTIC', 'PARTS', 'OUT_OF_SCOPE'
        )),
    item_code VARCHAR(64),
    name_snapshot VARCHAR(160) NOT NULL,
    description TEXT,
    diagnosis_status VARCHAR(16) NOT NULL DEFAULT 'NOT_STARTED'
        CHECK (diagnosis_status IN ('NOT_STARTED', 'IN_PROGRESS', 'COMPLETED')),
    diagnosis_note TEXT,
    approval_status VARCHAR(20) NOT NULL DEFAULT 'PENDING_APPROVAL'
        CHECK (approval_status IN ('ACCEPTED', 'REJECTED', 'PENDING_APPROVAL', 'CANCELLED')),
    repair_authorized BOOLEAN NOT NULL DEFAULT FALSE,
    approval_reason VARCHAR(1000),
    approved_by VARCHAR(128),
    approved_at TIMESTAMP(3) WITHOUT TIME ZONE,
    created_at TIMESTAMP(3) WITHOUT TIME ZONE NOT NULL
        DEFAULT (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Ho_Chi_Minh'),
    updated_at TIMESTAMP(3) WITHOUT TIME ZONE NOT NULL
        DEFAULT (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Ho_Chi_Minh'),
    CONSTRAINT ck_service_request_items_authorization CHECK (
        repair_authorized = (approval_status = 'ACCEPTED')
    ),
    CONSTRAINT ck_service_request_items_out_of_scope CHECK (
        item_type <> 'OUT_OF_SCOPE' OR approval_status IN ('REJECTED', 'CANCELLED')
    ),
    CONSTRAINT ck_service_request_items_approval_audit CHECK (
        (approval_status = 'PENDING_APPROVAL' AND approved_by IS NULL AND approved_at IS NULL)
        OR (approval_status <> 'PENDING_APPROVAL' AND approved_by IS NOT NULL AND approved_at IS NOT NULL)
    )
);

CREATE INDEX IF NOT EXISTS ix_service_request_items_reception
    ON public.service_request_items (reception_id, created_at, id);

CREATE TABLE IF NOT EXISTS public.reception_intake_photos (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    reception_id UUID NOT NULL
        REFERENCES public.receptions(id) ON DELETE CASCADE,
    object_key VARCHAR(500) NOT NULL UNIQUE,
    photo_url VARCHAR(1000) NOT NULL,
    content_type VARCHAR(32) NOT NULL CHECK (content_type IN ('image/jpeg', 'image/png')),
    created_at TIMESTAMP(3) WITHOUT TIME ZONE NOT NULL
        DEFAULT (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Ho_Chi_Minh')
);

CREATE INDEX IF NOT EXISTS ix_reception_intake_photos_reception
    ON public.reception_intake_photos (reception_id, created_at, id);

COMMIT;
