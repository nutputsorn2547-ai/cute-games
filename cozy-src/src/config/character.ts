/**
 * Character appearance options. Style ids map to mesh names in
 * public/models/character.glb (Hair_<id>, Top_<id>, Bottom_<id>, Shoes_<id>_L/R).
 * The full Character Creator / Wardrobe UI is Phase 2; Phase 1 ships the data
 * model, the default look and quick colour changes.
 */
export interface Appearance {
  name: string;
  body: 'round' | 'slim';
  skin: string;
  hairStyle: string;
  hairColor: string;
  eyeColor: string;
  browColor: string;
  top: { style: string; color: string };
  bottom: { style: string; color: string };
  shoes: { style: string; color: string };
}

export const HAIR_STYLES = [
  { id: 'Short', label: 'สั้น' },
  { id: 'Bob', label: 'บ๊อบ' },
  { id: 'Bun', label: 'มวยผม' },
  { id: 'Long', label: 'ยาว' },
];
export const TOP_STYLES = [
  { id: 'TShirt', label: 'เสื้อยืด' },
  { id: 'Shirt', label: 'เสื้อเชิ้ต' },
  { id: 'Hoodie', label: 'ฮู้ดดี้' },
];
export const BOTTOM_STYLES = [
  { id: 'Pants', label: 'กางเกงขายาว', coversLegs: true },
  { id: 'Skirt', label: 'กระโปรง', coversLegs: false },
];
export const SHOE_STYLES = [
  { id: 'Sneaker', label: 'รองเท้าผ้าใบ' },
  { id: 'Sandal', label: 'รองเท้าแตะ' },
];
/** Reserved clothing sets for later phases (pajamas, work, festival, special). */
export const OUTFIT_SETS_PLANNED = ['pajamas', 'work', 'festival', 'special'] as const;

export const SKIN_TONES = ['#ffe4d2', '#ffd9c2', '#f2c09c', '#d9a07a', '#b07a55', '#7d5238'];
export const HAIR_COLORS = ['#3b2a26', '#6b4a3a', '#a8734f', '#e8c27a', '#f2a7b8', '#9fb7e8', '#f4f1ea'];
export const CLOTH_COLORS = ['#9ad1c3', '#ffb5c0', '#a8c8f0', '#f7d58b', '#c7b3e6', '#ffffff', '#5b5560', '#f29a7f'];

export const DEFAULT_APPEARANCE: Appearance = {
  name: 'น้องโมจิ',
  body: 'round',
  skin: '#ffd9c2',
  hairStyle: 'Bob',
  hairColor: '#6b4a3a',
  eyeColor: '#3b2a2a',
  browColor: '#5a3c2e',
  top: { style: 'Hoodie', color: '#9ad1c3' },
  bottom: { style: 'Pants', color: '#7088c4' },
  shoes: { style: 'Sneaker', color: '#ff9e9e' },
};

export const NAME_MAX = 20;
