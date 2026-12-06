-- Preserve existing scores; old rows are NOT_SCORED because no inference provenance was recorded.
BEGIN;
DO $$
DECLARE
    v_relid REGCLASS;
    v_present INT := 0;
    v_bad TEXT;
BEGIN
    IF current_database() <> 'mekong_sales' THEN
        RAISE EXCEPTION 'MIGRATION-025: wrong database %, expected mekong_sales', current_database();
    END IF;
    v_relid := to_regclass('public.leads');
    IF v_relid IS NULL THEN
        RAISE EXCEPTION 'MIGRATION-025: public.leads does not exist';
    END IF;

    WITH expected(col, typ, nn, exp_def) AS (
        VALUES
            ('ai_scoring_status', 'character varying(32)', true, '''NOT_SCORED''::character varying'),
            ('ai_model_version',  'character varying(120)', false, ''),
            ('ai_scored_at',      'timestamp with time zone', false, '')
    ),
    actual AS (
        SELECT a.attname,
               format_type(a.atttypid, a.atttypmod) AS typ,
               a.attnotnull AS nn,
               a.attidentity::text AS id_flag,
               a.attgenerated::text AS gen_flag,
               COALESCE(pg_get_expr(d.adbin, d.adrelid), '') AS def_expr
        FROM pg_attribute a
        LEFT JOIN pg_attrdef d ON d.adrelid = a.attrelid AND d.adnum = a.attnum
        WHERE a.attrelid = v_relid
          AND a.attname IN ('ai_scoring_status', 'ai_model_version', 'ai_scored_at')
          AND a.attnum > 0
          AND NOT a.attisdropped
    )
    SELECT COUNT(ac.attname),
           string_agg(
               CASE
                   WHEN ac.attname IS NULL THEN NULL
                   WHEN ac.typ <> ex.typ OR ac.nn <> ex.nn OR ac.id_flag <> '' OR ac.gen_flag <> '' OR ac.def_expr <> ex.exp_def
                   THEN format('%s(typ=%s,nn=%s,id=%s,gen=%s,def=%s)', ac.attname, ac.typ, ac.nn, ac.id_flag, ac.gen_flag, ac.def_expr)
                   ELSE NULL
               END,
               ', ' ORDER BY ex.col
           )
    INTO v_present, v_bad
    FROM expected ex
    LEFT JOIN actual ac ON ac.attname = ex.col;

    IF v_bad IS NOT NULL THEN
        RAISE EXCEPTION 'MIGRATION-025: incompatible leads AI scoring metadata column(s): %', v_bad;
    END IF;
    IF v_present = 3 THEN
        RAISE NOTICE 'MIGRATION-025: leads AI scoring metadata columns already verified; skipping DDL.';
        RETURN;
    END IF;
    IF v_present <> 0 THEN
        RAISE EXCEPTION 'MIGRATION-025: partial leads AI scoring metadata columns (% of 3)', v_present;
    END IF;

    ALTER TABLE public.leads
        ADD COLUMN ai_scoring_status VARCHAR(32) NOT NULL DEFAULT 'NOT_SCORED',
        ADD COLUMN ai_model_version VARCHAR(120) NULL,
        ADD COLUMN ai_scored_at TIMESTAMPTZ NULL;
END $$;
COMMIT;
