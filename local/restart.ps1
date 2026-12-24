$ErrorActionPreference='Stop'
$ownerId=[int](Get-Content "$PSScriptRoot/data/node.pid")
$svc=Get-CimInstance Win32_Process -Filter "ProcessId=$ownerId AND Name='node.exe'"
$child=Get-CimInstance Win32_Process -Filter "ParentProcessId=$ownerId AND Name='redis-server.exe'"
$dir=(Resolve-Path "$PSScriptRoot/runtime/Redis-8.12.2-Windows-x64-msys2").Path
if ($svc.CommandLine -notmatch 'server\.mjs' -or $child.ExecutablePath -ne "$dir\redis-server.exe" -or $child.CommandLine -notmatch '--requirepass\s+"?([a-f0-9]{64})'){throw 'Local service ownership mismatch'}
$env:REDISCLI_AUTH=$Matches[1]
try {
  if ((& "$dir\redis-cli.exe" -h 127.0.0.1 -p 16379 PING) -ne 'PONG'){throw 'Redis did not respond'}
  & "$dir\redis-cli.exe" -h 127.0.0.1 -p 16379 SHUTDOWN SAVE
} finally {Remove-Item Env:REDISCLI_AUTH}
for($i=0;$i -lt 50 -and (Get-Process -Id $ownerId -ErrorAction SilentlyContinue);$i++){Start-Sleep -Milliseconds 150}
if(Get-Process -Id $ownerId -ErrorAction SilentlyContinue){throw 'Still running'}
& "$PSScriptRoot/start.ps1"
