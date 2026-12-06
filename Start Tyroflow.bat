@echo off
rem Windows: double-click this file to start Tyroflow.
cd /d "%~dp0app"
where node >nul 2>nul
if errorlevel 1 (
  echo Tyroflow needs Node ^(free^). Get it from https://nodejs.org , install it, then double-click this file again.
  start https://nodejs.org
  pause
  exit /b 1
)
node helper\start.mjs
pause
