-- ============================================================================
-- Migration 021: Hỗ trợ hủy đơn đặt hàng bù (Backorder Cancel - Case B)
-- Bổ sung trạng thái CANCELLED vào CHECK constraint order_status của parts_purchase_orders
-- và thêm các cột cancelled_at, cancel_reason để lưu vết hủy đơn trước khi hàng về.
-- ============================================================================

BEGIN;

ALTER TABLE public.parts_purchase_orders
    DROP CONSTRAINT IF EXISTS parts_purchase_orders_order_status_check;

ALTER TABLE public.parts_purchase_orders
    ADD CONSTRAINT parts_purchase_orders_order_status_check
    CHECK (order_status IN ('DRAFT', 'ORDERED_FACTORY', 'IN_TRANSIT', 'RECEIVED', 'CANCELLED'));

ALTER TABLE public.parts_purchase_orders
    ADD COLUMN IF NOT EXISTS cancelled_at TIMESTAMP(3) WITHOUT TIME ZONE NULL,
    ADD COLUMN IF NOT EXISTS cancel_reason VARCHAR(500) NULL;

COMMIT;
