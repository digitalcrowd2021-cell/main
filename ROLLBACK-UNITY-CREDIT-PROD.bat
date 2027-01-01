@echo off
title UNITY CREDIT - CONTROLLED PRODUCTION ROLLBACK
color 0C
set "PROJECT=%~dp0"
if "%PROJECT:~-1%"=="\" set "PROJECT=%PROJECT:~0,-1%"
powershell -NoProfile -ExecutionPolicy Bypass -File "%PROJECT%\scripts\deploy\rollback-prod.ps1" -ProjectRoot "%PROJECT%" %*
set "RC=%ERRORLEVEL%"
echo.
echo Rollback finished with exit code %RC%.
pause
exit /b %RC%
