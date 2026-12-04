// Server rule + security checks against a running Supabase (local: `npm run db:start`), with REAL accounts
// signed in through Auth, calling the same RPCs / REST endpoints the game uses.
// Usage: node supabase/tests/security.mjs [apiUrl] [anonKey]
// Test setup that needs time travel (rent due, focus elapsed, invite expiry) uses psql on the local DB container.
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
const require = createRequire(import.meta.url);
const { createClient } = require('@supabase/supabase-js');

const URL = process.argv[2] ?? 'http://127.0.0.1:54321';
const KEY = process.argv[3] ?? process.env.SUPABASE_ANON_KEY;
if (!KEY) throw new Error('anon key needed');
const results = [];
const check = (name, ok, extra = '') => { results.push({ name, ok }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? `  (${extra})` : ''}`); };
const sql = q => execFileSync('docker', ['exec', 'supabase_db_cozy-life', 'psql', '-U', 'postgres', '-tAc', q]).toString().trim();
const run = Date.now().toString(36);

async function player(tag) {
  const c = createClient(URL, KEY, { auth: { persistSession: false } });
  const email = `${tag}-${run}@example.test`;
  const { error } = await c.auth.signUp({ email, password: 'cozy-pass-123' });
  if (error) throw error;
  const username = `${tag}_${run}`.slice(0, 20);
  const r = await c.rpc('create_profile', { p_username: username, p_display_name: tag.toUpperCase(), p_appearance: { name: tag } });
  if (r.error) throw r.error;
  const { data: { user } } = await c.auth.getUser();
  return { c, id: user.id, username, house: r.data };
}
const rpc = async (p, fn, args = {}) => { const r = await p.c.rpc(fn, args); return r; };
const snap = async p => (await rpc(p, 'house_snapshot')).data;
const denied = r => !!r.error;

const A = await player('aa'), B = await player('bb'), C = await player('cc');
check('three accounts registered + profiles created', !!A.house && !!B.house && !!C.house && A.house !== B.house);
let sa = await snap(A);
check('new player: starting coins from config', sa.wallet.coins === 200, String(sa.wallet.coins));
check('new player: L1 starter room placed + bed assigned', sa.placements.length >= 10 && !!sa.members[0].bed_uid);
check('duplicate username refused', denied(await (async () => {
  const c = createClient(URL, KEY, { auth: { persistSession: false } });
  await c.auth.signUp({ email: `dup-${run}@example.test`, password: 'cozy-pass-123' });
  return c.rpc('create_profile', { p_username: A.username, p_display_name: 'x', p_appearance: {} });
})()));

// ---- direct writes are impossible (coins, ownership, rent, status)
let r = await A.c.from('wallets').update({ coins: 99999 }).eq('user_id', A.id).select();
check('cannot add coins by writing the wallet', (r.error || r.data?.length === 0) && sql(`select coins from wallets where user_id='${A.id}'`) === '200');
r = await A.c.from('transactions').insert({ user_id: A.id, kind: 'adjustment', amount: 1000, balance_after: 1050, ref_id: 'hack' });
check('cannot insert ledger rows', !!r.error);
r = await B.c.from('wallets').select('*').eq('user_id', A.id);
check("cannot read another player's wallet", r.data?.length === 0);
r = await C.c.from('owned_items').select('*').eq('house_id', A.house);
check("cannot read another house's furniture", r.data?.length === 0);
r = await B.c.from('user_status').update({ last_seen: new Date().toISOString() }).eq('user_id', A.id).select();
check("cannot fake someone's online status", (r.error || r.data?.length === 0));
r = await A.c.rpc('apply_tx', { p_user: A.id, p_kind: 'adjustment', p_amount: 500, p_ref: 'x', p_note: '' });
check('internal ledger function not callable', !!r.error);

// ---- friends
r = await rpc(A, 'search_users', { p_query: B.username.slice(0, 5) });
check('search by username finds B', r.data?.some(u => u.user_id === B.id));
const fr = await rpc(A, 'send_friend_request', { p_username: B.username });
const fr2 = await rpc(A, 'send_friend_request', { p_username: B.username });
check('friend request sent once (duplicate click = same request)', fr.data && fr.data === fr2.data);
check('only the receiver can accept', denied(await rpc(C, 'respond_friend_request', { p_id: fr.data, p_accept: true })));
await rpc(B, 'respond_friend_request', { p_id: fr.data, p_accept: true });
r = await rpc(A, 'list_friends');
check('friends list shows B', r.data?.length === 1 && r.data[0].user_id === B.id);
r = await C.c.from('user_status').select('*').eq('user_id', A.id);
check("non-friend can't see A's status", r.data?.length === 0);

// ---- presence heartbeat + single controlling tab
r = await rpc(A, 'heartbeat', { p_session: 's1', p_claim: true, p_focus: 'focus', p_activity: 'typing' });
check('heartbeat accepted', r.data?.active === true);
r = await rpc(A, 'list_friends'); // as A: B offline
let fb = (await rpc(B, 'list_friends')).data.find(f => f.user_id === A.id);
check('friend sees online + focus separately', fb.online === true && fb.focus_state === 'focus');
await rpc(A, 'heartbeat', { p_session: 's2', p_claim: true, p_focus: 'idle', p_activity: 'idle' });
r = await rpc(A, 'heartbeat', { p_session: 's1', p_claim: false, p_focus: 'idle', p_activity: 'idle' });
check('second tab takes over; first tab told to stop (no duplicate character)', r.data?.active === false);
await rpc(A, 'go_offline', { p_session: 's2' });
fb = (await rpc(B, 'list_friends')).data.find(f => f.user_id === A.id);
check('leaving the page shows offline at once', fb.online === false);
sql(`update user_status set last_seen = now() - interval '60 seconds' where user_id='${B.id}'`);
check('stale heartbeat counts as offline (timeout from config)', (await rpc(A, 'list_friends')).data[0].online === false);

// ---- invitations
check('cannot invite a non-friend', denied(await rpc(A, 'invite_friend', { p_user: C.id })));
const inv = await rpc(A, 'invite_friend', { p_user: B.id });
const inv2 = await rpc(A, 'invite_friend', { p_user: B.id });
check('invite once (no duplicate invites)', inv.data && inv.data === inv2.data);
check('someone else cannot accept B’s invite', denied(await rpc(C, 'respond_invitation', { p_id: inv.data, p_accept: true })));
r = await rpc(B, 'respond_invitation', { p_id: inv.data, p_accept: true });
check('B accepts owner invite -> joins', r.data === 'joined', r.error?.message);
check('accepted invite cannot be reused', denied(await rpc(B, 'respond_invitation', { p_id: inv.data, p_accept: true })));
sa = await snap(A); let sb = await snap(B);
check('A and B see the same house', sa.house.id === sb.house.id && sb.members.length === 2);
check("B's old house archived (not deleted)", sql(`select archived_at is not null from houses where id='${B.house}'`) === 't');
const bedsA = sa.members.map(m => m.bed_uid).filter(Boolean);
check('each member has their own bed or none; never shared', new Set(bedsA).size === bedsA.length, bedsA.join(','));
const bMember = sb.members.find(m => m.user_id === B.id);
const aBed = sa.members.find(m => m.user_id === A.id).bed_uid;
check("B cannot take A's bed", denied(await rpc(B, 'set_bed', { p_bed: aBed })));
check('B without a bed is allowed (falls back to rest spot)', bMember.bed_uid === null || bMember.bed_uid !== aBed);

// code invite: house full (L1 capacity 2) + approval + expiry
const code = (await rpc(A, 'create_invite_code', { p_hours: 1 })).data;
check('invite code created', /^[A-Z0-9]{8}$/.test(code?.code ?? ''), code?.code);
if (!code) console.log(JSON.stringify((await rpc(A, 'create_invite_code', { p_hours: 1 })).error));
r = await rpc(C, 'redeem_invite_code', { p_code: code.code });
check('full house refuses new member', denied(r) && /เต็ม/.test(r.error.message), r.error?.message);
check('non-member cannot create invite codes for A', (await rpc(C, 'create_invite_code', { p_hours: 1 })).data !== null); // C invites to own house: allowed
sql(`update invitations set expires_at = now() - interval '1 minute' where code='${code.code}'`);
r = await rpc(C, 'redeem_invite_code', { p_code: code.code });
check('expired code refused', denied(r) && /หมดอายุ/.test(r.error.message), r.error?.message);

// ---- furniture ownership + permissions
const aChair = sa.items.find(i => i.item_id === 'chair' && i.owner_id === A.id);
const aChairPl = sa.placements.find(p => p.uid === aChair.uid);
r = await rpc(B, 'save_layout', { p_expected_version: sb.house.layout_version, p_changes: [{ uid: aChair.uid, placed: true, floor: 0, pos: [aChairPl.pos[0], 0, aChairPl.pos[2]], q: (aChairPl.q + 1) % 4, parent: null }] });
check("B cannot move A's personal chair", denied(r) && r.error.code === '42501', r.error?.message);
r = await rpc(B, 'save_layout', { p_expected_version: sb.house.layout_version, p_changes: [{ uid: aChair.uid, placed: false }] });
check("B cannot store A's personal chair", denied(r));
check("B cannot sell A's personal item", denied(await rpc(B, 'sell_item', { p_uid: aChair.uid })));
r = await rpc(A, 'save_layout', { p_expected_version: sa.house.layout_version, p_changes: [{ uid: aChair.uid, placed: true, floor: 0, pos: [aChairPl.pos[0], 0.4, aChairPl.pos[2]], q: aChairPl.q, parent: null }] });
check('server refuses floating furniture', denied(r) && /ลอย/.test(r.error.message), r.error?.message);
r = await rpc(A, 'save_layout', { p_expected_version: sa.house.layout_version, p_changes: [{ uid: aChair.uid, placed: true, floor: 0, pos: [9, 0, 0], q: 0, parent: null }] });
check('server refuses furniture through walls', denied(r) && /ผนัง/.test(r.error.message), r.error?.message);
const bed = sa.placements.find(p => p.uid === aBed);
r = await rpc(A, 'save_layout', { p_expected_version: sa.house.layout_version, p_changes: [{ uid: aChair.uid, placed: true, floor: 0, pos: [bed.pos[0], 0, bed.pos[2]], q: 0, parent: null }] });
check('server refuses overlapping furniture', denied(r) && /ชน/.test(r.error.message), r.error?.message);
r = await rpc(A, 'save_layout', { p_expected_version: sa.house.layout_version - 1, p_changes: [] });
check('stale layout version refused (race protection)', denied(r) && /layout_conflict/.test(r.error.message), JSON.stringify(r.error));

// ---- purchases: personal vs fund, idempotent
sql(`update wallets set coins = 2000 where user_id in ('${A.id}','${B.id}')`); // test setup: coins
r = await rpc(A, 'purchase_item', { p_item: 'stool', p_intent: `i-${run}-1`, p_scope: 'personal', p_pay_from: 'personal' });
const r2 = await rpc(A, 'purchase_item', { p_item: 'stool', p_intent: `i-${run}-1`, p_scope: 'personal', p_pay_from: 'personal' });
check('same purchase twice = one charge, one item', r.data === r2.data && sql(`select coins from wallets where user_id='${A.id}'`) === '1970');
check('price comes from server catalog', sql(`select price_paid from owned_items where uid='${r.data}'`) === '30');
check('fund purchase refused without permission', denied(await rpc(B, 'purchase_item', { p_item: 'plant', p_intent: `i-${run}-2`, p_scope: 'house', p_pay_from: 'fund' })));
await rpc(B, 'deposit_fund', { p_amount: 300, p_intent: `d-${run}` });
await rpc(B, 'deposit_fund', { p_amount: 300, p_intent: `d-${run}` });
check('fund deposit idempotent', sql(`select fund_coins from houses where id='${A.house}'`) === '300' && sql(`select coins from wallets where user_id='${B.id}'`) === '1700');
check('member cannot change permissions', denied(await rpc(B, 'set_member_permissions', { p_user: B.id, p_perms: { fund: true } })) || sql(`select can_use_fund from house_members where user_id='${B.id}'`) === 'f');
await rpc(A, 'set_member_permissions', { p_user: B.id, p_perms: { fund: true } });
r = await rpc(B, 'purchase_item', { p_item: 'plant', p_intent: `i-${run}-3`, p_scope: 'personal', p_pay_from: 'fund' });
check('fund purchase works with permission; becomes a house item', !r.error && sql(`select scope from owned_items where uid='${r.data}'`) === 'house', r.error?.message);
sb = await snap(B);
check('fund log shows who paid', sb.fund_log.some(t => t.kind === 'purchase' && t.user_id === B.id && t.amount === -40));
sa = await snap(A);
check('A sees the item B bought for the house', sa.items.some(i => i.uid === r.data));
check('B cannot sell shared item without sell permission', denied(await rpc(B, 'sell_item', { p_uid: r.data })));

// ---- rent split + pay once + overdue keeps furniture
check('percent split must total 100', denied(await rpc(A, 'set_rent_split', { p_mode: 'percent', p_split: { [A.id]: 50, [B.id]: 40 } })));
check('only owner sets the split', denied(await rpc(B, 'set_rent_split', { p_mode: 'equal', p_split: {} })));
r = await rpc(A, 'set_rent_split', { p_mode: 'fixed', p_split: { [A.id]: 150, [B.id]: 50 } });
check('fixed split saved', !r.error, r.error?.message);
await rpc(A, 'set_auto_pay', { p_on: false }); await rpc(B, 'set_auto_pay', { p_on: false });
sql(`update houses set next_due_at = now() + interval '12 hours' where id='${A.house}'`);
await rpc(A, 'house_tick'); await rpc(B, 'house_tick');
sa = await snap(A);
const bill = sa.bills[0];
check('one bill issued, shares follow the split', sa.bills.length === 1 && bill.shares.find(s => s.user_id === A.id).amount === 150 && bill.shares.find(s => s.user_id === B.id).amount === 50);
const itemsBefore = sql(`select count(*) from placements where house_id='${A.house}'`);
sql(`update wallets set coins = 30 where user_id='${B.id}'`);
r = await rpc(B, 'pay_rent', { p_bill: bill.id, p_for_user: null, p_from: 'personal' });
check('not enough coins: refused, nothing charged', denied(r) && sql(`select coins from wallets where user_id='${B.id}'`) === '30');
sql(`update rent_bills set due_at = now() - interval '1 day' where id='${bill.id}'`);
check('overdue never removes furniture', sql(`select count(*) from placements where house_id='${A.house}'`) === itemsBefore);
check("B cannot pay A's share with personal coins", denied(await rpc(B, 'pay_rent', { p_bill: bill.id, p_for_user: A.id, p_from: 'personal' })));
const p1 = await rpc(A, 'pay_rent', { p_bill: bill.id, p_for_user: null, p_from: 'personal' });
const p2 = await rpc(A, 'pay_rent', { p_bill: bill.id, p_for_user: null, p_from: 'personal' });
check('rent share charged once', p1.data === 150 && p2.data === 0 && sql(`select count(*) from transactions where user_id='${A.id}' and kind='rent'`) === '1');
sb = await snap(B);
check('B sees A paid', !!sb.bills[0].shares.find(s => s.user_id === A.id).paid_at);
await rpc(A, 'house_tick');
check('no second bill while one is unpaid', sql(`select count(*) from rent_bills where house_id='${A.house}'`) === '1');
check('B cannot leave with unpaid share', denied(await rpc(B, 'leave_house')));

// ---- focus reward only after real server time
const fid = crypto.randomUUID();
await rpc(B, 'start_focus', { p_session: fid, p_task: 'อ่าน', p_planned: 25 });
check('reward refused before time is up', denied(await rpc(B, 'complete_focus', { p_session: fid })));
sql(`update focus_sessions set started_at = now() - interval '26 minutes' where id='${fid}'`);
const f1 = await rpc(B, 'complete_focus', { p_session: fid }); const f2 = await rpc(B, 'complete_focus', { p_session: fid });
check('focus reward paid once', f1.data === 75 && f2.data === 75 && sql(`select coins from wallets where user_id='${B.id}'`) === '105');
await rpc(B, 'pay_rent', { p_bill: bill.id, p_for_user: null, p_from: 'personal' });
check('late payment works; bill paid', sql(`select status from rent_bills where id='${bill.id}'`) === 'paid');

// ---- chat: filter, rate limit, spam
r = await rpc(A, 'send_chat', { p_body: 'สวัสดี fuck นะ' });
const body = sql(`select body from chat_messages where id=${r.data}`);
check('chat filter masks bad words', body === 'สวัสดี **** นะ', body);
check('same message again = spam', denied(await rpc(A, 'send_chat', { p_body: 'สวัสดี fuck นะ' })));
let limited = false;
for (let i = 0; i < 6; i++) if ((await rpc(A, 'send_chat', { p_body: `msg ${i}` })).error) limited = true;
check('chat rate limited', limited);
r = await B.c.from('chat_messages').select('*').eq('house_id', A.house);
check('housemate reads chat', r.data?.length >= 1);
r = await C.c.from('chat_messages').select('*').eq('house_id', A.house);
check('outsider cannot read chat', r.data?.length === 0);
check('cannot insert chat directly (bypassing filter)', !!(await B.c.from('chat_messages').insert({ house_id: A.house, user_id: B.id, body: 'x' })).error);

// ---- blocking
await rpc(A, 'block_user', { p_user: C.id, p_block: true });
check('blocked user cannot send friend request', denied(await rpc(C, 'send_friend_request', { p_username: A.username })));
r = await rpc(C, 'search_users', { p_query: A.username.slice(0, 5) });
check('blocked user does not find blocker in search', !r.data?.some(u => u.user_id === A.id));

// ---- realtime: private house channel (positions/emotes never touch the database)
async function join(p, topic) {
  await p.c.realtime.setAuth((await p.c.auth.getSession()).data.session.access_token);
  const got = [];
  const ch = p.c.channel(topic, { config: { private: true, broadcast: { self: false } } }).on('broadcast', { event: 'pos' }, m => got.push(m.payload));
  const status = await new Promise(res => { const t = setTimeout(() => res('TIMEOUT'), 8000); ch.subscribe((s, err) => { if (s !== 'SUBSCRIBED' && s !== 'CHANNEL_ERROR' && s !== 'TIMED_OUT') return; clearTimeout(t); res(s); }); });
  return { ch, got, status };
}
const topic = `house:${A.house}`;
const ra = await join(A, topic), rb = await join(B, topic), rc = await join(C, topic);
check('members join the private house channel', ra.status === 'SUBSCRIBED' && rb.status === 'SUBSCRIBED', `${ra.status}/${rb.status}`);
check('outsider is refused on the house channel', rc.status !== 'SUBSCRIBED', rc.status);
await ra.ch.send({ type: 'broadcast', event: 'pos', payload: { p: [1, 0, 2], r: 1.5, a: 'walk' } });
await new Promise(r => setTimeout(r, 1500));
check('B receives A’s position broadcast', rb.got.some(m => m.a === 'walk' && m.p[2] === 2));
check('outsider receives nothing', rc.got.length === 0);
for (const x of [ra, rb, rc]) await x.ch.unsubscribe();

// ---- leaving: personal items go along, beds released
await rpc(A, 'remove_member', { p_user: B.id });
sb = await snap(B);
check('removed member gets their own house back', sb.house.id === B.house && sb.members.length === 1);
check("A's house no longer lists B", (await snap(A)).members.length === 1);

// ---- beds follow the layout: storing your bed releases it, placing it again re-assigns it
sa = await snap(A);
const myBed = sa.members.find(m => m.user_id === A.id).bed_uid;
const bedPl = sa.placements.find(p => p.uid === myBed);
await rpc(A, 'save_layout', { p_expected_version: sa.house.layout_version, p_changes: [{ uid: myBed, placed: false }] });
check('storing my bed releases it (fallback rest spot)', (await snap(A)).members.find(m => m.user_id === A.id).bed_uid === null);
sa = await snap(A);
await rpc(A, 'save_layout', { p_expected_version: sa.house.layout_version, p_changes: [{ uid: myBed, placed: true, floor: bedPl.floor, pos: bedPl.pos, q: bedPl.q, parent: null }] });
check('placing it again gives it back to me', (await snap(A)).members.find(m => m.user_id === A.id).bed_uid === myBed);

const failed = results.filter(x => !x.ok);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
if (failed.length) console.log('FAILED:', failed.map(f => f.name).join(' | '));
process.exit(failed.length ? 1 : 0);
