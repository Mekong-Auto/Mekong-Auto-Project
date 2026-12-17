BEGIN;

CREATE TABLE IF NOT EXISTS public.workshop_pre_delivery_accessory_requests (
    sales_request_id UUID PRIMARY KEY,
    contract_id UUID NOT NULL,
    sales_customer_id UUID NOT NULL,
    owner_sales_staff_id UUID NOT NULL,
    vin VARCHAR(17) NOT NULL,
    vehicle_model_id INTEGER NOT NULL,
    vehicle_variant_id INTEGER NOT NULL,
    request_version INTEGER NOT NULL DEFAULT 1,
    work_items_hash VARCHAR(80) NOT NULL,
    last_payload_hash VARCHAR(80) NOT NULL,
    verified_version INTEGER,
    verified_work_items_hash VARCHAR(80),
    desired_completion_at TIMESTAMPTZ,
    agreement_reference VARCHAR(160) NOT NULL,
    agreement_metadata JSONB,
    confirmation_status VARCHAR(32) NOT NULL DEFAULT 'PENDING_REVIEW',
    confirmed_by UUID,
    confirmed_at TIMESTAMPTZ,
    estimated_start_at TIMESTAMPTZ,
    estimated_completion_at TIMESTAMPTZ,
    confirmation_reason VARCHAR(1000),
    advisor_notes VARCHAR(1000),
    execution_status VARCHAR(40) NOT NULL DEFAULT 'NOT_STARTED',
    mandatory_items_completed BOOLEAN,
    qc_status VARCHAR(24) NOT NULL DEFAULT 'PENDING',
    event_sequence BIGINT NOT NULL DEFAULT 1,
    parts_total_amount NUMERIC(15,2),
    labor_total_amount NUMERIC(15,2),
    estimated_total_amount NUMERIC(15,2),
    pricing_source VARCHAR(32),
    pricing_reference VARCHAR(160),
    currency VARCHAR(3) NOT NULL DEFAULT 'VND',
    pricing_valid_until TIMESTAMPTZ,
    pricing_note VARCHAR(1000),
    job_card_id UUID,
    qc_inspection_id UUID,
    completed_at TIMESTAMPTZ,
    qc_inspected_at TIMESTAMPTZ,
    cancel_operation_id UUID,
    cancel_outcome VARCHAR(40),
    cancel_reason VARCHAR(1000),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS public.workshop_pre_delivery_accessory_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    sales_request_id UUID NOT NULL
        REFERENCES public.workshop_pre_delivery_accessory_requests(sales_request_id) ON DELETE CASCADE,
    request_version INTEGER NOT NULL,
    sales_item_id UUID NOT NULL,
    part_number VARCHAR(64) NOT NULL,
    item_name VARCHAR(160),
    quantity_requested INTEGER NOT NULL,
    mandatory_before_handover BOOLEAN NOT NULL DEFAULT TRUE,
    unit_price NUMERIC(15,2),
    part_id UUID,
    feasibility VARCHAR(24) NOT NULL DEFAULT 'UNKNOWN',
    status VARCHAR(24) NOT NULL DEFAULT 'PENDING',
    feasibility_reason VARCHAR(500),
    issued_quantity INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_workshop_pre_delivery_item_version
        UNIQUE (sales_request_id, request_version, sales_item_id)
);

CREATE TABLE IF NOT EXISTS public.workshop_pre_delivery_accessory_operations (
    operation_id UUID PRIMARY KEY,
    sales_request_id UUID NOT NULL
        REFERENCES public.workshop_pre_delivery_accessory_requests(sales_request_id) ON DELETE CASCADE,
    request_version INTEGER NOT NULL,
    operation_type VARCHAR(24) NOT NULL,
    idempotency_key VARCHAR(128) NOT NULL,
    full_payload_hash VARCHAR(80) NOT NULL,
    http_status INTEGER NOT NULL,
    response_snapshot JSONB NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_workshop_pre_delivery_operation_idempotency
        UNIQUE (sales_request_id, operation_type, idempotency_key)
);

CREATE TABLE IF NOT EXISTS public.workshop_pre_delivery_parts_links (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    sales_request_id UUID NOT NULL
        REFERENCES public.workshop_pre_delivery_accessory_requests(sales_request_id) ON DELETE CASCADE,
    request_version INTEGER NOT NULL,
    job_card_id UUID NOT NULL,
    resource_type VARCHAR(24) NOT NULL,
    resource_id UUID,
    part_id UUID,
    part_number VARCHAR(64),
    quantity INTEGER,
    issued_quantity INTEGER NOT NULL DEFAULT 0,
    quotation_version INTEGER,
    resource_status VARCHAR(24) NOT NULL DEFAULT 'ACTIVE',
    idempotency_key UUID,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS ix_workshop_pre_delivery_request_contract
    ON public.workshop_pre_delivery_accessory_requests (contract_id, created_at DESC);
CREATE INDEX IF NOT EXISTS ix_workshop_pre_delivery_request_job_card
    ON public.workshop_pre_delivery_accessory_requests (job_card_id)
    WHERE job_card_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_workshop_pre_delivery_item_request_version
    ON public.workshop_pre_delivery_accessory_items (sales_request_id, request_version);
CREATE INDEX IF NOT EXISTS ix_workshop_pre_delivery_operation_request_created
    ON public.workshop_pre_delivery_accessory_operations (sales_request_id, created_at DESC);
CREATE INDEX IF NOT EXISTS ix_workshop_pre_delivery_parts_request_job_card
    ON public.workshop_pre_delivery_parts_links (sales_request_id, job_card_id, resource_type);

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid =
            'public.workshop_pre_delivery_accessory_requests'::regclass
            AND conname = 'ck_workshop_pre_delivery_request_version') THEN
        ALTER TABLE public.workshop_pre_delivery_accessory_requests
            ADD CONSTRAINT ck_workshop_pre_delivery_request_version CHECK (request_version >= 1);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid =
            'public.workshop_pre_delivery_accessory_requests'::regclass
            AND conname = 'ck_workshop_pre_delivery_event_sequence') THEN
        ALTER TABLE public.workshop_pre_delivery_accessory_requests
            ADD CONSTRAINT ck_workshop_pre_delivery_event_sequence CHECK (event_sequence >= 1);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid =
            'public.workshop_pre_delivery_accessory_requests'::regclass
            AND conname = 'ck_workshop_pre_delivery_confirmation_status') THEN
        ALTER TABLE public.workshop_pre_delivery_accessory_requests
            ADD CONSTRAINT ck_workshop_pre_delivery_confirmation_status
            CHECK (confirmation_status IN ('PENDING_REVIEW', 'REVISION_REQUIRED', 'REJECTED', 'CONFIRMED'));
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid =
            'public.workshop_pre_delivery_accessory_requests'::regclass
            AND conname = 'ck_workshop_pre_delivery_execution_status') THEN
        ALTER TABLE public.workshop_pre_delivery_accessory_requests
            ADD CONSTRAINT ck_workshop_pre_delivery_execution_status
            CHECK (execution_status IN ('NOT_STARTED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'));
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid =
            'public.workshop_pre_delivery_accessory_requests'::regclass
            AND conname = 'ck_workshop_pre_delivery_qc_status') THEN
        ALTER TABLE public.workshop_pre_delivery_accessory_requests
            ADD CONSTRAINT ck_workshop_pre_delivery_qc_status
            CHECK (qc_status IN ('PENDING', 'FAILED', 'PASSED'));
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid =
            'public.workshop_pre_delivery_accessory_requests'::regclass
            AND conname = 'ck_workshop_pre_delivery_cancel_outcome') THEN
        ALTER TABLE public.workshop_pre_delivery_accessory_requests
            ADD CONSTRAINT ck_workshop_pre_delivery_cancel_outcome
            CHECK (cancel_outcome IS NULL OR cancel_outcome IN (
                'CANCELLED', 'CANCELLATION_PENDING_WORKSHOP', 'REJECTED_BY_WORKSHOP'));
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid =
            'public.workshop_pre_delivery_accessory_items'::regclass
            AND conname = 'ck_workshop_pre_delivery_item_version_quantity') THEN
        ALTER TABLE public.workshop_pre_delivery_accessory_items
            ADD CONSTRAINT ck_workshop_pre_delivery_item_version_quantity
            CHECK (request_version >= 1 AND quantity_requested >= 1 AND issued_quantity >= 0);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid =
            'public.workshop_pre_delivery_accessory_items'::regclass
            AND conname = 'ck_workshop_pre_delivery_item_feasibility') THEN
        ALTER TABLE public.workshop_pre_delivery_accessory_items
            ADD CONSTRAINT ck_workshop_pre_delivery_item_feasibility
            CHECK (feasibility IN ('UNKNOWN', 'FEASIBLE', 'INFEASIBLE'));
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid =
            'public.workshop_pre_delivery_accessory_items'::regclass
            AND conname = 'ck_workshop_pre_delivery_item_status') THEN
        ALTER TABLE public.workshop_pre_delivery_accessory_items
            ADD CONSTRAINT ck_workshop_pre_delivery_item_status
            CHECK (status IN ('PENDING', 'PRICED', 'RESERVED', 'ISSUED', 'COMPLETED', 'CANCELLED'));
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid =
            'public.workshop_pre_delivery_accessory_operations'::regclass
            AND conname = 'ck_workshop_pre_delivery_operation_type') THEN
        ALTER TABLE public.workshop_pre_delivery_accessory_operations
            ADD CONSTRAINT ck_workshop_pre_delivery_operation_type
            CHECK (operation_type IN ('SUBMIT', 'CANCEL'));
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid =
            'public.workshop_pre_delivery_accessory_operations'::regclass
            AND conname = 'ck_workshop_pre_delivery_operation_http_status') THEN
        ALTER TABLE public.workshop_pre_delivery_accessory_operations
            ADD CONSTRAINT ck_workshop_pre_delivery_operation_http_status
            CHECK (http_status BETWEEN 200 AND 599);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid =
            'public.workshop_pre_delivery_parts_links'::regclass
            AND conname = 'ck_workshop_pre_delivery_parts_link_type') THEN
        ALTER TABLE public.workshop_pre_delivery_parts_links
            ADD CONSTRAINT ck_workshop_pre_delivery_parts_link_type
            CHECK (resource_type IN ('RESERVATION', 'BACKORDER_PO', 'BACKORDER_HOLD'));
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid =
            'public.workshop_pre_delivery_parts_links'::regclass
            AND conname = 'ck_workshop_pre_delivery_parts_link_quantity') THEN
        ALTER TABLE public.workshop_pre_delivery_parts_links
            ADD CONSTRAINT ck_workshop_pre_delivery_parts_link_quantity
            CHECK ((quantity IS NULL OR quantity >= 0) AND issued_quantity >= 0);
    END IF;
END $$;

COMMIT;
