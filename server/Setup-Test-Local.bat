@echo off
title School WhatsApp Gateway - Local Test Setup (NO Startup)
color 0B
cd /d "%~dp0"

echo ============================================================
echo   SCHOOL APP - LOCAL TEST SETUP (FOR YOUR PC)
echo   - Installs dependencies automatically
echo   - Creates Desktop shortcut ONLY
echo   - Does NOT add to Windows Startup (no background bloat)
echo ============================================================
echo.

:: 1. Check Node.js
where node >nul 2>&1
if %ERRORLEVEL% NEQ 0 (
    echo [1/3] Node.js not found. Attempting automatic install via winget...
    winget install -e --id OpenJS.NodeJS.LTS --accept-package-agreements --accept-source-agreements
    if %ERRORLEVEL% NEQ 0 (
        echo.
        echo [!] Could not auto-install Node.js.
        echo     Please install Node.js LTS from https://nodejs.org and re-run this file.
        start "" "https://nodejs.org/en/download"
        pause
        exit /b 1
    )
    set "PATH=%ProgramFiles%\nodejs;%PATH%"
) else (
    echo [1/3] Node.js found:
    node -v
)

:: 2. Install npm dependencies
echo.
echo [2/3] Installing WhatsApp Gateway packages...
call npm install
if %ERRORLEVEL% NEQ 0 (
    echo [!] npm install failed. Check internet connection and try again.
    pause
    exit /b 1
)

:: 3. Create Desktop Shortcut ONLY (No Startup)
echo.
echo [3/3] Creating Desktop shortcut (skipping Windows Startup)...
powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$ws = New-Object -ComObject WScript.Shell; ^
   $desktop = [Environment]::GetFolderPath('Desktop'); ^
   $sc = $ws.CreateShortcut((Join-Path $desktop 'School WhatsApp Gateway.lnk')); ^
   $sc.TargetPath = '%~dp0Start-Gateway-Tray.bat'; ^
   $sc.WorkingDirectory = '%~dp0'; ^
   $sc.WindowStyle = 7; ^
   $sc.Description = 'School App Free WhatsApp Gateway (Port 5001)'; ^
   $sc.Save()"

:: Launch Gateway in System Tray for immediate testing
call "%~dp0Start-Gateway-Tray.bat"

echo.
echo ============================================================
echo   TEST SETUP COMPLETE!
echo   - Desktop shortcut created (NO Windows Startup entry added).
echo   - Green 'W' icon is now running in your Taskbar tray.
echo   - Right-click the 'W' icon -> Exit Gateway when done testing.
echo ============================================================
echo.
pause
