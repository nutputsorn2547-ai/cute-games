import { useEffect, useMemo, useRef, useState } from 'react';
import { CLOTH_COLORS, HAIR_COLORS, OUTFIT_SLOTS_MAX, SLOT_LABEL, SLOT_STYLES, clothingId, type Appearance, type ClothingSlot } from '../../config/character';
import { lockedIn, type Outfit } from '../../core/shop';
import { uid } from '../../lib/feedback';
import { useGame } from '../../state/store';
import { CharacterPreview } from '../Preview';
import { Btn, Confirm, Label, Swatches, Tabs } from '../kit';

const SLOTS: ClothingSlot[] = ['hair', 'top', 'bottom', 'shoes', 'accessory'];

/** Ready-made looks (built only from clothing ids in the catalog). */
const PRESETS: Outfit[] = [
  { id: 'preset-casual', name: 'ชุดสบายๆ', hairStyle: 'Bob', top: { style: 'TShirt', color: '#f7d58b' }, bottom: { style: 'Pants', color: '#7088c4' }, shoes: { style: 'Sneaker', color: '#ffffff' }, accessory: { style: 'None', color: '#ff8fa3' } },
  { id: 'preset-work', name: 'ชุดทำงาน', hairStyle: 'Short', top: { style: 'Shirt', color: '#ffffff' }, bottom: { style: 'Pants', color: '#5b5560' }, shoes: { style: 'Sneaker', color: '#5b5560' }, accessory: { style: 'Glasses', color: '#5b5560' } },
  { id: 'preset-home', name: 'ชุดอยู่บ้าน', hairStyle: 'Bun', top: { style: 'Hoodie', color: '#c7b3e6' }, bottom: { style: 'Skirt', color: '#ffb5c0' }, shoes: { style: 'Sandal', color: '#ffb5c0' }, accessory: { style: 'None', color: '#ff8fa3' } },
  { id: 'preset-winter', name: 'ชุดหน้าหนาว', hairStyle: 'Long', top: { style: 'Sweater', color: '#f29a7f' }, bottom: { style: 'Pants', color: '#7088c4' }, shoes: { style: 'Boots', color: '#a8734f' }, accessory: { style: 'Beanie', color: '#9ad1c3' } },
];

const styleOf = (a: Appearance, slot: ClothingSlot) =>
  slot === 'hair' ? a.hairStyle : slot === 'top' ? a.top.style : slot === 'bottom' ? a.bottom.style : slot === 'shoes' ? a.shoes.style : a.accessory.style;

function withStyle(a: Appearance, slot: ClothingSlot, style: string): Appearance {
  if (slot === 'hair') return { ...a, hairStyle: style };
  return { ...a, [slot]: { ...a[slot], style } };
}
function applyOutfit(a: Appearance, o: Outfit): Appearance {
  return { ...a, hairStyle: o.hairStyle, top: { ...o.top }, bottom: { ...o.bottom }, shoes: { ...o.shoes }, accessory: { ...o.accessory } };
}

export function WardrobePanel() {
  const saved = useGame(s => s.save.character);
  const owned = useGame(s => s.save.wardrobe.owned);
  const outfits = useGame(s => s.save.wardrobe.outfits);
  const coins = useGame(s => s.save.wallet.coins);
  const busy = useGame(s => s.busy);
  const g = useGame.getState();
  const [look, setLook] = useState<Appearance>(saved);
  const [slot, setSlot] = useState<ClothingSlot>('top');
  const [buying, setBuying] = useState<{ id: string; label: string; price: number } | null>(null);
  const intent = useRef<string>('');
  const [name, setName] = useState('');
  const locked = lockedIn(look, owned);
  const changed = useMemo(() => JSON.stringify(look) !== JSON.stringify(saved), [look, saved]);
  const colorKey = slot === 'hair' ? null : slot;
  useEffect(() => {
    // Escape closes the confirm first, then the wardrobe (same as the other panels)
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') { if (buying) setBuying(null); else useGame.getState().setPanel(null); } };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [buying]);

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center sm:items-center" role="dialog" aria-modal="true" aria-label="ตู้เสื้อผ้า">
      <div className="absolute inset-0 bg-black/20" />
      <div className="pop-in relative flex max-h-[94dvh] w-full flex-col rounded-t-[28px] border-2 border-border bg-card shadow-[var(--shadow-soft)] sm:max-w-3xl sm:rounded-[28px]" data-testid="wardrobe">
        <div className="flex items-center justify-between gap-3 px-5 pb-1 pt-4">
          <h2 className="m-0 text-xl font-semibold">👕 ตู้เสื้อผ้า</h2>
          <button type="button" onClick={() => g.setPanel(null)} aria-label="ปิด" className="grid size-10 place-items-center rounded-full bg-secondary text-lg">✕</button>
        </div>
        <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-5 pb-3 sm:flex-row sm:overflow-hidden">
          <CharacterPreview appearance={look} className="h-[30dvh] shrink-0 sm:h-auto sm:w-[42%]" />
          <div className="min-h-0 flex-1 sm:overflow-y-auto sm:pr-1">
            <Tabs value={slot} onChange={setSlot} items={SLOTS.map(s => ({ id: s, label: SLOT_LABEL[s] }))} testPrefix="wslot" />
            <Label>ลองใส่ (กดเพื่อดูบนตัวละคร)</Label>
            <div className="grid grid-cols-2 gap-2">
              {SLOT_STYLES[slot].map(st => {
                const id = clothingId(slot, st.id);
                const have = owned.includes(id);
                const on = styleOf(look, slot) === st.id;
                return (
                  <div key={st.id} className={`rounded-2xl border-2 p-2 ${on ? 'border-primary bg-secondary' : 'border-border'}`}>
                    <button type="button" className="w-full text-left" onClick={() => setLook(withStyle(look, slot, st.id))} data-testid={`try-${slot}-${st.id}`}>
                      <div className="font-medium">{have ? '' : '🔒 '}{st.label}</div>
                      <div className="text-xs text-soft">{have ? 'มีแล้ว' : `${st.price} เหรียญ`}</div>
                    </button>
                    {!have && (
                      <Btn variant="primary" className="mt-1 min-h-9 w-full text-sm" data-testid={`buy-cloth-${slot}-${st.id}`}
                        onClick={() => { intent.current = uid('cloth'); setBuying({ id, label: st.label, price: st.price }); }}>
                        ซื้อ
                      </Btn>
                    )}
                  </div>
                );
              })}
            </div>
            <Label>สี</Label>
            {colorKey ? (
              <Swatches colors={CLOTH_COLORS} value={look[colorKey].color} onPick={c => setLook({ ...look, [colorKey]: { ...look[colorKey], color: c } })} label="สี" />
            ) : (
              <Swatches colors={HAIR_COLORS} value={look.hairColor} onPick={c => setLook({ ...look, hairColor: c })} label="สีผม" />
            )}
            <Label>ชุดสำเร็จรูป</Label>
            <div className="flex flex-wrap gap-2">
              {PRESETS.map(o => {
                const need = lockedIn(applyOutfit(look, o), owned).length;
                return <Btn key={o.id} className="min-h-9 text-sm" onClick={() => setLook(applyOutfit(look, o))}>{o.name}{need ? ` 🔒${need}` : ''}</Btn>;
              })}
            </div>
            <Label>ชุดที่บันทึกไว้ ({outfits.length}/{OUTFIT_SLOTS_MAX})</Label>
            {outfits.length === 0 && <p className="m-0 text-sm text-soft">ยังไม่มี แต่งให้ถูกใจแล้วกด "บันทึกเป็นชุด"</p>}
            <ul className="m-0 flex list-none flex-col gap-1.5 p-0" data-testid="outfit-list">
              {outfits.map(o => (
                <li key={o.id} className="flex items-center gap-2 rounded-2xl border-2 border-border px-3 py-1.5">
                  <span className="flex-1 truncate">{o.name}</span>
                  <Btn className="min-h-9 text-sm" onClick={() => setLook(applyOutfit(look, o))}>ลอง</Btn>
                  <Btn variant="primary" className="min-h-9 text-sm" onClick={() => { if (g.wearOutfit(o)) setLook(applyOutfit(saved, o)); }}>ใส่</Btn>
                  <button type="button" aria-label={`ลบชุด ${o.name}`} className="px-2 text-soft" onClick={() => g.deleteOutfit(o.id)}>🗑</button>
                </li>
              ))}
            </ul>
            <div className="mt-2 flex gap-2">
              <input value={name} onChange={e => setName(e.target.value)} maxLength={20} placeholder="ชื่อชุด" data-testid="outfit-name"
                className="min-h-11 min-w-0 flex-1 rounded-2xl border-2 border-border bg-bg px-3 outline-none focus:border-primary" />
              <Btn onClick={() => { if (g.saveOutfit(name, look)) setName(''); }} disabled={locked.length > 0} data-testid="outfit-save">บันทึกเป็นชุด</Btn>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2 border-t-2 border-border px-5 pb-[max(14px,env(safe-area-inset-bottom))] pt-3">
          <span className="flex-1 text-sm text-soft">{locked.length ? `🔒 ยังไม่ได้ซื้อ ${locked.length} ชิ้น` : changed ? 'ยังไม่ได้ใส่จริง' : 'ใส่อยู่ตอนนี้'}</span>
          <Btn variant="ghost" onClick={() => setLook(saved)} disabled={!changed}>คืนชุดเดิม</Btn>
          <Btn variant="primary" onClick={() => g.wearLook(look)} disabled={!changed || locked.length > 0} data-testid="wear-look">ใส่ชุดนี้</Btn>
        </div>
      </div>
      {buying && (
        <Confirm
          title={`ซื้อ ${buying.label}?`}
          body={<>ราคา {buying.price} เหรียญ · เหลือ {coins - buying.price} เหรียญ{coins < buying.price && <><br /><b>เหรียญไม่พอ</b> ไปโฟกัสสะสมก่อนนะ</>}</>}
          okLabel="ซื้อเลย" okTestId="confirm-buy-cloth" busy={busy.includes(intent.current) || coins < buying.price}
          onCancel={() => setBuying(null)}
          onOk={async () => { if (await g.buyClothing(buying.id, intent.current)) setBuying(null); }}
        />
      )}
    </div>
  );
}
