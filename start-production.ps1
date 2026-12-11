# Unity Credit Production Startup Script (Windows PowerShell)
# Replaces `npm run dev` with the pre-built Nitro production server + Express API.

$ErrorActionPreference = "Stop"

Write-Host "1. Pulling latest code..." -ForegroundColor Cyan
git pull origin main

Write-Host "2. Building production frontend & SSR bundle..." -ForegroundColor Cyan
npm run build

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
        Start-Process -FilePath $cloudflaredBin -ArgumentList "tunnel", "run", "credit-coop"
    }
} else {
    Write-Host "Warning: cloudflared.exe not found in PATH or project folder. Start Cloudflare Tunnel manually." -ForegroundColor Yellow
}

if (Get-Command pm2 -ErrorAction SilentlyContinue) {
    Write-Host "3. Starting/Reloading PM2 processes (unity-api & unity-web)..." -ForegroundColor Cyan
    pm2 startOrReload ecosystem.config.cjs --update-env
    pm2 save
    pm2 status
} else {
    Write-Host "PM2 is not installed. Starting directly in background jobs..." -ForegroundColor Yellow
    Write-Host "Tip: Install PM2 globally once with: npm install -g pm2" -ForegroundColor Yellow
    Start-Process -NoNewWindow -FilePath "node" -ArgumentList "server/src/index.js"
    $env:NODE_ENV = "production"
    $env:PORT = "8080"
    $env:HOST = "0.0.0.0"
    $env:API_URL = "http://127.0.0.1:4000/api"
    node .output/server/index.mjs
}
