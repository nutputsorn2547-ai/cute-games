import { useState } from 'react';
import { FURNITURE } from '../../config/furniture';
import { HOUSES, floorArea, houseByLevel } from '../../config/houses';
import { bedsIn } from '../../core/house';
import { rentStatus } from '../../core/rent';
import { isOwner, useOnline } from '../../net/online';
import { useGame } from '../../state/store';
import { FundTab, HistoryTab, OnlineMembers, OnlineRent } from './HouseOnline';
import { Btn, Confirm, Dock, Label, Tabs } from '../kit';
import { fmtDate } from './itemText';

type Tab = 'info' | 'rent' | 'members' | 'move' | 'fund' | 'history';

export function HousePanel() {
  const save = useGame(s => s.save);
  const now = useGame(s => s.now);
  const g = useGame.getState();
  const [tab, setTab] = useState<Tab>('info');
  const [moveTo, setMoveTo] = useState<number | null>(null);
  const h = save.house;
  const tpl = houseByLevel(h.level);
  const me = save.player.id;
  const st = rentStatus(h.rent, me, now);
  const owner = h.members.find(m => m.userId === h.ownerId);
  const beds = bedsIn(h.layout);
  const myShare = st.state !== 'ok' ? st.myShare : null;
  const online = useOnline(s => s.mode === 'online');
  const fund = useOnline(s => s.snap?.house.fund_coins ?? 0);
  const canMove = online ? isOwner() : true;

  return (
    <Dock title="🏡 จัดการบ้าน" onClose={() => g.setPanel(null)} testId="house">
      <Tabs value={tab} onChange={setTab} testPrefix="htab" items={[
        { id: 'info', label: 'ข้อมูลบ้าน' }, { id: 'rent', label: `ค่าเช่า${st.state === 'overdue' ? ' ⚠️' : ''}` },
        { id: 'members', label: 'สมาชิก' }, ...(online ? [{ id: 'fund' as Tab, label: 'กองกลาง' }, { id: 'history' as Tab, label: 'ประวัติของ' }] : []),
        { id: 'move', label: 'ย้าย/อัปเกรด' },
      ]} />

      {tab === 'info' && (
        <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-[15px]" data-testid="house-info">
          <dt className="text-soft">ชื่อ</dt><dd className="m-0 font-medium">{tpl.name}</dd>
          <dt className="text-soft">รหัสบ้าน</dt><dd className="m-0 break-all text-sm">{h.id}</dd>
          <dt className="text-soft">เลเวล</dt><dd className="m-0" data-testid="house-level">{h.level}</dd>
          <dt className="text-soft">พื้นที่</dt><dd className="m-0">{floorArea(tpl).toFixed(0)} ตร.ม. · {tpl.floors.length} ชั้น</dd>
          <dt className="text-soft">ห้อง</dt><dd className="m-0">{tpl.description}</dd>
          <dt className="text-soft">เจ้าของ</dt><dd className="m-0">{owner?.name}</dd>
          <dt className="text-soft">สมาชิก</dt><dd className="m-0">{h.members.length}/{tpl.capacity} คน</dd>
          <dt className="text-soft">ค่าเช่า</dt><dd className="m-0">{tpl.rent} เหรียญ / {h.rent.periodDays} วัน</dd>
          <dt className="text-soft">ครบกำหนด</dt><dd className="m-0">{st.state === 'ok' ? fmtDate(st.nextDueAt) : fmtDate(st.bill.dueAt)}</dd>
          <dt className="text-soft">เฟอร์นิเจอร์</dt><dd className="m-0">วางอยู่ {h.layout.length} ชิ้น · ในคลัง {save.items.length - h.layout.length} ชิ้น</dd>
          <dt className="text-soft">เตียง</dt><dd className="m-0">{beds.length} เตียง</dd>
          {online && <><dt className="text-soft">กองกลาง</dt><dd className="m-0">🏦 {fund}</dd></>}
        </dl>
      )}

      {online && tab === 'rent' && <OnlineRent />}
      {online && tab === 'members' && <OnlineMembers />}
      {online && tab === 'fund' && <FundTab />}
      {online && tab === 'history' && <HistoryTab />}

      {!online && tab === 'rent' && (
        <div className="mt-3" data-testid="rent">
          <div className={`rounded-2xl p-3 ${st.state === 'overdue' ? 'bg-[#ffe3e6]' : 'bg-secondary'}`}>
            <div className="font-semibold" data-testid="rent-status">
              {st.state === 'ok' ? '✅ ไม่มีค่าเช่าค้าง' : st.state === 'due' ? '🧾 มีบิลค่าเช่าใหม่' : '⚠️ ค้างชำระ'}
            </div>
            <div className="text-sm">
              {st.state === 'ok'
                ? `บิลถัดไป ${tpl.rent} เหรียญ ครบกำหนด ${fmtDate(st.nextDueAt)}`
                : `ส่วนของคุณ ${myShare?.amount ?? 0} เหรียญ (ทั้งบ้าน ${st.bill.amount}) ครบกำหนด ${fmtDate(st.bill.dueAt)}`}
            </div>
            {st.state === 'overdue' && <div className="mt-1 text-xs">ไม่ต้องกังวล ของในบ้านไม่ถูกยึด จ่ายได้เมื่อมีเหรียญพอ (ระหว่างค้างจะย้ายบ้านไม่ได้)</div>}
          </div>
          {st.state !== 'ok' && (
            <Btn variant="primary" className="mt-2 w-full" data-testid="pay-rent"
              disabled={!myShare || myShare.paidAt != null || save.wallet.coins < (myShare?.amount ?? 0)} onClick={() => g.payRent()}>
              {myShare?.paidAt != null ? 'จ่ายส่วนของคุณแล้ว' : save.wallet.coins < (myShare?.amount ?? 0) ? `เหรียญไม่พอ (มี ${save.wallet.coins})` : `จ่าย ${myShare?.amount} เหรียญ`}
            </Btn>
          )}
          <label className="mt-3 flex items-center gap-2 text-[15px]">
            <input type="checkbox" data-testid="autopay" checked={save.settings.autoPayRent} onChange={e => g.setSettings({ autoPayRent: e.target.checked })} className="size-5" />
            จ่ายอัตโนมัติเมื่อบิลมาถึงและเหรียญพอ
          </label>
          <Label>ประวัติการจ่าย</Label>
          {h.rent.records.length === 0 && <p className="m-0 text-sm text-soft">ยังไม่มีบิล บิลแรกจะมาก่อนครบกำหนด 1 วัน</p>}
          <ul className="m-0 flex list-none flex-col gap-1.5 p-0" data-testid="rent-history">
            {h.rent.records.map(r => (
              <li key={r.id} className="rounded-2xl border-2 border-border px-3 py-2 text-sm">
                <div className="flex justify-between"><span>ครบกำหนด {fmtDate(r.dueAt)}</span><b>{r.status === 'paid' ? '✅ จ่ายแล้ว' : '⏳ ยังไม่จ่าย'}</b></div>
                <div className="text-xs text-soft">{r.amount} เหรียญ · {r.shares.map(s => `${h.members.find(m => m.userId === s.userId)?.name ?? 'อดีตสมาชิก'} ${s.amount}${s.paidAt ? ' ✓' : ''}`).join(' · ')}</div>
              </li>
            ))}
          </ul>
        </div>
      )}

      {!online && tab === 'members' && (
        <div className="mt-3">
          <ul className="m-0 flex list-none flex-col gap-2 p-0" data-testid="members">
            {h.members.map(m => (
              <li key={m.userId} className="rounded-2xl border-2 border-border p-3" data-testid={`member-${m.simulated ? 'sim' : 'me'}`}>
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="truncate font-medium">{m.name} {m.role === 'owner' ? '👑' : ''} {m.simulated && <span className="text-xs text-soft">(จำลอง)</span>}</div>
                    <div className="text-xs text-soft">
                      <span className={`mr-1 inline-block size-2 rounded-full ${m.presence === 'online' ? 'bg-[#7cc48b]' : 'bg-[#b9b2bd]'}`} />
                      <span data-testid="presence">{m.presence === 'online' ? 'ออนไลน์' : 'ออฟไลน์'}</span> · {m.activity} · ชั้น {m.floor + 1} · ล่าสุด {new Date(m.lastActiveAt).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' })}
                    </div>
                  </div>
                  {m.simulated && (
                    <div className="flex shrink-0 gap-1">
                      <Btn className="min-h-9 text-sm" data-testid="toggle-presence" onClick={() => g.setPresence(m.userId, m.presence === 'online' ? 'offline' : 'online')}>
                        {m.presence === 'online' ? 'ให้ออฟไลน์' : 'ให้ออนไลน์'}
                      </Btn>
                      <button type="button" aria-label={`ให้ ${m.name} ย้ายออก`} className="px-2 text-soft" onClick={() => g.removeMember(m.userId)}>🗑</button>
                    </div>
                  )}
                </div>
                <label className="mt-2 flex items-center gap-2 text-sm">
                  <span className="text-soft">เตียง</span>
                  <select value={m.bedUid ?? ''} onChange={e => g.setBed(m.userId, e.target.value || null)} data-testid="bed-select"
                    className="min-h-9 flex-1 rounded-xl border-2 border-border bg-card px-2">
                    <option value="">ไม่มี (นอนที่มุมพัก)</option>
                    {beds.map((b, i) => {
                      const user = h.members.find(x => x.bedUid === b.uid && x.userId !== m.userId);
                      return <option key={b.uid} value={b.uid}>{FURNITURE[b.itemId].name} #{i + 1}{user ? ` (ตอนนี้ของ ${user.name})` : ''}</option>;
                    })}
                  </select>
                </label>
                <div className="mt-1 text-xs text-soft">ของส่วนตัว {save.items.filter(i => i.ownerId === m.userId && i.scope === 'personal').length} ชิ้น</div>
              </li>
            ))}
          </ul>
          <div className="mt-3 rounded-2xl bg-secondary p-3 text-sm">
            <b>ทดลองบ้านร่วม (ก่อน Phase 3)</b><br />
            เพิ่มเพื่อนร่วมบ้านแบบจำลองในเครื่องนี้ เพื่อดูระบบเตียง/ออนไลน์-ออฟไลน์/แบ่งค่าเช่า ยังไม่ใช่ผู้เล่นจริงผ่านอินเทอร์เน็ต
            <Btn className="mt-2 w-full" data-testid="add-roommate" disabled={h.members.length >= tpl.capacity} onClick={() => g.addRoommate()}>
              {h.members.length >= tpl.capacity ? `เต็มแล้ว (${tpl.capacity} คน)` : '+ เพิ่มเพื่อนร่วมบ้าน (จำลอง)'}
            </Btn>
          </div>
        </div>
      )}

      {tab === 'move' && !canMove && <p className="mt-3 text-sm">เจ้าของบ้านเป็นคนย้าย/อัปเกรดบ้าน</p>}
      {tab === 'move' && canMove && (
        <ul className="m-0 mt-3 flex list-none flex-col gap-2 p-0">
          {HOUSES.map(t => {
            const here = t.level === h.level;
            const cost = t.level > h.level ? t.upgradeCost : 0;
            return (
              <li key={t.level} className={`rounded-2xl border-2 p-3 ${here ? 'border-primary' : 'border-border'}`}>
                <div className="font-medium">Lv.{t.level} {t.name} {here && '· อยู่ที่นี่'}</div>
                <div className="text-xs text-soft">{t.description}</div>
                <div className="mt-1 text-sm">{floorArea(t).toFixed(0)} ตร.ม. · {t.floors.length} ชั้น · อยู่ได้ {t.capacity} คน · ค่าเช่า {t.rent}/{h.rent.periodDays} วัน</div>
                {!here && (
                  <Btn variant={cost ? 'primary' : 'soft'} className="mt-2 w-full" data-testid={`move-${t.level}`}
                    disabled={st.state === 'overdue' || save.wallet.coins < cost || h.members.length > t.capacity}
                    onClick={() => setMoveTo(t.level)}>
                    {st.state === 'overdue' ? 'จ่ายค่าเช่าที่ค้างก่อน' : cost ? (save.wallet.coins < cost ? `ต้องใช้ ${cost} เหรียญ` : `อัปเกรด ${cost} เหรียญ`) : 'ย้ายไป (ฟรี)'}
                  </Btn>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {moveTo != null && (
        <Confirm
          title={`ย้ายไป ${houseByLevel(moveTo).name}?`}
          body={<>{moveTo > h.level ? `ใช้ ${houseByLevel(moveTo).upgradeCost} เหรียญ · ` : ''}{online && h.members.length > 1 ? 'ทุกคนในบ้านย้ายไปด้วยกัน · ' : ''}ของทุกชิ้นของคุณย้ายไปด้วย ชิ้นที่วางที่เดิมไม่ได้จะเข้าไปอยู่ในคลัง (ไม่มีอะไรหาย) · ของติดบ้านเดิม (ห้องน้ำ/ครัว) อยู่ที่บ้านเดิม</>}
          okLabel="ย้ายเลย" okTestId="confirm-move" onCancel={() => setMoveTo(null)} onOk={() => { g.moveHouse(moveTo); setMoveTo(null); }}
        />
      )}
    </Dock>
  );
}
