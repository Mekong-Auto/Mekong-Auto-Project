CREATE TABLE IF NOT EXISTS public.job_card_intake_photos (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    job_card_id UUID NOT NULL REFERENCES public.job_cards(job_card_id) ON DELETE CASCADE,
    object_key VARCHAR(500) NOT NULL,
    photo_url VARCHAR(1000) NOT NULL,
    content_type VARCHAR(32) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_job_card_intake_photos_job_card_id
    ON public.job_card_intake_photos(job_card_id);
