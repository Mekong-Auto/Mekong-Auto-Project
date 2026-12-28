-- Migration 053: Khắc phục 2 lỗi partial unique index trên mekong_workshop:
--   1. BLK-D1: Bổ sung 'INSPECTION_COMPLETED' vào các partial unique index phiếu đang mở
--      (ux_job_cards_open_vin, ux_job_cards_open_reception, ux_job_cards_open_warranty_claim)
--      để xe đã hoàn tất gói kiểm tra không bị khóa vĩnh viễn ở các lần vào xưởng kế tiếp.
--   2. BLK-D2: Đổi ux_warranty_claims_job_card sang (job_card_id, claim_type) với điều kiện
--      chỉ áp dụng cho claim đang hoạt động (không phải REJECTED/CANCELLED), cho phép phiếu MIXED
--      lập song song claim WARRANTY & RECALL và lập lại claim mới sau khi claim cũ bị từ chối/hủy.
-- Idempotent: an toàn cho cả Fresh DB lẫn Upgrade Replay (026/032 đều dùng CREATE UNIQUE INDEX IF NOT EXISTS).
BEGIN;

DROP INDEX IF EXISTS public.ux_job_cards_open_vin;
CREATE UNIQUE INDEX IF NOT EXISTS ux_job_cards_open_vin
    ON public.job_cards (vin)
    WHERE status NOT IN ('COMPLETED', 'CLOSED', 'CANCELLED', 'INSPECTION_COMPLETED');

DROP INDEX IF EXISTS public.ux_job_cards_open_reception;
CREATE UNIQUE INDEX IF NOT EXISTS ux_job_cards_open_reception
    ON public.job_cards (reception_id)
    WHERE reception_id IS NOT NULL
      AND status NOT IN ('COMPLETED', 'CLOSED', 'CANCELLED', 'INSPECTION_COMPLETED');

DROP INDEX IF EXISTS public.ux_job_cards_open_warranty_claim;
CREATE UNIQUE INDEX IF NOT EXISTS ux_job_cards_open_warranty_claim
    ON public.job_cards (warranty_claim_id)
    WHERE warranty_claim_id IS NOT NULL
      AND status NOT IN ('COMPLETED', 'CLOSED', 'CANCELLED', 'INSPECTION_COMPLETED');

DROP INDEX IF EXISTS public.ux_warranty_claims_job_card;
CREATE UNIQUE INDEX IF NOT EXISTS ux_warranty_claims_job_card
    ON public.warranty_claims (job_card_id, claim_type)
    WHERE job_card_id IS NOT NULL
      AND COALESCE(UPPER(status), '') NOT IN ('REJECTED', 'CANCELLED');

COMMIT;
