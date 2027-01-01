param(
  [string]$ProjectRoot = (Split-Path -Parent (Split-Path -Parent $PSScriptRoot)),
  [string]$ConfigPath = "",
  [string]$MigrationId = "",
  [switch]$AutoApprove,
  [switch]$SkipServiceRestart
)

$ErrorActionPreference = "Stop"
$ts = Get-Date -Format "yyyyMMdd-HHmmss"

function Invoke-Native([scriptblock]$cmd) {
  $prev = $ErrorActionPreference
  $ErrorActionPreference = "Continue"
  try {
    $out = (& $cmd 2>&1 | Out-String)
    return @{ Code = $LASTEXITCODE; Out = $out.Trim() }
  } finally {
    $ErrorActionPreference = $prev
  }
}

# Default strictly to deploy-config.json (never silently fall back to example!)
$cfgPath = if ($ConfigPath) { $ConfigPath } else { Join-Path $PSScriptRoot "deploy-config.json" }
if (-not (Test-Path $cfgPath)) {
  throw "Required production config file not found: $cfgPath."
}
$cfg = Get-Content -Raw -Path $cfgPath | ConvertFrom-Json
$ProjectRoot = (Resolve-Path $ProjectRoot).Path
$serverDir = Join-Path $ProjectRoot "server"
$logsDir = Join-Path $ProjectRoot $cfg.logsDir
$stateFile = Join-Path $ProjectRoot $cfg.stateFile
$maintFlag = Join-Path $ProjectRoot $cfg.maintenanceFlag
$reportFile = Join-Path $logsDir "rollback-$ts.json"

New-Item -ItemType Directory -Force -Path $logsDir | Out-Null
$report = [ordered]@{ startedAt = (Get-Date).ToString("o"); status = "running"; actions = @(); error = $null }

try {
  if (-not (Test-Path $stateFile)) {
    throw "No previous deployment state file found at $stateFile."
  }
  $state = Get-Content -Raw -Path $stateFile | ConvertFrom-Json
  if (-not $AutoApprove) {
    Write-Host "Previous commit: $($state.previousCommit) | Current commit: $($state.currentCommit)" -ForegroundColor Yellow
    Write-Host "Applied migrations: $(($state.appliedMigrations) -join ', ')" -ForegroundColor Yellow
    Write-Host "NOTE: Rollback NEVER restores an older DB backup over newer financial transactions." -ForegroundColor Cyan
    $c = Read-Host "Type ROLLBACK to confirm"
    if ($c -cne "ROLLBACK") { throw "Rollback cancelled by operator." }
  }

  "rollback=$ts" | Set-Content -Path $maintFlag -Encoding UTF8

  $toRollback = if ($MigrationId) { @($MigrationId) } else { @($state.appliedMigrations) }
  [array]::Reverse($toRollback)
  foreach ($id in $toRollback) {
    if (-not $id) { continue }
    $rRb = Invoke-Native {
      Push-Location $serverDir
      try { node scripts/migrate.mjs --rollback $id } finally { Pop-Location }
    }
    if ($rRb.Code -ne 0) { throw "Migration rollback failed for '$id': $($rRb.Out)" }
    $report.actions += "rolled_back_migration:$id"
  }

  if ($state.previousCommit) {
    $current = (Invoke-Native { git -C $ProjectRoot rev-parse --short HEAD }).Out
    if ($current -ne $state.previousCommit) {
      $rGit = Invoke-Native { git -C $ProjectRoot checkout --detach $state.previousCommit }
      if ($rGit.Code -ne 0) { throw "Git rollback to $($state.previousCommit) failed: $($rGit.Out)" }
      $report.actions += "reverted_code:$current->$($state.previousCommit)"
    }
  }

  $postFile = Join-Path $logsDir "rollback-reconcile-$ts.json"
  $rRec = Invoke-Native {
    Push-Location $serverDir
    try { node scripts/reconcile-snapshot.mjs --out $postFile } finally { Pop-Location }
  }
  if ($rRec.Code -ne 0 -or -not (Test-Path $postFile)) { throw "Post-rollback reconciliation failed: $($rRec.Out)" }
  $snap = Get-Content -Raw -Path $postFile | ConvertFrom-Json
  if ($snap.balances.debit_credit_diff -ne 0 -or $snap.balances.unbalanced_journals -ne 0) {
    throw "Post-rollback financial integrity anomaly detected — keeping maintenance mode active!"
  }
  $report.actions += "financial_integrity_verified"

  if (Test-Path $maintFlag) { Remove-Item $maintFlag -Force }
  if (-not $SkipServiceRestart) {
    & (Join-Path $PSScriptRoot "start-prod.ps1") -ProjectRoot $ProjectRoot -ConfigPath $cfgPath -NoPause
    if ($LASTEXITCODE -ne 0) { throw "Post-rollback startup failed!" }
  }

  $report.status = "rolled_back"
  [System.IO.File]::WriteAllText($reportFile, ($report | ConvertTo-Json -Depth 6), (New-Object System.Text.UTF8Encoding($false)))
  Write-Host "[ROLLBACK OK] Report: $reportFile" -ForegroundColor Green
  exit 0
} catch {
  $report.status = "rollback_failed"
  $report.error = $_.Exception.Message
  [System.IO.File]::WriteAllText($reportFile, ($report | ConvertTo-Json -Depth 6), (New-Object System.Text.UTF8Encoding($false)))
  Write-Host "[ROLLBACK FAILED] $($_.Exception.Message)" -ForegroundColor Red
  exit 1
}
