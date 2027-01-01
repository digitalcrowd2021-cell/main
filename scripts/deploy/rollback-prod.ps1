param(
  [string]$ProjectRoot = (Split-Path -Parent (Split-Path -Parent $PSScriptRoot)),
  [string]$ConfigPath = "",
  [string]$MigrationId = "",
  [switch]$AutoApprove,
  [switch]$SkipServiceRestart
)

$ErrorActionPreference = "Stop"
$ts = Get-Date -Format "yyyyMMdd-HHmmss"

$cfgPath = if ($ConfigPath) { $ConfigPath } else { Join-Path $PSScriptRoot "deploy-config.example.json" }
$cfg = Get-Content -Raw -Path $cfgPath | ConvertFrom-Json
$ProjectRoot = (Resolve-Path $ProjectRoot).Path
$serverDir = Join-Path $ProjectRoot "server"
$logsDir = Join-Path $ProjectRoot $cfg.logsDir
$stateFile = Join-Path $ProjectRoot $cfg.stateFile
$maintFlag = Join-Path $ProjectRoot $cfg.maintenanceFlag
$reportFile = Join-Path $logsDir "rollback-$ts.json"

New-Item -ItemType Directory -Force -Path $logsDir | Out-Null

$report = [ordered]@{
  startedAt = (Get-Date).ToString("o")
  status = "running"
  actions = @()
  error = $null
}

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

  # 1. Revert ONLY migrations actually recorded as applied by the deployment
  $toRollback = if ($MigrationId) { @($MigrationId) } else { @($state.appliedMigrations) }
  [array]::Reverse($toRollback)
  foreach ($id in $toRollback) {
    if (-not $id) { continue }
    Push-Location $serverDir
    try {
      $out = & node scripts/migrate.mjs --rollback $id 2>&1
      if ($LASTEXITCODE -ne 0) { throw "Migration rollback failed for '$id': $out" }
      $report.actions += "rolled_back_migration:$id"
    } finally {
      Pop-Location
    }
  }

  # 2. Revert application code safely (preserving .env, uploads, backups, and DB transactions)
  if ($state.previousCommit) {
    $current = (& git -C $ProjectRoot rev-parse --short HEAD).Trim()
    if ($current -ne $state.previousCommit) {
      $prevEap = $ErrorActionPreference
      $ErrorActionPreference = "Continue"
      try {
        & git -C $ProjectRoot checkout --detach $state.previousCommit 2>&1 | Out-Null
        $gitRc = $LASTEXITCODE
      } finally {
        $ErrorActionPreference = $prevEap
      }
      if ($gitRc -ne 0) { throw "Git rollback to $($state.previousCommit) failed." }
      $report.actions += "reverted_code:$current->$($state.previousCommit)"
    }
  }

  # 3. Verify financial integrity post-rollback
  $postFile = Join-Path $logsDir "rollback-reconcile-$ts.json"
  Push-Location $serverDir
  try {
    $recOut = & node scripts/reconcile-snapshot.mjs --out $postFile 2>&1
    if ($LASTEXITCODE -ne 0) { throw "Post-rollback reconciliation check failed: $recOut" }
    $snap = $recOut | Out-String | ConvertFrom-Json
    if ($snap.balances.debit_credit_diff -ne 0 -or $snap.balances.unbalanced_journals -ne 0) {
      throw "Post-rollback financial integrity anomaly detected — keeping maintenance mode active!"
    }
    $report.actions += "financial_integrity_verified"
  } finally {
    Pop-Location
  }

  # 4. Restart services only if requested
  if (-not $SkipServiceRestart) {
    & (Join-Path $PSScriptRoot "start-prod.ps1") -ProjectRoot $ProjectRoot -ConfigPath $cfgPath -NoPause
    if ($LASTEXITCODE -ne 0) { throw "Post-rollback startup failed — keeping maintenance mode active!" }
  }

  if (Test-Path $maintFlag) { Remove-Item $maintFlag -Force }
  $report.status = "rolled_back"
  $report | ConvertTo-Json -Depth 6 | Set-Content -Path $reportFile -Encoding UTF8
  Write-Host "[ROLLBACK OK] Report: $reportFile" -ForegroundColor Green
  exit 0
} catch {
  $report.status = "rollback_failed"
  $report.error = $_.Exception.Message
  $report | ConvertTo-Json -Depth 6 | Set-Content -Path $reportFile -Encoding UTF8
  Write-Host "[ROLLBACK FAILED] $($_.Exception.Message)" -ForegroundColor Red
  Write-Host "System kept in maintenance mode for safety." -ForegroundColor Yellow
  exit 1
}
