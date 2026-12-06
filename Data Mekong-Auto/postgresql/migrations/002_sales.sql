-- =============================================================================
-- 002_sales.sql
-- Guard an toàn cho PostgreSQL schema v2 (mekong_sales).
-- Chú ý: Guard chỉ kiểm tra sự tồn tại của 4 bảng v2 và đủ tên cột bắt buộc v2
-- (không tự kiểm kiểu dữ liệu, default, generated expression, constraint hay index).
-- Nếu đạt chuẩn v2: bỏ qua toàn bộ DDL legacy v1 bằng RAISE NOTICE + RETURN.
-- Nếu thiếu bảng, thiếu cột hoặc trộn schema v1/v2: RAISE EXCEPTION trước mọi DDL.
-- Nhánh DDL v1 legacy bị vô hiệu hóa hoàn toàn do repo không có schema v1 đầy đủ.
-- =============================================================================

DO $$
DECLARE
    v_missing_tables TEXT[];
    v_missing_cols   TEXT[];
    v_table_name     TEXT;
    v_expected_cols  TEXT[];
    v_checks CONSTANT JSONB := '[
        {
            "table": "sales_contracts",
            "columns": [
                "contract_id", "contract_number", "lead_id", "quotation_id",
                "reservation_id", "customer_id", "vin", "sales_staff_id",
                "total_price", "paid_amount", "payment_method_expected", "contract_status",
                "pdi_passed_snapshot", "created_at", "signed_at", "updated_at"
            ]
        },
        {
            "table": "sales_contract_items",
            "columns": [
                "item_id", "contract_id", "item_type", "item_name",
                "promotion_id", "quantity", "unit_price", "discount_amount", "line_total"
            ]
        },
        {
            "table": "registration_expenses",
            "columns": [
                "expense_id", "contract_id", "case_code", "tax_fee_estimated",
                "plate_fee_estimated", "inspection_fee_estimated", "service_fee",
                "total_collected", "total_actual_spent", "refund_or_supplement_amount",
                "assigned_staff_id", "license_plate_issued", "status", "notes",
                "created_at", "updated_at"
            ]
        },
        {
            "table": "bank_loan_dossiers",
            "columns": [
                "dossier_id", "contract_id", "bank_name", "application_reference",
                "loan_amount_requested", "loan_amount_approved", "interest_rate_annual",
                "loan_term_months", "status", "guarantee_letter_url", "disbursed_at",
                "updated_by", "notes", "created_at", "updated_at"
            ]
        }
    ]'::jsonb;
    v_entry JSONB;
BEGIN
    SELECT array_agg(t.tbl ORDER BY t.tbl)
    INTO v_missing_tables
    FROM (
        SELECT elem->>'table' AS tbl
        FROM jsonb_array_elements(v_checks) AS elem
    ) t
    WHERE to_regclass('public.' || t.tbl) IS NULL;

    IF v_missing_tables IS NOT NULL THEN
        RAISE EXCEPTION '002_sales.sql: missing required v2 table(s) in schema public: %. Legacy v1 DDL is disabled.',
            v_missing_tables;
    END IF;

    FOR v_entry IN SELECT * FROM jsonb_array_elements(v_checks)
    LOOP
        v_table_name := v_entry->>'table';
        SELECT array_agg(c)
        INTO v_expected_cols
        FROM jsonb_array_elements_text(v_entry->'columns') AS c;

        SELECT array_agg(req.col ORDER BY req.col)
        INTO v_missing_cols
        FROM unnest(v_expected_cols) AS req(col)
        WHERE NOT EXISTS (
            SELECT 1
            FROM information_schema.columns col_info
            WHERE col_info.table_schema = 'public'
              AND col_info.table_name = v_table_name
              AND col_info.column_name = req.col
        );

        IF v_missing_cols IS NOT NULL THEN
            RAISE EXCEPTION '002_sales.sql: table public.% is missing required v2 column(s): %. Mixed or incompatible schema rejected before any DDL.',
                v_table_name, v_missing_cols;
        END IF;
    END LOOP;

    RAISE NOTICE '002_sales.sql: PostgreSQL v2 sales schema verified (4 tables, required columns present); skipping legacy v1 DDL.';
    RETURN;
END
$$;
