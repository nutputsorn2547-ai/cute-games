/**
 * Item catalog (furniture + decorations). `model` is the object name inside
 * public/models/furniture.glb (built by blender/furniture.py). Adding an item =
 * model it in Blender with that name + add one entry here; the shop, inventory,
 * placement rules and save format pick it up automatically.
 * Footprint is in metres before rotation (x = width, z = depth). Prices live
 * only here (the shop never hard-codes a number).
 */
export type ShopCategory =
  | 'beds' | 'desks' | 'chairs' | 'computers' | 'wardrobes' | 'sofas' | 'tables'
  | 'cabinets' | 'lighting' | 'plants' | 'decorations' | 'bathroom' | 'kitchen';

export const SHOP_CATEGORIES: { id: ShopCategory; label: string; icon: string }[] = [
  { id: 'beds', label: 'เตียง', icon: '🛏️' },
  { id: 'desks', label: 'โต๊ะทำงาน', icon: '🗂️' },
  { id: 'chairs', label: 'เก้าอี้', icon: '🪑' },
  { id: 'computers', label: 'คอมพิวเตอร์', icon: '💻' },
  { id: 'wardrobes', label: 'ตู้เสื้อผ้า', icon: '🚪' },
  { id: 'sofas', label: 'โซฟา', icon: '🛋️' },
  { id: 'tables', label: 'โต๊ะ', icon: '🍵' },
  { id: 'cabinets', label: 'ตู้/ชั้น', icon: '📚' },
  { id: 'lighting', label: 'โคมไฟ', icon: '💡' },
  { id: 'plants', label: 'ต้นไม้', icon: '🪴' },
  { id: 'decorations', label: 'ของตกแต่ง', icon: '🧸' },
  { id: 'bathroom', label: 'ห้องน้ำ', icon: '🛁' },
  { id: 'kitchen', label: 'ห้องครัว', icon: '🍳' },
];

/** Inventory tab an item belongs to. */
export type ItemKind = 'furniture' | 'decoration' | 'other';
/**
 * Where an item may go:
 *  floor   - stands on the floor, blocks other floor items and walking
 *  flat    - lies flat on the floor (rugs): characters and furniture may stand on it
 *  surface - sits on top of an item that has `surfaceTop` (desk, table, shelf)
 *  wall    - hangs on the back or left wall
 */
export type PlacementType = 'floor' | 'flat' | 'surface' | 'wall';

export interface InteractionPoint {
  /** local position of the character root (metres, model space) */
  pos: [number, number, number];
  /** local yaw the character faces (radians, 0 = model front / +Z) */
  yaw: number;
  /** where to stand before entering the pose (local) */
  approach: [number, number, number];
}

export interface FurnitureDef {
  id: string;
  name: string;
  model: string;
  category: ShopCategory;
  kind: ItemKind;
  price: number;
  footprint: [number, number];
  /** height of the model (used for wall items' vertical range and the ghost box) */
  height: number;
  placements: PlacementType[];
  /** items with a top others can be placed on: height of that top above the item origin */
  surfaceTop?: number;
  /** wall items: distance of the origin from the wall surface */
  wallOffset?: number;
  sit?: InteractionPoint;
  lie?: InteractionPoint;
  /** recolorable material names; the 1st gets the chosen colour, the rest a lighter tint */
  colorable?: string[];
  /** house level needed to buy it (bigger rooms unlock kitchens etc.) */
  minLevel?: number;
  /** a desk the character works at (seat is the closest chair) */
  workDesk?: boolean;
}

/** Colours offered for recolorable items. */
export const ITEM_COLORS = ['#ffb5c0', '#a8cfe0', '#b6dba0', '#f7d58b', '#c7b3e6', '#f2a983', '#ffffff', '#8c8590'];

/** Fraction of the paid price returned when selling (no full refunds = no free re-arranging exploits). */
export const SELL_RATIO = 0.5;

const SIT_CHAIR: InteractionPoint = { pos: [0, 0.25, 0.04], yaw: 0, approach: [0, 0, -0.62] };
const LIE_BED: InteractionPoint = { pos: [0, 0.8, 0.78], yaw: 0, approach: [1.05, 0, 0.1] };

const list: FurnitureDef[] = [
  // beds
  { id: 'bed', name: 'เตียงไม้นุ่มนิ่ม', model: 'bed', category: 'beds', kind: 'furniture', price: 150, footprint: [1.5, 2.0], height: 1.0, placements: ['floor'], lie: LIE_BED, colorable: ['Fabric', 'Fabric2'] },
  { id: 'bed_cloud', name: 'เตียงก้อนเมฆ', model: 'bed_cloud', category: 'beds', kind: 'furniture', price: 320, footprint: [1.5, 2.1], height: 1.2, placements: ['floor'], lie: { ...LIE_BED, pos: [0, 0.82, 0.8] }, colorable: ['Fabric', 'Fabric2'] },
  // desks
  { id: 'desk', name: 'โต๊ะทำงาน', model: 'desk', category: 'desks', kind: 'furniture', price: 100, footprint: [1.4, 0.7], height: 0.75, placements: ['floor'], surfaceTop: 0.75, workDesk: true },
  { id: 'desk_small', name: 'โต๊ะเล็กมินิมอล', model: 'desk_small', category: 'desks', kind: 'furniture', price: 70, footprint: [1.0, 0.6], height: 0.72, placements: ['floor'], surfaceTop: 0.72, workDesk: true },
  // chairs
  { id: 'chair', name: 'เก้าอี้เบาะชมพู', model: 'chair', category: 'chairs', kind: 'furniture', price: 60, footprint: [0.5, 0.5], height: 0.9, placements: ['floor'], sit: SIT_CHAIR, colorable: ['Fabric', 'Fabric2'] },
  { id: 'stool', name: 'สตูลกลม', model: 'stool', category: 'chairs', kind: 'furniture', price: 30, footprint: [0.45, 0.45], height: 0.5, placements: ['floor'], sit: { pos: [0, 0.26, 0], yaw: 0, approach: [0, 0, -0.55] }, colorable: ['Fabric'] },
  { id: 'armchair', name: 'อาร์มแชร์นุ่ม', model: 'armchair', category: 'chairs', kind: 'furniture', price: 160, footprint: [0.9, 0.85], height: 0.85, placements: ['floor'], sit: { pos: [0, 0.28, 0.02], yaw: 0, approach: [0, 0, 0.7] }, colorable: ['Sofa', 'Sofa2'] },
  // computers
  { id: 'computer', name: 'คอมพิวเตอร์', model: 'computer', category: 'computers', kind: 'furniture', price: 120, footprint: [0.7, 0.4], height: 0.6, placements: ['surface'] },
  { id: 'laptop', name: 'แล็ปท็อป', model: 'laptop', category: 'computers', kind: 'furniture', price: 200, footprint: [0.4, 0.3], height: 0.25, placements: ['surface'] },
  // wardrobes
  { id: 'wardrobe', name: 'ตู้เสื้อผ้า', model: 'wardrobe', category: 'wardrobes', kind: 'furniture', price: 140, footprint: [1.0, 0.6], height: 1.85, placements: ['floor'] },
  { id: 'dresser', name: 'ตู้ลิ้นชักพาสเทล', model: 'dresser', category: 'wardrobes', kind: 'furniture', price: 110, footprint: [0.95, 0.55], height: 0.9, placements: ['floor'], surfaceTop: 0.9, colorable: ['Paint', 'Paint2'] },
  // sofas
  { id: 'sofa', name: 'โซฟาฟ้า', model: 'sofa', category: 'sofas', kind: 'furniture', price: 180, footprint: [1.7, 0.8], height: 0.8, placements: ['floor'], sit: { pos: [0, 0.28, 0.05], yaw: 0, approach: [0, 0, 0.75] }, colorable: ['Sofa', 'Sofa2'] },
  { id: 'beanbag', name: 'บีนแบ็ก', model: 'beanbag', category: 'sofas', kind: 'furniture', price: 70, footprint: [0.85, 0.85], height: 0.6, placements: ['floor'], sit: { pos: [0, 0.14, 0.02], yaw: 0, approach: [0, 0, 0.65] }, colorable: ['Sofa', 'Sofa2'] },
  // tables
  { id: 'coffee_table', name: 'โต๊ะกาแฟ', model: 'coffee_table', category: 'tables', kind: 'furniture', price: 80, footprint: [1.0, 0.6], height: 0.42, placements: ['floor'], surfaceTop: 0.42 },
  { id: 'side_table', name: 'โต๊ะข้างกลม', model: 'side_table', category: 'tables', kind: 'furniture', price: 45, footprint: [0.45, 0.45], height: 0.55, placements: ['floor'], surfaceTop: 0.55 },
  { id: 'dining_table', name: 'โต๊ะกินข้าว', model: 'dining_table', category: 'tables', kind: 'furniture', price: 150, footprint: [1.4, 0.8], height: 0.75, placements: ['floor'], surfaceTop: 0.75, minLevel: 2 },
  // cabinets
  { id: 'bookshelf', name: 'ชั้นหนังสือ', model: 'bookshelf', category: 'cabinets', kind: 'furniture', price: 90, footprint: [0.9, 0.4], height: 1.1, placements: ['floor'], surfaceTop: 1.105 },
  { id: 'cabinet_low', name: 'ตู้เตี้ยสองบาน', model: 'cabinet_low', category: 'cabinets', kind: 'furniture', price: 85, footprint: [1.05, 0.47], height: 0.62, placements: ['floor'], surfaceTop: 0.62, colorable: ['Paint', 'Paint2'] },
  // lighting
  { id: 'lamp_desk', name: 'โคมไฟตั้งโต๊ะ', model: 'lamp_desk', category: 'lighting', kind: 'decoration', price: 35, footprint: [0.25, 0.25], height: 0.4, placements: ['surface'] },
  { id: 'floor_lamp', name: 'โคมไฟตั้งพื้น', model: 'floor_lamp', category: 'lighting', kind: 'decoration', price: 75, footprint: [0.45, 0.45], height: 1.56, placements: ['floor'] },
  // plants
  { id: 'plant', name: 'ต้นไม้ใบกลม', model: 'plant', category: 'plants', kind: 'decoration', price: 40, footprint: [0.5, 0.5], height: 0.85, placements: ['floor'] },
  { id: 'cactus', name: 'แคคตัสจิ๋ว', model: 'cactus', category: 'plants', kind: 'decoration', price: 25, footprint: [0.2, 0.2], height: 0.28, placements: ['surface'] },
  { id: 'plant_tall', name: 'ต้นไม้สูง', model: 'plant_tall', category: 'plants', kind: 'decoration', price: 65, footprint: [0.6, 0.6], height: 1.35, placements: ['floor'] },
  // decorations
  { id: 'rug', name: 'พรมวงรี', model: 'rug', category: 'decorations', kind: 'decoration', price: 50, footprint: [2.4, 1.8], height: 0.02, placements: ['flat'], colorable: ['Rug', 'Rug2'] },
  { id: 'rug_round', name: 'พรมกลมสามชั้น', model: 'rug_round', category: 'decorations', kind: 'decoration', price: 45, footprint: [1.6, 1.6], height: 0.02, placements: ['flat'], colorable: ['Rug', 'Rug2'] },
  { id: 'clock', name: 'นาฬิกาแขวน (เดินตามเวลาจริง)', model: 'clock', category: 'decorations', kind: 'decoration', price: 45, footprint: [0.45, 0.1], height: 0.45, placements: ['wall'], wallOffset: 0.04 },
  { id: 'frame', name: 'กรอบรูปทุ่งดอกไม้', model: 'frame', category: 'decorations', kind: 'decoration', price: 30, footprint: [0.5, 0.06], height: 0.4, placements: ['wall'], wallOffset: 0 },
  { id: 'teddy', name: 'ตุ๊กตาหมี', model: 'teddy', category: 'decorations', kind: 'decoration', price: 35, footprint: [0.25, 0.22], height: 0.32, placements: ['surface', 'floor'] },
  { id: 'mug', name: 'แก้วโกโก้', model: 'mug', category: 'decorations', kind: 'other', price: 10, footprint: [0.15, 0.15], height: 0.1, placements: ['surface'] },
  // bathroom
  { id: 'toilet', name: 'ชักโครก', model: 'toilet', category: 'bathroom', kind: 'furniture', price: 120, footprint: [0.5, 0.7], height: 0.85, placements: ['floor'] },
  { id: 'sink', name: 'อ่างล้างหน้า + กระจก', model: 'sink', category: 'bathroom', kind: 'furniture', price: 90, footprint: [0.65, 0.47], height: 1.7, placements: ['floor'], colorable: ['Paint', 'Paint2'] },
  { id: 'bathtub', name: 'อ่างอาบน้ำฟองฟู', model: 'bathtub', category: 'bathroom', kind: 'furniture', price: 260, footprint: [1.55, 0.8], height: 0.7, placements: ['floor'], minLevel: 2 },
  // kitchen
  { id: 'fridge', name: 'ตู้เย็นพาสเทล', model: 'fridge', category: 'kitchen', kind: 'furniture', price: 220, footprint: [0.7, 0.66], height: 1.72, placements: ['floor'], colorable: ['Paint', 'Paint2'], minLevel: 2 },
  { id: 'stove', name: 'เตาพร้อมเตาอบ', model: 'stove', category: 'kitchen', kind: 'furniture', price: 180, footprint: [0.95, 0.65], height: 1.05, placements: ['floor'], colorable: ['Paint', 'Paint2'], minLevel: 2 },
];

export const FURNITURE: Record<string, FurnitureDef> = Object.fromEntries(list.map(d => [d.id, d]));
export const FURNITURE_LIST = list;

/** Props the character holds (not placeable). */
export const PROPS = { mug: 'mug', book: 'book' } as const;

