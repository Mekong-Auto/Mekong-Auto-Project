#!/usr/bin/env python3
"""Exercise the 6-DB CI bootstrap, upgrade/replay and populated Finance ledgers.

Docker PostgreSQL 17 fixture only: unique IDs, network none, no published ports or
host/production mounts. No changes to the checkout or existing Docker resources.
"""
import argparse
import hashlib
import io
import json
from pathlib import Path
import shutil
import subprocess
import tarfile
import tempfile
import time
import uuid

ROOT = Path(__file__).resolve().parents[3]
LABEL = "finance-bootstrap-replay"
DATABASES = ("identity", "sales", "vehicle", "workshop", "parts", "finance")
EVIDENCE = Path(tempfile.mkdtemp(prefix="mekong-finance-bootstrap-"))


def command(args, *, data=None, check=True):
    result = subprocess.run(args, input=data, capture_output=True, timeout=240)
    if check and result.returncode:
        raise RuntimeError("Command failed: " + args[0] + "\n" + result.stderr.decode("utf-8", errors="replace")[-6000:])
    return result


class Fixture:
    def __init__(self, payload):
        self.id = None
        self.payload = payload

    def __enter__(self):
        name = "mekong-fin-bootstrap-" + uuid.uuid4().hex[:12]
        self.id = command(["docker", "run", "-d", "--name", name, "--network", "none",
                           "--label", "mekong.fixture=" + LABEL,
                           "-e", "POSTGRES_HOST_AUTH_METHOD=trust", "postgres:17-alpine"]).stdout.decode().strip()
        try:
            for _ in range(40):
                if command(["docker", "exec", self.id, "pg_isready", "-U", "postgres"], check=False).returncode == 0:
                    break
                time.sleep(1)
            else:
                raise RuntimeError("PostgreSQL fixture not ready")
            command(["docker", "cp", str(self.payload), self.id + ":/payload"])
            return self
        except Exception:
            self.close()
            raise

    def __exit__(self, *args):
        self.close()

    def close(self):
        if self.id:
            metadata = json.loads(command(["docker", "inspect", self.id]).stdout)[0]
            if metadata["Id"] != self.id or metadata["Config"].get("Labels", {}).get("mekong.fixture") != LABEL:
                raise RuntimeError("Refusing cleanup: fixture ID/label mismatch")
            command(["docker", "rm", "-f", "-v", self.id])
            self.id = None

    def sql(self, text, check=True):
        return command(["docker", "exec", "-i", self.id, "psql", "-X", "-U", "postgres",
                        "-d", "mekong_finance", "-v", "ON_ERROR_STOP=1", "-At"],
                       data=text.encode("utf-8"), check=check)

    def bootstrap(self, source, name, existing=False):
        result = command(["docker", "exec", "-e", "PGHOST=/var/run/postgresql",
                          "-e", "POSTGRES_USER=postgres", "-e", "POSTGRES_DB=postgres",
                          "-e", "APP_ENV=development", "-e", "PGOPTIONS=-c client_min_messages=warning",
                          "-e", "SCRIPTS_DIR=/payload/" + source + "/postgresql", self.id,
                          "sh", "/payload/" + source + "/database-init.sh"], check=False)
        (EVIDENCE / (name + ".log")).write_bytes(result.stdout + b"\n" + result.stderr)
        if result.returncode:
            raise AssertionError(name + " failed; see " + str(EVIDENCE / (name + ".log")))
        if existing:
            output = result.stdout.decode("utf-8", errors="replace")
            for database in DATABASES:
                assert "[preflight] mekong_" + database + " state=EXISTING" in output, (name, database)
        print("[PASS] " + name, flush=True)

    def snapshot(self):
        """All public Finance table rows + xmin, and schema definitions (not physical catalog tuples)."""
        tables = self.sql("SELECT tablename FROM pg_tables WHERE schemaname='public' ORDER BY tablename;").stdout.decode().splitlines()
        rows = []
        for table in tables:
            quoted = '"' + table.replace('"', '""') + '"'
            rows.append(self.sql("SELECT to_jsonb(r)::text || '|' || r.xmin::text FROM public." + quoted
                                 + " r ORDER BY (to_jsonb(r)::text) COLLATE \"C\";").stdout)
        schema = self.sql("""
            SELECT c.relname,a.attname,format_type(a.atttypid,a.atttypmod),a.attnotnull
            FROM pg_attribute a JOIN pg_class c ON c.oid=a.attrelid JOIN pg_namespace n ON n.oid=c.relnamespace
            WHERE n.nspname='public' AND a.attnum>0 AND NOT a.attisdropped ORDER BY c.relname,a.attnum;
            SELECT conrelid::regclass::text,conname,convalidated,pg_get_constraintdef(oid)
            FROM pg_constraint WHERE connamespace='public'::regnamespace ORDER BY 1,2;
            SELECT tablename,indexname,indexdef FROM pg_indexes WHERE schemaname='public' ORDER BY 1,2;
            SELECT tgrelid::regclass::text,tgname,tgenabled,pg_get_triggerdef(oid)
            FROM pg_trigger WHERE tgrelid IN (SELECT oid FROM pg_class WHERE relnamespace='public'::regnamespace)
              AND NOT tgisinternal ORDER BY 1,2;
        """).stdout
        return hashlib.sha256(b"\n".join(rows)).hexdigest(), hashlib.sha256(schema).hexdigest()


def copy_source(root, target):
    target.mkdir(parents=True)
    if root == ROOT:
        # Match the Git checkout's canonical casing on Linux even if the Windows
        # working directory retained an older filename case after a rename.
        prefix = "Data Mekong-Auto/postgresql/"
        names = command(["git", "-C", str(ROOT), "ls-files", "-z", "--", prefix]).stdout.decode("utf-8").split("\0")
        for name in filter(None, names):
            destination = target / "postgresql" / name[len(prefix):]
            destination.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(root / name, destination)
    else:
        shutil.copytree(root / "Data Mekong-Auto/postgresql", target / "postgresql")
    init = (root / "devops/docker/database-init.sh").read_bytes().replace(b"\r\n", b"\n")
    (target / "database-init.sh").write_bytes(init)


def check_legacy_receipt_upgrade(fixture):
    """Reproduce an existing 029 ledger with the three-value CHECK from 006."""
    fixture.sql("""
        INSERT INTO public.transactions(transaction_id,reference_type,reference_id,payment_purpose,
            amount,payment_method,cashier_id,status,currency,idempotency_key,created_at)
        VALUES ('51000000-0000-4000-8000-000000000004','SALES_CONTRACT','81000000-0000-4000-8000-000000000004',
            'CONTRACT_INSTALLMENT',300,'BANK_TRANSFER','71000000-0000-4000-8000-000000000001',
            'CONFIRMED','VND','legacy-contract-payment',CURRENT_TIMESTAMP);
        INSERT INTO public.sales_receipt_links(transaction_id,kind,reservation_id,contract_id,lead_id,vin)
        VALUES ('51000000-0000-4000-8000-000000000004','CONTRACT_PAYMENT','61000000-0000-4000-8000-000000000004',
            '81000000-0000-4000-8000-000000000004','91000000-0000-4000-8000-000000000004','RL4BZ3CDX00000004');
    """)
    original = fixture.snapshot()
    fixture.sql("""
        ALTER TABLE public.transactions DROP CONSTRAINT ck_transactions_reference_type;
        ALTER TABLE public.transactions ADD CONSTRAINT ck_transactions_reference_type
            CHECK (reference_type IN ('INVOICE','SALES_CONTRACT','JOB_CARD'));
    """)
    fixture.bootstrap("pre053", "D1-restore-029-with-existing-links", existing=True)
    assert fixture.snapshot() == original, "029 repair changed existing receipts or did not restore the CHECK"
    fixture.bootstrap("head", "D2-upgrade-repaired-ledger-to-053", existing=True)
    assert fixture.sql("SELECT 'public.registration_expense_transactions'::regclass;").stdout.strip()
    upgraded = fixture.snapshot()
    fixture.bootstrap("head", "D3-replay-repaired-ledger", existing=True)
    assert fixture.snapshot() == upgraded, "Repaired Finance ledger changed on replay"
    print("[PASS] D1-D3 restored reservation CHECK, preserved receipts and applied 053", flush=True)


def check_registration_replay(fixture):
    """A real 053 ledger entry must survive the full migration sequence."""
    fixture.sql("""
        INSERT INTO public.transactions(transaction_id, reference_type, reference_id,
            payment_purpose, amount, payment_method, cashier_id, status, currency, idempotency_key, created_at)
        VALUES ('51000000-0000-4000-8000-000000000005', 'REGISTRATION_EXPENSE',
            '61000000-0000-4000-8000-000000000003', 'REGISTRATION_FEE', 35000000, 'BANK_TRANSFER',
            '71000000-0000-4000-8000-000000000001', 'CONFIRMED', 'VND', 'c2-registration-replay', CURRENT_TIMESTAMP);
        INSERT INTO public.registration_expense_transactions(transaction_id, registration_expense_id,
            contract_id, entry_type, amount, payment_method, cashier_id, idempotency_key, payload_hash)
        VALUES ('51000000-0000-4000-8000-000000000005', '61000000-0000-4000-8000-000000000003',
            '81000000-0000-4000-8000-000000000001', 'COLLECTION', 35000000, 'BANK_TRANSFER',
            '71000000-0000-4000-8000-000000000001', 'c2-registration-replay', repeat('a',64));
    """)
    original = fixture.snapshot()
    fixture.bootstrap("head", "C2-populated-registration-replay", existing=True)
    assert fixture.snapshot() == original, "Registration replay changed Finance rows/xmin/schema"
    print("[PASS] C2 Finance registration entry preserved", flush=True)

    # A disconnected psql session rolls back each failed, uncommitted rename.
    for filename in ("006_finance.sql", "029_finance_sales_receipts.sql"):
        sql = (ROOT / "Data Mekong-Auto/postgresql/migrations" / filename).read_text(encoding="utf-8")
        result = fixture.sql("BEGIN; ALTER TABLE public.registration_expense_transactions "
                             "RENAME TO incomplete_registration;\n" + sql, check=False)
        assert result.returncode != 0 and ("MIGRATION-" + filename[:3]).encode() in result.stderr, filename
        assert fixture.snapshot() == original, "Partial registration schema was accepted or modified"
    print("[PASS] N2 006 and 029 reject 053 CHECK without registration ledger", flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base-ref", default="origin/develop", help="Base commit/ref for the CI upgrade scenario")
    args = parser.parse_args()
    with tempfile.TemporaryDirectory(prefix="mekong-fin-bootstrap-source-") as staging:
        payload = Path(staging) / "payload"
        copy_source(ROOT, payload / "head")
        shutil.copytree(payload / "head", payload / "pre053",
                        ignore=shutil.ignore_patterns("053_finance_registration_expenses.sql"))
        archive = command(["git", "-C", str(ROOT), "archive", "--format=tar", args.base_ref, "--",
                           "Data Mekong-Auto/postgresql", "devops/docker/database-init.sh"]).stdout
        baseline = Path(staging) / "base-checkout"
        with tarfile.open(fileobj=io.BytesIO(archive)) as tar:
            tar.extractall(baseline, filter="data")
        copy_source(baseline, payload / "base")

        with Fixture(payload) as fixture:
            fixture.bootstrap("pre053", "D0-before-registration")
            check_legacy_receipt_upgrade(fixture)

        with Fixture(payload) as fixture:
            fixture.bootstrap("head", "A1-fresh-six-databases")
            original = fixture.snapshot()
            fixture.bootstrap("head", "A2-full-bootstrap-replay", existing=True)
            assert fixture.snapshot() == original, "Finance rows/schema changed on full replay"
            print("[PASS] A2 Finance full-row/xmin/schema invariant", flush=True)

            fixture.sql("""
                INSERT INTO public.transactions(transaction_id,reference_type,reference_id,payment_purpose,amount,
                    payment_method,cashier_id,status,currency,idempotency_key,created_at)
                VALUES ('51000000-0000-4000-8000-000000000001','SALES_RESERVATION','61000000-0000-4000-8000-000000000001',
                    'CAR_DEPOSIT',200,'BANK_TRANSFER','71000000-0000-4000-8000-000000000001','CONFIRMED','VND','bootstrap-deposit',CURRENT_TIMESTAMP),
                    ('51000000-0000-4000-8000-000000000002','SALES_CONTRACT','81000000-0000-4000-8000-000000000001',
                    'CONTRACT_INSTALLMENT',300,'BANK_TRANSFER','71000000-0000-4000-8000-000000000001','CONFIRMED','VND','bootstrap-payment',CURRENT_TIMESTAMP),
                    ('51000000-0000-4000-8000-000000000003','REGISTRATION_EXPENSE','61000000-0000-4000-8000-000000000002',
                    'REGISTRATION_FEE',400,'BANK_TRANSFER','71000000-0000-4000-8000-000000000001','CONFIRMED','VND','bootstrap-registration',CURRENT_TIMESTAMP);
                INSERT INTO public.sales_receipt_links(transaction_id,kind,reservation_id,contract_id,lead_id,vin)
                VALUES ('51000000-0000-4000-8000-000000000001','DEPOSIT','61000000-0000-4000-8000-000000000001',NULL,
                    '91000000-0000-4000-8000-000000000001','RL4BZ3CDX00000001'),
                    ('51000000-0000-4000-8000-000000000002','CONTRACT_PAYMENT','61000000-0000-4000-8000-000000000001',
                    '81000000-0000-4000-8000-000000000001','91000000-0000-4000-8000-000000000001','RL4BZ3CDX00000001');
                INSERT INTO public.registration_expense_transactions(transaction_id,registration_expense_id,
                    contract_id,entry_type,amount,payment_method,cashier_id,idempotency_key,payload_hash)
                VALUES ('51000000-0000-4000-8000-000000000003','61000000-0000-4000-8000-000000000002',
                    '81000000-0000-4000-8000-000000000001','COLLECTION',400,'BANK_TRANSFER',
                    '71000000-0000-4000-8000-000000000001','bootstrap-registration',repeat('0',64));
            """)
            original = fixture.snapshot()
            fixture.bootstrap("head", "C1-populated-finance-ledgers-full-replay", existing=True)
            assert fixture.snapshot() == original, "Receipt/ledger rows or schema changed on full replay"
            print("[PASS] C1 Finance receipt/ledger full-row/xmin/schema invariant", flush=True)
            check_registration_replay(fixture)

            guards = ("006_finance.sql", "029_finance_sales_receipts.sql")
            for case, drift in (
                ("N1 missing registration ledger", """
                    ALTER TABLE public.registration_expense_transactions RENAME TO displaced_registration_ledger;
                """),
                ("N2 unknown CHECK", """
                    ALTER TABLE public.displaced_registration_ledger RENAME TO registration_expense_transactions;
                    ALTER TABLE public.transactions DROP CONSTRAINT ck_transactions_reference_type;
                    ALTER TABLE public.transactions ADD CONSTRAINT ck_transactions_reference_type CHECK (
                        reference_type IN ('INVOICE','SALES_CONTRACT','JOB_CARD',
                            'SALES_RESERVATION','REGISTRATION_EXPENSE') OR TRUE
                    );
                """),
            ):
                fixture.sql(drift)
                original = fixture.snapshot()
                for filename in guards:
                    migration = ROOT / "Data Mekong-Auto/postgresql/migrations" / filename
                    result = fixture.sql(migration.read_text(encoding="utf-8"), check=False)
                    error = ("MIGRATION-" + filename[:3]).encode("ascii")
                    assert result.returncode != 0 and error in result.stderr, (case, filename, result.stderr)
                    assert fixture.snapshot() == original, (case, filename, "schema or rows changed")
                print("[PASS] " + case + " rejected by 006 and 029 without rewriting schema/data", flush=True)

        with Fixture(payload) as fixture:
            fixture.bootstrap("base", "B0-base-six-databases")
            fixture.bootstrap("head", "B1-upgrade-base-to-finance-head", existing=True)
            original = fixture.snapshot()
            fixture.bootstrap("head", "B2-upgrade-full-replay", existing=True)
            assert fixture.snapshot() == original, "Finance rows/schema changed on upgrade replay"
            print("[PASS] B2 Finance full-row/xmin/schema invariant", flush=True)
    print("ALL FINANCE FULL-BOOTSTRAP REGRESSIONS PASSED", flush=True)
    print("Evidence: " + str(EVIDENCE), flush=True)


if __name__ == "__main__":
    main()
