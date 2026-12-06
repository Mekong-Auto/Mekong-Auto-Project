-- Migration 014: Bổ sung cột status lưu trạng thái kinh doanh thương mại (ACTIVE / DISCONTINUED) cho phụ tùng
-- Phân hệ: Spare Parts Backend Service (Mekong Auto 3S)
-- Mục đích: Khắc phục lỗi @Transient của Part.status, lưu trữ bền vững trạng thái thương mại, hỗ trợ Soft Delete và lọc chính xác ở tầng CSDL

ALTER TABLE public.parts
    ADD COLUMN IF NOT EXISTS status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE';

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint c
        JOIN pg_class t ON c.conrelid = t.oid
        JOIN pg_namespace n ON t.relnamespace = n.oid
        WHERE n.nspname = 'public'
          AND t.relname = 'parts'
          AND c.conname = 'ck_parts_status'
    ) THEN
        ALTER TABLE public.parts
            ADD CONSTRAINT ck_parts_status CHECK (status IN ('ACTIVE', 'DISCONTINUED'));
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_parts_status ON public.parts(status);
