<#
.SYNOPSIS
    Run local DevSecOps security scans (Gitleaks secret scan + Trivy CVE/misconfig scan) via Docker.
.DESCRIPTION
    Zero-cost local security scanner for SV10 QA/DevOps. Generates reports under qa-reports/ or temp
    without modifying any repository source files.
.EXAMPLE
    powershell -ExecutionPolicy Bypass -File .\devops\scripts\security-scan-local.ps1
.EXAMPLE
    powershell -ExecutionPolicy Bypass -File .\devops\scripts\security-scan-local.ps1 -SkipTrivy
#>
[CmdletBinding()]
param(
    [switch]$SkipGitleaks,
    [switch]$SkipTrivy,
    [string]$TrivySeverity = "CRITICAL,HIGH"
)

$ErrorActionPreference = "Stop"
$repoRoot = (git rev-parse --show-toplevel).Trim()
if ($LASTEXITCODE -ne 0 -or -not $repoRoot) {
    throw "Must run inside Mekong-Auto-Project Git repository."
}

$outDir = Join-Path $env:TEMP "mekong-devsecops-scan"
New-Item -ItemType Directory -Path $outDir -Force | Out-Null

$failed = $false

if (-not $SkipGitleaks) {
    Write-Host "=== [1/2] Running Gitleaks Full Git History Secret Scan ===" -ForegroundColor Cyan
    $glReport = Join-Path $outDir "gitleaks-report.json"
    & docker run --rm `
        -v "${repoRoot}:/repo:ro" `
        -v "${outDir}:/out" `
        zricethezav/gitleaks:v8.24.2 `
        detect --source=/repo --log-opts="--all" --gitleaks-ignore-path=/repo/.github/.gitleaksignore --redact --report-format=json --report-path=/out/gitleaks-report.json --no-banner
    if ($LASTEXITCODE -ne 0) {
        Write-Host "[FAIL] Gitleaks detected potential secret(s)! Inspect: $glReport" -ForegroundColor Red
        $failed = $true
    } else {
        Write-Host "[PASS] Gitleaks full history scan: 0 secrets found." -ForegroundColor Green
    }
}

if (-not $SkipTrivy) {
    Write-Host ""
    Write-Host "=== [2/2] Running Trivy Filesystem & IaC Misconfiguration Scan ($TrivySeverity) ===" -ForegroundColor Cyan
    & docker run --rm `
        -v "${repoRoot}:/repo:ro" `
        -v "${outDir}:/out" `
        aquasec/trivy:0.77.0 `
        fs /repo --offline-scan --scanners vuln,misconfig --severity $TrivySeverity --ignore-unfixed --format table --output /out/trivy-table.txt
    if ($LASTEXITCODE -ne 0) {
        Write-Host "[WARN] Trivy exited with code $LASTEXITCODE." -ForegroundColor Yellow
    }
    if (Test-Path (Join-Path $outDir "trivy-table.txt")) {
        Get-Content (Join-Path $outDir "trivy-table.txt") | Select-Object -First 80
        Write-Host "Full Trivy report saved to: $(Join-Path $outDir 'trivy-table.txt')" -ForegroundColor Cyan
    }
}

if ($failed) {
    exit 1
}
Write-Host ""
Write-Host "DevSecOps local scan completed." -ForegroundColor Green
