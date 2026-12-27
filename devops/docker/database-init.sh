#!/bin/sh
set -eu

export LC_ALL=C

SCRIPTS_DIR="${SCRIPTS_DIR:-/scripts}"
PGHOST="${PGHOST:-postgres}"
POSTGRES_USER="${POSTGRES_USER:-postgres}"
POSTGRES_DB="${POSTGRES_DB:-postgres}"
APP_ENV="${APP_ENV:-development}"
MINIO_PUBLIC_URL="${MINIO_PUBLIC_URL:-http://localhost:9000}"

DATABASES="mekong_identity mekong_sales mekong_vehicle mekong_workshop mekong_parts mekong_finance"

run_psql() {
  db="$1"
  shift
  psql -h "$PGHOST" -U "$POSTGRES_USER" -d "$db" -v ON_ERROR_STOP=1 "$@"
}

query_scalar() {
  db="$1"
  sql="$2"
  psql -h "$PGHOST" -U "$POSTGRES_USER" -d "$db" -v ON_ERROR_STOP=1 -tAc "$sql"
}

check_schema_table_cols() {
  db="$1"
  values_sql="$2"
  query_scalar "$db" "
    WITH checks(tbl, required_cols) AS (
      VALUES
        $values_sql
    ),
    missing AS (
      SELECT c.tbl
      FROM checks c
      WHERE to_regclass('public.' || c.tbl) IS NULL
         OR EXISTS (
           SELECT 1
           FROM unnest(c.required_cols) AS col
           WHERE NOT EXISTS (
             SELECT 1
             FROM information_schema.columns ic
             WHERE ic.table_schema = 'public'
               AND ic.table_name = c.tbl
               AND ic.column_name = col
           )
         )
    )
    SELECT CASE WHEN EXISTS (SELECT 1 FROM missing) THEN 'LEGACY_OR_UNKNOWN' ELSE 'EXISTING' END;
  "
}

check_identity_existing() {
  check_schema_table_cols "$1" "
    ('users', ARRAY['user_id','username','password_hash','full_name','email','phone','department','user_type','is_active']),
    ('roles', ARRAY['role_id','role_code','role_name']),
    ('permissions', ARRAY['permission_id','permission_code','module']),
    ('role_permissions', ARRAY['role_id','permission_id']),
    ('user_roles', ARRAY['user_id','role_id']),
    ('audit_logs', ARRAY['log_id','user_id','action','entity_name','entity_id'])
  "
}

check_sales_existing() {
  check_schema_table_cols "$1" "
    ('customers', ARRAY['customer_id','full_name','phone','created_at','updated_at']),
    ('leads', ARRAY['lead_id','source','interested_model_id','lead_status','priority','ai_score','ai_classification','created_at','updated_at']),
    ('test_drive_appointments', ARRAY['appointment_id','lead_id','vehicle_inventory_id','sales_staff_id','appointment_date','license_image_url','status']),
    ('promotions', ARRAY['promotion_id','promotion_code','promotion_name','discount_type','discount_value','start_at','end_at','status']),
    ('sales_quotations', ARRAY['quotation_id','quotation_code','version_no','lead_id','variant_id','sales_staff_id','base_price','total_amount','approval_status']),
    ('vin_reservations', ARRAY['reservation_id','vin','lead_id','sales_staff_id','hold_type','status','expires_at']),
    ('sales_contracts', ARRAY['contract_id','contract_number','lead_id','quotation_id','reservation_id','customer_id','vin','sales_staff_id','total_price','paid_amount','payment_method_expected','contract_status','pdi_passed_snapshot','created_at','signed_at','updated_at']),
    ('sales_contract_items', ARRAY['item_id','contract_id','item_type','item_name','promotion_id','quantity','unit_price','discount_amount','line_total']),
    ('registration_expenses', ARRAY['expense_id','contract_id','case_code','tax_fee_estimated','plate_fee_estimated','inspection_fee_estimated','service_fee','total_collected','total_actual_spent','refund_or_supplement_amount','assigned_staff_id','license_plate_issued','status','notes','created_at','updated_at']),
    ('bank_loan_dossiers', ARRAY['dossier_id','contract_id','bank_name','application_reference','loan_amount_requested','loan_amount_approved','interest_rate_annual','loan_term_months','status','guarantee_letter_url','disbursed_at','updated_by','notes','created_at','updated_at']),
    ('vehicle_handovers', ARRAY['handover_id','contract_id','vin','sales_staff_id','handover_date','odometer_reading','checklist_result','customer_signature_url','status'])
  "
}

check_vehicle_existing() {
  check_schema_table_cols "$1" "
    ('vehicle_models', ARRAY['model_id','model_code','model_name','segment','manufacturer','is_active']),
    ('vehicle_variants', ARRAY['variant_id','model_id','variant_name','color_code','engine_type','transmission','listed_price','is_active']),
    ('vehicle_shipments', ARRAY['shipment_id','shipment_code','oem_order_ref','departure_date','expected_arrival_date','status']),
    ('vehicle_inventory', ARRAY['vin','variant_id','shipment_id','engine_number','color','status','location','pdi_status']),
    ('pdi_inspections', ARRAY['pdi_id','vin','inspected_by','inspected_at','result'])
  "
}

check_workshop_existing() {
  check_schema_table_cols "$1" "
    ('customer_vehicles', ARRAY['vin','license_plate','customer_id','brand','model','production_year','current_mileage']),
    ('service_appointments', ARRAY['appointment_id','vin','customer_id','scheduled_time','appointment_type','status']),
    ('job_cards', ARRAY['job_card_id','job_card_number','vin','customer_id','service_advisor_id','foreman_id','intake_odometer','fuel_level','status']),
    ('job_card_status_history', ARRAY['status_history_id','job_card_id','status','changed_at','changed_by']),
    ('workshop_personnel', ARRAY['personnel_id','full_name','role_code']),
    ('service_quotations', ARRAY['quotation_id','job_card_id','total_labor_cost','total_parts_cost','tax_amount','grand_total','status']),
    ('service_bays', ARRAY['bay_id','bay_number','bay_type','is_active']),
    ('job_tasks', ARRAY['task_id','job_card_id','task_name','standard_labor_hours','hourly_rate','status']),
    ('qc_inspections', ARRAY['qc_id','job_card_id','inspector_id','checklist_items','result','inspected_at'])
  "
}

check_parts_existing() {
  check_schema_table_cols "$1" "
    ('parts', ARRAY['part_id','part_number','part_name','unit','unit_cost','retail_price']),
    ('part_inventory', ARRAY['inventory_id','part_id','warehouse_location','quantity_on_hand','quantity_reserved','quantity_available']),
    ('job_card_parts', ARRAY['item_id','job_card_id','part_id','quantity_requested','quantity_issued','unit_price','status']),
    ('parts_purchase_orders', ARRAY['po_id','po_number','created_by','order_status','created_at']),
    ('parts_po_items', ARRAY['po_item_id','po_id','part_id','quantity_ordered','quantity_received'])
  "
}

check_finance_existing() {
  check_schema_table_cols "$1" "
    ('invoices', ARRAY['invoice_id','invoice_number','invoice_type','reference_id','customer_id','subtotal','tax_rate','tax_amount','final_amount','is_cleared']),
    ('transactions', ARRAY['transaction_id','invoice_id','payment_purpose','amount','payment_method','cashier_id','transaction_date','status']),
    ('warranty_records', ARRAY['warranty_id','vin','job_card_id','claim_type','claim_status','claim_amount']),
    ('recall_campaigns', ARRAY['campaign_id','campaign_code','title','affected_model','announced_at','status']),
    ('recall_vins', ARRAY['campaign_id','vin','status']),
    ('customer_reviews', ARRAY['review_id','customer_id','reference_type','reference_id','rating','created_at'])
  "
}

list_service_migrations() {
  svc="$1"
  mig_dir="$SCRIPTS_DIR/migrations"
  [ -d "$mig_dir" ] || return 0
  find "$mig_dir" -maxdepth 1 -type f -name "[0-9][0-9][0-9]_${svc}*.sql" -exec basename {} \; \
    | grep -E "^[0-9]{3}_${svc}(_.*)?\.sql$" \
    | sort -t_ -k1,1n -k2,2
}

apply_service_migrations() {
  db="$1"
  svc="$2"
  mig_list_file="$(mktemp)"
  if ! list_service_migrations "$svc" > "$mig_list_file"; then
    rm -f "$mig_list_file"
    return 1
  fi
  while IFS= read -r filename <&3; do
    [ -n "$filename" ] || continue
    migration="$SCRIPTS_DIR/migrations/$filename"
    echo "Applying $migration to $db..."
    run_psql "$db" -f "$migration"
  done 3< "$mig_list_file"
  rm -f "$mig_list_file"
}

# =============================================================================
# Phase 1: Global read-only preflight across all 6 databases before any write
# =============================================================================
preflight_failed=0
for database in $DATABASES; do
  db_exists=$(query_scalar "$POSTGRES_DB" "SELECT CASE WHEN EXISTS (SELECT 1 FROM pg_database WHERE datname = '$database') THEN 1 ELSE 0 END;")
  if [ "$db_exists" = "0" ]; then
    state="FRESH"
    table_count=0
  else
    table_count=$(query_scalar "$database" "SELECT count(*) FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE';")
    if [ "$table_count" = "0" ]; then
      state="FRESH"
    else
      case "$database" in
        mekong_identity) state=$(check_identity_existing "$database") ;;
        mekong_sales)    state=$(check_sales_existing "$database") ;;
        mekong_vehicle)  state=$(check_vehicle_existing "$database") ;;
        mekong_workshop) state=$(check_workshop_existing "$database") ;;
        mekong_parts)    state=$(check_parts_existing "$database") ;;
        mekong_finance)  state=$(check_finance_existing "$database") ;;
      esac
    fi
  fi

  eval "STATE_${database}=\"$state\""
  echo "[preflight] $database state=$state (db_exists=$db_exists, public_tables=$table_count)"

  if [ "$state" = "LEGACY_OR_UNKNOWN" ]; then
    preflight_failed=1
  fi
done

if [ "$preflight_failed" -ne 0 ]; then
  echo "ERROR: One or more databases are non-empty and failed schema compatibility preflight. Aborting before any database write." >&2
  exit 1
fi

# =============================================================================
# Phase 2: Write phase (runs only when all 6 databases passed preflight)
# =============================================================================
for database in $DATABASES; do
  eval "state=\"\$STATE_${database}\""

  if ! query_scalar "$POSTGRES_DB" "SELECT 1 FROM pg_database WHERE datname = '$database'" | grep -q '^1$'; then
    echo "Creating database $database..."
    run_psql "$POSTGRES_DB" -c "CREATE DATABASE $database"
  fi

  case "$database" in
    mekong_identity) svc=identity; script="$SCRIPTS_DIR/01_identity.sql" ;;
    mekong_vehicle)  svc=vehicle;  script="$SCRIPTS_DIR/02_vehicle.sql" ;;
    mekong_sales)    svc=sales;    script="$SCRIPTS_DIR/03_sales.sql" ;;
    mekong_workshop) svc=workshop; script="$SCRIPTS_DIR/04_workshop.sql" ;;
    mekong_parts)    svc=parts;    script="$SCRIPTS_DIR/05_parts.sql" ;;
    mekong_finance)  svc=finance;  script="$SCRIPTS_DIR/06_finance.sql" ;;
  esac

  run_psql "$database" -f "$SCRIPTS_DIR/00_create_databases.sql"

  if [ "$state" = "FRESH" ]; then
    echo "Initializing fresh database $database with $script..."
    run_psql "$database" -f "$script"
  else
    echo "Skipping base SQL/seed for existing database $database."
  fi

  apply_service_migrations "$database" "$svc"

  if [ "$state" = "FRESH" ] && [ "$database" = "mekong_workshop" ]; then
    if [ "$APP_ENV" != "production" ]; then
      run_psql "$database" -f "$SCRIPTS_DIR/workshop_personnel_seed.sql"
      workshop_demo_jc_count=$(query_scalar "$database" "SELECT count(*) FROM public.job_cards WHERE job_card_number = 'JC-DEMO-FORTUNER-001'" 2>/dev/null || echo "0")
      if [ "$workshop_demo_jc_count" -eq 0 ]; then
        echo "Seeding mekong_workshop demo fixtures (JC-DEMO-FORTUNER-001 not found) for $APP_ENV environment..."
        run_psql "$database" -f "$SCRIPTS_DIR/workshop_seed.sql"
      else
        echo "Workshop demo fixtures already present (JC-DEMO-FORTUNER-001 found). Skipping workshop_seed.sql."
      fi
      run_psql "$database" -v minio_public_url="$MINIO_PUBLIC_URL" -f "$SCRIPTS_DIR/workshop_mobile_seed.sql"
      run_psql "$database" -f "$SCRIPTS_DIR/workshop_history_seed.sql"
    else
      echo "Production environment detected (APP_ENV=production). Skipping workshop seed."
    fi
  fi

  if [ "$state" = "FRESH" ] && [ "$database" = "mekong_parts" ]; then
    if [ "$APP_ENV" != "production" ]; then
      parts_count=$(query_scalar "$database" "SELECT count(*) FROM public.parts" 2>/dev/null || echo "0")
      if [ "$parts_count" -lt 6000 ]; then
        echo "Seeding mekong_parts (current count: $parts_count < 6000) for $APP_ENV environment..."
        run_psql "$database" -f "$SCRIPTS_DIR/mekong_parts_6000sp.sql"
      else
        echo "Table public.parts already contains $parts_count records (>= 6000). Skipping seed."
      fi
    else
      echo "Production environment detected (APP_ENV=production). Skipping parts seed."
    fi
  fi
done
