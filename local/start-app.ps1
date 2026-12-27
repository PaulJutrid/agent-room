[CmdletBinding()]
param([switch]$NoAutoStart)

$ErrorActionPreference = 'Stop'
$appScript = Join-Path $PSScriptRoot 'app.ps1'
$pwsh = (Get-Command pwsh.exe).Source
$argsList = @('-NoProfile', '-STA', '-WindowStyle', 'Hidden', '-File', $appScript)
if ($NoAutoStart) { $argsList += '-NoAutoStart' }
Start-Process -FilePath $pwsh -ArgumentList $argsList -WorkingDirectory (Split-Path $PSScriptRoot -Parent) -WindowStyle Hidden | Out-Null
Write-Output 'Agent Room Local desktop app launched.'
