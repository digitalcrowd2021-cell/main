param(
  [string]$ProjectRoot = (Split-Path -Parent (Split-Path -Parent $PSScriptRoot)),
  [string]$ConfigPath = "",
  [string]$TargetCommit = "",
  [switch]$DryRun,
  [switch]$AutoApprove,
  [switch]$SkipBuild,
  [switch]$SkipServiceRestart,
  [switch]$SimulateFailedBackup,
  [switch]$SimulateFailedReconcile,
  [switch]$SimulateFailedHealth
)

$ErrorActionPreference = "Stop"
$scriptStart = Get-Date
$ts = Get-Date -Format "yyyyMMdd-HHmmss"

$cfgPath = if ($ConfigPath) { $ConfigPath } else { Join-Path $PSScriptRoot "deploy-config.example.json" }
if (-not (Test-Path $cfgPath)) { throw "Config file not found: $cfgPath" }
$cfg = Get-Content -Raw -Path $cfgPath | ConvertFrom-Json

$ProjectRoot = (Resolve-Path $ProjectRoot).Path
$serverDir = Join-Path $ProjectRoot "server"
$logsDir = Join-Path $ProjectRoot $cfg.logsDir
$backupDir = Join-Path $ProjectRoot $cfg.backupDir
$lockFile = Join-Path $ProjectRoot $cfg.lockFile
$maintFlag = Join-Path $ProjectRoot $cfg.maintenanceFlag
$stateFile = Join-Path $ProjectRoot $cfg.stateFile
$reportFile = Join-Path $logsDir "deploy-$ts.json"

New-Item -ItemType Directory -Force -Path $logsDir, $backupDir | Out-Null

$lockAcquired = $false
$report = [ordered]@{
  startedAt = $scriptStart.ToString("o")
  hostname = $env:COMPUTERNAME
  projectRoot = $ProjectRoot
  targetCommit = $TargetCommit
  previousCommit = $null
  dryRun = [bool]$DryRun
  stages = [ordered]@{}
  status = "running"
  error = $null
}

function Write-Report {
  $report.finishedAt = (Get-Date).ToString("o")
  $report.durationMs = [int]((Get-Date) - $scriptStart).TotalMilliseconds
  $report | ConvertTo-Json -Depth 8 | Set-Content -Path $reportFile -Encoding UTF8
}

function Read-DotEnvMap([string]$path) {
  $map = @{}
  if (Test-Path $path) {
    foreach ($line in Get-Content $path) {
      if ($line -match '^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$') {
        $map[$matches[1]] = $matches[2].Trim()
      }
    }
  }
  return $map
}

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

function Acquire-Lock {
  if (Test-Path $lockFile) {
    throw "Concurrent deployment blocked: lockfile exists at $lockFile"
  }
  try {
    $fs = [System.IO.File]::Open($lockFile, [System.IO.FileMode]::CreateNew, [System.IO.FileAccess]::Write, [System.IO.FileShare]::None)
    $bytes = [System.Text.Encoding]::UTF8.GetBytes("pid=$PID;ts=$ts")
    $fs.Write($bytes, 0, $bytes.Length)
    $fs.Close()
    $script:lockAcquired = $true
  } catch {
    throw "Concurrent deployment blocked: could not create $lockFile"
  }
}

try {
  Acquire-Lock

  # ===================== STAGE A: PREFLIGHT =====================
  Write-Host "[STAGE A] Preflight checks..." -ForegroundColor Cyan
  if ($cfg.expectedHostname -and $env:COMPUTERNAME -ne $cfg.expectedHostname) {
    throw "Hostname mismatch: expected '$($cfg.expectedHostname)', got '$($env:COMPUTERNAME)'."
  }
  if ($cfg.expectedProjectPath -and ($ProjectRoot.TrimEnd('\') -ine $cfg.expectedProjectPath.TrimEnd('\'))) {
    throw "Project path mismatch: expected '$($cfg.expectedProjectPath)', got '$ProjectRoot'."
  }
  foreach ($tool in @("git", "node", "npm")) {
    if (-not (Get-Command $tool -ErrorAction SilentlyContinue)) { throw "Required tool missing: $tool" }
  }
  foreach ($bin in @($cfg.mysqlExe, $cfg.mysqldumpExe)) {
    if (-not (Test-Path $bin)) { throw "Required DB tool missing: $bin" }
  }

  $drive = (Split-Path -Qualifier $ProjectRoot).TrimEnd(':')
  $diskFreeGb = [math]::Round((Get-PSDrive -Name $drive).Free / 1GB, 2)
  if ($diskFreeGb -lt [double]$cfg.minDiskFreeGb) {
    throw "Insufficient disk space on ${drive}: ${diskFreeGb} GB free (required >= $($cfg.minDiskFreeGb) GB)."
  }
  $freeRamMb = [math]::Round((Get-CimInstance Win32_OperatingSystem).FreePhysicalMemory / 1KB, 0)
  if ($freeRamMb -lt [int]$cfg.minRamFreeMb) {
    throw "Insufficient free RAM: ${freeRamMb} MB free (required >= $($cfg.minRamFreeMb) MB)."
  }

  $prevCommit = (& git -C $ProjectRoot rev-parse --short HEAD 2>&1).Trim()
  if ($LASTEXITCODE -ne 0) { throw "Git repository check failed: $prevCommit" }
  $report.previousCommit = $prevCommit

  $dirty = (& git -C $ProjectRoot status --porcelain 2>&1)
  if ($dirty) {
    throw "Working tree is not clean. Commit or stash unrelated changes before deploying."
  }

  if (-not $TargetCommit) {
    if ($AutoApprove) { throw "TargetCommit is required (never deploy an arbitrary latest commit)." }
    $TargetCommit = (Read-Host "Enter APPROVED target Git commit/tag").Trim()
  }
  if (-not $TargetCommit) { throw "TargetCommit cannot be empty." }
  $rGitCheck = Invoke-Native { git -C $ProjectRoot cat-file -e "$TargetCommit^{commit}" }
  if ($rGitCheck.Code -ne 0) { throw "Target commit '$TargetCommit' does not exist in local Git repo (fetch first or verify hash)." }
  $resolvedTarget = (Invoke-Native { git -C $ProjectRoot rev-parse --short $TargetCommit }).Out
  $report.targetCommit = $resolvedTarget

  # Check DB version, name, active transactions (using server/.env without printing secrets)
  $envMap = Read-DotEnvMap (Join-Path $serverDir ".env")
  $dbHost = if ($envMap["DB_HOST"]) { $envMap["DB_HOST"] } else { "127.0.0.1" }
  $dbPort = if ($envMap["DB_PORT"]) { $envMap["DB_PORT"] } else { "3306" }
  $dbUser = if ($envMap["DB_USER"]) { $envMap["DB_USER"] } else { "root" }
  $dbName = if ($envMap["DB_NAME"]) { $envMap["DB_NAME"] } else { $cfg.expectedDbName }
  $dbPassArgs = if ($envMap["DB_PASSWORD"]) { @("-p$($envMap['DB_PASSWORD'])") } else { @() }

  if ($dbName -ne $cfg.expectedDbName) {
    throw "Database name mismatch: env has '$dbName', expected '$($cfg.expectedDbName)'."
  }
  $rDb = Invoke-Native { & $cfg.mysqlExe -h $dbHost -P $dbPort -u $dbUser @dbPassArgs -N -B -e "SELECT @@version, (SELECT COUNT(*) FROM information_schema.INNODB_TRX);" $dbName }
  if ($rDb.Code -ne 0) { throw "Database connectivity failed: $($rDb.Out)" }
  $parts = $rDb.Out -split "`t"
  $dbVersion = $parts[0]
  $activeTrx = [int]$parts[1]
  if ($cfg.expectedMariaDbMajorMinor -and ($dbVersion -notmatch "^$([regex]::Escape($cfg.expectedMariaDbMajorMinor))\.")) {
    throw "MariaDB version mismatch: expected $($cfg.expectedMariaDbMajorMinor).x, got $dbVersion."
  }
  if ($activeTrx -gt 0) {
    throw "Active InnoDB transactions detected ($activeTrx). Drain transactions before deploying."
  }

  $report.stages.A_preflight = @{
    ok = $true; diskFreeGb = $diskFreeGb; freeRamMb = $freeRamMb; dbVersion = $dbVersion; activeTrx = $activeTrx
    previousCommit = $prevCommit; targetCommit = $resolvedTarget
  }
  Write-Host "[OK] Preflight passed (DB=$dbVersion, Disk=${diskFreeGb}GB, RAM=${freeRamMb}MB, $prevCommit -> $resolvedTarget)." -ForegroundColor Green

  if (-not $AutoApprove) {
    $confirm = Read-Host "Type YES to proceed with controlled deployment ($prevCommit -> $resolvedTarget)"
    if ($confirm -cne "YES") { throw "Deployment cancelled by operator." }
  }
  if ($DryRun) {
    Write-Host "[DRY-RUN] Stopping after preflight confirmation (no changes made)." -ForegroundColor Yellow
    $report.status = "dry_run_ok"
    Write-Report
    exit 0
  }

  # ===================== STAGE B: RELEASE PREPARATION =====================
  Write-Host "[STAGE B] Release preparation..." -ForegroundColor Cyan
  if (-not $SkipBuild) {
    Push-Location $ProjectRoot
    try {
      & npm run build 2>&1
      if ($LASTEXITCODE -ne 0) { throw "Frontend production build failed." }
    } finally {
      Pop-Location
    }
  }
  $report.stages.B_prepare = @{ ok = $true; skippedBuild = [bool]$SkipBuild }
  Write-Host "[OK] Release preparation complete." -ForegroundColor Green

  # ===================== STAGE C: BACKUP & MAINTENANCE =====================
  Write-Host "[STAGE C] Entering maintenance mode & creating verified backup..." -ForegroundColor Cyan
  "started=$ts;target=$resolvedTarget" | Set-Content -Path $maintFlag -Encoding UTF8

  $baselineFile = Join-Path $logsDir "baseline-$ts.json"
  Push-Location $serverDir
  try {
    & node scripts/reconcile-snapshot.mjs --out $baselineFile 2>&1
    if ($LASTEXITCODE -ne 0) { throw "Failed to capture pre-deployment financial baseline." }
  } finally {
    Pop-Location
  }

  $backupFile = Join-Path $backupDir "pre-update-$ts.sql"
  $configBackupFile = Join-Path $backupDir "pre-update-env-$ts.bak"
  if ($SimulateFailedBackup) { throw "Simulated backup failure." }
  & $cfg.mysqldumpExe -h $dbHost -P $dbPort -u $dbUser @dbPassArgs --single-transaction --routines --triggers --events --hex-blob --set-charset --default-character-set=utf8mb4 $dbName --result-file="$backupFile" 2>&1
  if ($LASTEXITCODE -ne 0 -or -not (Test-Path $backupFile) -or (Get-Item $backupFile).Length -eq 0) {
    throw "Database backup failed or produced empty file."
  }
  Copy-Item (Join-Path $serverDir ".env") $configBackupFile -Force
  $backupSha = (Get-FileHash -Path $backupFile -Algorithm SHA256).Hash.ToLower()
  "$backupSha  $(Split-Path -Leaf $backupFile)" | Set-Content -Path "$backupFile.sha256" -Encoding ASCII

  if ($cfg.requireEncryptedRecovery) {
    if ($cfg.recoveryMode -eq "manual_attestation") {
      Write-Host "[OFF-HOST RECOVERY] Copy and encrypt backup to management PC $($cfg.encryptedRecoveryHost):$($cfg.encryptedRecoveryPath)" -ForegroundColor Yellow
      Write-Host "  File  : $backupFile" -ForegroundColor Yellow
      Write-Host "  SHA256: $backupSha" -ForegroundColor Yellow
      if (-not $AutoApprove) {
        $ack = Read-Host "After confirming encrypted off-host copy on $($cfg.encryptedRecoveryHost), type OFFHOST-VERIFIED"
        if ($ack -cne "OFFHOST-VERIFIED") { throw "Off-host encrypted recovery backup attestation not confirmed." }
      }
    } elseif (-not $cfg.encryptedRecoveryPath -or -not (Test-Path $cfg.encryptedRecoveryPath)) {
      throw "Encrypted off-site recovery backup path is missing or not accessible: '$($cfg.encryptedRecoveryPath)'."
    }
  }

  # Isolated restore verification (NEVER restore over production!)
  $verifyDb = "${dbName}_upd_verify_$ts".Replace("-", "_")
  & $cfg.mysqlExe -h $dbHost -P $dbPort -u $dbUser @dbPassArgs -e "DROP DATABASE IF EXISTS ``$verifyDb``; CREATE DATABASE ``$verifyDb`` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;" 2>&1
  if ($LASTEXITCODE -ne 0) { throw "Failed to create isolated restore verification DB." }
  try {
    cmd /c "`"$($cfg.mysqlExe)`" -h $dbHost -P $dbPort -u $dbUser $(if ($envMap['DB_PASSWORD']) { "-p$($envMap['DB_PASSWORD'])" }) $verifyDb < `"$backupFile`"" 2>&1
    if ($LASTEXITCODE -ne 0) { throw "Isolated backup restore verification failed." }
  } finally {
    & $cfg.mysqlExe -h $dbHost -P $dbPort -u $dbUser @dbPassArgs -e "DROP DATABASE IF EXISTS ``$verifyDb``;" 2>&1 | Out-Null
  }

  $report.stages.C_backup = @{
    ok = $true; backupFile = $backupFile; sha256 = $backupSha; configBackupFile = $configBackupFile
    baselineFile = $baselineFile; restoreVerified = $true
  }
  Write-Host "[OK] Backup verified & isolated restore passed (SHA256=$backupSha)." -ForegroundColor Green

  # ===================== STAGE D: DATABASE MIGRATION =====================
  Write-Host "[STAGE D] Applying approved pending migrations..." -ForegroundColor Cyan
  Push-Location $serverDir
  try {
    $migOut = & node scripts/migrate.mjs --apply 2>&1
    if ($LASTEXITCODE -ne 0) { throw "Migration failed: $migOut" }
    $migJson = $migOut | Out-String | ConvertFrom-Json
  } finally {
    Pop-Location
  }
  $appliedIds = @($migJson.results | Where-Object { $_.status -eq "COMPLETED" } | ForEach-Object { $_.id })
  $report.stages.D_migration = @{ ok = $true; applied = $appliedIds; details = $migJson }
  Write-Host "[OK] Migrations complete (applied: $($appliedIds -join ', '))." -ForegroundColor Green

  # ===================== STAGE E: APPLICATION ACTIVATION =====================
  Write-Host "[STAGE E] Activating release & checking health..." -ForegroundColor Cyan
  if ($resolvedTarget -ne $prevCommit) {
    $rCheckout = Invoke-Native { git -C $ProjectRoot checkout --detach $resolvedTarget }
    if ($rCheckout.Code -ne 0) { throw "Failed to activate commit $resolvedTarget`: $($rCheckout.Out)" }
  }
  if ($SimulateFailedHealth) { throw "Simulated backend health check failure." }
  if (-not $SkipServiceRestart) {
    & (Join-Path $PSScriptRoot "start-prod.ps1") -ProjectRoot $ProjectRoot -ConfigPath $cfgPath -NoPause
    if ($LASTEXITCODE -ne 0) { throw "Application startup / health check failed." }
  }
  $report.stages.E_activation = @{ ok = $true; activatedCommit = $resolvedTarget; skippedRestart = [bool]$SkipServiceRestart }
  Write-Host "[OK] Release activation checks passed." -ForegroundColor Green

  # ===================== STAGE F: FINANCIAL RECONCILIATION =====================
  Write-Host "[STAGE F] Running post-deployment financial reconciliation..." -ForegroundColor Cyan
  if ($SimulateFailedReconcile) { throw "Simulated financial reconciliation mismatch." }
  $postBaselineFile = Join-Path $logsDir "reconcile-post-$ts.json"
  Push-Location $serverDir
  try {
    $recOut = & node scripts/reconcile-snapshot.mjs --out $postBaselineFile --compare $baselineFile 2>&1
    if ($LASTEXITCODE -ne 0) { throw "Financial reconciliation FAILED: $recOut" }
  } finally {
    Pop-Location
  }
  $report.stages.F_reconciliation = @{ ok = $true; postSnapshot = $postBaselineFile }
  Write-Host "[OK] Financial reconciliation passed (exact match with baseline)." -ForegroundColor Green

  # ===================== STAGE G: COMPLETION =====================
  $state = [ordered]@{
    timestamp = $ts
    previousCommit = $prevCommit
    currentCommit = $resolvedTarget
    appliedMigrations = $appliedIds
    backupFile = $backupFile
    backupSha256 = $backupSha
    configBackupFile = $configBackupFile
    baselineFile = $baselineFile
    status = "completed"
  }
  $state | ConvertTo-Json -Depth 6 | Set-Content -Path $stateFile -Encoding UTF8
  if (Test-Path $maintFlag) { Remove-Item $maintFlag -Force }

  $report.status = "completed"
  Write-Report
  Write-Host "[SUCCESS] Deployment completed! Report: $reportFile" -ForegroundColor Green
  exit 0
} catch {
  $report.status = "failed"
  $report.error = $_.Exception.Message
  Write-Report
  Write-Host "[DEPLOY FAILED] $($_.Exception.Message)" -ForegroundColor Red
  Write-Host "Maintenance flag left active if Stage C was reached. Review $reportFile or run ROLLBACK-UNITY-CREDIT-PROD.bat." -ForegroundColor Yellow
  exit 1
} finally {
  if ($lockAcquired -and (Test-Path $lockFile)) { Remove-Item $lockFile -Force -ErrorAction SilentlyContinue }
}
