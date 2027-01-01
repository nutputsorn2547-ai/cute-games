'use strict';
// ชนิดชิ้นส่วน + การเดาจากชื่อเลเยอร์  (ฝั่งซ้าย/ขวาคำนวณจากตำแหน่งบนภาพ ไม่ต้องระบุ)
const VT = window.VT = window.VT || {};

// depth: ความนูนตอนหันหน้า (+ ยื่นมาด้านหน้า, - อยู่ด้านหลัง)
VT.PARTS = {
  face:               { label: 'ใบหน้า',          group: 'head', depth: 0,     color: '#f2b8a0', icon: 'face' },
  ear:                { label: 'หู / หูสัตว์ แบบสำเร็จ', group: 'head', depth: -0.25, color: '#f2b8a0', icon: 'ear' },
  // หูสัตว์แบบแยกชิ้น: ทุกชิ้นของข้างเดียวกันใช้กระดูกชุดเดียว จึงกระดิกพร้อมกัน
  ear_back:           { label: 'หูสัตว์: พื้นหลัง',      group: 'head', depth: -0.26, color: '#e0906a', icon: 'e_back' },
  ear_inner:          { label: 'หูสัตว์: ผนังด้านใน',    group: 'head', depth: -0.31, color: '#f2b8a0', icon: 'e_inner' },
  ear_fluff:          { label: 'หูสัตว์: ขนปุยฐานหู',    group: 'head', depth: -0.17, color: '#d9c8b4', icon: 'e_fluff' },
  ear_rim:            { label: 'หูสัตว์: ขอบด้านนอก',    group: 'head', depth: -0.24, color: '#e0906a', icon: 'e_rim' },
  eyewhite:           { label: 'ตาขาว',           group: 'eye',  depth: 0.12,  color: '#dfe8ff', icon: 'eyewhite' },
  eye_shade:          { label: 'เงาบนตาขาว',       group: 'eye',  depth: 0.13,  color: '#a99bd0', icon: 'eyewhite' },
  iris:               { label: 'ตาดำ / แววตา',     group: 'eye',  depth: 0.14,  color: '#6aa8ff', icon: 'iris' },
  lid_lower:          { label: 'เปลือกตาล่าง / ใต้ตา', group: 'eye', depth: 0.145, color: '#c98bb0', icon: 'lash' },
  lid_upper:          { label: 'เปลือกตาบน / ชั้นตา', group: 'eye', depth: 0.16,  color: '#c98bb0', icon: 'lash' },
  lash:               { label: 'ขนตาบน', group: 'eye', depth: 0.17,  color: '#8d6bb8', icon: 'lash' },
  lash_lower:         { label: 'ขนตาล่าง',     group: 'eye', depth: 0.15,  color: '#8d6bb8', icon: 'lash' },
  lash_strand:        { label: 'ขนตาช่อ / ขนตาเส้น (สะบัดได้)',  group: 'eye', depth: 0.18,  color: '#8d6bb8', icon: 'lash' },
  eye_shine:          { label: 'แสงในตา (ประกาย)',        group: 'eye', depth: 0.17,  color: '#8d6bb8', icon: 'iris' },
  eye_closed:         { label: 'ตาหลับปกติ (ถ้าวาดมา)', group: 'eye', depth: 0.15, color: '#8d6bb8', icon: 'closed' },
  eye_smile:          { label: 'ตาหลับยิ้ม (ถ้าวาดมา)', group: 'eye', depth: 0.15, color: '#8d6bb8', icon: 'smileeye' },
  brow:               { label: 'คิ้ว',             group: 'head', depth: 0.22,  color: '#a98b6a', icon: 'brow' },
  nose:               { label: 'จมูก',            group: 'head', depth: 0.34,  color: '#f09c86', icon: 'nose' },
  blush:              { label: 'แก้มแดง',          group: 'head', depth: 0.08,  color: '#ff9bb0', icon: 'blush' },
  mouth_smile_closed: { label: 'ปากยิ้ม ปิด',       group: 'mouth', depth: 0.16, color: '#ff7d8f', icon: 'm_sc' },
  mouth_grin:         { label: 'ปากยิ้มกว้าง หุบ',    group: 'mouth', depth: 0.16, color: '#ff7d8f', icon: 'm_grin' },
  mouth_smile_open:   { label: 'ปากยิ้ม เปิด',      group: 'mouth', depth: 0.16, color: '#ff7d8f', icon: 'm_so' },
  mouth_smile_wide:   { label: 'ปากยิ้ม เปิดกว้าง',  group: 'mouth', depth: 0.16, color: '#ff7d8f', icon: 'm_sw' },
  mouth_frown_closed: { label: 'ปากคว่ำ ปิด',       group: 'mouth', depth: 0.16, color: '#e2697c', icon: 'm_fc' },
  mouth_frown_open:   { label: 'ปากคว่ำ เปิด',      group: 'mouth', depth: 0.16, color: '#e2697c', icon: 'm_fo' },
  mouth_frown_wide:   { label: 'ปากคว่ำ เปิดกว้าง',  group: 'mouth', depth: 0.16, color: '#e2697c', icon: 'm_fw' },
  mouth_o:            { label: 'ปากตัวโอ',          group: 'mouth', depth: 0.16, color: '#ff7d8f', icon: 'm_o' },
  // ปากแบบแยกชิ้น (ดูการขยับใน mouth.js)
  mp_line_upper: { label: 'เส้นปากบน', group: 'mouth', depth: 0.16, color: '#ff7d8f', icon: 'p_line_upper' },
  mp_line_lower: { label: 'เส้นปากล่าง', group: 'mouth', depth: 0.16, color: '#ff7d8f', icon: 'p_line_lower' },
  mp_corner: { label: 'มุมปาก', group: 'mouth', depth: 0.16, color: '#ff7d8f', icon: 'p_corner' },
  mp_lip_upper: { label: 'ริมฝีปากบน', group: 'mouth', depth: 0.165, color: '#ff9bb0', icon: 'p_lip_upper' },
  mp_lip_lower: { label: 'ริมฝีปากล่าง', group: 'mouth', depth: 0.165, color: '#ff9bb0', icon: 'p_lip_lower' },
  mp_inside: { label: 'ด้านในปาก', group: 'mouth', depth: 0.16, color: '#c9525f', icon: 'p_inside' },
  mp_tongue: { label: 'ลิ้น', group: 'mouth', depth: 0.13, color: '#ff8f9c', icon: 'p_tongue' },
  mp_teeth_upper: { label: 'ฟันบน', group: 'mouth', depth: 0.14, color: '#dfe8ff', icon: 'p_teeth_upper' },
  mp_teeth_lower: { label: 'ฟันล่าง', group: 'mouth', depth: 0.14, color: '#dfe8ff', icon: 'p_teeth_lower' },
  fang:               { label: 'เขี้ยวเล็กที่ปาก',   group: 'mouth', depth: 0.215, color: '#d8c9b8', icon: 'p_teeth_upper' },
  tongue_out: { label: 'ลิ้นแลบ (ส่าย ห่อ ม้วนได้)', group: 'mouth', depth: 0.2, color: '#ff8f9c', icon: 'tongueout' },
  mp_molar_upper: { label: 'ฟันกรามบน (ด้านใน)', group: 'mouth', depth: 0.06, color: '#dfe8ff', icon: 'p_molar_upper' },
  mp_molar_lower: { label: 'ฟันกรามล่าง (ด้านใน)', group: 'mouth', depth: 0.06, color: '#dfe8ff', icon: 'p_molar_lower' },
  hair_front:         { label: 'ผมหน้า',           group: 'hair', depth: 0.48,  color: '#ffd76a', icon: 'hairf' },
  hair_side:          { label: 'ผมข้าง',           group: 'hair', depth: 0.2,   color: '#ffc94a', icon: 'hairs' },
  hair_ear:           { label: 'ผมหลังหู',         group: 'hair', depth: -0.25, color: '#eab53f', icon: 'hairs' },
  hair_back:          { label: 'ผมหลัง',           group: 'hair', depth: -0.6,  color: '#e0a93a', icon: 'hairb' },
  ahoge:              { label: 'ผมชี้ (อาโฮเกะ)',    group: 'hair', depth: 0.25,  color: '#ffe08f', icon: 'ahoge' },
  accessory:          { label: 'เครื่องประดับหัว',    group: 'head', depth: 0.45,  color: '#7ee0c0', icon: 'acc' },
  face_item:          { label: 'ของบนหน้า (แว่น หนวด หน้ากาก)', group: 'head', depth: 0.3, color: '#7ee0c0', icon: 'faceitem' },
  hat:                { label: 'หมวก',            group: 'head', depth: 0.42,  color: '#7ee0c0', icon: 'hat' },
  hat_back:           { label: 'หมวก: ส่วนที่อยู่หลังหัว', group: 'head', depth: -0.55, color: '#5fc4a6', icon: 'hatb' },
  // ห้อยกับอะไรก็ขยับตามสิ่งนั้น (ดู hangOn ใน rig.js)
  charm:              { label: 'ของห้อยประดับ (แกว่งได้)', group: 'hair', depth: 0.45, color: '#7ee0c0', icon: 'charm' },
  cord:               { label: 'เชือกห้อย / สายห้อย (แกว่งได้)', group: 'hair', depth: 0.45, color: '#7ee0c0', icon: 'cord' },
  // ติดกับชิ้นที่อยู่ข้างใต้ ขยับตามทั้งชิ้นโดยไม่บิดงอ (ดู stickOn ใน rig.js)
  deco:               { label: 'เครื่องประดับอื่น ๆ (ติดเสื้อผ้า/ตัว)', group: 'static', depth: 0, color: '#7ee0c0', icon: 'deco' },
  neck:               { label: 'คอ',              group: 'neck', depth: 0,     color: '#f2b8a0', icon: 'neck' },
  torso_upper:        { label: 'ลำตัวบน / อก',      group: 'limb', bone: 'chest',    depth: 0, color: '#9aa7c7', icon: 'body' },
  torso_mid:          { label: 'ลำตัวกลาง / เอว',    group: 'limb', bone: 'waist',    depth: 0, color: '#9aa7c7', icon: 'torsom' },
  torso_lower:        { label: 'ลำตัวล่าง / สะโพก',   group: 'limb', bone: 'hips',     depth: 0, color: '#9aa7c7', icon: 'torsol' },
  shoulder:           { label: 'ไหล่',             group: 'limb', bone: 'shoulder', depth: 0, color: '#b79cf0', icon: 'shoulder' },
  upperarm:           { label: 'แขนบน',            group: 'limb', bone: 'upperarm', depth: 0, color: '#b79cf0', icon: 'uarm' },
  forearm:            { label: 'แขนล่าง',          group: 'limb', bone: 'forearm',  depth: 0, color: '#b79cf0', icon: 'farm' },
  hand:               { label: 'มือ',              group: 'limb', bone: 'hand',     depth: 0, color: '#f2b8a0', icon: 'hand' },
  finger:             { label: 'นิ้ว',              group: 'limb', bone: 'finger',   depth: 0, color: '#f2b8a0', icon: 'finger' },
  thigh:              { label: 'ขาบน',             group: 'limb', bone: 'thigh',    depth: 0, color: '#7fc4d8', icon: 'thigh' },
  shin:               { label: 'ขาล่าง',           group: 'limb', bone: 'shin',     depth: 0, color: '#7fc4d8', icon: 'shin' },
  foot:               { label: 'เท้า / รองเท้า',      group: 'limb', bone: 'foot',     depth: 0, color: '#7fc4d8', icon: 'foot' },
  skirt:              { label: 'กระโปรง / ชายผ้า',    group: 'limb', bone: 'hips',     depth: 0, color: '#ff9fc4', icon: 'skirt' },
  coat:               { label: 'เสื้อคลุม / ผ้าคลุม (ชายพลิ้ว)', group: 'limb', bone: 'chest', depth: 0, color: '#8fb0ff', icon: 'coat' },
  // เสื้อผ้าฝั่งหลังตัว: วาดไว้หลังคอ/หลังตัว ทำให้ดูสวมอยู่จริง
  collar_back:        { label: 'ปกเสื้อด้านหลัง (อยู่หลังคอ)', group: 'limb', bone: 'chest', depth: 0, color: '#7f93bd', icon: 'collarb' },
  cloth_back:         { label: 'เสื้อผ้าด้านหลังตัว / ซับใน (ชายพลิ้ว)', group: 'limb', bone: 'chest', depth: 0, color: '#7f93bd', icon: 'clothb' },
  sleeve_back:        { label: 'แขนเสื้อด้านใน (อยู่หลังมือ)', group: 'limb', bone: 'forearm', depth: 0, color: '#9d86d6', icon: 'sleeveb' },
  tail:               { label: 'หางสัตว์',          group: 'limb', bone: 'hips',     depth: 0, color: '#ffb25c', icon: 'tail' },
  wing:               { label: 'ปีก (กระพือได้)',     group: 'limb', depth: 0, color: '#a9c8ff', icon: 'wing' },
  body:               { label: 'ลำตัว / เสื้อ / แขน',  group: 'body', depth: 0,     color: '#9aa7c7', icon: 'body' },
  stage_item:         { label: 'ของตั้งหน้าฉาก (ไมค์ โต๊ะ อยู่นิ่ง)', group: 'static', depth: 0, color: '#7ee0c0', icon: 'stand' },
  other:              { label: 'อื่น ๆ (อยู่นิ่ง)',    group: 'static', depth: 0,   color: '#888888', icon: 'other' },
};

// ชนิดที่มีฟิสิก
VT.HAIR_TYPES = ['hair_front', 'hair_side', 'hair_ear', 'hair_back', 'ahoge', 'ear', 'tail', 'skirt', 'charm', 'cord', 'coat', 'cloth_back', 'wing'];
// ชิ้นหูแยกใช้ค่าฟิสิกของหู
// ห้อยจากจุดบนสุด ทิ้งตัวลงตามแรงดึงดูดเสมอ
VT.isHang = (part) => part === 'charm' || part === 'cord';
// ผ้าชั้นนอกและผ้าฝั่งหลัง เกาะตัวแต่ไม่ใช่โครงร่างกาย
VT.OUTER = ['coat', 'collar_back', 'cloth_back', 'sleeve_back'];
// ต้องอยู่หลังชิ้นไหน (ใช้ย้ายลำดับให้ตอนกำหนดชนิดเอง)
VT.BEHIND = { collar_back: ['neck', 'torso_upper', 'torso_mid', 'body'], cloth_back: ['neck', 'torso_upper', 'torso_mid', 'torso_lower', 'body', 'thigh', 'shin', 'collar_back'], sleeve_back: ['forearm', 'hand', 'finger'] };
VT.tuckBehind = (model, layer) => {
  const L = model.layers, from = L.indexOf(layer), cx = VT.headFrame(model).cx, set = VT.BEHIND[layer.part];
  if (!set || from < 0) return false;
  const at = L.findIndex((l) => l !== layer && l.visible && set.includes(l.part) && (layer.part !== 'sleeve_back' || VT.sideOf(l, cx) === VT.sideOf(layer, cx)));
  if (at < 0 || from < at) return false;
  L.splice(from, 1); L.splice(at, 0, layer);
  return true;
};
VT.physType = (part) => (part.startsWith('ear_') ? 'ear' : part);
VT.isSoft = (part) => VT.HAIR_TYPES.includes(VT.physType(part));
// ชิ้นที่แยกซ้าย-ขวา
VT.PAIRED = ['mp_corner', 'eyewhite', 'eye_shade', 'iris', 'lid_upper', 'lid_lower', 'lash', 'lash_lower', 'lash_strand', 'eye_shine', 'eye_closed', 'eye_smile', 'brow', 'ear', 'ear_back', 'ear_inner', 'ear_fluff', 'ear_rim', 'shoulder', 'upperarm', 'forearm', 'sleeve_back', 'hand', 'thigh', 'shin', 'foot', 'charm', 'wing'];

VT.icon = function (key) {
  const s = (d, extra = '') => `<svg viewBox="0 0 40 40" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" ${extra}>${d}</svg>`;
  const I = {
    face: '<path d="M9 16c0-8 5-11 11-11s11 3 11 11c0 9-6 18-11 18S9 25 9 16z"/>',
    ear: '<path d="M14 15c0-12 16-11 14 0-1 6-7 7-6 13 0 7-9 7-9 1"/>',
    e_back: '<path d="M7 34C8 20 13 9 21 4c7 7 11 17 12 30z" fill="currentColor" fill-opacity=".35"/>',
    e_inner: '<path d="M7 34C8 20 13 9 21 4c7 7 11 17 12 30z" opacity=".3"/><path d="M14 32c0-9 3-15 7-19 4 5 6 11 6 19z" fill="currentColor" fill-opacity=".35"/>',
    e_fluff: '<path d="M9 22C11 14 15 8 21 4c5 5 8 11 10 18" opacity=".3"/><path d="M6 34l3-9 4 5 3-9 4 8 4-8 3 9 4-5 3 9z"/>',
    e_rim: '<path d="M7 34C8 20 13 9 21 4c7 7 11 17 12 30M13 34c1-10 4-17 8-21 4 4 6 11 6 21"/>',
    eyewhite: '<path d="M5 20c8-10 22-10 30 0-8 10-22 10-30 0z"/>',
    iris: '<circle cx="20" cy="20" r="11"/><circle cx="20" cy="20" r="4" fill="currentColor"/>',
    lash: '<path d="M5 24c7-12 23-12 30 0M9 18l-4-5M31 18l4-5M20 15V9"/>',
    closed: '<path d="M6 18c6 9 22 9 28 0"/>',
    smileeye: '<path d="M6 25c6-12 22-12 28 0"/>',
    brow: '<path d="M6 24c8-9 19-10 28-4"/>',
    nose: '<path d="M22 8l-5 19c2 3 6 3 8 1"/>',
    blush: '<path d="M9 24l4-8M18 24l4-8M27 24l4-8"/>',
    m_sc: '<path d="M9 17c5 8 17 8 22 0"/>',
    m_so: '<path d="M9 17c7 2 15 2 22 0-3 14-19 14-22 0z"/>',
    m_sw: '<path d="M5 13c9 3 21 3 30 0-3 23-27 23-30 0z"/>',
    m_fc: '<path d="M9 24c5-8 17-8 22 0"/>',
    m_fo: '<path d="M9 27c3-15 19-15 22 0-7-3-15-3-22 0z"/>',
    m_fw: '<path d="M6 31c3-26 25-26 28 0-9-4-19-4-28 0z"/>',
    m_o: '<ellipse cx="20" cy="20" rx="7" ry="10"/>',
    p_line_upper: '<path d="M6 17h28"/><path d="M8 26h24" opacity=".3"/>',
    p_line_lower: '<path d="M8 15h24" opacity=".3"/><path d="M6 24h28"/>',
    p_corner: '<path d="M4 14l5 6-3 5M36 14l-5 6 3 5"/><path d="M12 20h16" opacity=".3"/>',
    p_lip_upper: '<path d="M5 24c5-7 9-11 12-9l3 2 3-2c3-2 7 2 12 9-9-3-21-3-30 0z"/>',
    p_lip_lower: '<path d="M5 16c5 14 25 14 30 0-9 3-21 3-30 0z"/>',
    p_inside: '<path d="M6 14c9 3 19 3 28 0-2 20-26 20-28 0z" fill="currentColor" fill-opacity=".35"/>',
    p_tongue: '<path d="M11 32c-3-12 2-20 9-20s12 8 9 20M20 17v9"/>',
    p_teeth_upper: '<path d="M6 11h28v7c-2 5-6 5-7 0-1 5-6 5-7 0-1 5-6 5-7 0-1 5-5 5-7 0z"/>',
    p_teeth_lower: '<path d="M6 29h28v-7c-2-5-6-5-7 0-1-5-6-5-7 0-1-5-6-5-7 0-1-5-5-5-7 0z"/>',
    p_molar_upper: '<path d="M5 10h9v8c-1 5-3 1-4.500 1S6 23 5 18zM26 10h9v8c-1 5-3 1-4.500 1S27 23 26 18z"/>',
    p_molar_lower: '<path d="M5 30h9v-8c-1-5-3-1-4.500-1S6 17 5 22zM26 30h9v-8c-1-5-3-1-4.500-1S27 17 26 22z"/>',
    hairf: '<path d="M6 30C4 2 36 2 34 30l-5-12-4 7-4-10-5 11-4-7z"/>',
    hairs: '<path d="M14 5c-6 12 2 18-4 30 10-5 12-18 9-30zM26 5c6 12-2 18 4 30-10-5-12-18-9-30z"/>',
    hairb: '<path d="M10 34C2 14 8 4 20 4s18 10 10 30l-4-6-6 6-6-6z"/>',
    ahoge: '<path d="M18 34c-4-16 4-27 15-24-7 1-11 8-10 24"/>',
    acc: '<path d="M20 20L7 12v16zM20 20l13-8v16z"/><circle cx="20" cy="20" r="3"/>',
    hat: '<path d="M10 25C9 10 14 6 20 6s11 4 10 19"/><path d="M3 27c9-4 25-4 34 0-8 6-26 6-34 0z"/>',
    faceitem: '<path d="M4 14h32M7 14c0 10 11 10 11 0M22 14c0 10 11 10 11 0" fill="currentColor" fill-opacity=".35"/><path d="M10 31c4-5 8-4 10-1 2-3 6-4 10 1"/>',
    stand: '<rect x="15" y="3" width="10" height="15" rx="5" fill="currentColor" fill-opacity=".35"/><path d="M10 14c0 12 20 12 20 0M20 23v13M12 36h16"/>',
    hatb: '<path d="M10 25C9 10 14 6 20 6s11 4 10 19" opacity=".3"/><path d="M3 27c9-7 25-7 34 0"/>',
    charm: '<path d="M20 3v13"/><circle cx="20" cy="20" r="4"/><path d="M16 25l-3 11M20 25v12M24 25l3 11"/>',
    cord: '<path d="M12 4c3 8-4 14 0 22M28 4c-3 8 4 14 0 22"/><path d="M12 26v9M28 26v9" stroke-width="4"/>',
    coat: '<path d="M14 5l-9 29h11l4-22 4 22h11L26 5M14 5l6 7 6-7"/>',
    collarb: '<path d="M14 36c1-8 1-13 0-17M26 36c-1-8-1-13 0-17" opacity=".3"/><path d="M6 27C7 13 13 7 20 7s13 6 14 20c-4-6-8-9-14-9s-10 3-14 9z" fill="currentColor" fill-opacity=".35"/>',
    clothb: '<path d="M13 6h14l3 15H10z" opacity=".3"/><path d="M10 21L5 35c9-4 21-4 30 0l-5-14z" fill="currentColor" fill-opacity=".35"/>',
    sleeveb: '<path d="M15 20v14c0 4 10 4 10 0V20" opacity=".3"/><path d="M12 4L8 20c7 4 17 4 24 0L28 4"/><ellipse cx="20" cy="20" rx="12" ry="4" fill="currentColor" fill-opacity=".35"/>',
    tongueout: '<path d="M6 11c9 4 19 4 28 0"/><path d="M12 14v13c0 10 16 10 16 0V14M20 15v11"/>',
    deco: '<path d="M11 4v32h18V4M11 4l9 9 9-9" opacity=".3"/><path d="M20 15l2.500 5 5.500.8-4 3.900 1 5.500-5-2.600-5 2.600 1-5.500-4-3.900 5.500-.8z" fill="currentColor" fill-opacity=".35"/>',
    wing: '<path d="M5 31C6 16 16 6 35 6c-1 5-3 8-6 10 1 3-2 6-5 7 0 3-3 5-6 5-3 3-8 4-13 3zM12 25c4-5 8-8 14-10"/>',
    neck: '<path d="M14 6c1 12 0 20-5 27h22c-5-7-6-15-5-27"/>',
    body: '<path d="M6 35c1-18 6-22 14-22s13 4 14 22M20 13v10"/>',
    m_grin: '<path d="M4 15c6 13 26 13 32 0M4 15l-1-3M36 15l1-3"/>',
    torsom: '<path d="M10 6c5 10 3 18 1 28h18c-2-10-4-18 1-28"/>',
    torsol: '<path d="M10 8h20l5 24H23l-3-9-3 9H5z"/>',
    shoulder: '<path d="M6 32c0-18 14-24 28-22-2 12-10 20-28 22z"/>',
    uarm: '<path d="M22 5c8 2 9 6 7 9L19 34c-6 3-11-1-9-6L18 9c0-3 1-4 4-4z"/>',
    farm: '<path d="M14 5h11c2 8 0 18-3 29h-7C13 24 11 14 14 5z"/>',
    hand: '<path d="M12 34V14c0-3 4-3 4 0v6-13c0-3 4-3 4 0v12-14c0-3 4-3 4 0v14-10c0-3 4-3 4 0v16c0 6-3 9-8 9z"/>',
    finger: '<path d="M16 34V10c0-6 8-6 8 0v24M16 20h8"/>',
    thigh: '<path d="M10 5h16l-3 29h-9z"/>',
    shin: '<path d="M14 5h11c3 9 0 18-2 30h-6c-2-12-5-21-3-30z"/>',
    foot: '<path d="M14 7h9l1 16c10 2 12 5 11 10H12z"/>',
    skirt: '<path d="M13 8h14l8 25c-10 4-20 4-30 0zM17 9l-4 26M23 9l4 26"/>',
    tail: '<path d="M7 34c18 4 28-8 24-18-2-8 2-10 4-11-14-1-14 10-12 16 2 7-4 12-16 13z"/>',
    other: '<path d="M8 8h24v24H8z" stroke-dasharray="4 4"/>',
  };
  return s(I[key] || I.other);
};

VT.guessPart = function (name, path = '') {
  const own = VT.matchName(name);
  if (own) return own;
  return VT.matchName(path + ' ' + name) || 'other';
};

VT.matchName = function (raw) {
  const words = String(raw).toLowerCase();
  const n = words.replace(/[\s_\-.]+/g, '');
  const has = (re) => re.test(n);
  // ของบนหน้าและของตั้งหน้าฉาก
  if (!has(/ปลาหมึก|แมงกะพรุน|ผม|hair/) && has(/แว่น|หนวด|เครา(?!ะ)|หน้ากาก|ผ้าปิด(ตา|ปาก|จมูก)|glasses|goggle|mustache|moustache|beard|facemask|eyepatch/)) return 'face_item';
  if (has(/ไมค์|ไมโครโฟน|ขาตั้ง|microphone|micstand|podium/) || /(^|[\s_\-])mic($|[\s_\-\d])/.test(words)) return 'stage_item';
  // ปากแบบแยกชิ้น
  const below = has(/ล่าง|lower|bottom|下/), above = has(/บน|upper|top|上/), half = below ? 'lower' : 'upper';
  if (has(/ฟัน(?!เฟือง)|teeth|tooth|molar|歯/)) return (has(/กราม|molar|ซี่ด้านใน|ฟันใน|backteeth|奥歯/) ? 'mp_molar_' : 'mp_teeth_') + half;
  if (has(/เขี้ยวเล็ก|เขี้ยวน่ารัก|เขี้ยวที่ปาก|snaggle|yaeba|cutefang|littlefang|八重歯/)) return 'fang';
  if (has(/ลิ้นแลบ|แลบลิ้น|tongueout|longtongue/)) return 'tongue_out';
  if (has(/ลิ้น(?!ชัก)|tongue|舌/)) return 'mp_tongue';
  if (has(/มุมปาก|mouthcorner|cornermouth|lipcorner|口角/)) return 'mp_corner';
  if (has(/ในปาก|ช่องปาก|โพรงปาก|ปากด้านใน|ปากใน|mouth(inside|inner|interior|cavity|hole)|(inside|inner)(of)?(the)?mouth|口内|口中/)) return 'mp_inside';
  if (above !== below && has(/ริมฝีปาก|lip(?!s?line)|唇/)) return 'mp_lip_' + half;
  if (above !== below && has(/ปาก|mouth|口|lip/)) return 'mp_line_' + half;
  if (has(/ปาก|mouth|口|lip/)) {
    if (has(/ตัวโอ|โอ|moutho|ooh|お/) || /(^|[\s_\-])o($|[\s_\-\d])/.test(words)) return 'mouth_o';
    const frown = has(/คว่ำ|คว่ํา|บึ้ง|เศร้า|frown|sad|angry/);
    const wide = has(/กว้าง|wide|big/);
    const closed = has(/(^|[^เ])ปิด|หุบ|close|shut/);   // "เปิด" มีคำว่า "ปิด" ซ้อนอยู่
    const open = has(/เปิด|อ้า|open/);
    if (!frown && ((closed && wide) || has(/grin|ฉีกยิ้ม/))) return 'mouth_grin';
    const size = wide ? 'wide' : (closed ? 'closed' : (open ? 'open' : 'closed'));
    return `mouth_${frown ? 'frown' : 'smile'}_${size}`;
  }
  if (has(/ผมหลังหู|ผมหลังใบหู|hairbehindear|behindearhair|earhair/)) return 'hair_ear';
  // หูสัตว์แบบแยกชิ้น
  if ((has(/หู(?!ฟัง)|耳/) || /(^|[\s_\-])(animal|cat|fox|dog|bunny|rabbit|wolf)?ears?($|[\s_\-\d])/.test(words)) && !has(/ผม|hair|ต่างหู|ตุ้มหู|หูฟัง|earring|กระต่ายหู/)) {
    if (has(/ขน|ปุย|fluff|fur|tuft/)) return 'ear_fluff';
    if (has(/ขอบ|ด้านนอก|outer|outside|rim|edge/)) return 'ear_rim';
    if (has(/ผนัง|ด้านใน|ในหู|หูใน|ในใบหู|inner|inside/)) return 'ear_inner';
    if (has(/พื้นหลัง|พื้นหู|สีพื้น|ด้านหลัง|หลังหู|หลังใบหู|background|back|base/)) return 'ear_back';
  }
  if (has(/คิ้ว|brow|眉/)) return 'brow';
  if (has(/ตาหลับยิ้ม|หลับตายิ้ม|ตายิ้ม|eyesmile|smileeye|happyeye/)) return 'eye_smile';
  if (has(/หลับตา|ตาหลับ|eyeclose|closedeye/)) return 'eye_closed';
  if (has(/เงาตาขาว|เงาบนตา|เงาในตา|เงาตา|eyeshade|(eye)?white(s)?shad|sclerashad|shad(ow)?(on|of)?(eye)?white/)) return 'eye_shade';
  if (has(/ตาขาว|eyewhite|whiteofeye|sclera|白目/)) return 'eyewhite';
  if (has(/ตาดำ|ม่านตา|แววตา|ประกายตา|ลูกตา|iris|pupil|eyeball|eyehighlight|瞳/)) return 'iris';
  if (has(/แสงตา|แสงในตา|ประกาย|ไฮไลท์ตา|ไฮไลต์ตา|eyeshine|eyehighlight|catchlight/)) return 'eye_shine';
  if (has(/ขนตาเส้น|เส้นขนตา|ช่อขนตา|ขนตา.*ช่อ|lash(clump|cluster|tuft)|lashstrand|lashtip|strandlash/)) return 'lash_strand';
  if (has(/ขนตาล่าง|lowerlash|lashlower|bottomlash/)) return 'lash_lower';
  if (has(/ขนตา|เส้นตา|lash|eyeline|まつ/)) return 'lash';
  if (has(/เปลือกตาล่าง|หนังตาล่าง|ใต้ตา|lower(eye)?lid|(eye)?lidlower|bottom(eye)?lid|undereye|eyebag/)) return 'lid_lower';
  if (has(/เปลือกตา|หนังตา|ชั้นตา|eyelid|upperlid|lidupper|doublelid|eyefold|eyeshadow|二重/)) return 'lid_upper';
  // เสื้อผ้าฝั่งหลังตัว ต้องมาก่อนคำว่า คอ แขน เสื้อ
  if (!has(/ผม|hair|หมวก|hat|กระเป๋า|髪/)) {
    const rear = has(/ด้านหลัง|หลัง|ด้านใน|ซับใน|ข้างใน|back(?!ground|pack)|behind|inner|inside|lining/);
    if (rear && has(/ปก|คอเสื้อ|collar|neckline/)) return 'collar_back';
    if (rear && has(/แขนเสื้อ|ปลายแขน|sleeve|cuff/)) return 'sleeve_back';
    if (rear && !has(/คลุม|โค้[ทต]|แจ[็๊]?[คก]เก็ต|กระโปรง|skirt|coat|cape|cloak/) && has(/เสื้อ|ชุด|ซับใน|shirt|dress|cloth|outfit|lining|jacket|uniform/)) return 'cloth_back';
  }
  if (has(/อาโฮ|ahoge|ผมชี้|アホ毛/)) return 'ahoge';
  if (has(/ผมหน้า|หน้าม้า|bang|fronthair|hairfront|fringe|前髪/)) return 'hair_front';
  if (has(/ผมข้าง|จอน|sidehair|hairside|横髪/)) return 'hair_side';
  if (has(/ผมหลัง|หางม้า|ทวิน|backhair|hairback|ponytail|twintail|後ろ髪/)) return 'hair_back';
  if (!has(/รองเท้า|shoe/) && (has(/เชือก|สายห้อย|สายหูรูด|drawstring/) || /(^|[\s_\-])(cord|rope|string|lace)s?($|[\s_\-\d])/.test(words))) return 'cord';
  if (has(/ห้อย|พู่(?!กัน)|ระย้า|จี้|พวงกุญแจ|ต่างหู|ตุ้มหู|กระดิ่ง|charm|pendant|tassel|dangl|keychain|earring|イヤリング/)) return 'charm';
  if (!has(/ปีกหมวก|ปีกจมูก|ใต้ปีก/) && (has(/ปีก|翼|羽/) || /(^|[\s_\-])wings?($|[\s_\-\d])/.test(words) || has(/(angel|demon|dragon|bat|butterfly|fairy|left|right|back|front)wing/))) return 'wing';
  if (has(/เข็มกลัด|กระดุม|เข็มขัด|หัวเข็มขัด|เนคไท|เน็คไท|เนกไท|ไทด์|หูกระต่าย|สร้อย|กระเป๋า|สายสะพาย|กำไล|นาฬิกา|แหวน|ผ้าพันคอ|ป้ายชื่อ|ตรา|เหรียญ|(โบว์|โบ|ริบบิ้น|ลูกไม้|ดอกไม้|เครื่องประดับ|ของประดับ)(ที่|ติด|บน)?(เสื้อ|ชุด|อก|เอว|หลัง|กระโปรง|คอ|แขน|ขา|มือ|รองเท้า|ตัว|อื่น)|brooch|button|belt|buckle|necktie|bowtie|necklace|choker|pocket|badge|bracelet|wristwatch|scarf|handbag|backpack|medal|emblem|(body|cloth|clothes|dress|shirt|chest|waist)(accessory|ribbon|bow|ornament)|otheraccessor|deco(ration)?$/) || /(^|[\s_\-])(tie|bag|ring|deco|ornament|watch)s?($|[\s_\-\d])/.test(words)) return 'deco';
  if (has(/หมวก|beret|帽/) || /(^|[\s_\-])(hat|cap|hood)s?($|[\s_\-\d])/.test(words)) return has(/หลัง|back|ใต้ปีก|ด้านใน|inside/) ? 'hat_back' : 'hat';
  if (has(/หูฟัง|โบว์|ริบบิ้น|กิ๊บ|มงกุฎ|เครื่องประดับ|ribbon|accessory|headphone|crown|hairpin/)) return 'accessory';
  if (has(/ผม|hair|髪/)) return 'hair_front';
  if (has(/หาง(?!ม้า|ตา|คิ้ว)|tail|尻尾/)) return 'tail';
  if (!has(/แขน|sleeve/) && (has(/เสื้อคลุม|ผ้าคลุม|เสื้อโค้ต|โค้ท|โค้ต|แจ็คเก็ต|แจ็กเก็ต|overcoat|trenchcoat|labcoat|cloak|jacket/) || /(^|[\s_\-])(coat|cape|robe)s?($|[\s_\-\d])/.test(words))) return 'coat';
  if (has(/กระโปรง|skirt|ชายเสื้อ/)) return 'skirt';
  if (has(/นิ้ว|finger|thumb/)) return 'finger';
  if (has(/แขนล่าง|แขนท่อนล่าง|แขนเสื้อล่าง|forearm|lowerarm/)) return 'forearm';
  if (has(/แขนบน|แขนท่อนบน|แขนเสื้อ|ต้นแขน|upperarm|sleeve/)) return 'upperarm';
  if (has(/ไหล่|shoulder/)) return 'shoulder';
  if (has(/มือ|hand/)) return 'hand';
  if (has(/ถุงเท้า|ขาล่าง|น่อง|แข้ง|shin|lowerleg|sock/)) return 'shin';
  if (has(/เท้า|foot|shoe|boot/)) return 'foot';
  if (has(/ต้นขา|ขาบน|thigh|upperleg/)) return 'thigh';
  if (has(/ลำตัวบน|ตัวบน|หน้าอก|chest|uppertorso|upperbody|คอเสื้อ|ปกเสื้อ|collar/)) return 'torso_upper';
  if (has(/ลำตัวกลาง|ตัวกลาง|เอว|waist|midtorso/)) return 'torso_mid';
  if (has(/ลำตัวล่าง|ตัวล่าง|สะโพก|กางเกง|hips|pelvis|lowertorso|pants/)) return 'torso_lower';
  if (has(/แขน|arm(?!or)/)) return 'upperarm';
  if (has(/ขา(?!ว)|leg/)) return 'thigh';
  if (has(/จมูก|nose|鼻/)) return 'nose';
  if (has(/แก้ม|blush|cheek/)) return 'blush';
  if (has(/คอ|neck|首/)) return 'neck';
  if (has(/ผมหลังหู|ผมหลังใบหู|หลังหู|hairbehindear|behindearhair|earhair/)) return 'hair_ear';
  if (has(/หู|耳/) || /(^|[\s_\-])ears?($|[\s_\-\d])/.test(words)) return 'ear';
  if (has(/ลำตัว|เสื้อ|ชุด|body|torso|cloth|shirt|dress|体/)) return 'body';
  if (has(/ใบหน้า|หน้า|หัว|face|head|顔/)) return 'face';
  if (has(/ตัว/)) return 'body';
  return null;
};
