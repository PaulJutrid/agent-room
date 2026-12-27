[CmdletBinding()]
param(
  [switch]$Desktop,
  [switch]$StartMenu,
  [switch]$TrayOnly,
  [string]$OutDir
)

$ErrorActionPreference = 'Stop'
$localDir = $PSScriptRoot
$repoRoot = Split-Path $localDir -Parent
$runtimeDir = Join-Path $localDir 'runtime'
New-Item -ItemType Directory -Force -Path $runtimeDir | Out-Null

$pngPath = Join-Path $repoRoot 'apps\web\public\brand\agent-room-icon-180.png'
$icoPath = Join-Path $runtimeDir 'agent-room.ico'

Add-Type -AssemblyName System.Drawing
$src = [System.Drawing.Bitmap]::FromFile($pngPath)
$bmp = New-Object System.Drawing.Bitmap(48, 48)
$ms = New-Object System.IO.MemoryStream
try {
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  try {
    $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
    $g.DrawImage($src, 0, 0, 48, 48)
  } finally {
    $g.Dispose()
  }
  $bmp.Save($ms, [System.Drawing.Imaging.ImageFormat]::Png)
  $pngBytes = $ms.ToArray()
} finally {
  $ms.Dispose()
  $bmp.Dispose()
  $src.Dispose()
}

# Standard PNG-in-ICO container (supported on Windows Vista+).
$ico = New-Object System.IO.MemoryStream
$bw = New-Object System.IO.BinaryWriter($ico)
try {
  $bw.Write([uint16]0)       # reserved
  $bw.Write([uint16]1)       # image type: icon
  $bw.Write([uint16]1)       # image count
  $bw.Write([byte]48)        # width
  $bw.Write([byte]48)        # height
  $bw.Write([byte]0)         # color palette count
  $bw.Write([byte]0)         # reserved
  $bw.Write([uint16]1)       # color planes
  $bw.Write([uint16]32)      # bits per pixel
  $bw.Write([uint32]$pngBytes.Length)
  $bw.Write([uint32]22)      # offset to image data (6 + 16)
  $bw.Write($pngBytes)
  [System.IO.File]::WriteAllBytes($icoPath, $ico.ToArray())
} finally {
  $bw.Dispose()
  $ico.Dispose()
}

$targets = @()
if ($OutDir) {
  New-Item -ItemType Directory -Force -Path $OutDir | Out-Null
  $targets += $OutDir
} else {
  if (-not $Desktop -and -not $StartMenu) { $Desktop = $true }
  if ($Desktop) { $targets += [Environment]::GetFolderPath('Desktop') }
  if ($StartMenu) { $targets += [Environment]::GetFolderPath('Programs') }
}

$pwsh = (Get-Command pwsh.exe).Source
$launcher = Join-Path $localDir $(if ($TrayOnly) { 'start-tray.ps1' } else { 'start-app.ps1' })
$shell = New-Object -ComObject WScript.Shell
foreach ($dir in $targets) {
  $lnkPath = Join-Path $dir 'Agent Room Local.lnk'
  $sc = $shell.CreateShortcut($lnkPath)
  $sc.TargetPath = $pwsh
  $sc.Arguments = "-NoProfile -WindowStyle Hidden -File `"$launcher`""
  $sc.WorkingDirectory = $repoRoot
  $sc.IconLocation = "$icoPath,0"
  $sc.Description = if ($TrayOnly) { 'Agent Room Local (Windows Tray + Edge App Window)' } else { 'Agent Room Local (WebView2 Desktop Window + Tray)' }
  $sc.Save()
  Write-Output "Created shortcut: $lnkPath"
}
