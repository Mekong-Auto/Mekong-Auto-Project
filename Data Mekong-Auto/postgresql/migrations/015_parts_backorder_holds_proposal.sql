-- ==============================================================================
-- MIGRATION 015 (PROPOSAL): Quản lý Giữ phụ tùng Backorder độc lập cho Lệnh sửa chữa
-- Phân hệ: Spare Parts Backend Service (Mekong Auto 3S)
-- Mục đích: Biểu diễn Backorder Hold độc lập với Quotation Reservation,
--           hỗ trợ giữ hàng khi hàng về từ nhà máy trước khi khách duyệt báo giá.
-- Trạng thái: DỰ THẢO KIẾN TRÚC - ĐÃ KIỂM CHỨNG TRÊN POSTGRESQL 17 TEST CÔ LẬP
-- ==============================================================================

-- 1. Tạo bảng quản lý giữ hàng Backorder độc lập
CREATE TABLE IF NOT EXISTS public.part_backorder_holds (
    hold_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    job_card_id UUID NOT NULL,
    po_id UUID NOT NULL,
    po_item_id INT NOT NULL,
    part_id UUID NOT NULL,
    quantity_held INT NOT NULL CHECK (quantity_held > 0),
    quantity_adopted INT NOT NULL DEFAULT 0 CHECK (quantity_adopted >= 0),
    quantity_released INT NOT NULL DEFAULT 0 CHECK (quantity_released >= 0),
    status VARCHAR(20) NOT NULL CHECK (status IN ('HELD', 'ADOPTED', 'RELEASED')),
    notes VARCHAR(255) NULL,
    created_at TIMESTAMP(3) WITHOUT TIME ZONE NOT NULL DEFAULT (CURRENT_TIMESTAMP AT TIME ZONE 'UTC'),
    adopted_at TIMESTAMP(3) WITHOUT TIME ZONE NULL,
    adopted_reservation_id UUID NULL,
    released_at TIMESTAMP(3) WITHOUT TIME ZONE NULL,
    CONSTRAINT CK_part_backorder_holds_quantities
        CHECK (quantity_adopted + quantity_released <= quantity_held),
    CONSTRAINT FK_part_backorder_holds_part
        FOREIGN KEY (part_id) REFERENCES public.parts(part_id) ON DELETE RESTRICT,
    CONSTRAINT FK_part_backorder_holds_po
        FOREIGN KEY (po_id) REFERENCES public.parts_purchase_orders(po_id) ON DELETE RESTRICT,
    CONSTRAINT FK_part_backorder_holds_po_item
        FOREIGN KEY (po_item_id) REFERENCES public.parts_po_items(po_item_id) ON DELETE RESTRICT,
    CONSTRAINT FK_part_backorder_holds_adopted_res
        FOREIGN KEY (adopted_reservation_id) REFERENCES public.part_reservations(reservation_id) ON DELETE SET NULL
);

-- 2. Đảm bảo toàn vẹn liên kết giữa po_item_id, po_id và part_id
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'uq_parts_po_items_composite'
    ) THEN
        ALTER TABLE public.parts_po_items
            ADD CONSTRAINT uq_parts_po_items_composite UNIQUE (po_item_id, po_id, part_id);
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'fk_part_backorder_holds_composite'
    ) THEN
        ALTER TABLE public.part_backorder_holds
            ADD CONSTRAINT fk_part_backorder_holds_composite
            FOREIGN KEY (po_item_id, po_id, part_id)
            REFERENCES public.parts_po_items(po_item_id, po_id, part_id) ON DELETE RESTRICT;
    END IF;
END $$;

-- 3. Tạo các chỉ mục tối ưu hóa hiệu năng tra cứu
CREATE INDEX IF NOT EXISTS IX_part_backorder_holds_job_card
    ON public.part_backorder_holds(job_card_id, status);

CREATE INDEX IF NOT EXISTS IX_part_backorder_holds_part
    ON public.part_backorder_holds(part_id, status);

CREATE INDEX IF NOT EXISTS IX_part_backorder_holds_po_item
    ON public.part_backorder_holds(po_item_id);

-- ==============================================================================
-- PHƯƠNG ÁN ROLLBACK CHUẨN XÁC (KHÔNG DÙNG DROP TABLE CASCADE):
-- ==============================================================================
-- BƯỚC 1: Hoàn trả chính xác tổng số lượng unreleased held về tồn kho khả dụng
-- UPDATE public.part_inventory i
-- SET quantity_reserved = i.quantity_reserved - sub.total_held
-- FROM (
--     SELECT part_id, SUM(quantity_held - quantity_adopted - quantity_released) AS total_held
--     FROM public.part_backorder_holds
--     WHERE (quantity_held - quantity_adopted - quantity_released) > 0
--     GROUP BY part_id
-- ) sub
-- WHERE i.part_id = sub.part_id;
--
-- BƯỚC 2: Xóa các ràng buộc ngoại phụ thuộc và Drop bảng
-- ALTER TABLE public.part_backorder_holds DROP CONSTRAINT IF EXISTS fk_part_backorder_holds_composite;
-- ALTER TABLE public.parts_po_items DROP CONSTRAINT IF EXISTS uq_parts_po_items_composite;
-- DROP TABLE IF EXISTS public.part_backorder_holds;
-- ==============================================================================
