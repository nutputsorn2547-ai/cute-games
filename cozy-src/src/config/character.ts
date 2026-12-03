/**
 * Character appearance + clothing catalog. Style ids map to mesh names in
 * public/models/character.glb (Hair_<id>, Top_<id>, Bottom_<id>, Shoes_<id>_L/R,
 * Eye_<id>_L/R, Brow_<id>_L/R, Mouth_<id>, Acc_<id>). Adding a style = model it in
 * blender/character.py + one entry here (with a price; 0 = owned from the start).
 */
export type GenderStyle = 'female' | 'male' | 'neutral';

export interface Appearance {
  name: string;
  gender: GenderStyle;
  body: 'round' | 'slim';
  skin: string;
  hairStyle: string;
  hairColor: string;
  eyeColor: string;
  eyeStyle: string;
  browStyle: string;
  browColor: string;
  mouthStyle: string;
  top: { style: string; color: string };
  bottom: { style: string; color: string };
  shoes: { style: string; color: string };
  /** 'None' = no accessory */
  accessory: { style: string; color: string };
}

export type ClothingSlot = 'hair' | 'top' | 'bottom' | 'shoes' | 'accessory';

export interface StyleDef {
  id: string;
  label: string;
  /** coins; 0 = owned by everyone from the start */
  price: number;
  /** genders this style is picked for when randomizing (all can still choose it) */
  random?: GenderStyle[];
  coversLegs?: boolean;
}

export const HAIR_STYLES: StyleDef[] = [
  { id: 'Short', label: 'สั้น', price: 0, random: ['male', 'neutral'] },
  { id: 'Bob', label: 'บ๊อบ', price: 0, random: ['female', 'neutral'] },
  { id: 'Bun', label: 'มวยผม', price: 0, random: ['female', 'neutral'] },
  { id: 'Long', label: 'ยาว', price: 0, random: ['female'] },
  { id: 'Twin', label: 'แกละสองข้าง', price: 60, random: ['female'] },
  { id: 'Spiky', label: 'ชี้ฟู', price: 60, random: ['male', 'neutral'] },
];
export const TOP_STYLES: StyleDef[] = [
  { id: 'TShirt', label: 'เสื้อยืด', price: 0 },
  { id: 'Shirt', label: 'เสื้อเชิ้ต', price: 0 },
  { id: 'Hoodie', label: 'ฮู้ดดี้', price: 0 },
  { id: 'Sweater', label: 'สเวตเตอร์หัวใจ', price: 80 },
];
export const BOTTOM_STYLES: StyleDef[] = [
  { id: 'Pants', label: 'กางเกงขายาว', price: 0, coversLegs: true },
  { id: 'Skirt', label: 'กระโปรง', price: 0, coversLegs: false, random: ['female', 'neutral'] },
  { id: 'Shorts', label: 'กางเกงขาสั้น', price: 50, coversLegs: false },
];
export const SHOE_STYLES: StyleDef[] = [
  { id: 'Sneaker', label: 'รองเท้าผ้าใบ', price: 0 },
  { id: 'Sandal', label: 'รองเท้าแตะ', price: 0 },
  { id: 'Boots', label: 'บูทอุ่นๆ', price: 70 },
];
export const ACCESSORY_STYLES: StyleDef[] = [
  { id: 'None', label: 'ไม่ใส่', price: 0 },
  { id: 'Glasses', label: 'แว่นกลม', price: 0 },
  { id: 'Bow', label: 'โบว์', price: 40, random: ['female', 'neutral'] },
  { id: 'Flower', label: 'กิ๊บดอกไม้', price: 30, random: ['female', 'neutral'] },
  { id: 'Beanie', label: 'หมวกไหมพรม', price: 60 },
  { id: 'Headphones', label: 'หูฟัง', price: 90 },
];
export const EYE_STYLES: StyleDef[] = [
  { id: 'Round', label: 'กลมโต', price: 0 },
  { id: 'Sparkle', label: 'วิบวับ', price: 0 },
  { id: 'Happy', label: 'ยิ้มตาปิด', price: 0 },
  { id: 'Sleepy', label: 'ง่วงๆ', price: 0 },
  { id: 'Cool', label: 'คม', price: 0 },
];
export const BROW_STYLES: StyleDef[] = [
  { id: 'Soft', label: 'โค้งนุ่ม', price: 0 },
  { id: 'Straight', label: 'ตรง', price: 0 },
  { id: 'Thick', label: 'หนา', price: 0 },
  { id: 'Worried', label: 'ตกนิดๆ', price: 0 },
];
export const MOUTH_STYLES: StyleDef[] = [
  { id: 'Smile', label: 'ยิ้มเล็ก', price: 0 },
  { id: 'Grin', label: 'ยิ้มกว้าง', price: 0 },
  { id: 'Open', label: 'อ้าปาก', price: 0 },
  { id: 'Cat', label: 'ปากแมว', price: 0 },
  { id: 'Flat', label: 'เฉยๆ', price: 0 },
];
export const GENDER_STYLES: { id: GenderStyle; label: string }[] = [
  { id: 'female', label: 'หญิง' },
  { id: 'male', label: 'ชาย' },
  { id: 'neutral', label: 'Neutral' },
];

export const SLOT_STYLES: Record<ClothingSlot, StyleDef[]> = {
  hair: HAIR_STYLES, top: TOP_STYLES, bottom: BOTTOM_STYLES, shoes: SHOE_STYLES, accessory: ACCESSORY_STYLES,
};
export const SLOT_LABEL: Record<ClothingSlot, string> = {
  hair: 'ทรงผม', top: 'เสื้อ', bottom: 'กางเกง/กระโปรง', shoes: 'รองเท้า', accessory: 'เครื่องประดับ',
};

/** Clothing ids are `<slot>:<style>`, e.g. "top:Sweater". */
export const clothingId = (slot: ClothingSlot, style: string) => `${slot}:${style}`;
export const STARTER_CLOTHING: string[] = (Object.keys(SLOT_STYLES) as ClothingSlot[])
  .flatMap(slot => SLOT_STYLES[slot].filter(s => s.price === 0).map(s => clothingId(slot, s.id)));
export function clothingDef(id: string): (StyleDef & { slot: ClothingSlot }) | null {
  const [slot, style] = id.split(':') as [ClothingSlot, string];
  const d = SLOT_STYLES[slot]?.find(s => s.id === style);
  return d ? { ...d, slot } : null;
}

/** Reserved clothing sets for later phases (pajamas, work, festival, special). */
export const OUTFIT_SETS_PLANNED = ['pajamas', 'work', 'festival', 'special'] as const;
export const OUTFIT_SLOTS_MAX = 6;

export const SKIN_TONES = ['#ffe4d2', '#ffd9c2', '#f2c09c', '#d9a07a', '#b07a55', '#7d5238'];
export const HAIR_COLORS = ['#3b2a26', '#6b4a3a', '#a8734f', '#e8c27a', '#f2a7b8', '#9fb7e8', '#f4f1ea'];
export const EYE_COLORS = ['#3b2a2a', '#5a3c2e', '#3d5a8a', '#3f7a5a', '#7a4a8a', '#8a5a2a'];
export const CLOTH_COLORS = ['#9ad1c3', '#ffb5c0', '#a8c8f0', '#f7d58b', '#c7b3e6', '#ffffff', '#5b5560', '#f29a7f', '#7088c4'];

export const DEFAULT_APPEARANCE: Appearance = {
  name: 'น้องโมจิ',
  gender: 'neutral',
  body: 'round',
  skin: '#ffd9c2',
  hairStyle: 'Bob',
  hairColor: '#6b4a3a',
  eyeColor: '#3b2a2a',
  eyeStyle: 'Round',
  browStyle: 'Soft',
  browColor: '#5a3c2e',
  mouthStyle: 'Smile',
  top: { style: 'Hoodie', color: '#9ad1c3' },
  bottom: { style: 'Pants', color: '#7088c4' },
  shoes: { style: 'Sneaker', color: '#ff9e9e' },
  accessory: { style: 'None', color: '#ff8fa3' },
};

export const NAME_MAX = 20;

/** Random look built only from items the player owns (never equips locked clothing). */
export function randomAppearance(base: Appearance, owned: Set<string>, rnd: () => number = Math.random): Appearance {
  const pick = <T,>(a: T[]): T => a[Math.floor(rnd() * a.length) % a.length];
  const gender = base.gender;
  const style = (slot: ClothingSlot) => {
    const all = SLOT_STYLES[slot].filter(s => owned.has(clothingId(slot, s.id)));
    const pref = all.filter(s => !s.random || s.random.includes(gender));
    return pick(pref.length ? pref : all).id;
  };
  return {
    ...base,
    body: rnd() < 0.5 ? 'round' : 'slim',
    skin: pick(SKIN_TONES),
    hairStyle: style('hair'),
    hairColor: pick(HAIR_COLORS),
    eyeColor: pick(EYE_COLORS),
    eyeStyle: pick(EYE_STYLES).id,
    browStyle: gender === 'male' ? pick(['Straight', 'Thick', 'Soft']) : pick(BROW_STYLES).id,
    browColor: pick(HAIR_COLORS.slice(0, 3)),
    mouthStyle: pick(MOUTH_STYLES).id,
    top: { style: style('top'), color: pick(CLOTH_COLORS) },
    bottom: { style: style('bottom'), color: pick(CLOTH_COLORS) },
    shoes: { style: style('shoes'), color: pick(CLOTH_COLORS) },
    accessory: { style: rnd() < 0.4 ? 'None' : style('accessory'), color: pick(CLOTH_COLORS) },
  };
}
