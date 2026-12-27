[CmdletBinding()]
param(
  [switch]$NoAutoStart,
  [switch]$SelfTest,
  [string]$Screenshot
)

$ErrorActionPreference = 'Stop'
$localDir = $PSScriptRoot
$repoRoot = Split-Path $localDir -Parent
$wv2Dir = Join-Path $localDir 'runtime\webview2'
$coreDll = Join-Path $wv2Dir 'Microsoft.Web.WebView2.Core.dll'
$winformsDll = Join-Path $wv2Dir 'Microsoft.Web.WebView2.WinForms.dll'
$loaderDll = Join-Path $wv2Dir 'WebView2Loader.dll'

if (-not ((Test-Path $coreDll) -and (Test-Path $winformsDll) -and (Test-Path $loaderDll))) {
  & (Join-Path $localDir 'setup-webview2.ps1')
}

$env:PATH = "$wv2Dir;$env:PATH"

Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
Add-Type -AssemblyName System.Net.Http
[void][System.Reflection.Assembly]::LoadFrom($coreDll)
[void][System.Reflection.Assembly]::LoadFrom($winformsDll)

if (-not ('AgentRoomDesktop.AppRunner' -as [type])) {
  $winDir = Split-Path ([System.Windows.Forms.Form].Assembly.Location)
  $refs = @(
    (Get-ChildItem (Join-Path $PSHOME 'ref\*.dll') -ErrorAction SilentlyContinue | ForEach-Object FullName)
    (Get-ChildItem (Join-Path $winDir 'System.Private.Windows.*.dll') -ErrorAction SilentlyContinue | ForEach-Object FullName)
    (Join-Path $winDir 'System.Windows.Forms.dll')
    (Join-Path $winDir 'System.Windows.Forms.Primitives.dll')
    (Join-Path $winDir 'System.Drawing.Common.dll')
    (Join-Path $winDir 'System.Drawing.Primitives.dll')
    (Join-Path $winDir 'Accessibility.dll')
    $coreDll
    $winformsDll
  ) | Where-Object { $_ -and (Test-Path $_) } | Select-Object -Unique
  Add-Type -Path (Join-Path $localDir 'DesktopHost.cs') -ReferencedAssemblies $refs -IgnoreWarnings -WarningAction SilentlyContinue
}

$code = [AgentRoomDesktop.AppRunner]::Run($repoRoot, $localDir, $NoAutoStart.IsPresent, $SelfTest.IsPresent, $Screenshot)
exit $code
