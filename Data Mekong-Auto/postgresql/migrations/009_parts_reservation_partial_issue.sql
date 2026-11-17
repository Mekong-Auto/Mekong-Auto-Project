-- Migration 009: Thêm trường số lượng đã cấp phát thực tế (quantity_issued) vào part_reservation_items
-- Phân hệ: Spare Parts Backend Service (Mekong Auto 3S)
-- Mục đích: Phục vụ theo dõi xuất kho một phần và giải phóng chính xác lượng còn giữ chỗ khi Release

ALTER TABLE public.part_reservation_items
    ADD COLUMN IF NOT EXISTS quantity_issued INT NOT NULL DEFAULT 0;

ALTER TABLE public.part_reservation_items
    DROP CONSTRAINT IF EXISTS CK_part_reservation_items_issued;

ALTER TABLE public.part_reservation_items
    ADD CONSTRAINT CK_part_reservation_items_issued
    CHECK (quantity_issued >= 0 AND quantity_reserved >= quantity_issued);
