"""Run Sales SQL inside the existing PostgreSQL Docker container, not host PostgreSQL."""
from pathlib import Path
import argparse
from datetime import datetime, timezone
import hashlib
import re
import subprocess
import sys
import tempfile
import uuid


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('action', choices=['check', 'backup', 'migrate', 'run'])
    parser.add_argument('--container', default='mekong-postgres-17')
    parser.add_argument('--user', default='', help='Default: POSTGRES_USER inside the container')
    parser.add_argument('--file', type=Path, help='SQL file for the run action')
    parser.add_argument('--commit-backfill', action='store_true', help='Commit the packaged contact backfill after approval')
    parser.add_argument('--backup-dir', type=Path, help='Backup directory outside the repository; default: system TEMP')
    args = parser.parse_args()
    root = Path(__file__).resolve().parents[3]
    upgrades = Path(__file__).resolve().parent
    if not re.fullmatch(r'[A-Za-z0-9][A-Za-z0-9_.-]*', args.container):
        parser.error('Invalid Docker container name')
    if args.action == 'run' and not args.file:
        parser.error('run requires --file')
    if args.commit_backfill and (args.action != 'run' or args.file.resolve() != (upgrades / 'sales_lead_contact_backfill.sql').resolve()):
        parser.error('--commit-backfill is only valid for the packaged contact backfill')
    if args.file and args.file.resolve() == (upgrades.parent / '03_sales.sql').resolve():
        parser.error('Do not run base schema/seed against an existing Docker database')

    state = subprocess.run(['docker', 'inspect', '--format', '{{.State.Running}}', args.container], capture_output=True)
    if state.returncode or state.stdout.strip() != b'true':
        raise RuntimeError('PostgreSQL container is not running; no service was started or changed')

    def in_container(program, options, data=None):
        # Password stays in the child environment. Force the container socket so host PGHOST
        # or a Windows PostgreSQL instance cannot accidentally become the migration target.
        shell = ('export PGPASSWORD="${PGPASSWORD:-${POSTGRES_PASSWORD:-}}"; '
                 'user="${POSTGRES_USER:-postgres}"; '
                 'if [ -n "$1" ]; then user="$1"; fi; shift; '
                 'exec "$@" -h /var/run/postgresql -p 5432 -U "$user" -d mekong_sales -w')
        result = subprocess.run(['docker', 'exec', '-i', args.container, 'sh', '-c', shell,
                                 'sales-db', args.user, program, *options], input=data,
                                capture_output=True, timeout=180)
        if result.returncode:
            raise RuntimeError(result.stderr.decode('utf-8', errors='replace'))
        return result

    def sql(text):
        result = in_container('psql', ['-X', '-q', '-A', '-t', '-v', 'ON_ERROR_STOP=1'], text.encode('utf-8'))
        sys.stdout.write(result.stdout.decode('utf-8', errors='replace'))
        sys.stderr.write(result.stderr.decode('utf-8', errors='replace'))

    print('CONTAINER=' + args.container, flush=True)
    print('DATABASE=mekong_sales (container Unix socket; not host localhost:5432)', flush=True)
    if args.action == 'check':
        sql("""BEGIN READ ONLY;
SELECT current_database(), current_setting('server_version');
SELECT 'public_tables',count(*) FROM information_schema.tables WHERE table_schema='public' AND table_type='BASE TABLE';
SELECT table_name,column_name FROM information_schema.columns
WHERE table_schema='public' AND table_name='leads'
AND column_name IN ('contact_full_name','contact_phone','customer_converted_at','ai_scoring_status') ORDER BY column_name;
DO $$ DECLARE n BIGINT; BEGIN
IF to_regclass('public.leads') IS NOT NULL THEN
    EXECUTE 'SELECT count(*) FROM public.leads' INTO n;
    RAISE NOTICE 'LEADS_TOTAL=%',n;
END IF;
END $$;
ROLLBACK;""")
        return

    backup_dir = args.backup_dir.resolve() if args.backup_dir else Path(tempfile.mkdtemp(prefix='mekong-sales-docker-backup-'))
    if backup_dir == root or root in backup_dir.parents:
        raise RuntimeError('Backups must be stored outside the Git repository')
    backup_dir.mkdir(parents=True, exist_ok=True)
    stamp = datetime.now(timezone.utc).strftime('%Y%m%d-%H%M%S')
    backup_file = backup_dir / ('mekong_sales-' + stamp + '-' + uuid.uuid4().hex[:8] + '.dump')
    dump = in_container('pg_dump', ['--format=custom']).stdout
    if not dump.startswith(b'PGDMP'):
        raise RuntimeError('Backup is not a PostgreSQL custom archive; no migration executed')
    with backup_file.open('xb') as output:
        output.write(dump)
    print('BACKUP_FILE=' + str(backup_file), flush=True)
    print('BACKUP_SHA256=' + hashlib.sha256(dump).hexdigest(), flush=True)
    if args.action == 'backup':
        return
    if args.action == 'migrate':
        paths = sorted(path for path in (upgrades.parent / 'migrations').iterdir()
                       if re.fullmatch(r'\d{3}_sales(?:_.*)?\.sql', path.name))
        for path in paths:
            print('MIGRATION=' + path.name, flush=True)
            sql(path.read_text(encoding='utf-8-sig'))
    else:
        text = args.file.read_text(encoding='utf-8-sig')
        if args.commit_backfill:
            text, count = re.subn(r'ROLLBACK;\s*$', 'COMMIT;\n', text)
            if count != 1:
                raise RuntimeError('Packaged backfill has no expected final ROLLBACK; nothing executed')
        sql(text)


if __name__ == '__main__':
    try:
        main()
    except (RuntimeError, OSError, subprocess.TimeoutExpired) as error:
        print('ERROR: ' + str(error), file=sys.stderr)
        sys.exit(1)
