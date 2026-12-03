import { useState } from 'react';
import {
  createProfile, forgotPassword, importGuestNow, setNewPassword, signIn, signOut, signUp, usernameAvailable, useOnline,
} from '../../net/online';
import { useGame } from '../../state/store';
import { Btn, Dock, Label, Tabs } from '../kit';

const input = 'min-h-11 w-full rounded-2xl border-2 border-border bg-card px-3 text-[16px] outline-none focus:border-primary';

function Field({ label, ...rest }: React.InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  return (
    <label className="mt-2 block text-sm">
      <span className="text-soft">{label}</span>
      <input className={`${input} mt-1`} {...rest} />
    </label>
  );
}

function Msg({ text, tone = 'warn' }: { text: string | null; tone?: 'warn' | 'good' }) {
  if (!text) return null;
  return <p className={`m-0 mt-2 rounded-2xl px-3 py-2 text-sm ${tone === 'warn' ? 'bg-[#ffe3e6]' : 'bg-secondary'}`} role="status" data-testid="account-msg">{text}</p>;
}

function SignInForms() {
  const [tab, setTab] = useState<'login' | 'register' | 'forgot'>('login');
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ t: string; tone: 'warn' | 'good' } | null>(null);
  const code = useOnline(s => s.pendingCode);
  const go = async (fn: () => Promise<string | null>, okMsg?: string) => {
    setBusy(true); setMsg(null);
    const err = await fn();
    setBusy(false);
    setMsg(err ? { t: err, tone: /สมัครแล้ว|ส่งลิงก์/.test(err) ? 'good' : 'warn' } : okMsg ? { t: okMsg, tone: 'good' } : null);
  };
  return (
    <>
      {code && <Msg text={`มีคำเชิญเข้าบ้าน (รหัส ${code}) เข้าสู่ระบบหรือสมัครก่อน แล้วจะพาไปตอบรับ`} tone="good" />}
      <p className="m-0 mt-1 text-sm text-soft">เข้าสู่ระบบเพื่อเล่นกับเพื่อน อยู่บ้านเดียวกัน และเก็บข้อมูลไว้บนเซิร์ฟเวอร์ ถ้าไม่เข้าสู่ระบบก็ยังเล่นคนเดียวในเครื่องนี้ได้ตามเดิม</p>
      <div className="mt-3"><Tabs value={tab} onChange={t => { setTab(t); setMsg(null); }} testPrefix="acct" items={[
        { id: 'login', label: 'เข้าสู่ระบบ' }, { id: 'register', label: 'สมัครใหม่' }, { id: 'forgot', label: 'ลืมรหัสผ่าน' },
      ]} /></div>
      <form onSubmit={e => {
        e.preventDefault();
        if (tab === 'login') void go(() => signIn(email.trim(), pw));
        else if (tab === 'register') void go(() => signUp(email.trim(), pw));
        else void go(async () => (await forgotPassword(email.trim())) ?? 'ส่งลิงก์ตั้งรหัสผ่านใหม่ไปที่อีเมลแล้ว');
      }}>
        <Field label="อีเมล" type="email" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)} data-testid="acct-email" />
        {tab !== 'forgot' && (
          <Field label={tab === 'register' ? 'ตั้งรหัสผ่าน (อย่างน้อย 6 ตัว)' : 'รหัสผ่าน'} type="password" minLength={6} required
            autoComplete={tab === 'register' ? 'new-password' : 'current-password'} value={pw} onChange={e => setPw(e.target.value)} data-testid="acct-password" />
        )}
        <Btn type="submit" variant="primary" className="mt-3 w-full" disabled={busy} data-testid="acct-submit">
          {busy ? 'กำลังส่ง…' : tab === 'login' ? 'เข้าสู่ระบบ' : tab === 'register' ? 'สมัครสมาชิก' : 'ส่งลิงก์ตั้งรหัสใหม่'}
        </Btn>
      </form>
      <Msg text={msg?.t ?? null} tone={msg?.tone} />
    </>
  );
}

function PickUsername() {
  const [name, setName] = useState('');
  const [bring, setBring] = useState(true);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [free, setFree] = useState<boolean | null>(null);
  const valid = /^[a-z0-9_]{3,20}$/.test(name);
  const guest = useGame(s => s.save);
  return (
    <form onSubmit={async e => {
      e.preventDefault();
      setBusy(true); setMsg(null);
      const err = await createProfile(name, bring);
      setBusy(false);
      if (err) setMsg(err);
    }}>
      <p className="m-0 text-sm">ตั้ง <b>ชื่อผู้ใช้</b> ให้เพื่อนค้นหาเจอ (เปลี่ยนภายหลังไม่ได้)</p>
      <Field label="ชื่อผู้ใช้ (a-z 0-9 _ ยาว 3-20)" value={name} required data-testid="acct-username" autoCapitalize="none" spellCheck={false}
        onChange={e => { const v = e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 20); setName(v); setFree(null); }}
        onBlur={async () => { if (/^[a-z0-9_]{3,20}$/.test(name)) setFree(await usernameAvailable(name)); }} />
      {free === false && <p className="m-0 mt-1 text-sm text-[#d0566a]">ชื่อนี้มีคนใช้แล้ว</p>}
      <label className="mt-3 flex items-start gap-2 text-sm">
        <input type="checkbox" className="mt-0.5 size-5" checked={bring} onChange={e => setBring(e.target.checked)} data-testid="acct-bring" />
        <span>นำตัวละคร "{guest.character.name}" และของในบ้านจากเครื่องนี้เข้าบัญชีด้วย (ทำได้ครั้งเดียว · เหรียญย้ายได้สูงสุด 2,000)</span>
      </label>
      <Btn type="submit" variant="primary" className="mt-3 w-full" disabled={!valid || busy || free === false} data-testid="acct-create">
        {busy ? 'กำลังสร้าง…' : 'เริ่มเล่นออนไลน์'}
      </Btn>
      <Msg text={msg} />
      <Btn variant="ghost" className="mt-2 w-full" onClick={() => void signOut()}>ออกจากระบบ</Btn>
    </form>
  );
}

function NewPassword() {
  const [pw, setPw] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <form onSubmit={async e => { e.preventDefault(); const err = await setNewPassword(pw); setMsg(err ?? 'ตั้งรหัสผ่านใหม่แล้ว'); }}>
      <Field label="รหัสผ่านใหม่" type="password" minLength={6} required value={pw} onChange={e => setPw(e.target.value)} autoComplete="new-password" data-testid="acct-newpw" />
      <Btn type="submit" variant="primary" className="mt-3 w-full" data-testid="acct-newpw-save">บันทึกรหัสผ่านใหม่</Btn>
      <Msg text={msg} tone={msg === 'ตั้งรหัสผ่านใหม่แล้ว' ? 'good' : 'warn'} />
    </form>
  );
}

function Profile() {
  const snap = useOnline(s => s.snap);
  const user = useOnline(s => s.user);
  const conn = useOnline(s => s.conn);
  const save = useGame(s => s.save);
  if (!snap) return <p className="text-sm text-soft">กำลังโหลด…</p>;
  const p = snap.profile;
  return (
    <div data-testid="profile">
      <dl className="mt-1 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-[15px]">
        <dt className="text-soft">ชื่อที่แสดง</dt><dd className="m-0 font-medium" data-testid="profile-name">{p.display_name}</dd>
        <dt className="text-soft">ชื่อผู้ใช้</dt><dd className="m-0" data-testid="profile-username">@{p.username}</dd>
        <dt className="text-soft">อีเมล</dt><dd className="m-0 break-all text-sm">{user?.email}</dd>
        <dt className="text-soft">รหัสผู้เล่น</dt><dd className="m-0 break-all text-xs">{p.user_id}</dd>
        <dt className="text-soft">รหัสตัวละคร</dt><dd className="m-0 break-all text-xs">{p.character_id}</dd>
        <dt className="text-soft">บ้าน</dt><dd className="m-0">{snap.house.owner_id === snap.me ? 'บ้านของฉัน' : 'อยู่บ้านร่วม'} · {snap.members.length}/{snap.template.capacity} คน</dd>
        <dt className="text-soft">การเชื่อมต่อ</dt><dd className="m-0" data-testid="conn">{conn === 'live' ? '🟢 ออนไลน์' : conn === 'reconnecting' ? '🟡 กำลังต่อใหม่…' : conn === 'offline' ? '🔴 ขาดการเชื่อมต่อ' : '⏳ กำลังเชื่อมต่อ'}</dd>
      </dl>
      <p className="m-0 mt-2 text-xs text-soft">หน้าตาตัวละครแก้ได้ที่ เมนู → แก้ไขตัวละคร / ตู้เสื้อผ้า (บันทึกขึ้นเซิร์ฟเวอร์อัตโนมัติ) · ชื่อที่แสดงคือชื่อตัวละคร "{save.character.name}"</p>
      {!p.local_import_at && (
        <>
          <Label>ข้อมูลเกมในเครื่องนี้ (เล่นแบบไม่เข้าสู่ระบบ)</Label>
          <Btn className="w-full" onClick={() => void importGuestNow()} data-testid="import-guest">นำของ/เหรียญจากเครื่องนี้เข้าบัญชี (ครั้งเดียว)</Btn>
        </>
      )}
      <Btn variant="ghost" className="mt-4 w-full" onClick={() => void signOut()} data-testid="logout">ออกจากระบบ</Btn>
      <p className="m-0 mt-2 text-xs text-soft">ออกจากระบบแล้วจะกลับไปเล่นข้อมูลในเครื่องนี้ ตัวละครออนไลน์ของคุณจะเดินไปนอนบนเตียงในบ้าน</p>
    </div>
  );
}

export function AccountPanel() {
  const mode = useOnline(s => s.mode);
  const recovery = useOnline(s => s.recovery);
  const setPanel = useGame(s => s.setPanel);
  return (
    <Dock title="👤 บัญชีผู้เล่น" onClose={() => setPanel(null)} testId="account">
      {recovery ? <NewPassword />
        : mode === 'disabled' ? (
          <p className="text-sm">เกมเวอร์ชันนี้ยังไม่ได้เชื่อมเซิร์ฟเวอร์ออนไลน์ จึงเล่นได้แบบคนเดียวในเครื่องนี้ (ข้อมูลไม่หาย) · ผู้ดูแลตั้งค่าได้ด้วยไฟล์ <code>net-config.json</code></p>
        ) : mode === 'starting' ? <p className="text-sm text-soft">กำลังเชื่อมต่อ…</p>
        : mode === 'needs-profile' ? <PickUsername />
        : mode === 'online' ? <Profile />
        : <SignInForms />}
    </Dock>
  );
}
