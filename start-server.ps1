param(
  [int]$Port = 8080
)

$Root = $PSScriptRoot
$listener = New-Object System.Net.HttpListener
$boundAll = $false

try {
  $listener.Prefixes.Add("http://+:$Port/")
  $listener.Start()
  $boundAll = $true
} catch {
  $listener = New-Object System.Net.HttpListener
  $listener.Prefixes.Add("http://127.0.0.1:$Port/")
  $listener.Prefixes.Add("http://localhost:$Port/")
  $listener.Start()
}

$mimeTypes = @{
  ".html" = "text/html; charset=utf-8"
  ".css"  = "text/css; charset=utf-8"
  ".js"   = "application/javascript; charset=utf-8"
  ".mjs"  = "application/javascript; charset=utf-8"
  ".json" = "application/json; charset=utf-8"
  ".png"  = "image/png"
  ".svg"  = "image/svg+xml"
  ".ico"  = "image/x-icon"
}

Write-Host "=================================================" -ForegroundColor Yellow
Write-Host "  けんちゃんピンボール (Gemini Edition) Server" -ForegroundColor Cyan
Write-Host "=================================================" -ForegroundColor Yellow
Write-Host "  PC URL  : http://localhost:$Port/" -ForegroundColor Green

if ($boundAll) {
  $ips = Get-NetIPAddress -AddressFamily IPv4 | Where-Object {
    $_.IPAddress -notlike "127.*" -and $_.IPAddress -notlike "169.254.*" -and $_.PrefixOrigin -ne "WellKnown"
  } | Select-Object -ExpandProperty IPAddress
  foreach ($ip in $ips) {
    Write-Host "  iPad URL: http://${ip}:$Port/" -ForegroundColor Magenta
  }
} else {
  Write-Host "  (iPadからLAN接続するには管理者PowerShellで起動してください)" -ForegroundColor DarkYellow
}
Write-Host "  Ctrl+C で終了します。" -ForegroundColor Gray

try {
  while ($listener.IsListening) {
    $ctx = $listener.GetContext()
    $reqPath = $ctx.Request.Url.AbsolutePath
    if ($reqPath -eq "/") { $reqPath = "/index.html" }
    $rel = $reqPath.TrimStart("/").Replace("/", [System.IO.Path]::DirectorySeparatorChar)
    $fullPath = [System.IO.Path]::GetFullPath((Join-Path $Root $rel))

    if ($fullPath.StartsWith($Root, [System.StringComparison]::OrdinalIgnoreCase) -and (Test-Path -LiteralPath $fullPath -PathType Leaf)) {
      $ext = [System.IO.Path]::GetExtension($fullPath).ToLowerInvariant()
      $ctx.Response.ContentType = if ($mimeTypes.ContainsKey($ext)) { $mimeTypes[$ext] } else { "application/octet-stream" }
      $ctx.Response.Headers.Add("Cache-Control", "no-cache")
      $bytes = [System.IO.File]::ReadAllBytes($fullPath)
      $ctx.Response.ContentLength64 = $bytes.Length
      $ctx.Response.OutputStream.Write($bytes, 0, $bytes.Length)
      $ctx.Response.StatusCode = 200
    } else {
      $ctx.Response.StatusCode = 404
      $msg = [System.Text.Encoding]::UTF8.GetBytes("404 Not Found")
      $ctx.Response.OutputStream.Write($msg, 0, $msg.Length)
    }
    $ctx.Response.OutputStream.Close()
  }
} finally {
  $listener.Stop()
  $listener.Close()
}
