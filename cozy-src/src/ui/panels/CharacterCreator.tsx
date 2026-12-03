import { useState } from 'react';
import {
  BROW_STYLES, CLOTH_COLORS, DEFAULT_APPEARANCE, EYE_COLORS, EYE_STYLES, GENDER_STYLES, HAIR_COLORS, MOUTH_STYLES, NAME_MAX,
  SKIN_TONES, SLOT_STYLES, clothingId, randomAppearance, type Appearance, type ClothingSlot, type StyleDef,
} from '../../config/character';
import { useGame } from '../../state/store';
import { CharacterPreview } from '../Preview';
import { Btn, Chip, Label, Swatches, Tabs } from '../kit';

type Tab = 'body' | 'face' | 'hair' | 'clothes' | 'acc';
const TABS: { id: Tab; label: string }[] = [
  { id: 'body', label: '🧍 ตัว' }, { id: 'face', label: '😊 หน้า' }, { id: 'hair', label: '💇 ผม' },
  { id: 'clothes', label: '👕 ชุด' }, { id: 'acc', label: '🎀 เครื่องประดับ' },
];

/** Style chips; clothing the player doesn't own is shown locked (buy it in the Wardrobe). */
export function StylePicker({ list, value, onPick, slot, owned, testPrefix }: {
  list: StyleDef[]; value: string; onPick: (id: string) => void; slot?: ClothingSlot; owned?: string[]; testPrefix?: string;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {list.map(s => {
        const locked = !!slot && !!owned && !owned.includes(clothingId(slot, s.id));
        return (
          <Chip key={s.id} on={value === s.id} disabled={locked} onClick={() => onPick(s.id)} data-testid={testPrefix ? `${testPrefix}-${s.id}` : undefined}
            title={locked ? `ล็อกอยู่ · ซื้อได้ที่ตู้เสื้อผ้า ${s.price} เหรียญ` : undefined}>
            {locked ? '🔒 ' : ''}{s.label}{locked ? ` · ${s.price}🪙` : ''}
          </Chip>
        );
      })}
    </div>
  );
}

/** Full Character Creator with a live 3D preview. Changes apply only on "Save". */
export function CharacterCreator() {
  const saved = useGame(s => s.save.character);
  const owned = useGame(s => s.save.wardrobe.owned);
  const firstRun = useGame(s => !s.save.flags.characterCreated);
  const { saveCharacter, setPanel } = useGame.getState();
  const [a, setA] = useState<Appearance>(saved);
  const [tab, setTab] = useState<Tab>('body');
  const set = (p: Partial<Appearance>) => setA(x => ({ ...x, ...p }));
  const close = () => {
    if (firstRun) { saveCharacter(saved); return; } // first run: keep the default look
    setPanel(null);
  };

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center sm:items-center" role="dialog" aria-modal="true" aria-label="สร้างตัวละคร">
      <div className="absolute inset-0 bg-black/20" />
      <div className="pop-in relative flex max-h-[94dvh] w-full flex-col rounded-t-[28px] border-2 border-border bg-card shadow-[var(--shadow-soft)] sm:max-w-3xl sm:rounded-[28px]" data-testid="creator">
        <div className="flex items-center justify-between gap-3 px-5 pb-1 pt-4">
          <h2 className="m-0 text-xl font-semibold">{firstRun ? 'ยินดีต้อนรับ! สร้างตัวละครของคุณ' : 'สร้าง / แก้ไขตัวละคร'}</h2>
          <button type="button" onClick={close} aria-label="ปิด" className="grid size-10 place-items-center rounded-full bg-secondary text-lg">✕</button>
        </div>
        <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-5 pb-3 sm:flex-row sm:overflow-hidden">
          <CharacterPreview appearance={a} className="h-[34dvh] shrink-0 sm:h-auto sm:w-[44%]" />
          <div className="min-h-0 flex-1 sm:overflow-y-auto sm:pr-1">
            <Tabs value={tab} onChange={setTab} items={TABS} testPrefix="ctab" />
            {tab === 'body' && (
              <>
                <Label>ชื่อ</Label>
                <input
                  value={a.name} maxLength={NAME_MAX} onChange={e => set({ name: e.target.value })} data-testid="char-name"
                  className="min-h-11 w-full rounded-2xl border-2 border-border bg-bg px-4 text-[16px] outline-none focus:border-primary"
                />
                <Label>รูปแบบเพศ</Label>
                <div className="flex flex-wrap gap-2">
                  {GENDER_STYLES.map(g => <Chip key={g.id} on={a.gender === g.id} onClick={() => set({ gender: g.id })} data-testid={`gender-${g.id}`}>{g.label}</Chip>)}
                </div>
                <Label>รูปร่าง</Label>
                <div className="flex gap-2">
                  <Chip on={a.body === 'round'} onClick={() => set({ body: 'round' })}>กลมป้อม</Chip>
                  <Chip on={a.body === 'slim'} onClick={() => set({ body: 'slim' })}>เพรียว</Chip>
                </div>
                <Label>สีผิว</Label>
                <Swatches colors={SKIN_TONES} value={a.skin} onPick={c => set({ skin: c })} label="สีผิว" />
              </>
            )}
            {tab === 'face' && (
              <>
                <Label>ทรงตา</Label>
                <StylePicker list={EYE_STYLES} value={a.eyeStyle} onPick={v => set({ eyeStyle: v })} testPrefix="eye" />
                <Label>สีตา</Label>
                <Swatches colors={EYE_COLORS} value={a.eyeColor} onPick={c => set({ eyeColor: c })} label="สีตา" />
                <Label>คิ้ว</Label>
                <StylePicker list={BROW_STYLES} value={a.browStyle} onPick={v => set({ browStyle: v })} />
                <Label>สีคิ้ว</Label>
                <Swatches colors={HAIR_COLORS} value={a.browColor} onPick={c => set({ browColor: c })} label="สีคิ้ว" />
                <Label>ปาก</Label>
                <StylePicker list={MOUTH_STYLES} value={a.mouthStyle} onPick={v => set({ mouthStyle: v })} testPrefix="mouth" />
              </>
            )}
            {tab === 'hair' && (
              <>
                <Label>ทรงผม</Label>
                <StylePicker list={SLOT_STYLES.hair} value={a.hairStyle} onPick={v => set({ hairStyle: v })} slot="hair" owned={owned} testPrefix="hair" />
                <Label>สีผม</Label>
                <Swatches colors={HAIR_COLORS} value={a.hairColor} onPick={c => set({ hairColor: c })} label="สีผม" />
              </>
            )}
            {tab === 'clothes' && (
              <>
                <Label>เสื้อ</Label>
                <StylePicker list={SLOT_STYLES.top} value={a.top.style} onPick={v => set({ top: { ...a.top, style: v } })} slot="top" owned={owned} testPrefix="top" />
                <div className="mt-2"><Swatches colors={CLOTH_COLORS} value={a.top.color} onPick={c => set({ top: { ...a.top, color: c } })} label="สีเสื้อ" /></div>
                <Label>กางเกง / กระโปรง</Label>
                <StylePicker list={SLOT_STYLES.bottom} value={a.bottom.style} onPick={v => set({ bottom: { ...a.bottom, style: v } })} slot="bottom" owned={owned} />
                <div className="mt-2"><Swatches colors={CLOTH_COLORS} value={a.bottom.color} onPick={c => set({ bottom: { ...a.bottom, color: c } })} label="สีกางเกง" /></div>
                <Label>รองเท้า</Label>
                <StylePicker list={SLOT_STYLES.shoes} value={a.shoes.style} onPick={v => set({ shoes: { ...a.shoes, style: v } })} slot="shoes" owned={owned} />
                <div className="mt-2"><Swatches colors={CLOTH_COLORS} value={a.shoes.color} onPick={c => set({ shoes: { ...a.shoes, color: c } })} label="สีรองเท้า" /></div>
              </>
            )}
            {tab === 'acc' && (
              <>
                <Label>เครื่องประดับ</Label>
                <StylePicker list={SLOT_STYLES.accessory} value={a.accessory.style} onPick={v => set({ accessory: { ...a.accessory, style: v } })} slot="accessory" owned={owned} testPrefix="acc" />
                <Label>สีเครื่องประดับ</Label>
                <Swatches colors={CLOTH_COLORS} value={a.accessory.color} onPick={c => set({ accessory: { ...a.accessory, color: c } })} label="สีเครื่องประดับ" />
              </>
            )}
            <p className="mb-0 mt-3 text-xs text-soft">🔒 = ยังไม่ได้ซื้อ ซื้อเพิ่มได้ที่ตู้เสื้อผ้า</p>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2 border-t-2 border-border px-5 pb-[max(14px,env(safe-area-inset-bottom))] pt-3 sm:grid-cols-4">
          <Btn onClick={() => setA(randomAppearance(a, new Set(owned)))} data-testid="char-random">🎲 สุ่ม</Btn>
          <Btn onClick={() => setA({ ...DEFAULT_APPEARANCE, name: a.name })} data-testid="char-reset">↺ รีเซ็ต</Btn>
          <Btn variant="ghost" onClick={close} data-testid="char-cancel">ยกเลิก</Btn>
          <Btn variant="primary" onClick={() => saveCharacter(a)} data-testid="char-save">💾 บันทึกตัวละคร</Btn>
        </div>
      </div>
    </div>
  );
}
