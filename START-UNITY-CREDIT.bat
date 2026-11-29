@echo off
title UNITY CREDIT - SERVER STARTUP
color 0A

set "PROJECT=C:\Users\UNITY SERVER PC\Desktop\UNITY SERVER DATA\Cooperative Harmony (2)"
set "SERVER=%PROJECT%\server"

echo ==========================================
echo       UNITY CREDIT SERVER STARTUP
echo ==========================================
echo.

echo [1/3] Starting Backend API on port 4000...
start "UNITY CREDIT - BACKEND" cmd /k "cd /d "%SERVER%" && node src/index.js"

timeout /t 3 /nobreak >nul

echo [2/3] Building and Starting Production Frontend on port 8080...
start "UNITY CREDIT - FRONTEND (PROD)" cmd /k "cd /d "%PROJECT%" && npm run build && set HOST=0.0.0.0 && set PORT=8080 && set NITRO_HOST=0.0.0.0 && set NITRO_PORT=8080 && node .output/server/index.mjs"

timeout /t 5 /nobreak >nul

echo [3/3] Starting Cloudflare Tunnel...
start "UNITY CREDIT - CLOUDFLARE" cmd /k "cloudflared tunnel run credit-coop"

echo.
echo ==========================================
echo       UNITY CREDIT IS STARTING
echo ==========================================
echo.
echo Frontend: http://localhost:8080
echo Backend : http://localhost:4000
echo Website : https://www.unitycredit.in
echo API     : https://api.unitycredit.in
echo.
echo Keep all 3 windows running.
echo ==========================================

pause