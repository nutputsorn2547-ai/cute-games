/**
 * Furniture catalog. `model` is the object name inside public/models/furniture.glb
 * (built by blender/furniture.py). Adding furniture = model it in Blender with that
 * name + add an entry here. Footprint is in metres before rotation (x = width, z = depth).
 */
export type FurnitureCategory = 'bed' | 'desk' | 'seat' | 'storage' | 'decor' | 'tabletop' | 'floor' | 'wall';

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
  category: FurnitureCategory;
  /** price in coins (shop arrives in Phase 2) */
  price: number;
  footprint: [number, number];
  /** blocks walking on the grid */
  blocks: boolean;
  /** placed on top of another item, not on the floor grid */
  surface?: boolean;
  sit?: InteractionPoint;
  lie?: InteractionPoint;
  /** material names the player may recolor (Phase 2) */
  colorable?: string[];
}

export const FURNITURE: Record<string, FurnitureDef> = {
  bed: {
    id: 'bed', name: 'เตียงไม้นุ่มนิ่ม', model: 'bed', category: 'bed', price: 150, footprint: [1.5, 2.0], blocks: true,
    lie: { pos: [0, 0.8, 0.78], yaw: 0, approach: [1.05, 0, 0.1] },
    colorable: ['Fabric', 'Fabric2'],
  },
  desk: { id: 'desk', name: 'โต๊ะทำงาน', model: 'desk', category: 'desk', price: 100, footprint: [1.4, 0.7], blocks: true },
  chair: {
    id: 'chair', name: 'เก้าอี้เบาะชมพู', model: 'chair', category: 'seat', price: 60, footprint: [0.5, 0.5], blocks: false,
    sit: { pos: [0, 0.25, 0.04], yaw: 0, approach: [0, 0, -0.62] },
    colorable: ['Fabric', 'Fabric2'],
  },
  computer: { id: 'computer', name: 'คอมพิวเตอร์', model: 'computer', category: 'tabletop', price: 120, footprint: [0.7, 0.4], blocks: false, surface: true },
  wardrobe: { id: 'wardrobe', name: 'ตู้เสื้อผ้า', model: 'wardrobe', category: 'storage', price: 140, footprint: [1.0, 0.6], blocks: true },
  bookshelf: { id: 'bookshelf', name: 'ชั้นหนังสือ', model: 'bookshelf', category: 'storage', price: 90, footprint: [0.9, 0.4], blocks: true },
  plant: { id: 'plant', name: 'ต้นไม้ใบกลม', model: 'plant', category: 'decor', price: 40, footprint: [0.5, 0.5], blocks: true },
  rug: { id: 'rug', name: 'พรมวงรี', model: 'rug', category: 'floor', price: 50, footprint: [2.4, 1.8], blocks: false, colorable: ['Rug', 'Rug2'] },
  lamp_desk: { id: 'lamp_desk', name: 'โคมไฟตั้งโต๊ะ', model: 'lamp_desk', category: 'tabletop', price: 35, footprint: [0.25, 0.25], blocks: false, surface: true },
  clock: { id: 'clock', name: 'นาฬิกาแขวน (เดินตามเวลาจริง)', model: 'clock', category: 'wall', price: 45, footprint: [0.45, 0.1], blocks: false, surface: true },
  mug: { id: 'mug', name: 'แก้วโกโก้', model: 'mug', category: 'tabletop', price: 10, footprint: [0.15, 0.15], blocks: false, surface: true },
  sofa: { id: 'sofa', name: 'โซฟาฟ้า', model: 'sofa', category: 'seat', price: 180, footprint: [1.7, 0.8], blocks: true, colorable: ['Sofa', 'Sofa2'] },
};

/** Props the character holds (not placeable). */
export const PROPS = { mug: 'mug', book: 'book' } as const;
