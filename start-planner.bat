@echo off
setlocal
cd /d "%~dp0"

where npm >nul 2>nul
if errorlevel 1 (
  echo Node.js and npm were not found.
  echo Install Node.js LTS from https://nodejs.org and run this file again.
  pause
  exit /b 1
)

if not exist "node_modules" (
  echo Installing required packages. This only runs the first time.
  call npm install
  if errorlevel 1 (
    echo Package installation failed.
    pause
    exit /b 1
  )
)

start "" "http://localhost:5173"
echo Starting Loan Repayment Planner...
echo If the browser does not open, visit http://localhost:5173
echo Press Ctrl+C in this window to stop the server.
echo.
call npm run dev -- --host 127.0.0.1

endlocal
