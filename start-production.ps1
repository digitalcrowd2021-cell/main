# Unity Credit Production Startup Script (Windows PowerShell)
# Replaces `npm run dev` with the pre-built Nitro production server + Express API.

$ErrorActionPreference = "Stop"
Set-Location -LiteralPath $PSScriptRoot
$changes = git status --porcelain
if ($LASTEXITCODE -ne 0 -or $changes) { throw "Production startup requires a clean release checkout." }

Write-Host "1. Pulling latest code..." -ForegroundColor Cyan
git pull --ff-only origin main
if ($LASTEXITCODE -ne 0) { throw "Update failed. Startup stopped." }

Write-Host "2. Building production frontend & SSR bundle..." -ForegroundColor Cyan
npm.cmd run build
if ($LASTEXITCODE -ne 0) { throw "Build failed. Startup stopped." }

$cloudflaredBin = $null
$cfCmd = Get-Command cloudflared -ErrorAction SilentlyContinue
if ($cfCmd) {
    $cloudflaredBin = $cfCmd.Source
} elseif (Test-Path ".\cloudflared.exe") {
    $cloudflaredBin = (Resolve-Path ".\cloudflared.exe").Path
} elseif (Test-Path "C:\Program Files (x86)\cloudflared\cloudflared.exe") {
    $cloudflaredBin = "C:\Program Files (x86)\cloudflared\cloudflared.exe"
} elseif (Test-Path "C:\Program Files\cloudflared\cloudflared.exe") {
    $cloudflaredBin = "C:\Program Files\cloudflared\cloudflared.exe"
}

if ($cloudflaredBin) {
    if (-not (Get-Process cloudflared -ErrorAction SilentlyContinue)) {
        Write-Host "Starting Cloudflare Tunnel (credit-coop)..." -ForegroundColor Cyan
        Start-Process -FilePath $cloudflaredBin -ArgumentList "tunnel", "run", "credit-coop" -WindowStyle Hidden
    }
} else {
    Write-Host "Warning: cloudflared.exe not found in PATH or project folder. Start Cloudflare Tunnel manually." -ForegroundColor Yellow
}

if (Get-Command pm2 -ErrorAction SilentlyContinue) {
    Write-Host "3. Starting/Reloading PM2 processes (unity-api & unity-web)..." -ForegroundColor Cyan
    pm2 startOrReload ecosystem.config.cjs --update-env
    if ($LASTEXITCODE -ne 0) { throw "PM2 reload failed." }
    pm2 save
    if ($LASTEXITCODE -ne 0) { throw "PM2 save failed." }
    pm2 status
} else {
    Write-Host "PM2 is not installed. Starting directly in background jobs..." -ForegroundColor Yellow
    Write-Host "Tip: Install PM2 globally once with: npm install -g pm2" -ForegroundColor Yellow
    $env:NODE_ENV = "production"
    $env:PORT = "4000"
    Start-Process -WindowStyle Hidden -FilePath "node" -ArgumentList "server/src/index.js"
    $env:PORT = "8080"
    $env:API_URL = "http://127.0.0.1:4000/api"
    node .output/server/index.mjs
}
