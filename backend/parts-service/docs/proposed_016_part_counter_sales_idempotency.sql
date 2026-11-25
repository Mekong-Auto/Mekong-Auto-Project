-- Proposed migration: Bổ sung cột request_id và payload_hash để hỗ trợ idempotency nâng cao
-- Lưu ý: File này chỉ mang tính đề xuất kiến trúc (Outside CI/Docker migrations).
-- Không thực thi tự động khi chưa được phê duyệt chính thức từ Tech Lead / DBA.

ALTER TABLE public.part_counter_sales
    ADD COLUMN IF NOT EXISTS request_id VARCHAR(128) NULL,
    ADD COLUMN IF NOT EXISTS payload_hash VARCHAR(64) NULL;

CREATE UNIQUE INDEX IF NOT EXISTS UQ_part_counter_sales_request_id
    ON public.part_counter_sales (request_id)
    WHERE request_id IS NOT NULL;
