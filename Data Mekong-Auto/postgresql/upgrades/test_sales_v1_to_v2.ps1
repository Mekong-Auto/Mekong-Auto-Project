param(
    [string]$RepoRoot = (Resolve-Path (Join-Path $PSScriptRoot '..\..\..')).Path,
    [string]$V1SchemaPath = (Join-Path $PSScriptRoot 'fixtures\mekong_sales_v1_schema.sql')
)
$ErrorActionPreference = 'Stop'

$upgradesDir = $PSScriptRoot
$migrationsDir = Join-Path $RepoRoot 'Data Mekong-Auto\postgresql\migrations'
$inputSchemaSql = Join-Path $upgradesDir 'sales_v1_to_v2_input_schema.sql'
$upgradeSql = Join-Path $upgradesDir 'sales_v1_to_v2.sql'

if (-not (Test-Path $V1SchemaPath)) { throw "V1SchemaPath not found: $V1SchemaPath" }
if (-not (Test-Path $inputSchemaSql)) { throw "Missing: $inputSchemaSql" }
if (-not (Test-Path $upgradeSql)) { throw "Missing: $upgradeSql" }

$pgName = 'p25-v1-upgrade-test-' + ([guid]::NewGuid().ToString('N').Substring(0, 8))
$pgPass = 'test_pg_' + ([guid]::NewGuid().ToString('N').Substring(0, 8))

function Invoke-Psql {
    param([string]$Db, [string]$Sql, [string]$FilePath)
    $prev = $ErrorActionPreference; $ErrorActionPreference = 'Continue'
    if ($FilePath) {
        $out = Get-Content -Raw -Encoding UTF8 $FilePath | docker exec -i $pgName psql -w -X -v ON_ERROR_STOP=1 -U postgres -d $Db 2>&1
    } else {
        $out = $Sql | docker exec -i $pgName psql -w -X -v ON_ERROR_STOP=1 -U postgres -d $Db 2>&1
    }
    $exit = $LASTEXITCODE
    $ErrorActionPreference = $prev
    return [pscustomobject]@{ ExitCode = $exit; Output = ($out | Out-String) }
}

function Reset-V1Db {
    param([string]$Db)
    $r = Invoke-Psql -Db 'postgres' -Sql "DROP DATABASE IF EXISTS $Db; CREATE DATABASE $Db;"
    if ($r.ExitCode -ne 0) { throw "Failed to recreate $Db`: $($r.Output)" }
    $r2 = Invoke-Psql -Db $Db -FilePath $V1SchemaPath
    if ($r2.ExitCode -ne 0) { throw "Failed to load v1 schema into $Db`: $($r2.Output)" }
}

function Assert-True {
    param([bool]$Cond, [string]$Name, [string]$Detail = '')
    if (-not $Cond) { throw "ASSERT_FAIL [$Name]: $Detail" }
    Write-Output "PASS: $Name $(if ($Detail) { "($Detail)" })"
}

$seedV1 = @'
INSERT INTO public.customers (customer_id, full_name, phone, email, address, created_at) VALUES
  ('10000000-0000-4000-8000-000000000001', 'Khach A', '0901000001', 'a@example.com', 'Bien Hoa', '2026-11-01 01:00:00'),
  ('10000000-0000-4000-8000-000000000002', 'Khach B', '0901000002', 'b@example.com', 'Long Thanh', '2026-11-01 02:00:00');

INSERT INTO public.leads (lead_id, customer_id, assigned_sales_staff_id, source, interested_model_id, lead_status, ai_score, ai_classification, created_at, updated_at) VALUES
  ('20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', '90000000-0000-4000-8000-000000000001', 'SHOWROOM_DIRECT', 1, 'WON', 90.00, 'HOT', '2026-11-01 01:05:00', '2026-11-01 01:05:00'),
  ('20000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000002', '90000000-0000-4000-8000-000000000002', 'HOTLINE', 3, 'NEGOTIATING', 75.00, 'WARM', '2026-11-01 02:05:00', '2026-11-01 02:05:00');

INSERT INTO public.test_drive_appointments (appointment_id, lead_id, customer_id, vehicle_inventory_id, sales_staff_id, appointment_date, license_image_url, status) VALUES
  ('30000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 'MHFBA3FS2R1055001', '90000000-0000-4000-8000-000000000001', '2026-11-01 10:00:00', 'https://example.com/1.jpg', 'COMPLETED');

INSERT INTO public.sales_quotations (quotation_id, lead_id, variant_id, sales_staff_id, base_price, discount_amount, registration_fee_estimated, insurance_estimated, total_amount, requires_manager_approval, approval_status) VALUES
  ('40000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', 1, '90000000-0000-4000-8000-000000000001', 873000000, 0, 87300000, 12000000, 972300000, false, 'APPROVED');

INSERT INTO public.vin_reservations (reservation_id, vin, lead_id, sales_staff_id, deposit_id, hold_type, status, expires_at, created_at) VALUES
  ('50000000-0000-4000-8000-000000000001', 'MHFBA3FS2R1055001', '20000000-0000-4000-8000-000000000001', '90000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000001', 'STOCK_HOLD', 'CONVERTED_CONTRACT', '2026-11-10 10:00:00', '2026-11-01 01:10:00');

INSERT INTO public.sales_contracts (contract_id, contract_number, customer_id, vin, sales_staff_id, total_price, paid_amount, contract_status, created_at, vehicle_price, accessory_total, service_fee_total, on_behalf_total, payment_method) VALUES
  ('60000000-0000-4000-8000-000000000001', 'HD-V1-001', '10000000-0000-4000-8000-000000000001', 'MHFBA3FS2R1055001', '90000000-0000-4000-8000-000000000001', 900000000, 900000000, 'FULLY_PAID', '2026-11-05 04:00:00', 873000000, 27000000, 3000000, 90000000, 'CASH'),
  ('60000000-0000-4000-8000-000000000002', 'HD-V1-002', '10000000-0000-4000-8000-000000000002', 'MR2KUAAG2N0056519', '90000000-0000-4000-8000-000000000002', 850000000, 100000000, 'DEPOSITED', '2026-11-06 05:00:00', 850000000, 0, 0, 0, 'BANK_INSTALLMENT');

INSERT INTO public.sales_contract_items (item_id, contract_id, item_type, item_code, item_name, quantity, unit_price, total_amount) VALUES
  ('70000000-0000-4000-8000-000000000001', '60000000-0000-4000-8000-000000000001', 'ACCESSORY', 'ACC-FILM-01', 'Phim cach nhiet', 1, 12000000, 12000000),
  ('70000000-0000-4000-8000-000000000002', '60000000-0000-4000-8000-000000000001', 'EXTENDED_WARRANTY', 'WAR-EXT-2Y', 'Bao hanh mo rong 2 nam', 1, 15000000, 15000000);

INSERT INTO public.registration_expenses (registration_id, contract_id, registration_tax_fee, plate_fee, inspection_fee, road_maintenance_fee, civil_insurance_fee, service_charge, status) VALUES
  ('80000000-0000-4000-8000-000000000001', '60000000-0000-4000-8000-000000000001', 87300000, 1000000, 340000, 1560000, 480700, 3000000, 'ADVANCED');

INSERT INTO public.bank_loan_dossiers (loan_id, contract_id, bank_name, loan_amount, approval_status, disbursement_reference, disbursed_at) VALUES
  ('91000000-0000-4000-8000-000000000001', '60000000-0000-4000-8000-000000000002', 'Vietcombank', 600000000, 'PRE_APPROVED', 'DISB-V1-001', NULL);

INSERT INTO public.vehicle_handovers (handover_id, contract_id, vin, sales_staff_id, handover_date, odometer_reading, checklist_result, customer_signature_url, status) VALUES
  ('92000000-0000-4000-8000-000000000001', '60000000-0000-4000-8000-000000000001', 'MHFBA3FS2R1055001', '90000000-0000-4000-8000-000000000001', '2026-11-15 15:00:00', 12, '{"pdiOk":true}', 'https://example.com/sig1.png', 'COMPLETED');
'@

$seedInputsBase = @'
INSERT INTO migration_input.upgrade_options (singleton_id, v1_timestamp_tz) VALUES (1, 'UTC');

INSERT INTO migration_input.contract_mapping (contract_id, lead_id, quotation_id, reservation_id, payment_method_expected, pdi_passed_snapshot, signed_at) VALUES
  ('60000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000001', '50000000-0000-4000-8000-000000000001', 'CASH', TRUE, '2026-11-05T04:00:00Z'),
  ('60000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000002', NULL, NULL, 'FINANCING', FALSE, NULL);

INSERT INTO migration_input.contract_item_type_mapping (item_id, item_type_v2) VALUES
  ('70000000-0000-4000-8000-000000000002', 'OTHER');

INSERT INTO migration_input.registration_expense_mapping (expense_id, case_code, total_collected, total_actual_spent, status_v2) VALUES
  ('80000000-0000-4000-8000-000000000001', 'DKH-V1-001', 93680700.00, 93000000.00, 'PREPARING');

INSERT INTO migration_input.bank_loan_mapping (dossier_id, updated_by, status_v2, application_reference) VALUES
  ('91000000-0000-4000-8000-000000000001', '90000000-0000-4000-8000-000000000002', 'APPROVED', 'APP-V1-001');
'@

try {
    docker run -d --name $pgName --network none -e "POSTGRES_PASSWORD=$pgPass" postgres:17-alpine | Out-Null
    for ($i = 0; $i -lt 30; $i++) {
        docker exec $pgName pg_isready -U postgres 2>$null | Out-Null
        if ($LASTEXITCODE -eq 0) { break }
        Start-Sleep -Seconds 1
    }

    # ==========================================================================
    # CASE 1: Empty v1 -> v2 upgrade + replay + existing migrations 002, 019..024
    # ==========================================================================
    Reset-V1Db -Db 'mekong_sales'
    $c1 = Invoke-Psql -Db 'mekong_sales' -FilePath $upgradeSql
    Assert-True ($c1.ExitCode -eq 0) 'CASE1_EMPTY_V1_UPGRADE' $c1.Output.Trim()
    $c1Replay = Invoke-Psql -Db 'mekong_sales' -FilePath $upgradeSql
    Assert-True ($c1Replay.ExitCode -eq 0 -and $c1Replay.Output -match 'Full v2 catalog verified') 'CASE1_REPLAY_IDEMPOTENT'
    foreach ($m in @('002_sales.sql','019_sales_promotion_snapshot.sql','020_sales_emergency_lead_support.sql','021_sales_test_drive_optional_customer.sql','022_sales_lead_contact_address.sql','023_sales_lead_customer_conversion.sql','024_sales_customer_sales_staff.sql')) {
        $mr = Invoke-Psql -Db 'mekong_sales' -FilePath (Join-Path $migrationsDir $m)
        Assert-True ($mr.ExitCode -eq 0) "CASE1_MIGRATION_$m"
    }

    # ==========================================================================
    # CASE 2: Populated v1 ROLLBACK rehearsal (proves full rollback to v1)
    # ==========================================================================
    Reset-V1Db -Db 'mekong_sales'
    Assert-True ((Invoke-Psql -Db 'mekong_sales' -Sql $seedV1).ExitCode -eq 0) 'CASE2_SEED_V1'
    Assert-True ((Invoke-Psql -Db 'mekong_sales' -FilePath $inputSchemaSql).ExitCode -eq 0) 'CASE2_INPUT_SCHEMA'
    Assert-True ((Invoke-Psql -Db 'mekong_sales' -Sql $seedInputsBase).ExitCode -eq 0) 'CASE2_SEED_INPUTS'

    $rehearsalSql = (Get-Content -Raw -Encoding UTF8 $upgradeSql) -replace '(?m)^COMMIT;\s*$', "ROLLBACK;`r`n"
    $reh = Invoke-Psql -Db 'mekong_sales' -Sql $rehearsalSql
    Assert-True ($reh.ExitCode -eq 0 -and $reh.Output -match 'Upgrade completed and verified cleanly') 'CASE2_ROLLBACK_REHEARSAL_PASS'
    $postReh = Invoke-Psql -Db 'mekong_sales' -Sql "SELECT to_regclass('legacy_v1_archive.sales_contracts_v1') IS NULL AND to_regclass('public.lead_assignments') IS NULL AND EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='sales_contracts' AND column_name='payment_method') AND (SELECT COUNT(*) FROM public.sales_contracts)=2;"
    Assert-True ($postReh.Output -match 't') 'CASE2_POST_ROLLBACK_EXACT_V1_RESTORED'

    # ==========================================================================
    # CASE 3: Populated v1 with Asia/Ho_Chi_Minh + per-column TZ + COMMIT + Replay
    # ==========================================================================
    $tzSql = @"
UPDATE migration_input.upgrade_options SET v1_timestamp_tz = 'Asia/Ho_Chi_Minh' WHERE singleton_id = 1;
INSERT INTO migration_input.timestamp_column_tz (table_name, column_name, source_tz) VALUES
  ('customers', 'created_at', 'UTC');
"@
    Assert-True ((Invoke-Psql -Db 'mekong_sales' -Sql $tzSql).ExitCode -eq 0) 'CASE3_SET_MIXED_TIMEZONES'
    $c3 = Invoke-Psql -Db 'mekong_sales' -FilePath $upgradeSql
    Assert-True ($c3.ExitCode -eq 0) 'CASE3_COMMIT_UPGRADE_PASS'

    $verifyCase3 = Invoke-Psql -Db 'mekong_sales' -Sql @'
DO $$
DECLARE
    v_cust_utc TIMESTAMPTZ;
    v_td_utc TIMESTAMPTZ;
    v_refund NUMERIC(15,2);
    v_disb TEXT;
BEGIN
    SELECT created_at INTO v_cust_utc FROM public.customers WHERE customer_id = '10000000-0000-4000-8000-000000000001';
    IF v_cust_utc <> '2026-11-01T01:00:00Z'::timestamptz THEN RAISE EXCEPTION 'Bad UTC customer created_at %', v_cust_utc; END IF;

    -- 10:00:00 Asia/Ho_Chi_Minh (+07) -> 03:00:00Z
    SELECT appointment_date INTO v_td_utc FROM public.test_drive_appointments WHERE appointment_id = '30000000-0000-4000-8000-000000000001';
    IF v_td_utc <> '2026-11-01T03:00:00Z'::timestamptz THEN RAISE EXCEPTION 'Bad +07 test_drive appointment_date %', v_td_utc; END IF;

    SELECT refund_or_supplement_amount INTO v_refund FROM public.registration_expenses WHERE expense_id = '80000000-0000-4000-8000-000000000001';
    IF v_refund <> 680700.00 THEN RAISE EXCEPTION 'Bad generated refund %', v_refund; END IF;

    SELECT disbursement_reference INTO v_disb FROM legacy_v1_archive.bank_loan_dossiers_v1 WHERE dossier_id = '91000000-0000-4000-8000-000000000001';
    IF v_disb <> 'DISB-V1-001' THEN RAISE EXCEPTION 'Archive disbursement_reference lost'; END IF;
END $$;
'@
    Assert-True ($verifyCase3.ExitCode -eq 0) 'CASE3_VERIFY_TZ_ARCHIVE_GENERATED'
    $c3Replay = Invoke-Psql -Db 'mekong_sales' -FilePath $upgradeSql
    Assert-True ($c3Replay.ExitCode -eq 0 -and $c3Replay.Output -match 'Full v2 catalog verified') 'CASE3_REPLAY_IDEMPOTENT'

    # Disable trigger -> replay must reject & not auto-repair
    Assert-True ((Invoke-Psql -Db 'mekong_sales' -Sql 'ALTER TABLE public.vehicle_handovers DISABLE TRIGGER trg_enforce_handover_gate;').ExitCode -eq 0) 'CASE3_DISABLE_TRIGGER'
    $c3Disabled = Invoke-Psql -Db 'mekong_sales' -FilePath $upgradeSql
    Assert-True ($c3Disabled.ExitCode -ne 0 -and $c3Disabled.Output -match 'TRIGGERS\[vehicle_handovers\.trg_enforce_handover_gate\]') 'CASE3_DISABLED_TRIGGER_REJECTED'
    $c3TrgState = Invoke-Psql -Db 'mekong_sales' -Sql "SELECT tgenabled FROM pg_trigger WHERE tgname='trg_enforce_handover_gate';"
    Assert-True ($c3TrgState.Output -match 'D') 'CASE3_DISABLED_TRIGGER_NOT_AUTOREPAIRED'
    Assert-True ((Invoke-Psql -Db 'mekong_sales' -Sql 'ALTER TABLE public.vehicle_handovers ENABLE TRIGGER trg_enforce_handover_gate;').ExitCode -eq 0) 'CASE3_REENABLE_TRIGGER'

    # Negative replay: missing LOCKED in active VIN predicate -> reject & not auto-repair
    Assert-True ((Invoke-Psql -Db 'mekong_sales' -Sql "DROP INDEX public.uq_vin_reservations_active_vin; CREATE UNIQUE INDEX uq_vin_reservations_active_vin ON public.vin_reservations(vin) WHERE status = 'PENDING_DEPOSIT';").ExitCode -eq 0) 'CASE3B_MISSING_LOCKED_PRED'
    $c3b = Invoke-Psql -Db 'mekong_sales' -FilePath $upgradeSql
    Assert-True ($c3b.ExitCode -ne 0 -and $c3b.Output -match 'INDEXES\[uq_vin_reservations_active_vin\]') 'CASE3B_MISSING_LOCKED_REJECTED'
    $c3bChk = Invoke-Psql -Db 'mekong_sales' -Sql "SELECT pg_get_indexdef('public.uq_vin_reservations_active_vin'::regclass);"
    Assert-True ($c3bChk.Output -notmatch 'LOCKED') 'CASE3B_NOT_AUTOREPAIRED'

    # Negative replay: extra branch in predicate -> reject & not auto-repair
    Assert-True ((Invoke-Psql -Db 'mekong_sales' -Sql "DROP INDEX public.uq_vin_reservations_active_vin; CREATE UNIQUE INDEX uq_vin_reservations_active_vin ON public.vin_reservations(vin) WHERE status IN ('PENDING_DEPOSIT', 'LOCKED', 'EXPIRED');").ExitCode -eq 0) 'CASE3C_EXTRA_BRANCH_PRED'
    $c3c = Invoke-Psql -Db 'mekong_sales' -FilePath $upgradeSql
    Assert-True ($c3c.ExitCode -ne 0 -and $c3c.Output -match 'INDEXES\[uq_vin_reservations_active_vin\]') 'CASE3C_EXTRA_BRANCH_REJECTED'
    $c3cChk = Invoke-Psql -Db 'mekong_sales' -Sql "SELECT pg_get_indexdef('public.uq_vin_reservations_active_vin'::regclass);"
    Assert-True ($c3cChk.Output -match 'EXPIRED') 'CASE3C_NOT_AUTOREPAIRED'

    # Negative replay: wrong index column order -> reject & not auto-repair
    Assert-True ((Invoke-Psql -Db 'mekong_sales' -Sql 'DROP INDEX public.idx_leads_staff_status; CREATE INDEX idx_leads_staff_status ON public.leads(lead_status, assigned_sales_staff_id);').ExitCode -eq 0) 'CASE3D_WRONG_IDX_COLS'
    $c3d = Invoke-Psql -Db 'mekong_sales' -FilePath $upgradeSql
    Assert-True ($c3d.ExitCode -ne 0 -and $c3d.Output -match 'INDEXES\[.*idx_leads_staff_status') 'CASE3D_WRONG_IDX_COLS_REJECTED'
    $c3dChk = Invoke-Psql -Db 'mekong_sales' -Sql "SELECT pg_get_indexdef('public.idx_leads_staff_status'::regclass);"
    Assert-True ($c3dChk.Output -match '\(lead_status, assigned_sales_staff_id\)') 'CASE3D_NOT_AUTOREPAIRED'

    # Negative replay: CHECK containing keyword without enforcing condition -> reject & not auto-repair
    Assert-True ((Invoke-Psql -Db 'mekong_sales' -Sql "ALTER TABLE public.vin_reservations DROP CONSTRAINT chk_locked_requires_deposit, ADD CONSTRAINT chk_locked_requires_deposit CHECK (status <> 'LOCKED' OR deposit_id IS NOT NULL OR status = 'LOCKED');").ExitCode -eq 0) 'CASE3E_TAUTOLOGY_CHECK'
    $c3e = Invoke-Psql -Db 'mekong_sales' -FilePath $upgradeSql
    Assert-True ($c3e.ExitCode -ne 0 -and $c3e.Output -match 'CHECKS\[.*chk_locked_requires_deposit') 'CASE3E_TAUTOLOGY_CHECK_REJECTED'
    $c3eChk = Invoke-Psql -Db 'mekong_sales' -Sql "SELECT pg_get_constraintdef(oid, true) FROM pg_constraint WHERE conname='chk_locked_requires_deposit';"
    Assert-True ($c3eChk.Output -match "= 'LOCKED'") 'CASE3E_NOT_AUTOREPAIRED'

    # Negative replay: wrong trigger timing (AFTER INSERT) -> reject & not auto-repair
    Assert-True ((Invoke-Psql -Db 'mekong_sales' -Sql 'DROP TRIGGER trg_enforce_handover_gate ON public.vehicle_handovers; CREATE TRIGGER trg_enforce_handover_gate AFTER INSERT ON public.vehicle_handovers FOR EACH ROW EXECUTE FUNCTION public.fn_enforce_handover_gate();').ExitCode -eq 0) 'CASE3F_WRONG_TRG_TIMING'
    $c3f = Invoke-Psql -Db 'mekong_sales' -FilePath $upgradeSql
    Assert-True ($c3f.ExitCode -ne 0 -and $c3f.Output -match 'TRIGGERS\[vehicle_handovers\.trg_enforce_handover_gate\]') 'CASE3F_WRONG_TRG_TIMING_REJECTED'
    $c3fChk = Invoke-Psql -Db 'mekong_sales' -Sql "SELECT tgtype & 31 FROM pg_trigger WHERE tgname='trg_enforce_handover_gate';"
    Assert-True ($c3fChk.Output -match '5') 'CASE3F_NOT_AUTOREPAIRED'

    # ==========================================================================
    # CASE 4: Negative tests (each must abort P0001 & leave v1 untouched)
    # ==========================================================================
    # 4a: Missing timezone when legacy timestamps exist (no silent UTC fallback)
    Reset-V1Db -Db 'mekong_sales'
    Assert-True ((Invoke-Psql -Db 'mekong_sales' -Sql $seedV1).ExitCode -eq 0) 'CASE4A_SEED_V1'
    Assert-True ((Invoke-Psql -Db 'mekong_sales' -FilePath $inputSchemaSql).ExitCode -eq 0) 'CASE4A_INPUT_SCHEMA'
    Assert-True ((Invoke-Psql -Db 'mekong_sales' -Sql ($seedInputsBase -replace "INSERT INTO migration_input\.upgrade_options[^;]+;", "")).ExitCode -eq 0) 'CASE4A_SEED_NO_TZ'
    $c4a = Invoke-Psql -Db 'mekong_sales' -FilePath $upgradeSql
    Assert-True ($c4a.ExitCode -ne 0 -and $c4a.Output -match 'no explicit timezone') 'CASE4A_MISSING_TZ_ABORT'

    # 4b: Inconsistent contract_mapping (lead.customer_id <> sc.customer_id)
    Assert-True ((Invoke-Psql -Db 'mekong_sales' -Sql "INSERT INTO migration_input.upgrade_options (singleton_id, v1_timestamp_tz) VALUES (1, 'UTC');").ExitCode -eq 0) 'CASE4B_ADD_TZ'
    Assert-True ((Invoke-Psql -Db 'mekong_sales' -Sql "UPDATE migration_input.contract_mapping SET lead_id = '20000000-0000-4000-8000-000000000002' WHERE contract_id = '60000000-0000-4000-8000-000000000001';").ExitCode -eq 0) 'CASE4B_BREAK_CUST_LEAD'
    $c4b = Invoke-Psql -Db 'mekong_sales' -FilePath $upgradeSql
    Assert-True ($c4b.ExitCode -ne 0 -and $c4b.Output -match 'inconsistent contract_mapping') 'CASE4B_CUST_LEAD_MISMATCH_ABORT'

    # 4c: Inconsistent contract_mapping (reservation VIN mismatch)
    Assert-True ((Invoke-Psql -Db 'mekong_sales' -Sql "UPDATE migration_input.contract_mapping SET lead_id = '20000000-0000-4000-8000-000000000001', reservation_id = NULL WHERE contract_id = '60000000-0000-4000-8000-000000000001'; UPDATE migration_input.contract_mapping SET reservation_id = '50000000-0000-4000-8000-000000000001' WHERE contract_id = '60000000-0000-4000-8000-000000000002';").ExitCode -eq 0) 'CASE4C_BREAK_RES_VIN'
    $c4c = Invoke-Psql -Db 'mekong_sales' -FilePath $upgradeSql
    Assert-True ($c4c.ExitCode -ne 0 -and $c4c.Output -match 'inconsistent contract_mapping') 'CASE4C_RES_LEAD_VIN_MISMATCH_ABORT'

    # 4d: Pre-existing archive with mismatched value -> abort
    Assert-True ((Invoke-Psql -Db 'mekong_sales' -Sql "UPDATE migration_input.contract_mapping SET reservation_id = '50000000-0000-4000-8000-000000000001' WHERE contract_id = '60000000-0000-4000-8000-000000000001'; UPDATE migration_input.contract_mapping SET reservation_id = NULL WHERE contract_id = '60000000-0000-4000-8000-000000000002';").ExitCode -eq 0) 'CASE4D_FIX_MAPPINGS'
    $badArchive = @'
CREATE SCHEMA legacy_v1_archive;
CREATE TABLE legacy_v1_archive.sales_contracts_v1 (
    contract_id UUID PRIMARY KEY, vehicle_price NUMERIC(15,2) NOT NULL, accessory_total NUMERIC(15,2) NOT NULL,
    service_fee_total NUMERIC(15,2) NOT NULL, on_behalf_total NUMERIC(15,2) NOT NULL, payment_method_v1 VARCHAR(20) NOT NULL,
    archived_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
INSERT INTO legacy_v1_archive.sales_contracts_v1 (contract_id, vehicle_price, accessory_total, service_fee_total, on_behalf_total, payment_method_v1)
VALUES ('60000000-0000-4000-8000-000000000001', 999, 0, 0, 0, 'CASH');
'@
    Assert-True ((Invoke-Psql -Db 'mekong_sales' -Sql $badArchive).ExitCode -eq 0) 'CASE4D_SEED_BAD_ARCHIVE'
    $c4d = Invoke-Psql -Db 'mekong_sales' -FilePath $upgradeSql
    Assert-True ($c4d.ExitCode -ne 0 -and $c4d.Output -match 'Archive mismatch') 'CASE4D_PREEXISTING_ARCHIVE_MISMATCH_ABORT'

    Write-Output 'ALL_V1_TO_V2_UPGRADE_TESTS=PASS'
} finally {
    docker rm -f -v $pgName 2>$null | Out-Null
}
