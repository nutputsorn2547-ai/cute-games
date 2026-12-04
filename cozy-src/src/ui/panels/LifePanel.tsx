import { useMemo, useRef, useState } from 'react';
import { FURNITURE, type PetSpecies } from '../../config/furniture';
import {
  FOOD_GROUPS, GROUP_INFO, INGREDIENT, INGREDIENTS, LIFE, MEALS, PET_LIMITS, PETS, RECIPES, TAKEAWAYS,
} from '../../config/life';
import * as L from '../../core/life';
import { useOnline } from '../../net/online';
import { useGame } from '../../state/store';
import { Btn, Chip, Confirm, Label, Sheet, Tabs } from '../kit';

type Tab = 'food' | 'fridge' | 'pets';
const newIntent = (p: string) => `${p}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
const TOOL_LABEL: Record<string, string> = { heat: 'เตา', wok: 'กระทะจีน', oven: 'เตาอบ' };

function nextMeal(now: number) {
  const d = new Date(now);
  for (let day = 0; day < 2; day++) {
    for (let i = 0; i < MEALS.length; i++) {
      const t = new Date(d.getFullYear(), d.getMonth(), d.getDate() + day, MEALS[i].hour, MEALS[i].minute);
      if (t.getTime() > now) return { at: t, label: MEALS[i].label };
    }
  }
  return null;
}

/** Food, fridge and pets (Phase 4, single-player life). */
export function LifePanel() {
  const [tab, setTab] = useState<Tab>(() => useGame.getState().lifeTab ?? 'food');
  const setPanel = useGame(s => s.setPanel);
  const online = useOnline(s => s.mode === 'online');
  const lifeSim = useGame(s => s.save.settings.lifeSim);
  return (
    <Sheet title="อาหารและสัตว์เลี้ยง" onClose={() => setPanel(null)} wide>
      <Tabs<Tab> value={tab} onChange={setTab} testPrefix="life-tab" items={[
        { id: 'food', label: '🍚 อาหาร' }, { id: 'fridge', label: '🧊 ตู้เย็น/ตลาด' }, { id: 'pets', label: '🐾 สัตว์เลี้ยง' },
      ]} />
      {online && <p className="rounded-2xl bg-secondary p-3 text-sm">ตอนนี้ระบบอาหารและสัตว์เลี้ยงเล่นได้ในโหมดคนเดียว (ไม่ได้เข้าสู่ระบบออนไลน์) ก่อนนะ</p>}
      {!lifeSim && (
        <p className="rounded-2xl bg-secondary p-3 text-sm">
          ระบบอาหารปิดอยู่: ตัวละครกินฟรีและไม่มีบัฟ/ดีบัฟ{' '}
          <button type="button" className="underline" onClick={() => useGame.getState().setSettings({ lifeSim: true })} data-testid="enable-lifesim">เปิดระบบ</button>
        </p>
      )}
      {tab === 'food' && <FoodTab />}
      {tab === 'fridge' && <FridgeTab />}
      {tab === 'pets' && <PetsTab />}
    </Sheet>
  );
}

function FoodTab() {
  const life = useGame(s => s.save.life);
  const layout = useGame(s => s.save.house.layout);
  const coins = useGame(s => s.save.wallet.coins);
  const now = useGame(s => s.now);
  const setMealPrefs = useGame(s => s.setMealPrefs);
  const n = useMemo(() => L.nutrition(life), [life]);
  const tools = useMemo(() => L.toolsInHouse(layout), [layout]);
  const plan = L.planMeal(life, tools);
  const take = plan ? null : L.pickTakeaway(life.prefs, life.meals, coins);
  const nm = nextMeal(now);
  const grace = now - life.startedAt < LIFE.graceMs;
  const pct = Math.round((n.factor - 1) * 100);

  return (
    <div data-testid="life-food">
      <Label>สุขภาพตอนนี้</Label>
      {n.settling ? (
        <p className="m-0 text-sm text-soft">กำลังเริ่มบันทึกการกิน (ต้องมีอย่างน้อย 3 มื้อ) ยังไม่มีผลกับรางวัล</p>
      ) : (
        <div className="flex flex-wrap gap-2" data-testid="effects">
          {n.effects.length === 0 && <span className="rounded-full bg-secondary px-3 py-1 text-sm">🙂 ปกติ</span>}
          {n.effects.map(e => (
            <span key={e} title={LIFE.effects[e].hint} data-testid={`effect-${e}`}
              className={`rounded-full px-3 py-1 text-sm ${LIFE.effects[e].reward > 0 ? 'bg-[#e3f6e6]' : 'bg-[#ffe3e6]'} text-[#4a3b40]`}>
              {LIFE.effects[e].icon} {LIFE.effects[e].label}
            </span>
          ))}
          <span className="rounded-full bg-secondary px-3 py-1 text-sm" data-testid="reward-factor">รางวัลโฟกัส {pct >= 0 ? '+' : ''}{pct}%</span>
        </div>
      )}
      {n.effects.filter(e => e !== 'healthy').map(e => <p key={e} className="mb-0 mt-1 text-xs text-soft">{LIFE.effects[e].icon} {LIFE.effects[e].hint}</p>)}

      <Label>สารอาหาร 6 มื้อล่าสุด (2 วัน)</Label>
      <div className="flex flex-col gap-1.5">
        {FOOD_GROUPS.map(g => {
          const v = n.totals[g], t = LIFE.targets[g];
          return (
            <div key={g} className="flex items-center gap-2 text-sm">
              <span className="w-24 shrink-0">{GROUP_INFO[g].icon} {GROUP_INFO[g].label}</span>
              <span className="h-2.5 flex-1 overflow-hidden rounded-full bg-secondary">
                <span className={`block h-full rounded-full ${v >= t ? 'bg-[#7cc48b]' : 'bg-accent'}`} style={{ width: `${Math.min(1, v / t) * 100}%` }} />
              </span>
              <span className="w-12 text-right tabular-nums text-soft">{v}/{t}</span>
            </div>
          );
        })}
      </div>

      <Label>มื้อต่อไป {nm ? `· ${nm.label} ${nm.at.toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' })}` : ''}</Label>
      <p className="m-0 text-sm" data-testid="next-meal">
        {grace ? '🏠 วันแรกยังมีข้าวจากบ้าน กินฟรี (ช่วงจัดบ้าน)' :
          plan ? `🍳 จะทำ “${plan.name}” จากของในตู้เย็น` :
            take ? `🛵 ไม่มีของพอทำ จะซื้อ “${take.name}” (${take.price} เหรียญ)` :
              '😢 ไม่มีของกินและไม่ซื้อ: มื้อนี้จะอด'}
      </p>
      {!tools.has('heat') && <p className="mb-0 mt-1 text-xs text-soft">ยังไม่มีเตา: ทำได้แค่เมนูไม่ต้องใช้ไฟ (ซื้อเตาแก๊ส/ครัวที่ร้าน หมวดห้องครัว)</p>}

      <Label>เมนูที่ให้ทำ (ไม่เลือก = ทำได้ทุกเมนู)</Label>
      <div className="flex flex-wrap gap-2">
        {RECIPES.map(r => {
          const on = life.prefs.recipes.includes(r.id);
          const missing = r.tools.filter(t => !tools.has(t));
          return (
            <Chip key={r.id} on={on} data-testid={`recipe-${r.id}`} title={Object.entries(r.needs).map(([k, v]) => `${INGREDIENT[k].name} ×${v}`).join(', ')}
              onClick={() => setMealPrefs({ recipes: on ? life.prefs.recipes.filter(x => x !== r.id) : [...life.prefs.recipes, r.id] })}>
              {r.icon} {r.name}
              <span className="block text-[11px] opacity-80">
                {FOOD_GROUPS.filter(g => r.groups[g]).map(g => GROUP_INFO[g].icon).join('')}
                {missing.length ? ` · ต้องมี${missing.map(t => TOOL_LABEL[t]).join('+')}` : ''}
              </span>
            </Chip>
          );
        })}
      </div>

      <Label>ถ้าไม่มีของในตู้เย็น ให้ซื้อ</Label>
      <select value={life.prefs.takeaway} onChange={e => setMealPrefs({ takeaway: e.target.value })} data-testid="takeaway"
        className="min-h-11 w-full rounded-2xl border-2 border-border bg-card px-3 text-text">
        <option value="auto">เลือกให้อัตโนมัติ (ตามสารอาหารที่ขาด)</option>
        {TAKEAWAYS.map(t => <option key={t.id} value={t.id}>{t.icon} {t.name} · {t.price} เหรียญ</option>)}
        <option value="none">ไม่ซื้อ (อดมื้อนั้น)</option>
      </select>
      <label className="mt-2 flex min-h-11 items-center justify-between gap-3 rounded-2xl border-2 border-border px-3">
        <span>กินผลไม้ตามหลังมื้อ (ถ้ามีในตู้เย็น)</span>
        <input type="checkbox" className="size-5 accent-[var(--c-primary)]" checked={life.prefs.fruitAfter}
          onChange={e => setMealPrefs({ fruitAfter: e.target.checked })} />
      </label>

      <Label>มื้อที่ผ่านมา</Label>
      {life.meals.length === 0 ? <p className="m-0 text-sm text-soft">ยังไม่มี (กินมื้อแรก 08:00 / 12:30 / 19:00)</p> : (
        <ul className="m-0 flex list-none flex-col gap-1 p-0 text-sm" data-testid="meal-log">
          {life.meals.slice(0, 8).map(m => (
            <li key={m.at} className="flex justify-between gap-2 rounded-xl bg-secondary/60 px-3 py-1.5">
              <span className="min-w-0 truncate">
                {MEALS[m.slot]?.label} · {m.source === 'skip' ? '😢 อด' : `${m.source === 'cook' ? '🍳' : m.source === 'takeaway' ? '🛵' : '🏠'} ${m.name}`}{m.extra ? ` + ${m.extra}` : ''}
              </span>
              <span className="shrink-0 text-soft">{new Date(m.at).toLocaleDateString('th-TH', { day: 'numeric', month: 'short' })}{m.cost ? ` · ${m.cost}🪙` : ''}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function FridgeTab() {
  const life = useGame(s => s.save.life);
  const layout = useGame(s => s.save.house.layout);
  const coins = useGame(s => s.save.wallet.coins);
  const buyGroceries = useGame(s => s.buyGroceries);
  const cap = L.fridgeCapacity(layout);
  const used = L.fridgeCount(life.fridge);
  const [cart, setCart] = useState<Record<string, number>>({});
  const intent = useRef(newIntent('grocery'));
  const add = Object.values(cart).reduce((a, n) => a + n, 0);
  const cost = Object.entries(cart).reduce((a, [k, n]) => a + INGREDIENT[k].price * n, 0);
  const bump = (id: string, d: number) => setCart(c => {
    const v = Math.max(0, (c[id] ?? 0) + d);
    if (d > 0 && used + add + 1 > cap) return c;
    const o = { ...c, [id]: v };
    if (!v) delete o[id];
    return o;
  });
  const tools = useMemo(() => L.toolsInHouse(layout), [layout]);
  // quick basket: what one balanced day needs
  const basket = () => {
    const want: Record<string, number> = { rice: 2, egg: 2, chicken: 1, veg: 3, fruit: 1, tofu: 1 };
    if (tools.has('wok')) { want.pork = 1; want.basil = 1; }
    const room = cap - used;
    const out: Record<string, number> = {};
    let n = 0;
    for (const [k, v] of Object.entries(want)) { const t = Math.min(v, room - n); if (t > 0) { out[k] = t; n += t; } }
    setCart(out);
  };

  return (
    <div data-testid="life-fridge">
      <Label>ตู้เย็น {cap ? `· ใช้ ${used}/${cap} ช่อง` : ''}</Label>
      {!cap ? (
        <p className="m-0 text-sm">ยังไม่มีตู้เย็นในบ้าน ซื้อ “ตู้เย็น” หรือ “ตู้เย็นมินิ” ที่ร้าน หมวดห้องครัว แล้ววางในห้องก่อน (ระหว่างนี้ตัวละครจะซื้ออาหารสำเร็จรูปกิน)</p>
      ) : used === 0 ? <p className="m-0 text-sm text-soft">ตู้เย็นว่างเปล่า</p> : (
        <div className="flex flex-wrap gap-1.5" data-testid="fridge-content">
          {Object.entries(life.fridge).filter(([, n]) => n > 0).map(([k, n]) => (
            <span key={k} className="rounded-full bg-secondary px-2.5 py-1 text-sm">{INGREDIENT[k]?.icon} {INGREDIENT[k]?.name} ×{n}</span>
          ))}
        </div>
      )}

      {cap > 0 && (
        <>
          <Label>ตลาดสด (ซื้อด้วยเหรียญ)</Label>
          <Btn variant="soft" className="mb-2 w-full" onClick={basket} data-testid="basket">🧺 จัดตะกร้าครบหมู่ 1 วัน</Btn>
          <ul className="m-0 grid list-none grid-cols-1 gap-1.5 p-0 sm:grid-cols-2">
            {INGREDIENTS.map(i => (
              <li key={i.id} className="flex items-center gap-2 rounded-2xl border-2 border-border px-2.5 py-1.5">
                <span className="text-xl" aria-hidden>{i.icon}</span>
                <span className="min-w-0 flex-1 text-sm">{i.name}<span className="block text-xs text-soft">{i.price} เหรียญ</span></span>
                <button type="button" aria-label={`ลด ${i.name}`} onClick={() => bump(i.id, -1)} className="grid size-9 place-items-center rounded-full bg-secondary">−</button>
                <span className="w-5 text-center tabular-nums" data-testid={`cart-${i.id}`}>{cart[i.id] ?? 0}</span>
                <button type="button" aria-label={`เพิ่ม ${i.name}`} onClick={() => bump(i.id, 1)} data-testid={`add-${i.id}`} className="grid size-9 place-items-center rounded-full bg-secondary">+</button>
              </li>
            ))}
          </ul>
          <div className="sticky bottom-0 mt-3 flex items-center gap-2 bg-card py-2">
            <span className="flex-1 text-sm">{add} ชิ้น · <b>{cost}</b> เหรียญ{cost > coins ? ' (เหรียญไม่พอ)' : ''}</span>
            <Btn variant="primary" disabled={!add || cost > coins} data-testid="buy-groceries"
              onClick={() => { if (buyGroceries(cart, intent.current)) { setCart({}); intent.current = newIntent('grocery'); } }}>
              ซื้อเข้าตู้เย็น
            </Btn>
          </div>
        </>
      )}
    </div>
  );
}

function PetsTab() {
  const life = useGame(s => s.save.life);
  const layout = useGame(s => s.save.house.layout);
  const coins = useGame(s => s.save.wallet.coins);
  const now = useGame(s => s.now);
  const { adoptPet, buyPetFood, playPet, renamePet, releasePet, setMealPrefs } = useGame.getState();
  const [names, setNames] = useState<Record<string, string>>({});
  const [release, setRelease] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const adoptIntent = useRef(newIntent('pet'));
  const foodIntent = useRef(newIntent('petfood'));
  const days = L.petFoodDays(life);
  const hungry = L.petsHungry(life);
  const pets = L.assignPetHomes(life.pets, layout);

  return (
    <div data-testid="life-pets">
      {pets.length > 0 && (
        <>
          <Label>สัตว์เลี้ยงของฉัน ({pets.length}/{PET_LIMITS.max})</Label>
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {pets.map(p => {
              const mood = L.petMood(life, p, now);
              const homeItem = layout.find(x => x.uid === p.homeUid);
              return (
                <li key={p.id} className="rounded-2xl border-2 border-border p-3" data-testid={`pet-${p.species}`}>
                  <div className="flex items-center gap-2">
                    <span className="text-3xl" aria-hidden>{PETS[p.species].icon}</span>
                    {editing === p.id ? (
                      <input autoFocus defaultValue={p.name} maxLength={PET_LIMITS.nameMax} aria-label="ชื่อใหม่"
                        className="min-h-10 min-w-0 flex-1 rounded-xl border-2 border-border bg-card px-2"
                        onKeyDown={e => { if (e.key === 'Enter') { renamePet(p.id, (e.target as HTMLInputElement).value); setEditing(null); } }}
                        onBlur={e => { renamePet(p.id, e.target.value); setEditing(null); }} />
                    ) : (
                      <div className="min-w-0 flex-1">
                        <div className="font-medium">{p.name}</div>
                        <div className="text-xs text-soft">
                          {mood === 'hungry' ? '😿 หิว! ซื้ออาหารด่วน' : mood === 'happy' ? '😊 อารมณ์ดี' : '😌 ชิลๆ'}
                          {' · '}{homeItem ? `นอนที่${FURNITURE[homeItem.itemId].name}` : `ยังไม่มีที่นอน (วาง${PETS[p.species].home})`}
                        </div>
                      </div>
                    )}
                  </div>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <Btn variant="primary" onClick={() => playPet(p.id)} data-testid={`play-${p.species}`}>🎾 เล่นด้วย</Btn>
                    <Btn variant="ghost" onClick={() => setEditing(p.id)}>✏️ เปลี่ยนชื่อ</Btn>
                    <Btn variant="danger" onClick={() => setRelease(p.id)}>ส่งไปบ้านใหม่</Btn>
                  </div>
                </li>
              );
            })}
          </ul>
          <p className="mb-0 mt-1 text-xs text-soft">แตะที่ตัวสัตว์ในห้องเพื่อเล่นด้วยก็ได้</p>

          <Label>อาหารสัตว์</Label>
          <div className={`rounded-2xl p-3 text-sm ${hungry ? 'bg-[#ffe3e6] text-[#4a3b40]' : 'bg-secondary'}`} data-testid="pet-food">
            🥫 เหลือ {life.petFood.toFixed(1)} ถุง · {hungry ? 'หมดแล้ว! สัตว์เลี้ยงหิว' : `พอสำหรับอีก ${days < 1 ? `${Math.round(days * 24)} ชั่วโมง` : `${days.toFixed(1)} วัน`}`}
            <div className="text-xs text-soft">1 ถุงเลี้ยงได้ 1 ตัว {PET_LIMITS.foodPackDays} วัน · ถุงละ {PET_LIMITS.foodPackPrice} เหรียญ</div>
          </div>
          <div className="mt-2 flex gap-2">
            <Btn variant="primary" className="flex-1" disabled={coins < PET_LIMITS.foodPackPrice} data-testid="buy-petfood-1"
              onClick={() => { if (buyPetFood(1, foodIntent.current)) foodIntent.current = newIntent('petfood'); }}>ซื้อ 1 ถุง ({PET_LIMITS.foodPackPrice})</Btn>
            <Btn variant="soft" className="flex-1" disabled={coins < PET_LIMITS.foodPackPrice * 3}
              onClick={() => { if (buyPetFood(3, foodIntent.current)) foodIntent.current = newIntent('petfood'); }}>ซื้อ 3 ถุง ({PET_LIMITS.foodPackPrice * 3})</Btn>
          </div>
          <label className="mt-2 flex min-h-11 items-center justify-between gap-3 rounded-2xl border-2 border-border px-3">
            <span>ซื้ออาหารสัตว์อัตโนมัติเมื่อหมด</span>
            <input type="checkbox" className="size-5 accent-[var(--c-primary)]" checked={life.prefs.petFoodAuto} data-testid="petfood-auto"
              onChange={e => setMealPrefs({ petFoodAuto: e.target.checked })} />
          </label>
        </>
      )}

      <Label>รับเลี้ยง {pets.length >= PET_LIMITS.max ? `(ครบ ${PET_LIMITS.max} ตัวแล้ว)` : `(สูงสุด ${PET_LIMITS.max} ตัว · ตัวแรกแถมอาหาร 1 ถุง)`}</Label>
      <ul className="m-0 grid list-none grid-cols-1 gap-2 p-0 sm:grid-cols-2">
        {(Object.keys(PETS) as PetSpecies[]).map(sp => {
          const reason = L.adoptReason(life, layout, sp, coins);
          const name = names[sp] ?? '';
          return (
            <li key={sp} className="rounded-2xl border-2 border-border p-3" data-testid={`adopt-card-${sp}`}>
              <div className="flex items-center gap-2">
                <span className="text-3xl" aria-hidden>{PETS[sp].icon}</span>
                <div className="min-w-0 flex-1"><div className="font-medium">{PETS[sp].name}</div><div className="text-xs text-soft">🪙 {PETS[sp].price} · บ้าน: {PETS[sp].home}</div></div>
              </div>
              <input value={name} maxLength={PET_LIMITS.nameMax} placeholder="ตั้งชื่อ (ไม่ใส่ก็ได้)" aria-label={`ชื่อ${PETS[sp].name}`}
                onChange={e => setNames(n => ({ ...n, [sp]: e.target.value }))} data-testid={`pet-name-${sp}`}
                className="mt-2 min-h-10 w-full rounded-xl border-2 border-border bg-card px-2 text-sm" />
              <Btn variant="primary" className="mt-2 w-full" disabled={!!reason} data-testid={`adopt-${sp}`}
                onClick={() => { if (adoptPet(sp, name, adoptIntent.current)) { adoptIntent.current = newIntent('pet'); setNames(n => ({ ...n, [sp]: '' })); } }}>
                รับเลี้ยง
              </Btn>
              {reason && <div className="mt-1 text-xs text-soft">🔒 {reason}</div>}
            </li>
          );
        })}
      </ul>
      {release && (
        <Confirm title="ส่งน้องไปบ้านใหม่?" body="จะไม่ได้เหรียญคืน และน้องจะไม่อยู่ในบ้านนี้อีก" okLabel="ยืนยัน"
          onOk={() => { releasePet(release); setRelease(null); }} onCancel={() => setRelease(null)} />
      )}
    </div>
  );
}
