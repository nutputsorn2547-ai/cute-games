import { useEffect, useState } from 'react';
import { api, isOwner, myPerms, nameOf, statusOf, useOnline } from '../../net/online';
import type { Card, Invitation } from '../../net/types';
import { useGame } from '../../state/store';
import { Btn, Confirm, Dock, Label, Tabs } from '../kit';

type Tab = 'friends' | 'requests' | 'search' | 'invites';
const input = 'min-h-11 w-full rounded-2xl border-2 border-border bg-card px-3 text-[16px] outline-none focus:border-primary';
const until = (iso: string) => {
  const ms = Date.parse(iso) - Date.now();
  if (ms <= 0) return 'หมดอายุแล้ว';
  const h = Math.floor(ms / 3600000);
  return h >= 24 ? `เหลือ ${Math.floor(h / 24)} วัน` : h >= 1 ? `เหลือ ${h} ชม.` : `เหลือ ${Math.ceil(ms / 60000)} นาที`;
};
export const inviteLink = (code: string) => `${location.origin}${location.pathname}?invite=${code}`;

function Avatar({ card }: { card: { display_name: string; appearance?: unknown } }) {
  const a = (card.appearance ?? {}) as { hairColor?: string; skin?: string };
  return (
    <span className="grid size-10 shrink-0 place-items-center rounded-full border-2 border-border text-lg" aria-hidden
      style={{ background: `linear-gradient(${a.hairColor ?? '#f2a7b8'} 45%, ${a.skin ?? '#ffe0cc'} 45%)` }}>
      {card.display_name.slice(0, 1)}
    </span>
  );
}

function FriendsList() {
  const friends = useOnline(s => s.friends);
  useOnline(s => s.statuses); // re-render on status changes
  const snap = useOnline(s => s.snap);
  const [view, setView] = useState<string | null>(null);
  const [ask, setAsk] = useState<{ kind: 'remove' | 'block'; id: string } | null>(null);
  const canInvite = myPerms().invite;
  const full = !!snap && snap.members.length >= snap.template.capacity;
  if (!friends.length) return <p className="mt-3 text-sm text-soft">ยังไม่มีเพื่อน ไปที่แท็บ "ค้นหา" แล้วพิมพ์ชื่อผู้ใช้ของเพื่อน</p>;
  return (
    <ul className="m-0 mt-3 flex list-none flex-col gap-2 p-0" data-testid="friend-list">
      {friends.map(f => {
        const st = statusOf(f.user_id);
        const here = snap?.members.some(m => m.user_id === f.user_id);
        return (
          <li key={f.user_id} className="rounded-2xl border-2 border-border p-2.5" data-testid={`friend-${f.username}`}>
            <div className="flex items-center gap-2.5">
              <Avatar card={f} />
              <button type="button" className="min-w-0 flex-1 text-left" onClick={() => setView(view === f.user_id ? null : f.user_id)}>
                <div className="truncate font-medium">{f.display_name}</div>
                <div className="truncate text-xs text-soft">@{f.username} · <span data-testid="friend-status">{st.dot} {st.label}</span>{here ? ' · บ้านเดียวกัน' : ''}</div>
              </button>
              {!here && canInvite && (
                <Btn className="min-h-9 shrink-0 text-sm" disabled={full} data-testid="invite-friend" onClick={() => void api.inviteFriend(f.user_id)}>
                  {full ? 'บ้านเต็ม' : '🏠 ชวน'}
                </Btn>
              )}
            </div>
            {view === f.user_id && (
              <div className="mt-2 flex flex-wrap gap-1.5 border-t-2 border-border pt-2 text-sm">
                <div className="w-full text-xs text-soft">ออนไลน์ล่าสุด {f.last_seen && Date.parse(f.last_seen) > 0 ? new Date(f.last_seen).toLocaleString('th-TH') : '-'} · {f.in_shared_home ? 'อยู่บ้านร่วม' : 'อยู่บ้านตัวเอง'}</div>
                <Btn variant="ghost" className="min-h-9 text-sm" onClick={() => setAsk({ kind: 'remove', id: f.user_id })}>ลบเพื่อน</Btn>
                <Btn variant="danger" className="min-h-9 text-sm" onClick={() => setAsk({ kind: 'block', id: f.user_id })}>บล็อก</Btn>
              </div>
            )}
          </li>
        );
      })}
      {ask && (
        <Confirm title={ask.kind === 'remove' ? `ลบ ${nameOf(ask.id)} ออกจากเพื่อน?` : `บล็อก ${nameOf(ask.id)}?`}
          body={ask.kind === 'remove' ? 'ส่งคำขอเป็นเพื่อนใหม่ได้ภายหลัง' : 'จะไม่เห็นกันในการค้นหา ส่งคำขอ/คำเชิญไม่ได้ และซ่อนแชทของคนนี้'}
          okLabel={ask.kind === 'remove' ? 'ลบ' : 'บล็อก'} onCancel={() => setAsk(null)}
          onOk={() => { void (ask.kind === 'remove' ? api.removeFriend(ask.id) : api.block(ask.id, true)); setAsk(null); }} />
      )}
    </ul>
  );
}

function Requests() {
  const me = useOnline(s => s.user?.id);
  const reqs = useOnline(s => s.requests);
  const cards = useOnline(s => s.cards);
  const blocked = useOnline(s => s.blocked);
  const incoming = reqs.filter(r => r.to_user === me);
  const outgoing = reqs.filter(r => r.from_user === me);
  const card = (id: string): Card => cards[id] ?? { user_id: id, username: '…', display_name: '…' };
  return (
    <div className="mt-3" data-testid="requests">
      <Label>คำขอที่ได้รับ ({incoming.length})</Label>
      {!incoming.length && <p className="m-0 text-sm text-soft">ไม่มีคำขอใหม่</p>}
      <ul className="m-0 flex list-none flex-col gap-2 p-0">
        {incoming.map(r => (
          <li key={r.id} className="flex items-center gap-2 rounded-2xl border-2 border-border p-2.5" data-testid="req-in">
            <Avatar card={card(r.from_user)} />
            <div className="min-w-0 flex-1"><div className="truncate font-medium">{card(r.from_user).display_name}</div><div className="text-xs text-soft">@{card(r.from_user).username}</div></div>
            <Btn variant="primary" className="min-h-9 text-sm" data-testid="req-accept" onClick={() => void api.respondRequest(r.id, true)}>รับ</Btn>
            <Btn variant="ghost" className="min-h-9 text-sm" data-testid="req-reject" onClick={() => void api.respondRequest(r.id, false)}>ปฏิเสธ</Btn>
          </li>
        ))}
      </ul>
      <Label>คำขอที่ส่งไป ({outgoing.length})</Label>
      {!outgoing.length && <p className="m-0 text-sm text-soft">-</p>}
      <ul className="m-0 flex list-none flex-col gap-2 p-0">
        {outgoing.map(r => (
          <li key={r.id} className="flex items-center gap-2 rounded-2xl border-2 border-border p-2.5" data-testid="req-out">
            <Avatar card={card(r.to_user)} />
            <div className="min-w-0 flex-1"><div className="truncate font-medium">{card(r.to_user).display_name}</div><div className="text-xs text-soft">รอการตอบรับ</div></div>
            <Btn variant="ghost" className="min-h-9 text-sm" data-testid="req-cancel" onClick={() => void api.cancelRequest(r.id)}>ยกเลิก</Btn>
          </li>
        ))}
      </ul>
      {blocked.length > 0 && (
        <>
          <Label>ที่บล็อกไว้</Label>
          <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
            {blocked.map(id => (
              <li key={id} className="flex items-center justify-between rounded-2xl border-2 border-border px-3 py-2 text-sm">
                {cards[id]?.display_name ?? 'ผู้เล่น'} <Btn variant="ghost" className="min-h-9 text-sm" onClick={() => void api.block(id, false)}>เลิกบล็อก</Btn>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

function Search() {
  const [q, setQ] = useState('');
  const [res, setRes] = useState<Awaited<ReturnType<typeof api.search>>>([]);
  const [busy, setBusy] = useState(false);
  const run = async () => {
    if (q.trim().length < 2) return;
    setBusy(true);
    try { setRes(await api.search(q.trim().toLowerCase())); } catch { setRes([]); }
    setBusy(false);
  };
  return (
    <div className="mt-3">
      <form className="flex gap-2" onSubmit={e => { e.preventDefault(); void run(); }}>
        <input className={input} placeholder="ชื่อผู้ใช้ของเพื่อน" value={q} onChange={e => setQ(e.target.value)} autoCapitalize="none" spellCheck={false} data-testid="search-input" />
        <Btn type="submit" variant="primary" disabled={busy} data-testid="search-go">ค้นหา</Btn>
      </form>
      <ul className="m-0 mt-3 flex list-none flex-col gap-2 p-0" data-testid="search-results">
        {res.map(u => (
          <li key={u.user_id} className="flex items-center gap-2 rounded-2xl border-2 border-border p-2.5" data-testid={`result-${u.username}`}>
            <Avatar card={u} />
            <div className="min-w-0 flex-1"><div className="truncate font-medium">{u.display_name}</div><div className="text-xs text-soft">@{u.username}</div></div>
            {u.is_friend ? <span className="text-sm text-soft">เป็นเพื่อนแล้ว</span>
              : u.pending ? <span className="text-sm text-soft">{u.pending === 'sent' ? 'ส่งคำขอแล้ว' : 'รอคุณตอบรับ'}</span>
              : <Btn className="min-h-9 text-sm" data-testid="add-friend" onClick={async () => { if (await api.sendRequest(u.username)) void run(); }}>+ เพิ่มเพื่อน</Btn>}
          </li>
        ))}
      </ul>
      {!res.length && <p className="text-sm text-soft">ค้นหาด้วยชื่อผู้ใช้ (อย่างน้อย 2 ตัวอักษร)</p>}
    </div>
  );
}

function InvitationCenter() {
  const me = useOnline(s => s.user?.id);
  const snap = useOnline(s => s.snap);
  const invites = useOnline(s => s.invites);
  const joinReqs = useOnline(s => s.joinReqs);
  const cards = useOnline(s => s.cards);
  const pending = useOnline(s => s.pendingCode);
  const [code, setCode] = useState(pending ?? '');
  const [hours, setHours] = useState(24);
  const [made, setMade] = useState<{ code: string; expires_at: string } | null>(null);
  const [copied, setCopied] = useState(false);
  useEffect(() => { if (pending) setCode(pending); }, [pending]);
  const perms = myPerms();
  const house = snap?.house.id;
  const received = invites.filter(i => i.invitee_id === me);
  const sent = invites.filter(i => i.house_id === house && i.invitee_id !== me);
  const reqsHere = joinReqs.filter(j => j.house_id === house && j.user_id !== me);
  const mine = joinReqs.filter(j => j.user_id === me);
  const who = (i: Invitation) => (i.invitee_id ? cards[i.invitee_id]?.display_name ?? 'เพื่อน' : `รหัส ${i.code}`);
  const shared = (snap?.members.length ?? 1) > 1;
  return (
    <div className="mt-3" data-testid="invites">
      <Label>คำเชิญเข้าบ้านที่ได้รับ ({received.length})</Label>
      {!received.length && <p className="m-0 text-sm text-soft">ยังไม่มีคำเชิญ</p>}
      <ul className="m-0 flex list-none flex-col gap-2 p-0">
        {received.map(i => (
          <li key={i.id} className="rounded-2xl border-2 border-border p-2.5" data-testid="invite-in">
            <div className="font-medium">{cards[i.inviter_id]?.display_name ?? 'เพื่อน'} ชวนไปอยู่บ้านด้วยกัน</div>
            <div className="text-xs text-soft">{until(i.expires_at)}{shared ? ' · ตอนนี้คุณอยู่บ้านร่วมอยู่ ต้องย้ายออกก่อน' : ' · บ้านเดิมของคุณจะถูกเก็บไว้ ของส่วนตัวย้ายไปด้วย'}</div>
            <div className="mt-2 flex gap-2">
              <Btn variant="primary" className="flex-1" data-testid="invite-accept" onClick={() => void api.respondInvite(i.id, true)}>ตอบรับ</Btn>
              <Btn variant="ghost" className="flex-1" data-testid="invite-reject" onClick={() => void api.respondInvite(i.id, false)}>ปฏิเสธ</Btn>
            </div>
          </li>
        ))}
      </ul>

      <Label>มีรหัสเชิญ / ลิงก์?</Label>
      <form className="flex gap-2" onSubmit={e => { e.preventDefault(); if (code.trim()) void api.redeem(code); }}>
        <input className={`${input} uppercase`} placeholder="รหัส 8 ตัว" value={code} maxLength={12} onChange={e => setCode(e.target.value.toUpperCase())} data-testid="code-input" />
        <Btn type="submit" variant="primary" data-testid="code-redeem">เข้าบ้าน</Btn>
      </form>
      {mine.map(j => (
        <div key={j.id} className="mt-2 flex items-center justify-between rounded-2xl bg-secondary px-3 py-2 text-sm" data-testid="my-join-request">
          ⏳ รอเจ้าของบ้านอนุมัติ
          <Btn variant="ghost" className="min-h-9 text-sm" onClick={() => void api.cancelJoin(j.id)}>ยกเลิก</Btn>
        </div>
      ))}

      {perms.invite && (
        <>
          <Label>ชวนคนเข้าบ้านนี้ ({snap?.members.length}/{snap?.template.capacity} คน)</Label>
          <div className="flex items-center gap-2 text-sm">
            <span className="text-soft">รหัสหมดอายุใน</span>
            <select value={hours} onChange={e => setHours(+e.target.value)} className="min-h-10 rounded-xl border-2 border-border bg-card px-2" data-testid="code-hours">
              {[1, 6, 24, 72, 168].map(h => <option key={h} value={h}>{h < 24 ? `${h} ชม.` : `${h / 24} วัน`}</option>)}
            </select>
            <Btn className="flex-1" data-testid="code-create" onClick={async () => { const r = await api.createCode(hours); if (r) { setMade(r); setCopied(false); } }}>สร้างรหัส/ลิงก์</Btn>
          </div>
          {made && (
            <div className="mt-2 rounded-2xl bg-secondary p-3" data-testid="code-made">
              <div className="text-center text-2xl font-semibold tracking-[0.2em]" data-testid="code-value">{made.code}</div>
              <div className="mt-1 break-all text-center text-xs">{inviteLink(made.code)}</div>
              <Btn className="mt-2 w-full" onClick={async () => { try { await navigator.clipboard.writeText(inviteLink(made.code)); setCopied(true); } catch { setCopied(false); } }}>
                {copied ? 'คัดลอกลิงก์แล้ว ✓' : '📋 คัดลอกลิงก์เชิญ'}
              </Btn>
            </div>
          )}
          {reqsHere.length > 0 && <Label>ขอเข้าบ้าน รออนุมัติ ({reqsHere.length})</Label>}
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {reqsHere.map(j => (
              <li key={j.id} className="flex items-center gap-2 rounded-2xl border-2 border-border p-2.5" data-testid="join-request">
                <div className="min-w-0 flex-1 font-medium">{cards[j.user_id]?.display_name ?? 'ผู้เล่น'} <span className="text-xs text-soft">@{cards[j.user_id]?.username}</span></div>
                {isOwner() ? (
                  <>
                    <Btn variant="primary" className="min-h-9 text-sm" data-testid="join-approve" onClick={() => void api.reviewJoin(j.id, true)}>อนุมัติ</Btn>
                    <Btn variant="ghost" className="min-h-9 text-sm" data-testid="join-reject" onClick={() => void api.reviewJoin(j.id, false)}>ปฏิเสธ</Btn>
                  </>
                ) : <span className="text-xs text-soft">รอเจ้าของบ้าน</span>}
              </li>
            ))}
          </ul>
          {sent.length > 0 && <Label>คำเชิญที่ส่งไป</Label>}
          <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
            {sent.map(i => (
              <li key={i.id} className="flex items-center justify-between gap-2 rounded-2xl border-2 border-border px-3 py-2 text-sm" data-testid="invite-out">
                <span className="min-w-0 truncate">{who(i)} · <span className="text-soft">{until(i.expires_at)}</span></span>
                <Btn variant="ghost" className="min-h-9 shrink-0 text-sm" onClick={() => void api.cancelInvite(i.id)}>ยกเลิก</Btn>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

export function FriendsPanel() {
  const setPanel = useGame(s => s.setPanel);
  const mode = useOnline(s => s.mode);
  const me = useOnline(s => s.user?.id);
  const incoming = useOnline(s => s.requests.filter(r => r.to_user === me).length);
  const invites = useOnline(s => s.invites.filter(i => i.invitee_id === me).length + (s.pendingCode ? 1 : 0));
  const [tab, setTab] = useState<Tab>(useOnline.getState().pendingCode ? 'invites' : 'friends');
  if (mode !== 'online') {
    return (
      <Dock title="👫 เพื่อน" onClose={() => setPanel(null)} testId="friends">
        <p className="text-sm">เข้าสู่ระบบก่อนเพื่อเพิ่มเพื่อนและชวนมาอยู่บ้านด้วยกัน</p>
        <Btn variant="primary" className="w-full" onClick={() => setPanel('account')}>ไปหน้าบัญชี</Btn>
      </Dock>
    );
  }
  return (
    <Dock title="👫 เพื่อนและคำเชิญ" onClose={() => setPanel(null)} testId="friends">
      <Tabs value={tab} onChange={setTab} testPrefix="ftab" items={[
        { id: 'friends', label: 'เพื่อน' }, { id: 'requests', label: `คำขอ${incoming ? ` (${incoming})` : ''}` },
        { id: 'search', label: 'ค้นหา' }, { id: 'invites', label: `คำเชิญบ้าน${invites ? ` (${invites})` : ''}` },
      ]} />
      {tab === 'friends' && <FriendsList />}
      {tab === 'requests' && <Requests />}
      {tab === 'search' && <Search />}
      {tab === 'invites' && <InvitationCenter />}
    </Dock>
  );
}
