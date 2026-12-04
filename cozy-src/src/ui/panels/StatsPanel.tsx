import { useMemo } from 'react';
import { computeStats } from '../../core/stats';
import { useGame } from '../../state/store';
import { Label, Sheet } from '../kit';

const fmtMin = (ms: number) => {
  const m = Math.round(ms / 60000);
  return m >= 60 ? `${Math.floor(m / 60)} ชม. ${m % 60} นาที` : `${m} นาที`;
};
const fmtTime = (t: number) => new Date(t).toLocaleString('th-TH', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const DOW = ['อา', 'จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส'];

export function StatsPanel() {
  const history = useGame(s => s.save.history);
  const tx = useGame(s => s.save.transactions);
  const setPanel = useGame(s => s.setPanel);
  const keysTotal = useGame(s => s.save.life.keys.total);
  const st = useMemo(() => computeStats(history, Date.now()), [history]);
  const max = Math.max(25, ...st.week.map(w => w.minutes));
  const tiles = [
    { k: 'วันนี้', v: fmtMin(st.todayFocusMs), s: `${st.todayCompleted} รอบ` },
    { k: 'ต่อเนื่อง', v: `${st.streakDays} วัน`, s: 'ติดกัน' },
    { k: 'สำเร็จทั้งหมด', v: `${st.completed} รอบ`, s: `ยกเลิก ${st.cancelled}` },
    { k: 'เวลาโฟกัสรวม', v: fmtMin(st.totalFocusMs), s: 'ตลอดกาล' },
    ...(keysTotal ? [{ k: 'พิมพ์ไปแล้ว', v: `${keysTotal.toLocaleString('th-TH')} ครั้ง`, s: 'ตอนโฟกัสทำงานคอม' }] : []),
  ];
  return (
    <Sheet title="สถิติการโฟกัส" onClose={() => setPanel(null)} wide>
      <div className="grid grid-cols-2 gap-2">
        {tiles.map(t => (
          <div key={t.k} className="rounded-[20px] bg-secondary p-3">
            <div className="text-xs text-soft">{t.k}</div>
            <div className="text-xl font-semibold">{t.v}</div>
            <div className="text-xs text-soft">{t.s}</div>
          </div>
        ))}
      </div>
      <Label>7 วันล่าสุด (นาที)</Label>
      <div className="flex h-32 items-end gap-2 rounded-[20px] border-2 border-border p-3" role="img" aria-label={st.week.map(w => `${w.day} ${w.minutes} นาที`).join(', ')}>
        {st.week.map(w => (
          <div key={w.day} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
            <span className="text-[11px] text-soft tabular-nums">{w.minutes || ''}</span>
            <div className="w-full rounded-t-lg bg-primary" style={{ height: `${(w.minutes / max) * 100}%`, minHeight: w.minutes ? 4 : 2, opacity: w.minutes ? 1 : 0.25 }} />
            <span className="text-[11px] text-soft">{DOW[new Date(`${w.day}T12:00:00`).getDay()]}</span>
          </div>
        ))}
      </div>
      <Label>ประวัติล่าสุด</Label>
      {history.length === 0 ? (
        <p className="text-soft">ยังไม่มีประวัติ ลองเริ่มโฟกัสรอบแรกดูสิ 🍅</p>
      ) : (
        <ul className="m-0 flex list-none flex-col gap-2 p-0" data-testid="history">
          {history.slice(0, 30).map(h => (
            <li key={h.id} className="flex items-center justify-between gap-3 rounded-2xl border-2 border-border px-3 py-2">
              <div className="min-w-0">
                <div className="truncate font-medium">{h.task || 'โฟกัส'}</div>
                <div className="text-xs text-soft">{fmtTime(h.endedAt)} · {fmtMin(h.focusedMs)}{h.keys ? ` · ⌨️ ${h.keys.toLocaleString('th-TH')}` : ''}</div>
              </div>
              <span className={`shrink-0 text-sm ${h.status === 'completed' ? 'font-semibold' : 'text-soft'}`}>
                {h.status === 'completed' ? `+${h.coins} 🪙` : 'ยกเลิก'}
              </span>
            </li>
          ))}
        </ul>
      )}
      <Label>สมุดบัญชีเหรียญ</Label>
      <ul className="m-0 flex list-none flex-col gap-1 p-0 text-sm">
        {tx.slice(0, 15).map(t => (
          <li key={t.id} className="flex justify-between gap-3 border-b border-border py-1.5">
            <span className="min-w-0 truncate">{t.note}</span>
            <span className="shrink-0 tabular-nums">{t.amount > 0 ? '+' : ''}{t.amount} → {t.balanceAfter}</span>
          </li>
        ))}
      </ul>
    </Sheet>
  );
}
