@echo off
title VTuber Maker hands helper
echo.
echo   VTuber Maker hands helper 4
echo   While this window is open, the hands in VTuber Maker follow your keyboard and
echo   game controller in every program.
echo   It tells ONLY the VTuber Maker web page open on this computer which key is down.
echo   It saves nothing. It tries to pause in password boxes, but not every program
echo   reports them: close this window or hide the hands before typing a password.
echo   Close this window to stop.
echo.
set "VTM_FILE=%~f0"
powershell -NoProfile -ExecutionPolicy Bypass -Command "$t = [IO.File]::ReadAllText($env:VTM_FILE); iex $t.Substring($t.LastIndexOf('#' + 'BEGIN'))"
pause
exit /b
#BEGIN
$map = '27:0 112:1 113:2 114:3 115:4 116:5 117:6 118:7 119:8 120:9 121:10 122:11 123:12 46:13 192:14 49:15 50:16 51:17 52:18 53:19 54:20 55:21 56:22 57:23 48:24 189:25 187:26 8:27 9:28 81:29 87:30 69:31 82:32 84:33 89:34 85:35 73:36 79:37 80:38 219:39 221:40 220:41 20:42 65:43 83:44 68:45 70:46 71:47 72:48 74:49 75:50 76:51 186:52 222:53 13:54 160:55 90:56 88:57 67:58 86:59 66:60 78:61 77:62 188:63 190:64 191:65 161:66 38:67 162:68 91:69 164:70 32:71 165:72 163:73 37:74 40:75 39:76 144:77 111:78 106:79 109:80 103:81 104:82 105:83 107:84 100:85 101:86 102:87 97:88 98:89 99:90 96:92 110:93 226:41 92:72'
$keySource = @'
using System.Collections.Generic; using System.Runtime.InteropServices;
public static class VtmKeys {
  [DllImport("user32.dll")] static extern short GetAsyncKeyState(int k);
  static List<int[]> keys = new List<int[]>();
  public static void Load(string map) { foreach (string p in map.Split(' ')) { string[] a = p.Split(':'); keys.Add(new int[] { int.Parse(a[0]), int.Parse(a[1]) }); } }
  public static string Keys() { List<string> o = new List<string>(); foreach (int[] k in keys) if ((GetAsyncKeyState(k[0]) & 0x8000) != 0) { string n = k[1].ToString(); if (!o.Contains(n)) o.Add(n); } return string.Join(" ", o.ToArray()); }
}
'@
$padSource = @'
using System; using System.Runtime.InteropServices;
[StructLayout(LayoutKind.Sequential)] public struct VtmPadState { public uint packet; public ushort buttons; public byte lt; public byte rt; public short lx; public short ly; public short rx; public short ry; }
public static class VtmPad {
  [DllImport("xinput1_4.dll", EntryPoint = "XInputGetState")] static extern int XNew(int i, out VtmPadState s);
  [DllImport("xinput9_1_0.dll", EntryPoint = "XInputGetState")] static extern int XOld(int i, out VtmPadState s);
  [DllImport("winmm.dll")] static extern int joyGetPosEx(IntPtr id, [In, Out] uint[] info);
  [DllImport("winmm.dll", CharSet = CharSet.Unicode)] static extern int joyGetDevCapsW(IntPtr id, [Out] byte[] caps, int size);
  static int xpad = -1, joy = -1, kind = 0, look = 0;
  static readonly int[,] X = { {0x1000,0},{0x2000,1},{0x4000,2},{0x8000,3},{0x100,4},{0x200,5},{0x20,8},{0x10,9},{0x40,10},{0x80,11},{1,12},{2,13},{4,14},{8,15},{0x400,16} };
  static readonly int[] Sony = { 2, 0, 1, 3, 4, 5, -1, -1, 8, 9, 10, 11, 16 };
  static int Get(int i, out VtmPadState s) { s = new VtmPadState(); if (kind == 0) { try { return XNew(i, out s); } catch { kind = 1; } } if (kind == 1) { try { return XOld(i, out s); } catch { kind = 2; } } return -1; }
  static int N(double v) { if (Math.Abs(v) < 0.14) return 0; int n = (int)Math.Round(v * 9); return n > 9 ? 9 : n < -9 ? -9 : n; }
  static double C(uint v) { return ((double)v - 32767.5) / 32767.5; }
  public static string PadState() {
    VtmPadState s; bool find = look-- <= 0; if (find) look = 120;
    if (xpad >= 0 && Get(xpad, out s) != 0) xpad = -1;
    if (xpad < 0 && find) for (int i = 0; i < 4 && xpad < 0; i++) if (Get(i, out s) == 0) xpad = i;
    if (xpad >= 0 && Get(xpad, out s) == 0) {
      int b = 0; for (int i = 0; i < X.GetLength(0); i++) if ((s.buttons & X[i, 0]) != 0) b |= 1 << X[i, 1];
      return string.Join(" ", new string[] { b.ToString(), N(s.lx / 32767.0).ToString(), N(-s.ly / 32767.0).ToString(), N(s.rx / 32767.0).ToString(), N(-s.ry / 32767.0).ToString(), N(s.lt / 255.0).ToString(), N(s.rt / 255.0).ToString() });
    }
    return SonyState(find);
  }
  static string SonyState(bool find) {
    try {
      if (joy < 0 && !find) return "";
      uint[] q = new uint[13]; q[0] = 52; q[1] = 255;
      if (joy >= 0 && joyGetPosEx((IntPtr)joy, q) != 0) joy = -1;
      if (joy < 0 && find) for (int i = 0; i < 4 && joy < 0; i++) { byte[] c = new byte[728]; if (joyGetDevCapsW((IntPtr)i, c, 728) == 0 && BitConverter.ToUInt16(c, 0) == 0x054C && joyGetPosEx((IntPtr)i, q) == 0) joy = i; }
      if (joy < 0) return "";
      int b = 0; for (int i = 0; i < Sony.Length; i++) if (Sony[i] >= 0 && (q[8] & (1u << i)) != 0) b |= 1 << Sony[i];
      uint v = q[10]; if (v <= 36000) { if (v > 27000 || v < 9000) b |= 1 << 12; if (v > 0 && v < 18000) b |= 1 << 15; if (v > 9000 && v < 27000) b |= 1 << 13; if (v > 18000 && v < 36000) b |= 1 << 14; }
      return string.Join(" ", new string[] { b.ToString(), N(C(q[2])).ToString(), N(C(q[3])).ToString(), N(C(q[4])).ToString(), N(C(q[5])).ToString(), N(q[6] / 65535.0).ToString(), N(q[7] / 65535.0).ToString() });
    } catch { return ""; }
  }
}
'@
try { Add-Type -TypeDefinition $keySource -IgnoreWarnings; [VtmKeys]::Load($map); [void][VtmKeys]::Keys() }
catch { Write-Host ''; Write-Host '  PROBLEM: Windows did not let this helper read the keyboard. Please send a picture of this window.' -ForegroundColor Yellow; Write-Host ('  ' + $_.Exception.Message); return }
$pads = $false
try { Add-Type -TypeDefinition $padSource -IgnoreWarnings; [void][VtmPad]::PadState(); $pads = $true } catch { Write-Host ('  Keyboard works. Controller support is off: ' + $_.Exception.Message) }
$share = [hashtable]::Synchronized(@{ secret = $false })
try {
  $watch = [powershell]::Create()
  [void]$watch.AddScript('param($share) Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes; while ($true) { try { $share.secret = [System.Windows.Automation.AutomationElement]::FocusedElement.Current.IsPassword } catch { $share.secret = $false }; Start-Sleep -Milliseconds 150 }').AddArgument($share)
  [void]$watch.BeginInvoke()
} catch { }
$site = 'https://nutputsorn2547-ai.github.io'
$port = 47616
$server = New-Object System.Net.Sockets.TcpListener ([System.Net.IPAddress]::Loopback), $port
try { $server.Start() } catch { Write-Host '  Already running in another window. Close that one first if it is an older version.'; return }
Write-Host '  Ready. Go back to the web page. Waiting for it to connect ...'
$told = $false
while ($true) {
  $client = $server.AcceptTcpClient()
  try {
    $client.NoDelay = $true; $client.ReceiveTimeout = 2000; $client.SendTimeout = 2000
    $stream = $client.GetStream()
    $reader = New-Object System.IO.StreamReader $stream
    $from = ''; $verb = ''
    while ($true) { $line = $reader.ReadLine(); if (-not $line) { break }; if (-not $verb) { $verb = $line }; if ($line -like 'Origin:*') { $from = $line.Substring(7).Trim() } }
    if ($from -ne $site) { continue }
    if ($verb -like 'OPTIONS*') { $bytes = [System.Text.Encoding]::ASCII.GetBytes("HTTP/1.1 204 No Content`r`nAccess-Control-Allow-Origin: $site`r`nAccess-Control-Allow-Methods: GET`r`nAccess-Control-Allow-Private-Network: true`r`nConnection: close`r`n`r`n"); $stream.Write($bytes, 0, $bytes.Length); continue }
    if (-not $told) { $told = $true; Write-Host '  Connected to VTuber Maker. Keep this window open (you can minimize it).' -ForegroundColor Green }
    $head = "HTTP/1.1 200 OK`r`nContent-Type: text/plain`r`nCache-Control: no-store`r`nAccess-Control-Allow-Origin: $site`r`nX-Content-Type-Options: nosniff`r`nConnection: close`r`n`r`n"
    $bytes = [System.Text.Encoding]::ASCII.GetBytes($head); $stream.Write($bytes, 0, $bytes.Length)
    $last = 'x'; $idle = 0
    while (-not $server.Pending()) {
      $k = ''; if (-not $share.secret) { $k = [VtmKeys]::Keys() }
      $now = 'm ' + $k + '|'; if ($pads) { $now += [VtmPad]::PadState() }
      if (($now -ne $last) -or ($idle -ge 60)) { $bytes = [System.Text.Encoding]::ASCII.GetBytes($now + "`n"); $stream.Write($bytes, 0, $bytes.Length); $last = $now; $idle = 0 } else { $idle++ }
      [System.Threading.Thread]::Sleep(16)
    }
  } catch { } finally { $client.Close() }
}
