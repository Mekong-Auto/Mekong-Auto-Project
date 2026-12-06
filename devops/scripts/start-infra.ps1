<#
.SYNOPSIS
    Quick-start infrastructure containers only for local Dev coding.
.DESCRIPTION
    Starts PostgreSQL 17, database-init (creates 6 DBs + schema + 6,000 parts),
    Redis 7, MinIO, Adminer, and Mockoon OEM (:3001) without building Java/AI images.
.EXAMPLE
    .\devops\scripts\start-infra.ps1
#>
[CmdletBinding()]
param(
    [string]$ComposeFile = "devops/docker/docker-compose.yml"
)

$ErrorActionPreference = "Continue"

Write-Host "============================================================" -ForegroundColor Cyan
Write-Host " MEKONG AUTO 3S - QUICK START INFRASTRUCTURE FOR DEV" -ForegroundColor Cyan
Write-Host "============================================================" -ForegroundColor Cyan

if (-not (Test-Path $ComposeFile)) {
    Write-Host "[ERROR] File not found: $ComposeFile. Run this script from Mekong-Auto-Project root." -ForegroundColor Red
    exit 1
}

Write-Host "[1/3] Starting PostgreSQL 17, Redis, MinIO, Adminer, Mockoon OEM & refreshing init containers..." -ForegroundColor Yellow
docker compose -f $ComposeFile up -d postgres redis minio adminer mockoon-oem
if ($LASTEXITCODE -ne 0) {
    Write-Host "[ERROR] Failed to start infrastructure. Make sure Docker Desktop is running." -ForegroundColor Red
    exit 1
}

docker compose -f $ComposeFile up -d --force-recreate database-init minio-init
if ($LASTEXITCODE -ne 0) {
    Write-Host "[ERROR] Failed to start database-init / minio-init." -ForegroundColor Red
    exit 1
}

Write-Host "[2/3] Waiting for database-init and minio-init to finish..." -ForegroundColor Yellow
$initExit = docker wait mekong-database-init
if ($LASTEXITCODE -ne 0 -or $initExit.Trim() -ne "0") {
    Write-Host "[ERROR] mekong-database-init exited with code '$initExit'. Check: docker logs mekong-database-init" -ForegroundColor Red
    exit 1
}

$minioInitExit = docker wait mekong-minio-init
if ($LASTEXITCODE -ne 0 -or $minioInitExit.Trim() -ne "0") {
    Write-Host "[ERROR] mekong-minio-init exited with code '$minioInitExit'. Check: docker logs mekong-minio-init" -ForegroundColor Red
    exit 1
}

Write-Host "`n[3/3] Container status:" -ForegroundColor Yellow
docker compose -f $ComposeFile ps -a postgres database-init redis minio minio-init adminer mockoon-oem

Write-Host "`nINFRASTRUCTURE READY:" -ForegroundColor Green
Write-Host "  - PostgreSQL 17 : localhost:5432 (6 DBs: mekong_identity, vehicle, sales, workshop, parts, finance)"
Write-Host "  - Adminer Web   : http://localhost:8087"
Write-Host "  - Redis 7       : localhost:6379"
Write-Host "  - MinIO Console : http://localhost:9001 (API: http://localhost:9000)"
Write-Host "  - Mockoon OEM   : http://localhost:3001/api/v1/oem/recalls"
exit 0
