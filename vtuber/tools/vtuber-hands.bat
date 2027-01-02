@echo off
title VTuber Maker hands helper
echo.
echo   VTuber Maker hands helper
echo   Tells the VTuber Maker web page on this computer WHICH FINGER moves (0-9) and which row.
echo   It does not record keys, does not send letters, and nothing leaves this computer.
echo   Close this window to stop.
echo.
set "VTM_FILE=%~f0"
powershell -NoProfile -ExecutionPolicy Bypass -Command "$t = [IO.File]::ReadAllText($env:VTM_FILE); iex $t.Substring($t.LastIndexOf('#' + 'BEGIN'))"
pause
exit /b
#BEGIN
$map = '192:0 49:0 50:5 51:10 52:15 53:15 54:30 55:30 56:35 57:40 48:45 189:45 187:45 8:45 9:1 81:1 87:6 69:11 82:16 84:16 89:31 85:31 73:36 38:36 79:41 80:46 219:46 221:46 220:46 20:2 65:2 83:7 68:12 70:17 71:17 72:32 74:32 75:37 76:42 186:47 222:47 13:47 160:3 90:3 226:3 88:8 67:13 86:18 66:18 78:33 77:33 37:33 188:38 40:38 190:43 39:43 191:48 161:48 162:4 164:24 91:24 32:29 165:29 163:49'
Add-Type -TypeDefinition @'
using System.Collections.Generic; using System.Runtime.InteropServices;
public static class VtmHands {
  [DllImport("user32.dll")] static extern short GetAsyncKeyState(int k);
  static List<int[]> keys = new List<int[]>();
  public static void Load(string map) { foreach (string p in map.Split(' ')) { string[] a = p.Split(':'); keys.Add(new int[] { int.Parse(a[0]), int.Parse(a[1]) }); } }
  public static string Fingers() { SortedDictionary<int, bool> on = new SortedDictionary<int, bool>(); foreach (int[] k in keys) if ((GetAsyncKeyState(k[0]) & 0x8000) != 0) on[k[1]] = true; List<string> o = new List<string>(); foreach (int n in on.Keys) o.Add(n.ToString()); return string.Join(" ", o.ToArray()); }
}
'@
[VtmHands]::Load($map)
$site = 'https://nutputsorn2547-ai.github.io'
$port = 47616
$server = New-Object System.Net.Sockets.TcpListener ([System.Net.IPAddress]::Loopback), $port
try { $server.Start() } catch { Write-Host '  Already running in another window. You can close this one.'; return }
Write-Host '  Ready. Go back to the web page.'
while ($true) {
  $client = $server.AcceptTcpClient()
  try {
    $client.NoDelay = $true; $client.ReceiveTimeout = 2000; $client.SendTimeout = 2000
    $stream = $client.GetStream()
    $reader = New-Object System.IO.StreamReader $stream
    $from = ''
    while ($true) { $line = $reader.ReadLine(); if (-not $line) { break }; if ($line -like 'Origin:*') { $from = $line.Substring(7).Trim() } }
    if ($from -ne $site) { continue }
    $head = "HTTP/1.1 200 OK`r`nContent-Type: text/plain`r`nCache-Control: no-store`r`nAccess-Control-Allow-Origin: $site`r`nX-Content-Type-Options: nosniff`r`nConnection: close`r`n`r`n"
    $bytes = [System.Text.Encoding]::ASCII.GetBytes($head); $stream.Write($bytes, 0, $bytes.Length)
    $last = 'x'; $idle = 0
    while (-not $server.Pending()) {
      $now = [VtmHands]::Fingers()
      if (($now -ne $last) -or ($idle -ge 60)) { $bytes = [System.Text.Encoding]::ASCII.GetBytes($now + "`n"); $stream.Write($bytes, 0, $bytes.Length); $last = $now; $idle = 0 } else { $idle++ }
      [System.Threading.Thread]::Sleep(16)
    }
  } catch { } finally { $client.Close() }
}
