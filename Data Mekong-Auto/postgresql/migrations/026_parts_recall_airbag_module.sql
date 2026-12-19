-- ============================================================================
-- Migration 026: Bổ sung phụ tùng triệu hồi AIRBAG-MODULE-01 (tồn kho = 0)
-- Phân hệ: Spare Parts Service (mekong_parts)
-- Mục đích: Phục vụ kịch bản triệu hồi thiếu hàng -> đặt backorder từ OEM.
-- Idempotent: ON CONFLICT DO NOTHING để không ghi đè tồn kho sau khi nhập/nhận hàng.
-- ============================================================================

BEGIN;

INSERT INTO public.parts (
    part_id,
    part_number,
    part_name,
    unit,
    unit_cost,
    retail_price,
    warranty_months,
    min_safety_stock,
    status
) VALUES (
    'a1000001-0000-4000-8000-000000000001',
    'AIRBAG-MODULE-01',
    'Cụm bơm khí túi khí phía người lái (Triệu hồi OEM)',
    'Cụm',
    2000000.00,
    2500000.00,
    24,
    5,
    'ACTIVE'
)
ON CONFLICT (part_number) DO NOTHING;

INSERT INTO public.part_inventory (
    part_id,
    warehouse_location,
    quantity_on_hand,
    quantity_reserved
)
SELECT
    p.part_id,
    'KHO-A-01-K1',
    0,
    0
FROM public.parts p
WHERE p.part_number = 'AIRBAG-MODULE-01'
ON CONFLICT (part_id) DO NOTHING;

SELECT setval(
    pg_get_serial_sequence('public.part_inventory', 'inventory_id'),
    COALESCE((SELECT MAX(inventory_id) FROM public.part_inventory), 1)
);

COMMIT;
