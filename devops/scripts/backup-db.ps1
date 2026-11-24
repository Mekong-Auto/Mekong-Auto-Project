<#
.SYNOPSIS
    Backup all 6 PostgreSQL 17 databases of Mekong Auto 3S.
.DESCRIPTION
    Runs pg_dump inside container mekong-postgres-17 (UTF-8) and copies .sql files
    via docker cp to devops/backups/<yyyyMMdd_HHmmss>/ so Vietnamese data is 100%
    preserved without Windows encoding/BOM issues. Auto-cleans old snapshots.
.EXAMPLE
    .\devops\scripts\backup-db.ps1
    .\devops\scripts\backup-db.ps1 -Database mekong_parts
    .\devops\scripts\backup-db.ps1 -KeepLatest 10
#>
[CmdletBinding()]
param(
    [string]$ContainerName = "mekong-postgres-17",
    [string]$PostgresUser = $(if ($env:POSTGRES_USER) { $env:POSTGRES_USER } else { "postgres" }),
    [string]$OutputRoot = "devops/backups",
    [string]$Database = "",
    [int]$KeepLatest = 5
)

$ErrorActionPreference = "Continue"

$AllDatabases = @(
    "mekong_identity",
    "mekong_vehicle",
    "mekong_sales",
    "mekong_workshop",
    "mekong_parts",
    "mekong_finance"
)

$TargetDatabases = if ([string]::IsNullOrWhiteSpace($Database)) { $AllDatabases } else { @($Database) }

Write-Host "============================================================" -ForegroundColor Cyan
Write-Host " MEKONG AUTO 3S - BACKUP POSTGRESQL 17 DATABASES" -ForegroundColor Cyan
Write-Host "============================================================" -ForegroundColor Cyan

# 1. Verify PostgreSQL container is running
$running = docker ps --filter "name=^/$ContainerName$" --filter "status=running" --format "{{.Names}}" 2>$null
if ($LASTEXITCODE -ne 0 -or $running -ne $ContainerName) {
    Write-Host "[ERROR] Container '$ContainerName' is not running. Start it with: docker compose -f devops/docker/docker-compose.yml up -d postgres" -ForegroundColor Red
    exit 1
}

# 2. Create timestamped snapshot folder
$timestamp = Get-Date -Format "yyyyMMdd_HHmmss"
$snapshotDir = Join-Path $OutputRoot $timestamp
New-Item -ItemType Directory -Path $snapshotDir -Force | Out-Null

$results = @()
$hasError = $false

foreach ($db in $TargetDatabases) {
    $outFile = Join-Path $snapshotDir "$db.sql"
    $tmpContainerFile = "/tmp/mekong_backup_$db.sql"
    Write-Host "[BACKUP] Dumping '$db' -> $outFile ..." -ForegroundColor Yellow

    $exists = docker exec $ContainerName psql -U $PostgresUser -d postgres -tAc "SELECT 1 FROM pg_database WHERE datname = '$db'" 2>$null
    if (-not $exists -or $exists.Trim() -ne "1") {
        Write-Host "  -> SKIPPED: Database '$db' does not exist." -ForegroundColor DarkYellow
        $results += [PSCustomObject]@{ Database = $db; Status = "SKIPPED"; SizeKB = 0; File = "-" }
        continue
    }

    docker exec $ContainerName pg_dump -U $PostgresUser --encoding=UTF8 --clean --if-exists --no-owner --no-privileges -f $tmpContainerFile $db
    $dumpExit = $LASTEXITCODE

    if ($dumpExit -eq 0) {
        docker cp "${ContainerName}:${tmpContainerFile}" $outFile | Out-Null
        $cpExit = $LASTEXITCODE
    }
    else {
        $cpExit = 1
    }

    docker exec $ContainerName rm -f $tmpContainerFile 2>$null | Out-Null

    if ($dumpExit -eq 0 -and $cpExit -eq 0 -and (Test-Path $outFile) -and ((Get-Item $outFile).Length -gt 0)) {
        $sizeKB = [Math]::Round((Get-Item $outFile).Length / 1KB, 2)
        Write-Host "  -> OK ($sizeKB KB)" -ForegroundColor Green
        $results += [PSCustomObject]@{ Database = $db; Status = "OK"; SizeKB = $sizeKB; File = $outFile }
    }
    else {
        Write-Host "  -> FAILED to backup '$db'" -ForegroundColor Red
        $results += [PSCustomObject]@{ Database = $db; Status = "FAILED"; SizeKB = 0; File = $outFile }
        $hasError = $true
    }
}

# 3. Auto-cleanup old snapshots ONLY when current backup had no errors
if (-not $hasError -and $KeepLatest -gt 0 -and (Test-Path $OutputRoot)) {
    $oldSnapshots = Get-ChildItem -Path $OutputRoot -Directory | Sort-Object Name -Descending | Select-Object -Skip $KeepLatest
    foreach ($dir in $oldSnapshots) {
        Write-Host "[CLEANUP] Removing old snapshot: $($dir.FullName)" -ForegroundColor DarkGray
        Remove-Item -Path $dir.FullName -Recurse -Force
    }
}

Write-Host ""
Write-Host "BACKUP SUMMARY ($snapshotDir):" -ForegroundColor Cyan
$results | Format-Table -AutoSize

if ($hasError) {
    exit 1
}
exit 0
