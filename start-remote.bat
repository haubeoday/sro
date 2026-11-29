@echo off
chcp 65001 >nul
title Con Duong To Lua 2D ARPG — Server & HTTPS Tunnel
cd /d "%~dp0"

echo ============================================================
echo   CON DUONG TO LUA 2D ARPG — KHOI CHAY CHOI TREN DIEN THOAI
echo ============================================================
echo.
echo [1/2] Dang khoi chay Vite Game Server (http://localhost:5173)...
start "SRO Vite Server" cmd /k "npm.cmd run dev"

timeout /t 3 /nobreak >nul

echo [2/2] Dang mo duong link HTTPS cong khai cho dien thoai khac mang...
echo.

where cloudflared >nul 2>nul
if %ERRORLEVEL%==0 (
  echo Su dung cloudflared he thong...
  cloudflared tunnel --url http://localhost:5173
  goto :end
)

if exist "%~dp0tools\cloudflared.exe" (
  echo Su dung tools\cloudflared.exe...
  "%~dp0tools\cloudflared.exe" tunnel --url http://localhost:5173
  goto :end
)

echo Khong tim thay cloudflared — dang chay du phong localtunnel...
npx.cmd --yes localtunnel --port 5173

:end
pause
