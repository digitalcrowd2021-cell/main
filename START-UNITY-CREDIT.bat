
@echo off
title UNITY CREDIT - PRODUCTION SERVER
color 0A

set "PROJECT=C:\Users\UNITY SERVER PC\Desktop\UNITY SERVER DATA\Cooperative Harmony (2)"
set "SERVER=%PROJECT%\server"

echo ==========================================
echo       UNITY CREDIT PRODUCTION SERVER
echo ==========================================
echo.

echo [1/3] Building frontend for production...
cd /d "%PROJECT%"
call npm run build

if errorlevel 1 (
    echo ERROR: Frontend build failed!
    pause
    exit /b 1
)

echo.
echo [2/3] Starting Backend API on port 4000...
start "UNITY CREDIT - BACKEND" cmd /k "cd /d "%SERVER%" && node src/index.js"

timeout /t 3 /nobreak >nul

echo.
echo [3/3] Starting Frontend Production Server on port 8080...
start "UNITY CREDIT - FRONTEND" cmd /k "cd /d "%PROJECT%" && set PORT=8080 && npm run start:prod"

timeout /t 3 /nobreak >nul

echo.
echo Starting Cloudflare Tunnel...
start "UNITY CREDIT - CLOUDFLARE" cmd /k "cloudflared tunnel run credit-coop"

echo.
echo ==========================================
echo       UNITY CREDIT IS STARTING
echo ==========================================
echo.
echo Frontend : http://localhost:8080
echo Backend  : http://localhost:4000
echo Website  : https://www.unitycredit.in
echo API      : https://api.unitycredit.in
echo.
echo Production Mode Enabled
echo ==========================================

pause
