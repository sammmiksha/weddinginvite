@echo off
setlocal
cd /d "%~dp0"

where npm >nul 2>nul
if errorlevel 1 (
  echo Node.js is not installed. Get it from https://nodejs.org and run this again.
  pause
  exit /b 1
)

where cloudflared >nul 2>nul
if errorlevel 1 (
  echo cloudflared is not installed. Get it from https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/ and run this again.
  pause
  exit /b 1
)

if not exist "node_modules\" (
  echo Installing dependencies...
  call npm install --no-audit --no-fund
  if errorlevel 1 (
    echo npm install failed.
    pause
    exit /b 1
  )
)

rem Vite dev server in its own window; strictPort keeps it on 5173 so the tunnel target matches.
echo Starting the wedding invite at http://localhost:5173/
start "Vite dev server" cmd /k npm run dev -- --port 5173 --strictPort --open

rem Public tunnel; the https://*.trycloudflare.com URL is printed below.
cloudflared tunnel --url http://localhost:5173
pause
