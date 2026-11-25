-- ==============================================================================
-- MIGRATION 015 (PROPOSAL): Quản lý Giữ phụ tùng Backorder độc lập cho Lệnh sửa chữa
-- Phân hệ: Spare Parts Backend Service (Mekong Auto 3S)
-- Mục đích: Biểu diễn Backorder Hold độc lập với Quotation Reservation,
--           hỗ trợ giữ hàng khi hàng về từ nhà máy trước khi khách duyệt báo giá.
-- Lưu ý: Đặt tại thư mục proposals để không kích hoạt tự động chạy trong CI/Docker
--       cho đến khi kiến trúc schema được nhóm phê duyệt chính thức.
-- ==============================================================================

BEGIN;

-- 1. Đảm bảo toàn vẹn liên kết giữa po_item_id, po_id và part_id trong parts_po_items
-- Scope kiểm tra chính xác theo schema 'public' và bảng 'parts_po_items'
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint 
        WHERE conname = 'uq_parts_po_items_composite' 
          AND conrelid = 'public.parts_po_items'::regclass
    ) THEN
        ALTER TABLE public.parts_po_items
            ADD CONSTRAINT uq_parts_po_items_composite UNIQUE (po_item_id, po_id, part_id);
    END IF;
END $$;

-- 2. Tạo bảng quản lý giữ hàng Backorder độc lập
-- Lưu ý: job_card_id lưu dưới dạng UUID logic, KHÔNG đặt foreign key sang public.job_cards
-- vì job_cards thuộc cơ sở dữ liệu riêng của phân hệ Workshop (mekong_workshop).
CREATE TABLE IF NOT EXISTS public.part_backorder_holds (
    hold_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    job_card_id UUID NOT NULL,
    po_id UUID NOT NULL,
    po_item_id INT NOT NULL,
    part_id UUID NOT NULL,
    quantity_held INT NOT NULL CHECK (quantity_held > 0),
    quantity_adopted INT NOT NULL DEFAULT 0 CHECK (quantity_adopted >= 0),
    quantity_released INT NOT NULL DEFAULT 0 CHECK (quantity_released >= 0),
    status VARCHAR(20) NOT NULL CHECK (status IN ('HELD', 'ADOPTED', 'RELEASED', 'CLOSED')),
    notes VARCHAR(255) NULL,
    created_at TIMESTAMP(3) WITHOUT TIME ZONE NOT NULL DEFAULT (CURRENT_TIMESTAMP AT TIME ZONE 'UTC'),
    adopted_at TIMESTAMP(3) WITHOUT TIME ZONE NULL,
    adopted_reservation_id UUID NULL,
    released_at TIMESTAMP(3) WITHOUT TIME ZONE NULL,
    CONSTRAINT ck_part_backorder_holds_quantities
        CHECK (quantity_adopted + quantity_released <= quantity_held),
    CONSTRAINT fk_part_backorder_holds_part
        FOREIGN KEY (part_id) REFERENCES public.parts(part_id) ON DELETE RESTRICT,
    CONSTRAINT fk_part_backorder_holds_po
        FOREIGN KEY (po_id) REFERENCES public.parts_purchase_orders(po_id) ON DELETE RESTRICT,
    CONSTRAINT fk_part_backorder_holds_po_item
        FOREIGN KEY (po_item_id) REFERENCES public.parts_po_items(po_item_id) ON DELETE RESTRICT,
    CONSTRAINT fk_part_backorder_holds_adopted_res
        FOREIGN KEY (adopted_reservation_id) REFERENCES public.part_reservations(reservation_id) ON DELETE SET NULL
);

-- Thêm composite FK nếu chưa có
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint 
        WHERE conname = 'fk_part_backorder_holds_composite' 
          AND conrelid = 'public.part_backorder_holds'::regclass
    ) THEN
        ALTER TABLE public.part_backorder_holds
            ADD CONSTRAINT fk_part_backorder_holds_composite
            FOREIGN KEY (po_item_id, po_id, part_id)
            REFERENCES public.parts_po_items(po_item_id, po_id, part_id) ON DELETE RESTRICT;
    END IF;
END $$;

-- 3. Bảng lưu vết lịch sử chuyển giao và giải phóng từng phần (Audit Ledger)
-- Bảo toàn 100% lịch sử nhiều lần adopt/release mà không ghi đè adopted_reservation_id
CREATE TABLE IF NOT EXISTS public.part_backorder_hold_allocations (
    allocation_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    hold_id UUID NOT NULL REFERENCES public.part_backorder_holds(hold_id) ON DELETE RESTRICT,
    reservation_id UUID NULL REFERENCES public.part_reservations(reservation_id) ON DELETE SET NULL,
    allocation_type VARCHAR(20) NOT NULL CHECK (allocation_type IN ('ADOPT', 'RELEASE')),
    quantity INT NOT NULL CHECK (quantity > 0),
    reason VARCHAR(255) NULL,
    created_at TIMESTAMP(3) WITHOUT TIME ZONE NOT NULL DEFAULT (CURRENT_TIMESTAMP AT TIME ZONE 'UTC')
);

-- 4. Tạo các chỉ mục tối ưu hóa hiệu năng tra cứu
CREATE INDEX IF NOT EXISTS ix_part_backorder_holds_job_card
    ON public.part_backorder_holds(job_card_id, status);

CREATE INDEX IF NOT EXISTS ix_part_backorder_holds_part
    ON public.part_backorder_holds(part_id, status);

CREATE INDEX IF NOT EXISTS ix_part_backorder_holds_po_item
    ON public.part_backorder_holds(po_item_id);

CREATE INDEX IF NOT EXISTS ix_pbha_hold_id
    ON public.part_backorder_hold_allocations(hold_id);

CREATE INDEX IF NOT EXISTS ix_pbha_reservation_id
    ON public.part_backorder_hold_allocations(reservation_id);

COMMIT;
