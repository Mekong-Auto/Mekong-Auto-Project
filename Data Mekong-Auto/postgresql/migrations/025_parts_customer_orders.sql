-- ============================================================================
-- Migration 025: Bảng quản lý đơn đặt & lịch hẹn lắp đặt phụ tùng của khách hàng
-- Phân hệ: Spare Parts Service (mekong_parts)
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.part_customer_orders (
    order_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_number VARCHAR(32) NOT NULL UNIQUE,
    customer_id UUID NOT NULL,
    part_id UUID NOT NULL,
    part_number VARCHAR(64) NOT NULL,
    part_name VARCHAR(128) NOT NULL,
    unit_price DECIMAL(15,2) NOT NULL CHECK (unit_price >= 0),
    quantity INT NOT NULL DEFAULT 1 CHECK (quantity > 0),
    order_type VARCHAR(16) NOT NULL CHECK (order_type IN ('SERVICE', 'PICKUP')),
    contact_name VARCHAR(128) NOT NULL,
    contact_phone VARCHAR(20) NOT NULL,
    vehicle_info VARCHAR(128) NOT NULL,
    appointment_date DATE NULL,
    notes VARCHAR(500) NULL,
    status VARCHAR(24) NOT NULL CHECK (status IN ('PENDING', 'CONFIRMED', 'COMPLETED', 'CANCELLED')),
    cancel_reason VARCHAR(255) NULL,
    created_at TIMESTAMP(3) WITHOUT TIME ZONE NOT NULL DEFAULT (CURRENT_TIMESTAMP AT TIME ZONE 'UTC'),
    updated_at TIMESTAMP(3) WITHOUT TIME ZONE NOT NULL DEFAULT (CURRENT_TIMESTAMP AT TIME ZONE 'UTC'),
    CONSTRAINT fk_part_customer_orders_part
        FOREIGN KEY (part_id) REFERENCES public.parts(part_id) ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS ix_part_customer_orders_customer
    ON public.part_customer_orders (customer_id, created_at DESC);

CREATE INDEX IF NOT EXISTS ix_part_customer_orders_part
    ON public.part_customer_orders (part_id);
