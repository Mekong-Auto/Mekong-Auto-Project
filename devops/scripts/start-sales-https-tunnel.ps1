<#
.SYNOPSIS
    Open a trusted HTTPS tunnel pointing to local sales-service (:8082) for Mobile testing (P21).
.DESCRIPTION
    Sales P21 strictly requires SALES_LICENSE_STORAGE_PUBLIC_ORIGIN to be a trusted https:// origin
    so physical Android/iOS phones can upload and fetch driver's license images over TLS.
    This script starts a free Cloudflare Quick Tunnel via Docker (no local cloudflared install needed)
    or local cloudflared binary if installed, routing HTTPS traffic to local port 8082.
.EXAMPLE
    powershell -ExecutionPolicy Bypass -File .\devops\scripts\start-sales-https-tunnel.ps1
#>
[CmdletBinding()]
param(
    [int]$SalesPort = 8082,
    [string]$DockerImage = "cloudflare/cloudflared:latest"
)

$ErrorActionPreference = "Stop"

Write-Host "============================================================" -ForegroundColor Cyan
Write-Host " MEKONG AUTO 3S - SALES HTTPS TUNNEL FOR MOBILE TEST (P21)" -ForegroundColor Cyan
Write-Host "============================================================" -ForegroundColor Cyan
Write-Host "Target: http://localhost:$SalesPort" -ForegroundColor Yellow
Write-Host "Khi tunnel in ra URL 'https://<random>.trycloudflare.com', hay:" -ForegroundColor Yellow
Write-Host "  1. Dan vao devops/docker/.env:" -ForegroundColor White
Write-Host "       SALES_LICENSE_IMAGE_STORAGE_ENABLED=true" -ForegroundColor Green
Write-Host "       SALES_LICENSE_STORAGE_PUBLIC_ORIGIN=https://<random>.trycloudflare.com" -ForegroundColor Green
Write-Host "  2. Khoi dong lai sales-service:" -ForegroundColor White
Write-Host "       docker compose -f devops/docker/docker-compose.yml up -d sales-service" -ForegroundColor Green
Write-Host "  3. Nhan Ctrl+C trong cua so nay de tat tunnel khi test xong." -ForegroundColor DarkGray
Write-Host ""

$localCloudflared = Get-Command cloudflared -ErrorAction SilentlyContinue
if ($localCloudflared) {
    Write-Host "[INFO] Using local cloudflared: $($localCloudflared.Source)" -ForegroundColor Cyan
    & cloudflared tunnel --no-autoupdate --url "http://127.0.0.1:$SalesPort"
    exit $LASTEXITCODE
}

Write-Host "[INFO] Running Cloudflare Quick Tunnel via Docker ($DockerImage)..." -ForegroundColor Cyan
docker run --rm --name mekong-sales-https-tunnel $DockerImage tunnel --no-autoupdate --url "http://host.docker.internal:$SalesPort"
exit $LASTEXITCODE
