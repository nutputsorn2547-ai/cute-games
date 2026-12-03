import { useMemo, useState } from 'react';
import { focusRewardCoins } from '../../config/economy';
import { CUSTOM_LIMITS, FOCUS_ACTIVITIES, PRESETS, TASK_NAME_MAX, type FocusActivity } from '../../config/pomodoro';
import { unlockAudio } from '../../lib/feedback';
import { useGame } from '../../state/store';
import { Btn, Chip, Label, Sheet } from '../kit';

function Stepper({ label, value, set, min, max, testid }: { label: string; value: number; set: (v: number) => void; min: number; max: number; testid: string }) {
  const clamp = (v: number) => Math.min(max, Math.max(min, Math.round(v || 0)));
  return (
    <label className="flex flex-1 flex-col gap-1 text-sm text-soft">
      {label}
      <div className="flex items-center gap-1">
        <button type="button" className="size-11 rounded-xl bg-secondary text-lg text-text" onClick={() => set(clamp(value - 5))} aria-label={`ลด${label}`}>−</button>
        <input
          type="number" inputMode="numeric" min={min} max={max} value={value} data-testid={testid}
          onChange={e => set(clamp(Number(e.target.value)))}
          className="h-11 w-full min-w-0 rounded-xl border-2 border-border bg-card text-center text-lg text-text"
        />
        <button type="button" className="size-11 rounded-xl bg-secondary text-lg text-text" onClick={() => set(clamp(value + 5))} aria-label={`เพิ่ม${label}`}>+</button>
      </div>
    </label>
  );
}

export function FocusPanel() {
  const settings = useGame(s => s.save.settings);
  const timer = useGame(s => s.save.timer);
  const history = useGame(s => s.save.history);
  const { setPanel, startFocus } = useGame.getState();
  const [task, setTask] = useState(timer.task);
  const [activity, setActivity] = useState<FocusActivity>(timer.activity);
  const [presetId, setPresetId] = useState(settings.lastPresetId);
  const [focusMin, setFocusMin] = useState(settings.customFocusMin);
  const [breakMin, setBreakMin] = useState(settings.customBreakMin);
  const recent = useMemo(() => [...new Set(history.map(h => h.task).filter(Boolean))].slice(0, 5), [history]);
  const preset = PRESETS.find(p => p.id === presetId);
  const minutes = preset ? preset.focusMin : focusMin;
  const reward = focusRewardCoins(minutes);
  const close = () => setPanel(null);

  if (timer.phase === 'focus') {
    return (
      <Sheet title="กำลังโฟกัส" onClose={close}>
        <p className="mt-0 leading-relaxed">ตัวละครกำลังทำงานไปพร้อมกับคุณ ใช้ปุ่มบนการ์ดเวลาเพื่อพักหรือยกเลิกได้เลย</p>
        <Btn variant="primary" className="w-full" onClick={close}>กลับไปที่ห้อง</Btn>
      </Sheet>
    );
  }

  return (
    <Sheet title={timer.phase === 'break' ? 'เริ่มรอบใหม่ (จบเวลาพัก)' : 'เริ่มโฟกัส'} onClose={close}>
      <form onSubmit={e => {
        e.preventDefault();
        unlockAudio();
        startFocus({ task, activity, presetId, focusMin, breakMin });
      }}>
        <Label>กำลังจะทำอะไร</Label>
        <input
          value={task} maxLength={TASK_NAME_MAX} onChange={e => setTask(e.target.value)} data-testid="task-input"
          placeholder="เช่น อ่านบทที่ 3, ทำสไลด์ประชุม"
          className="h-12 w-full rounded-2xl border-2 border-border bg-card px-4 text-[16px] text-text placeholder:text-soft"
        />
        {recent.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {recent.map(r => (
              <button key={r} type="button" onClick={() => setTask(r)} className="rounded-full bg-secondary px-3 py-1 text-sm">{r}</button>
            ))}
          </div>
        )}

        <Label>ตัวละครจะ…</Label>
        <div className="flex gap-2">
          {FOCUS_ACTIVITIES.map(a => (
            <Chip key={a.id} on={activity === a.id} onClick={() => setActivity(a.id)} className="flex-1">{a.icon} {a.label}</Chip>
          ))}
        </div>

        <Label>รอบเวลา (โฟกัส / พัก นาที)</Label>
        <div className="grid grid-cols-4 gap-2">
          {PRESETS.map(p => <Chip key={p.id} on={presetId === p.id} onClick={() => setPresetId(p.id)} data-testid={`preset-${p.id}`}>{p.label}</Chip>)}
          <Chip on={!preset} onClick={() => setPresetId('custom')} data-testid="preset-custom">กำหนดเอง</Chip>
        </div>
        {!preset && (
          <div className="mt-3 flex gap-3">
            <Stepper label="โฟกัส (นาที)" value={focusMin} set={setFocusMin} {...CUSTOM_LIMITS.focusMin} testid="custom-focus" />
            <Stepper label="พัก (นาที)" value={breakMin} set={setBreakMin} {...CUSTOM_LIMITS.breakMin} testid="custom-break" />
          </div>
        )}

        <div className="mt-4 flex items-center justify-between rounded-2xl bg-secondary px-4 py-3 text-[15px]">
          <span>รางวัลเมื่อโฟกัสครบ</span>
          <b>{reward > 0 ? `🪙 ${reward}` : 'ต้องโฟกัสอย่างน้อย 5 นาที'}</b>
        </div>
        <Btn type="submit" variant="primary" className="mt-4 w-full text-lg" data-testid="start-focus">▶ เริ่มเลย</Btn>
        <p className="mb-0 mt-3 text-center text-xs text-soft">ปิดหน้าเว็บได้ เวลาจะเดินต่อจากเวลาจริง กลับมาเปิดแล้วรับรางวัลได้</p>
      </form>
    </Sheet>
  );
}
