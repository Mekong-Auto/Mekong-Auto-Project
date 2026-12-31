BEGIN;

-- Preserve legacy URLs for existing records. New drafts are saved before a scan is uploaded.
ALTER TABLE public.vehicle_handovers ALTER COLUMN customer_signature_url DROP NOT NULL;

CREATE TABLE IF NOT EXISTS public.vehicle_handover_signed_documents (
    document_id UUID PRIMARY KEY,
    handover_id UUID NOT NULL REFERENCES public.vehicle_handovers(handover_id),
    storage_key TEXT NOT NULL UNIQUE,
    content_type VARCHAR(32) NOT NULL CHECK (content_type IN ('application/pdf', 'image/jpeg', 'image/png')),
    size_bytes BIGINT NOT NULL CHECK (size_bytes BETWEEN 1 AND 10485760),
    uploaded_by UUID NOT NULL,
    uploaded_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    CHECK (storage_key = 'sales/handovers/' || handover_id::TEXT || '/' || document_id::TEXT)
);

CREATE INDEX IF NOT EXISTS ix_handover_signed_documents_latest
    ON public.vehicle_handover_signed_documents (handover_id, uploaded_at DESC, document_id DESC);

COMMIT;
