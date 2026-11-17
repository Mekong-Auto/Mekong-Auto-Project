-- Migration 007: Thêm bảng lịch sử giao dịch và biến động kho phụ tùng (Part Stock Transactions)
-- Phân hệ: Spare Parts Backend Service (Mekong Auto 3S)
-- Mục đích: Lưu vết kiểm toán (Audit Trail) đầy đủ cho các nghiệp vụ:
--   INBOUND_PO, INBOUND_MANUAL, OUTBOUND_WORKSHOP, OUTBOUND_POS, STOCK_ADJUSTMENT

CREATE TABLE IF NOT EXISTS public.part_stock_transactions (
    transaction_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    transaction_type VARCHAR(20) NOT NULL CHECK (transaction_type IN ('INBOUND_PO', 'INBOUND_MANUAL', 'OUTBOUND_WORKSHOP', 'OUTBOUND_POS', 'STOCK_ADJUSTMENT')),
    part_id UUID NOT NULL,
    reference_number VARCHAR(64) NULL,
    quantity_changed INT NOT NULL,
    unit_cost DECIMAL(15,2) NOT NULL CHECK (unit_cost >= 0),
    balance_quantity INT NOT NULL CHECK (balance_quantity >= 0),
    balance_unit_cost DECIMAL(15,2) NOT NULL CHECK (balance_unit_cost >= 0),
    warehouse_location VARCHAR(64) NULL,
    performed_by UUID NULL,
    notes VARCHAR(255) NULL,
    created_at TIMESTAMP(3) WITHOUT TIME ZONE NOT NULL DEFAULT (CURRENT_TIMESTAMP AT TIME ZONE 'UTC'),
    CONSTRAINT FK_part_stock_transactions_part
        FOREIGN KEY (part_id) REFERENCES public.parts(part_id) ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS IX_part_stock_transactions_part
    ON public.part_stock_transactions(part_id, created_at DESC);

CREATE INDEX IF NOT EXISTS IX_part_stock_transactions_reference
    ON public.part_stock_transactions(reference_number);
