import { useMemo, useRef, useState } from 'react';
import { FURNITURE_LIST, SHOP_CATEGORIES, type ShopCategory } from '../../config/furniture';
import { itemLockReason } from '../../core/shop';
import { uid } from '../../lib/feedback';
import { useGame } from '../../state/store';
import { ItemPreview } from '../Preview';
import { Btn, Confirm, Dock, Tabs } from '../kit';
import { categoryOf, placementText, sizeText } from './itemText';

export function ShopPanel() {
  const coins = useGame(s => s.save.wallet.coins);
  const level = useGame(s => s.save.house.level);
  const items = useGame(s => s.save.items);
  const name = useGame(s => s.save.character.name);
  const busy = useGame(s => s.busy);
  const g = useGame.getState();
  const [cat, setCat] = useState<ShopCategory>('beds');
  const list = useMemo(() => FURNITURE_LIST.filter(d => d.category === cat), [cat]);
  const [sel, setSel] = useState<string>(list[0]?.id ?? 'bed');
  const def = FURNITURE_LIST.find(d => d.id === sel) ?? list[0];
  const [confirm, setConfirm] = useState(false);
  const [bought, setBought] = useState<string | null>(null);
  const intent = useRef('');
  const lock = def ? itemLockReason(def.id, level) : null;
  const ownedCount = (id: string) => items.filter(i => i.itemId === id).length;

  const pickCat = (c: ShopCategory) => { setCat(c); setSel(FURNITURE_LIST.find(d => d.category === c)?.id ?? ''); setBought(null); };

  return (
    <Dock title="🛋️ ร้านเฟอร์นิเจอร์" onClose={() => g.setPanel(null)} testId="shop">
      <Tabs value={cat} onChange={pickCat} items={SHOP_CATEGORIES.map(c => ({ id: c.id, label: `${c.icon} ${c.label}` }))} testPrefix="shopcat" />
      {def && (
        <div className="mt-2 rounded-3xl border-2 border-border p-3">
          <ItemPreview itemId={def.id} className="h-40 sm:h-52" />
          <div className="mt-2 flex items-start justify-between gap-2">
            <div>
              <div className="text-lg font-semibold" data-testid="shop-item-name">{def.name}</div>
              <div className="text-xs text-soft">รหัส {def.id} · {categoryOf(def).icon} {categoryOf(def).label}</div>
            </div>
            <div className="shrink-0 text-lg font-semibold" data-testid="shop-item-price">🪙 {def.price}</div>
          </div>
          <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-sm">
            <dt className="text-soft">ขนาด</dt><dd className="m-0">{sizeText(def)}</dd>
            <dt className="text-soft">การวาง</dt><dd className="m-0">{placementText(def)}</dd>
            <dt className="text-soft">เจ้าของเมื่อซื้อ</dt><dd className="m-0">{name} (ของส่วนตัว)</dd>
            <dt className="text-soft">สถานะ</dt><dd className="m-0">{lock ? `🔒 ${lock}` : '✅ ซื้อได้'}</dd>
            {def.colorable && <><dt className="text-soft">เปลี่ยนสี</dt><dd className="m-0">ได้ 🎨</dd></>}
            <dt className="text-soft">มีอยู่แล้ว</dt><dd className="m-0">{ownedCount(def.id)} ชิ้น</dd>
          </dl>
          {bought ? (
            <div className="mt-3 flex gap-2">
              <Btn className="flex-1" onClick={() => setBought(null)}>ช้อปต่อ</Btn>
              <Btn variant="primary" className="flex-1" data-testid="place-now" onClick={() => { g.setPanel(null); g.startEdit(bought); }}>วางเลย</Btn>
            </div>
          ) : (
            <Btn variant="primary" className="mt-3 w-full" disabled={!!lock || coins < def.price} data-testid="buy"
              onClick={() => { intent.current = uid('buy'); setConfirm(true); }}>
              {lock ? 'ยังซื้อไม่ได้' : coins < def.price ? `เหรียญไม่พอ (ขาดอีก ${def.price - coins})` : 'ซื้อ'}
            </Btn>
          )}
        </div>
      )}
      <ul className="m-0 mt-3 grid list-none grid-cols-2 gap-2 p-0">
        {list.map(d => {
          const l = itemLockReason(d.id, level);
          return (
            <li key={d.id}>
              <button type="button" onClick={() => { setSel(d.id); setBought(null); }} data-testid={`shop-item-${d.id}`}
                className={`w-full rounded-2xl border-2 p-2.5 text-left transition ${sel === d.id ? 'border-primary bg-secondary' : 'border-border'}`}>
                <div className="truncate font-medium">{l ? '🔒 ' : ''}{d.name}</div>
                <div className="text-xs text-soft">🪙 {d.price} · {sizeText(d)}</div>
              </button>
            </li>
          );
        })}
      </ul>
      {confirm && def && (
        <Confirm
          title={`ซื้อ ${def.name}?`}
          body={<>ราคา {def.price} เหรียญ · เหลือ {coins - def.price} เหรียญ<br />ของจะเข้าไปอยู่ในคลัง วางในบ้านได้ทันที</>}
          okLabel="ยืนยันซื้อ" okTestId="confirm-buy" busy={busy.includes(intent.current)}
          onCancel={() => setConfirm(false)}
          onOk={() => { const u = g.buyItem(def.id, intent.current); setConfirm(false); if (u) setBought(u); }}
        />
      )}
    </Dock>
  );
}
