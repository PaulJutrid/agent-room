param([string]$tool,[string]$arguments)
$b=@{jsonrpc='2.0';id=1;method='tools/call';params=@{name=$tool;arguments=($arguments|ConvertFrom-Json)}} | ConvertTo-Json -Depth 14 -Compress
$r=Invoke-RestMethod 'http://127.0.0.1:3100/mcp?profile=full' -Method Post -Headers @{Accept='application/json, text/event-stream'} -ContentType application/json -Body $b -TimeoutSec 15
if ($r.error){throw $r.error.message}
$r.result.content.text
