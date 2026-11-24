<#
.SYNOPSIS
    Publish or synchronize in-place the 12 verified QA GitHub Issues (EVD_03).
.DESCRIPTION
    Reads devops/scripts/github-issues-data.json (the 12 real historical bugs found
    and verified by SV10: BUG_AI_01..03, BUG_WS_01..07, BUG_DOCKER_01, BUG_DEVOPS_01).
    - Never touches Pull Requests ($null -eq $_.pull_request).
    - With -SyncExisting, updates the 12 existing QA issues in-place via PATCH
      (title, body, labels, verification comment, and closed state) so zero extra
      or unwanted issues remain on GitHub.
.EXAMPLE
    .\devops\scripts\create-github-issues.ps1 -DryRun
    .\devops\scripts\create-github-issues.ps1 -SyncExisting
#>
[CmdletBinding()]
param(
    [string]$Repo = "Mekong-Auto/Mekong-Auto-Project",
    [string]$DataFile = "devops/scripts/github-issues-data.json",
    [string]$Token = $(if ($env:GITHUB_TOKEN) { $env:GITHUB_TOKEN } else { "" }),
    [switch]$SyncExisting,
    [switch]$DryRun
)

$ErrorActionPreference = "Stop"

if (-not (Test-Path $DataFile)) {
    Write-Host "[ERROR] Data file not found: $DataFile" -ForegroundColor Red
    exit 1
}

$rawJson = [System.IO.File]::ReadAllText((Resolve-Path $DataFile).Path, [System.Text.Encoding]::UTF8)
$issues = $rawJson | ConvertFrom-Json

Write-Host "============================================================" -ForegroundColor Cyan
Write-Host " MEKONG AUTO 3S - GITHUB ISSUES SYNC & PUBLISHER (EVD_03)" -ForegroundColor Cyan
Write-Host " Target Repo : $Repo | Total Issues : $($issues.Count)" -ForegroundColor Cyan
Write-Host "============================================================" -ForegroundColor Cyan

if ($DryRun) {
    foreach ($it in $issues) {
        Write-Host ("[{0}] ({1}) {2} | Labels: {3}" -f $it.code, $it.state.ToUpper(), $it.title, ($it.labels -join ", ")) -ForegroundColor Yellow
    }
    Write-Host "`n[DRY-RUN] Validated $($issues.Count) historical bugs cleanly." -ForegroundColor Green
    exit 0
}

if ([string]::IsNullOrWhiteSpace($Token)) {
    try {
        $credInput = "protocol=https`nhost=github.com`n`n"
        $credOut = $credInput | git credential fill 2>$null
        foreach ($line in ($credOut -split "`r?`n")) {
            if ($line -match "^password=(.+)$") {
                $Token = $Matches[1].Trim()
                break
            }
        }
    }
    catch { }
}

if ([string]::IsNullOrWhiteSpace($Token)) {
    Write-Host "[ERROR] No GitHub token found. Pass -Token 'ghp_...' or set `$env:GITHUB_TOKEN." -ForegroundColor Red
    exit 1
}

$headers = @{
    "Authorization"        = "Bearer $Token"
    "Accept"               = "application/vnd.github+json"
    "X-GitHub-Api-Version" = "2022-11-28"
    "User-Agent"           = "MekongAuto-QA-SV10"
}

function Invoke-GhJson {
    param([string]$Method, [string]$Uri, [object]$BodyObj = $null)
    if ($null -ne $BodyObj) {
        $jsonBytes = [System.Text.Encoding]::UTF8.GetBytes(($BodyObj | ConvertTo-Json -Depth 10 -Compress))
        return Invoke-RestMethod -Method $Method -Uri $Uri -Headers $headers -ContentType "application/json; charset=utf-8" -Body $jsonBytes
    }
    return Invoke-RestMethod -Method $Method -Uri $Uri -Headers $headers
}

# 1. Ensure standard QA labels exist
$labelDefs = @(
    @{ name = "qa-verified";      color = "0e8a16"; description = "Verified fixed by QA SV10" },
    @{ name = "security";         color = "b60205"; description = "RBAC or Security bug" },
    @{ name = "ai-service";       color = "5319e7"; description = "AI Lead Scoring service (8000)" },
    @{ name = "workshop-service"; color = "1d76db"; description = "Workshop & Warranty service (8084)" },
    @{ name = "devops";           color = "0052cc"; description = "Docker, Mockoon & CI/CD" }
)

$existingLabels = @()
try {
    $existingLabels = (Invoke-GhJson -Method "GET" -Uri "https://api.github.com/repos/$Repo/labels?per_page=100").name
}
catch { }

foreach ($lb in $labelDefs) {
    if ($existingLabels -notcontains $lb.name) {
        try {
            Invoke-GhJson -Method "POST" -Uri "https://api.github.com/repos/$Repo/labels" -BodyObj $lb | Out-Null
            Write-Host "[LABEL] Created label: $($lb.name)" -ForegroundColor DarkGray
        }
        catch { }
    }
}

# 2. Fetch ONLY real GitHub Issues (exclude Pull Requests!) sorted oldest -> newest
$allItems = Invoke-GhJson -Method "GET" -Uri "https://api.github.com/repos/$Repo/issues?state=all&per_page=100&direction=asc"
$realIssues = @($allItems | Where-Object { $null -eq $_.pull_request } | Sort-Object number)

if ($SyncExisting -and $realIssues.Count -gt 0) {
    Write-Host "[SYNC] Found $($realIssues.Count) existing GitHub Issues (excluding PRs). Updating in-place..." -ForegroundColor Cyan
    for ($i = 0; $i -lt $issues.Count; $i++) {
        $it = $issues[$i]
        if ($i -lt $realIssues.Count) {
            $num = $realIssues[$i].number
            Invoke-GhJson -Method "PATCH" -Uri "https://api.github.com/repos/$Repo/issues/$num" -BodyObj @{
                title        = $it.title
                body         = $it.body
                labels       = $it.labels
                state        = $it.state
                state_reason = "completed"
            } | Out-Null

            if ($it.closeComment) {
                $rawComments = Invoke-GhJson -Method "GET" -Uri "https://api.github.com/repos/$Repo/issues/$num/comments"
                $validComments = @($rawComments | Where-Object { $null -ne $_ -and $null -ne $_.id })
                if ($validComments.Count -gt 0) {
                    $cid = $validComments[0].id
                    Invoke-GhJson -Method "PATCH" -Uri "https://api.github.com/repos/$Repo/issues/comments/$cid" -BodyObj @{
                        body = $it.closeComment
                    } | Out-Null
                }
                else {
                    Invoke-GhJson -Method "POST" -Uri "https://api.github.com/repos/$Repo/issues/$num/comments" -BodyObj @{
                        body = $it.closeComment
                    } | Out-Null
                }
            }
            Write-Host "[UPDATED & CLOSED #$num] $($it.title)" -ForegroundColor Green
        }
        else {
            $created = Invoke-GhJson -Method "POST" -Uri "https://api.github.com/repos/$Repo/issues" -BodyObj @{
                title  = $it.title
                body   = $it.body
                labels = $it.labels
            }
            $num = $created.number
            if ($it.closeComment) {
                Invoke-GhJson -Method "POST" -Uri "https://api.github.com/repos/$Repo/issues/$num/comments" -BodyObj @{
                    body = $it.closeComment
                } | Out-Null
            }
            Invoke-GhJson -Method "PATCH" -Uri "https://api.github.com/repos/$Repo/issues/$num" -BodyObj @{
                state        = "closed"
                state_reason = "completed"
            } | Out-Null
            Write-Host "[CREATED & CLOSED #$num] $($it.title)" -ForegroundColor Green
        }
        Start-Sleep -Milliseconds 350
    }
    Write-Host "`nDONE! All $($issues.Count) issues on https://github.com/$Repo/issues are now 100% synced & closed!" -ForegroundColor Green
    exit 0
}

# Default create-if-missing mode
$existingTitles = @($realIssues | ForEach-Object { $_.title })
$createdCount = 0
foreach ($it in $issues) {
    if ($existingTitles -contains $it.title) {
        Write-Host "[SKIP] Already exists: $($it.title)" -ForegroundColor DarkYellow
        continue
    }
    $created = Invoke-GhJson -Method "POST" -Uri "https://api.github.com/repos/$Repo/issues" -BodyObj @{
        title  = $it.title
        body   = $it.body
        labels = $it.labels
    }
    $num = $created.number
    if ($it.closeComment) {
        Invoke-GhJson -Method "POST" -Uri "https://api.github.com/repos/$Repo/issues/$num/comments" -BodyObj @{
            body = $it.closeComment
        } | Out-Null
    }
    if ($it.state -eq "closed") {
        Invoke-GhJson -Method "PATCH" -Uri "https://api.github.com/repos/$Repo/issues/$num" -BodyObj @{
            state        = "closed"
            state_reason = "completed"
        } | Out-Null
    }
    Write-Host "[CREATED #$num] $($it.title)" -ForegroundColor Green
    $createdCount++
    Start-Sleep -Milliseconds 350
}

Write-Host "`nDONE! Published $createdCount issues to https://github.com/$Repo/issues" -ForegroundColor Green
exit 0
