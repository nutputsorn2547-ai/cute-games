@echo off
title VTuber Maker mouse helper
echo.
echo   VTuber Maker mouse helper
echo   Sends ONLY the mouse position to the VTuber Maker web page on this computer.
echo   No keys, no clicks, no files, nothing leaves this computer.
echo   Close this window to stop.
echo.
set "VTM_FILE=%~f0"
powershell -NoProfile -ExecutionPolicy Bypass -Command "$t = [IO.File]::ReadAllText($env:VTM_FILE); iex $t.Substring($t.LastIndexOf('#' + 'BEGIN'))"
pause
exit /b
#BEGIN
Add-Type -AssemblyName System.Windows.Forms
$site = 'https://nutputsorn2547-ai.github.io'
$port = 47615
$server = New-Object System.Net.Sockets.TcpListener ([System.Net.IPAddress]::Loopback), $port
try { $server.Start() } catch { Write-Host '  Already running in another window. You can close this one.'; return }
Write-Host '  Ready. Go back to the web page.'
$main = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds
while ($true) {
  $client = $server.AcceptTcpClient()
  try {
    $client.NoDelay = $true; $client.ReceiveTimeout = 2000; $client.SendTimeout = 2000
    $stream = $client.GetStream()
    $reader = New-Object System.IO.StreamReader $stream
    while ($true) { $line = $reader.ReadLine(); if (-not $line) { break } }
    $head = "HTTP/1.1 200 OK`r`nContent-Type: text/plain`r`nCache-Control: no-store`r`nAccess-Control-Allow-Origin: $site`r`nX-Content-Type-Options: nosniff`r`nConnection: close`r`n`r`n"
    $bytes = [System.Text.Encoding]::ASCII.GetBytes($head); $stream.Write($bytes, 0, $bytes.Length)
    $last = ''; $idle = 0
    while (-not $server.Pending()) {
      $p = [System.Windows.Forms.Cursor]::Position
      $now = '{0} {1} {2} {3}' -f $p.X, $p.Y, $main.Width, $main.Height
      if (($now -ne $last) -or ($idle -ge 60)) { $bytes = [System.Text.Encoding]::ASCII.GetBytes($now + "`n"); $stream.Write($bytes, 0, $bytes.Length); $last = $now; $idle = 0 } else { $idle++ }
      [System.Threading.Thread]::Sleep(16)
    }
  } catch { } finally { $client.Close() }
}
