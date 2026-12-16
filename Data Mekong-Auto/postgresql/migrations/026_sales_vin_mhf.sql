-- Sales v2: accept Toyota MHF VINs; exact catalog guards, no row changes, replay safe.
BEGIN;
SET LOCAL lock_timeout='5s'; SET LOCAL statement_timeout='120s';
LOCK TABLE public.test_drive_appointments,public.vin_reservations,public.sales_contracts,public.vehicle_handovers IN SHARE ROW EXCLUSIVE MODE;
CREATE TEMP TABLE _vin_baseline(tbl text,n bigint,h text) ON COMMIT DROP;
DO $$ DECLARE r record; d text; expected_old text; expected_new text; n bigint; h text; BEGIN
IF current_database()<>'mekong_sales' THEN RAISE EXCEPTION 'Wrong database'; END IF;
FOR r IN SELECT * FROM (VALUES
('test_drive_appointments','vehicle_inventory_id','test_drive_appointments_vehicle_inventory_id_check'),
('vin_reservations','vin','vin_reservations_vin_check'),
('sales_contracts','vin','sales_contracts_vin_check'),
('vehicle_handovers','vin','vehicle_handovers_vin_check')) AS v(tbl,col,con) LOOP
SELECT pg_get_constraintdef(c.oid,true) INTO d FROM pg_constraint c WHERE c.conrelid=to_regclass('public.'||r.tbl) AND c.conname=r.con AND c.contype='c' AND c.convalidated;
expected_old=format('CHECK (%I::text ~ %L::text)',r.col,'^(MR2|MR0|RKL|RL4|JTN)[A-HJ-NPR-Z0-9]{14}$');
expected_new=format('CHECK (%I::text ~ %L::text)',r.col,'^(MR2|MR0|RKL|RL4|JTN|MHF)[A-HJ-NPR-Z0-9]{14}$');
IF d IS NULL OR d NOT IN(expected_old,expected_new) THEN RAISE EXCEPTION 'VIN constraint unexpected on %: %',r.tbl,d; END IF;
EXECUTE format('SELECT count(*),md5(COALESCE(string_agg(md5(to_jsonb(t)::text),'''' ORDER BY md5(to_jsonb(t)::text) COLLATE "C"),'''')) FROM public.%I t',r.tbl) INTO n,h;
INSERT INTO _vin_baseline VALUES(r.tbl,n,h);
IF d=expected_old THEN
EXECUTE format('ALTER TABLE public.%I DROP CONSTRAINT %I',r.tbl,r.con);
EXECUTE format('ALTER TABLE public.%I ADD CONSTRAINT %I CHECK (%I ~ %L)',r.tbl,r.con,r.col,'^(MR2|MR0|RKL|RL4|JTN|MHF)[A-HJ-NPR-Z0-9]{14}$');
END IF;
SELECT pg_get_constraintdef(c.oid,true) INTO d FROM pg_constraint c WHERE c.conrelid=to_regclass('public.'||r.tbl) AND c.conname=r.con AND c.convalidated;
IF d<>expected_new THEN RAISE EXCEPTION 'VIN postcheck failed'; END IF;
END LOOP;
END $$;
DO $$ DECLARE r record;n bigint;h text;BEGIN
FOR r IN SELECT * FROM _vin_baseline LOOP
EXECUTE format('SELECT count(*),md5(COALESCE(string_agg(md5(to_jsonb(t)::text),'''' ORDER BY md5(to_jsonb(t)::text) COLLATE "C"),'''')) FROM public.%I t',r.tbl) INTO n,h;
IF n<>r.n OR h<>r.h THEN RAISE EXCEPTION 'VIN data changed: %',r.tbl; END IF;
END LOOP;
RAISE NOTICE 'FOUR_VALIDATED_MHF_CHECKS_DATA_UNCHANGED';
END $$;
COMMIT;
