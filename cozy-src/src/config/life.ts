/**
 * Daily life (Phase 4): food, nutrition, pets, break activities and crafting.
 * Every number the life rules use lives here (prices, meal times, nutrition targets,
 * debuffs, pet costs) so balancing never means hunting through rule or UI code.
 */
import type { CookTool, LeisureId, PetSpecies } from './furniture';

// ---------------------------------------------------------------- food
export type FoodGroup = 'carb' | 'protein' | 'veg' | 'fruit';
export const FOOD_GROUPS: FoodGroup[] = ['carb', 'protein', 'veg', 'fruit'];
export const GROUP_INFO: Record<FoodGroup, { label: string; icon: string }> = {
  carb: { label: 'ข้าว-แป้ง', icon: '🍚' },
  protein: { label: 'โปรตีน', icon: '🍗' },
  veg: { label: 'ผัก', icon: '🥦' },
  fruit: { label: 'ผลไม้', icon: '🍎' },
};
export type Servings = Partial<Record<FoodGroup, number>>;

export interface Ingredient { id: string; name: string; icon: string; price: number }
/** Groceries (1 = one portion). Kept in the fridge. */
export const INGREDIENTS: Ingredient[] = [
  { id: 'rice', name: 'ข้าวหอมมะลิ', icon: '🍚', price: 3 },
  { id: 'noodle', name: 'เส้นก๋วยเตี๋ยว', icon: '🍜', price: 3 },
  { id: 'bread', name: 'ขนมปัง', icon: '🍞', price: 3 },
  { id: 'egg', name: 'ไข่ไก่', icon: '🥚', price: 3 },
  { id: 'chicken', name: 'อกไก่', icon: '🍗', price: 5 },
  { id: 'pork', name: 'หมูสับ', icon: '🥓', price: 5 },
  { id: 'fish', name: 'ปลา', icon: '🐟', price: 6 },
  { id: 'tofu', name: 'เต้าหู้', icon: '🧈', price: 3 },
  { id: 'veg', name: 'ผักรวม', icon: '🥬', price: 3 },
  { id: 'basil', name: 'ใบกะเพรา', icon: '🌿', price: 2 },
  { id: 'fruit', name: 'ผลไม้ตามฤดู', icon: '🍎', price: 4 },
  { id: 'milk', name: 'นมสด', icon: '🥛', price: 3 },
];
export const INGREDIENT: Record<string, Ingredient> = Object.fromEntries(INGREDIENTS.map(i => [i.id, i]));

export interface Recipe {
  id: string;
  name: string;
  icon: string;
  needs: Record<string, number>;
  /** equipment that must be placed in the house (any item providing it) */
  tools: CookTool[];
  groups: Servings;
}
export const RECIPES: Recipe[] = [
  { id: 'kaprao', name: 'ผัดกะเพราหมูไข่ดาว', icon: '🍳', needs: { rice: 1, pork: 1, basil: 1, egg: 1 }, tools: ['heat', 'wok'], groups: { carb: 1, protein: 2, veg: 1 } },
  { id: 'kuayteow', name: 'ก๋วยเตี๋ยวไก่', icon: '🍜', needs: { noodle: 1, chicken: 1, veg: 1 }, tools: ['heat'], groups: { carb: 1, protein: 1, veg: 1 } },
  { id: 'khaotom', name: 'ข้าวต้มปลา', icon: '🥣', needs: { rice: 1, fish: 1, veg: 1 }, tools: ['heat'], groups: { carb: 1, protein: 1, veg: 1 } },
  { id: 'tomjued', name: 'ข้าว + ต้มจืดเต้าหู้', icon: '🍲', needs: { rice: 1, tofu: 1, veg: 1 }, tools: ['heat'], groups: { carb: 1, protein: 1, veg: 1 } },
  { id: 'khaopad', name: 'ข้าวผัดไข่', icon: '🍛', needs: { rice: 1, egg: 1 }, tools: ['heat'], groups: { carb: 1, protein: 1 } },
  { id: 'padpak', name: 'ข้าว + ผัดผักรวม', icon: '🥗', needs: { rice: 1, veg: 2 }, tools: ['heat', 'wok'], groups: { carb: 1, veg: 2 } },
  { id: 'english', name: 'อิงลิชเบรกฟาสต์', icon: '🍳', needs: { bread: 1, egg: 1, pork: 1, veg: 1 }, tools: ['heat', 'oven'], groups: { carb: 1, protein: 2, veg: 1 } },
  { id: 'sandwich', name: 'แซนด์วิชไข่', icon: '🥪', needs: { bread: 1, egg: 1 }, tools: [], groups: { carb: 1, protein: 1 } },
  { id: 'cereal', name: 'นม + ผลไม้', icon: '🥛', needs: { milk: 1, fruit: 1 }, tools: [], groups: { protein: 1, fruit: 1 } },
];
export const RECIPE: Record<string, Recipe> = Object.fromEntries(RECIPES.map(r => [r.id, r]));

/** Bought ready-made when nothing can be cooked (costs coins at that moment). */
export interface Takeaway { id: string; name: string; icon: string; price: number; groups: Servings }
export const TAKEAWAYS: Takeaway[] = [
  { id: 'noodle_cup', name: 'บะหมี่กึ่งสำเร็จรูป', icon: '🍜', price: 4, groups: { carb: 1 } },
  { id: 'khaomankai', name: 'ข้าวมันไก่', icon: '🍗', price: 8, groups: { carb: 1, protein: 1 } },
  { id: 'veg_box', name: 'ข้าวกล่องผักรวม', icon: '🥗', price: 8, groups: { carb: 1, veg: 2 } },
  { id: 'kaprao_box', name: 'ข้าวกะเพราไก่ไข่ดาว', icon: '🍳', price: 10, groups: { carb: 1, protein: 2, veg: 1 } },
  { id: 'somtam', name: 'ส้มตำ + ไก่ย่าง + ข้าวเหนียว', icon: '🥭', price: 12, groups: { carb: 1, protein: 1, veg: 1, fruit: 1 } },
  { id: 'fruit_cup', name: 'ผลไม้รวม', icon: '🍉', price: 6, groups: { fruit: 1 } },
];
export const TAKEAWAY: Record<string, Takeaway> = Object.fromEntries(TAKEAWAYS.map(t => [t.id, t]));

/** Meal times (local clock). The character eats at each one it is around for. */
export const MEALS = [
  { hour: 8, minute: 0, label: 'มื้อเช้า' },
  { hour: 12, minute: 30, label: 'มื้อกลางวัน' },
  { hour: 19, minute: 0, label: 'มื้อเย็น' },
] as const;

export const LIFE = {
  /** first day after moving in: meals come from home for free (time to set things up) */
  graceMs: 24 * 60 * 60 * 1000,
  /** away longer than this many meals: only the latest ones are settled (no pile of bills, no penalty) */
  catchUpMeals: 3,
  /** meal history kept */
  mealLog: 30,
  /** nutrition is judged over the last N meal times (2 days) */
  window: 6,
  /** servings needed over that window */
  targets: { carb: 4, protein: 4, veg: 3, fruit: 1 } as Record<FoodGroup, number>,
  /** effects on the focus reward + the character */
  effects: {
    hungry: { label: 'หิวโซ', icon: '😵', reward: -0.3, hint: 'อดข้าวมาหลายมื้อ เดินช้าลงและรางวัลโฟกัสลดลง 30%' },
    weak: { label: 'อ่อนแรง', icon: '🥱', reward: -0.1, hint: 'ขาดโปรตีน (เนื้อสัตว์ ไข่ เต้าหู้ นม) รางวัลโฟกัส -10%' },
    vitamin: { label: 'ไม่สดชื่น', icon: '🤧', reward: -0.1, hint: 'ขาดผักหรือผลไม้ รางวัลโฟกัส -10%' },
    lowEnergy: { label: 'ไม่มีแรง', icon: '😪', reward: -0.1, hint: 'ขาดข้าว-แป้ง รางวัลโฟกัส -10%' },
    healthy: { label: 'สุขภาพดี', icon: '✨', reward: 0.1, hint: 'กินครบทุกมื้อ ครบ 4 หมู่ รางวัลโฟกัส +10%' },
  },
  minRewardFactor: 0.5,
} as const;
export type EffectId = keyof typeof LIFE.effects;

// ---------------------------------------------------------------- pets
export const PETS: Record<PetSpecies, { name: string; icon: string; price: number; speed: number; home: string }> = {
  dog: { name: 'น้องหมา', icon: '🐶', price: 300, speed: 0.9, home: 'เบาะนอนหมา/แมว' },
  cat: { name: 'น้องแมว', icon: '🐱', price: 280, speed: 0.8, home: 'เบาะนอนหมา/แมว' },
  turtle: { name: 'น้องเต่า', icon: '🐢', price: 150, speed: 0.12, home: 'ตู้เลี้ยงเต่า/งู' },
  snake: { name: 'น้องงู', icon: '🐍', price: 220, speed: 0.3, home: 'ตู้เลี้ยงเต่า/งู' },
  bird: { name: 'น้องนก', icon: '🐦', price: 180, speed: 0.6, home: 'กรงนก' },
};
export const PET_LIMITS = {
  max: 2,
  /** one bag of pet food feeds one pet for 2 days */
  foodPackDays: 2,
  foodPackPrice: 20,
  /** a pet that was played with recently is happy for this long */
  happyMs: 6 * 60 * 60 * 1000,
  playCooldownMs: 20_000,
  nameMax: 16,
};

// ---------------------------------------------------------------- break activities
export interface LeisureDef {
  id: LeisureId;
  label: string;
  icon: string;
  /** what unlocks it (shown when it is not available) */
  needs: string;
  /** makes something every `minutes` of break time */
  craft?: { itemId: string; minutes: number };
}
export const LEISURE: LeisureDef[] = [
  { id: 'phone', label: 'เล่นโทรศัพท์', icon: '📱', needs: 'ทำได้ทุกที่' },
  { id: 'tv', label: 'ดูหนังทางทีวี', icon: '📺', needs: 'ต้องมีทีวี' },
  { id: 'pcMovie', label: 'ดูหนังในคอม', icon: '🎬', needs: 'ต้องมีคอมบนโต๊ะทำงาน' },
  { id: 'pcGame', label: 'เล่นเกมคอม', icon: '🎮', needs: 'ต้องมีคอมบนโต๊ะทำงาน' },
  { id: 'draw', label: 'วาดรูป', icon: '🎨', needs: 'ต้องมีขาตั้งวาดรูป', craft: { itemId: 'painting', minutes: 10 } },
  { id: 'chess', label: 'เล่นหมากรุก', icon: '♟️', needs: 'ต้องมีโต๊ะหมากรุก' },
  { id: 'knit', label: 'ถักไหมพรม', icon: '🧶', needs: 'ต้องมีมุมถักไหมพรม', craft: { itemId: 'knit_doll', minutes: 12 } },
  { id: 'garden', label: 'ทำสวนจิ๋ว', icon: '🪴', needs: 'ต้องมีโต๊ะทำสวนจิ๋ว', craft: { itemId: 'terrarium', minutes: 8 } },
  { id: 'read', label: 'อ่านหนังสือ', icon: '📖', needs: 'ต้องมีที่นั่ง' },
  { id: 'nap', label: 'งีบหลับ', icon: '😴', needs: 'ต้องมีเตียง' },
];
export const LEISURE_BY_ID = Object.fromEntries(LEISURE.map(l => [l.id, l])) as Record<LeisureId, LeisureDef>;

// ---------------------------------------------------------------- keystrokes
export const KEYS = {
  /** on-screen keyboard rows (the key that lights up when pressed) */
  rows: [
    ['`', '1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '-', '='],
    ['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p', '[', ']'],
    ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l', ';', "'"],
    ['z', 'x', 'c', 'v', 'b', 'n', 'm', ',', '.', '/'],
  ],
};
