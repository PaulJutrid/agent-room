[CmdletBinding()]
param([string]$PackageZip)

$ErrorActionPreference = 'Stop'
$version = '1.0.4402.50'
$expectedSha = 'CE932A5FC2E49A050839434EEC3D31F8FF0B7CB8E2FFCC79CB541B256F4B1F2B'
$outDir = Join-Path $PSScriptRoot 'runtime\webview2'
New-Item -ItemType Directory -Force -Path $outDir | Out-Null

$coreDll = Join-Path $outDir 'Microsoft.Web.WebView2.Core.dll'
$winformsDll = Join-Path $outDir 'Microsoft.Web.WebView2.WinForms.dll'
$loaderDll = Join-Path $outDir 'WebView2Loader.dll'

if ((Test-Path $coreDll) -and (Test-Path $winformsDll) -and (Test-Path $loaderDll)) {
  Write-Output "WebView2 runtime DLLs already present in $outDir"
  return
}

if (-not $PackageZip) {
  $PackageZip = Join-Path $outDir "microsoft.web.webview2.$version.nupkg"
  if (-not (Test-Path $PackageZip)) {
    $url = "https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/$version/microsoft.web.webview2.$version.nupkg"
    Write-Output "Downloading $url ..."
    Invoke-WebRequest -Uri $url -OutFile $PackageZip
  }
}

$actualSha = (Get-FileHash -Algorithm SHA256 -LiteralPath $PackageZip).Hash
if ($expectedSha -and $actualSha -ne $expectedSha) {
  throw "WebView2 package SHA-256 mismatch: expected $expectedSha, got $actualSha"
}

Add-Type -AssemblyName System.IO.Compression.FileSystem
$zip = [System.IO.Compression.ZipFile]::OpenRead($PackageZip)
try {
  $entries = $zip.Entries | ForEach-Object { $_.FullName }
  $coreEntryPath = @(
    'lib/net6.0-windows/Microsoft.Web.WebView2.Core.dll',
    'lib/netcoreapp3.0/Microsoft.Web.WebView2.Core.dll',
    'lib_manual/netcoreapp3.0/Microsoft.Web.WebView2.Core.dll'
  ) | Where-Object { $entries -contains $_ } | Select-Object -First 1

  if (-not $coreEntryPath) {
    $candidates = $entries | Where-Object { $_ -like '*Microsoft.Web.WebView2.Core.dll' }
    throw "Could not find Microsoft.Web.WebView2.Core.dll in package. Found: $($candidates -join ', ')"
  }

  $libDir = $coreEntryPath.Substring(0, $coreEntryPath.LastIndexOf('/'))
  $winformsEntryPath = "$libDir/Microsoft.Web.WebView2.WinForms.dll"
  $loaderEntryPath = 'runtimes/win-x64/native/WebView2Loader.dll'

  foreach ($pair in @(
    @($coreEntryPath, $coreDll),
    @($winformsEntryPath, $winformsDll),
    @($loaderEntryPath, $loaderDll)
  )) {
    $entry = $zip.GetEntry($pair[0])
    if (-not $entry) { throw "Missing entry in nupkg: $($pair[0])" }
    [System.IO.Compression.ZipFileExtensions]::ExtractToFile($entry, $pair[1], $true)
    Write-Output "Extracted $($pair[0]) -> $($pair[1])"
  }
} finally {
  $zip.Dispose()
}

Write-Output "WebView2 $version ready. SHA256=$actualSha"
