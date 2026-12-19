-- Migration 047: Tạo bảng quản lý phụ tùng thu hồi (failed / returned parts) cho Bảo hành & Triệu hồi.
-- Idempotent: có thể chạy lại nhiều lần không lỗi.
BEGIN;

CREATE TABLE IF NOT EXISTS public.warranty_returned_parts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    warranty_claim_id BIGINT REFERENCES public.warranty_claims(id) ON DELETE CASCADE,
    job_card_id UUID REFERENCES public.job_cards(job_card_id) ON DELETE CASCADE,
    part_number VARCHAR(64) NOT NULL,
    part_name VARCHAR(255) NOT NULL,
    quantity INTEGER NOT NULL CHECK (quantity > 0),
    return_status VARCHAR(32) NOT NULL DEFAULT 'PENDING_RETURN'
        CHECK (return_status IN ('PENDING_RETURN', 'RECEIVED_AT_WAREHOUSE', 'SHIPPED_TO_OEM', 'SCRAPPED')),
    tracking_number VARCHAR(120),
    note VARCHAR(1000),
    handled_by VARCHAR(255),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT ck_warranty_returned_parts_link
        CHECK (warranty_claim_id IS NOT NULL OR job_card_id IS NOT NULL)
);

CREATE INDEX IF NOT EXISTS ix_warranty_returned_parts_claim_id
    ON public.warranty_returned_parts (warranty_claim_id)
    WHERE warranty_claim_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS ix_warranty_returned_parts_job_card_id
    ON public.warranty_returned_parts (job_card_id)
    WHERE job_card_id IS NOT NULL;

COMMIT;
