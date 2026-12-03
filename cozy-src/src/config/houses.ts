/**
 * House levels. Level 1 is playable in Phase 1; levels 2-3 are declared so the
 * save format and upgrade flow (Phase 2) have a stable shape.
 */
export interface PlacedFurniture {
  uid: string;
  defId: string;
  /** world position of the model origin (metres) */
  pos: [number, number, number];
  /** quarter turns around Y (0..3); yaw = q * 90 deg */
  q: number;
}

export interface HouseDef {
  level: number;
  name: string;
  model: string;
  /** walkable floor rectangle, metres: x from minX..maxX, z from minZ..maxZ */
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  cell: number;
  /** weekly rent in coins (Phase 2) */
  rent: number;
  upgradeCost: number;
  playable: boolean;
  defaultLayout: PlacedFurniture[];
}

export const HOUSES: HouseDef[] = [
  {
    level: 1,
    name: 'ห้องเช่าเล็กอบอุ่น',
    model: 'room_l1',
    bounds: { minX: -3, maxX: 3, minZ: -3, maxZ: 3 },
    cell: 0.5,
    rent: 200,
    upgradeCost: 0,
    playable: true,
    defaultLayout: [
      { uid: 'f-bed', defId: 'bed', pos: [-1.95, 0, -1.99], q: 0 },
      { uid: 'f-desk', defId: 'desk', pos: [-2.63, 0, 1.0], q: 1 },
      { uid: 'f-computer', defId: 'computer', pos: [-2.55, 0.75, 1.05], q: 1 },
      { uid: 'f-lamp', defId: 'lamp_desk', pos: [-2.75, 0.75, 0.45], q: 1 },
      { uid: 'f-mug', defId: 'mug', pos: [-2.45, 0.75, 1.55], q: 1 },
      { uid: 'f-chair', defId: 'chair', pos: [-1.95, 0, 1.0], q: 3 },
      { uid: 'f-shelf', defId: 'bookshelf', pos: [-0.3, 0, -2.78], q: 0 },
      { uid: 'f-wardrobe', defId: 'wardrobe', pos: [1.0, 0, -2.66], q: 0 },
      { uid: 'f-plant', defId: 'plant', pos: [2.4, 0, -2.55], q: 0 },
      { uid: 'f-rug', defId: 'rug', pos: [0.6, 0, 0.5], q: 0 },
      { uid: 'f-clock', defId: 'clock', pos: [-0.3, 1.85, -2.96], q: 0 },
    ],
  },
  {
    level: 2, name: 'ห้องพักขนาดกลาง (มีมุมนั่งเล่นและครัว)', model: 'room_l2',
    bounds: { minX: -4, maxX: 4, minZ: -3.5, maxZ: 3.5 }, cell: 0.5, rent: 350, upgradeCost: 1500, playable: false, defaultLayout: [],
  },
  {
    level: 3, name: 'บ้านสองชั้น', model: 'house_l3',
    bounds: { minX: -5, maxX: 5, minZ: -4, maxZ: 4 }, cell: 0.5, rent: 600, upgradeCost: 5000, playable: false, defaultLayout: [],
  },
];

export const houseByLevel = (level: number): HouseDef => HOUSES.find(h => h.level === level) ?? HOUSES[0];
