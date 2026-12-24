# Windows x64, PowerShell 7, Node.js 24. Run from a fresh checkout.
[CmdletBinding()]
param([string]$RedisZip)
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot
$runtime = Join-Path $PSScriptRoot 'runtime'
$release = 'Redis-8.12.2-Windows-x64-msys2'
$sha = '885BBE7C561448D65B7330A74B173A215A9003EF6299EAF765D6E0F9F775C16A'
if (-not $IsWindows -or [System.Runtime.InteropServices.RuntimeInformation]::OSArchitecture -ne 'X64') {
  throw 'The bundled launch scripts target Windows x64.'
}
if ([int](& node.exe -p "process.versions.node.split('.')[0]") -lt 24) { throw 'Use Node.js 24 or newer.' }
New-Item -ItemType Directory -Force -Path $runtime,"$PSScriptRoot/data" | Out-Null
if (-not (Test-Path "$runtime/$release/redis-server.exe")) {
  if (!$RedisZip) {
    $RedisZip = "$runtime/redis.zip"
    if (!(Test-Path $RedisZip)) {
      Invoke-WebRequest "https://github.com/redis-windows/redis-windows/releases/download/8.12.2/$release.zip" -OutFile $RedisZip
    }
  }
  if ((Get-FileHash -Algorithm SHA256 -LiteralPath $RedisZip).Hash -ne $sha) {throw 'Redis ZIP digest mismatch.'}
  Expand-Archive -LiteralPath $RedisZip -DestinationPath $runtime
}
foreach ($name in 'redis-server.exe','redis-cli.exe') {
  if (!(Test-Path "$runtime/$release/$name")) {throw "Missing $name"}
}
Push-Location $root
try {
  npm.cmd ci --ignore-scripts --no-audit --no-fund
  if ($LASTEXITCODE) {throw 'Root dependencies failed'}
  npm.cmd ci --prefix local --ignore-scripts --no-audit --no-fund
  if ($LASTEXITCODE) {throw 'Local dependencies failed'}
  & "$PSScriptRoot/build.ps1"
} finally { Pop-Location }
