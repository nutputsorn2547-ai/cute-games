# VTuber Maker: ส่งเฉพาะตำแหน่งเมาส์ให้หน้าเว็บในเครื่องนี้ ปิดหน้าต่างนี้เพื่อหยุด
echo "พร้อมแล้ว กลับไปที่หน้าเว็บได้เลย (ปิดหน้าต่างนี้เพื่อหยุด)"
while :; do { printf 'HTTP/1.1 200 OK\r\nContent-Type: text/plain\r\nCache-Control: no-store\r\nAccess-Control-Allow-Origin: https://nutputsorn2547-ai.github.io\r\nConnection: close\r\n\r\n'
osascript -l JavaScript -e 'ObjC.import("AppKit"); var s = $.NSScreen.screens.objectAtIndex(0).frame.size, last = "", idle = 0; while (true) { var p = $.NSEvent.mouseLocation, n = Math.round(p.x) + " " + Math.round(s.height - p.y) + " " + s.width + " " + s.height; if (n !== last || idle++ > 60) { console.log(n); last = n; idle = 0; } delay(0.016); }' 2>&1
} | nc -l 127.0.0.1 47615 >/dev/null || sleep 1; done
