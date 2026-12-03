ALTER TABLE public.service_quotations
    ADD COLUMN IF NOT EXISTS sent_at TIMESTAMP(3),
    ADD COLUMN IF NOT EXISTS parts_reserved_at TIMESTAMP(3);

UPDATE public.service_quotations
SET sent_at = COALESCE(updated_at, created_at, NOW()) AT TIME ZONE 'Asia/Ho_Chi_Minh'
WHERE sent_at IS NULL
  AND status IN ('SENT_TO_CUSTOMER', 'PARTIALLY_APPROVED', 'APPROVED', 'REJECTED');
