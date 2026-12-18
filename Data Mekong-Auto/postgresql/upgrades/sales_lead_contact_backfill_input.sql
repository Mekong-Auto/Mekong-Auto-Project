-- Manual input only. Never populate this manifest automatically during bootstrap.
BEGIN;
DO $$ BEGIN
    IF current_database() <> 'mekong_sales' THEN
        RAISE EXCEPTION 'CONTACT-INPUT: expected mekong_sales';
    END IF;
    IF to_regclass('public.leads') IS NULL OR to_regclass('public.customers') IS NULL THEN
        RAISE EXCEPTION 'CONTACT-INPUT: Sales v2 tables are required';
    END IF;
END $$;
CREATE SCHEMA IF NOT EXISTS migration_input;
CREATE TABLE IF NOT EXISTS migration_input.lead_contact_manifest (
    lead_id UUID PRIMARY KEY,
    customer_id UUID NOT NULL,
    fill_name BOOLEAN NOT NULL,
    fill_phone BOOLEAN NOT NULL,
    lead_fingerprint TEXT NOT NULL CHECK (lead_fingerprint ~ '^[0-9a-f]{32}$'),
    customer_fingerprint TEXT NOT NULL CHECK (customer_fingerprint ~ '^[0-9a-f]{32}$'),
    CHECK (fill_name OR fill_phone)
);
COMMIT;
