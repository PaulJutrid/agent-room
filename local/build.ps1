$ErrorActionPreference = 'Stop'
Set-Location "$PSScriptRoot/.."
$env:VITE_UPSTASH_REDIS_REST_URL='/store'
$env:VITE_UPSTASH_REDIS_REST_TOKEN='local-only'
npm.cmd run build:ordered
if ($LASTEXITCODE) { throw 'Web build failed' }
& .\node_modules\.bin\esbuild.cmd local/entry.ts --bundle --platform=node --format=esm --packages=external --outfile=local/mcp.mjs
if ($LASTEXITCODE) { throw 'MCP build failed' }
