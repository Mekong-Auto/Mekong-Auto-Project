<#
.SYNOPSIS
    Restore 1 or all 6 PostgreSQL 17 databases from a backup snapshot.
.DESCRIPTION
    Copies .sql files into container via docker cp and executes psql -f so UTF-8
    Vietnamese data is 100% preserved. Prompts for 'YES' confirmation unless -Force is set.
.EXAMPLE
    .\devops\scripts\restore-db.ps1 -BackupDir devops\backups\20261121_130000
    .\devops\scripts\restore-db.ps1 -BackupFile devops\backups\20261121_130000\mekong_parts.sql -Database mekong_parts
    .\devops\scripts\restore-db.ps1 -BackupDir devops\backups\20261121_130000 -Force
#>
[CmdletBinding()]
param(
    [string]$BackupDir = "",
    [string]$BackupFile = "",
    [string]$Database = "",
    [string]$ContainerName = "mekong-postgres-17",
    [string]$PostgresUser = $(if ($env:POSTGRES_USER) { $env:POSTGRES_USER } else { "postgres" }),
    [switch]$Force
)

$ErrorActionPreference = "Continue"

Write-Host "============================================================" -ForegroundColor Cyan
Write-Host " MEKONG AUTO 3S - RESTORE POSTGRESQL 17 DATABASES" -ForegroundColor Cyan
Write-Host "============================================================" -ForegroundColor Cyan

if ([string]::IsNullOrWhiteSpace($BackupDir) -and [string]::IsNullOrWhiteSpace($BackupFile)) {
    Write-Host "[ERROR] Please pass -BackupDir <snapshot_folder> OR -BackupFile <file.sql> -Database <db_name>." -ForegroundColor Red
    exit 1
}

# 1. Verify PostgreSQL container is running
$running = docker ps --filter "name=^/$ContainerName$" --filter "status=running" --format "{{.Names}}" 2>$null
if ($LASTEXITCODE -ne 0 -or $running -ne $ContainerName) {
    Write-Host "[ERROR] Container '$ContainerName' is not running. Start PostgreSQL first." -ForegroundColor Red
    exit 1
}

# 2. Build restore target list
$restoreItems = @()
if (-not [string]::IsNullOrWhiteSpace($BackupFile)) {
    if (-not (Test-Path $BackupFile)) {
        Write-Host "[ERROR] Backup file not found: $BackupFile" -ForegroundColor Red
        exit 1
    }
    $targetDb = if ([string]::IsNullOrWhiteSpace($Database)) { [System.IO.Path]::GetFileNameWithoutExtension($BackupFile) } else { $Database }
    $restoreItems += [PSCustomObject]@{ Database = $targetDb; File = (Resolve-Path $BackupFile).Path }
}
else {
    if (-not (Test-Path $BackupDir)) {
        Write-Host "[ERROR] Backup folder not found: $BackupDir" -ForegroundColor Red
        exit 1
    }
    $sqlFiles = Get-ChildItem -Path $BackupDir -Filter "*.sql" | Sort-Object Name
    if ($sqlFiles.Count -eq 0) {
        Write-Host "[ERROR] No .sql files found in '$BackupDir'." -ForegroundColor Red
        exit 1
    }
    foreach ($f in $sqlFiles) {
        $restoreItems += [PSCustomObject]@{ Database = $f.BaseName; File = $f.FullName }
    }
}

Write-Host "Databases to RESTORE (current data will be overwritten):" -ForegroundColor Yellow
$restoreItems | Format-Table -AutoSize

# 3. Safety confirmation
if (-not $Force) {
    $confirm = Read-Host "Type 'YES' to confirm restore (or press Enter to cancel)"
    if ($confirm -ne "YES") {
        Write-Host "Restore cancelled." -ForegroundColor Gray
        exit 0
    }
}

# 4. Execute restore using docker cp + psql -f (preserves 100% UTF-8)
$hasError = $false
foreach ($item in $restoreItems) {
    $db = $item.Database
    $file = $item.File
    $tmpContainerFile = "/tmp/mekong_restore_$db.sql"
    Write-Host "[RESTORE] Restoring '$db' from '$file' ..." -ForegroundColor Yellow

    $exists = docker exec $ContainerName psql -U $PostgresUser -d postgres -tAc "SELECT 1 FROM pg_database WHERE datname = '$db'" 2>$null
    if (-not $exists -or $exists.Trim() -ne "1") {
        Write-Host "  -> Creating database '$db'..." -ForegroundColor DarkYellow
        docker exec $ContainerName psql -U $PostgresUser -d postgres -v ON_ERROR_STOP=1 -c "CREATE DATABASE $db" | Out-Null
    }
    else {
        # Terminate active backend connections on target DB so --clean DROP/CREATE does not block
        Write-Host "  -> Terminating active connections to '$db' before restore..." -ForegroundColor DarkGray
        docker exec $ContainerName psql -U $PostgresUser -d postgres -c "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = '$db' AND pid <> pg_backend_pid();" | Out-Null
    }

    docker cp $file "${ContainerName}:${tmpContainerFile}" | Out-Null
    if ($LASTEXITCODE -eq 0) {
        docker exec $ContainerName psql -U $PostgresUser -d $db -v ON_ERROR_STOP=1 -f $tmpContainerFile | Out-Null
        $restoreExit = $LASTEXITCODE
    }
    else {
        $restoreExit = 1
    }

    docker exec $ContainerName rm -f $tmpContainerFile 2>$null | Out-Null

    if ($restoreExit -eq 0) {
        Write-Host "  -> RESTORE OK: $db" -ForegroundColor Green
    }
    else {
        Write-Host "  -> RESTORE FAILED: $db" -ForegroundColor Red
        $hasError = $true
    }
}

if ($hasError) {
    Write-Host "`nRestore finished with errors. Please check logs above." -ForegroundColor Red
    exit 1
}

Write-Host "`nALL SELECTED DATABASES RESTORED SUCCESSFULLY!" -ForegroundColor Green
exit 0
