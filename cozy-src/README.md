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
node e2e/phase2.mjs http://127.0.0.1:4173/ [โฟลเดอร์ภาพ]                     # E2E Phase 2 (desktop + มือถือ touch)
node e2e/phase4.mjs http://127.0.0.1:4173/ [โฟลเดอร์ภาพ]                     # E2E ชีวิตประจำวัน (แป้นพิมพ์ ตอนพัก อาหาร สัตว์เลี้ยง)
npm run db:start     # Supabase ในเครื่อง (Docker): Postgres + Auth + Realtime + REST + Mailpit
npm run db:reset     # ล้างแล้วลง migrations ใหม่ทั้งหมด
npm run gen:config   # สร้าง supabase/migrations/*_config.sql จาก src/config (ราคา/บ้าน/ค่าตั้ง multiplayer)
npm run test:server  # ทดสอบกติกา+ความปลอดภัยฝั่งเซิร์ฟเวอร์ ด้วยบัญชีจริง 3 บัญชี (Auth/RLS/RPC/Realtime)
node e2e/phase3.mjs http://127.0.0.1:4173/ http://127.0.0.1:54321 <anonKey> [โฟลเดอร์ภาพ]   # E2E multiplayer หลายบัญชีหลายเบราว์เซอร์
npm run models       # ปั้นโมเดลใหม่ด้วย Blender (ต้องมี bpy: BLENDER_PY=/path/to/python)
```

## โครงสร้าง

```
blender/            สคริปต์ Blender (Python/bpy) ที่ปั้นโมเดลทั้งหมด -> public/models/*.glb
  lib.py            helper: กล่องขอบมน (bevel + harden normals), ทรงกลม, ทรงกระบอก, export GLB
  character.py      ตัวละคร chibi แบบชิ้นส่วน (Hips/Chest/Head/Arm/Leg + Hair_*/Top_*/Bottom_*/Shoes_*)
  furniture.py      เฟอร์นิเจอร์ 1 object ต่อ 1 ชิ้นในแคตตาล็อก (ชื่อ object = model ใน config)
  house.py          บ้าน L1/L2/L3 จาก src/config/houseShapes.json (พื้น, ผนัง+หน้าต่าง, ฉากกั้น, ห้องน้ำ/ครัว, ระเบียง, บันได)
src/config/         ข้อมูลเกมทั้งหมด (แก้ตัวเลขที่นี่ที่เดียว)
  economy.ts        รางวัล (25 นาที = 25, 50 นาที = 55), เงินเริ่มต้น, ค่าเช่า
  pomodoro.ts       preset 15/5, 25/5, 50/10, ขอบเขต custom
  furniture.ts      แคตตาล็อก: ราคา, footprint, จุดนั่ง/นอน, สีที่เปลี่ยนได้
  houses.ts         บ้าน Level 1-3 (template): ค่าเช่า, ราคาอัปเกรด, ความจุ, ของติดบ้าน, layout เริ่มต้น
  houseShapes.json  รูปทรงบ้าน (ชั้น/ผนัง/ฉากกั้น/รู/บันได) ใช้ร่วมกันทั้ง Blender และกติกาการวางของ
  character.ts      ตัวเลือกหน้าตา/ทรงผม/เสื้อผ้า/สี
  themes.ts         ธีม UI 4 แบบ (สว่าง + มืด) + การ resolve สี custom
src/core/           กติกาเกมแบบ pure function + unit tests (ไม่มี React/three)
  pomodoro.ts       state machine จับเวลาจาก timestamp (ปิดเบราว์เซอร์แล้วเปิดใหม่ได้)
  economy.ts        กระเป๋าเงิน + บันทึกธุรกรรม, กันจ่ายซ้ำด้วย refId, ห้ามติดลบ
  stats.ts          สถิติ/streak/7 วัน
  grid.ts           ตารางพื้น + A* (ใช้เดินตัวละคร และจะใช้ grid snap/collision ใน Phase 2)
  placement.ts      กติกาวางของ: พื้น/บนโต๊ะ/ผนัง, snap, ชน, ห้ามลอย/จม/ทะลุผนัง, ของบนโต๊ะย้ายตามโต๊ะ
  shop.ts           ซื้อ/ขาย/ตู้เสื้อผ้า (กันซื้อซ้ำด้วย intentId, ราคาจาก config)
  rent.ts           บิลค่าเช่า 7 วัน, แจ้งล่วงหน้า 1 วัน, ค้างได้ไม่ยึดของ, ไม่ซ้อนบิล, แบ่งตามสมาชิก
  house.ts          ของที่มี (ส่วนตัว/ส่วนกลาง), คลัง, สมาชิกบ้าน, เตียง 1 คน 1 เตียง, ย้ายบ้าน
  save/             schema v2 + migrate v1->v2 (สำรองเซฟเดิมก่อน)/sanitize + SaveRepository (localStorage ตอนนี้, Supabase ใน Phase 3)
src/state/store.ts  zustand store เชื่อม core -> UI, autosave (debounce + pagehide), sync ข้ามแท็บ
src/game/           ฉาก 3D (React Three Fiber)
  Scene.tsx         กล้อง orthographic แบบบ้านตุ๊กตา, แสง, เงา
  Room.tsx          ห้อง + เฟอร์นิเจอร์จาก layout, นาฬิกาเดินตามเวลาจริง, จอคอมเรืองแสงตอนทำงาน
  Character.tsx     โหลดตัวละคร, ใส่หน้าตา/สี, เล่นท่าทาง, กะพริบตา, ของในมือ
  brain.ts          พฤติกรรมตัวละคร (โฟกัส, พัก, คำสั่ง, ขึ้นลงบันได, ออฟไลน์ -> ไปนอนเตียงตัวเอง, หลบกัน)
  world.ts          สร้างแผนที่เดินได้ต่อชั้นจาก layout (ที่นั่ง/เตียง/โต๊ะทำงาน/มุมพัก)
  animation/poses.ts ท่าทาง procedural 11 แบบ + blending
  daylight.ts       แสงตามเวลาจริง (เช้า/กลางวัน/เย็น/กลางคืน)
src/ui/             HUD, ตัวจับเวลา, เมนู, ธีม, EditBar (จัดห้อง), Preview (3D turntable)
  panels/           Focus, Stats, Settings, Actions, CharacterCreator, Wardrobe, Shop, Inventory, House, More
e2e/phase1.mjs      ทดสอบ acceptance criteria ของ Phase 1 ในเบราว์เซอร์จริง
e2e/phase2.mjs      ทดสอบ acceptance criteria ของ Phase 2 (ลากของด้วยเมาส์และ touch จริง)
src/config/multiplayer.ts  ค่าตั้ง multiplayer (timeout ออนไลน์, rate limit แชท, อายุคำเชิญ, ความถี่ส่งตำแหน่ง)
src/net/            ชั้นออนไลน์ (Phase 3)
  client.ts         Supabase client (URL + anon key เท่านั้น) จาก VITE_SUPABASE_* หรือ net-config.json
  online.ts         บัญชี, snapshot จากเซิร์ฟเวอร์, heartbeat/สถานะ, Realtime channels, NetBridge ส่งทุก action ไป RPC
  map.ts            แปลง snapshot -> SaveData ที่ฉากใช้อยู่แล้ว, diff การจัดห้อง -> save_layout
  stream.ts         ส่งตำแหน่งตัวละคร (throttle) + interpolation ฝั่งรับ
src/ui/Social.tsx   แชท, emote wheel, ปุ่มเพื่อน/แชท, สถานะการเชื่อมต่อ, หน้าต่าง "เล่นอยู่ที่อื่น"
src/ui/panels/      + Account, Friends (เพื่อน/คำขอ/ค้นหา/Invitation Center), HouseOnline (สมาชิก/ค่าเช่า/กองกลาง/ประวัติ)
public/net-config.json  ใส่ URL + anon key ของโปรเจกต์ Supabase เพื่อเปิดโหมดออนไลน์ (ว่าง = เล่นคนเดียว)
supabase/migrations ตาราง + RLS + ฟังก์ชัน RPC (security definer ตรวจ auth.uid()) + config ที่ generate
supabase/tests/security.mjs  ทดสอบกติกา/สิทธิ์/กันจ่ายซ้ำ ด้วยบัญชีจริงผ่าน API
e2e/phase3.mjs      ทดสอบ 10 สถานการณ์ multiplayer ด้วยบัญชีแยก เบราว์เซอร์แยก
```

### การเพิ่ม content
- **เฟอร์นิเจอร์ใหม่**: เพิ่มฟังก์ชันใน `blender/furniture.py` (ตั้งชื่อ object) -> `npm run models` -> เพิ่ม entry ใน `src/config/furniture.ts`
- **ทรงผม/เสื้อผ้าใหม่**: เพิ่ม mesh ชื่อ `Hair_<id>` / `Top_<id>` ฯลฯ ใน `blender/character.py` -> เพิ่ม id ใน `src/config/character.ts`
- **ท่าทางใหม่**: เพิ่มฟังก์ชันใน `src/game/animation/poses.ts`
- **บ้านใหม่**: เพิ่มรูปทรงใน `src/config/houseShapes.json` -> `python blender/house.py <id> <out.glb>` -> เพิ่ม entry ใน `src/config/houses.ts` (ระบบอื่นไม่ต้องแก้)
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

### Phase 2: Life Simulation — เสร็จแล้ว
ทดสอบด้วย `e2e/phase2.mjs` + `e2e/phase1.mjs` (ของเดิมยังผ่าน) + unit tests 51 ข้อ

- Character Creator พร้อม preview 3D: เพศ (ชาย/หญิง/Neutral), ผิว, ทรง/สีผม, ทรง/สีตา, คิ้ว, ปาก, เสื้อ, กางเกง/กระโปรง, รองเท้า, เครื่องประดับ, สุ่ม/รีเซ็ต/บันทึก/ยกเลิก
- Wardrobe: ลองใส่ก่อนซื้อ, ของที่มี/ล็อก, ชุดสำเร็จรูป 4 แบบ, บันทึกชุดเอง
- ร้านเฟอร์นิเจอร์ 13 หมวด 34 ชิ้น (โมเดล Blender ทุกชิ้น), preview 3D, ราคาจาก config, กันซื้อซ้ำ
- Inventory: แท็บ/ฟิลเตอร์/เรียง, วาง/เก็บ/ขาย, ของส่วนตัว vs ส่วนกลาง
- จัดห้อง: ลาก (เมาส์/touch), หมุน 90°, ปุ่มลูกศร, ghost เขียว/แดงพร้อมเหตุผล, snap, ชน, วางบนโต๊ะ/ผนัง, เปลี่ยนสี, undo, คืนค่าทั้งหมด
- บ้าน L1 (ห้องเช่า + ห้องน้ำ), L2 (นั่งเล่น + ครัว), L3 (2 ชั้น + ระเบียง + บันได) — template เพิ่มได้โดยไม่แก้ระบบ
- ค่าเช่าทุก 7 วัน: แจ้งล่วงหน้า, จ่าย/จ่ายอัตโนมัติ, ประวัติ, ค้างได้ (ไม่ยึดของ), ไม่ซ้อนบิล
- เตรียมบ้านร่วม: ข้อมูลสมาชิกครบ, ออฟไลน์ -> เดินไปนอนเตียงตัวเอง, กลับมาออนไลน์ค่อยๆ ลุก, 1 เตียง 1 คน, ไม่มีเตียง -> มุมพัก (ตอนนี้เพื่อนร่วมบ้านเป็นแบบจำลองในเครื่อง)
- Save v2 + migration จาก v1 (สำรองเซฟเดิมไว้ที่ `cozy-life:save:v1`)

### Phase 3: Multiplayer & Shared Life — เสร็จแล้ว (ต้องมีโปรเจกต์ Supabase เพื่อเปิดบนเว็บจริง)
- บัญชี: สมัคร/เข้าสู่ระบบ/ออก/ลืมรหัสผ่าน, ชื่อผู้ใช้ไม่ซ้ำ, โปรไฟล์, นำข้อมูลเครื่องเข้าบัญชีได้ครั้งเดียว (เซฟ guest ไม่ถูกแตะ)
- เพื่อน: ค้นหา, ขอ/รับ/ปฏิเสธ/ยกเลิก, ลบ, บล็อก, ปิดเสียงแชท, สถานะ ออนไลน์/ออฟไลน์/บ้านร่วม/โฟกัส/พัก แบบ realtime
- คำเชิญ: ชวนจากรายชื่อเพื่อน, รหัส, ลิงก์ `?invite=CODE`; กันเชิญซ้ำ/บ้านเต็ม/หมดอายุ/อยู่หลายบ้าน, เจ้าของอนุมัติได้
- บ้านร่วม realtime: ตำแหน่ง/ท่าทาง/อีโมตผ่าน Broadcast (ไม่เขียน DB ทุกเฟรม), เฟอร์นิเจอร์/ค่าเช่า/กองกลางผ่านเซิร์ฟเวอร์
- ออฟไลน์: ตัวละครเดินไปนอนเตียงตัวเอง ห่มผ้า; กลับมาตื่นจากเตียงแล้วควบคุมได้; 1 ตัวละคร 1 ผู้ควบคุม
- ค่าเช่าร่วม (เท่ากัน/%/กำหนดเอง), กองกลางบ้าน, สิทธิ์สมาชิก, ประวัติการจัดของ, แชท (กรองคำ+rate limit), อีโมต 7 แบบ
- ทดสอบ: `npm run test:server` 80/80, `e2e/phase3.mjs` 53/53 (ผู้เล่น 3 บัญชี เบราว์เซอร์แยก), unit 60/60, Phase 1/2 E2E ยังผ่าน
- เปิดบนเว็บจริง: สร้างโปรเจกต์ Supabase → `supabase link` + `supabase db push` → ใส่ URL + anon key ใน `cozy/net-config.json`

### Phase 4: ชีวิตประจำวัน — เสร็จแล้ว (เล่นคนเดียว)
- แก้ช่องชื่องานหลุดโฟกัสทุกตัวอักษร (`Sheet` ใน `src/ui/kit.tsx` เคยดึงโฟกัสกลับทุกครั้งที่ render)
- ตัวนับแป้นพิมพ์ + แป้นพิมพ์บนจอ ตอนโฟกัสแบบทำงานคอม (`src/ui/KeyboardOverlay.tsx`) เก็บแค่จำนวนครั้ง ไม่เก็บว่ากดอะไร
  นับได้เฉพาะตอนพิมพ์ในหน้าเกม (เบราว์เซอร์มองไม่เห็นการพิมพ์ในโปรแกรมอื่น) จึงมีช่องจดงานให้พิมพ์ในเกม
- ตอนพักเลือกกิจกรรมได้: โทรศัพท์ ทีวี ดูหนัง/เล่นเกมในคอม วาดรูป หมากรุก ถักไหมพรม ทำสวนจิ๋ว อ่านหนังสือ งีบ
  วาดรูป/ถักไหมพรม/ทำสวนจิ๋ว ได้ของ (ภาพวาด ตุ๊กตาไหมพรม สวนในขวด) ไว้วางหรือขายเต็มราคา
- เฟอร์นิเจอร์ใหม่: ครัวไทย ครัวอังกฤษ (บ้านระดับ 2 ขึ้นไป) กระทะจีน เตาแก๊ส ตู้เย็นมินิ ทีวี โซฟาใหญ่ ขาตั้งวาดรูป โต๊ะหมากรุก มุมถักไหมพรม โต๊ะทำสวน บ้านสัตว์
- อาหาร: กิน 08:00 / 12:30 / 19:00 ทำจากของในตู้เย็นก่อน (ต้องมีเตา/กระทะ/เตาอบตามเมนู) ไม่มีจึงซื้ออาหารสำเร็จรูป
  ตั้งเมนู/ของที่ซื้อได้ ดูสารอาหาร 6 มื้อล่าสุด ขาดหมู่ไหนมีดีบัฟรางวัลโฟกัส กินครบได้บัฟ +10% (ตัวเลขทั้งหมดใน `src/config/life.ts`)
- สัตว์เลี้ยง หมา แมว เต่า งู นก (สูงสุด 2 ตัว) ต้องมีบ้านสัตว์ของชนิดนั้น อาหาร 1 ถุง = 1 ตัว 2 วัน แตะเพื่อเล่นด้วย
- ปิดระบบอาหารได้ในตั้งค่า, โหมดออนไลน์ยังไม่เปิดระบบนี้ (เหรียญออนไลน์อยู่ที่เซิร์ฟเวอร์)
- เซฟเก่า (v2) ย้ายเป็น v3 อัตโนมัติ ข้อมูลเดิมครบ ได้วันแรกกินฟรี

### ต่อไป
บ้าน/เสื้อผ้าเพิ่ม, Achievement + Gems, Events, ระบบชีวิตประจำวันในโหมดออนไลน์
