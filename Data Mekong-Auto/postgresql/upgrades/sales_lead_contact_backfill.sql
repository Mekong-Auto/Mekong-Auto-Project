-- Manual, approved manifest only. Requires migrations 020..025.
-- Safe default is ROLLBACK. Change ONLY the last ROLLBACK to COMMIT after rehearsal.
BEGIN;
SET LOCAL TIME ZONE 'UTC';
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '120s';
DO $$ BEGIN
    IF current_database() <> 'mekong_sales' THEN
        RAISE EXCEPTION 'CONTACT-BACKFILL: expected mekong_sales';
    END IF;
    IF to_regclass('migration_input.lead_contact_manifest') IS NULL THEN
        RAISE EXCEPTION 'CONTACT-BACKFILL: approved manifest is required';
    END IF;
END $$;
-- Drain application writes before execution. Lock sources and manifest before validation.
LOCK TABLE public.customers, public.leads IN SHARE ROW EXCLUSIVE MODE;
LOCK TABLE migration_input.lead_contact_manifest IN SHARE MODE;
DO $$ BEGIN
    IF EXISTS (
        SELECT 1
        FROM migration_input.lead_contact_manifest m
        LEFT JOIN public.leads l ON l.lead_id = m.lead_id
        LEFT JOIN public.customers c ON c.customer_id = m.customer_id
        WHERE l.lead_id IS NULL OR c.customer_id IS NULL
           OR l.customer_id IS DISTINCT FROM m.customer_id
           OR md5((to_jsonb(l) - ARRAY['contact_full_name','contact_phone','updated_at'])::text)
                IS DISTINCT FROM m.lead_fingerprint
           OR md5(to_jsonb(c)::text) IS DISTINCT FROM m.customer_fingerprint
           OR (m.fill_name AND (NULLIF(btrim(c.full_name), '') IS NULL
                OR (NULLIF(btrim(l.contact_full_name), '') IS NOT NULL
                    AND l.contact_full_name IS DISTINCT FROM c.full_name)))
           OR (m.fill_phone AND (NULLIF(btrim(c.phone), '') IS NULL
                OR (NULLIF(btrim(l.contact_phone), '') IS NOT NULL
                    AND l.contact_phone IS DISTINCT FROM c.phone)))
    ) THEN
        RAISE EXCEPTION 'CONTACT-BACKFILL: stale, missing or conflicting manifest/source row; no data changed';
    END IF;
END $$;
CREATE TEMP TABLE _contact_before ON COMMIT DROP AS
SELECT l.lead_id, to_jsonb(l) AS data
FROM public.leads l
JOIN migration_input.lead_contact_manifest m USING (lead_id);
CREATE TEMP TABLE _contact_changed (lead_id UUID PRIMARY KEY) ON COMMIT DROP;
DO $$ DECLARE expected BIGINT; changed BIGINT; BEGIN
    SELECT count(*) INTO expected
    FROM public.leads l JOIN migration_input.lead_contact_manifest m USING (lead_id)
    WHERE (m.fill_name AND NULLIF(btrim(l.contact_full_name), '') IS NULL)
       OR (m.fill_phone AND NULLIF(btrim(l.contact_phone), '') IS NULL);

    WITH updated AS (
        UPDATE public.leads l
        SET contact_full_name = CASE
                WHEN m.fill_name AND NULLIF(btrim(l.contact_full_name), '') IS NULL
                THEN c.full_name ELSE l.contact_full_name END,
            contact_phone = CASE
                WHEN m.fill_phone AND NULLIF(btrim(l.contact_phone), '') IS NULL
                THEN c.phone ELSE l.contact_phone END
        FROM migration_input.lead_contact_manifest m
        JOIN public.customers c ON c.customer_id = m.customer_id
        WHERE l.lead_id = m.lead_id AND l.customer_id = m.customer_id
          AND ((m.fill_name AND NULLIF(btrim(l.contact_full_name), '') IS NULL)
            OR (m.fill_phone AND NULLIF(btrim(l.contact_phone), '') IS NULL))
        RETURNING l.lead_id
    ) INSERT INTO _contact_changed SELECT lead_id FROM updated;
    GET DIAGNOSTICS changed = ROW_COUNT;
    IF changed <> expected THEN
        RAISE EXCEPTION 'CONTACT-BACKFILL: RETURNING count mismatch';
    END IF;
    IF EXISTS (
        SELECT 1 FROM _contact_before b
        JOIN public.leads l USING (lead_id)
        JOIN migration_input.lead_contact_manifest m USING (lead_id)
        JOIN public.customers c ON c.customer_id = m.customer_id
        WHERE (to_jsonb(l) - ARRAY['contact_full_name','contact_phone','updated_at'])
            IS DISTINCT FROM (b.data - ARRAY['contact_full_name','contact_phone','updated_at'])
           OR (m.fill_name AND l.contact_full_name IS DISTINCT FROM c.full_name)
           OR (m.fill_phone AND l.contact_phone IS DISTINCT FROM c.phone)
           OR (NOT m.fill_name AND to_jsonb(l)->'contact_full_name' IS DISTINCT FROM b.data->'contact_full_name')
           OR (NOT m.fill_phone AND to_jsonb(l)->'contact_phone' IS DISTINCT FROM b.data->'contact_phone')
    ) THEN
        RAISE EXCEPTION 'CONTACT-BACKFILL: business field/selected contact postcheck failed';
    END IF;
    RAISE NOTICE 'CONTACT_BACKFILL_UPDATED=%; business fields preserved', changed;
END $$;
-- Aggregate evidence only; do not emit customer names or phone numbers in logs.
SELECT count(*) AS updated_leads FROM _contact_changed;
ROLLBACK;
