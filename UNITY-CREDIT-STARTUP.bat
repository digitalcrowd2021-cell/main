@echo off
title UNITY CREDIT - PRODUCTION SERVER STARTUP
color 0A

set "PROJECT=%~dp0"
if "%PROJECT:~-1%"=="\" set "PROJECT=%PROJECT:~0,-1%"
set "SERVER=%PROJECT%\server"

echo ==========================================
echo       UNITY CREDIT PRODUCTION STARTUP
echo ==========================================
echo.

echo [1/3] Starting Backend API on port 4000...
start "UNITY CREDIT - BACKEND" cmd /k "cd /d "%SERVER%" && set NODE_ENV=production && node src/index.js"

timeout /t 3 /nobreak >nul

echo [2/3] Starting Production Frontend on port 8080...
start "UNITY CREDIT - FRONTEND (PROD)" cmd /k "cd /d "%PROJECT%" && set NODE_ENV=production && set HOST=0.0.0.0 && set PORT=8080 && set NITRO_HOST=0.0.0.0 && set NITRO_PORT=8080 && node .output/server/index.mjs"

timeout /t 3 /nobreak >nul

echo [3/3] Starting Cloudflare Tunnel...
start "UNITY CREDIT - CLOUDFLARE" cmd /k "cloudflared tunnel run credit-coop"

echo.
echo ==========================================
echo   UNITY CREDIT PRODUCTION IS RUNNING
echo ==========================================
echo.
echo Frontend : http://localhost:8080
echo Backend  : http://localhost:4000
echo Website  : https://www.unitycredit.in
echo API      : https://api.unitycredit.in
echo.
echo Note: Run "npm run build" before restarting if you edit frontend code.
echo ==========================================

pause
