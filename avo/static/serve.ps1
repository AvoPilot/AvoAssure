<#
  Avo Assure - local web server
  Serves this folder at http://localhost:8080 using only built-in Windows components.
  If 8080 is busy, it automatically uses the next free port and remembers it,
  so your data (kept in the browser per address) is there next time.
  No installation, no administrator rights and no internet connection required.

  Usage (from this folder):
    powershell -ExecutionPolicy Bypass -File .\serve.ps1
    powershell -ExecutionPolicy Bypass -File .\serve.ps1 -Port 9090
    powershell -ExecutionPolicy Bypass -File .\serve.ps1 -NoBrowser

  Stop the server with Ctrl+C.
#>
param(
  [int]$Port = 0,          # 0 = choose automatically (remembered for next time)
  [switch]$NoBrowser
)

$ErrorActionPreference = 'Stop'
$Root = (Resolve-Path -LiteralPath (Split-Path -Parent $MyInvocation.MyCommand.Path)).ProviderPath
if (-not $Root.EndsWith([IO.Path]::DirectorySeparatorChar)) { $Root = $Root + [IO.Path]::DirectorySeparatorChar }

$Mime = @{
  '.html' = 'text/html; charset=utf-8'
  '.htm'  = 'text/html; charset=utf-8'
  '.js'   = 'application/javascript; charset=utf-8'
  '.css'  = 'text/css; charset=utf-8'
  '.json' = 'application/json; charset=utf-8'
  '.svg'  = 'image/svg+xml'
  '.png'  = 'image/png'
  '.jpg'  = 'image/jpeg'
  '.jpeg' = 'image/jpeg'
  '.ico'  = 'image/x-icon'
  '.woff' = 'font/woff'
  '.woff2'= 'font/woff2'
  '.txt'  = 'text/plain; charset=utf-8'
}

function Try-Start([int]$P) {
  $l = New-Object System.Net.HttpListener
  $l.Prefixes.Add("http://localhost:$P/")
  try { $l.Start(); return $l } catch { $script:LastError = $_.Exception.Message; try { $l.Close() } catch { }; return $null }
}

$PortFile = Join-Path $Root 'port.txt'
$Listener = $null
$LastError = ''
if ($Port -gt 0) {
  # A port was requested explicitly: use only that one.
  $Listener = Try-Start $Port
  if (-not $Listener) {
    Write-Host ""
    Write-Host "Could not start on port $Port. $LastError" -ForegroundColor Red
    Write-Host "Run without -Port to pick a free port automatically:  powershell -ExecutionPolicy Bypass -File .\serve.ps1" -ForegroundColor Yellow
    exit 1
  }
} else {
  # Prefer the port used last time (keeps your data), then 8080, then the next free ports.
  $Candidates = New-Object System.Collections.Generic.List[int]
  if (Test-Path -LiteralPath $PortFile) {
    $Saved = 0
    if ([int]::TryParse((Get-Content -LiteralPath $PortFile -Raw).Trim(), [ref]$Saved) -and $Saved -gt 0) { $Candidates.Add($Saved) }
  }
  foreach ($P in (@(8080) + (8081..8099) + (5080..5099))) { if (-not $Candidates.Contains($P)) { $Candidates.Add($P) } }
  foreach ($P in $Candidates) {
    $Listener = Try-Start $P
    if ($Listener) { $Port = $P; break }
  }
  if (-not $Listener) {
    Write-Host ""
    Write-Host "Could not find a free port. Last error: $LastError" -ForegroundColor Red
    Write-Host "Close other local servers, or choose one:  powershell -ExecutionPolicy Bypass -File .\serve.ps1 -Port 9090" -ForegroundColor Yellow
    exit 1
  }
  $Previous = $null
  if (Test-Path -LiteralPath $PortFile) { $Previous = (Get-Content -LiteralPath $PortFile -Raw).Trim() }
  if ($Previous -and $Previous -ne "$Port") {
    Write-Host "Note: port $Previous is busy, so Avo Assure is using $Port. Data saved at port $Previous appears when that port is free again." -ForegroundColor Yellow
  }
  try { Set-Content -LiteralPath $PortFile -Value $Port -Encoding ASCII } catch { }
}
$Prefix = "http://localhost:$Port/"

Write-Host ""
Write-Host "  Avo Assure is running at $Prefix" -ForegroundColor Green
Write-Host "  Serving: $Root"
Write-Host "  Only this computer can open it. Press Ctrl+C to stop."
Write-Host ""

if (-not $NoBrowser) { Start-Process $Prefix }

try {
  while ($Listener.IsListening) {
    $Pending = $Listener.GetContextAsync()
    # Wait in short slices so Ctrl+C can stop the server.
    while (-not $Pending.AsyncWaitHandle.WaitOne(500)) { }
    $Context  = $Pending.GetAwaiter().GetResult()
    $Request  = $Context.Request
    $Response = $Context.Response
    try {
      if ($Request.HttpMethod -ne 'GET' -and $Request.HttpMethod -ne 'HEAD') {
        $Response.StatusCode = 405
        $Bytes = [Text.Encoding]::UTF8.GetBytes('Method not allowed')
        $Response.ContentType = 'text/plain; charset=utf-8'
      } else {
        $Rel = [Uri]::UnescapeDataString($Request.Url.AbsolutePath).TrimStart('/')
        if ([string]::IsNullOrWhiteSpace($Rel)) { $Rel = 'index.html' }
        $Full = [IO.Path]::GetFullPath((Join-Path $Root $Rel))
        if (-not $Full.StartsWith($Root, [StringComparison]::OrdinalIgnoreCase) -or -not (Test-Path -LiteralPath $Full -PathType Leaf)) {
          $Response.StatusCode = 404
          $Bytes = [Text.Encoding]::UTF8.GetBytes('Not found')
          $Response.ContentType = 'text/plain; charset=utf-8'
        } else {
          $Ext = [IO.Path]::GetExtension($Full).ToLowerInvariant()
          if ($Mime.ContainsKey($Ext)) { $Response.ContentType = $Mime[$Ext] } else { $Response.ContentType = 'application/octet-stream' }
          $Bytes = [IO.File]::ReadAllBytes($Full)
        }
      }
      $Response.Headers['Cache-Control'] = 'no-cache'
      $Response.Headers['X-Content-Type-Options'] = 'nosniff'
      $Response.Headers['Referrer-Policy'] = 'no-referrer'
      $Response.ContentLength64 = $Bytes.Length
      if ($Request.HttpMethod -ne 'HEAD') { $Response.OutputStream.Write($Bytes, 0, $Bytes.Length) }
      Write-Host ("{0}  {1}  {2}" -f (Get-Date -Format 'HH:mm:ss'), $Response.StatusCode, $Request.Url.AbsolutePath)
    } catch {
      try { $Response.StatusCode = 500 } catch { }
      Write-Host ("Error serving {0}: {1}" -f $Request.Url.AbsolutePath, $_.Exception.Message) -ForegroundColor Red
    } finally {
      try { $Response.OutputStream.Close() } catch { }
    }
  }
} finally {
  if ($Listener.IsListening) { $Listener.Stop() }
  $Listener.Close()
  Write-Host "Avo Assure server stopped."
}
