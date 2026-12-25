-- Migration 054: Customer test drive requests (separated from test_drive_appointments)
-- Idempotent for PostgreSQL 17.

BEGIN;

CREATE TABLE IF NOT EXISTS public.customer_test_drive_requests (
    request_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    request_code VARCHAR(40) NOT NULL UNIQUE,
    customer_user_id UUID NOT NULL,
    customer_id UUID NULL REFERENCES public.customers(customer_id) ON DELETE SET NULL,
    contact_full_name VARCHAR(160) NOT NULL CHECK (length(btrim(contact_full_name)) > 0),
    contact_phone VARCHAR(20) NOT NULL CHECK (length(btrim(contact_phone)) > 0),
    contact_email VARCHAR(128) NULL,
    model_code VARCHAR(64) NOT NULL CHECK (length(btrim(model_code)) > 0),
    trim_id VARCHAR(64) NULL,
    trim_name VARCHAR(160) NULL,
    preferred_start_at TIMESTAMPTZ NOT NULL,
    preferred_end_at TIMESTAMPTZ NOT NULL,
    location VARCHAR(255) NOT NULL CHECK (length(btrim(location)) > 0),
    notes VARCHAR(1000) NULL,
    status VARCHAR(24) NOT NULL DEFAULT 'PENDING'
        CHECK (status IN ('PENDING', 'CONFIRMED', 'REJECTED', 'CANCELLED')),
    assigned_sales_staff_id UUID NULL,
    assigned_by UUID NULL,
    assigned_at TIMESTAMPTZ NULL,
    handled_by UUID NULL,
    handled_at TIMESTAMPTZ NULL,
    rejection_reason VARCHAR(500) NULL,
    cancellation_reason VARCHAR(500) NULL,
    appointment_id UUID NULL UNIQUE REFERENCES public.test_drive_appointments(appointment_id) ON DELETE RESTRICT,
    idempotency_key VARCHAR(128) NULL,
    request_payload_hash VARCHAR(80) NULL,
    version BIGINT NOT NULL DEFAULT 0 CHECK (version >= 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_ctdr_preferred_time CHECK (preferred_end_at > preferred_start_at),
    CONSTRAINT chk_ctdr_confirmed_appointment CHECK (
        (status = 'CONFIRMED' AND appointment_id IS NOT NULL)
        OR (status <> 'CONFIRMED' AND appointment_id IS NULL)
    ),
    CONSTRAINT chk_ctdr_rejected_reason CHECK (
        status <> 'REJECTED' OR (rejection_reason IS NOT NULL AND length(btrim(rejection_reason)) > 0)
    )
);

DO $$
DECLARE
    v_trim_type TEXT;
BEGIN
    SELECT data_type
    INTO v_trim_type
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'customer_test_drive_requests'
      AND column_name = 'trim_id';

    IF v_trim_type IS NOT NULL AND v_trim_type <> 'character varying' THEN
        ALTER TABLE public.customer_test_drive_requests
            ALTER COLUMN trim_id TYPE VARCHAR(64) USING trim_id::text;
    END IF;
END
$$;

CREATE UNIQUE INDEX IF NOT EXISTS uq_ctdr_user_idempotency
    ON public.customer_test_drive_requests (customer_user_id, idempotency_key)
    WHERE idempotency_key IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_ctdr_user_created
    ON public.customer_test_drive_requests (customer_user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_ctdr_status_created
    ON public.customer_test_drive_requests (status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_ctdr_staff_status
    ON public.customer_test_drive_requests (assigned_sales_staff_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_ctdr_customer_id
    ON public.customer_test_drive_requests (customer_id)
    WHERE customer_id IS NOT NULL;

DROP TRIGGER IF EXISTS trg_customer_test_drive_requests_updated_at ON public.customer_test_drive_requests;
CREATE TRIGGER trg_customer_test_drive_requests_updated_at
    BEFORE UPDATE ON public.customer_test_drive_requests
    FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();

COMMIT;
