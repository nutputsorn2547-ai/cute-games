/**
 * House templates. Geometry (floors, walls, partitions, zones, stairs) comes from
 * houseShapes.json, which blender/house.py also reads to build the model, so the
 * rules and the visuals always match. A new house = add a key to the JSON, run
 * `npm run models`, add one entry below. No system code changes.
 */
import shapes from './houseShapes.json';
import type { Rect } from '../core/grid';

export interface WindowShape { wall: 'left' | 'back'; at: number; width: number }
export interface Partition extends Rect { height: number }
export interface Zone extends Rect { type: 'bathroom' | 'kitchen' | 'balcony' }
export interface FloorShape {
  elevation: number;
  bounds: Rect;
  wallHeight: number;
  windows: WindowShape[];
  partitions: Partition[];
  zones: Zone[];
  railings: Rect[];
  holes: Rect[];
}
export interface StairsShape {
  bottom: { floor: number; x: number; z: number };
  top: { floor: number; x: number; z: number };
  /** footprint on the lower floor (blocks walking and furniture) */
  block: Rect;
  /** walk path from bottom landing to top landing, [x, y, z] */
  path: [number, number, number][];
}
export interface RestSpot { floor: number; x: number; z: number }

/** A furniture piece a house template provides. `parent` = index of the item it stands on. */
export interface TemplateItem { itemId: string; floor: number; pos: [number, number, number]; q: number; parent?: number }

export interface HouseDef {
  level: number;
  templateId: 'l1' | 'l2' | 'l3';
  name: string;
  description: string;
  model: string;
  cell: number;
  /** rent per period (ECONOMY.rent.periodDays) in coins */
  rent: number;
  /** coins to move here (paid once) */
  upgradeCost: number;
  /** max residents (beds are still needed for each) */
  capacity: number;
  floors: FloorShape[];
  stairs: StairsShape | null;
  restSpots: RestSpot[];
  /** fixtures that belong to the house (bathroom, kitchen). Left behind when moving out. */
  fixtures: TemplateItem[];
  /** starting furniture of a brand-new save (only the first house) */
  starter: TemplateItem[];
}

type ShapeJson = { floors: FloorShape[]; stairs: StairsShape | null; restSpots: RestSpot[] };
const S = shapes as unknown as Record<'l1' | 'l2' | 'l3', ShapeJson>;

export const HOUSES: HouseDef[] = [
  {
    level: 1, templateId: 'l1', name: 'ห้องเช่าเล็กอบอุ่น', model: 'room_l1', cell: 0.5,
    description: 'ห้องนอน + มุมโต๊ะทำงาน + ห้องน้ำพื้นฐาน',
    rent: 200, upgradeCost: 0, capacity: 2, ...S.l1,
    fixtures: [
      { itemId: 'toilet', floor: 0, pos: [2.6, 0, -2.62], q: 0 },
      { itemId: 'sink', floor: 0, pos: [2.0, 0, -2.75], q: 0 },
    ],
    starter: [
      { itemId: 'bed', floor: 0, pos: [-1.95, 0, -1.99], q: 0 },
      { itemId: 'desk', floor: 0, pos: [-2.63, 0, 1.0], q: 1 },
      { itemId: 'computer', floor: 0, pos: [-2.55, 0.75, 1.05], q: 1, parent: 1 },
      { itemId: 'lamp_desk', floor: 0, pos: [-2.75, 0.75, 0.45], q: 1, parent: 1 },
      { itemId: 'mug', floor: 0, pos: [-2.45, 0.75, 1.55], q: 1, parent: 1 },
      { itemId: 'chair', floor: 0, pos: [-1.95, 0, 1.0], q: 3 },
      { itemId: 'bookshelf', floor: 0, pos: [-0.3, 0, -2.78], q: 0 },
      { itemId: 'wardrobe', floor: 0, pos: [1.0, 0, -2.66], q: 0 },
      { itemId: 'plant', floor: 0, pos: [2.55, 0, -1.2], q: 0 },
      { itemId: 'rug', floor: 0, pos: [0.6, 0, 0.5], q: 0 },
      { itemId: 'clock', floor: 0, pos: [-0.3, 1.85, -2.96], q: 0 },
    ],
  },
  {
    level: 2, templateId: 'l2', name: 'ห้องพักขนาดกลาง', model: 'room_l2', cell: 0.5,
    description: 'มุมนั่งเล่น + ห้องครัว + ห้องน้ำ วางเฟอร์นิเจอร์ได้มากขึ้น',
    rent: 350, upgradeCost: 1500, capacity: 3, ...S.l2,
    fixtures: [
      { itemId: 'toilet', floor: 0, pos: [-3.6, 0, -3.1], q: 0 },
      { itemId: 'sink', floor: 0, pos: [-2.85, 0, -3.25], q: 0 },
      { itemId: 'fridge', floor: 0, pos: [3.6, 0, -3.15], q: 0 },
      { itemId: 'stove', floor: 0, pos: [2.6, 0, -3.17], q: 0 },
      { itemId: 'dining_table', floor: 0, pos: [2.7, 0, -1.0], q: 0 },
      { itemId: 'stool', floor: 0, pos: [2.7, 0, -0.2], q: 2 },
    ],
    starter: [],
  },
  {
    level: 3, templateId: 'l3', name: 'บ้านสองชั้นมีระเบียง', model: 'house_l3', cell: 0.5,
    description: 'สองชั้น หลายห้องนอน ระเบียง และพื้นที่ส่วนกลางชั้นล่าง',
    rent: 600, upgradeCost: 5000, capacity: 4, ...S.l3,
    fixtures: [
      { itemId: 'toilet', floor: 0, pos: [4.6, 0, -3.6], q: 0 },
      { itemId: 'sink', floor: 0, pos: [3.7, 0, -3.75], q: 0 },
      { itemId: 'bathtub', floor: 0, pos: [4.15, 0, -2.6], q: 0 },
      { itemId: 'fridge', floor: 0, pos: [-0.1, 0, -3.65], q: 0 },
      { itemId: 'stove', floor: 0, pos: [0.9, 0, -3.67], q: 0 },
      { itemId: 'cabinet_low', floor: 0, pos: [2.2, 0, -3.76], q: 0 },
      { itemId: 'dining_table', floor: 0, pos: [1.0, 0, -1.6], q: 0 },
      { itemId: 'stool', floor: 0, pos: [0.6, 0, -0.85], q: 2 },
      { itemId: 'stool', floor: 0, pos: [1.4, 0, -0.85], q: 2 },
      { itemId: 'sofa', floor: 0, pos: [-1.8, 0, 3.4], q: 2 },
      { itemId: 'coffee_table', floor: 0, pos: [-1.8, 0, 2.2], q: 0 },
      { itemId: 'beanbag', floor: 1, pos: [2.0, 2.9, 3.0], q: 0 },
      { itemId: 'plant', floor: 1, pos: [4.5, 2.9, 3.5], q: 0 },
    ],
    starter: [],
  },
];

export const houseByLevel = (level: number): HouseDef => HOUSES.find(h => h.level === level) ?? HOUSES[0];
export const floorArea = (h: HouseDef) =>
  h.floors.reduce((a, f) => a + (f.bounds.maxX - f.bounds.minX) * (f.bounds.maxZ - f.bounds.minZ)
    - f.holes.reduce((s, r) => s + (r.maxX - r.minX) * (r.maxZ - r.minZ), 0), 0);
