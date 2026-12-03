-- Cozy Life Pomodoro – schema prepared for Phase 3 (online / shared home).
-- Not used by the game yet: Phase 2 runs fully offline with localStorage.
-- Same rules as src/core/* (economy, shop, rent, house); the server is the source of truth once online.
--  * every coin change goes through ledger + idempotency key (no double rewards / charges)
--  * prices, rent and rewards are computed on the server from config tables, never trusted from the client
--  * rent never removes furniture; an unpaid bill is only "overdue"
-- Validated against PostgreSQL 16 with supabase/tests/run.sh (auth stub included there).

create extension if not exists pgcrypto;

-- ---------- config (read-only for players) ----------
create table public.catalog_items (
  id          text primary key,
  name        text not null,
  category    text not null,
  kind        text not null check (kind in ('furniture','decoration','other','clothing')),
  price       integer not null check (price >= 0),
  min_level   integer not null default 1,
  placements  text[] not null default '{floor}',
  colorable   boolean not null default false
);

create table public.house_templates (
  level        integer primary key,
  template_id  text not null unique,
  name         text not null,
  rent         integer not null check (rent >= 0),
  upgrade_cost integer not null check (upgrade_cost >= 0),
  capacity     integer not null check (capacity > 0),
  floors       integer not null default 1
);

create table public.game_config (
  key   text primary key,
  value jsonb not null
);
insert into public.game_config(key, value) values
  ('starting_coins', '50'),
  ('focus_reward', '{"perMinute":1,"longSessionMinutes":50,"longSessionBonusRate":0.1,"minMinutes":5}'),
  ('rent', '{"periodDays":7,"dayMs":86400000,"noticeDays":1}');

-- ---------- players ----------
create table public.profiles (
  user_id      uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default 'นักโฟกัส' check (char_length(display_name) between 1 and 24),
  appearance   jsonb not null default '{}'::jsonb,
  character_id uuid not null default gen_random_uuid() unique,
  created_at   timestamptz not null default now()
);

create table public.wallets (
  user_id uuid primary key references public.profiles(user_id) on delete cascade,
  coins   integer not null default 0 check (coins >= 0),
  gems    integer not null default 0 check (gems >= 0)
);

create table public.transactions (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references public.profiles(user_id) on delete cascade,
  kind          text not null check (kind in ('focus_reward','starting_bonus','achievement','purchase','sale','rent','adjustment')),
  currency      text not null default 'coins' check (currency in ('coins','gems')),
  amount        integer not null,
  balance_after integer not null,
  ref_id        text not null,
  note          text not null default '',
  created_at    timestamptz not null default now(),
  unique (user_id, kind, ref_id)          -- idempotency: the same reward/charge can never be applied twice
);

create table public.owned_clothing (
  user_id     uuid not null references public.profiles(user_id) on delete cascade,
  item_id     text not null references public.catalog_items(id),
  acquired_at timestamptz not null default now(),
  primary key (user_id, item_id)
);

create table public.focus_sessions (
  id          uuid primary key,
  user_id     uuid not null references public.profiles(user_id) on delete cascade,
  task        text not null default '' check (char_length(task) <= 80),
  planned_min integer not null check (planned_min between 1 and 180),
  started_at  timestamptz not null default now(),   -- server time, not the client's clock
  paused_ms   bigint not null default 0 check (paused_ms >= 0),
  ended_at    timestamptz,
  status      text not null default 'running' check (status in ('running','completed','cancelled')),
  coins       integer not null default 0
);

-- ---------- houses ----------
create table public.houses (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null references public.profiles(user_id),
  level       integer not null references public.house_templates(level),
  next_due_at timestamptz not null,
  created_at  timestamptz not null default now()
);

create table public.house_members (
  house_id       uuid not null references public.houses(id) on delete cascade,
  user_id        uuid not null references public.profiles(user_id) on delete cascade,
  role           text not null default 'member' check (role in ('owner','member')),
  presence       text not null default 'offline' check (presence in ('online','offline')),
  last_active_at timestamptz not null default now(),
  activity       text not null default 'idle',
  room           text not null default '',
  floor          integer not null default 0,
  pos            real[] not null default '{0,0,0}',
  bed_uid        uuid,
  primary key (house_id, user_id),
  unique (user_id)                          -- one house per player
);

create table public.owned_items (
  uid         uuid primary key default gen_random_uuid(),
  item_id     text not null references public.catalog_items(id),
  owner_id    uuid references public.profiles(user_id) on delete set null,
  house_id    uuid references public.houses(id) on delete set null,
  scope       text not null default 'personal' check (scope in ('personal','house')),
  fixture_of  text,                          -- template id for built-in bathroom/kitchen items
  color       text check (color ~ '^#[0-9a-fA-F]{6}$'),
  price_paid  integer not null default 0,
  intent_id   text unique,                   -- purchase idempotency key
  acquired_at timestamptz not null default now()
);

create table public.placements (
  uid       uuid primary key references public.owned_items(uid) on delete cascade,
  house_id  uuid not null references public.houses(id) on delete cascade,
  floor     integer not null default 0,
  pos       real[] not null check (array_length(pos, 1) = 3),
  q         smallint not null check (q between 0 and 3),
  parent    uuid references public.placements(uid) on delete set null
);
-- one bed per member is enforced by this partial unique index
create unique index house_members_one_per_bed on public.house_members(house_id, bed_uid) where bed_uid is not null;

create table public.rent_bills (
  id        uuid primary key default gen_random_uuid(),
  house_id  uuid not null references public.houses(id) on delete cascade,
  amount    integer not null check (amount >= 0),
  due_at    timestamptz not null,
  issued_at timestamptz not null default now(),
  status    text not null default 'unpaid' check (status in ('unpaid','paid')),
  unique (house_id, due_at)
);
-- at most one unpaid bill per house: bills never stack up while a player is away
create unique index rent_one_unpaid on public.rent_bills(house_id) where status = 'unpaid';

create table public.rent_shares (
  bill_id uuid not null references public.rent_bills(id) on delete cascade,
  user_id uuid not null references public.profiles(user_id) on delete cascade,
  amount  integer not null check (amount >= 0),
  paid_at timestamptz,
  primary key (bill_id, user_id)
);

-- ---------- row level security ----------
alter table public.catalog_items   enable row level security;
alter table public.house_templates enable row level security;
alter table public.game_config     enable row level security;
alter table public.profiles        enable row level security;
alter table public.wallets         enable row level security;
alter table public.transactions    enable row level security;
alter table public.owned_clothing  enable row level security;
alter table public.focus_sessions  enable row level security;
alter table public.houses          enable row level security;
alter table public.house_members   enable row level security;
alter table public.owned_items     enable row level security;
alter table public.placements      enable row level security;
alter table public.rent_bills      enable row level security;
alter table public.rent_shares     enable row level security;

create function public.my_house() returns uuid language sql stable security definer set search_path = public as $$
  select house_id from public.house_members where user_id = auth.uid()
$$;

create policy "config readable" on public.catalog_items   for select using (true);
create policy "config readable" on public.house_templates for select using (true);
create policy "config readable" on public.game_config     for select using (true);
-- housemates can see each other's profile (name/appearance) for the shared home
create policy "profile self or housemate" on public.profiles for select using (user_id = auth.uid() or user_id in (select user_id from public.house_members where house_id = public.my_house()));
create policy "profile update self" on public.profiles for update using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "wallet self" on public.wallets for select using (user_id = auth.uid());
create policy "tx self" on public.transactions for select using (user_id = auth.uid());
create policy "clothing self" on public.owned_clothing for select using (user_id = auth.uid());
create policy "focus self" on public.focus_sessions for select using (user_id = auth.uid());
create policy "house member" on public.houses for select using (id = public.my_house());
create policy "members of my house" on public.house_members for select using (house_id = public.my_house());
-- presence/activity/position: a player updates only their own row (bed and role go through RPCs)
create policy "member update self" on public.house_members for update using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "items in my house or mine" on public.owned_items for select using (owner_id = auth.uid() or house_id = public.my_house());
create policy "placements in my house" on public.placements for select using (house_id = public.my_house());
create policy "bills of my house" on public.rent_bills for select using (house_id = public.my_house());
create policy "shares of my house" on public.rent_shares for select using (bill_id in (select id from public.rent_bills where house_id = public.my_house()));
-- no insert/delete policies: coins, purchases, rent and placements change only through the RPCs below
revoke update (role, bed_uid, house_id, user_id) on public.house_members from authenticated;

-- ---------- ledger ----------
create function public.apply_tx(p_user uuid, p_kind text, p_amount integer, p_ref text, p_note text)
returns integer language plpgsql security definer set search_path = public as $$
declare bal integer;
begin
  if exists (select 1 from public.transactions where user_id = p_user and kind = p_kind and ref_id = p_ref) then
    return null;                                  -- already applied: idempotent no-op
  end if;
  update public.wallets set coins = coins + p_amount where user_id = p_user returning coins into bal;
  if bal is null then raise exception 'wallet not found'; end if;
  if bal < 0 then raise exception 'เหรียญไม่พอ' using errcode = 'P0001'; end if;
  insert into public.transactions(user_id, kind, amount, balance_after, ref_id, note) values (p_user, p_kind, p_amount, bal, p_ref, p_note);
  return bal;
end $$;
revoke all on function public.apply_tx(uuid, text, integer, text, text) from public;

-- ---------- RPCs (called by the client) ----------
create function public.purchase_item(p_item text, p_intent text)
returns uuid language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); it public.catalog_items; lvl integer; new_uid uuid; existing uuid;
begin
  if me is null then raise exception 'not signed in'; end if;
  select uid into existing from public.owned_items where intent_id = p_intent and owner_id = me;
  if existing is not null then return existing; end if;      -- same click delivered twice
  select * into it from public.catalog_items where id = p_item;
  if not found then raise exception 'ไม่พบสินค้า'; end if;
  select h.level into lvl from public.houses h where h.id = public.my_house();
  if coalesce(lvl, 1) < it.min_level then raise exception 'ต้องอัปเกรดบ้านก่อน'; end if;
  if it.kind = 'clothing' then
    if exists (select 1 from public.owned_clothing where user_id = me and item_id = it.id) then raise exception 'มีอยู่แล้ว'; end if;
    perform public.apply_tx(me, 'purchase', -it.price, 'cloth:' || it.id, it.name);
    insert into public.owned_clothing(user_id, item_id) values (me, it.id);
    return null;
  end if;
  perform public.apply_tx(me, 'purchase', -it.price, p_intent, it.name);   -- price from the catalog, never from the client
  insert into public.owned_items(item_id, owner_id, house_id, price_paid, intent_id)
    values (it.id, me, public.my_house(), it.price, p_intent) returning uid into new_uid;
  return new_uid;
end $$;

create function public.start_focus(p_session uuid, p_task text, p_planned integer)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  insert into public.focus_sessions(id, user_id, task, planned_min) values (p_session, auth.uid(), left(p_task, 80), p_planned)
  on conflict (id) do nothing;
end $$;

create function public.complete_focus(p_session uuid, p_paused_ms bigint default 0)
returns integer language plpgsql security definer set search_path = public as $$
declare s public.focus_sessions; cfg jsonb; mins numeric; reward integer := 0;
begin
  select * into s from public.focus_sessions where id = p_session and user_id = auth.uid() for update;
  if not found then raise exception 'ไม่พบรอบโฟกัส'; end if;
  if s.status = 'completed' then return s.coins; end if;      -- idempotent
  if s.status = 'cancelled' then raise exception 'รอบนี้ถูกยกเลิกแล้ว'; end if;
  -- the planned length must really have elapsed on the server clock
  if now() - s.started_at < make_interval(mins => s.planned_min) then raise exception 'ยังไม่ครบเวลา'; end if;
  select value into cfg from public.game_config where key = 'focus_reward';
  mins := s.planned_min;
  if mins >= (cfg->>'minMinutes')::numeric then
    reward := floor(mins) * (cfg->>'perMinute')::integer;
    if mins >= (cfg->>'longSessionMinutes')::numeric then reward := reward + round(reward * (cfg->>'longSessionBonusRate')::numeric); end if;
  end if;
  update public.focus_sessions set status = 'completed', ended_at = now(), paused_ms = greatest(0, p_paused_ms), coins = reward where id = s.id;
  if reward > 0 then perform public.apply_tx(auth.uid(), 'focus_reward', reward, s.id::text, s.task); end if;
  return reward;
end $$;

-- issue the next bill (at most one unpaid) and split it among the current members
create function public.accrue_rent(p_house uuid)
returns void language plpgsql security definer set search_path = public as $$
declare h public.houses; cfg jsonb; amt integer; members uuid[]; n integer; base integer; extra integer; bill uuid; i integer;
begin
  select * into h from public.houses where id = p_house for update;
  if not found then return; end if;
  select value into cfg from public.game_config where key = 'rent';
  if now() < h.next_due_at - make_interval(days => (cfg->>'noticeDays')::integer) then return; end if;
  if exists (select 1 from public.rent_bills where house_id = p_house and status = 'unpaid') then return; end if;
  select rent into amt from public.house_templates where level = h.level;
  insert into public.rent_bills(house_id, amount, due_at) values (p_house, amt, h.next_due_at)
    on conflict (house_id, due_at) do nothing returning id into bill;
  if bill is null then return; end if;
  select array_agg(user_id order by role desc, user_id) into members from public.house_members where house_id = p_house;
  n := coalesce(array_length(members, 1), 0);
  if n > 0 then
    base := amt / n; extra := amt - base * n;
    for i in 1..n loop
      insert into public.rent_shares(bill_id, user_id, amount) values (bill, members[i], base + case when i <= extra then 1 else 0 end);
    end loop;
  end if;
  -- next cycle starts from now if the player was away for many cycles (no stacking)
  update public.houses set next_due_at = greatest(h.next_due_at, now()) + make_interval(days => (cfg->>'periodDays')::integer) where id = p_house;
end $$;

create function public.pay_rent_share(p_bill uuid)
returns integer language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); sh public.rent_shares; b public.rent_bills;
begin
  select * into b from public.rent_bills where id = p_bill and house_id = public.my_house() for update;
  if not found then raise exception 'ไม่พบบิล'; end if;
  select * into sh from public.rent_shares where bill_id = p_bill and user_id = me for update;
  if not found then raise exception 'ไม่มีส่วนที่ต้องจ่าย'; end if;
  if sh.paid_at is not null then return 0; end if;           -- idempotent
  perform public.apply_tx(me, 'rent', -sh.amount, p_bill::text || ':' || me::text, 'ค่าเช่า');
  update public.rent_shares set paid_at = now() where bill_id = p_bill and user_id = me;
  if not exists (select 1 from public.rent_shares where bill_id = p_bill and paid_at is null) then
    update public.rent_bills set status = 'paid' where id = p_bill;
  end if;
  return sh.amount;
end $$;

create function public.set_bed(p_bed uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_bed is not null and not exists (
    select 1 from public.placements pl join public.owned_items oi on oi.uid = pl.uid join public.catalog_items c on c.id = oi.item_id
    where pl.uid = p_bed and pl.house_id = public.my_house() and c.category = 'beds') then
    raise exception 'ไม่ใช่เตียงในบ้านนี้';
  end if;
  update public.house_members set bed_uid = p_bed where user_id = auth.uid();   -- unique index refuses a taken bed
end $$;

create function public.new_player(p_name text)
returns uuid language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); hid uuid; cfg jsonb;
begin
  if me is null then raise exception 'not signed in'; end if;
  if exists (select 1 from public.profiles where user_id = me) then return public.my_house(); end if;
  select value into cfg from public.game_config where key = 'rent';
  insert into public.profiles(user_id, display_name) values (me, coalesce(nullif(left(trim(p_name), 24), ''), 'นักโฟกัส'));
  insert into public.wallets(user_id) values (me);
  perform public.apply_tx(me, 'starting_bonus', (select value::integer from public.game_config where key = 'starting_coins'), 'start', 'เงินเริ่มต้น');
  insert into public.houses(owner_id, level, next_due_at) values (me, 1, now() + make_interval(days => (cfg->>'periodDays')::integer)) returning id into hid;
  insert into public.house_members(house_id, user_id, role, presence) values (hid, me, 'owner', 'online');
  return hid;
end $$;

grant execute on function public.purchase_item(text, text), public.start_focus(uuid, text, integer), public.complete_focus(uuid, bigint),
  public.accrue_rent(uuid), public.pay_rent_share(uuid), public.set_bed(uuid), public.new_player(text), public.my_house() to authenticated;
