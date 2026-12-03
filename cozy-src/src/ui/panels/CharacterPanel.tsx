import { CLOTH_COLORS, HAIR_COLORS, HAIR_STYLES, NAME_MAX, SKIN_TONES, TOP_STYLES, BOTTOM_STYLES, type Appearance } from '../../config/character';
import { useGame } from '../../state/store';
import { Chip, Label, Sheet } from '../kit';

function Swatches({ colors, value, onPick, label }: { colors: string[]; value: string; onPick: (c: string) => void; label: string }) {
  return (
    <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={label}>
      {colors.map(c => (
        <button
          key={c} type="button" role="radio" aria-checked={value === c} aria-label={c} onClick={() => onPick(c)}
          className={`size-10 rounded-full border-2 border-border ${value === c ? 'ring-4 ring-primary ring-offset-2 ring-offset-card' : ''}`}
          style={{ background: c }}
        />
      ))}
    </div>
  );
}

/**
 * Quick look editor (Phase 1). The full Character Creator + Wardrobe with
 * owned clothes, eyes/brows/mouth shapes and accessories comes in Phase 2.
 */
export function CharacterPanel() {
  const a = useGame(s => s.save.character);
  const { setAppearance, setPanel } = useGame.getState();
  const set = (p: Partial<Appearance>) => setAppearance(p);
  return (
    <Sheet title="ตัวละครของฉัน" onClose={() => setPanel(null)} wide>
      <Label>ชื่อ</Label>
      <input
        value={a.name} maxLength={NAME_MAX} data-testid="char-name"
        onChange={e => set({ name: e.target.value })}
        onBlur={e => { if (!e.target.value.trim()) set({ name: 'น้องโมจิ' }); }}
        className="h-12 w-full rounded-2xl border-2 border-border bg-card px-4 text-[16px] text-text"
      />
      <Label>ทรงผม</Label>
      <div className="flex flex-wrap gap-2">
        {HAIR_STYLES.map(h => <Chip key={h.id} on={a.hairStyle === h.id} onClick={() => set({ hairStyle: h.id })}>{h.label}</Chip>)}
      </div>
      <Label>สีผม</Label>
      <Swatches label="สีผม" colors={HAIR_COLORS} value={a.hairColor} onPick={c => set({ hairColor: c })} />
      <Label>สีผิว</Label>
      <Swatches label="สีผิว" colors={SKIN_TONES} value={a.skin} onPick={c => set({ skin: c })} />
      <Label>เสื้อ</Label>
      <div className="mb-2 flex flex-wrap gap-2">
        {TOP_STYLES.map(t => <Chip key={t.id} on={a.top.style === t.id} onClick={() => set({ top: { ...a.top, style: t.id } })}>{t.label}</Chip>)}
      </div>
      <Swatches label="สีเสื้อ" colors={CLOTH_COLORS} value={a.top.color} onPick={c => set({ top: { ...a.top, color: c } })} />
      <Label>กางเกง / กระโปรง</Label>
      <div className="mb-2 flex flex-wrap gap-2">
        {BOTTOM_STYLES.map(t => <Chip key={t.id} on={a.bottom.style === t.id} onClick={() => set({ bottom: { ...a.bottom, style: t.id } })}>{t.label}</Chip>)}
      </div>
      <Swatches label="สีกางเกง" colors={CLOTH_COLORS} value={a.bottom.color} onPick={c => set({ bottom: { ...a.bottom, color: c } })} />
      <p className="mb-0 mt-4 text-xs text-soft">ตู้เสื้อผ้า ร้านเสื้อผ้า และการปรับหน้าตาแบบละเอียดจะมาในเฟสถัดไป</p>
    </Sheet>
  );
}
