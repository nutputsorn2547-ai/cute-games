import { useMemo, useState } from 'react';
import { SLOT_LABEL, clothingDef } from '../../config/character';
import { FURNITURE, SELL_RATIO, SHOP_CATEGORIES, type ItemKind, type ShopCategory } from '../../config/furniture';
import type { OwnedItem } from '../../core/house';
import { useGame } from '../../state/store';
import { Btn, Confirm, Dock, Tabs } from '../kit';
import { categoryOf, fmtDate } from './itemText';

type Tab = ItemKind | 'clothing';
const TABS: { id: Tab; label: string }[] = [
  { id: 'furniture', label: '🛋️ เฟอร์นิเจอร์' }, { id: 'clothing', label: '👕 เสื้อผ้า' },
  { id: 'decoration', label: '🪴 ของตกแต่ง' }, { id: 'other', label: '📦 อื่นๆ' },
];
type Sort = 'new' | 'old' | 'price-hi' | 'price-lo';

export function InventoryPanel() {
  const items = useGame(s => s.save.items);
  const layout = useGame(s => s.save.house.layout);
  const members = useGame(s => s.save.house.members);
  const me = useGame(s => s.save.player.id);
  const owned = useGame(s => s.save.wardrobe.owned);
  const editing = useGame(s => !!s.edit);
  const g = useGame.getState();
  const [tab, setTab] = useState<Tab>('furniture');
  const [cat, setCat] = useState<ShopCategory | 'all'>('all');
  const [sort, setSort] = useState<Sort>('new');
  const [where, setWhere] = useState<'stored' | 'placed'>('stored');
  const [selling, setSelling] = useState<OwnedItem | null>(null);
  const placed = useMemo(() => new Set((editing ? g.edit!.draft : layout).map(p => p.uid)), [layout, editing, g.edit]);
  const nameOf = (id: string) => members.find(m => m.userId === id)?.name ?? 'สมาชิกเดิม';

  const list = useMemo(() => {
    const out = items
      .filter(i => tab !== 'clothing' && FURNITURE[i.itemId].kind === tab)
      .filter(i => cat === 'all' || FURNITURE[i.itemId].category === cat)
      .filter(i => (where === 'placed' ? placed.has(i.uid) : !placed.has(i.uid)));
    const price = (i: OwnedItem) => FURNITURE[i.itemId].price;
    out.sort((a, b) => sort === 'new' ? b.acquiredAt - a.acquiredAt : sort === 'old' ? a.acquiredAt - b.acquiredAt
      : sort === 'price-hi' ? price(b) - price(a) : price(a) - price(b));
    return out;
  }, [items, tab, cat, sort, where, placed]);

  const cats = SHOP_CATEGORIES.filter(c => items.some(i => FURNITURE[i.itemId].category === c.id && (tab === 'clothing' || FURNITURE[i.itemId].kind === tab)));

  return (
    <Dock title="📦 คลังของ" onClose={() => g.setPanel(null)} testId="inventory">
      <Tabs value={tab} onChange={t => { setTab(t); setCat('all'); }} items={TABS} testPrefix="invtab" />
      {tab === 'clothing' ? (
        <ul className="m-0 mt-2 flex list-none flex-col gap-1.5 p-0" data-testid="inv-clothing">
          {owned.map(id => {
            const d = clothingDef(id);
            if (!d || d.id === 'None') return null;
            return (
              <li key={id} className="flex items-center justify-between rounded-2xl border-2 border-border px-3 py-2">
                <span>{d.label}</span><span className="text-xs text-soft">{SLOT_LABEL[d.slot]}</span>
              </li>
            );
          })}
          <Btn className="mt-1" onClick={() => g.setPanel('wardrobe')}>ไปที่ตู้เสื้อผ้า</Btn>
        </ul>
      ) : (
        <>
          <div className="mt-2 flex flex-wrap gap-2">
            <select value={where} onChange={e => setWhere(e.target.value as 'stored' | 'placed')} aria-label="ตำแหน่ง" data-testid="inv-where"
              className="min-h-10 rounded-xl border-2 border-border bg-card px-2 text-sm">
              <option value="stored">ในคลัง</option>
              <option value="placed">วางอยู่ในบ้าน</option>
            </select>
            <select value={cat} onChange={e => setCat(e.target.value as ShopCategory | 'all')} aria-label="หมวดหมู่" data-testid="inv-cat"
              className="min-h-10 rounded-xl border-2 border-border bg-card px-2 text-sm">
              <option value="all">ทุกหมวด</option>
              {cats.map(c => <option key={c.id} value={c.id}>{c.icon} {c.label}</option>)}
            </select>
            <select value={sort} onChange={e => setSort(e.target.value as Sort)} aria-label="เรียงลำดับ" data-testid="inv-sort"
              className="min-h-10 rounded-xl border-2 border-border bg-card px-2 text-sm">
              <option value="new">ได้มาล่าสุด</option>
              <option value="old">ได้มานานสุด</option>
              <option value="price-hi">ราคาสูง → ต่ำ</option>
              <option value="price-lo">ราคาต่ำ → สูง</option>
            </select>
          </div>
          {list.length === 0 && <p className="text-sm text-soft">{where === 'stored' ? 'คลังว่าง ซื้อของได้ที่ร้าน หรือเก็บของจากในบ้าน' : 'ยังไม่มีของหมวดนี้วางอยู่'}</p>}
          <ul className="m-0 mt-2 flex list-none flex-col gap-2 p-0" data-testid="inv-list">
            {list.map(i => {
              const d = FURNITURE[i.itemId];
              const mine = i.ownerId === me;
              return (
                <li key={i.uid} className="rounded-2xl border-2 border-border p-2.5" data-testid={`inv-item-${i.itemId}`}>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="truncate font-medium">{d.name}</div>
                      <div className="text-xs text-soft">{categoryOf(d).icon} {categoryOf(d).label} · ได้มา {fmtDate(i.acquiredAt)} · 🪙 {d.price}</div>
                      <div className="text-xs text-soft">
                        {i.fixtureOf ? '🏠 ของติดบ้าน (ส่วนกลาง)' : i.scope === 'house' ? `🤝 ของส่วนกลาง · เจ้าของ ${nameOf(i.ownerId)}` : `🙋 ของส่วนตัว · ${nameOf(i.ownerId)}`}
                      </div>
                    </div>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {where === 'stored'
                      ? <Btn variant="primary" className="min-h-9 text-sm" data-testid="inv-place" onClick={() => { g.setPanel(null); g.startEdit(i.uid); }}>วางในบ้าน</Btn>
                      : <Btn className="min-h-9 text-sm" data-testid="inv-store" disabled={editing} onClick={() => g.storeFromHouse(i.uid)}>เก็บเข้าคลัง</Btn>}
                    {mine && !i.fixtureOf && (
                      <Btn className="min-h-9 text-sm" onClick={() => g.setItemScope(i.uid, i.scope === 'house' ? 'personal' : 'house')}>
                        {i.scope === 'house' ? 'เปลี่ยนเป็นของส่วนตัว' : 'ให้ใช้ร่วมกัน'}
                      </Btn>
                    )}
                    {where === 'stored' && mine && !i.fixtureOf && (
                      <Btn variant="danger" className="min-h-9 text-sm" onClick={() => setSelling(i)}>ขาย</Btn>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      )}
      {selling && (
        <Confirm
          title={`ขาย ${FURNITURE[selling.itemId].name}?`}
          body={<>ได้คืน {Math.floor(selling.pricePaid * SELL_RATIO)} เหรียญ ({Math.round(SELL_RATIO * 100)}% ของราคาที่จ่าย){selling.pricePaid === 0 ? ' · ของที่ได้ฟรีขายได้ 0 เหรียญ' : ''}</>}
          okLabel="ขาย" onCancel={() => setSelling(null)} onOk={() => { g.sellItem(selling.uid); setSelling(null); }}
        />
      )}
    </Dock>
  );
}
