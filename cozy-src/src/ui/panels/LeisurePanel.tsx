import { useMemo } from 'react';
import { FURNITURE } from '../../config/furniture';
import { LEISURE } from '../../config/life';
import * as L from '../../core/life';
import { useGame } from '../../state/store';
import { Dock } from '../kit';

/** Pick what the character does on breaks (and what it makes while doing it). */
export function LeisurePanel() {
  const layout = useGame(s => s.save.house.layout);
  const life = useGame(s => s.save.life);
  const phase = useGame(s => s.save.timer.phase);
  const { setLeisure, setPanel } = useGame.getState();
  const spots = useMemo(() => L.leisureSpots(layout), [layout]);
  const current = life.leisure;

  return (
    <Dock title="ตอนพักทำอะไรดี" onClose={() => setPanel(null)} testId="leisure">
      <p className="mt-0 text-sm text-soft">
        เลือกครั้งเดียว ทุกครั้งที่พัก ตัวละครจะไปทำสิ่งนี้เอง{phase === 'break' ? ' (เริ่มทันที)' : ''}
        · บางอย่างทำแล้วได้ของ ✨ ไปวางตกแต่งหรือขายได้
      </p>
      <ul className="m-0 grid list-none grid-cols-2 gap-2 p-0">
        <li>
          <button type="button" onClick={() => setLeisure(null)} aria-pressed={current == null} data-testid="leisure-none"
            className={`flex h-full w-full flex-col items-start gap-0.5 rounded-2xl border-2 p-3 text-left transition ${current == null ? 'border-primary bg-primary/10' : 'border-border bg-card'}`}>
            <span className="text-2xl" aria-hidden>🚶</span>
            <span className="font-medium">ตามใจตัวละคร</span>
            <span className="text-xs text-soft">เดินเล่น ยืดเส้น ดื่มน้ำ</span>
          </button>
        </li>
        {LEISURE.map(l => {
          const ok = L.leisureAvailable(l.id, spots);
          const on = current === l.id;
          const craft = l.craft;
          const progress = craft ? Math.min(1, (life.craft[l.id] ?? 0) / craft.minutes) : 0;
          return (
            <li key={l.id}>
              <button type="button" onClick={() => setLeisure(l.id)} aria-pressed={on} data-testid={`leisure-${l.id}`}
                className={`flex h-full w-full flex-col items-start gap-0.5 rounded-2xl border-2 p-3 text-left transition ${on ? 'border-primary bg-primary/10' : 'border-border bg-card'} ${ok ? '' : 'opacity-70'}`}>
                <span className="text-2xl" aria-hidden>{l.icon}</span>
                <span className="font-medium">{l.label}</span>
                <span className="text-xs text-soft">{ok ? (craft ? `ทุก ${craft.minutes} นาทีได้ ${FURNITURE[craft.itemId].name}` : 'พร้อม') : `🔒 ${l.needs}`}</span>
                {craft && ok && (
                  <span className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-secondary" aria-label={`ความคืบหน้า ${Math.round(progress * 100)}%`}>
                    <span className="block h-full rounded-full bg-primary" style={{ width: `${progress * 100}%` }} />
                  </span>
                )}
              </button>
            </li>
          );
        })}
      </ul>
      <p className="text-xs text-soft">ของที่ยังไม่มีในบ้าน ซื้อได้ที่ร้านค้า หมวด “งานอดิเรก” แล้ววางในห้อง</p>
    </Dock>
  );
}
