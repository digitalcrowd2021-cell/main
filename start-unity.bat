@echo off
title UNITY CREDIT - PRODUCTION SERVER
color 0A

cd /d "%~dp0"
set "PROJECT=%CD%"
set "SERVER=%PROJECT%\server"

echo ==========================================
echo       UNITY CREDIT PRODUCTION SERVER
echo ==========================================
echo.

echo [1/5] Stopping any old servers on ports 4000 and 8080...
powershell -NoProfile -Command "Get-NetTCPConnection -LocalPort 4000,8080 -State Listen -ErrorAction SilentlyContinue | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue }"
timeout /t 2 /nobreak >nul

echo.
echo [2/5] Pulling latest updates...
git pull origin main
if errorlevel 1 (
    echo Warning: git pull failed or skipped. Continuing with local files...
)

echo.
echo [3/5] Building frontend for production...
call npm run build
if errorlevel 1 (
    echo ERROR: Frontend build failed!
    pause
    exit /b 1
)

echo.
echo [4/5] Starting Backend API on port 4000...
powershell -NoProfile -Command "$envPath = Join-Path '%SERVER%' '.env'; if (-not (Test-Path $envPath)) { New-Item -ItemType File -Path $envPath -Force | Out-Null }; $content = Get-Content $envPath -Raw -ErrorAction SilentlyContinue; if ($content -notmatch '(?m)^JWT_SECRET=.{16,}') { $bytes = New-Object byte[] 32; [System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes); $secret = -join ($bytes | ForEach-Object { $_.ToString('x2') }); Add-Content -Path $envPath -Value ('JWT_SECRET=' + $secret); Write-Host 'Generated persistent JWT_SECRET in server/.env' }"
start "UNITY CREDIT - BACKEND" cmd /k "cd /d "%SERVER%" && set "NODE_ENV=production" && set "PORT=4000" && node src/index.js"
timeout /t 3 /nobreak >nul

echo.
echo [5/5] Starting Frontend Production Server on port 8080...
start "UNITY CREDIT - FRONTEND" cmd /k "cd /d "%PROJECT%" && set "NODE_ENV=production" && set "PORT=8080" && set "API_URL=http://127.0.0.1:4000/api" && node .output/server/index.mjs"
timeout /t 3 /nobreak >nul

echo.
echo Checking Cloudflare Tunnel...
powershell -NoProfile -Command "$svc = Get-Service -Name 'Cloudflared' -ErrorAction SilentlyContinue; if ($svc) { if ($svc.Status -ne 'Running') { Start-Service -Name 'Cloudflared' -ErrorAction SilentlyContinue }; Write-Host ('Cloudflared service status: ' + (Get-Service -Name 'Cloudflared').Status) } else { Write-Host 'Cloudflared service not found; start tunnel manually if needed.' }"

echo.
echo ==========================================
echo       UNITY CREDIT IS RUNNING
echo ==========================================
echo Frontend : http://localhost:8080
echo Backend  : http://127.0.0.1:4000/api/health
echo Website  : https://unitycredit.in/
echo ==========================================
echo.
pause
