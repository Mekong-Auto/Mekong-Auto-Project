param(
    [string]$OutDir = ""
)

$ErrorActionPreference = "Continue"

$RepoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
$ScriptsDir = Join-Path $RepoRoot "Data Mekong-Auto\postgresql"
$InitSh = Join-Path $RepoRoot "devops\docker\database-init.sh"
$ComposeFile = Join-Path $RepoRoot "devops\docker\docker-compose.yml"

if (-not (Test-Path $InitSh)) {
    throw "Cannot locate database-init.sh from RepoRoot=$RepoRoot"
}

if ([string]::IsNullOrWhiteSpace($OutDir)) {
    $stamp = Get-Date -Format "yyyyMMdd-HHmmss"
    $OutDir = Join-Path $env:TEMP "mekong-docker-bootstrap-verify\run-$stamp"
}
New-Item -ItemType Directory -Force -Path $OutDir | Out-Null

$Databases = @(
    "mekong_identity",
    "mekong_sales",
    "mekong_vehicle",
    "mekong_workshop",
    "mekong_parts",
    "mekong_finance"
)

$hashTargets = @(
    $InitSh,
    $ComposeFile,
    (Join-Path $ScriptsDir "migrations\001_identity.sql"),
    (Join-Path $ScriptsDir "01_identity.sql"),
    (Join-Path $ScriptsDir "02_Vehicle.sql"),
    (Join-Path $ScriptsDir "03_Sales.sql"),
    (Join-Path $ScriptsDir "04_workshop.sql"),
    (Join-Path $ScriptsDir "05_parts.sql"),
    (Join-Path $ScriptsDir "06_finance.sql")
)
$hashes = $hashTargets | ForEach-Object {
    $h = Get-FileHash -Path $_ -Algorithm SHA256
    [pscustomobject]@{ File = $_; SHA256 = $h.Hash }
}
$hashes | ConvertTo-Json -Depth 3 | Set-Content -Path (Join-Path $OutDir "input-hashes.json") -Encoding UTF8

$logPath = Join-Path $OutDir "verify.log"
$log = [System.Collections.Generic.List[string]]::new()
function Log([string]$msg) {
    $log.Add($msg)
    Write-Output $msg
}

function Start-IsolatedPg([string]$name) {
    docker run -d --rm --name $name --network none `
        -e POSTGRES_USER=postgres -e POSTGRES_PASSWORD=testpass `
        -v "${ScriptsDir}:/scripts:ro" `
        -v "${InitSh}:/usr/local/bin/database-init.sh:ro" `
        postgres:17-alpine | Out-Null
    if ($LASTEXITCODE -ne 0) { throw "Failed to start container $name" }
    for ($i = 0; $i -lt 40; $i++) {
        docker exec $name pg_isready -U postgres 2>$null | Out-Null
        if ($LASTEXITCODE -eq 0) { return }
        Start-Sleep -Milliseconds 500
    }
    throw "PostgreSQL did not become ready in $name"
}

function Invoke-Init([string]$cname) {
    $out = docker exec -e PGHOST=127.0.0.1 -e POSTGRES_USER=postgres -e POSTGRES_DB=postgres -e PGPASSWORD=testpass $cname sh /usr/local/bin/database-init.sh 2>&1
    $code = $LASTEXITCODE
    $out | ForEach-Object { $log.Add($_) }
    return $code
}

function Get-DbTableChecksums([string]$cname, [string]$db) {
    $tables = docker exec -e PGPASSWORD=testpass $cname psql -h 127.0.0.1 -U postgres -d $db -v ON_ERROR_STOP=1 -tAc `
        "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE' ORDER BY table_name;"
    if ($LASTEXITCODE -ne 0) { throw "Failed to list tables in $db" }
    $result = [ordered]@{}
    foreach ($tbl in $tables) {
        if ([string]::IsNullOrWhiteSpace($tbl)) { continue }
        $rowInfo = docker exec -e PGPASSWORD=testpass $cname psql -h 127.0.0.1 -U postgres -d $db -v ON_ERROR_STOP=1 -tAc `
            "SELECT count(*) || '|' || md5(coalesce(string_agg(row_to_json(t)::text, E'\n' ORDER BY row_to_json(t)::text), '')) FROM public.`"$tbl`" AS t;"
        if ($LASTEXITCODE -ne 0) { throw "Failed checksum on $db.$tbl" }
        $result[$tbl] = $rowInfo.Trim()
    }
    return $result
}

function Get-DbCatalogSnapshot([string]$cname, [string]$db) {
    $cols = docker exec -e PGPASSWORD=testpass $cname psql -h 127.0.0.1 -U postgres -d $db -v ON_ERROR_STOP=1 -tAc `
        "SELECT md5(coalesce(string_agg(table_name || ':' || ordinal_position || ':' || column_name || ':' || data_type || ':' || coalesce(character_maximum_length::text,'') || ':' || is_nullable || ':' || coalesce(column_default,''), E'\n' ORDER BY table_name, ordinal_position), '')) FROM information_schema.columns WHERE table_schema = 'public';"
    $cons = docker exec -e PGPASSWORD=testpass $cname psql -h 127.0.0.1 -U postgres -d $db -v ON_ERROR_STOP=1 -tAc `
        "SELECT md5(coalesce(string_agg(r.relname || ':' || c.conname || ':' || c.contype::text || ':' || pg_get_constraintdef(c.oid), E'\n' ORDER BY r.relname, c.conname), '')) FROM pg_constraint c JOIN pg_class r ON r.oid = c.conrelid JOIN pg_namespace n ON n.oid = r.relnamespace WHERE n.nspname = 'public';"
    $idxs = docker exec -e PGPASSWORD=testpass $cname psql -h 127.0.0.1 -U postgres -d $db -v ON_ERROR_STOP=1 -tAc `
        "SELECT md5(coalesce(string_agg(tablename || ':' || indexname || ':' || indexdef, E'\n' ORDER BY tablename, indexname), '')) FROM pg_indexes WHERE schemaname = 'public';"
    return [pscustomobject]@{
        columns     = $cols.Trim()
        constraints = $cons.Trim()
        indexes     = $idxs.Trim()
    }
}

$containers = [System.Collections.Generic.List[string]]::new()
try {
    # =========================================================================
    # CASE 1 & 2: Fresh 6 DBs -> Full-row & Catalog Snapshot -> Replay 2nd run
    # =========================================================================
    $cMain = "mekong-iso-main-$(Get-Random)"
    $containers.Add($cMain)
    Start-IsolatedPg $cMain

    Log "=== CASE 1: FRESH 6 DB BOOTSTRAP ==="
    $freshExit = Invoke-Init $cMain
    Log "FRESH_EXIT=$freshExit"
    if ($freshExit -ne 0) { throw "Case 1 Fresh failed with exit $freshExit" }

    $dataBefore = [ordered]@{}
    $catBefore = [ordered]@{}
    foreach ($db in $Databases) {
        $dataBefore[$db] = Get-DbTableChecksums $cMain $db
        $catBefore[$db] = Get-DbCatalogSnapshot $cMain $db
    }

    Log "=== CASE 2: REPLAY 6 DB (2ND RUN) ==="
    $replayExit = Invoke-Init $cMain
    Log "REPLAY_EXIT=$replayExit"
    if ($replayExit -ne 0) { throw "Case 2 Replay failed with exit $replayExit" }

    $dataAfter = [ordered]@{}
    $catAfter = [ordered]@{}
    $expectedWorkshopBackfillTables = @(
        "mekong_workshop.job_card_status_history",
        "mekong_workshop.service_quotations",
        "mekong_workshop.maintenance_package_model_prices"
    )
    $dataDiffs = [System.Collections.Generic.List[string]]::new()
    $expectedDiffs = [System.Collections.Generic.List[string]]::new()
    $catDiffs = [System.Collections.Generic.List[string]]::new()
    foreach ($db in $Databases) {
        $dataAfter[$db] = Get-DbTableChecksums $cMain $db
        $catAfter[$db] = Get-DbCatalogSnapshot $cMain $db
        foreach ($tbl in $dataBefore[$db].Keys) {
            if ($dataBefore[$db][$tbl] -ne $dataAfter[$db][$tbl]) {
                $key = "${db}.${tbl}"
                $msg = "${key}: before=$($dataBefore[$db][$tbl]) after=$($dataAfter[$db][$tbl])"
                if ($expectedWorkshopBackfillTables -contains $key) {
                    $expectedDiffs.Add($msg)
                } else {
                    $dataDiffs.Add($msg)
                }
            }
        }
        if ($catBefore[$db].columns -ne $catAfter[$db].columns -or
            $catBefore[$db].constraints -ne $catAfter[$db].constraints -or
            $catBefore[$db].indexes -ne $catAfter[$db].indexes) {
            $catDiffs.Add("${db}: before=$($catBefore[$db] | ConvertTo-Json -Compress) after=$($catAfter[$db] | ConvertTo-Json -Compress)")
        }
    }

    @{ before = $dataBefore; after = $dataAfter; expectedMigrationDiffs = $expectedDiffs; unexpectedDiffs = $dataDiffs } | ConvertTo-Json -Depth 5 | Set-Content -Path (Join-Path $OutDir "replay-data-checksums.json") -Encoding UTF8
    @{ before = $catBefore; after = $catAfter; diffs = $catDiffs } | ConvertTo-Json -Depth 5 | Set-Content -Path (Join-Path $OutDir "replay-catalog-checksums.json") -Encoding UTF8

    Log "REPLAY_UNEXPECTED_DATA_DIFF_COUNT=$($dataDiffs.Count)"
    Log "REPLAY_EXPECTED_MIGRATION_DIFF_COUNT=$($expectedDiffs.Count)"
    $expectedDiffs | ForEach-Object { Log "EXPECTED_WORKSHOP_MIGRATION_DIFF: $_" }
    Log "REPLAY_CATALOG_DIFF_COUNT=$($catDiffs.Count)"
    if ($dataDiffs.Count -ne 0) {
        $dataDiffs | ForEach-Object { Log "DATA_DIFF: $_" }
        throw "Unexpected data diff on replay!"
    }
    if ($catDiffs.Count -ne 0) {
        $catDiffs | ForEach-Object { Log "CATALOG_DIFF: $_" }
        throw "Unexpected catalog diff on replay!"
    }

    # =========================================================================
    # CASE 3: INDEPENDENT LEGACY SALES CASE (fresh container, only Sales broken)
    # =========================================================================
    $cLegSales = "mekong-iso-leg-sales-$(Get-Random)"
    $containers.Add($cLegSales)
    Start-IsolatedPg $cLegSales
    if ((Invoke-Init $cLegSales) -ne 0) { throw "Setup for Case 3 failed" }

    docker exec -e PGPASSWORD=testpass $cLegSales psql -h 127.0.0.1 -U postgres -d mekong_identity -c `
        "ALTER TABLE public.users DROP CONSTRAINT IF EXISTS ck_users_department; ALTER TABLE public.users ADD CONSTRAINT ck_users_department CHECK (department IS NULL OR department IN ('BAN_GIAM_DOC','KINH_DOANH','DICH_VU_XUONG','KHO_XE','KHO_PHU_TUNG','TAI_CHINH','CNTT'));" | Out-Null
    $idCatBefore = Get-DbCatalogSnapshot $cLegSales "mekong_identity"
    docker exec -e PGPASSWORD=testpass $cLegSales psql -h 127.0.0.1 -U postgres -d mekong_sales -c "ALTER TABLE sales_contracts DROP COLUMN lead_id CASCADE;" | Out-Null

    Log "=== CASE 3: INDEPENDENT LEGACY SALES ABORT ==="
    $legSalesExit = Invoke-Init $cLegSales
    $idCatAfter = Get-DbCatalogSnapshot $cLegSales "mekong_identity"
    $idUnchanged = ($idCatBefore.constraints -eq $idCatAfter.constraints)
    Log "LEGACY_SALES_EXIT=$legSalesExit IDENTITY_UNCHANGED=$idUnchanged"
    if ($legSalesExit -eq 0 -or -not $idUnchanged) { throw "Case 3 Legacy Sales failed" }

    # =========================================================================
    # CASE 4: INDEPENDENT LEGACY VEHICLE CASE (fresh container, only Vehicle broken)
    # =========================================================================
    $cLegVeh = "mekong-iso-leg-veh-$(Get-Random)"
    $containers.Add($cLegVeh)
    Start-IsolatedPg $cLegVeh
    if ((Invoke-Init $cLegVeh) -ne 0) { throw "Setup for Case 4 failed" }

    docker exec -e PGPASSWORD=testpass $cLegVeh psql -h 127.0.0.1 -U postgres -d mekong_identity -c `
        "ALTER TABLE public.users DROP CONSTRAINT IF EXISTS ck_users_department; ALTER TABLE public.users ADD CONSTRAINT ck_users_department CHECK (department IS NULL OR department IN ('BAN_GIAM_DOC','KINH_DOANH','DICH_VU_XUONG','KHO_XE','KHO_PHU_TUNG','TAI_CHINH','CNTT'));" | Out-Null
    $idCatVehBefore = Get-DbCatalogSnapshot $cLegVeh "mekong_identity"
    $salesDataVehBefore = Get-DbTableChecksums $cLegVeh "mekong_sales"
    docker exec -e PGPASSWORD=testpass $cLegVeh psql -h 127.0.0.1 -U postgres -d mekong_vehicle -c "ALTER TABLE vehicle_shipments DROP COLUMN oem_order_ref CASCADE;" | Out-Null

    Log "=== CASE 4: INDEPENDENT LEGACY VEHICLE ABORT ==="
    $legVehExit = Invoke-Init $cLegVeh
    $idCatVehAfter = Get-DbCatalogSnapshot $cLegVeh "mekong_identity"
    $idVehUnchanged = ($idCatVehBefore.constraints -eq $idCatVehAfter.constraints)
    Log "LEGACY_VEHICLE_EXIT=$legVehExit IDENTITY_UNCHANGED=$idVehUnchanged"
    if ($legVehExit -eq 0 -or -not $idVehUnchanged) { throw "Case 4 Legacy Vehicle failed" }

    # =========================================================================
    # CASE 5: 001_identity.sql NEGATIVE CHECKS (independent container)
    # =========================================================================
    $cNegId = "mekong-iso-neg-id-$(Get-Random)"
    $containers.Add($cNegId)
    Start-IsolatedPg $cNegId
    if ((Invoke-Init $cNegId) -ne 0) { throw "Setup for Case 5 failed" }

    Log "=== CASE 5: 001_identity.sql NEGATIVE CHECKS ==="
    $wrongDbOut = docker exec -e PGPASSWORD=testpass $cNegId psql -h 127.0.0.1 -U postgres -d postgres -v ON_ERROR_STOP=1 -f /scripts/migrations/001_identity.sql 2>&1
    $wrongDbExit = $LASTEXITCODE
    $wrongDbOut | ForEach-Object { $log.Add($_) }
    Log "WRONG_DB_EXIT=$wrongDbExit"
    if ($wrongDbExit -eq 0) { throw "Expected 001_identity.sql on postgres DB to fail" }

    docker exec -e PGPASSWORD=testpass $cNegId psql -h 127.0.0.1 -U postgres -d mekong_identity -c "DROP TABLE public.users CASCADE;" | Out-Null
    $noUsersOut = docker exec -e PGPASSWORD=testpass $cNegId psql -h 127.0.0.1 -U postgres -d mekong_identity -v ON_ERROR_STOP=1 -f /scripts/migrations/001_identity.sql 2>&1
    $noUsersExit = $LASTEXITCODE
    $noUsersOut | ForEach-Object { $log.Add($_) }
    Log "MISSING_USERS_EXIT=$noUsersExit"
    if ($noUsersExit -eq 0) { throw "Expected 001_identity.sql without public.users to fail" }

    Log "ALL_CASES=PASS OutDir=$OutDir"
}
finally {
    $log | Set-Content -Path $logPath -Encoding UTF8
    foreach ($c in $containers) {
        docker rm -f $c 2>$null | Out-Null
    }
}
