<#
.SYNOPSIS
    Smart 1-Command Deploy from Windows directly to Azure VM ($0.00 cost, zero GitHub Actions minutes).
.DESCRIPTION
    Fetches latest origin/develop (or specified -Ref), compares against the live commit currently deployed
    on the Azure VM (/opt/mekong-auto/.current_image_tag), packages ONLY changed service sources + devops/SQL
    via `git archive`, uploads via SCP, builds ONLY changed Docker images directly on the Azure VM SSD,
    runs database-init if SQL changed, reloads Caddy, verifies live HTTPS via smoke-test-linux.sh, and
    auto-rolls back on any failure.
.EXAMPLE
    powershell -ExecutionPolicy Bypass -File .\devops\scripts\deploy-azure-local.ps1
.EXAMPLE
    powershell -ExecutionPolicy Bypass -File .\devops\scripts\deploy-azure-local.ps1 -DryRun
.EXAMPLE
    powershell -ExecutionPolicy Bypass -File .\devops\scripts\deploy-azure-local.ps1 -Services "workshop-service,customer-portal"
#>
[CmdletBinding()]
param(
    [string]$Ref = "origin/develop",
    [string]$VmHost = "mekongauto3s.id.vn",
    [string]$VmUser = "azureuser",
    [string]$SshKey = "$env:USERPROFILE\.ssh\mekong-dev-key.pem",
    [string]$BaseDomain = "mekongauto3s.id.vn",
    [string]$Services = "",
    [switch]$ForceRebuildAll,
    [switch]$ForceDeploy,
    [switch]$SkipFetch,
    [switch]$DryRun
)

$ErrorActionPreference = "Stop"

$AllServices = @(
    "ai-service",
    "api-gateway",
    "identity-service",
    "parts-service",
    "sales-service",
    "vehicle-service",
    "workshop-service",
    "finance-service",
    "customer-portal",
    "staff-portal",
    "admin-portal",
    "mobile-web"
)

if (-not (Test-Path -LiteralPath $SshKey)) {
    throw "SSH key not found at '$SshKey'. Pass -SshKey <path>."
}

$repoRoot = (git rev-parse --show-toplevel).Trim()
if ($LASTEXITCODE -ne 0 -or -not $repoRoot) {
    throw "Must run inside the Mekong-Auto-Project Git repository."
}

Push-Location $repoRoot
try {
    if (-not $SkipFetch -and $Ref -eq "origin/develop") {
        Write-Host "=== [1/5] Fetching latest origin/develop from GitHub ===" -ForegroundColor Cyan
        git fetch origin develop:refs/remotes/origin/develop
        if ($LASTEXITCODE -ne 0) { throw "git fetch origin develop failed." }
    }

    $targetSha = (git rev-parse --verify "$Ref^{commit}").Trim()
    if ($LASTEXITCODE -ne 0 -or -not $targetSha) {
        throw "Could not resolve Git ref '$Ref'."
    }
    $shortSha = $targetSha.Substring(0, 7)
    $newTag = "sha-$targetSha"
    $targetSubject = (git log -1 --format="%s" $targetSha).Trim()

    Write-Host "Target ref : $Ref ($shortSha) - $targetSubject" -ForegroundColor Green

    Write-Host "=== [2/5] Reading currently deployed tag from Azure VM ($VmHost) ===" -ForegroundColor Cyan
    $prevTag = (& ssh -i $SshKey -o StrictHostKeyChecking=no -o ConnectTimeout=8 "${VmUser}@${VmHost}" "cat /opt/mekong-auto/.current_image_tag 2>/dev/null || true")
    if ($LASTEXITCODE -ne 0) {
        throw "Cannot SSH to ${VmUser}@${VmHost}. Is the Azure VM running? (Check 07:00-00:00 VN schedule)"
    }
    $prevTag = ($prevTag | Out-String).Trim()
    $prevSha = if ($prevTag -match '^sha-([0-9a-f]{40})$') { $Matches[1] } else { "" }
    Write-Host "Live VM tag: $(if ($prevTag) { $prevTag } else { 'none' })"

    $changedServices = New-Object System.Collections.Generic.HashSet[string]
    $infraChanged = $false
    $sqlChanged = $false
    $changedFiles = @()
    $changedFilesCount = 0
    $usedPythonDetector = $false

    if ($Services.Trim()) {
        foreach ($raw in $Services.Split(",")) {
            $svc = $raw.Trim()
            if (-not $svc) { continue }
            if ($AllServices -notcontains $svc) {
                throw "Unknown service '$svc'. Allowed: $($AllServices -join ', ')"
            }
            [void]$changedServices.Add($svc)
        }
        $infraChanged = $true
    } else {
        $pythonCmd = Get-Command python -ErrorAction SilentlyContinue
        if ($pythonCmd -and (Test-Path -LiteralPath "devops/scripts/detect-changed-services.py")) {
            $pyArgs = @(
                "-X", "utf8",
                "devops/scripts/detect-changed-services.py",
                "--mode", "local-deploy",
                "--head-ref", $targetSha,
                "--format", "json"
            )
            if (-not [string]::IsNullOrWhiteSpace($prevSha)) {
                $pyArgs += @("--prev-sha", $prevSha)
            }
            if ($ForceRebuildAll) {
                $pyArgs += @("--force-build-all", "true")
            }
            $pyJson = $null
            $prevEap = $ErrorActionPreference
            try {
                $ErrorActionPreference = "Continue"
                $pyJson = & $pythonCmd.Source @pyArgs 2>$null
            } finally {
                $ErrorActionPreference = $prevEap
            }
            if ($LASTEXITCODE -eq 0 -and $pyJson) {
                try {
                    $pyPlan = ($pyJson | Out-String) | ConvertFrom-Json
                    foreach ($s in @($pyPlan.changed_services)) {
                        if ($s) { [void]$changedServices.Add([string]$s) }
                    }
                    $infraChanged = [bool]$pyPlan.infra_changed
                    $sqlChanged = [bool]$pyPlan.sql_changed
                    $changedFilesCount = [int]$pyPlan.changed_files_count
                    $usedPythonDetector = $true
                } catch {
                    Write-Warning "Failed to parse JSON from detect-changed-services.py; falling back to PowerShell classifier."
                }
            }
        }

        if (-not $usedPythonDetector) {
            if ($ForceRebuildAll) {
                foreach ($s in $AllServices) { [void]$changedServices.Add($s) }
                $infraChanged = $true
                $sqlChanged = $true
            } else {
                $canDiff = $false
                if ($prevSha) {
                    $prevEap = $ErrorActionPreference
                    try {
                        $ErrorActionPreference = "Continue"
                        git cat-file -e "$prevSha^{commit}" 2>$null
                    } finally {
                        $ErrorActionPreference = $prevEap
                    }
                    if ($LASTEXITCODE -eq 0) { $canDiff = $true }
                }

                if (-not $canDiff) {
                    Write-Warning "Previous VM commit '$prevTag' not found in local Git history; selecting all services."
                    foreach ($s in $AllServices) { [void]$changedServices.Add($s) }
                    $infraChanged = $true
                    $sqlChanged = $true
                } elseif ($prevSha -eq $targetSha) {
                    $changedFiles = @()
                } else {
                    $changedFiles = @(git diff --name-only $prevSha $targetSha | Where-Object { $_.Trim() -ne "" })
                    $changedFilesCount = @($changedFiles).Count
                    foreach ($f in $changedFiles) {
                        if ($f -like "ai-service/*" -and -not ($f -like "*.md")) {
                            [void]$changedServices.Add("ai-service")
                        } elseif ($f -eq "backend/pom.xml" -or $f -eq "backend/.dockerignore" -or ($f -like "backend/common-library/*" -and -not ($f -like "*.md"))) {
                            foreach ($b in @("api-gateway", "identity-service", "parts-service", "sales-service", "vehicle-service", "workshop-service", "finance-service")) {
                                [void]$changedServices.Add($b)
                            }
                        } elseif ($f -like "backend/api-gateway/*" -and -not ($f -like "*.md")) {
                            [void]$changedServices.Add("api-gateway")
                        } elseif ($f -like "backend/identity-service/*" -and -not ($f -like "*.md")) {
                            [void]$changedServices.Add("identity-service")
                        } elseif ($f -like "backend/parts-service/*" -and -not ($f -like "*.md")) {
                            [void]$changedServices.Add("parts-service")
                        } elseif ($f -like "backend/sales-service/*" -and -not ($f -like "*.md")) {
                            [void]$changedServices.Add("sales-service")
                        } elseif ($f -like "backend/vehicle-service/*" -and -not ($f -like "*.md")) {
                            [void]$changedServices.Add("vehicle-service")
                        } elseif ($f -like "backend/workshop-service/*" -and -not ($f -like "*.md")) {
                            [void]$changedServices.Add("workshop-service")
                        } elseif ($f -like "backend/finance-service/*" -and -not ($f -like "*.md")) {
                            [void]$changedServices.Add("finance-service")
                        } elseif (($f -like "frontend/*" -and -not ($f -like "*.md")) -or $f -eq "devops/docker/frontend.server.Dockerfile") {
                            [void]$changedServices.Add("customer-portal")
                            [void]$changedServices.Add("staff-portal")
                            [void]$changedServices.Add("admin-portal")
                        } elseif (($f -like "mobile-app/*" -and -not ($f -like "*.md")) -or $f -eq "devops/docker/mobile-web.server.Dockerfile") {
                            [void]$changedServices.Add("mobile-web")
                        }

                        if (($f -like "Data Mekong-Auto/postgresql/*" -and -not ($f -like "Data Mekong-Auto/postgresql/upgrades/*")) -or $f -eq "devops/docker/database-init.sh") {
                            $sqlChanged = $true
                            $infraChanged = $true
                        }
                        if ($f -like "devops/docker/*" -or $f -like "devops/caddy/*" -or $f -like "devops/mockoon/*" -or $f -like "devops/monitoring/*" -or $f -like "devops/scripts/*.sh" -or $f -like "devops/scripts/*.py") {
                            $infraChanged = $true
                        }
                    }
                }
            }
        }
    }

    $changedList = @($AllServices | Where-Object { $changedServices.Contains($_) })
    $unchangedList = @($AllServices | Where-Object { -not $changedServices.Contains($_) })

    Write-Host ""
    Write-Host "=== [3/5] Smart Deploy Plan ($shortSha) ===" -ForegroundColor Cyan
    Write-Host "  Changed files count : $changedFilesCount"
    Write-Host "  Rebuild on VM ($(@($changedList).Count))   : $(if (@($changedList).Count -gt 0) { $changedList -join ', ' } else { 'none' })"
    Write-Host "  Reuse local ($(@($unchangedList).Count))     : $(if (@($unchangedList).Count -gt 0) { $unchangedList -join ', ' } else { 'none' })"
    Write-Host "  Infra/Config sync   : $infraChanged"
    Write-Host "  Run database-init   : $sqlChanged"

    if (@($changedList).Count -eq 0 -and -not $infraChanged -and -not $ForceDeploy) {
        Write-Host ""
        Write-Host "No deployable service, SQL, or infra changes between live VM ($prevTag) and $Ref ($shortSha)." -ForegroundColor Yellow
        Write-Host "Nothing to deploy! (Use -ForceDeploy or -Services '...' to override.)" -ForegroundColor Yellow
        return
    }

    if ($DryRun) {
        Write-Host ""
        Write-Host "[DryRun] Stopping before upload/deploy." -ForegroundColor Yellow
        return
    }

    # Build minimal git archive containing ONLY devops/, postgresql/, and changed service source directories
    $archivePaths = New-Object System.Collections.Generic.List[string]
    $archivePaths.Add("devops")
    $archivePaths.Add("Data Mekong-Auto/postgresql")

    if ($changedServices.Contains("ai-service")) { $archivePaths.Add("ai-service") }
    if (@($changedList | Where-Object { $_ -in @("api-gateway", "identity-service", "parts-service", "sales-service", "vehicle-service", "workshop-service", "finance-service") }).Count -gt 0) {
        $archivePaths.Add("backend")
    }
    if ($changedServices.Contains("customer-portal") -or $changedServices.Contains("staff-portal") -or $changedServices.Contains("admin-portal")) {
        $archivePaths.Add("frontend")
    }
    if ($changedServices.Contains("mobile-web")) {
        $archivePaths.Add("mobile-app")
    }

    $localTar = Join-Path $env:TEMP "mekong-deploy-$shortSha.tar.gz"
    $remoteTar = "/tmp/mekong-deploy-$shortSha.tar.gz"
    if (Test-Path -LiteralPath $localTar) { Remove-Item -LiteralPath $localTar -Force }

    Write-Host "=== [4/5] Packaging minimal archive ($(($archivePaths -join ', '))) & uploading via SCP ===" -ForegroundColor Cyan
    & git archive --format=tar.gz --output="$localTar" $targetSha -- @archivePaths
    if ($LASTEXITCODE -ne 0) { throw "git archive failed." }

    $sizeMb = [Math]::Round((Get-Item -LiteralPath $localTar).Length / 1MB, 2)
    Write-Host "Archive ready: $localTar ($sizeMb MB)"

    try {
        & scp -i $SshKey -o StrictHostKeyChecking=no $localTar "${VmUser}@${VmHost}:${remoteTar}"
        if ($LASTEXITCODE -ne 0) { throw "SCP upload failed." }

        Write-Host "=== [5/5] Executing Smart Build, Deploy & HTTPS Smoke Test on Azure VM ===" -ForegroundColor Cyan
        $changedArg = $changedList -join " "
        $unchangedArg = $unchangedList -join " "
        $sqlFlag = if ($sqlChanged) { "1" } else { "0" }

        $remoteCmd = "mkdir -p /tmp/mekong-bootstrap && tar -xzf '$remoteTar' -C /tmp/mekong-bootstrap devops/scripts/deploy-azure-remote.sh && sed -i 's/\r$//' /tmp/mekong-bootstrap/devops/scripts/deploy-azure-remote.sh && bash /tmp/mekong-bootstrap/devops/scripts/deploy-azure-remote.sh --tarball '$remoteTar' --new-tag '$newTag' --changed-services '$changedArg' --unchanged-services '$unchangedArg' --sql-changed '$sqlFlag' --base-domain '$BaseDomain'"
        & ssh -i $SshKey -o StrictHostKeyChecking=no "${VmUser}@${VmHost}" $remoteCmd
        if ($LASTEXITCODE -ne 0) {
            throw "Remote deploy failed (check smoke test / rollback log above)."
        }
    } finally {
        if (Test-Path -LiteralPath $localTar) { Remove-Item -LiteralPath $localTar -Force -ErrorAction SilentlyContinue }
    }

    Write-Host ""
    Write-Host "ALL DONE! Live Azure server is now verified on $newTag (`$0.00 cost)." -ForegroundColor Green
} finally {
    Pop-Location
}
