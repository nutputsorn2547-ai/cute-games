import type { FurnitureDef, PlacementType } from '../../config/furniture';
import { SHOP_CATEGORIES } from '../../config/furniture';

export const PLACEMENT_LABEL: Record<PlacementType, string> = {
  floor: 'วางบนพื้น', flat: 'ปูบนพื้น', surface: 'วางบนโต๊ะ/ชั้น', wall: 'แขวนผนัง',
};
export const placementText = (d: FurnitureDef) => d.placements.map(p => PLACEMENT_LABEL[p]).join(' หรือ ');
export const sizeText = (d: FurnitureDef) => `${d.footprint[0].toFixed(2).replace(/\.?0+$/, '')} × ${d.footprint[1].toFixed(2).replace(/\.?0+$/, '')} ม.`;
const CRAFTED = { id: 'crafted', label: 'ทำเองตอนพัก', icon: '✨' } as const;
export const categoryOf = (d: FurnitureDef) => (d.crafted ? CRAFTED : SHOP_CATEGORIES.find(c => c.id === d.category)!);
export const fmtDate = (t: number) => new Date(t).toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: '2-digit' });
