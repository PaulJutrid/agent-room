[CmdletBinding()]
param([switch]$NoAutoStart)

$ErrorActionPreference = 'Stop'
$trayScript = Join-Path $PSScriptRoot 'tray.ps1'
$pwsh = (Get-Command pwsh.exe).Source
$argsList = @('-NoProfile', '-STA', '-WindowStyle', 'Hidden', '-File', $trayScript)
if ($NoAutoStart) { $argsList += '-NoAutoStart' }
Start-Process -FilePath $pwsh -ArgumentList $argsList -WorkingDirectory (Split-Path $PSScriptRoot -Parent) -WindowStyle Hidden | Out-Null
Write-Output 'Agent Room Local tray launched.'
