Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing

$ServerDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$LogFile = Join-Path $ServerDir "gateway.log"
$GuideFile = Join-Path $ServerDir "School-WhatsApp-Gateway-Guide.html"
$AppUrl = "https://school-app-nine-beta.vercel.app"

# Prevent duplicate tray instances
$createdNew = $false
$mutex = New-Object System.Threading.Mutex($true, "Global\SchoolAppWhatsAppGatewayTray", [ref]$createdNew)
if (-not $createdNew) {
    [System.Windows.Forms.MessageBox]::Show(
        "School WhatsApp Gateway is already running in your Taskbar tray (bottom-right).",
        "School WhatsApp Gateway",
        [System.Windows.Forms.MessageBoxButtons]::OK,
        [System.Windows.Forms.MessageBoxIcon]::Information
    ) | Out-Null
    exit 0
}

$script:nodeProcess = $null

function Start-GatewayProcess {
    if ($script:nodeProcess -and -not $script:nodeProcess.HasExited) {
        return
    }
    $psi = New-Object System.Diagnostics.ProcessStartInfo
    $psi.FileName = "cmd.exe"
    $psi.Arguments = "/c node `"$ServerDir\server.js`" >> `"$LogFile`" 2>&1"
    $psi.WorkingDirectory = $ServerDir
    $psi.WindowStyle = [System.Diagnostics.ProcessWindowStyle]::Hidden
    $psi.CreateNoWindow = $true
    $psi.UseShellExecute = $false
    $script:nodeProcess = [System.Diagnostics.Process]::Start($psi)
}

function Stop-GatewayProcess {
    try {
        if ($script:nodeProcess -and -not $script:nodeProcess.HasExited) {
            # Kill cmd.exe and its child node.exe tree
            & taskkill /PID $script:nodeProcess.Id /T /F 2>$null | Out-Null
        }
        # Fallback: stop any orphaned node running server.js in this folder
        Get-CimInstance Win32_Process -Filter "Name = 'node.exe'" -ErrorAction SilentlyContinue |
            Where-Object { $_.CommandLine -like "*server.js*" } |
            ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
    } catch {}
}

Start-GatewayProcess

# Create clean green circular icon dynamically (no external .ico file needed)
$bitmap = New-Object System.Drawing.Bitmap 32, 32
$graphics = [System.Drawing.Graphics]::FromImage($bitmap)
$graphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
$brushBg = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(22, 163, 74))
$graphics.FillEllipse($brushBg, 1, 1, 30, 30)
$penWhite = New-Object System.Drawing.Pen ([System.Drawing.Color]::White), 2.5
$graphics.DrawEllipse($penWhite, 7, 7, 18, 18)
$font = New-Object System.Drawing.Font("Segoe UI", 10, [System.Drawing.FontStyle]::Bold)
$brushWhite = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::White)
$graphics.DrawString("W", $font, $brushWhite, 7, 7)
$iconHandle = $bitmap.GetHicon()
$trayIconImage = [System.Drawing.Icon]::FromHandle($iconHandle)

$notifyIcon = New-Object System.Windows.Forms.NotifyIcon
$notifyIcon.Icon = $trayIconImage
$notifyIcon.Text = "School WhatsApp Gateway (Port 5001)"
$notifyIcon.Visible = $true

$contextMenu = New-Object System.Windows.Forms.ContextMenuStrip

$statusItem = New-Object System.Windows.Forms.ToolStripMenuItem("Status: Running (Port 5001)")
$statusItem.Enabled = $false
$contextMenu.Items.Add($statusItem) | Out-Null
$contextMenu.Items.Add((New-Object System.Windows.Forms.ToolStripSeparator)) | Out-Null

$openAppItem = New-Object System.Windows.Forms.ToolStripMenuItem("Open School App (Vercel)")
$openAppItem.Add_Click({ Start-Process $AppUrl })
$contextMenu.Items.Add($openAppItem) | Out-Null

$openGuideItem = New-Object System.Windows.Forms.ToolStripMenuItem("Open Interactive Guide")
$openGuideItem.Add_Click({
    if (Test-Path $GuideFile) { Start-Process $GuideFile }
    else { Start-Process "http://localhost:5001" }
})
$contextMenu.Items.Add($openGuideItem) | Out-Null

$openLogItem = New-Object System.Windows.Forms.ToolStripMenuItem("View Gateway Log")
$openLogItem.Add_Click({
    if (Test-Path $LogFile) { Start-Process "notepad.exe" $LogFile }
})
$contextMenu.Items.Add($openLogItem) | Out-Null

$restartItem = New-Object System.Windows.Forms.ToolStripMenuItem("Restart Gateway")
$restartItem.Add_Click({
    Stop-GatewayProcess
    Start-Sleep -Milliseconds 700
    Start-GatewayProcess
    $notifyIcon.ShowBalloonTip(2500, "School WhatsApp Gateway", "Gateway restarted on Port 5001.", [System.Windows.Forms.ToolTipIcon]::Info)
})
$contextMenu.Items.Add($restartItem) | Out-Null

$contextMenu.Items.Add((New-Object System.Windows.Forms.ToolStripSeparator)) | Out-Null

$exitItem = New-Object System.Windows.Forms.ToolStripMenuItem("Exit Gateway")
$exitItem.Add_Click({
    Stop-GatewayProcess
    $notifyIcon.Visible = $false
    $notifyIcon.Dispose()
    [System.Windows.Forms.Application]::Exit()
})
$contextMenu.Items.Add($exitItem) | Out-Null

$notifyIcon.ContextMenuStrip = $contextMenu
$notifyIcon.ShowBalloonTip(3000, "School WhatsApp Gateway", "Running in background (Port 5001). Right-click icon to manage or exit.", [System.Windows.Forms.ToolTipIcon]::Info)

# Keep message loop alive
[System.Windows.Forms.Application]::Run()

$mutex.ReleaseMutex()
$mutex.Dispose()
