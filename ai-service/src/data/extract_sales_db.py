from __future__ import annotations

import argparse
import os
from pathlib import Path
from typing import Any, Sequence

import pandas as pd

# Point-in-time read-only extraction query aligned with Data Mekong-Auto/postgresql/03_sales.sql.
# Strictly excludes PII (contact_*, customers.*) and post-outcome leakage fields
# (lead_status, ai_score, ai_classification, paid_amount, contract_status).
SALES_LEAD_SNAPSHOT_SQL = """
WITH first_signed AS (
    SELECT
        lead_id,
        MIN(signed_at) AS first_signed_at
    FROM public.sales_contracts
    WHERE signed_at IS NOT NULL
    GROUP BY lead_id
),
lead_anchor AS (
    SELECT
        l.lead_id,
        CASE UPPER(BTRIM(l.source))
            WHEN 'WEB_PORTAL' THEN 'WEBSITE'
            WHEN 'SHOWROOM_DIRECT' THEN 'SHOWROOM'
            WHEN 'HOTLINE' THEN 'PHONE'
            ELSE UPPER(BTRIM(l.source))
        END AS source,
        l.interested_model_id,
        l.budget_min,
        l.budget_max,
        l.last_contact_date,
        l.next_follow_up_date,
        l.created_at,
        CASE
            WHEN fs.first_signed_at IS NOT NULL THEN
                GREATEST(
                    l.created_at,
                    LEAST(
                        COALESCE(l.ai_scored_at, l.updated_at, l.created_at),
                        fs.first_signed_at - INTERVAL '1 second'
                    )
                )
            ELSE GREATEST(l.created_at, COALESCE(l.ai_scored_at, l.updated_at, l.created_at))
        END AS scoring_timestamp,
        CASE WHEN fs.first_signed_at IS NOT NULL THEN 1 ELSE 0 END AS converted
    FROM public.leads l
    LEFT JOIN first_signed fs ON fs.lead_id = l.lead_id
)
SELECT
    la.lead_id::text AS lead_id,
    la.source,
    la.interested_model_id,
    la.budget_min::double precision AS budget_min,
    la.budget_max::double precision AS budget_max,
    CASE
        WHEN la.last_contact_date IS NULL OR la.last_contact_date > la.scoring_timestamp THEN NULL
        ELSE la.last_contact_date
    END AS last_contact_date,
    CASE
        WHEN la.next_follow_up_date IS NULL OR la.next_follow_up_date < la.scoring_timestamp THEN NULL
        ELSE la.next_follow_up_date
    END AS next_follow_up_date,
    la.created_at,
    la.scoring_timestamp,
    COALESCE((
        SELECT COUNT(*)
        FROM public.test_drive_appointments td
        WHERE td.lead_id = la.lead_id
          AND td.status = 'COMPLETED'
          AND td.appointment_date <= la.scoring_timestamp
    ), 0)::integer AS test_drive_count,
    COALESCE((
        SELECT COUNT(*)
        FROM public.sales_quotations sq
        WHERE sq.lead_id = la.lead_id
          AND sq.created_at <= la.scoring_timestamp
    ), 0)::integer AS quotation_count,
    la.converted
FROM lead_anchor la
ORDER BY la.created_at ASC, la.lead_id ASC
""".strip()

EXTRACTED_COLUMNS = (
    "lead_id",
    "source",
    "interested_model_id",
    "budget_min",
    "budget_max",
    "last_contact_date",
    "next_follow_up_date",
    "created_at",
    "scoring_timestamp",
    "test_drive_count",
    "quotation_count",
    "converted",
)


def rows_to_dataframe(rows: Sequence[Sequence[Any]], columns: Sequence[str] | None = None) -> pd.DataFrame:
    cols = list(columns) if columns is not None else list(EXTRACTED_COLUMNS)
    frame = pd.DataFrame(rows, columns=cols)
    if frame.empty:
        return frame
    frame["source"] = frame["source"].astype(str).str.strip().str.upper()
    frame["interested_model_id"] = pd.to_numeric(frame["interested_model_id"], errors="coerce")
    frame["budget_min"] = pd.to_numeric(frame["budget_min"], errors="coerce")
    frame["budget_max"] = pd.to_numeric(frame["budget_max"], errors="coerce")
    frame["test_drive_count"] = pd.to_numeric(frame["test_drive_count"], errors="coerce").fillna(0).astype(int)
    frame["quotation_count"] = pd.to_numeric(frame["quotation_count"], errors="coerce").fillna(0).astype(int)
    frame["converted"] = pd.to_numeric(frame["converted"], errors="coerce").fillna(0).astype(int)
    return frame


def extract_from_connection(connection: Any, limit: int | None = None) -> pd.DataFrame:
    """Execute read-only point-in-time SQL extraction on an open DB-API 2.0 connection."""
    query = SALES_LEAD_SNAPSHOT_SQL
    params: tuple[Any, ...] = ()
    if limit is not None:
        if limit <= 0:
            raise ValueError("limit must be a positive integer")
        query = f"{query}\nLIMIT %s"
        params = (limit,)

    with connection.cursor() as cursor:
        cursor.execute("SET TRANSACTION READ ONLY")
        cursor.execute(query, params) if params else cursor.execute(query)
        rows = cursor.fetchall()
        columns = [desc[0] for desc in cursor.description] if cursor.description else list(EXTRACTED_COLUMNS)
    return rows_to_dataframe(rows, columns)


def _open_postgres_connection(dsn: str) -> Any:
    try:
        import psycopg  # type: ignore[import-not-found]

        return psycopg.connect(dsn)
    except ImportError:
        pass

    try:
        import psycopg2  # type: ignore[import-not-found]

        return psycopg2.connect(dsn)
    except ImportError as exc:
        raise RuntimeError(
            "PostgreSQL driver not installed. Install `psycopg[binary]` or `psycopg2-binary` "
            "to extract training data from mekong_sales."
        ) from exc


def extract_sales_training_data(dsn: str | None = None, limit: int | None = None) -> pd.DataFrame:
    resolved_dsn = (dsn or os.getenv("SALES_DB_DSN", "")).strip()
    if not resolved_dsn:
        raise RuntimeError("Missing PostgreSQL DSN. Provide --dsn or set SALES_DB_DSN.")
    conn = _open_postgres_connection(resolved_dsn)
    try:
        return extract_from_connection(conn, limit=limit)
    finally:
        conn.close()


def main() -> None:
    parser = argparse.ArgumentParser(description="Extract leak-free point-in-time training data from mekong_sales PostgreSQL.")
    parser.add_argument("--dsn", default=None, help="PostgreSQL DSN (or set SALES_DB_DSN env var).")
    parser.add_argument("--output", required=True, help="Output CSV path.")
    parser.add_argument("--limit", type=int, default=None, help="Optional row limit for sampling.")
    args = parser.parse_args()

    df = extract_sales_training_data(dsn=args.dsn, limit=args.limit)
    output_path = Path(args.output)
    output_path.parent.mkdir(parents=True, exist_ok=True)
    df.to_csv(output_path, index=False)
    print(f"Extracted {len(df)} leak-free rows (converted={int(df['converted'].sum()) if len(df) else 0}) to {output_path}")


if __name__ == "__main__":
    main()
