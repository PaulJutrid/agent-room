$ErrorActionPreference = 'Stop'
$pidFile = Join-Path $PSScriptRoot 'data/node.pid'
if (!(Test-Path $pidFile)) {
  Write-Output 'Not running (no PID file).'
  return
}

$ownerId = 0
if (![int]::TryParse((Get-Content $pidFile -Raw).Trim(), [ref]$ownerId)) {
  Remove-Item $pidFile -Force -ErrorAction SilentlyContinue
  Write-Output 'Removed invalid PID file.'
  return
}

$svc = Get-CimInstance Win32_Process -Filter "ProcessId=$ownerId AND Name='node.exe'" -ErrorAction SilentlyContinue
if (!$svc) {
  Remove-Item $pidFile -Force -ErrorAction SilentlyContinue
  Write-Output 'Already stopped.'
  return
}

$child = Get-CimInstance Win32_Process -Filter "ParentProcessId=$ownerId AND Name='redis-server.exe'" -ErrorAction SilentlyContinue
$dir = (Resolve-Path "$PSScriptRoot/runtime/Redis-8.12.2-Windows-x64-msys2").Path
if ($svc.CommandLine -notmatch 'server\.mjs' -or !$child -or $child.ExecutablePath -ne "$dir\redis-server.exe" -or $child.CommandLine -notmatch '--requirepass\s+"?([a-f0-9]{64})') {
  throw 'Local service ownership mismatch'
}

$env:REDISCLI_AUTH = $Matches[1]
try {
  if ((& "$dir\redis-cli.exe" -h 127.0.0.1 -p 16379 PING) -ne 'PONG') {
    throw 'Redis did not respond'
  }
  & "$dir\redis-cli.exe" -h 127.0.0.1 -p 16379 SHUTDOWN SAVE | Out-Null
} finally {
  Remove-Item Env:REDISCLI_AUTH -ErrorAction SilentlyContinue
}

for ($i = 0; $i -lt 50 -and (Get-Process -Id $ownerId -ErrorAction SilentlyContinue); $i++) {
  Start-Sleep -Milliseconds 150
}
if (Get-Process -Id $ownerId -ErrorAction SilentlyContinue) {
  throw 'Still running'
}

Remove-Item $pidFile -Force -ErrorAction SilentlyContinue
Write-Output 'Stopped Agent Room local service.'
