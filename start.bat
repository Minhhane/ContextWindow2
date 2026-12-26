@echo off
chcp 65001 >nul
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo [LOI] Khong tim thay Node.js. Vui long cai Node.js LTS truoc.
  pause
  exit /b 1
)

if not exist "node_modules" (
  echo [1/3] Dang cai dat thu vien...
  call npm install
  if errorlevel 1 (
    pause
    exit /b 1
  )
)

if not exist "web\dist\index.html" (
  echo [2/3] Dang build giao dien frontend...
  call npm run build:web
  if errorlevel 1 (
    pause
    exit /b 1
  )
)

if not exist "dist\server\index.js" (
  echo [3/3] Dang build backend...
  call npm run build:server
  if errorlevel 1 (
    pause
    exit /b 1
  )
)

echo Khoi dong Personal Dashboard tai http://localhost:4173 ...
start "" cmd /c "timeout /t 2 /nobreak >nul & start http://localhost:4173"
call npm start
