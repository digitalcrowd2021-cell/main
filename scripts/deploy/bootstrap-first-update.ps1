param(
  [Parameter(Mandatory = $true)][string]$LiveProjectRoot,
  [Parameter(Mandatory = $true)][string]$TargetCommit,
  [string]$StagingRoot = "",
  [string]$ConfigPath = "",
  [switch]$DryRun,
  [switch]$AutoApprove
)

$ErrorActionPreference = "Stop"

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

$LiveProjectRoot = (Resolve-Path $LiveProjectRoot).Path
if (-not $StagingRoot) {
  $StagingRoot = Join-Path (Split-Path -Parent $LiveProjectRoot) "unity-release-staging-$TargetCommit"
}

Write-Host "==========================================" -ForegroundColor Cyan
Write-Host "  UNITY CREDIT FIRST-TIME BOOTSTRAP" -ForegroundColor Cyan
Write-Host "  (From d2ddb42 -> $TargetCommit)" -ForegroundColor Cyan
Write-Host "==========================================" -ForegroundColor Cyan

# 1. Verify live repo is clean and target commit exists (never overwrite running app yet!)
$dirty = (Invoke-Native { git -C $LiveProjectRoot status --porcelain }).Out
if ($dirty) { throw "Live project working tree is NOT clean. Resolve before bootstrapping: $dirty" }

$rExists = Invoke-Native { git -C $LiveProjectRoot cat-file -e "$TargetCommit^{commit}" }
if ($rExists.Code -ne 0) { throw "Target commit '$TargetCommit' not found locally. Run git fetch first." }
$prevCommit = (Invoke-Native { git -C $LiveProjectRoot rev-parse --short HEAD }).Out
$resolved = (Invoke-Native { git -C $LiveProjectRoot rev-parse --short $TargetCommit }).Out

# 2. Prepare isolated staging worktree (running app in LiveProjectRoot stays UNTOUCHED!)
if (Test-Path $StagingRoot) {
  throw "Staging directory already exists: $StagingRoot. Remove it or choose a fresh path."
}
Write-Host "[1/3] Creating isolated staging worktree at $StagingRoot ($resolved)..." -ForegroundColor White
$rWt = Invoke-Native { git -C $LiveProjectRoot worktree add --detach $StagingRoot $resolved }
if ($rWt.Code -ne 0) { throw "Failed to create staging worktree: $($rWt.Out)" }

try {
  # 3. Validate staged launcher & migration files exist (without modifying live folder)
  foreach ($req in @(
    "UPDATE-UNITY-CREDIT-PROD.bat",
    "START-UNITY-CREDIT-PROD.bat",
    "ROLLBACK-UNITY-CREDIT-PROD.bat",
    "scripts\deploy\update-prod.ps1",
    "server\scripts\migrate.mjs",
    "server\scripts\reconcile-snapshot.mjs",
    "server\migrations\20270101_001_phase3_indexes.json"
  )) {
    if (-not (Test-Path (Join-Path $StagingRoot $req))) {
      throw "Staged release missing required file: $req"
    }
  }
  Write-Host "[2/3] Verified all release launchers & migration scripts inside staging worktree." -ForegroundColor Green

  if ($DryRun) {
    Write-Host "[DRY-RUN] Live app ($prevCommit) untouched. Bootstrap validation PASSED." -ForegroundColor Yellow
    exit 0
  }

  # 4. Run staged update-prod.ps1 against LiveProjectRoot ONLY AFTER user confirmation
  if (-not $AutoApprove) {
    $ans = Read-Host "Live app is at $prevCommit. Type BOOTSTRAP to run staged updater toward $resolved"
    if ($ans -cne "BOOTSTRAP") { throw "Bootstrap cancelled by operator." }
  }
  Write-Host "[3/3] Handing off to staged update-prod.ps1..." -ForegroundColor White
  $updArgs = @("-NoProfile", "-ExecutionPolicy", "Bypass", "-File", (Join-Path $StagingRoot "scripts\deploy\update-prod.ps1"), "-ProjectRoot", $LiveProjectRoot, "-TargetCommit", $resolved)
  if ($ConfigPath) { $updArgs += @("-ConfigPath", $ConfigPath) }
  if ($AutoApprove) { $updArgs += "-AutoApprove" }
  & powershell.exe @updArgs
  if ($LASTEXITCODE -ne 0) { throw "Staged updater exited with code $LASTEXITCODE." }
  Write-Host "[BOOTSTRAP COMPLETE] Live project updated safely from $prevCommit -> $resolved." -ForegroundColor Green
} finally {
  Invoke-Native { git -C $LiveProjectRoot worktree remove --force $StagingRoot } | Out-Null
}
