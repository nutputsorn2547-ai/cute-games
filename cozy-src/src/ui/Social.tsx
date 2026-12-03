import { useEffect, useRef, useState } from 'react';
import { MULTIPLAYER } from '../config/multiplayer';
import { livePositions } from '../game/presence';
import { api, flushSelf, nameOf, playHere, sendChat, statusOf, useOnline } from '../net/online';
import { useGame, type CharacterCommand } from '../state/store';
import { Btn, Dock } from './kit';

const NO_MEMBERS: never[] = [];

export const EMOTES = [
  { id: 'wave', icon: '👋', label: 'โบกมือ' },
  { id: 'hello', icon: '🙏', label: 'สวัสดี' },
  { id: 'heart', icon: '💖', label: 'หัวใจ' },
  { id: 'clap', icon: '👏', label: 'ปรบมือ' },
  { id: 'cheer', icon: '🎉', label: 'เย้!' },
  { id: 'smile', icon: '😊', label: 'ยิ้ม' },
  { id: 'sitWith', icon: '🛋️', label: 'นั่งด้วยกัน' },
] as const;

let lastEmote = 0;
export function emote(id: string) {
  const g = useGame.getState();
  if (Date.now() - lastEmote < MULTIPLAYER.emoteCooldownMs) return;
  if (g.save.timer.phase === 'focus') { g.toast('กำลังโฟกัสอยู่ เดี๋ยวพักแล้วค่อยเล่นกันนะ', 'info'); return; }
  lastEmote = Date.now();
  if (id === 'sitWith') {
    // sit next to the nearest housemate who is online
    const s = g.save;
    const mine = livePositions.get(s.player.id);
    const others = s.house.members.filter(m => m.userId !== s.player.id && m.presence === 'online')
      .map(m => ({ m, p: livePositions.get(m.userId) })).filter(x => x.p);
    if (!others.length || !mine) { g.toast('ยังไม่มีเพื่อนร่วมบ้านออนไลน์อยู่ใกล้ ๆ', 'info'); return; }
    others.sort((a, b) => Math.hypot(a.p!.x - mine.x, a.p!.z - mine.z) - Math.hypot(b.p!.x - mine.x, b.p!.z - mine.z));
    const t = others[0];
    useGame.setState({ command: { cmd: 'sitWith', at: Date.now(), target: { x: t.p!.x, z: t.p!.z, floor: t.p!.floor } }, panel: null });
    g.toast(`ไปนั่งข้าง ${t.m.name}`, 'good');
  } else {
    useGame.setState({ command: { cmd: id as CharacterCommand, at: Date.now() } });
  }
  flushSelf();
}

export function EmoteWheel({ onClose }: { onClose: () => void }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  const R = 92;
  return (
    <div className="fixed inset-0 z-40" role="dialog" aria-label="อีโมต">
      <button type="button" aria-label="ปิด" className="absolute inset-0 bg-black/10" onClick={onClose} />
      <div className="pop-in absolute bottom-[calc(150px+env(safe-area-inset-bottom))] right-[max(16px,calc(50%-150px))] size-[250px] sm:right-24" data-testid="emote-wheel">
        <div className="absolute left-1/2 top-1/2 grid size-16 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-2 border-border bg-card text-xs text-soft">อีโมต</div>
        {EMOTES.map((e, i) => {
          const a = -Math.PI / 2 + (i / EMOTES.length) * Math.PI * 2;
          return (
            <button key={e.id} type="button" data-testid={`emote-${e.id}`} aria-label={e.label}
              onClick={() => { emote(e.id); onClose(); }}
              className="absolute grid size-[62px] -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-2 border-border bg-card shadow-[var(--shadow-soft)] transition hover:scale-110 active:scale-95"
              style={{ left: 125 + Math.cos(a) * R, top: 125 + Math.sin(a) * R }}>
              <span className="text-2xl leading-none">{e.icon}</span>
              <span className="text-[10px] leading-none">{e.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

const time = (iso: string) => new Date(iso).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' });

export function ChatPanel() {
  const chat = useOnline(s => s.chat);
  const muted = useOnline(s => s.muted);
  const me = useOnline(s => s.user?.id);
  const shared = useOnline(s => (s.snap?.members.length ?? 1) > 1);
  const setPanel = useGame(s => s.setPanel);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const list = useRef<HTMLUListElement>(null);
  useEffect(() => { list.current?.lastElementChild?.scrollIntoView({ block: 'end' }); }, [chat.length]);
  const shown = chat.filter(m => !muted.includes(m.user_id));
  return (
    <Dock title="💬 แชทในบ้าน" onClose={() => setPanel(null)} testId="chat">
      {!shared && <p className="m-0 mb-2 rounded-2xl bg-secondary px-3 py-2 text-sm">ตอนนี้อยู่บ้านคนเดียว ชวนเพื่อนเข้าบ้านได้ที่เมนู เพื่อน</p>}
      <ul ref={list} className="m-0 flex list-none flex-col gap-1.5 p-0" data-testid="chat-list" aria-live="polite">
        {shown.map(m => (
          <li key={m.id} className={`max-w-[85%] rounded-2xl px-3 py-1.5 ${m.user_id === me ? 'self-end bg-primary text-on-primary' : 'self-start bg-secondary'}`} data-testid="chat-msg">
            <div className="text-[11px] opacity-75">{m.user_id === me ? 'ฉัน' : nameOf(m.user_id)} · {time(m.created_at)}</div>
            <div className="break-words text-[15px]">{m.body}</div>
            {m.user_id !== me && (
              <button type="button" className="text-[11px] underline opacity-60" onClick={() => void api.mute(m.user_id, true)}>ปิดเสียงคนนี้</button>
            )}
          </li>
        ))}
        {!shown.length && <li className="text-sm text-soft">ยังไม่มีข้อความ ทักทายกันหน่อย 👋</li>}
      </ul>
      {muted.length > 0 && (
        <div className="mt-2 text-xs text-soft">ปิดเสียงอยู่: {muted.map(id => (
          <button key={id} type="button" className="mr-2 underline" onClick={() => void api.mute(id, false)}>{nameOf(id)} (เปิด)</button>
        ))}</div>
      )}
      <form className="sticky bottom-0 mt-3 flex gap-2 bg-card pt-1" onSubmit={async e => {
        e.preventDefault();
        if (!text.trim() || busy) return;
        setBusy(true);
        if (await sendChat(text)) setText('');
        setBusy(false);
      }}>
        <input value={text} onChange={e => setText(e.target.value.slice(0, MULTIPLAYER.server.chat_max_len))} placeholder="พิมพ์ข้อความ…" data-testid="chat-input"
          className="min-h-11 w-full rounded-2xl border-2 border-border bg-card px-3 text-[16px] outline-none focus:border-primary" />
        <Btn type="submit" variant="primary" disabled={busy || !text.trim()} data-testid="chat-send">ส่ง</Btn>
      </form>
      <p className="m-0 mt-1 text-[11px] text-soft">ส่งได้ {MULTIPLAYER.server.chat_rate.max} ข้อความ / {MULTIPLAYER.server.chat_rate.window_sec} วินาที · คำไม่สุภาพจะถูกซ่อนเป็น ***</p>
    </Dock>
  );
}

/** Online chip in the top bar: account + connection. */
export function NetChip() {
  const mode = useOnline(s => s.mode);
  const conn = useOnline(s => s.conn);
  const setPanel = useGame(s => s.setPanel);
  if (mode === 'disabled' || mode === 'starting') return null;
  const label = mode === 'online'
    ? conn === 'live' ? '🟢 ออนไลน์' : conn === 'reconnecting' || conn === 'connecting' ? '🟡 กำลังต่อ…' : '🔴 ขาดการเชื่อมต่อ'
    : mode === 'needs-profile' ? '👤 ตั้งชื่อผู้ใช้' : '👤 เข้าสู่ระบบ';
  return (
    <button type="button" onClick={() => setPanel('account')} data-testid="net-chip"
      className="pointer-events-auto mt-1 rounded-full border-2 border-border bg-card/90 px-2.5 py-0.5 text-xs shadow-[var(--shadow-soft)]">
      {label}
    </button>
  );
}

/** Right-side quick buttons while online: housemates, chat, emotes. */
export function SocialDock() {
  const mode = useOnline(s => s.mode);
  const unread = useOnline(s => s.unread);
  const me = useOnline(s => s.user?.id);
  const social = useOnline(s => s.requests.filter(r => r.to_user === me).length + s.invites.filter(i => i.invitee_id === me).length + s.joinReqs.filter(j => j.user_id !== me).length);
  const members = useOnline(s => s.snap?.members ?? NO_MEMBERS);
  useOnline(s => s.statuses);
  const panel = useGame(s => s.panel);
  const setPanel = useGame(s => s.setPanel);
  const [wheel, setWheel] = useState(false);
  if (mode !== 'online') return null;
  const btn = 'pointer-events-auto relative grid size-12 place-items-center rounded-2xl border-2 border-border bg-card/95 text-xl shadow-[var(--shadow-soft)]';
  const badge = (n: number, id: string) => n > 0 && <span className="absolute -right-1.5 -top-1.5 grid min-w-5 place-items-center rounded-full bg-[#e0606f] px-1 text-[11px] text-white" data-testid={id}>{n}</span>;
  return (
    <>
      <div className="pointer-events-none absolute bottom-[calc(96px+env(safe-area-inset-bottom))] right-3 z-20 flex flex-col items-end gap-2">
        {members.length > 1 && (
          <ul className="pointer-events-auto m-0 flex list-none flex-col gap-1 rounded-2xl border-2 border-border bg-card/90 p-1.5 text-xs shadow-[var(--shadow-soft)]" data-testid="housemates" aria-label="คนในบ้าน">
            {members.map(m => {
              const st = statusOf(m.user_id);
              return <li key={m.user_id} className="whitespace-nowrap" data-testid={`mate-${m.username}`} data-status={st.key}>{st.dot} {m.user_id === me ? 'ฉัน' : m.display_name}</li>;
            })}
          </ul>
        )}
        <button type="button" className={btn} aria-label="เพื่อน" data-testid="open-friends" onClick={() => setPanel(panel === 'friends' ? null : 'friends')}>👫{badge(social, 'social-badge')}</button>
        <button type="button" className={btn} aria-label="แชท" data-testid="open-chat" onClick={() => setPanel(panel === 'chat' ? null : 'chat')}>💬{badge(unread, 'chat-badge')}</button>
        <button type="button" className={btn} aria-label="อีโมต" data-testid="open-emotes" onClick={() => setWheel(true)}>😊</button>
      </div>
      {wheel && <EmoteWheel onClose={() => setWheel(false)} />}
    </>
  );
}

/** Another tab / device controls this character: one character, one controller. */
export function TakeoverOverlay() {
  const active = useOnline(s => s.active);
  const mode = useOnline(s => s.mode);
  if (mode !== 'online' || active) return null;
  return (
    <div className="fixed inset-0 z-[60] grid place-items-center bg-black/40 p-6" role="alertdialog" aria-label="เล่นอยู่ที่อื่น" data-testid="takeover">
      <div className="pop-in w-full max-w-sm rounded-[26px] border-2 border-border bg-card p-5 text-center">
        <div className="text-3xl">🪄</div>
        <h3 className="m-0 mt-1 text-lg font-semibold">ตัวละครกำลังเล่นอยู่ในแท็บ/อุปกรณ์อื่น</h3>
        <p className="m-0 mt-1 text-sm text-soft">ตัวละครมีได้ตัวเดียว จึงควบคุมได้ทีละที่</p>
        <Btn variant="primary" className="mt-3 w-full" onClick={() => void playHere()} data-testid="play-here">เล่นที่นี่แทน</Btn>
      </div>
    </div>
  );
}
