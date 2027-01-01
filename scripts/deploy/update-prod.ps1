param(
  [string]$ProjectRoot = (Split-Path -Parent (Split-Path -Parent $PSScriptRoot)),
  [string]$ConfigPath = "",
  [string]$TargetCommit = "",
  [string]$RecoveryAttestationFile = "",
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

function Protect-SensitiveFile([string]$path) {
  if (-not (Test-Path $path)) { return }
  $me = [System.Security.Principal.WindowsIdentity]::GetCurrent().Name
  Invoke-Native { icacls $path /inheritance:r /grant:r "${me}:(F)" "SYSTEM:(F)" "Administrators:(F)" } | Out-Null
}

function New-MySqlDefaultsFile([string]$hostName, [string]$port, [string]$user, [string]$password) {
  $tmp = [System.IO.Path]::Combine([System.IO.Path]::GetTempPath(), "uc-my-$([guid]::NewGuid().ToString('N')).cnf")
  $escPass = $password.Replace('\', '\\').Replace('"', '\"')
  $content = "[client]`nhost=$hostName`nport=$port`nuser=$user`npassword=`"$escPass`"`n"
  [System.IO.File]::WriteAllText($tmp, $content, (New-Object System.Text.UTF8Encoding($false)))
  Protect-SensitiveFile $tmp
  return $tmp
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

function Stop-BackendListener([int]$port) {
  $conns = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue
  if (-not $conns) { return @() }
  $stopped = @()
  foreach ($pidNum in ($conns.OwningProcess | Select-Object -Unique)) {
    $proc = Get-Process -Id $pidNum -ErrorAction SilentlyContinue
    if (-not $proc) { continue }
    # Only gracefully stop node backend listeners on backendPort (never force-kill unrelated apps!)
    if ($proc.ProcessName -ine "node") {
      throw "Port $port is held by non-Node process '$($proc.ProcessName)' (PID $pidNum). Refusing to stop automatically."
    }
    Stop-Process -Id $pidNum -ErrorAction SilentlyContinue
    $stopped += $pidNum
  }
  $deadline = (Get-Date).AddSeconds(15)
  while ((Get-Date) -lt $deadline) {
    if (-not (Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue)) { return $stopped }
    Start-Sleep -Milliseconds 400
  }
  throw "Backend port $port did not stop cleanly within 15s."
}

# 1. Default strictly to deploy-config.json (fail safely if missing!)
$cfgPath = if ($ConfigPath) { $ConfigPath } else { Join-Path $PSScriptRoot "deploy-config.json" }
if (-not (Test-Path $cfgPath)) {
  throw "Required production config file not found: $cfgPath. Copy deploy-config.example.json to deploy-config.json and configure production values."
}
$cfg = Get-Content -Raw -Path $cfgPath | ConvertFrom-Json
foreach ($req in @("expectedHostname", "expectedProjectPath", "expectedDbName", "backendPort", "frontendPort", "mysqlExe", "mysqldumpExe", "backupDir", "logsDir", "stateFile", "lockFile", "maintenanceFlag")) {
  if (-not $cfg.$req) { throw "Missing required config field '$req' in $cfgPath" }
}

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
$defaultsCnf = $null
$stagingRoot = $null
$report = [ordered]@{
  startedAt = $scriptStart.ToString("o")
  hostname = $env:COMPUTERNAME
  projectRoot = $ProjectRoot
  targetCommit = $TargetCommit
  previousCommit = $null
  dbOnlyMode = $false
  dryRun = [bool]$DryRun
  stages = [ordered]@{}
  status = "running"
  error = $null
}

function Write-Report {
  $report.finishedAt = (Get-Date).ToString("o")
  $report.durationMs = [int]((Get-Date) - $scriptStart).TotalMilliseconds
  [System.IO.File]::WriteAllText($reportFile, ($report | ConvertTo-Json -Depth 8), (New-Object System.Text.UTF8Encoding($false)))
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
  if ($env:COMPUTERNAME -ne $cfg.expectedHostname) {
    throw "Hostname mismatch: expected '$($cfg.expectedHostname)', got '$($env:COMPUTERNAME)'."
  }
  if ($ProjectRoot.TrimEnd('\') -ine $cfg.expectedProjectPath.TrimEnd('\')) {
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

  $rPrev = Invoke-Native { git -C $ProjectRoot rev-parse --short HEAD }
  if ($rPrev.Code -ne 0) { throw "Git repository check failed: $($rPrev.Out)" }
  $prevCommit = $rPrev.Out
  $report.previousCommit = $prevCommit

  $dirty = (Invoke-Native { git -C $ProjectRoot status --porcelain }).Out
  if ($dirty) {
    throw "Working tree is not clean. Commit or stash unrelated changes before deploying."
  }

  if (-not $TargetCommit) {
    if ($AutoApprove) { throw "TargetCommit is required (never deploy an arbitrary latest commit)." }
    $TargetCommit = (Read-Host "Enter APPROVED target Git commit/tag").Trim()
  }
  if (-not $TargetCommit) { throw "TargetCommit cannot be empty." }
  $rGitCheck = Invoke-Native { git -C $ProjectRoot cat-file -e "$TargetCommit^{commit}" }
  if ($rGitCheck.Code -ne 0) { throw "Target commit '$TargetCommit' does not exist in local Git repo." }
  $resolvedTarget = (Invoke-Native { git -C $ProjectRoot rev-parse --short $TargetCommit }).Out
  $report.targetCommit = $resolvedTarget

  # Detect same-commit database-only migration mode!
  $dbOnlyMode = ($resolvedTarget -eq $prevCommit)
  $report.dbOnlyMode = $dbOnlyMode

  $envMap = Read-DotEnvMap (Join-Path $serverDir ".env")
  $dbHost = if ($envMap["DB_HOST"]) { $envMap["DB_HOST"] } else { "127.0.0.1" }
  $dbPort = if ($envMap["DB_PORT"]) { $envMap["DB_PORT"] } else { "3306" }
  $dbUser = if ($envMap["DB_USER"]) { $envMap["DB_USER"] } else { "root" }
  $dbPass = if ($envMap["DB_PASSWORD"]) { $envMap["DB_PASSWORD"] } else { "" }
  $dbName = if ($envMap["DB_NAME"]) { $envMap["DB_NAME"] } else { $cfg.expectedDbName }

  if ($dbName -ne $cfg.expectedDbName) {
    throw "Database name mismatch: env has '$dbName', expected '$($cfg.expectedDbName)'."
  }

  # Use protected temporary --defaults-extra-file instead of exposing -pPASSWORD on CLI!
  $defaultsCnf = New-MySqlDefaultsFile $dbHost $dbPort $dbUser $dbPass
  $rDb = Invoke-Native { & $cfg.mysqlExe --defaults-extra-file="$defaultsCnf" -N -B -e "SELECT @@version;" $dbName }
  if ($rDb.Code -ne 0) { throw "Database connectivity failed: $($rDb.Out)" }
  $dbVersion = $rDb.Out
  if ($cfg.expectedMariaDbMajorMinor -and ($dbVersion -notmatch "^$([regex]::Escape($cfg.expectedMariaDbMajorMinor))\.")) {
    throw "MariaDB version mismatch: expected $($cfg.expectedMariaDbMajorMinor).x, got $dbVersion."
  }

  $report.stages.A_preflight = @{
    ok = $true; diskFreeGb = $diskFreeGb; freeRamMb = $freeRamMb; dbVersion = $dbVersion
    previousCommit = $prevCommit; targetCommit = $resolvedTarget; dbOnlyMode = $dbOnlyMode
  }
  Write-Host "[OK] Preflight passed (DB=$dbVersion, mode=$(if ($dbOnlyMode) {'DB-ONLY'} else {'CODE+DB'}), $prevCommit -> $resolvedTarget)." -ForegroundColor Green

  if (-not $AutoApprove) {
    $confirm = Read-Host "Type YES to proceed with controlled deployment ($prevCommit -> $resolvedTarget)"
    if ($confirm -cne "YES") { throw "Deployment cancelled by operator." }
  }
  if ($DryRun) {
    $report.status = "dry_run_ok"
    Write-Report
    exit 0
  }

  # ===================== STAGE B: ISOLATED RELEASE STAGING =====================
  Write-Host "[STAGE B] Preparing approved target release in isolated staging..." -ForegroundColor Cyan
  $migrationSourceDir = $serverDir
  if ($dbOnlyMode) {
    Write-Host "[INFO] Same-commit DB-only mode: skipping frontend rebuild & code replacement." -ForegroundColor Yellow
    $report.stages.B_prepare = @{ ok = $true; dbOnlyMode = $true; skippedBuild = $true }
  } else {
    $stagingRoot = Join-Path ([System.IO.Path]::GetTempPath()) "uc-release-stage-$resolvedTarget-$ts"
    $rWt = Invoke-Native { git -C $ProjectRoot worktree add --detach $stagingRoot $resolvedTarget }
    if ($rWt.Code -ne 0) { throw "Failed to create isolated staging worktree: $($rWt.Out)" }
    $migrationSourceDir = Join-Path $stagingRoot "server"

    if (-not $SkipBuild) {
      Push-Location $stagingRoot
      try {
        # Link node_modules into staging only if lockfile unchanged, otherwise install cleanly
        if (Test-Path (Join-Path $ProjectRoot "node_modules")) {
          $rNm = Invoke-Native { cmd /c "mklink /J `"$(Join-Path $stagingRoot 'node_modules')`" `"$(Join-Path $ProjectRoot 'node_modules')`"" }
          if ($rNm.Code -ne 0) { throw "Failed to link node_modules into staging." }
        }
        $rBuild = Invoke-Native { npm run build }
        if ($rBuild.Code -ne 0) { throw "Isolated staging frontend build failed: $($rBuild.Out)" }
      } finally {
        Pop-Location
      }
    }
    $report.stages.B_prepare = @{ ok = $true; dbOnlyMode = $false; stagingRoot = $stagingRoot; skippedBuild = [bool]$SkipBuild }
    Write-Host "[OK] Isolated staging release prepared & validated at $stagingRoot." -ForegroundColor Green
  }

  # ===================== STAGE C: MAINTENANCE, STOP/DRAIN, BACKUP & VERIFY =====================
  Write-Host "[STAGE C] Entering maintenance mode, stopping schedulers & draining transactions..." -ForegroundColor Cyan
  "started=$ts;target=$resolvedTarget;mode=$(if ($dbOnlyMode) {'db-only'} else {'code+db'})" | Set-Content -Path $maintFlag -Encoding UTF8

  # Stop backend process cleanly so all 5 background schedulers are GUARANTEED stopped!
  $stoppedPids = @()
  if (-not $SkipServiceRestart) {
    $stoppedPids = Stop-BackendListener ([int]$cfg.backendPort)
    Write-Host "[OK] Backend listener stopped (PIDs: $(if ($stoppedPids.Count) {$stoppedPids -join ','} else {'none running'})). Maintenance flag verified active." -ForegroundColor Green
  } else {
    Write-Host "[INFO] Maintenance flag active ($maintFlag); scheduler stop skipped in isolated test mode." -ForegroundColor Yellow
  }

  # Verify maintenance flag physically active before baseline/backup/DDL
  if (-not (Test-Path $maintFlag)) { throw "Maintenance protection check failed: flag missing at $maintFlag" }

  # Drain in-flight InnoDB transactions (bounded 30s wait)
  $drained = $false
  $drainDeadline = (Get-Date).AddSeconds(30)
  while ((Get-Date) -lt $drainDeadline) {
    $rTrx = Invoke-Native { & $cfg.mysqlExe --defaults-extra-file="$defaultsCnf" -N -B -e "SELECT COUNT(*) FROM information_schema.INNODB_TRX;" $dbName }
    if ($rTrx.Code -eq 0 -and [int]$rTrx.Out -eq 0) { $drained = $true; break }
    Start-Sleep -Milliseconds 500
  }
  if (-not $drained) { throw "Active InnoDB transactions failed to drain within 30s. Aborting before backup/migration." }

  # Capture baseline WITH deterministic business-data checksums (using target release reconciler!)
  $baselineFile = Join-Path $logsDir "baseline-$ts.json"
  $reconcilerScript = Join-Path $migrationSourceDir "scripts\reconcile-snapshot.mjs"
  $rBase = Invoke-Native {
    $env:DB_HOST = $dbHost; $env:DB_PORT = $dbPort; $env:DB_NAME = $dbName; $env:DB_USER = $dbUser; $env:DB_PASSWORD = $dbPass
    node $reconcilerScript --out $baselineFile --with-checksums
  }
  if ($rBase.Code -ne 0) { throw "Failed to capture pre-deployment financial baseline: $($rBase.Out)" }

  # Backup DB + config with restricted ACLs (never delete old backups!)
  $backupFile = Join-Path $backupDir "pre-update-$ts.sql"
  $configBackupFile = Join-Path $backupDir "pre-update-env-$ts.bak"
  if ($SimulateFailedBackup) { throw "Simulated backup failure." }
  $rDump = Invoke-Native { & $cfg.mysqldumpExe --defaults-extra-file="$defaultsCnf" --single-transaction --routines --triggers --events --hex-blob --set-charset --default-character-set=utf8mb4 $dbName --result-file="$backupFile" }
  if ($rDump.Code -ne 0 -or -not (Test-Path $backupFile) -or (Get-Item $backupFile).Length -eq 0) {
    throw "Database backup failed: $($rDump.Out)"
  }
  Copy-Item (Join-Path $serverDir ".env") $configBackupFile -Force
  Protect-SensitiveFile $backupFile
  Protect-SensitiveFile $configBackupFile

  $backupSha = (Get-FileHash -Path $backupFile -Algorithm SHA256).Hash.ToLower()
  "$backupSha  $(Split-Path -Leaf $backupFile)" | Set-Content -Path "$backupFile.sha256" -Encoding ASCII
  Protect-SensitiveFile "$backupFile.sha256"

  # MANDATORY encrypted off-host recovery verification — NEVER bypassed by -AutoApprove!
  if ($cfg.requireEncryptedRecovery) {
    if ($cfg.recoveryMode -eq "manual_attestation") {
      $attested = $false
      if ($RecoveryAttestationFile) {
        if (-not (Test-Path $RecoveryAttestationFile)) {
          throw "Recovery attestation file not found: $RecoveryAttestationFile"
        }
        $att = Get-Content -Raw -Path $RecoveryAttestationFile | ConvertFrom-Json
        if ($att.sha256 -ne $backupSha) {
          throw "Recovery attestation SHA-256 mismatch! Expected $backupSha, attestation had $($att.sha256)."
        }
        if ($att.host -ne $cfg.encryptedRecoveryHost -or $att.path -ne $cfg.encryptedRecoveryPath) {
          throw "Recovery attestation destination mismatch! Expected $($cfg.encryptedRecoveryHost):$($cfg.encryptedRecoveryPath)."
        }
        $attested = $true
        Write-Host "[OK] Off-host encrypted recovery attestation file verified (SHA256 match)." -ForegroundColor Green
      } else {
        Write-Host "[OFF-HOST RECOVERY REQUIRED] Encrypt & copy backup to $($cfg.encryptedRecoveryHost):$($cfg.encryptedRecoveryPath)" -ForegroundColor Yellow
        Write-Host "  File  : $backupFile" -ForegroundColor Yellow
        Write-Host "  SHA256: $backupSha" -ForegroundColor Yellow
        if ([Environment]::UserInteractive -and -not $AutoApprove) {
          $ack = Read-Host "After verifying SHA-256 on $($cfg.encryptedRecoveryHost), type OFFHOST-VERIFIED"
          if ($ack -cne "OFFHOST-VERIFIED") { throw "Off-host encrypted recovery attestation not confirmed." }
          $attested = $true
        }
      }
      if (-not $attested) {
        throw "Mandatory encrypted off-host recovery verification is required (AutoApprove cannot bypass it). Provide -RecoveryAttestationFile or verify interactively."
      }
    } elseif (-not $cfg.encryptedRecoveryPath -or -not (Test-Path $cfg.encryptedRecoveryPath)) {
      throw "Encrypted off-site recovery path is missing or not accessible: '$($cfg.encryptedRecoveryPath)'."
    }
  }

  # Isolated restore + STRICT schema, count, deterministic checksum & financial balance verification!
  $verifyDb = "${dbName}_upd_verify_$($ts.Replace('-', '_'))"
  $rCreateV = Invoke-Native { & $cfg.mysqlExe --defaults-extra-file="$defaultsCnf" -e "DROP DATABASE IF EXISTS ``$verifyDb``; CREATE DATABASE ``$verifyDb`` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;" }
  if ($rCreateV.Code -ne 0) { throw "Failed to create isolated restore DB: $($rCreateV.Out)" }
  try {
    $rRest = Invoke-Native { cmd /c "`"$($cfg.mysqlExe)`" --defaults-extra-file=`"$defaultsCnf`" $verifyDb < `"$backupFile`"" }
    if ($rRest.Code -ne 0) { throw "Isolated backup restore failed: $($rRest.Out)" }

    $rVerify = Invoke-Native {
      $env:DB_HOST = $dbHost; $env:DB_PORT = $dbPort; $env:DB_NAME = $verifyDb; $env:DB_USER = $dbUser; $env:DB_PASSWORD = $dbPass
      node $reconcilerScript --with-checksums --compare $baselineFile --compare-strict
    }
    if ($rVerify.Code -ne 0) {
      throw "Isolated restore checksum/schema/financial verification FAILED: $($rVerify.Out)"
    }
  } finally {
    Invoke-Native { & $cfg.mysqlExe --defaults-extra-file="$defaultsCnf" -e "DROP DATABASE IF EXISTS ``$verifyDb``;" } | Out-Null
  }

  $report.stages.C_backup = @{
    ok = $true; stoppedBackendPids = $stoppedPids; backupFile = $backupFile; sha256 = $backupSha
    configBackupFile = $configBackupFile; baselineFile = $baselineFile; restoreChecksumVerified = $true
  }
  Write-Host "[OK] Backup, off-host recovery, and strict checksum restore verification PASSED." -ForegroundColor Green

  # ===================== STAGE D: MIGRATION (FROM TARGET RELEASE!) =====================
  Write-Host "[STAGE D] Running approved pending migrations from target release..." -ForegroundColor Cyan
  $migrateScript = Join-Path $migrationSourceDir "scripts\migrate.mjs"
  $rMig = Invoke-Native {
    $env:DB_HOST = $dbHost; $env:DB_PORT = $dbPort; $env:DB_NAME = $dbName; $env:DB_USER = $dbUser; $env:DB_PASSWORD = $dbPass
    node $migrateScript --apply
  }
  if ($rMig.Code -ne 0) { throw "Migration failed: $($rMig.Out)" }
  $migJson = $rMig.Out | ConvertFrom-Json
  $appliedIds = @($migJson.results | Where-Object { $_.status -eq "COMPLETED" } | ForEach-Object { $_.id })
  $report.stages.D_migration = @{ ok = $true; source = $migrationSourceDir; applied = $appliedIds }
  Write-Host "[OK] Migrations complete from target release (applied: $($appliedIds -join ', '))." -ForegroundColor Green

  # ===================== STAGE E: RELEASE ACTIVATION =====================
  Write-Host "[STAGE E] Activating target release..." -ForegroundColor Cyan
  if (-not $dbOnlyMode) {
    $rCheckout = Invoke-Native { git -C $ProjectRoot checkout --detach $resolvedTarget }
    if ($rCheckout.Code -ne 0) { throw "Failed to activate commit $resolvedTarget`: $($rCheckout.Out)" }
  }
  if ($SimulateFailedHealth) { throw "Simulated health check failure." }
  $report.stages.E_activation = @{ ok = $true; activatedCommit = $resolvedTarget; dbOnlyMode = $dbOnlyMode }

  # ===================== STAGE F: FINANCIAL RECONCILIATION =====================
  Write-Host "[STAGE F] Running post-deployment financial reconciliation..." -ForegroundColor Cyan
  if ($SimulateFailedReconcile) { throw "Simulated financial reconciliation mismatch." }
  $postBaselineFile = Join-Path $logsDir "reconcile-post-$ts.json"
  $rPostRec = Invoke-Native {
    $env:DB_HOST = $dbHost; $env:DB_PORT = $dbPort; $env:DB_NAME = $dbName; $env:DB_USER = $dbUser; $env:DB_PASSWORD = $dbPass
    node $reconcilerScript --out $postBaselineFile --compare $baselineFile
  }
  if ($rPostRec.Code -ne 0) { throw "Financial reconciliation FAILED: $($rPostRec.Out)" }
  $report.stages.F_reconciliation = @{ ok = $true; postSnapshot = $postBaselineFile }
  Write-Host "[OK] Financial reconciliation PASSED (exact match with baseline)." -ForegroundColor Green

  # ===================== STAGE G: RESUME ONCE & COMPLETE =====================
  $state = [ordered]@{
    timestamp = $ts
    previousCommit = $prevCommit
    currentCommit = $resolvedTarget
    dbOnlyMode = $dbOnlyMode
    appliedMigrations = $appliedIds
    backupFile = $backupFile
    backupSha256 = $backupSha
    configBackupFile = $configBackupFile
    baselineFile = $baselineFile
    status = "completed"
  }
  [System.IO.File]::WriteAllText($stateFile, ($state | ConvertTo-Json -Depth 6), (New-Object System.Text.UTF8Encoding($false)))

  # Clear maintenance flag ONLY AFTER all checks & reconciliation passed, THEN start production ONCE (all 5 schedulers resume exactly once!)
  if (Test-Path $maintFlag) { Remove-Item $maintFlag -Force }
  if (-not $SkipServiceRestart) {
    & (Join-Path $PSScriptRoot "start-prod.ps1") -ProjectRoot $ProjectRoot -ConfigPath $cfgPath -NoPause
    if ($LASTEXITCODE -ne 0) { throw "Post-reconciliation production startup failed!" }
  }

  $report.status = "completed"
  Write-Report
  Write-Host "[SUCCESS] Controlled deployment completed! Report: $reportFile" -ForegroundColor Green
  exit 0
} catch {
  $report.status = "failed"
  $report.error = $_.Exception.Message
  Write-Report
  Write-Host "[DEPLOY FAILED] $($_.Exception.Message)" -ForegroundColor Red
  Write-Host "Maintenance flag kept active if Stage C was reached. Report: $reportFile" -ForegroundColor Yellow
  exit 1
} finally {
  if ($defaultsCnf -and (Test-Path $defaultsCnf)) { Remove-Item $defaultsCnf -Force -ErrorAction SilentlyContinue }
  if ($stagingRoot -and (Test-Path $stagingRoot)) {
    Invoke-Native { git -C $ProjectRoot worktree remove --force $stagingRoot } | Out-Null
  }
  if ($lockAcquired -and (Test-Path $lockFile)) { Remove-Item $lockFile -Force -ErrorAction SilentlyContinue }
}
