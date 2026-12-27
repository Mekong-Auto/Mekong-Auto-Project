-- The document UUID identifies an upload. Never backfill hashes from unverified objects.
BEGIN;
DO $$
BEGIN
    IF current_database() <> 'mekong_sales' THEN
        RAISE EXCEPTION 'MIGRATION-056: expected mekong_sales';
    END IF;
END $$;

ALTER TABLE public.sales_contract_signed_documents
    ADD COLUMN IF NOT EXISTS content_sha256 varchar(64)
        CHECK (content_sha256 ~ '^[0-9a-f]{64}$');
COMMIT;
