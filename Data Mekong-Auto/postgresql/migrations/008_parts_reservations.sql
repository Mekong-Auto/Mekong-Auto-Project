-- Migration 008: Thêm bảng quản lý giữ phụ tùng theo Lệnh sửa chữa (Job Card Parts Reservation)
-- Phân hệ: Spare Parts Backend Service (Mekong Auto 3S)
-- Mục đích: Lưu trữ độc lập thông tin giữ chỗ phụ tùng do Parts Service sở hữu khi khách duyệt báo giá
-- Trạng thái vòng đời giữ hàng: ACTIVE, RELEASED, CANCELLED, FULFILLED

CREATE TABLE IF NOT EXISTS public.part_reservations (
    reservation_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    job_card_id UUID NOT NULL,
    quotation_id UUID NOT NULL,
    quotation_version INT NOT NULL CHECK (quotation_version > 0),
    status VARCHAR(20) NOT NULL CHECK (status IN ('ACTIVE', 'RELEASED', 'CANCELLED', 'FULFILLED')),
    notes VARCHAR(255) NULL,
    created_at TIMESTAMP(3) WITHOUT TIME ZONE NOT NULL DEFAULT (CURRENT_TIMESTAMP AT TIME ZONE 'UTC'),
    updated_at TIMESTAMP(3) WITHOUT TIME ZONE NULL,
    CONSTRAINT UQ_part_reservations_quotation UNIQUE (quotation_id, quotation_version)
);

CREATE INDEX IF NOT EXISTS IX_part_reservations_job_card
    ON public.part_reservations(job_card_id, status);

CREATE INDEX IF NOT EXISTS IX_part_reservations_quotation
    ON public.part_reservations(quotation_id);

CREATE TABLE IF NOT EXISTS public.part_reservation_items (
    item_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    reservation_id UUID NOT NULL,
    part_id UUID NOT NULL,
    part_number VARCHAR(64) NOT NULL,
    quantity_reserved INT NOT NULL CHECK (quantity_reserved > 0),
    created_at TIMESTAMP(3) WITHOUT TIME ZONE NOT NULL DEFAULT (CURRENT_TIMESTAMP AT TIME ZONE 'UTC'),
    CONSTRAINT FK_part_reservation_items_reservation
        FOREIGN KEY (reservation_id) REFERENCES public.part_reservations(reservation_id) ON DELETE CASCADE,
    CONSTRAINT FK_part_reservation_items_part
        FOREIGN KEY (part_id) REFERENCES public.parts(part_id) ON DELETE RESTRICT,
    CONSTRAINT UQ_part_reservation_items_part UNIQUE (reservation_id, part_id)
);

CREATE INDEX IF NOT EXISTS IX_part_reservation_items_reservation
    ON public.part_reservation_items(reservation_id);

CREATE INDEX IF NOT EXISTS IX_part_reservation_items_part
    ON public.part_reservation_items(part_id);
