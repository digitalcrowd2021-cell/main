param(
  [string]$ProjectRoot = (Split-Path -Parent (Split-Path -Parent $PSScriptRoot)),
  [string]$ConfigPath = "",
  [switch]$NoPause,
  [switch]$SkipTunnelCheck
)

$ErrorActionPreference = "Stop"

function Fail($msg) {
  Write-Host "[STARTUP ERROR] $msg" -ForegroundColor Red
  if (-not $NoPause) { Read-Host "Press Enter to exit" | Out-Null }
  exit 1
}

function Load-Config {
  $defaultCfg = Join-Path $PSScriptRoot "deploy-config.example.json"
  $path = if ($ConfigPath) { $ConfigPath } else { $defaultCfg }
  if (-not (Test-Path $path)) { Fail "Config file not found: $path" }
  return Get-Content -Raw -Path $path | ConvertFrom-Json
}

function Test-PortListening([int]$port) {
  $c = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue
  return ($null -ne $c)
}

function Wait-HttpOk([string]$url, [int]$timeoutSec = 20) {
  $deadline = (Get-Date).AddSeconds($timeoutSec)
  while ((Get-Date) -lt $deadline) {
    try {
      $resp = Invoke-WebRequest -Uri $url -UseBasicParsing -TimeoutSec 4
      if ($resp.StatusCode -ge 200 -and $resp.StatusCode -lt 400) { return $true }
    } catch {}
    Start-Sleep -Milliseconds 800
  }
  return $false
}

Write-Host "==========================================" -ForegroundColor Cyan
Write-Host "  UNITY CREDIT - PRODUCTION STARTUP" -ForegroundColor Cyan
Write-Host "==========================================" -ForegroundColor Cyan

$cfg = Load-Config
$ProjectRoot = (Resolve-Path $ProjectRoot).Path
$serverDir = Join-Path $ProjectRoot "server"
$frontendEntry = Join-Path $ProjectRoot ".output\server\index.mjs"
$backendEntry = Join-Path $serverDir "src\index.js"
$envFile = Join-Path $serverDir ".env"
$maintFlag = Join-Path $ProjectRoot $cfg.maintenanceFlag

# 1. Check required files (never rebuild, git pull, install, or regenerate secrets)
foreach ($f in @($backendEntry, $frontendEntry, $envFile)) {
  if (-not (Test-Path $f)) { Fail "Required file missing: $f" }
}
if (Test-Path $maintFlag) {
  Fail "Maintenance mode flag is active ($maintFlag). Complete or roll back the update before starting."
}

# 2. Verify database reachability & zero pending migrations (strictly read-only check)
Push-Location $serverDir
try {
  $migOut = & node scripts/migrate.mjs --check-pending 2>&1
  $migCode = $LASTEXITCODE
} finally {
  Pop-Location
}
if ($migCode -eq 2) {
  Write-Host $migOut -ForegroundColor Yellow
  Fail "Pending database migrations detected. Run UPDATE-UNITY-CREDIT-PROD.bat to apply approved migrations safely."
} elseif ($migCode -eq 3) {
  Write-Host $migOut -ForegroundColor Red
  Fail "Migration checksum mismatch detected. Stop and investigate before starting production."
} elseif ($migCode -ne 0) {
  Write-Host $migOut -ForegroundColor Red
  Fail "Database unreachable or migration check failed (exit $migCode)."
}
Write-Host "[OK] Database reachable; no pending migrations." -ForegroundColor Green

# 3. Start Backend API (prevent duplicate listener on backendPort)
$backendPort = [int]$cfg.backendPort
if (Test-PortListening $backendPort) {
  Write-Host "[SKIP] Backend port $backendPort is already listening (duplicate start prevented)." -ForegroundColor Yellow
} else {
  Write-Host "[1/3] Starting Backend API on port $backendPort..." -ForegroundColor White
  Start-Process -FilePath "cmd.exe" -ArgumentList "/k", "title UNITY CREDIT - BACKEND && cd /d `"$serverDir`" && set NODE_ENV=production && node src/index.js" -WorkingDirectory $serverDir | Out-Null
  if (-not (Wait-HttpOk "http://127.0.0.1:$backendPort/api/health" 25)) {
    Fail "Backend health check failed on http://127.0.0.1:$backendPort/api/health"
  }
  Write-Host "[OK] Backend healthy on port $backendPort." -ForegroundColor Green
}

# 4. Start Production Frontend (prevent duplicate listener on frontendPort)
$frontendPort = [int]$cfg.frontendPort
if (Test-PortListening $frontendPort) {
  Write-Host "[SKIP] Frontend port $frontendPort is already listening (duplicate start prevented)." -ForegroundColor Yellow
} else {
  Write-Host "[2/3] Starting Production Frontend on port $frontendPort..." -ForegroundColor White
  Start-Process -FilePath "cmd.exe" -ArgumentList "/k", "title UNITY CREDIT - FRONTEND (PROD) && cd /d `"$ProjectRoot`" && set NODE_ENV=production && set HOST=0.0.0.0 && set PORT=$frontendPort && set NITRO_HOST=0.0.0.0 && set NITRO_PORT=$frontendPort && node .output/server/index.mjs" -WorkingDirectory $ProjectRoot | Out-Null
  if (-not (Wait-HttpOk "http://127.0.0.1:$frontendPort" 25)) {
    Fail "Frontend health check failed on http://127.0.0.1:$frontendPort"
  }
  Write-Host "[OK] Frontend healthy on port $frontendPort." -ForegroundColor Green
}

# 5. Check existing Cloudflare Tunnel without spawning duplicates
if (-not $SkipTunnelCheck) {
  $cfSvc = Get-Service -Name "*cloudflared*" -ErrorAction SilentlyContinue
  $cfProc = Get-Process -Name "cloudflared" -ErrorAction SilentlyContinue
  if ($cfSvc -and $cfSvc.Status -eq "Running") {
    Write-Host "[OK] Cloudflare service '$($cfSvc.Name)' is already running (no duplicate started)." -ForegroundColor Green
  } elseif ($cfProc) {
    Write-Host "[OK] Cloudflare tunnel process already running (PID: $($cfProc.Id -join ','))." -ForegroundColor Green
  } else {
    Write-Host "[WARN] Cloudflare Tunnel is not currently running. Start the existing 'cloudflared' service if public access is needed." -ForegroundColor Yellow
  }
}

Write-Host ""
Write-Host "==========================================" -ForegroundColor Green
Write-Host "  UNITY CREDIT PRODUCTION STARTUP READY" -ForegroundColor Green
Write-Host "  Frontend: http://127.0.0.1:$frontendPort" -ForegroundColor Green
Write-Host "  Backend : http://127.0.0.1:$backendPort" -ForegroundColor Green
Write-Host "==========================================" -ForegroundColor Green
exit 0
