@echo off
title UNITY CREDIT - CONTROLLED PRODUCTION UPDATE
color 0E
set "PROJECT=%~dp0"
if "%PROJECT:~-1%"=="\" set "PROJECT=%PROJECT:~0,-1%"
powershell -NoProfile -ExecutionPolicy Bypass -File "%PROJECT%\scripts\deploy\update-prod.ps1" -ProjectRoot "%PROJECT%" %*
set "RC=%ERRORLEVEL%"
echo.
echo Update finished with exit code %RC%.
pause
exit /b %RC%
