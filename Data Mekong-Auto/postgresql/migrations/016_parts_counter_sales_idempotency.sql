-- ============================================================================
-- Migration 016: Idempotency hardening cho bảng part_counter_sales
-- Bổ sung cột request_id và payload_hash để đảm bảo tính Idempotent cho POS Counter Sales
-- ============================================================================

ALTER TABLE public.part_counter_sales
    ADD COLUMN IF NOT EXISTS request_id VARCHAR(128) NULL,
    ADD COLUMN IF NOT EXISTS payload_hash VARCHAR(64) NULL;

CREATE UNIQUE INDEX IF NOT EXISTS UQ_part_counter_sales_request_id
    ON public.part_counter_sales (request_id)
    WHERE request_id IS NOT NULL;
