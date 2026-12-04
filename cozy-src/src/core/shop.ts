/**
 * Shop + wardrobe rules (pure, tested). Every purchase carries an intent id that is
 * also the transaction refId and the new item's uid, so the same purchase can never
 * be charged or delivered twice (double clicks, retries, two tabs).
 */
import { clothingDef, type Appearance, type ClothingSlot, clothingId, OUTFIT_SLOTS_MAX } from '../config/character';
import { FURNITURE, SELL_RATIO } from '../config/furniture';
import { applyTransaction, EconomyError, hasTransaction, type Transaction, type Wallet } from './economy';
import type { OwnedItem } from './house';

export class ShopError extends EconomyError {}

interface Funds { wallet: Wallet; transactions: Transaction[] }

export function itemLockReason(itemId: string, houseLevel: number): string | null {
  const d = FURNITURE[itemId];
  if (!d) return 'ไม่มีสินค้านี้';
  if (d.crafted) return 'ของชิ้นนี้ตัวละครทำเองระหว่างพัก ซื้อไม่ได้';
  if (d.minLevel && houseLevel < d.minLevel) return `ปลดล็อกเมื่อย้ายไปบ้านเลเวล ${d.minLevel}`;
  return null;
}

export function buyItem(s: Funds & { items: OwnedItem[] }, itemId: string, o: { intentId: string; ownerId: string; houseLevel: number; now: number; txId: string }):
  Funds & { items: OwnedItem[]; item: OwnedItem; duplicate: boolean } {
  const uid = `it-${o.intentId}`;
  const existing = s.items.find(i => i.uid === uid);
  if (existing || hasTransaction(s.transactions, 'purchase', o.intentId)) {
    if (existing) return { ...s, item: existing, duplicate: true };
    throw new ShopError('รายการนี้ถูกดำเนินการไปแล้ว');
  }
  const lock = itemLockReason(itemId, o.houseLevel);
  if (lock) throw new ShopError(lock);
  const def = FURNITURE[itemId];
  const res = applyTransaction(s.wallet, s.transactions, {
    id: o.txId, kind: 'purchase', currency: 'coins', amount: -def.price, refId: o.intentId, note: `ซื้อ ${def.name}`, at: o.now,
  });
  const item: OwnedItem = {
    uid, itemId, ownerId: o.ownerId, scope: 'personal', fixtureOf: null, acquiredAt: o.now, pricePaid: def.price, color: null,
  };
  return { wallet: res.wallet, transactions: res.log, items: [...s.items, item], item, duplicate: false };
}

/** Sell a stored personal item for SELL_RATIO of what was paid. */
export function sellItem(s: Funds & { items: OwnedItem[] }, uid: string, o: { placed: Set<string>; userId: string; now: number; txId: string }):
  Funds & { items: OwnedItem[]; refund: number } {
  const it = s.items.find(i => i.uid === uid);
  if (!it) throw new ShopError('ไม่พบของชิ้นนี้');
  if (o.placed.has(uid)) throw new ShopError('เก็บของเข้าคลังก่อนจึงจะขายได้');
  if (it.fixtureOf) throw new ShopError('ของติดบ้านขายไม่ได้');
  if (it.ownerId !== o.userId) throw new ShopError('ขายได้เฉพาะของของตัวเอง');
  // handmade things (painted / knitted / planted in breaks) sell for their full value
  const refund = FURNITURE[it.itemId]?.crafted ? it.pricePaid : Math.floor(it.pricePaid * SELL_RATIO);
  const res = applyTransaction(s.wallet, s.transactions, {
    id: o.txId, kind: 'sale', currency: 'coins', amount: refund, refId: `sell:${uid}`,
    note: `ขาย ${FURNITURE[it.itemId]?.name ?? it.itemId}`, at: o.now,
  });
  return { wallet: res.wallet, transactions: res.log, items: s.items.filter(i => i.uid !== uid), refund };
}

// ---------- wardrobe ----------
export interface Outfit {
  id: string;
  name: string;
  hairStyle: string;
  top: Appearance['top'];
  bottom: Appearance['bottom'];
  shoes: Appearance['shoes'];
  accessory: Appearance['accessory'];
}

export function buyClothing(s: Funds & { owned: string[] }, id: string, o: { intentId: string; now: number; txId: string }):
  Funds & { owned: string[]; duplicate: boolean } {
  const def = clothingDef(id);
  if (!def) throw new ShopError('ไม่มีชุดนี้');
  if (s.owned.includes(id)) return { ...s, duplicate: true };
  const res = applyTransaction(s.wallet, s.transactions, {
    id: o.txId, kind: 'purchase', currency: 'coins', amount: -def.price, refId: `cloth:${id}`, note: `ซื้อ ${def.label}`, at: o.now,
  });
  return { wallet: res.wallet, transactions: res.log, owned: [...s.owned, id], duplicate: !res.applied };
}

const SLOT_OF: [ClothingSlot, (a: Appearance) => string][] = [
  ['hair', a => a.hairStyle], ['top', a => a.top.style], ['bottom', a => a.bottom.style],
  ['shoes', a => a.shoes.style], ['accessory', a => a.accessory.style],
];

/** Clothing in `a` the player does not own (empty = may be worn / saved). */
export function lockedIn(a: Appearance, owned: string[]): string[] {
  return SLOT_OF.map(([slot, get]) => clothingId(slot, get(a))).filter(id => !owned.includes(id));
}

export function outfitFrom(a: Appearance, id: string, name: string): Outfit {
  return { id, name, hairStyle: a.hairStyle, top: { ...a.top }, bottom: { ...a.bottom }, shoes: { ...a.shoes }, accessory: { ...a.accessory } };
}

export function wearOutfit(a: Appearance, o: Outfit, owned: string[]): Appearance {
  const next = { ...a, hairStyle: o.hairStyle, top: { ...o.top }, bottom: { ...o.bottom }, shoes: { ...o.shoes }, accessory: { ...o.accessory } };
  const locked = lockedIn(next, owned);
  if (locked.length) throw new ShopError('ชุดนี้มีของที่ยังไม่ได้ซื้อ');
  return next;
}

export function saveOutfit(list: Outfit[], o: Outfit): Outfit[] {
  const i = list.findIndex(x => x.id === o.id);
  if (i >= 0) return list.map(x => (x.id === o.id ? o : x));
  if (list.length >= OUTFIT_SLOTS_MAX) throw new ShopError(`บันทึกชุดได้สูงสุด ${OUTFIT_SLOTS_MAX} ชุด`);
  return [...list, o];
}
