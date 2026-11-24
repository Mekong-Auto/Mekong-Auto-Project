-- ==============================================================================
-- ROLLBACK SCRIPT CHO MIGRATION 015 (PROPOSAL)
-- Phân hệ: Spare Parts Backend Service (Mekong Auto 3S)
-- Mục đích: Hủy bỏ bảng part_backorder_holds và hoàn trả tồn kho an toàn
-- Nguyên tắc: TUYỆT ĐỐI KHÔNG DÙNG DROP TABLE CASCADE
-- ==============================================================================

BEGIN;

-- BƯỚC 1: Kiểm tra an toàn trước khi hủy bảng
-- Nếu còn bất kỳ số lượng nào đang giữ (remaining > 0), raise exception để bảo toàn tồn kho
DO $$
DECLARE
    v_unreleased_count INT;
    v_total_unreleased_qty INT;
BEGIN
    SELECT COUNT(*), COALESCE(SUM(quantity_held - quantity_adopted - quantity_released), 0)
    INTO v_unreleased_count, v_total_unreleased_qty
    FROM public.part_backorder_holds
    WHERE (quantity_held - quantity_adopted - quantity_released) > 0;

    IF v_total_unreleased_qty > 0 THEN
        RAISE EXCEPTION 'Rollback bị từ chối: Đang có % bản ghi hold với tổng cộng % phụ tùng chưa được giải phóng hoặc chuyển giao! Vui lòng hoàn tất giải phóng kho trước.',
            v_unreleased_count, v_total_unreleased_qty;
    END IF;
END $$;

-- BƯỚC 2: Xóa bảng allocation audit ledger trước (quan hệ con)
DROP TABLE IF EXISTS public.part_backorder_hold_allocations;

-- BƯỚC 3: Xóa ràng buộc ngoại phụ thuộc và Drop bảng chính
ALTER TABLE IF EXISTS public.part_backorder_holds 
    DROP CONSTRAINT IF EXISTS fk_part_backorder_holds_composite;

DROP TABLE IF EXISTS public.part_backorder_holds;

-- BƯỚC 4: Xóa ràng buộc composite trên parts_po_items (nếu không còn bảng nào khác sử dụng)
DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM pg_constraint 
        WHERE conname = 'uq_parts_po_items_composite' 
          AND conrelid = 'public.parts_po_items'::regclass
    ) THEN
        ALTER TABLE public.parts_po_items 
            DROP CONSTRAINT uq_parts_po_items_composite;
    END IF;
END $$;

COMMIT;
