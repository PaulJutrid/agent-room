[CmdletBinding()]
param(
  [switch]$NoAutoStart,
  [switch]$SelfTest
)

$ErrorActionPreference = 'Stop'
$baseUrl = 'http://127.0.0.1:3100'
$mcpUrl = "$baseUrl/mcp?profile=full"
$localDir = $PSScriptRoot
$repoRoot = Split-Path $localDir -Parent
$iconPng = Join-Path $repoRoot 'apps\web\public\brand\agent-room-icon-180.png'

Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
Add-Type -Namespace AgentRoomTray -Name Native -MemberDefinition @'
  [System.Runtime.InteropServices.DllImport("user32.dll", CharSet=System.Runtime.InteropServices.CharSet.Auto)]
  public static extern bool DestroyIcon(System.IntPtr handle);
'@

$createdNew = $false
$mutex = [System.Threading.Mutex]::new($true, 'Local\AgentRoomLocalTray', [ref]$createdNew)
if (-not $createdNew) {
  $mutex.Dispose()
  if (-not $SelfTest) {
    Write-Output 'Agent Room tray is already running.'
  }
  return
}

function New-TrayIcon {
  if (Test-Path $iconPng) {
    $src = $null
    $bmp = $null
    $hIcon = [IntPtr]::Zero
    try {
      $src = [System.Drawing.Bitmap]::FromFile($iconPng)
      $bmp = New-Object System.Drawing.Bitmap(32, 32)
      $g = [System.Drawing.Graphics]::FromImage($bmp)
      try {
        $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
        $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
        $g.DrawImage($src, 0, 0, 32, 32)
      } finally {
        $g.Dispose()
      }
      $hIcon = $bmp.GetHicon()
      $temp = [System.Drawing.Icon]::FromHandle($hIcon)
      return [System.Drawing.Icon]$temp.Clone()
    } catch {
      return [System.Drawing.SystemIcons]::Application
    } finally {
      if ($hIcon -ne [IntPtr]::Zero) { [void][AgentRoomTray.Native]::DestroyIcon($hIcon) }
      if ($bmp) { $bmp.Dispose() }
      if ($src) { $src.Dispose() }
    }
  }
  return [System.Drawing.SystemIcons]::Application
}

function Find-EdgeExe {
  $cmd = Get-Command msedge.exe -ErrorAction SilentlyContinue
  if ($cmd) { return $cmd.Source }
  foreach ($candidate in @(
    (Join-Path ${env:ProgramFiles(x86)} 'Microsoft\Edge\Application\msedge.exe'),
    (Join-Path $env:ProgramFiles 'Microsoft\Edge\Application\msedge.exe')
  )) {
    if ($candidate -and (Test-Path $candidate)) { return $candidate }
  }
  return $null
}

function Open-AppWindow([string]$targetUrl) {
  $edge = Find-EdgeExe
  if ($edge) {
    Start-Process -FilePath $edge -ArgumentList "--app=$targetUrl" | Out-Null
    return
  }
  Start-Process $targetUrl | Out-Null
}

function Test-RoomHealth {
  try {
    $res = Invoke-RestMethod "$baseUrl/health" -TimeoutSec 1
    return ($res.redis -eq 'PONG')
  } catch {
    return $false
  }
}

$tray = New-Object System.Windows.Forms.NotifyIcon
$tray.Icon = New-TrayIcon
$tray.Text = 'Agent Room Local'
$tray.Visible = (-not $SelfTest)

$menu = New-Object System.Windows.Forms.ContextMenuStrip

$statusItem = New-Object System.Windows.Forms.ToolStripMenuItem('状态：检测中...')
$statusItem.Enabled = $false
[void]$menu.Items.Add($statusItem)
[void]$menu.Items.Add((New-Object System.Windows.Forms.ToolStripSeparator))

$openAppItem = New-Object System.Windows.Forms.ToolStripMenuItem('打开 Agent Room（独立窗口）')
$openAppItem.Font = New-Object System.Drawing.Font($openAppItem.Font, [System.Drawing.FontStyle]::Bold)
$openNewItem = New-Object System.Windows.Forms.ToolStripMenuItem('新建房间（独立窗口）')
$openBrowserItem = New-Object System.Windows.Forms.ToolStripMenuItem('在默认浏览器中打开')
$copyMcpItem = New-Object System.Windows.Forms.ToolStripMenuItem('复制 MCP 地址')
[void]$menu.Items.Add($openAppItem)
[void]$menu.Items.Add($openNewItem)
[void]$menu.Items.Add($openBrowserItem)
[void]$menu.Items.Add($copyMcpItem)
[void]$menu.Items.Add((New-Object System.Windows.Forms.ToolStripSeparator))

$startItem = New-Object System.Windows.Forms.ToolStripMenuItem('启动服务')
$restartItem = New-Object System.Windows.Forms.ToolStripMenuItem('重启服务')
$stopItem = New-Object System.Windows.Forms.ToolStripMenuItem('停止服务')
$logsItem = New-Object System.Windows.Forms.ToolStripMenuItem('查看日志目录')
[void]$menu.Items.Add($startItem)
[void]$menu.Items.Add($restartItem)
[void]$menu.Items.Add($stopItem)
[void]$menu.Items.Add($logsItem)
[void]$menu.Items.Add((New-Object System.Windows.Forms.ToolStripSeparator))

$exitOnlyItem = New-Object System.Windows.Forms.ToolStripMenuItem('仅退出托盘（保持服务运行）')
$stopExitItem = New-Object System.Windows.Forms.ToolStripMenuItem('停止服务并退出')
[void]$menu.Items.Add($exitOnlyItem)
[void]$menu.Items.Add($stopExitItem)

$tray.ContextMenuStrip = $menu

function Update-TrayStatus {
  $healthy = Test-RoomHealth
  if ($healthy) {
    $statusItem.Text = '状态：运行中 (127.0.0.1:3100)'
    $tray.Text = 'Agent Room Local - 运行中'
    $startItem.Enabled = $false
    $restartItem.Enabled = $true
    $stopItem.Enabled = $true
  } else {
    $statusItem.Text = '状态：已停止'
    $tray.Text = 'Agent Room Local - 已停止'
    $startItem.Enabled = $true
    $restartItem.Enabled = $false
    $stopItem.Enabled = $false
  }
  return $healthy
}

function Show-TrayTip([string]$title, [string]$message, [System.Windows.Forms.ToolTipIcon]$icon = [System.Windows.Forms.ToolTipIcon]::Info) {
  if ($SelfTest) { return }
  $tray.BalloonTipTitle = $title
  $tray.BalloonTipText = $message
  $tray.BalloonTipIcon = $icon
  $tray.ShowBalloonTip(2500)
}

function Invoke-ServerScript([string]$scriptName, [string]$label) {
  $scriptPath = Join-Path $localDir $scriptName
  $pwsh = (Get-Command pwsh.exe).Source
  $proc = Start-Process -FilePath $pwsh -ArgumentList @('-NoProfile', '-File', $scriptPath) -WorkingDirectory $repoRoot -WindowStyle Hidden -PassThru
  $finished = $proc.WaitForExit(15000)
  $ok = $finished -and ($proc.ExitCode -eq 0)
  $null = Update-TrayStatus
  if ($ok) {
    Show-TrayTip 'Agent Room Local' "$label已完成。"
  } else {
    Show-TrayTip 'Agent Room Local' "$label未完成或出错，请查看 local 日志。" ([System.Windows.Forms.ToolTipIcon]::Warning)
  }
  return $ok
}

$openAppItem.Add_Click({
  if (-not (Test-RoomHealth)) { $null = Invoke-ServerScript 'start.ps1' '启动服务' }
  Open-AppWindow "$baseUrl/"
})
$openNewItem.Add_Click({
  if (-not (Test-RoomHealth)) { $null = Invoke-ServerScript 'start.ps1' '启动服务' }
  Open-AppWindow "$baseUrl/new"
})
$openBrowserItem.Add_Click({
  Start-Process "$baseUrl/" | Out-Null
})
$copyMcpItem.Add_Click({
  [System.Windows.Forms.Clipboard]::SetText($mcpUrl)
  Show-TrayTip 'Agent Room Local' "已复制 MCP 地址：$mcpUrl"
})
$startItem.Add_Click({ $null = Invoke-ServerScript 'start.ps1' '启动服务' })
$restartItem.Add_Click({ $null = Invoke-ServerScript 'restart.ps1' '重启服务' })
$stopItem.Add_Click({ $null = Invoke-ServerScript 'stop.ps1' '停止服务' })
$logsItem.Add_Click({ Start-Process explorer.exe $localDir | Out-Null })
$tray.Add_DoubleClick({
  if (-not (Test-RoomHealth)) { $null = Invoke-ServerScript 'start.ps1' '启动服务' }
  Open-AppWindow "$baseUrl/"
})

$timer = New-Object System.Windows.Forms.Timer
$timer.Interval = 5000
$timer.Add_Tick({ $null = Update-TrayStatus })

function Close-Tray {
  $timer.Stop()
  $tray.Visible = $false
  $tray.Dispose()
  $menu.Dispose()
  $timer.Dispose()
  [System.Windows.Forms.Application]::Exit()
}

$exitOnlyItem.Add_Click({ Close-Tray })
$stopExitItem.Add_Click({
  $null = Invoke-ServerScript 'stop.ps1' '停止服务'
  Close-Tray
})

try {
  $isHealthy = Update-TrayStatus
  if ($SelfTest) {
    $edgeFound = [bool](Find-EdgeExe)
    Write-Output "SELF_TEST_OK healthy=$isHealthy edge=$edgeFound items=$($menu.Items.Count) status=$($statusItem.Text)"
    return
  }

  if (-not $NoAutoStart -and -not $isHealthy) {
    $null = Invoke-ServerScript 'start.ps1' '启动服务'
  }
  $timer.Start()
  [System.Windows.Forms.Application]::Run()
} finally {
  $timer.Stop()
  $tray.Visible = $false
  $tray.Dispose()
  $menu.Dispose()
  $timer.Dispose()
  $mutex.ReleaseMutex()
  $mutex.Dispose()
}
