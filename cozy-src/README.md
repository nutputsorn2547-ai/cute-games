# Cozy Life Pomodoro — source

เกมจำลองชีวิต 3D แบบ chibi ผสม Pomodoro: ผู้เล่นทำงานจริง ตัวละครก็นั่งทำงานไปด้วย โฟกัสครบได้เหรียญ

- เล่น: `/cozy/` บนเว็บ Cute Games (ไฟล์ที่ build แล้วอยู่ที่ `../cozy/`)
- ซอร์ส: โฟลเดอร์นี้ (`cozy-src/`)

## คำสั่ง

```bash
npm install
npm run dev          # http://localhost:5173
npm test             # unit tests (timer, economy, save, grid/A*, character brain)
npm run build        # typecheck + build -> ../cozy/  (commit ../cozy ด้วย เพราะ GitHub Pages ไม่มีขั้น build)
npx vite preview --port 4173 & node e2e/phase1.mjs http://127.0.0.1:4173/   # E2E ใน Chromium จริง
npm run models       # ปั้นโมเดลใหม่ด้วย Blender (ต้องมี bpy: BLENDER_PY=/path/to/python)
```

## โครงสร้าง

```
blender/            สคริปต์ Blender (Python/bpy) ที่ปั้นโมเดลทั้งหมด -> public/models/*.glb
  lib.py            helper: กล่องขอบมน (bevel + harden normals), ทรงกลม, ทรงกระบอก, export GLB
  character.py      ตัวละคร chibi แบบชิ้นส่วน (Hips/Chest/Head/Arm/Leg + Hair_*/Top_*/Bottom_*/Shoes_*)
  furniture.py      เฟอร์นิเจอร์ 1 object ต่อ 1 ชิ้นในแคตตาล็อก (ชื่อ object = model ใน config)
  room.py           ห้องเช่า Level 1 (พื้นไม้ 12x12 ช่อง, ผนังตัดสองด้าน, หน้าต่าง, ม่าน)
src/config/         ข้อมูลเกมทั้งหมด (แก้ตัวเลขที่นี่ที่เดียว)
  economy.ts        รางวัล (25 นาที = 25, 50 นาที = 55), เงินเริ่มต้น, ค่าเช่า
  pomodoro.ts       preset 15/5, 25/5, 50/10, ขอบเขต custom
  furniture.ts      แคตตาล็อก: ราคา, footprint, จุดนั่ง/นอน, สีที่เปลี่ยนได้
  houses.ts         บ้าน Level 1-3, ค่าเช่า, layout เริ่มต้น
  character.ts      ตัวเลือกหน้าตา/ทรงผม/เสื้อผ้า/สี
  themes.ts         ธีม UI 4 แบบ (สว่าง + มืด) + การ resolve สี custom
src/core/           กติกาเกมแบบ pure function + unit tests (ไม่มี React/three)
  pomodoro.ts       state machine จับเวลาจาก timestamp (ปิดเบราว์เซอร์แล้วเปิดใหม่ได้)
  economy.ts        กระเป๋าเงิน + บันทึกธุรกรรม, กันจ่ายซ้ำด้วย refId, ห้ามติดลบ
  stats.ts          สถิติ/streak/7 วัน
  grid.ts           ตารางพื้น + A* (ใช้เดินตัวละคร และจะใช้ grid snap/collision ใน Phase 2)
  save/             schema + migrate/sanitize + SaveRepository (localStorage ตอนนี้, Supabase ใน Phase 3)
src/state/store.ts  zustand store เชื่อม core -> UI, autosave (debounce + pagehide), sync ข้ามแท็บ
src/game/           ฉาก 3D (React Three Fiber)
  Scene.tsx         กล้อง orthographic แบบบ้านตุ๊กตา, แสง, เงา
  Room.tsx          ห้อง + เฟอร์นิเจอร์จาก layout, นาฬิกาเดินตามเวลาจริง, จอคอมเรืองแสงตอนทำงาน
  Character.tsx     โหลดตัวละคร, ใส่หน้าตา/สี, เล่นท่าทาง, กะพริบตา, ของในมือ
  brain.ts          พฤติกรรมตัวละคร (โฟกัส -> เดินไปนั่งโต๊ะ, พัก -> ลุกยืดเส้น, คำสั่งจากเมนู)
  animation/poses.ts ท่าทาง procedural 11 แบบ + blending
  daylight.ts       แสงตามเวลาจริง (เช้า/กลางวัน/เย็น/กลางคืน)
src/ui/             HUD, ตัวจับเวลา, เมนู, แผงต่างๆ, ธีม (CSS variables -> Tailwind)
e2e/phase1.mjs      ทดสอบ acceptance criteria ของ Phase 1 ในเบราว์เซอร์จริง
```

### การเพิ่ม content
- **เฟอร์นิเจอร์ใหม่**: เพิ่มฟังก์ชันใน `blender/furniture.py` (ตั้งชื่อ object) -> `npm run models` -> เพิ่ม entry ใน `src/config/furniture.ts`
- **ทรงผม/เสื้อผ้าใหม่**: เพิ่ม mesh ชื่อ `Hair_<id>` / `Top_<id>` ฯลฯ ใน `blender/character.py` -> เพิ่ม id ใน `src/config/character.ts`
- **ท่าทางใหม่**: เพิ่มฟังก์ชันใน `src/game/animation/poses.ts`
- **บ้านใหม่**: เพิ่ม `blender/room_*.py` + entry ใน `src/config/houses.ts`
- **ธีมสีใหม่**: เพิ่มใน `src/config/themes.ts`

## สถานะตาม Phase

### Phase 1: Playable Prototype — เสร็จแล้ว
ทดสอบด้วย `e2e/phase1.mjs` (27/27 ผ่าน, ไม่มี console error) + unit tests 25 ข้อ

- ฉาก 3D ห้องเช่า + ตัวละคร chibi ปั้นด้วย Blender (ขอบมน, smooth shading, ไม่ใช้ภาพ 2D)
- Animation: idle, walk, sit, typing, reading, drinking, stretching, yawn, sleep, celebrate, lookAround
- Pomodoro 15/5, 25/5, 50/10, custom; pause/resume/cancel; ข้ามพัก; คำนวณจาก timestamp
- ปิดเบราว์เซอร์ระหว่างโฟกัส เปิดกลับมาได้รางวัลครั้งเดียว (กันจ่ายซ้ำ)
- Coins + สมุดบัญชี, ยกเลิกไม่เสียเงินเดิม
- ธีม 4 แบบ + โหมดมืด + ปรับสี 8 token เอง
- Save/Load (localStorage + สำรองอัตโนมัติ + กู้จากไฟล์เสีย + export/import JSON)
- รองรับมือถือ (bottom sheet, กล้องจัดเฟรมแนวตั้ง)

ข้อจำกัดที่รู้อยู่:
- ระบบ offline: ยังไม่มี backend จึงตรวจสอบรางวัลฝั่ง server ไม่ได้ (ทำใน Phase 3) ผู้เล่นที่แก้ localStorage เองโกงได้ในเครื่องตัวเอง
- โมเดลรวม ~1.4 MB ยังไม่บีบอัด (bpy จาก pip ไม่มี Draco) — ทำต่อด้วย gltf-transform (meshopt/quantize) หรือ Blender ตัวเต็ม
- แจ้งเตือนระบบทำงานเฉพาะตอนแท็บยังเปิดอยู่ (ต้องมี service worker/push ถ้าจะเตือนตอนปิดเบราว์เซอร์)

### Phase 2: Life Simulation — ยังไม่เริ่ม
Character Creator เต็มรูปแบบ (ทรงตา/ปาก/คิ้ว/เครื่องประดับ), Wardrobe, Furniture Shop, Inventory,
วางเฟอร์นิเจอร์ (grid snap + collision ใช้ `core/grid.ts`), เปลี่ยนสีเฟอร์นิเจอร์/พื้น/ผนัง, ค่าเช่า (ไม่ยึดของ ไม่รีเซ็ต), อัปเกรดบ้าน L2/L3

### Phase 3: Multiplayer — ยังไม่เริ่ม (ต้องมีโปรเจกต์ Supabase)
Supabase Auth, ตาราง + RLS ตามสเปก, RPC สำหรับธุรกรรมเงิน (complete_focus, purchase, pay_rent แบบ idempotent),
Realtime presence ในบ้านร่วม, แบ่งค่าเช่า 50:50 / % / fixed, สิทธิ์เจ้าของบ้าน/พื้นที่ส่วนกลาง
`SaveRepository` ถูกออกแบบให้เพิ่ม `SupabaseSaveRepository` ได้โดยไม่แก้ UI

### Phase 4: Expansion — ยังไม่เริ่ม
เฟอร์นิเจอร์/บ้าน/เสื้อผ้าเพิ่ม, Achievement + Gems, Events, ท่าทางเพิ่ม
