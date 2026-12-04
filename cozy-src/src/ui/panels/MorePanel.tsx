import { useGame, type Panel } from '../../state/store';
import { Dock } from '../kit';
import { useOnline } from '../../net/online';

const NET_ONLY = new Set(['account', 'friends', 'chat']);

const ITEMS: { id: Exclude<Panel, null>; icon: string; label: string; hint: string }[] = [
  { id: 'account', icon: '👤', label: 'บัญชี / ออนไลน์', hint: 'เข้าสู่ระบบ เล่นกับเพื่อน' },
  { id: 'friends', icon: '👫', label: 'เพื่อน', hint: 'ค้นหา เพิ่มเพื่อน คำเชิญเข้าบ้าน' },
  { id: 'chat', icon: '💬', label: 'แชทในบ้าน', hint: 'คุยกับคนในบ้าน' },
  { id: 'life', icon: '🍚', label: 'อาหาร + สัตว์เลี้ยง', hint: 'ตู้เย็น เมนู สารอาหาร น้องหมาแมว' },
  { id: 'leisure', icon: '🎨', label: 'ตอนพักทำอะไร', hint: 'ดูหนัง เล่นเกม วาดรูป ถักไหมพรม' },
  { id: 'actions', icon: '🧸', label: 'กิจกรรม', hint: 'สั่งตัวละครนอน ยืดเส้น ดื่มน้ำ' },
  { id: 'inventory', icon: '📦', label: 'คลังของ', hint: 'ของที่ซื้อแล้ว วาง/เก็บ/ขาย' },
  { id: 'house', icon: '🏡', label: 'บ้านและค่าเช่า', hint: 'ข้อมูลบ้าน สมาชิก ค่าเช่า ย้ายบ้าน' },
  { id: 'character', icon: '🎨', label: 'แก้ไขตัวละคร', hint: 'หน้าตา ผม ตา ปาก' },
  { id: 'stats', icon: '📊', label: 'สถิติ', hint: 'เวลาโฟกัสและประวัติ' },
  { id: 'settings', icon: '⚙️', label: 'ตั้งค่า', hint: 'ธีม เสียง สำรองเซฟ' },
];

export function MorePanel() {
  const setPanel = useGame(s => s.setPanel);
  const netOn = useOnline(s => s.mode !== 'disabled' && s.mode !== 'starting');
  const items = netOn ? ITEMS : ITEMS.filter(i => !NET_ONLY.has(i.id));
  return (
    <Dock title="เมนูเพิ่มเติม" onClose={() => setPanel(null)} testId="more">
      <ul className="m-0 grid list-none grid-cols-2 gap-2 p-0">
        {items.map(i => (
          <li key={i.id}>
            <button type="button" data-testid={`nav-${i.id}`} onClick={() => setPanel(i.id)}
              className="flex h-full w-full flex-col items-start gap-0.5 rounded-2xl border-2 border-border bg-card p-3 text-left transition hover:bg-secondary">
              <span className="text-2xl" aria-hidden>{i.icon}</span>
              <span className="font-medium">{i.label}</span>
              <span className="text-xs text-soft">{i.hint}</span>
            </button>
          </li>
        ))}
      </ul>
    </Dock>
  );
}
