"""Reproducible PostgreSQL 17 tests. Uses only a disposable Docker container."""
from pathlib import Path
import argparse
import hashlib
import json
import os
import re
import subprocess
import sys
import tempfile
import time
import uuid


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--image', default='postgres:17-alpine')
    args = parser.parse_args()
    root = Path(__file__).resolve().parents[3]
    sql_dir = root / 'Data Mekong-Auto' / 'postgresql'
    upgrades = Path(__file__).resolve().parent
    name = 'mekong-contact-test-' + uuid.uuid4().hex[:10]
    evidence = Path(tempfile.mkdtemp(prefix='mekong-contact-delivery-'))
    checks = []

    def docker(*arguments, data=None):
        return subprocess.run(['docker', *arguments], input=data, capture_output=True, timeout=120)

    def query(sql, db='mekong_sales', ok=True):
        result = docker('exec', '-i', name, 'psql', '-X', '-q', '-A', '-t',
                        '-v', 'ON_ERROR_STOP=1', '-U', 'postgres', '-d', db,
                        data=sql.encode('utf-8'))
        out = (result.stdout + result.stderr).decode('utf-8', errors='replace')
        with (evidence / 'postgres.log').open('a', encoding='utf-8') as log:
            log.write(out + '\n')
        if (result.returncode == 0) != ok:
            raise AssertionError(out)
        return out.strip()

    def check(label, condition):
        if not condition:
            raise AssertionError(label)
        checks.append(label)
        print('PASS ' + label, flush=True)

    def docker_cli(action, *arguments):
        result = subprocess.run([sys.executable, str(upgrades / 'sales_docker_db.py'),
                                 action, '--container', name, '--backup-dir', str(evidence),
                                 *map(str, arguments)], capture_output=True, timeout=180)
        out = (result.stdout + result.stderr).decode('utf-8', errors='replace')
        with (evidence / 'docker-cli.log').open('a', encoding='utf-8') as log:
            log.write(out + '\n')
        if result.returncode:
            raise AssertionError(out)
        return out

    seed = (sql_dir / '03_sales.sql').read_text(encoding='utf-8-sig')
    ddl = seed[:seed.index('-- 9. SEED DATA')].rstrip() + '\nCOMMIT;\n'
    migrations = [sql_dir / 'migrations' / '002_sales.sql'] + sorted(
        path for path in (sql_dir / 'migrations').glob('*_sales_*.sql')
        if 19 <= int(path.name[:3]) <= 26)
    manifest_input = (upgrades / 'sales_lead_contact_backfill_input.sql').read_text(encoding='utf-8')
    rehearsal = (upgrades / 'sales_lead_contact_backfill.sql').read_text(encoding='utf-8')
    commit = re.sub(r'ROLLBACK;\s*$', 'COMMIT;\n', rehearsal)
    manifest = """
SET TIME ZONE 'UTC';
INSERT INTO migration_input.lead_contact_manifest
SELECT l.lead_id,l.customer_id,
       NULLIF(btrim(l.contact_full_name),'') IS NULL AND NULLIF(btrim(c.full_name),'') IS NOT NULL,
       NULLIF(btrim(l.contact_phone),'') IS NULL AND NULLIF(btrim(c.phone),'') IS NOT NULL,
       md5((to_jsonb(l)-ARRAY['contact_full_name','contact_phone','updated_at'])::text),
       md5(to_jsonb(c)::text)
FROM public.leads l JOIN public.customers c USING(customer_id)
WHERE (NULLIF(btrim(l.contact_full_name),'') IS NULL AND NULLIF(btrim(c.full_name),'') IS NOT NULL)
   OR (NULLIF(btrim(l.contact_phone),'') IS NULL AND NULLIF(btrim(c.phone),'') IS NOT NULL);
"""
    fixture = """
INSERT INTO customers(customer_id,full_name,phone) VALUES
('10000000-0000-4000-8000-000000000001','Fixture Customer','0900000001'),
('10000000-0000-4000-8000-000000000002','   ','   ');
INSERT INTO leads(lead_id,customer_id,source,interested_model_id,contact_full_name,contact_phone)
SELECT ('20000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,
CASE WHEN n=4 THEN NULL WHEN n=5 THEN '10000000-0000-4000-8000-000000000002'::uuid ELSE '10000000-0000-4000-8000-000000000001'::uuid END,
'EVENT',8,CASE WHEN n IN (2,6) THEN 'Preserved name' WHEN n=3 THEN '   ' ELSE NULL END,
CASE WHEN n IN (3,6) THEN '0900999999' WHEN n=2 THEN '' ELSE NULL END
FROM generate_series(1,6) n;
"""

    def reset(data=False):
        query('DROP DATABASE IF EXISTS mekong_sales;', db='postgres')
        query('CREATE DATABASE mekong_sales;', db='postgres')
        query(seed if data else ddl)
        for path in migrations:
            query(path.read_text(encoding='utf-8-sig'))
        if not data:
            query(fixture)
        query(manifest_input)

    def snapshot():
        return query("SELECT md5(string_agg((to_jsonb(l)||jsonb_build_object('xmin',l.xmin::text))::text,'' ORDER BY lead_id)) FROM leads l;")

    try:
        result = docker('run', '--name', name, '--network', 'none', '--tmpfs',
                        '/var/lib/postgresql/data', '-e', 'POSTGRES_HOST_AUTH_METHOD=trust',
                        '-e', 'POSTGRES_DB=mekong_sales', '-d', args.image)
        if result.returncode:
            raise RuntimeError(result.stderr.decode(errors='replace'))
        for _ in range(60):
            if docker('exec', name, 'pg_isready', '-U', 'postgres').returncode == 0:
                break
            time.sleep(0.5)
        else:
            raise RuntimeError('PostgreSQL did not become ready')

        reset(data=True)
        counts = query("SELECT count(*),count(*) FILTER(WHERE contact_full_name IS NOT NULL AND contact_phone IS NOT NULL),count(*) FILTER(WHERE customer_id IS NULL AND contact_full_name IS NULL AND contact_phone IS NULL) FROM leads;")
        check('fresh_seed_1000_leads_400_contacts_600_unknown', counts == '1000|400|600')
        check('fresh_seed_keeps_conversion_unknown', query('SELECT count(*) FROM leads WHERE customer_converted_at IS NOT NULL OR customer_converted_by IS NOT NULL;') == '0')
        check('docker_cli_targets_container_socket', 'DATABASE=mekong_sales (container Unix socket' in docker_cli('check'))
        backup_out = docker_cli('backup')
        backup_path = Path(next(line.split('=', 1)[1] for line in backup_out.splitlines() if line.startswith('BACKUP_FILE=')))
        check('docker_cli_custom_backup_created', backup_path.read_bytes().startswith(b'PGDMP'))
        query('CREATE DATABASE helper_restore;', db='postgres')
        copied = docker('cp', str(backup_path), name + ':/tmp/helper-backup.dump')
        if copied.returncode:
            raise AssertionError(copied.stderr.decode(errors='replace'))
        restored = docker('exec', name, 'pg_restore', '--exit-on-error', '-U', 'postgres',
                          '-d', 'helper_restore', '/tmp/helper-backup.dump')
        if restored.returncode:
            raise AssertionError(restored.stderr.decode(errors='replace'))
        check('docker_cli_backup_restores_1000_leads', query('SELECT count(*) FROM leads;', db='helper_restore') == '1000')
        before = snapshot()
        docker_cli('migrate')
        check('docker_cli_migration_replay_preserves_rows', snapshot() == before)
        before = snapshot()
        query((sql_dir / 'migrations' / '026_sales_vin_mhf.sql').read_text())
        check('vin_migration_replay_preserves_rows_and_xmin', snapshot() == before)

        reset()
        # Exercise the actual legacy -> MHF constraint transition on valid existing data.
        for table, column, constraint in [
            ('test_drive_appointments','vehicle_inventory_id','test_drive_appointments_vehicle_inventory_id_check'),
            ('vin_reservations','vin','vin_reservations_vin_check'),
            ('sales_contracts','vin','sales_contracts_vin_check'),
            ('vehicle_handovers','vin','vehicle_handovers_vin_check')]:
            query(f"ALTER TABLE {table} DROP CONSTRAINT {constraint}; ALTER TABLE {table} ADD CONSTRAINT {constraint} CHECK ({column} ~ '^(MR2|MR0|RKL|RL4|JTN)[A-HJ-NPR-Z0-9]{{14}}$');")
        vin_sql = (sql_dir / 'migrations' / '026_sales_vin_mhf.sql').read_text()
        query(vin_sql)
        check('four_validated_mhf_constraints', query("SELECT count(*) FROM pg_constraint WHERE contype='c' AND convalidated AND pg_get_constraintdef(oid,true) LIKE '%MHF%';") == '4')
        booking = "INSERT INTO test_drive_appointments(lead_id,sales_staff_id,vehicle_inventory_id,appointment_date,license_image_url) VALUES('20000000-0000-4000-8000-000000000001','90000000-0000-4000-8000-000000000001','%s','2099-01-01T00:00:00Z','https://example.com/test.png');"
        query('BEGIN;' + booking % 'MHFBA3FS2R1055002' + 'ROLLBACK;')
        check('actual_insert_accepts_mhf', True)
        for vin in ['MHFIA3FS2R1055002', 'MHFBA3FS2R105500', 'TSTBA3FS2R1055002']:
            check('actual_insert_rejects_' + vin, 'check constraint' in query(booking % vin, ok=False))

        query(manifest)
        check('manifest_only_three_missing_contacts_with_known_source', query('SELECT count(*) FROM migration_input.lead_contact_manifest;') == '3')
        before = snapshot()
        docker_cli('run', '--file', upgrades / 'sales_lead_contact_backfill.sql')
        check('default_rollback_preserves_rows_xmin_timestamp', snapshot() == before)
        check('commit_changes_three_rows', 'CONTACT_BACKFILL_UPDATED=3' in docker_cli(
            'run', '--file', upgrades / 'sales_lead_contact_backfill.sql', '--commit-backfill'))
        check('existing_name_preserved', query("SELECT contact_full_name,contact_phone FROM leads WHERE lead_id='20000000-0000-4000-8000-000000000002';") == 'Preserved name|0900000001')
        check('existing_phone_preserved', query("SELECT contact_full_name,contact_phone FROM leads WHERE lead_id='20000000-0000-4000-8000-000000000003';") == 'Fixture Customer|0900999999')
        check('no_source_rows_untouched', query("SELECT count(*) FROM leads WHERE lead_id IN ('20000000-0000-4000-8000-000000000004','20000000-0000-4000-8000-000000000005') AND contact_full_name IS NULL AND contact_phone IS NULL;") == '2')
        check('no_conversion_provenance_invented', query('SELECT count(*) FROM leads WHERE customer_converted_at IS NOT NULL OR customer_converted_by IS NOT NULL;') == '0')
        before = snapshot()
        check('replay_updates_zero', 'CONTACT_BACKFILL_UPDATED=0' in query(commit))
        check('replay_preserves_xmin_and_timestamp', snapshot() == before)
        check('wrong_database_rejected', 'expected mekong_sales' in query(commit, db='postgres', ok=False))

        for label, mutation in [
            ('customer_drift', "UPDATE customers SET full_name='Changed source' WHERE customer_id='10000000-0000-4000-8000-000000000001';"),
            ('lead_contact_conflict', "UPDATE leads SET contact_full_name='Concurrent edit' WHERE lead_id='20000000-0000-4000-8000-000000000001';"),
            ('lead_owner_drift', "UPDATE leads SET assigned_sales_staff_id='90000000-0000-4000-8000-000000000001' WHERE lead_id='20000000-0000-4000-8000-000000000001';")]:
            reset()
            query(manifest)
            query(mutation)
            before = snapshot()
            check(label + '_rejected', 'stale, missing or conflicting' in query(commit, ok=False))
            check(label + '_abort_preserves_all_leads', snapshot() == before)

        reset()
        query('DROP SCHEMA migration_input CASCADE;')
        check('missing_manifest_rejected', 'approved manifest is required' in query(commit, ok=False))
        query("ALTER TABLE vin_reservations DROP CONSTRAINT vin_reservations_vin_check; ALTER TABLE vin_reservations ADD CONSTRAINT vin_reservations_vin_check CHECK (vin IS NOT NULL);")
        check('unknown_vin_constraint_rejected', 'VIN constraint unexpected' in query(vin_sql, ok=False))
        print('ALL_CONTACT_DELIVERY_TESTS=PASS', flush=True)
    finally:
        docker('rm', '-f', name)
        (evidence / 'summary.json').write_text(json.dumps({'checks': checks, 'count': len(checks)}, indent=2), encoding='utf-8')
        print('EVIDENCE=' + str(evidence), flush=True)


if __name__ == '__main__':
    main()
