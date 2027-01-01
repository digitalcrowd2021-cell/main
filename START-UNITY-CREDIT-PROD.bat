@echo off
title UNITY CREDIT - PRODUCTION SERVER STARTUP
color 0A
set "PROJECT=%~dp0"
if "%PROJECT:~-1%"=="\" set "PROJECT=%PROJECT:~0,-1%"
powershell -NoProfile -ExecutionPolicy Bypass -File "%PROJECT%\scripts\deploy\start-prod.ps1" -ProjectRoot "%PROJECT%"
set "RC=%ERRORLEVEL%"
if not "%RC%"=="0" (
  echo Startup failed with exit code %RC%.
  pause
)
exit /b %RC%
