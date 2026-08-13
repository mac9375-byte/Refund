@echo off
setlocal
cd /d "%~dp0"

where npm >nul 2>nul
if errorlevel 1 (
  echo.
  echo Node.js와 npm을 찾을 수 없습니다.
  echo https://nodejs.org 에서 Node.js LTS를 설치한 후 다시 실행해 주세요.
  echo.
  pause
  exit /b 1
)

if not exist "node_modules" (
  echo 필요한 라이브러리를 설치하고 있습니다. 처음 한 번만 진행됩니다.
  call npm install
  if errorlevel 1 (
    echo.
    echo 라이브러리 설치에 실패했습니다.
    pause
    exit /b 1
  )
)

start "" "http://localhost:5173"
echo 대출 상환 플래너를 실행합니다...
echo 브라우저가 자동으로 열리지 않으면 http://localhost:5173 을 여세요.
echo 종료하려면 이 창에서 Ctrl+C를 누르세요.
echo.
call npm run dev -- --host 127.0.0.1

endlocal
