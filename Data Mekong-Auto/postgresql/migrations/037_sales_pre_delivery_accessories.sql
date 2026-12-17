-- Proposed migration for Sales pre-delivery accessory installation (B1).
-- Not applied to database or registered in bootstrap.

CREATE TABLE IF NOT EXISTS public.pre_delivery_accessory_requests (
    sales_request_id UUID PRIMARY KEY,
    contract_id UUID NOT NULL REFERENCES public.sales_contracts(contract_id),
    sales_customer_id UUID NOT NULL,
    owner_sales_staff_id UUID NOT NULL,
    vin VARCHAR(17) NOT NULL,
    vehicle_model_id INTEGER NOT NULL,
    vehicle_variant_id INTEGER NOT NULL,
    request_version INTEGER NOT NULL DEFAULT 1 CHECK (request_version >= 1),
    revision BIGINT NOT NULL DEFAULT 0,
    work_items_hash VARCHAR(80) NOT NULL,
    control_state VARCHAR(24) NOT NULL DEFAULT 'DRAFT'
        CHECK (control_state IN ('DRAFT', 'SUBMIT_PENDING', 'SUBMITTED', 'CANCEL_PENDING', 'CANCELLED')),
    submit_operation_id UUID NULL,
    cancel_operation_id UUID NULL,
    desired_completion_at TIMESTAMPTZ NULL,
    agreement_reference VARCHAR(160) NOT NULL,
    agreement_metadata JSONB NULL,
    notes VARCHAR(1000) NULL,
    last_event_sequence BIGINT NOT NULL DEFAULT 0 CHECK (last_event_sequence >= 0),
    workshop_confirmation JSONB NULL,
    sourced_pricing JSONB NULL,
    workshop_execution_status VARCHAR(40) NULL,
    mandatory_items_completed BOOLEAN NULL,
    qc_status VARCHAR(40) NULL,
    job_card_id UUID NULL,
    qc_inspection_id UUID NULL,
    verified_version INTEGER NULL,
    verified_work_items_hash VARCHAR(80) NULL,
    workshop_completed_at TIMESTAMPTZ NULL,
    qc_inspected_at TIMESTAMPTZ NULL,
    workshop_cancellation JSONB NULL,
    last_summary_snapshot JSONB NULL,
    created_by UUID NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_pre_delivery_accessory_requests_active_contract
    ON public.pre_delivery_accessory_requests (contract_id)
    WHERE control_state <> 'CANCELLED';

CREATE INDEX IF NOT EXISTS idx_pre_delivery_accessory_requests_contract_created
    ON public.pre_delivery_accessory_requests (contract_id, created_at DESC);

DROP TRIGGER IF EXISTS trg_pre_delivery_accessory_requests_updated_at ON public.pre_delivery_accessory_requests;
CREATE TRIGGER trg_pre_delivery_accessory_requests_updated_at
    BEFORE UPDATE ON public.pre_delivery_accessory_requests
    FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();

CREATE TABLE IF NOT EXISTS public.pre_delivery_accessory_items (
    sales_item_id UUID PRIMARY KEY,
    sales_request_id UUID NOT NULL REFERENCES public.pre_delivery_accessory_requests(sales_request_id) ON DELETE CASCADE,
    request_version INTEGER NOT NULL CHECK (request_version >= 1),
    part_number VARCHAR(64) NOT NULL,
    item_name VARCHAR(160) NULL,
    quantity_requested INTEGER NOT NULL CHECK (quantity_requested >= 1),
    mandatory_before_handover BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE INDEX IF NOT EXISTS idx_pre_delivery_accessory_items_request_version
    ON public.pre_delivery_accessory_items (sales_request_id, request_version);

CREATE TABLE IF NOT EXISTS public.pre_delivery_accessory_operations (
    operation_id UUID PRIMARY KEY,
    sales_request_id UUID NOT NULL REFERENCES public.pre_delivery_accessory_requests(sales_request_id) ON DELETE CASCADE,
    request_version INTEGER NOT NULL CHECK (request_version >= 1),
    operation_type VARCHAR(24) NOT NULL CHECK (operation_type IN ('SUBMIT', 'CANCEL')),
    idempotency_key VARCHAR(128) NULL,
    payload_hash VARCHAR(80) NOT NULL,
    request_payload JSONB NOT NULL,
    status VARCHAR(24) NOT NULL DEFAULT 'PENDING_DISPATCH'
        CHECK (status IN ('PENDING_DISPATCH', 'SUCCEEDED', 'FAILED_RETRYABLE', 'FAILED_TERMINAL', 'SUPERSEDED')),
    http_status INTEGER NULL,
    error_code VARCHAR(64) NULL,
    response_snapshot JSONB NULL,
    created_by UUID NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_pre_delivery_accessory_operations_idempotency
    ON public.pre_delivery_accessory_operations (sales_request_id, operation_type, idempotency_key)
    WHERE idempotency_key IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_pre_delivery_accessory_operations_request_version_type
    ON public.pre_delivery_accessory_operations (sales_request_id, request_version, operation_type, created_at DESC);

DROP TRIGGER IF EXISTS trg_pre_delivery_accessory_operations_updated_at ON public.pre_delivery_accessory_operations;
CREATE TRIGGER trg_pre_delivery_accessory_operations_updated_at
    BEFORE UPDATE ON public.pre_delivery_accessory_operations
    FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();
