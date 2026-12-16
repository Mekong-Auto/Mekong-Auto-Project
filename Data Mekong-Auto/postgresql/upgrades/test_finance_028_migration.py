#!/usr/bin/env python3
"""
Test tái lập cho migration 028_finance_workshop_parts_payments.sql trên PostgreSQL 17 Docker cô lập.
Dùng --network none, không publish port, không mount volume/host, tự sinh tên riêng và label fixture.
"""
import hashlib
import os
import subprocess
import sys
import time
import uuid
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
BASE_SQL = ROOT / "Data Mekong-Auto" / "postgresql" / "06_finance.sql"
MIG_006 = ROOT / "Data Mekong-Auto" / "postgresql" / "migrations" / "006_finance.sql"
MIG_028 = ROOT / "Data Mekong-Auto" / "postgresql" / "migrations" / "028_finance_workshop_parts_payments.sql"

FIXTURE_LABEL_KEY = "mekong.fixture"
FIXTURE_LABEL_VAL = "finance-028-test"
DB_NAME = "mekong_finance"


def run(cmd, stdin_text=None, check=True):
    res = subprocess.run(
        cmd,
        input=stdin_text,
        text=True,
        encoding="utf-8",
        capture_output=True,
    )
    if check and res.returncode != 0:
        raise RuntimeError(f"Command failed ({res.returncode}): {' '.join(cmd)}\nSTDERR:\n{res.stderr}")
    return res


def psql(container_id, sql, db=DB_NAME, check=True):
    return run(
        ["docker", "exec", "-i", container_id, "psql", "-U", "postgres", "-d", db, "-v", "ON_ERROR_STOP=1", "-At"],
        stdin_text=sql,
        check=check,
    )


def snapshot_full_state(container_id):
    """Checksum toàn dòng các bảng Finance và catalog (cột, constraint, index, trigger) trong schema public."""
    data_sql = """
        SELECT 'invoices|' || COALESCE(string_agg(row_to_json(t)::text || '|' || t.xmin::text, E'\\n' ORDER BY t.invoice_id), '')
        FROM public.invoices t;
        SELECT 'invoice_items|' || COALESCE(string_agg(row_to_json(t)::text || '|' || t.xmin::text, E'\\n' ORDER BY t.item_id), '')
        FROM public.invoice_items t;
        SELECT 'transactions|' || COALESCE(string_agg(row_to_json(t)::text || '|' || t.xmin::text, E'\\n' ORDER BY t.transaction_id), '')
        FROM public.transactions t;
        SELECT 'warranty_records|' || COALESCE(string_agg(row_to_json(t)::text || '|' || t.xmin::text, E'\\n' ORDER BY t.warranty_id), '')
        FROM public.warranty_records t;
    """
    catalog_sql = """
        SELECT c.relname || '|' || a.attnum || '|' || a.attname || '|' || format_type(a.atttypid, a.atttypmod) || '|' || a.attnotnull
        FROM pg_attribute a
        JOIN pg_class c ON c.oid = a.attrelid
        JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = 'public' AND a.attnum > 0 AND NOT a.attisdropped
        ORDER BY c.relname, a.attnum;

        SELECT c.relname || '|' || con.conname || '|' || con.contype::text || '|' || con.convalidated::text || '|' || pg_get_constraintdef(con.oid)
        FROM pg_constraint con
        JOIN pg_class c ON c.oid = con.conrelid
        JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = 'public'
        ORDER BY c.relname, con.conname;

        SELECT tab.relname || '|' || ic.relname || '|' || ix.indisunique || '|' || ix.indisvalid || '|' || ix.indisready || '|' ||
               COALESCE(pg_get_indexdef(ix.indexrelid), '')
        FROM pg_index ix
        JOIN pg_class ic ON ic.oid = ix.indexrelid
        JOIN pg_class tab ON tab.oid = ix.indrelid
        JOIN pg_namespace n ON n.oid = tab.relnamespace
        WHERE n.nspname = 'public'
        ORDER BY tab.relname, ic.relname;

        SELECT tab.relname || '|' || tg.tgname || '|' || tg.tgenabled::text || '|' || tg.tgtype::text || '|' || pg_get_triggerdef(tg.oid)
        FROM pg_trigger tg
        JOIN pg_class tab ON tab.oid = tg.tgrelid
        JOIN pg_namespace n ON n.oid = tab.relnamespace
        WHERE n.nspname = 'public' AND NOT tg.tgisinternal
        ORDER BY tab.relname, tg.tgname;
    """
    data_out = psql(container_id, data_sql).stdout
    cat_out = psql(container_id, catalog_sql).stdout
    data_hash = hashlib.sha256(data_out.encode("utf-8")).hexdigest()
    cat_hash = hashlib.sha256(cat_out.encode("utf-8")).hexdigest()
    return data_hash, cat_hash, data_out


def setup_clean_db(container_id):
    psql(container_id, "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = 'mekong_finance' AND pid <> pg_backend_pid();", db="postgres")
    psql(container_id, f"DROP DATABASE IF EXISTS {DB_NAME};", db="postgres")
    psql(container_id, f"CREATE DATABASE {DB_NAME};", db="postgres")
    psql(container_id, BASE_SQL.read_text(encoding="utf-8"))
    psql(container_id, MIG_006.read_text(encoding="utf-8"))
    psql(container_id, """
        INSERT INTO public.invoices (invoice_id, invoice_number, invoice_type, reference_id, customer_id, subtotal, tax_rate, tax_amount, final_amount, is_cleared)
        VALUES
            ('10000000-0000-4000-8000-000000000001', 'LEG-SRV-1', 'SERVICE_REPAIR', '20000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', 1000.00, 0.10, 100.00, 1100.00, TRUE),
            ('10000000-0000-4000-8000-000000000002', 'LEG-SRV-0', 'SERVICE_REPAIR', '20000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000001', 0.00, 0.10, 0.00, 0.00, TRUE);
        INSERT INTO public.transactions (transaction_id, invoice_id, reference_type, reference_id, payment_purpose, amount, payment_method, cashier_id, status)
        VALUES
            ('50000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 'INVOICE', '10000000-0000-4000-8000-000000000001', 'SERVICE_PAYMENT', 1100.00, 'CASH', '40000000-0000-4000-8000-000000000001', 'CONFIRMED');
    """)
    psql(container_id, MIG_028.read_text(encoding="utf-8"))


def assert_negative_case(container_id, name, tamper_sql, expected_err_substr):
    setup_clean_db(container_id)
    psql(container_id, tamper_sql)
    d_before, c_before, _ = snapshot_full_state(container_id)
    res = psql(container_id, MIG_028.read_text(encoding="utf-8"), check=False)
    if res.returncode == 0:
        raise AssertionError(f"[{name}] Expected migration 028 to FAIL, but it succeeded!")
    if expected_err_substr not in res.stderr:
        raise AssertionError(f"[{name}] Expected error containing '{expected_err_substr}', got:\n{res.stderr}")
    d_after, c_after, _ = snapshot_full_state(container_id)
    if d_before != d_after or c_before != c_after:
        raise AssertionError(f"[{name}] Full data/catalog state changed after failed migration (rollback broken)!")
    print(f"[PASS] Negative case '{name}' stopped & rolled back cleanly (data_hash={d_after[:12]}, catalog_hash={c_after[:12]}): {expected_err_substr}")


def create_isolated_container():
    default_name = f"mekong-fin-028-{int(time.time())}-{uuid.uuid4().hex[:8]}"
    container_name = os.environ.get("FINANCE_028_TEST_CONTAINER", default_name).strip()
    if not container_name:
        raise RuntimeError("FINANCE_028_TEST_CONTAINER must not be blank")

    # Nếu container đã tồn tại thì dừng ngay, không xóa hoặc dùng lại
    existing = run(["docker", "ps", "-a", "--filter", f"name=^/{container_name}$", "--format", "{{.ID}}"]).stdout.strip()
    if existing:
        raise RuntimeError(f"Container '{container_name}' already exists (ID={existing}); refusing to delete or reuse.")

    res = run([
        "docker", "run", "-d",
        "--name", container_name,
        "--network", "none",
        "--label", f"{FIXTURE_LABEL_KEY}={FIXTURE_LABEL_VAL}",
        "-e", "POSTGRES_HOST_AUTH_METHOD=trust",
        "postgres:17-alpine",
    ])
    container_id = res.stdout.strip()
    if not container_id:
        raise RuntimeError("Failed to obtain created container ID")
    return container_id, container_name


def cleanup_isolated_container(container_id):
    if not container_id:
        return
    label_val = run(
        ["docker", "inspect", "--format", f"{{{{index .Config.Labels \"{FIXTURE_LABEL_KEY}\"}}}}", container_id],
        check=False,
    ).stdout.strip()
    if label_val != FIXTURE_LABEL_VAL:
        print(f"[WARN] Refusing cleanup for container {container_id}: unexpected label '{label_val}'", file=sys.stderr)
        return
    run(["docker", "rm", "-f", "-v", container_id], check=False)


def main():
    container_id = None
    try:
        container_id, container_name = create_isolated_container()
        print(f"[INFO] Created isolated fixture container '{container_name}' (ID={container_id[:12]}, network=none)")

        for _ in range(30):
            r = run(["docker", "exec", container_id, "pg_isready", "-U", "postgres"], check=False)
            if r.returncode == 0:
                break
            time.sleep(1)
        else:
            raise RuntimeError("PostgreSQL 17 fixture container did not become ready")

        # 1. Test nâng cấp lần đầu & replay bất biến toàn dòng + toàn catalog
        setup_clean_db(container_id)
        d1, c1, _ = snapshot_full_state(container_id)
        psql(container_id, MIG_028.read_text(encoding="utf-8"))
        d2, c2, _ = snapshot_full_state(container_id)
        if d1 != d2 or c1 != c2:
            raise AssertionError(f"Replay mutated full data or catalog!\nData: {d1} != {d2}\nCatalog: {c1} != {c2}")
        print(f"[PASS] First upgrade + Replay full row/xmin/catalog invariant (data_hash={d1}, catalog_hash={c1})")

        # 2. Negative case 1: Index nguồn có WHERE false
        assert_negative_case(
            container_id,
            "index-where-false",
            "DROP INDEX public.uq_invoices_source; CREATE UNIQUE INDEX uq_invoices_source ON public.invoices (invoice_type, reference_id) WHERE false;",
            "uq_invoices_source",
        )

        # 3. Negative case 2: CHECK chứa PARTS_RETAIL nhưng có OR TRUE
        assert_negative_case(
            container_id,
            "check-or-true",
            "ALTER TABLE public.transactions DROP CONSTRAINT CK_transactions_payment_purpose; "
            "ALTER TABLE public.transactions ADD CONSTRAINT CK_transactions_payment_purpose CHECK (payment_purpose IN ('PARTS_RETAIL') OR TRUE);",
            "payment_purpose CHECK constraint invalid definition",
        )

        # 4. Negative case 3: Sai FK transactions.invoice_id (ON DELETE CASCADE thay vì RESTRICT)
        assert_negative_case(
            container_id,
            "fk-wrong-action",
            "ALTER TABLE public.transactions DROP CONSTRAINT fk_transactions_invoice; "
            "ALTER TABLE public.transactions ADD CONSTRAINT fk_transactions_invoice FOREIGN KEY (invoice_id) REFERENCES public.invoices (invoice_id) ON DELETE CASCADE;",
            "FK transactions.invoice_id",
        )

        # 5. Negative case 4: Sai kiểu cột transactions (currency thành varchar(10))
        assert_negative_case(
            container_id,
            "tx-wrong-column-type",
            "ALTER TABLE public.transactions ALTER COLUMN currency TYPE VARCHAR(10);",
            "public.transactions column mismatch",
        )

        # 6. Negative case 5: Trigger disabled
        assert_negative_case(
            container_id,
            "trigger-disabled",
            "ALTER TABLE public.invoices DISABLE TRIGGER trg_invoices_updated_at;",
            "trigger trg_invoices_updated_at",
        )

        # 7. Negative case 6: paid_amount lệch tổng CONFIRMED
        assert_negative_case(
            container_id,
            "paid-amount-mismatch",
            "ALTER TABLE public.invoices DISABLE TRIGGER trg_invoices_updated_at; "
            "UPDATE public.invoices SET paid_amount = 500.00, status = 'PARTIALLY_PAID', is_cleared = FALSE WHERE invoice_number = 'LEG-SRV-1'; "
            "ALTER TABLE public.invoices ENABLE TRIGGER trg_invoices_updated_at;",
            "inconsistent invoice/payment rows",
        )

        print("ALL 7 MIGRATION-028 TEST CASES PASSED (1 full-state replay + 6 negative).")
    finally:
        cleanup_isolated_container(container_id)


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        print(f"[FAIL] {exc}", file=sys.stderr)
        sys.exit(1)
