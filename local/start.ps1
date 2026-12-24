$ErrorActionPreference = 'Stop'
try {
  $health = Invoke-RestMethod http://127.0.0.1:3100/health -TimeoutSec 2
  if ($health.redis -eq 'PONG') { Write-Output 'Already running at http://127.0.0.1:3100'; return }
} catch { }
$p=Start-Process node.exe -ArgumentList 'server.mjs' -WorkingDirectory $PSScriptRoot -WindowStyle Hidden -RedirectStandardOutput "$PSScriptRoot/out.log" -RedirectStandardError "$PSScriptRoot/error.log" -PassThru
$p.Id | Set-Content "$PSScriptRoot/data/node.pid"
Start-Sleep 2
Get-Content "$PSScriptRoot/error.log","$PSScriptRoot/out.log" -Tail 6
Invoke-RestMethod http://127.0.0.1:3100/health -TimeoutSec 3
