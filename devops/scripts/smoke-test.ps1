<#
.SYNOPSIS
    Quick health check (Smoke Test) for Mekong Auto 3S infrastructure and active services.
.DESCRIPTION
    Run after `docker compose -f devops/docker/docker-compose.yml up --build -d`
    (or with `--profile frontend`) to verify infrastructure containers, Identity + API Gateway
    JWT flow, active microservices, and optional Frontend portals respond properly.
.EXAMPLE
    .\devops\scripts\smoke-test.ps1
    .\devops\scripts\smoke-test.ps1 -IncludeFrontend
#>
[CmdletBinding()]
param(
    [string]$PostgresContainer = "mekong-postgres-17",
    [string]$RedisContainer = "mekong-redis",
    [string]$PostgresUser = $(if ($env:POSTGRES_USER) { $env:POSTGRES_USER } else { "postgres" }),
    [string]$SmokeUser = "sales.staff01",
    [string]$SmokePassword = $(if ($env:SMOKE_TEST_PASSWORD) { $env:SMOKE_TEST_PASSWORD } else { "MekongAuto@2026" }),
    [switch]$IncludeFrontend,
    [switch]$SkipAuthProbe
)

$ErrorActionPreference = "Continue"
$results = @()

function Add-Result {
    param([string]$Service, [string]$Endpoint, [bool]$Passed, [string]$Detail, [long]$DurationMs)
    $script:results += [PSCustomObject]@{
        Service  = $Service
        Status   = if ($Passed) { "PASS" } else { "FAIL" }
        TimeMs   = $DurationMs
        Endpoint = $Endpoint
        Detail   = $Detail
    }
}

function Test-HttpEndpoint {
    param(
        [string]$Name,
        [string]$Url,
        [int[]]$ExpectedCodes = @(200),
        [string]$ContainText = ""
    )
    $sw = [System.Diagnostics.Stopwatch]::StartNew()
    try {
        $resp = Invoke-WebRequest -Uri $Url -Method Get -TimeoutSec 5 -UseBasicParsing
        $code = [int]$resp.StatusCode
        $body = $resp.Content
    }
    catch {
        if ($_.Exception.Response) {
            $code = [int]$_.Exception.Response.StatusCode
            $body = ""
        }
        else {
            $sw.Stop()
            Add-Result -Service $Name -Endpoint $Url -Passed $false -Detail $_.Exception.Message -DurationMs $sw.ElapsedMilliseconds
            return
        }
    }
    $sw.Stop()

    $codeOk = $ExpectedCodes -contains $code
    $bodyOk = [string]::IsNullOrEmpty($ContainText) -or ($body -like "*$ContainText*")
    $ok = $codeOk -and $bodyOk
    $detail = "HTTP $code"
    if (-not $bodyOk) { $detail += " (missing '$ContainText')" }

    Add-Result -Service $Name -Endpoint $Url -Passed $ok -Detail $detail -DurationMs $sw.ElapsedMilliseconds
}

Write-Host "============================================================" -ForegroundColor Cyan
Write-Host " MEKONG AUTO 3S - SYSTEM HEALTH SMOKE TEST" -ForegroundColor Cyan
Write-Host "============================================================" -ForegroundColor Cyan

# Wait up to 45s if any mekong-* container is still in 'starting' health state right after `docker compose up -d`
for ($w = 0; $w -lt 15; $w++) {
    $starting = docker ps --filter "name=mekong-" --filter "health=starting" --format "{{.Names}}" 2>$null
    if (-not $starting) { break }
    if ($w -eq 0) {
        Write-Host "[WAIT] Containers still warming up ($($starting -join ', '))... waiting up to 45s" -ForegroundColor Yellow
    }
    Start-Sleep -Seconds 3
}

# 1. PostgreSQL 17 + 6 databases
$sw = [System.Diagnostics.Stopwatch]::StartNew()
$pgReady = docker exec $PostgresContainer pg_isready -U $PostgresUser 2>&1
$pgOk = ($LASTEXITCODE -eq 0)
$dbCount = 0
if ($pgOk) {
    $dbList = docker exec $PostgresContainer psql -U $PostgresUser -d postgres -tAc "SELECT count(*) FROM pg_database WHERE datname IN ('mekong_identity','mekong_vehicle','mekong_sales','mekong_workshop','mekong_parts','mekong_finance')" 2>$null
    if ($dbList) { [int]::TryParse($dbList.Trim(), [ref]$dbCount) | Out-Null }
}
$sw.Stop()
Add-Result -Service "PostgreSQL 17" -Endpoint "localhost:5432" -Passed ($pgOk -and $dbCount -eq 6) -Detail "pg_isready=$pgOk, databases=$dbCount/6" -DurationMs $sw.ElapsedMilliseconds

# 2. Redis 7
$sw = [System.Diagnostics.Stopwatch]::StartNew()
$redisOut = docker exec $RedisContainer redis-cli ping 2>&1
$redisOk = ($LASTEXITCODE -eq 0 -and ($redisOut -match "PONG"))
$sw.Stop()
Add-Result -Service "Redis 7" -Endpoint "localhost:6379" -Passed $redisOk -Detail "$redisOut" -DurationMs $sw.ElapsedMilliseconds

# 3. MinIO Storage + Sales Private Bucket check (must block anonymous GET with 403 on license-images & contracts)
Test-HttpEndpoint -Name "MinIO Storage" -Url "http://localhost:9000/minio/health/live" -ExpectedCodes @(200)
$sw = [System.Diagnostics.Stopwatch]::StartNew()
$minioInitCode = docker inspect mekong-minio-init --format "{{.State.ExitCode}}" 2>$null
$anonBlockedLicense = $false
$anonStatusLicense = 0
try {
    $r = Invoke-WebRequest -Uri "http://localhost:9000/mekong-sales-private/sales/license-images/probe" -Method Get -TimeoutSec 5 -UseBasicParsing
    $anonStatusLicense = [int]$r.StatusCode
}
catch {
    if ($_.Exception.Response) {
        $anonStatusLicense = [int]$_.Exception.Response.StatusCode
        $anonBlockedLicense = ($anonStatusLicense -eq 403)
    }
}
$anonBlockedContract = $false
$anonStatusContract = 0
try {
    $r = Invoke-WebRequest -Uri "http://localhost:9000/mekong-sales-private/sales/contracts/probe" -Method Get -TimeoutSec 5 -UseBasicParsing
    $anonStatusContract = [int]$r.StatusCode
}
catch {
    if ($_.Exception.Response) {
        $anonStatusContract = [int]$_.Exception.Response.StatusCode
        $anonBlockedContract = ($anonStatusContract -eq 403)
    }
}
$sw.Stop()
Add-Result -Service "MinIO Sales Private" -Endpoint "localhost:9000/mekong-sales-private" -Passed (($minioInitCode -eq "0") -and $anonBlockedLicense -and $anonBlockedContract) -Detail "minio-init=$minioInitCode, license=HTTP $anonStatusLicense, contracts=HTTP $anonStatusContract (expect 403)" -DurationMs $sw.ElapsedMilliseconds

# 4. Adminer Web UI
Test-HttpEndpoint -Name "Adminer Web" -Url "http://localhost:8087/" -ExpectedCodes @(200)

# 5. Mockoon OEM Factory API (verify 50th VIN exists — 37 sold / 13 external per migration 052)
Test-HttpEndpoint -Name "Mockoon OEM" -Url "http://localhost:3001/api/v1/oem/recalls" -ExpectedCodes @(200) -ContainText "RL4BZ3CDX90000012"

# 6. AI Service (FastAPI) + Model v2 Readiness
Test-HttpEndpoint -Name "AI Service" -Url "http://localhost:8000/" -ExpectedCodes @(200) -ContainText "UP"
Test-HttpEndpoint -Name "AI Service Ready v2" -Url "http://localhost:8000/health/ready" -ExpectedCodes @(200) -ContainText "rf-clean-v2"

# 7. Identity Service (Spring Boot) + JWKS RS256
Test-HttpEndpoint -Name "Identity Service" -Url "http://localhost:8081/api/v1/auth/health" -ExpectedCodes @(200) -ContainText "UP"
Test-HttpEndpoint -Name "Identity JWKS" -Url "http://localhost:8081/.well-known/jwks.json" -ExpectedCodes @(200) -ContainText "RSA"

# 8. API Gateway (Spring Cloud Gateway) + Unauthenticated Guard
Test-HttpEndpoint -Name "API Gateway" -Url "http://localhost:8080/health" -ExpectedCodes @(200) -ContainText "UP"
Test-HttpEndpoint -Name "Gateway Auth Guard" -Url "http://localhost:8080/api/v1/auth/me" -ExpectedCodes @(401)

# 9. Sales Service (Spring Boot)
Test-HttpEndpoint -Name "Sales Service" -Url "http://localhost:8082/health" -ExpectedCodes @(200) -ContainText "UP"

# 10. Vehicle Service (Spring Boot)
Test-HttpEndpoint -Name "Vehicle Service" -Url "http://localhost:8083/health" -ExpectedCodes @(200) -ContainText "UP"

# 11. Parts Service (Spring Boot)
Test-HttpEndpoint -Name "Parts Service" -Url "http://localhost:8085/api/v1/parts/health" -ExpectedCodes @(200) -ContainText "UP"

# 12. Finance Service (Spring Boot)
Test-HttpEndpoint -Name "Finance Service" -Url "http://localhost:8086/health" -ExpectedCodes @(200) -ContainText "UP"

# 13. Workshop Service (Spring Boot - 200 or 401 when Basic Auth is active)
Test-HttpEndpoint -Name "Workshop Service" -Url "http://localhost:8084/" -ExpectedCodes @(200, 401)
Test-HttpEndpoint -Name "Workshop Recall API" -Url "http://localhost:8084/api/v1/services/public/recalls/check/RL4BZ3CDX00000001" -ExpectedCodes @(200) -ContainText "recallFound"

# 12. End-to-End JWT Flow: Identity Login -> API Gateway -> Sales Leads -> Logout cleanup
if (-not $SkipAuthProbe) {
    $sw = [System.Diagnostics.Stopwatch]::StartNew()
    $e2eOk = $false
    $e2eDetail = ""
    try {
        $loginBody = [System.Text.Encoding]::UTF8.GetBytes((@{ identifier = $SmokeUser; password = $SmokePassword } | ConvertTo-Json -Compress))
        $loginResp = Invoke-WebRequest -Uri "http://localhost:8080/api/v1/auth/internal/login" -Method Post -ContentType "application/json; charset=utf-8" -Body $loginBody -TimeoutSec 8 -UseBasicParsing
        $loginJson = $loginResp.Content | ConvertFrom-Json
        $token = $loginJson.data.accessToken
        if ([string]::IsNullOrWhiteSpace($token)) {
            $e2eDetail = "Login HTTP $([int]$loginResp.StatusCode) missing accessToken"
        }
        else {
            $salesResp = Invoke-WebRequest -Uri "http://localhost:8080/api/v1/sales/leads" -Method Get -Headers @{ Authorization = "Bearer $token" } -TimeoutSec 8 -UseBasicParsing
            $salesCode = [int]$salesResp.StatusCode
            $e2eOk = ($salesCode -eq 200)
            $e2eDetail = "login=200, /api/v1/sales/leads=HTTP $salesCode"
            try {
                $logoutBody = [System.Text.Encoding]::UTF8.GetBytes("{}")
                Invoke-WebRequest -Uri "http://localhost:8080/api/v1/auth/internal/logout" -Method Post -ContentType "application/json; charset=utf-8" -Headers @{ Authorization = "Bearer $token" } -Body $logoutBody -TimeoutSec 5 -UseBasicParsing | Out-Null
            }
            catch { }
        }
    }
    catch {
        if ($_.Exception.Response) {
            $e2eDetail = "HTTP $([int]$_.Exception.Response.StatusCode)"
        }
        else {
            $e2eDetail = $_.Exception.Message
        }
    }
    $sw.Stop()
    Add-Result -Service "Auth->Gateway->Sales" -Endpoint "localhost:8080/api/v1/sales/leads" -Passed $e2eOk -Detail $e2eDetail -DurationMs $sw.ElapsedMilliseconds
}

# 13. Frontend Portals (checked when -IncludeFrontend is passed or frontend containers are running)
$runningFrontends = docker ps --filter "name=mekong-customer-portal" --filter "status=running" --format "{{.Names}}" 2>$null
if ($IncludeFrontend -or $runningFrontends) {
    Test-HttpEndpoint -Name "Customer Portal" -Url "http://localhost:5173/" -ExpectedCodes @(200)
    Test-HttpEndpoint -Name "Staff Portal" -Url "http://localhost:5174/" -ExpectedCodes @(200)
    Test-HttpEndpoint -Name "Admin Portal" -Url "http://localhost:5175/" -ExpectedCodes @(200)
    $sw = [System.Diagnostics.Stopwatch]::StartNew()
    $noBasicPopup = $false
    $hdrDetail = ""
    try {
        $probe = Invoke-WebRequest -Uri "http://localhost:5173/api/workshop/appointments" -Method Get -TimeoutSec 5 -UseBasicParsing
        $wwwAuth = $probe.Headers["WWW-Authenticate"]
        $noBasicPopup = [string]::IsNullOrEmpty($wwwAuth)
        $hdrDetail = "HTTP $([int]$probe.StatusCode), WWW-Authenticate=$(if ($wwwAuth) { $wwwAuth } else { 'hidden' })"
    }
    catch {
        if ($_.Exception.Response) {
            $resp = $_.Exception.Response
            $wwwAuth = $resp.Headers["WWW-Authenticate"]
            $noBasicPopup = [string]::IsNullOrEmpty($wwwAuth)
            $hdrDetail = "HTTP $([int]$resp.StatusCode), WWW-Authenticate=$(if ($wwwAuth) { $wwwAuth } else { 'hidden' })"
        }
        else {
            $hdrDetail = $_.Exception.Message
        }
    }
    $sw.Stop()
    Add-Result -Service "Customer Nginx Proxy" -Endpoint "localhost:5173/api/workshop/*" -Passed $noBasicPopup -Detail $hdrDetail -DurationMs $sw.ElapsedMilliseconds
}

Write-Host ""
$results | Format-Table -AutoSize

$passCount = @($results | Where-Object { $_.Status -eq "PASS" }).Count
$failCount = @($results | Where-Object { $_.Status -eq "FAIL" }).Count
$total = @($results).Count

if ($failCount -eq 0) {
    Write-Host "RESULT: PASS $passCount/$total CHECKS - ALL SYSTEMS READY!" -ForegroundColor Green
    exit 0
}
else {
    Write-Host "RESULT: $passCount/$total PASSED, $failCount FAILED. Check details above." -ForegroundColor Red
    exit 1
}
