import { useRef, useState } from 'react';
import { resolvePalette, THEMES, TOKEN_LABELS, TOKENS, type DarkMode, type Token } from '../../config/themes';
import { chime, requestNotify, unlockAudio } from '../../lib/feedback';
import { useGame } from '../../state/store';
import { Btn, Chip, Label, Sheet } from '../kit';

export function SettingsPanel() {
  const settings = useGame(s => s.save.settings);
  const { setTheme, setSettings, setPanel, exportSave, importSave, resetSave, toast } = useGame.getState();
  const theme = settings.theme;
  const prefersDark = window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
  const { palette, dark } = resolvePalette(theme, prefersDark);
  const fileRef = useRef<HTMLInputElement>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  const setCustom = (k: Token, v: string) => {
    const side = dark ? 'dark' : 'light';
    setTheme({ custom: { ...theme.custom, [side]: { ...theme.custom[side], [k]: v } } });
  };
  const resetCustom = () => setTheme({ custom: { ...theme.custom, [dark ? 'dark' : 'light']: {} } });
  const hasCustom = Object.keys(theme.custom[dark ? 'dark' : 'light']).length > 0;

  const download = () => {
    try {
      const blob = new Blob([exportSave()], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `cozy-life-save-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    } catch (e) {
      toast(`ส่งออกไม่สำเร็จ: ${(e as Error).message}`, 'warn');
    }
  };
  const upload = async (f: File | undefined) => {
    if (!f) return;
    try {
      await importSave(await f.text());
    } catch (e) {
      toast(`นำเข้าไม่สำเร็จ: ${(e as Error).message}`, 'warn');
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  return (
    <Sheet title="ตั้งค่า" onClose={() => setPanel(null)} wide>
      <Label>ธีมสี</Label>
      <div className="grid grid-cols-2 gap-2">
        {THEMES.map(t => {
          const p = dark ? t.dark : t.light;
          const on = theme.presetId === t.id;
          return (
            <button
              key={t.id} type="button" aria-pressed={on} onClick={() => setTheme({ presetId: t.id })} data-testid={`theme-${t.id}`}
              className={`rounded-[20px] border-2 p-3 text-left transition ${on ? 'border-primary' : 'border-border'}`}
              style={{ background: p.bg, color: p.text }}
            >
              <div className="font-medium">{t.name}</div>
              <div className="mt-2 flex gap-1">
                {[p.primary, p.secondary, p.accent, p.card].map(c => <span key={c} className="size-5 rounded-full border border-black/10" style={{ background: c }} />)}
              </div>
            </button>
          );
        })}
      </div>

      <Label>โหมดสี</Label>
      <div className="flex gap-2">
        {([['light', '☀️ สว่าง'], ['dark', '🌙 มืด'], ['system', '🖥️ ตามเครื่อง']] as [DarkMode, string][]).map(([m, l]) => (
          <Chip key={m} on={theme.mode === m} onClick={() => setTheme({ mode: m })} className="flex-1" data-testid={`mode-${m}`}>{l}</Chip>
        ))}
      </div>

      <Label>ปรับสีเอง ({dark ? 'โหมดมืด' : 'โหมดสว่าง'})</Label>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {TOKENS.map(k => (
          <label key={k} className="flex items-center gap-2 rounded-2xl border-2 border-border px-2 py-1.5 text-sm">
            <input type="color" value={palette[k]} onChange={e => setCustom(k, e.target.value)} data-testid={`color-${k}`}
              className="size-8 shrink-0 cursor-pointer rounded-lg border-0 bg-transparent p-0" />
            {TOKEN_LABELS[k]}
          </label>
        ))}
      </div>
      {hasCustom && <Btn variant="ghost" className="mt-2" onClick={resetCustom}>คืนค่าสีของธีม</Btn>}

      <Label>เสียงและการแจ้งเตือน</Label>
      <div className="flex flex-col gap-2">
        <label className="flex min-h-11 items-center justify-between gap-3 rounded-2xl border-2 border-border px-3">
          <span>เสียงเตือนเมื่อหมดเวลา</span>
          <input type="checkbox" className="size-5 accent-[var(--c-primary)]" checked={settings.sound}
            onChange={e => { unlockAudio(); setSettings({ sound: e.target.checked }); }} />
        </label>
        {settings.sound && (
          <label className="flex min-h-11 items-center gap-3 rounded-2xl border-2 border-border px-3">
            <span className="shrink-0">ความดัง</span>
            <input type="range" min={0} max={1} step={0.05} value={settings.volume} className="w-full accent-[var(--c-primary)]"
              onChange={e => setSettings({ volume: Number(e.target.value) })}
              onPointerUp={() => chime('tap', settings.volume)} />
          </label>
        )}
        <label className="flex min-h-11 items-center justify-between gap-3 rounded-2xl border-2 border-border px-3">
          <span>แจ้งเตือนเมื่อสลับไปแท็บอื่น</span>
          <input type="checkbox" className="size-5 accent-[var(--c-primary)]" checked={settings.notifications}
            onChange={async e => {
              if (!e.target.checked) { setSettings({ notifications: false }); return; }
              const ok = await requestNotify();
              setSettings({ notifications: ok });
              if (!ok) toast('เบราว์เซอร์ไม่อนุญาตการแจ้งเตือน', 'warn');
            }} />
        </label>
      </div>

      <Label>ชีวิตประจำวัน</Label>
      <div className="flex flex-col gap-2">
        <label className="flex min-h-11 items-center justify-between gap-3 rounded-2xl border-2 border-border px-3 py-2">
          <span>ระบบอาหาร + สัตว์เลี้ยงกินอาหาร<br /><span className="text-xs text-soft">ปิดแล้วตัวละครกินฟรี ไม่มีบัฟ/ดีบัฟ</span></span>
          <input type="checkbox" className="size-5 accent-[var(--c-primary)]" checked={settings.lifeSim} data-testid="set-lifesim"
            onChange={e => setSettings({ lifeSim: e.target.checked })} />
        </label>
        <label className="flex min-h-11 items-center justify-between gap-3 rounded-2xl border-2 border-border px-3">
          <span>แสดงแป้นพิมพ์ตอนโฟกัสทำงานคอม</span>
          <input type="checkbox" className="size-5 accent-[var(--c-primary)]" checked={settings.showKeyboard} data-testid="set-keyboard"
            onChange={e => setSettings({ showKeyboard: e.target.checked })} />
        </label>
      </div>

      <Label>ข้อมูลเกม (เก็บในเครื่องนี้)</Label>
      <div className="flex flex-wrap gap-2">
        <Btn onClick={download}>⬇️ สำรองข้อมูล</Btn>
        <Btn onClick={() => fileRef.current?.click()}>⬆️ นำเข้าข้อมูล</Btn>
        <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={e => void upload(e.target.files?.[0])} />
        {confirmReset ? (
          <>
            <Btn variant="danger" onClick={() => { void resetSave(); setConfirmReset(false); }}>ยืนยันลบและเริ่มใหม่</Btn>
            <Btn variant="soft" onClick={() => setConfirmReset(false)}>ไม่ลบ</Btn>
          </>
        ) : (
          <Btn variant="danger" onClick={() => setConfirmReset(true)}>เริ่มเกมใหม่</Btn>
        )}
      </div>
      <p className="mb-0 mt-4 text-xs text-soft">
        ตอนนี้เกมบันทึกในเบราว์เซอร์นี้ ระบบบัญชีผู้เล่น เพื่อน และบ้านร่วมกันจะมาในเฟสออนไลน์ ·{' '}
        <a href="../" className="text-primary underline">กลับหน้ารวมเกม</a>
      </p>
    </Sheet>
  );
}
