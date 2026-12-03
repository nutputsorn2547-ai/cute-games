/** House screens in online mode: real members, shared rent, household fund, change history. */
import { useState } from 'react';
import { FURNITURE } from '../../config/furniture';
import { bedsIn } from '../../core/house';
import { api, isOwner, myPerms, nameOf, statusOf, useOnline } from '../../net/online';
import type { Perms } from '../../net/types';
import { useGame } from '../../state/store';
import { Btn, Confirm, Label } from '../kit';
import { fmtDate } from './itemText';

const PERM_LABEL: Record<keyof Perms, string> = { edit: 'จัดของส่วนกลาง', sell: 'ขายของส่วนกลาง', fund: 'ใช้เงินกองกลาง', invite: 'ชวนคนเข้าบ้าน' };

export function OnlineMembers() {
  const snap = useOnline(s => s.snap);
  useOnline(s => s.statuses);
  const layout = useGame(s => s.save.house.layout);
  const items = useGame(s => s.save.items);
  const g = useGame.getState();
  const [ask, setAsk] = useState<{ kind: 'remove' | 'leave'; id: string } | null>(null);
  if (!snap) return null;
  const owner = isOwner();
  const beds = bedsIn(layout);
  return (
    <div className="mt-3">
      <ul className="m-0 flex list-none flex-col gap-2 p-0" data-testid="members">
        {snap.members.map(m => {
          const st = statusOf(m.user_id);
          const me = m.user_id === snap.me;
          return (
            <li key={m.user_id} className="rounded-2xl border-2 border-border p-3" data-testid={`member-${m.username}`}>
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="truncate font-medium">{m.display_name} {m.role === 'owner' ? '👑' : ''} {me && <span className="text-xs text-soft">(ฉัน)</span>}</div>
                  <div className="text-xs text-soft">
                    @{m.username} · <span data-testid="presence">{st.dot} {st.label}</span>
                    {st.key === 'offline' && m.last_seen && Date.parse(m.last_seen) > 0 ? ` · ล่าสุด ${new Date(m.last_seen).toLocaleString('th-TH', { hour: '2-digit', minute: '2-digit', day: 'numeric', month: 'short' })}` : ''}
                  </div>
                </div>
                {owner && !me && <Btn variant="danger" className="min-h-9 shrink-0 text-sm" data-testid="remove-member" onClick={() => setAsk({ kind: 'remove', id: m.user_id })}>ให้ย้ายออก</Btn>}
                {!owner && me && <Btn variant="ghost" className="min-h-9 shrink-0 text-sm" data-testid="leave-house" onClick={() => setAsk({ kind: 'leave', id: m.user_id })}>ย้ายออก</Btn>}
              </div>
              <div className="mt-2 flex items-center gap-2 text-sm">
                <span className="text-soft">เตียง</span>
                {me ? (
                  <select value={m.bed_uid ?? ''} onChange={e => g.setBed(m.user_id, e.target.value || null)} data-testid="bed-select"
                    className="min-h-9 flex-1 rounded-xl border-2 border-border bg-card px-2">
                    <option value="">ไม่มี (นอนที่มุมพัก)</option>
                    {beds.map((b, i) => {
                      const user = snap.members.find(x => x.bed_uid === b.uid && x.user_id !== m.user_id);
                      return <option key={b.uid} value={b.uid} disabled={!!user}>{FURNITURE[b.itemId].name} #{i + 1}{user ? ` (ของ ${user.display_name})` : ''}</option>;
                    })}
                  </select>
                ) : <span data-testid="bed-of">{m.bed_uid ? `${FURNITURE[layout.find(p => p.uid === m.bed_uid)?.itemId ?? 'bed']?.name ?? 'เตียง'} ส่วนตัว` : 'ยังไม่มีเตียง (นอนที่มุมพัก)'}</span>}
              </div>
              <div className="mt-1 text-xs text-soft">ของส่วนตัว {items.filter(i => i.ownerId === m.user_id && i.scope === 'personal').length} ชิ้น · จ่ายค่าเช่าอัตโนมัติ {m.auto_pay ? 'เปิด' : 'ปิด'}</div>
              {m.role !== 'owner' && (
                <div className="mt-2 flex flex-wrap gap-1.5" data-testid="perms">
                  {(Object.keys(PERM_LABEL) as (keyof Perms)[]).map(k => (
                    <label key={k} className={`flex items-center gap-1 rounded-full border-2 px-2 py-0.5 text-xs ${m.perms[k] ? 'border-primary' : 'border-border'} ${owner ? '' : 'opacity-70'}`}>
                      <input type="checkbox" checked={m.perms[k]} disabled={!owner} data-testid={`perm-${k}`} onChange={e => void api.setPerms(m.user_id, { [k]: e.target.checked })} />
                      {PERM_LABEL[k]}
                    </label>
                  ))}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {owner && (
        <label className="mt-3 flex items-center gap-2 text-sm">
          <input type="checkbox" className="size-5" checked={snap.house.require_approval} onChange={e => void api.setApproval(e.target.checked)} data-testid="require-approval" />
          คนที่เข้าด้วยรหัส/ลิงก์ ต้องรอเจ้าของบ้านอนุมัติก่อน
        </label>
      )}
      <Btn className="mt-3 w-full" onClick={() => g.setPanel('friends')} data-testid="go-invite">👫 ชวนเพื่อนเข้าบ้าน ({snap.members.length}/{snap.template.capacity})</Btn>
      {ask && (
        <Confirm
          title={ask.kind === 'remove' ? `ให้ ${nameOf(ask.id)} ย้ายออก?` : 'ย้ายออกจากบ้านนี้?'}
          body={ask.kind === 'remove'
            ? 'ของส่วนตัวของเขาจะย้ายไปด้วยทั้งหมด (ไม่มีอะไรหาย) เขาจะกลับไปบ้านเดิมของตัวเอง'
            : 'ของส่วนตัวของคุณย้ายไปด้วยทั้งหมด คุณจะกลับไปบ้านเดิมของตัวเอง (ต้องจ่ายค่าเช่าส่วนของคุณให้ครบก่อน)'}
          okLabel={ask.kind === 'remove' ? 'ให้ย้ายออก' : 'ย้ายออก'} okTestId="confirm-member"
          onCancel={() => setAsk(null)}
          onOk={() => { void (ask.kind === 'remove' ? api.removeMember(ask.id) : api.leaveHouse()); setAsk(null); }}
        />
      )}
    </div>
  );
}

export function OnlineRent() {
  const snap = useOnline(s => s.snap);
  const coins = useGame(s => s.save.wallet.coins);
  const autoPay = useGame(s => s.save.settings.autoPayRent);
  const g = useGame.getState();
  const [mode, setMode] = useState<'equal' | 'percent' | 'fixed' | null>(null);
  const [split, setSplit] = useState<Record<string, number>>({});
  if (!snap) return null;
  const owner = isOwner();
  const perms = myPerms();
  const bill = snap.bills.find(b => b.status === 'unpaid') ?? null;
  const now = Date.now();
  const overdue = !!bill && Date.parse(bill.due_at) < now;
  const mine = bill?.shares.find(s => s.user_id === snap.me) ?? null;
  const paidSum = bill ? bill.shares.filter(s => s.paid_at).reduce((a, s) => a + s.amount, 0) : 0;
  const rent = snap.template.rent;
  const editMode = mode ?? snap.house.rent_mode;
  const values = { ...snap.house.rent_split, ...split };
  const total = snap.members.reduce((a, m) => a + (Number(values[m.user_id]) || 0), 0);
  const splitOk = editMode === 'equal' || (editMode === 'percent' ? total === 100 : total === rent);
  const modeLabel = { equal: 'หารเท่ากัน', percent: 'ตามเปอร์เซ็นต์', fixed: 'กำหนดจำนวนเอง' } as const;
  return (
    <div className="mt-3" data-testid="rent">
      <div className={`rounded-2xl p-3 ${overdue ? 'bg-[#ffe3e6]' : 'bg-secondary'}`}>
        <div className="font-semibold" data-testid="rent-status">{!bill ? '✅ ไม่มีค่าเช่าค้าง' : overdue ? '⚠️ ค้างชำระ' : '🧾 มีบิลค่าเช่า'}</div>
        <div className="text-sm">
          {bill
            ? <>ทั้งบ้าน <b data-testid="rent-total">{bill.amount}</b> เหรียญ · จ่ายแล้ว {paidSum} · ครบกำหนด {fmtDate(Date.parse(bill.due_at))}</>
            : <>บิลถัดไป {rent} เหรียญ ครบกำหนด {fmtDate(Date.parse(snap.house.next_due_at))}</>}
        </div>
        <div className="text-xs text-soft">สมาชิก {snap.members.length} คน · แบ่งแบบ{modeLabel[snap.house.rent_mode]}</div>
        {overdue && <div className="mt-1 text-xs">ของในบ้านไม่ถูกยึด จ่ายได้เมื่อมีเหรียญพอ</div>}
      </div>
      {bill && (
        <ul className="m-0 mt-2 flex list-none flex-col gap-1.5 p-0" data-testid="rent-shares">
          {bill.shares.map(s => (
            <li key={s.user_id} className="flex items-center justify-between gap-2 rounded-2xl border-2 border-border px-3 py-2 text-sm" data-testid={`share-${s.user_id === snap.me ? 'me' : 'other'}`}>
              <span className="min-w-0 truncate">{s.user_id === snap.me ? 'ฉัน' : nameOf(s.user_id)} · {s.amount} เหรียญ</span>
              <span className="shrink-0" data-testid="share-state">
                {s.paid_at ? `✅ จ่ายแล้ว${s.paid_from === 'fund' ? ' (กองกลาง)' : ''}` : overdue ? '⚠️ ค้าง' : '⏳ ยังไม่จ่าย'}
              </span>
              {!s.paid_at && s.user_id !== snap.me && perms.fund && (
                <Btn variant="ghost" className="min-h-8 shrink-0 text-xs" disabled={snap.house.fund_coins < s.amount} onClick={() => void api.payRent(bill.id, s.user_id, 'fund')}>จ่ายจากกองกลาง</Btn>
              )}
            </li>
          ))}
        </ul>
      )}
      {bill && mine && !mine.paid_at && (
        <div className="mt-2 flex gap-2">
          <Btn variant="primary" className="flex-1" data-testid="pay-rent" disabled={coins < mine.amount} onClick={() => g.payRent()}>
            {coins < mine.amount ? `เหรียญไม่พอ (มี ${coins})` : `จ่ายส่วนของฉัน ${mine.amount}`}
          </Btn>
          {perms.fund && (
            <Btn className="flex-1" data-testid="pay-rent-fund" disabled={snap.house.fund_coins < mine.amount} onClick={() => void api.payRent(bill.id, null, 'fund')}>จ่ายจากกองกลาง</Btn>
          )}
        </div>
      )}
      <label className="mt-3 flex items-center gap-2 text-[15px]">
        <input type="checkbox" data-testid="autopay" checked={autoPay} onChange={e => g.setSettings({ autoPayRent: e.target.checked })} className="size-5" />
        จ่ายส่วนของฉันอัตโนมัติเมื่อบิลมาและเหรียญพอ
      </label>

      <Label>การแบ่งค่าเช่า (มีผลตั้งแต่บิลถัดไป)</Label>
      <div className="flex flex-wrap gap-1.5" role="group">
        {(['equal', 'percent', 'fixed'] as const).map(m => (
          <Btn key={m} variant={editMode === m ? 'primary' : 'ghost'} className="min-h-9 text-sm" disabled={!owner} data-testid={`split-${m}`}
            onClick={() => { setMode(m); setSplit({}); }}>{modeLabel[m]}</Btn>
        ))}
      </div>
      {editMode !== 'equal' && (
        <ul className="m-0 mt-2 flex list-none flex-col gap-1.5 p-0">
          {snap.members.map(m => (
            <li key={m.user_id} className="flex items-center justify-between gap-2 text-sm">
              <span className="min-w-0 truncate">{m.user_id === snap.me ? 'ฉัน' : m.display_name}</span>
              <span className="flex items-center gap-1">
                <input type="number" min={0} inputMode="numeric" disabled={!owner} data-testid={`split-val-${m.username}`}
                  value={values[m.user_id] ?? ''} onChange={e => setSplit(s => ({ ...s, [m.user_id]: Math.max(0, Math.floor(+e.target.value || 0)) }))}
                  className="min-h-9 w-20 rounded-xl border-2 border-border bg-card px-2 text-right" />
                {editMode === 'percent' ? '%' : 'เหรียญ'}
              </span>
            </li>
          ))}
          <li className={`text-xs ${splitOk ? 'text-soft' : 'text-[#d0566a]'}`}>รวม {total}{editMode === 'percent' ? '% (ต้องได้ 100%)' : ` / ${rent} เหรียญ`}</li>
        </ul>
      )}
      {owner && (mode !== null || Object.keys(split).length > 0) && (
        <Btn variant="primary" className="mt-2 w-full" disabled={!splitOk} data-testid="split-save"
          onClick={async () => { await api.setSplit(editMode, editMode === 'equal' ? {} : Object.fromEntries(snap.members.map(m => [m.user_id, Number(values[m.user_id]) || 0]))); setMode(null); setSplit({}); }}>
          บันทึกการแบ่ง
        </Btn>
      )}
      {!owner && <p className="m-0 mt-1 text-xs text-soft">เจ้าของบ้านเป็นคนตั้งการแบ่ง</p>}

      <Label>ประวัติบิล</Label>
      <ul className="m-0 flex list-none flex-col gap-1.5 p-0" data-testid="rent-history">
        {snap.bills.map(b => (
          <li key={b.id} className="rounded-2xl border-2 border-border px-3 py-2 text-sm">
            <div className="flex justify-between"><span>ครบกำหนด {fmtDate(Date.parse(b.due_at))}</span><b>{b.status === 'paid' ? '✅ จ่ายแล้ว' : '⏳ ยังไม่จ่าย'}</b></div>
            <div className="text-xs text-soft">{b.amount} เหรียญ · {b.shares.map(s => `${s.user_id === snap.me ? 'ฉัน' : nameOf(s.user_id)} ${s.amount}${s.paid_at ? ' ✓' : ''}`).join(' · ')}</div>
          </li>
        ))}
        {!snap.bills.length && <li className="text-sm text-soft">ยังไม่มีบิล บิลแรกจะมาก่อนครบกำหนด 1 วัน</li>}
      </ul>
    </div>
  );
}

const TX_LABEL: Record<string, string> = { deposit: 'ใส่เงิน', purchase: 'ซื้อของ', rent: 'ค่าเช่า', upgrade: 'อัปเกรดบ้าน', refund: 'คืนเงิน', sale: 'ขายของ' };

export function FundTab() {
  const snap = useOnline(s => s.snap);
  const coins = useGame(s => s.save.wallet.coins);
  const [amt, setAmt] = useState(50);
  const [busy, setBusy] = useState(false);
  if (!snap) return null;
  return (
    <div className="mt-3" data-testid="fund">
      <div className="rounded-2xl bg-secondary p-3">
        <div className="text-sm text-soft">เงินกองกลางของบ้าน</div>
        <div className="text-2xl font-semibold" data-testid="fund-coins">🏦 {snap.house.fund_coins.toLocaleString('th-TH')}</div>
        <div className="text-xs text-soft">ใส่ได้ทุกคน · ใช้ได้เฉพาะเจ้าของบ้านและคนที่ได้รับสิทธิ์ · เงินส่วนตัวของใครก็ใช้แทนคนอื่นไม่ได้</div>
      </div>
      <div className="mt-2 flex gap-2">
        <input type="number" min={1} max={coins} value={amt} onChange={e => setAmt(Math.max(1, Math.floor(+e.target.value || 1)))} data-testid="fund-amount"
          className="min-h-11 w-28 rounded-2xl border-2 border-border bg-card px-3" />
        <Btn variant="primary" className="flex-1" disabled={busy || amt > coins} data-testid="fund-deposit"
          onClick={async () => { setBusy(true); await api.deposit(amt, crypto.randomUUID()); setBusy(false); }}>
          ใส่กองกลาง (มี {coins})
        </Btn>
      </div>
      <Label>ความเคลื่อนไหว</Label>
      <ul className="m-0 flex list-none flex-col gap-1.5 p-0" data-testid="fund-log">
        {snap.fund_log.map(t => (
          <li key={t.id} className="flex justify-between gap-2 rounded-2xl border-2 border-border px-3 py-2 text-sm">
            <span className="min-w-0 truncate">{TX_LABEL[t.kind] ?? t.kind} · {nameOf(t.user_id)}{t.note ? ` · ${t.note}` : ''}</span>
            <b className={t.amount < 0 ? 'text-[#d0566a]' : ''}>{t.amount > 0 ? '+' : ''}{t.amount}</b>
          </li>
        ))}
        {!snap.fund_log.length && <li className="text-sm text-soft">ยังไม่มีรายการ</li>}
      </ul>
    </div>
  );
}

const ACT: Record<string, string> = { place: '📍 วาง', fixture: '🏠 ของติดบ้าน', buy: '🛒 ซื้อ', sell: '💰 ขาย', move: '↔️ ย้าย', store: '📦 เก็บ', color: '🎨 เปลี่ยนสี', scope: '🔁 เปลี่ยนเจ้าของ', import: '📥 นำเข้า', leave: '🚪 ย้ายออกพร้อมของ' };
export function HistoryTab() {
  const snap = useOnline(s => s.snap);
  if (!snap) return null;
  return (
    <ul className="m-0 mt-3 flex list-none flex-col gap-1.5 p-0" data-testid="history">
      {snap.history.map(h => (
        <li key={h.id} className="rounded-2xl border-2 border-border px-3 py-2 text-sm">
          <div>{ACT[h.action] ?? h.action} {FURNITURE[h.item_id ?? '']?.name ?? h.item_id ?? ''}</div>
          <div className="text-xs text-soft">{nameOf(h.user_id)} · {new Date(h.created_at).toLocaleString('th-TH', { dateStyle: 'short', timeStyle: 'short' })}</div>
        </li>
      ))}
      {!snap.history.length && <li className="text-sm text-soft">ยังไม่มีการเปลี่ยนแปลง</li>}
    </ul>
  );
}
