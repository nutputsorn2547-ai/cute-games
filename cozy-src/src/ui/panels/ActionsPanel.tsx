import { isPaused } from '../../core/pomodoro';
import { useGame, type CharacterCommand } from '../../state/store';
import { Sheet } from '../kit';

const ACTIONS: { cmd: CharacterCommand; icon: string; label: string; hint: string }[] = [
  { cmd: 'sleep', icon: '🛏️', label: 'นอนพัก', hint: 'เดินไปนอนบนเตียง' },
  { cmd: 'stretch', icon: '🙆', label: 'ยืดเส้น', hint: 'บิดขี้เกียจคลายเมื่อย' },
  { cmd: 'drink', icon: '☕', label: 'ดื่มโกโก้', hint: 'จิบเครื่องดื่มอุ่นๆ' },
  { cmd: 'read', icon: '📖', label: 'อ่านหนังสือเล่น', hint: 'นั่งอ่านที่โต๊ะ' },
  { cmd: 'celebrate', icon: '🎉', label: 'เต้นดีใจ', hint: 'กระโดดโลดเต้น' },
  { cmd: 'wander', icon: '🚶', label: 'เดินเล่น', hint: 'ปล่อยให้ใช้ชีวิตตามใจ' },
];

export function ActionsPanel() {
  const timer = useGame(s => s.save.timer);
  const { sendCommand, setPanel } = useGame.getState();
  const busy = timer.phase === 'focus' && !isPaused(timer);
  return (
    <Sheet title="ให้ตัวละครทำอะไรดี" onClose={() => setPanel(null)}>
      {busy && <p className="mt-0 rounded-2xl bg-secondary px-4 py-3 text-sm">ตอนนี้กำลังโฟกัสอยู่ ไว้ช่วงพักค่อยเล่นกันนะ</p>}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {ACTIONS.map(a => (
          <button
            key={a.cmd} type="button" disabled={busy} onClick={() => sendCommand(a.cmd)} data-testid={`act-${a.cmd}`}
            className="flex min-h-24 flex-col items-center justify-center gap-1 rounded-[20px] border-2 border-border bg-card p-3 text-center transition hover:border-primary disabled:opacity-50"
          >
            <span className="text-3xl" aria-hidden>{a.icon}</span>
            <span className="font-medium">{a.label}</span>
            <span className="text-xs text-soft">{a.hint}</span>
          </button>
        ))}
      </div>
      <p className="mb-0 mt-3 text-xs text-soft">ระหว่างโฟกัสตัวละครจะนั่งทำงานที่โต๊ะ พอถึงเวลาพักจะลุกไปยืดเส้นเอง</p>
    </Sheet>
  );
}
