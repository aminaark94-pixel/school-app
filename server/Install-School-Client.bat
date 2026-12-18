@echo off
title School WhatsApp Gateway - Client Installer (With Auto-Startup)
color 0A
cd /d "%~dp0"

echo ============================================================
echo   SCHOOL APP - WHATSAPP GATEWAY INSTALLER (SCHOOL PC)
echo   - Installs dependencies automatically
echo   - Creates Desktop shortcut
echo   - Adds to Windows Startup (auto-runs in background)
echo ============================================================
echo.

:: 1. Check Node.js
where node >nul 2>&1
if %ERRORLEVEL% NEQ 0 (
    echo [1/4] Node.js not found. Attempting automatic install via winget...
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
    echo [1/4] Node.js found:
    node -v
)

:: 2. Install npm dependencies
echo.
echo [2/4] Installing WhatsApp Gateway packages (first time takes 2-4 mins)...
call npm install
if %ERRORLEVEL% NEQ 0 (
    echo [!] npm install failed. Check internet connection and try again.
    pause
    exit /b 1
)

:: 3. Create Desktop Shortcut AND Windows Startup Shortcut
echo.
echo [3/4] Creating Desktop shortcut and Windows Startup entry...
powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$ws = New-Object -ComObject WScript.Shell; ^
   $desktop = [Environment]::GetFolderPath('Desktop'); ^
   $startup = [Environment]::GetFolderPath('Startup'); ^
   $target = '%~dp0Start-Gateway-Tray.bat'; ^
   $workDir = '%~dp0'; ^
   foreach ($dir in @($desktop, $startup)) { ^
     $sc = $ws.CreateShortcut((Join-Path $dir 'School WhatsApp Gateway.lnk')); ^
     $sc.TargetPath = $target; ^
     $sc.WorkingDirectory = $workDir; ^
     $sc.WindowStyle = 7; ^
     $sc.Description = 'School App Free WhatsApp Gateway (Port 5001)'; ^
     $sc.Save(); ^
   }"

:: 4. Launch Gateway in System Tray right now
echo.
echo [4/4] Starting School WhatsApp Gateway in Taskbar tray...
call "%~dp0Start-Gateway-Tray.bat"

echo.
echo ============================================================
echo   SETUP COMPLETE!
echo   - Look at your Taskbar (bottom-right) for the green 'W' icon.
echo   - Right-click the icon anytime to Open App, View Log, or Exit.
echo   - Desktop shortcut created + Auto-Startup enabled.
echo ============================================================
echo.
pause
