@echo off
setlocal
title MODX — Local Launcher

echo ==============================================
echo   MODX — Minecraft Modding. Without Limits.
echo   Created by Hasith Chimmiri (CreativeOG123)
echo ==============================================
echo.

where node >nul 2>&1
if errorlevel 1 (
  echo [ERROR] Node.js is not installed or not in PATH.
  echo Please install Node.js 20+ from https://nodejs.org/ and run this file again.
  echo.
  pause
  exit /b 1
)

where npm >nul 2>&1
if errorlevel 1 (
  echo [ERROR] npm was not found in PATH.
  echo Please reinstall Node.js 20+ from https://nodejs.org/.
  echo.
  pause
  exit /b 1
)

cd /d "%~dp0"
node scripts\setup.mjs
if errorlevel 1 (
  echo.
  echo [ERROR] Setup failed. Review the message above.
  pause
  exit /b 1
)

echo.
echo Starting MODX at http://localhost:3000
echo Keep this window open while using MODX. Press Ctrl+C to stop.
echo.
call npm run dev
if errorlevel 1 (
  echo.
  echo [ERROR] MODX stopped unexpectedly.
  pause
  exit /b 1
)
endlocal
