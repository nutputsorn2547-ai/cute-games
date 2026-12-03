-- Cozy Life Pomodoro – Phase 3: accounts, friends, shared homes, realtime.
-- Rules mirror src/core/* (economy, shop, rent, placement); the server is the source of truth online.
--  * every coin change goes through a ledger with an idempotency key (no double rewards / charges)
--  * prices, rent, rewards, capacity come from config tables (generated from src/config by `npm run gen:config`)
--  * clients never write tables directly: all writes are security-definer RPCs that check auth.uid() + permissions
--  * rent never removes furniture; an unpaid share is only "overdue"
-- Character positions do NOT go through the database (Realtime Broadcast); online status = server heartbeat.

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

-- ======================================================================== config
create table public.catalog_items (
  id          text primary key,
  name        text not null,
  category    text not null,
  kind        text not null check (kind in ('furniture','decoration','other','clothing')),
  price       integer not null check (price >= 0),
  min_level   integer not null default 1,
  placements  text[] not null default '{}',
  footprint   real[] not null default '{0,0}',
  height      real not null default 0,
  surface_top real,
  colorable   boolean not null default false,
  is_bed      boolean not null default false
);

create table public.house_templates (
  level        integer primary key,
  template_id  text not null unique,
  name         text not null,
  rent         integer not null check (rent >= 0),
  upgrade_cost integer not null check (upgrade_cost >= 0),
  capacity     integer not null check (capacity > 0),
  shape        jsonb not null,
  fixtures     jsonb not null default '[]',
  starter      jsonb not null default '[]'
);

create table public.game_config (key text primary key, value jsonb not null);

create table public.chat_filter_words (word text primary key);

-- ======================================================================== players
create table public.profiles (
  user_id        uuid primary key references auth.users(id) on delete cascade,
  username       text not null unique check (username ~ '^[a-z0-9_]{3,20}$'),
  display_name   text not null check (char_length(display_name) between 1 and 24),
  appearance     jsonb not null default '{}'::jsonb,
  character_id   uuid not null default gen_random_uuid() unique,
  local_import_at timestamptz,
  created_at     timestamptz not null default now()
);

create table public.wallets (
  user_id uuid primary key references public.profiles(user_id) on delete cascade,
  coins   integer not null default 0 check (coins >= 0),
  gems    integer not null default 0 check (gems >= 0)
);

create table public.transactions (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references public.profiles(user_id) on delete cascade,
  house_id      uuid,
  kind          text not null check (kind in ('focus_reward','starting_bonus','import','purchase','sale','rent','fund_deposit','house_upgrade','adjustment')),
  currency      text not null default 'coins' check (currency in ('coins','gems')),
  amount        integer not null,
  balance_after integer not null,
  ref_id        text not null,
  note          text not null default '',
  created_at    timestamptz not null default now(),
  unique (user_id, kind, ref_id)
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
  started_at  timestamptz not null default now(),
  ended_at    timestamptz,
  status      text not null default 'running' check (status in ('running','completed','cancelled')),
  coins       integer not null default 0
);

-- live status: written only by heartbeat()/go_offline() with auth.uid(), so nobody can fake someone else's status
create table public.user_status (
  user_id     uuid primary key references public.profiles(user_id) on delete cascade,
  last_seen   timestamptz not null default 'epoch',
  focus_state text not null default 'idle' check (focus_state in ('idle','focus','break')),
  activity    text not null default 'idle' check (char_length(activity) <= 24),
  house_id    uuid
);
-- which browser tab currently controls the character (private: never readable by others)
create table private.user_sessions (
  user_id    uuid primary key references public.profiles(user_id) on delete cascade,
  session_id text not null,
  claimed_at timestamptz not null default now()
);

-- ======================================================================== friends
create table public.friend_requests (
  id           uuid primary key default gen_random_uuid(),
  from_user    uuid not null references public.profiles(user_id) on delete cascade,
  to_user      uuid not null references public.profiles(user_id) on delete cascade,
  status       text not null default 'pending' check (status in ('pending','accepted','rejected','cancelled')),
  created_at   timestamptz not null default now(),
  responded_at timestamptz,
  check (from_user <> to_user)
);
create unique index friend_requests_one_pending on public.friend_requests (least(from_user, to_user), greatest(from_user, to_user)) where status = 'pending';

create table public.friendships (
  user_a     uuid not null references public.profiles(user_id) on delete cascade,
  user_b     uuid not null references public.profiles(user_id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_a, user_b),
  check (user_a < user_b)
);

create table public.blocks (
  blocker    uuid not null references public.profiles(user_id) on delete cascade,
  blocked    uuid not null references public.profiles(user_id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker, blocked),
  check (blocker <> blocked)
);
create table public.mutes (
  user_id  uuid not null references public.profiles(user_id) on delete cascade,
  muted_id uuid not null references public.profiles(user_id) on delete cascade,
  primary key (user_id, muted_id)
);

-- ======================================================================== houses
create table public.houses (
  id               uuid primary key default gen_random_uuid(),
  owner_id         uuid not null references public.profiles(user_id),
  level            integer not null references public.house_templates(level),
  next_due_at      timestamptz not null,
  layout_version   bigint not null default 0,
  rent_mode        text not null default 'equal' check (rent_mode in ('equal','percent','fixed')),
  rent_split       jsonb not null default '{}'::jsonb,
  fund_coins       integer not null default 0 check (fund_coins >= 0),
  require_approval boolean not null default true,
  archived_at      timestamptz,
  created_at       timestamptz not null default now()
);

create table public.house_members (
  house_id        uuid not null references public.houses(id) on delete cascade,
  user_id         uuid not null references public.profiles(user_id) on delete cascade,
  role            text not null default 'member' check (role in ('owner','member')),
  can_edit_shared boolean not null default true,
  can_sell_shared boolean not null default false,
  can_use_fund    boolean not null default false,
  can_invite      boolean not null default false,
  auto_pay        boolean not null default true,
  bed_uid         uuid,
  joined_at       timestamptz not null default now(),
  primary key (house_id, user_id),
  unique (user_id)                                    -- one house per player
);
create unique index house_members_one_per_bed on public.house_members (house_id, bed_uid) where bed_uid is not null;

create table public.owned_items (
  uid         uuid primary key default gen_random_uuid(),
  item_id     text not null references public.catalog_items(id),
  owner_id    uuid references public.profiles(user_id) on delete set null,
  house_id    uuid references public.houses(id) on delete set null,
  scope       text not null default 'personal' check (scope in ('personal','house')),
  fixture_of  text,
  color       text check (color ~ '^#[0-9a-fA-F]{6}$'),
  price_paid  integer not null default 0,
  paid_from   text not null default 'personal' check (paid_from in ('personal','fund','template','import')),
  intent_id   text unique,
  acquired_at timestamptz not null default now()
);
create index owned_items_house on public.owned_items (house_id);
create index owned_items_owner on public.owned_items (owner_id);

create table public.placements (
  uid      uuid primary key references public.owned_items(uid) on delete cascade,
  house_id uuid not null references public.houses(id) on delete cascade,
  floor    integer not null default 0 check (floor between 0 and 7),
  pos      real[] not null check (array_length(pos, 1) = 3),
  q        smallint not null check (q between 0 and 3),
  parent   uuid references public.placements(uid) on delete set null
);
create index placements_house on public.placements (house_id);

create table public.furniture_history (
  id         bigserial primary key,
  house_id   uuid not null references public.houses(id) on delete cascade,
  user_id    uuid references public.profiles(user_id) on delete set null,
  item_uid   uuid,
  item_id    text,
  action     text not null check (action in ('buy','place','move','store','color','sell','scope','fixture')),
  detail     jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index furniture_history_house on public.furniture_history (house_id, id desc);

create table public.rent_bills (
  id        uuid primary key default gen_random_uuid(),
  house_id  uuid not null references public.houses(id) on delete cascade,
  amount    integer not null check (amount >= 0),
  due_at    timestamptz not null,
  issued_at timestamptz not null default now(),
  mode      text not null default 'equal',
  status    text not null default 'unpaid' check (status in ('unpaid','paid')),
  unique (house_id, due_at)
);
create unique index rent_one_unpaid on public.rent_bills (house_id) where status = 'unpaid';

create table public.rent_shares (
  bill_id  uuid not null references public.rent_bills(id) on delete cascade,
  user_id  uuid not null references public.profiles(user_id) on delete cascade,
  amount   integer not null check (amount >= 0),
  paid_at  timestamptz,
  paid_from text,
  primary key (bill_id, user_id)
);

create table public.house_transactions (
  id            uuid primary key default gen_random_uuid(),
  house_id      uuid not null references public.houses(id) on delete cascade,
  user_id       uuid references public.profiles(user_id) on delete set null,
  kind          text not null check (kind in ('deposit','purchase','rent','upgrade','sale')),
  amount        integer not null,
  balance_after integer not null,
  ref_id        text not null,
  note          text not null default '',
  created_at    timestamptz not null default now(),
  unique (house_id, kind, ref_id)
);

create table public.invitations (
  id         uuid primary key default gen_random_uuid(),
  house_id   uuid not null references public.houses(id) on delete cascade,
  inviter_id uuid not null references public.profiles(user_id) on delete cascade,
  invitee_id uuid references public.profiles(user_id) on delete cascade,      -- null = code / link
  code       text unique,
  expires_at timestamptz not null,
  status     text not null default 'pending' check (status in ('pending','accepted','rejected','expired','cancelled')),
  created_at timestamptz not null default now(),
  check ((invitee_id is null) <> (code is null))
);
create unique index invitations_one_pending on public.invitations (house_id, invitee_id) where status = 'pending' and invitee_id is not null;

create table public.join_requests (
  id            uuid primary key default gen_random_uuid(),
  house_id      uuid not null references public.houses(id) on delete cascade,
  user_id       uuid not null references public.profiles(user_id) on delete cascade,
  invitation_id uuid references public.invitations(id) on delete set null,
  status        text not null default 'pending' check (status in ('pending','approved','rejected','cancelled')),
  created_at    timestamptz not null default now(),
  decided_at    timestamptz
);
create unique index join_requests_one_pending on public.join_requests (house_id, user_id) where status = 'pending';

create table public.chat_messages (
  id         bigserial primary key,
  house_id   uuid not null references public.houses(id) on delete cascade,
  user_id    uuid not null references public.profiles(user_id) on delete cascade,
  body       text not null,
  created_at timestamptz not null default now()
);
create index chat_house on public.chat_messages (house_id, id desc);
create index chat_user_time on public.chat_messages (user_id, created_at desc);

-- ======================================================================== helpers (private)
create function private.cfg(k text) returns jsonb language sql stable as $$ select value from public.game_config where key = k $$;

create function private.uid() returns uuid language plpgsql stable as $$
begin
  if auth.uid() is null then raise exception 'กรุณาเข้าสู่ระบบ' using errcode = '28000'; end if;
  return auth.uid();
end $$;

create function private.house_of(u uuid) returns uuid language sql stable security definer set search_path = public as $$
  select house_id from public.house_members where user_id = u
$$;

create function private.perm(h uuid, u uuid, p text) returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select case when m.role = 'owner' then true
    when p = 'edit' then m.can_edit_shared when p = 'sell' then m.can_sell_shared
    when p = 'fund' then m.can_use_fund when p = 'invite' then m.can_invite else false end
    from public.house_members m where m.house_id = h and m.user_id = u), false)
$$;

create function private.are_friends(a uuid, b uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.friendships where user_a = least(a, b) and user_b = greatest(a, b))
$$;
create function private.blocked_either(a uuid, b uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.blocks where (blocker = a and blocked = b) or (blocker = b and blocked = a))
$$;

create function private.is_online(u uuid) returns boolean language sql stable security definer set search_path = public, private as $$
  select coalesce((select s.last_seen > now() - make_interval(secs => (private.cfg('presence_timeout_sec'))::text::int)
    from public.user_status s where s.user_id = u), false)
$$;

-- personal ledger: idempotent per (user, kind, ref); never below zero
create function private.apply_tx(p_user uuid, p_kind text, p_amount integer, p_ref text, p_note text, p_house uuid default null)
returns boolean language plpgsql security definer set search_path = public as $$
declare bal integer;
begin
  if exists (select 1 from public.transactions where user_id = p_user and kind = p_kind and ref_id = p_ref) then return false; end if;
  update public.wallets set coins = coins + p_amount where user_id = p_user returning coins into bal;
  if bal is null then raise exception 'ไม่พบกระเป๋าเงิน'; end if;
  if bal < 0 then raise exception 'เหรียญไม่พอ' using errcode = 'P0001'; end if;
  insert into public.transactions(user_id, house_id, kind, amount, balance_after, ref_id, note) values (p_user, p_house, p_kind, p_amount, bal, p_ref, p_note);
  return true;
end $$;

-- household fund ledger
create function private.apply_fund(p_house uuid, p_user uuid, p_kind text, p_amount integer, p_ref text, p_note text)
returns boolean language plpgsql security definer set search_path = public as $$
declare bal integer;
begin
  if exists (select 1 from public.house_transactions where house_id = p_house and kind = p_kind and ref_id = p_ref) then return false; end if;
  update public.houses set fund_coins = fund_coins + p_amount where id = p_house returning fund_coins into bal;
  if bal is null then raise exception 'ไม่พบบ้าน'; end if;
  if bal < 0 then raise exception 'เงินกองกลางไม่พอ' using errcode = 'P0001'; end if;
  insert into public.house_transactions(house_id, user_id, kind, amount, balance_after, ref_id, note) values (p_house, p_user, p_kind, p_amount, bal, p_ref, p_note);
  return true;
end $$;

-- ---------- placement rules (same as src/core/placement.ts, slightly more lenient so the server never refuses what the client allowed)
create function private.rect(x real, z real, fp real[], q int) returns real[] language sql immutable as $$
  select case when q % 2 = 0 then array[x - fp[1]/2, z - fp[2]/2, x + fp[1]/2, z + fp[2]/2]
              else array[x - fp[2]/2, z - fp[1]/2, x + fp[2]/2, z + fp[1]/2] end::real[]
$$;
create function private.overlap(a real[], b real[], eps real default 0.02) returns boolean language sql immutable as $$
  select a[1] + eps < b[3] and b[1] + eps < a[3] and a[2] + eps < b[4] and b[2] + eps < a[4]
$$;
create function private.jrect(j jsonb) returns real[] language sql immutable as $$
  select array[(j->>'minX')::real, (j->>'minZ')::real, (j->>'maxX')::real, (j->>'maxZ')::real]
$$;
create function private.mode_of(placements text[], parent uuid) returns text language sql immutable as $$
  select case when parent is not null then 'surface' when 'wall' = any(placements) then 'wall'
              when 'flat' = any(placements) then 'flat' else 'floor' end
$$;

-- returns null when the placement of p_uid (already written in public.placements) is valid, else a reason
create function private.placement_error(p_house uuid, p_uid uuid) returns text
language plpgsql stable security definer set search_path = public, private as $$
declare
  pl public.placements; c public.catalog_items; shp jsonb; fl jsonb; b real[]; elev real; m text; r real[];
  o record; par public.placements; pc public.catalog_items; e real := 0.03; x real; y real; z real; part jsonb;
begin
  select * into pl from public.placements where uid = p_uid and house_id = p_house;
  if not found then return null; end if;
  select ci.* into c from public.owned_items oi join public.catalog_items ci on ci.id = oi.item_id where oi.uid = p_uid;
  if c.kind = 'clothing' then return 'ของชิ้นนี้วางในบ้านไม่ได้'; end if;
  select t.shape into shp from public.houses h join public.house_templates t on t.level = h.level where h.id = p_house;
  fl := shp->'floors'->pl.floor;
  if fl is null then return 'ไม่มีชั้นนี้ในบ้าน'; end if;
  b := private.jrect(fl->'bounds'); elev := (fl->>'elevation')::real;
  x := pl.pos[1]; y := pl.pos[2]; z := pl.pos[3];
  m := private.mode_of(c.placements, pl.parent);
  if not (m = any(c.placements)) then return 'วางแบบนี้ไม่ได้'; end if;

  if m = 'wall' then
    if pl.q not in (0, 1) then return 'แขวนได้เฉพาะผนังหลังหรือผนังซ้าย'; end if;
    if y < elev + 0.1 or y > elev + coalesce((fl->>'wallHeight')::real, 2.6) then return 'สูงหรือต่ำเกินผนัง'; end if;
    if pl.q = 0 and (abs(z - b[2]) > 0.35 or x - c.footprint[1]/2 < b[1] - e or x + c.footprint[1]/2 > b[3] + e) then return 'ต้องติดผนัง'; end if;
    if pl.q = 1 and (abs(x - b[1]) > 0.35 or z - c.footprint[1]/2 < b[2] - e or z + c.footprint[1]/2 > b[4] + e) then return 'ต้องติดผนัง'; end if;
    for o in select p.*, ci.footprint fp, ci.height h from public.placements p join public.owned_items oi on oi.uid = p.uid join public.catalog_items ci on ci.id = oi.item_id
             where p.house_id = p_house and p.floor = pl.floor and p.uid <> pl.uid and p.q = pl.q and 'wall' = any(ci.placements) loop
      if abs((case when pl.q = 0 then x else z end) - (case when pl.q = 0 then o.pos[1] else o.pos[3] end)) + e < (c.footprint[1] + o.fp[1]) / 2
         and abs(y - o.pos[2]) + e < (c.height + o.h) / 2 then return 'ชนของบนผนัง'; end if;
    end loop;
    return null;
  end if;

  if m = 'surface' then
    select * into par from public.placements where uid = pl.parent and house_id = p_house;
    if not found then return 'ของที่วางทับไม่อยู่ในบ้าน'; end if;
    select ci.* into pc from public.owned_items oi join public.catalog_items ci on ci.id = oi.item_id where oi.uid = par.uid;
    if pc.surface_top is null then return 'วางบนชิ้นนี้ไม่ได้'; end if;
    if par.floor <> pl.floor or abs(y - (par.pos[2] + pc.surface_top)) > e then return 'ต้องวางบนผิวโต๊ะพอดี (ห้ามลอย/จม)'; end if;
    r := private.rect(par.pos[1], par.pos[3], pc.footprint, par.q);
    if x < r[1] - e or x > r[3] + e or z < r[2] - e or z > r[4] + e then return 'ตกขอบโต๊ะ'; end if;
    for o in select p.*, ci.footprint fp from public.placements p join public.owned_items oi on oi.uid = p.uid join public.catalog_items ci on ci.id = oi.item_id
             where p.parent = pl.parent and p.uid <> pl.uid loop
      if private.overlap(private.rect(x, z, c.footprint, pl.q), private.rect(o.pos[1], o.pos[3], o.fp, o.q)) then return 'ชนของบนโต๊ะ'; end if;
    end loop;
    return null;
  end if;

  -- floor / flat
  if abs(y - elev) > e then return 'ต้องวางบนพื้น (ห้ามลอย/จม)'; end if;
  r := private.rect(x, z, c.footprint, pl.q);
  if r[1] < b[1] - e or r[2] < b[2] - e or r[3] > b[3] + e or r[4] > b[4] + e then return 'ทะลุผนัง'; end if;
  for part in select * from jsonb_array_elements(coalesce(fl->'holes', '[]')) loop
    if private.overlap(r, private.jrect(part)) then return 'ตรงนี้เป็นช่องบันได'; end if;
  end loop;
  if m = 'flat' then return null; end if;
  for part in select * from jsonb_array_elements(coalesce(fl->'partitions', '[]') || coalesce(fl->'railings', '[]')) loop
    if private.overlap(r, private.jrect(part)) then return 'ชนผนังกั้นห้อง'; end if;
  end loop;
  if (shp->'stairs') is not null and (shp->'stairs'->>'floor')::int = pl.floor and private.overlap(r, private.jrect(shp->'stairs'->'block')) then return 'ชนบันได'; end if;
  for o in select p.*, ci.footprint fp, ci.placements pls from public.placements p join public.owned_items oi on oi.uid = p.uid join public.catalog_items ci on ci.id = oi.item_id
           where p.house_id = p_house and p.floor = pl.floor and p.uid <> pl.uid and p.parent is null loop
    if private.mode_of(o.pls, null) = 'floor' and private.overlap(r, private.rect(o.pos[1], o.pos[3], o.fp, o.q)) then return 'ชนของชิ้นอื่น'; end if;
  end loop;
  return null;
end $$;

-- store an item and everything standing on it; beds lose their sleeper (they fall back to a rest spot)
create function private.store_tree(p_house uuid, p_uid uuid) returns integer
language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  with recursive t(uid) as (select p_uid union select p.uid from public.placements p join t on p.parent = t.uid)
  select count(*) into n from t;
  update public.house_members set bed_uid = null where house_id = p_house and bed_uid in (
    with recursive t(uid) as (select p_uid union select p.uid from public.placements p join t on p.parent = t.uid) select uid from t);
  with recursive t(uid) as (select p_uid union select p.uid from public.placements p join t on p.parent = t.uid)
  delete from public.placements where uid in (select uid from t);
  return n;
end $$;

-- put template items (fixtures / starter) into a house; template parents are indexes into the list
create function private.instantiate(p_house uuid, p_owner uuid, p_list jsonb, p_scope text, p_fixture text) returns void
language plpgsql security definer set search_path = public as $$
declare it jsonb; i int := 0; uids uuid[] := '{}'; u uuid;
begin
  for it in select * from jsonb_array_elements(p_list) loop
    insert into public.owned_items(item_id, owner_id, house_id, scope, fixture_of, paid_from)
      values (it->>'itemId', case when p_fixture is null then p_owner else null end, p_house, p_scope, p_fixture, 'template') returning uid into u;
    insert into public.placements(uid, house_id, floor, pos, q, parent) values (u, p_house, (it->>'floor')::int,
      array[(it->'pos'->>0)::real, (it->'pos'->>1)::real, (it->'pos'->>2)::real], (it->>'q')::int,
      case when it ? 'parent' and it->>'parent' is not null then uids[(it->>'parent')::int + 1] else null end);
    uids := uids || u; i := i + 1;
  end loop;
end $$;

create function private.new_house(p_owner uuid, p_level integer, p_starter boolean) returns uuid
language plpgsql security definer set search_path = public, private as $$
declare h uuid; t public.house_templates;
begin
  select * into t from public.house_templates where level = p_level;
  insert into public.houses(owner_id, level, next_due_at) values (p_owner, p_level,
    now() + make_interval(days => (private.cfg('rent')->>'periodDays')::int)) returning id into h;
  perform private.instantiate(h, null, t.fixtures, 'house', t.template_id);
  if p_starter then perform private.instantiate(h, p_owner, t.starter, 'personal', null); end if;
  return h;
end $$;

-- give the member a free bed if they have none (never takes someone else's)
create function private.auto_bed(p_house uuid, p_user uuid) returns void
language plpgsql security definer set search_path = public as $$
declare b uuid;
begin
  if (select bed_uid from public.house_members where house_id = p_house and user_id = p_user) is not null then return; end if;
  select p.uid into b from public.placements p join public.owned_items oi on oi.uid = p.uid join public.catalog_items c on c.id = oi.item_id
   where p.house_id = p_house and c.is_bed and (oi.scope = 'house' or oi.owner_id = p_user)
     and not exists (select 1 from public.house_members m where m.house_id = p_house and m.bed_uid = p.uid)
   order by (oi.owner_id = p_user) desc nulls last, oi.acquired_at limit 1;
  if b is not null then update public.house_members set bed_uid = b where house_id = p_house and user_id = p_user; end if;
end $$;

-- after every layout change: beds that were stored release their sleeper, members without a bed get a free one
create function private.touch_layout(p_house uuid) returns bigint language plpgsql security definer set search_path = public as $$
declare v bigint; m record;
begin
  update public.house_members hm set bed_uid = null
   where hm.house_id = p_house and hm.bed_uid is not null and not exists (select 1 from public.placements p where p.uid = hm.bed_uid and p.house_id = p_house);
  for m in select user_id from public.house_members where house_id = p_house and bed_uid is null order by joined_at loop
    perform private.auto_bed(p_house, m.user_id);
  end loop;
  update public.houses set layout_version = layout_version + 1 where id = p_house returning layout_version into v;
  return v;
end $$;

-- a member's personal items leave with them (stored); beds they used are released
create function private.detach_member(p_house uuid, p_user uuid, p_to uuid) returns void
language plpgsql security definer set search_path = public, private as $$
declare it record;
begin
  for it in select oi.uid from public.owned_items oi join public.placements p on p.uid = oi.uid
            where oi.house_id = p_house and oi.owner_id = p_user and oi.scope = 'personal' loop
    perform private.store_tree(p_house, it.uid);
  end loop;
  update public.owned_items set house_id = p_to where house_id = p_house and owner_id = p_user and scope = 'personal';
  delete from public.house_members where house_id = p_house and user_id = p_user;
  -- a custom split no longer matches the members: back to equal from the next bill
  update public.houses set rent_mode = 'equal', rent_split = '{}' where id = p_house and rent_mode <> 'equal';
  perform private.touch_layout(p_house);
end $$;

-- move the player into p_house (after leaving their current one); their solo house is archived, not deleted
create function private.join_house(p_user uuid, p_house uuid) returns void
language plpgsql security definer set search_path = public, private as $$
declare cur uuid; cnt int; cap int; h public.houses;
begin
  select * into h from public.houses where id = p_house for update;
  if not found or h.archived_at is not null then raise exception 'ไม่พบบ้านนี้'; end if;
  select count(*) into cnt from public.house_members where house_id = p_house;
  select capacity into cap from public.house_templates where level = h.level;
  if cnt >= cap then raise exception 'บ้านเต็มแล้ว (% คน)', cap; end if;
  cur := private.house_of(p_user);
  if cur = p_house then raise exception 'อยู่บ้านนี้อยู่แล้ว'; end if;
  if cur is not null then
    if exists (select 1 from public.house_members where house_id = cur and user_id <> p_user) then
      if (select role from public.house_members where house_id = cur and user_id = p_user) = 'owner' then
        raise exception 'คุณเป็นเจ้าของบ้านที่มีสมาชิกอยู่ ให้สมาชิกย้ายออกก่อน';
      end if;
      if exists (select 1 from public.rent_shares s join public.rent_bills b on b.id = s.bill_id
                 where b.house_id = cur and s.user_id = p_user and s.paid_at is null) then
        raise exception 'จ่ายค่าเช่าส่วนของคุณในบ้านเดิมก่อนย้าย';
      end if;
      perform private.detach_member(cur, p_user, p_house);
    else
      perform private.detach_member(cur, p_user, p_house);
      update public.houses set archived_at = now() where id = cur;
    end if;
  end if;
  insert into public.house_members(house_id, user_id, role) values (p_house, p_user, 'member');
  update public.user_status set house_id = p_house where user_id = p_user;
  update public.join_requests set status = 'cancelled', decided_at = now() where user_id = p_user and status = 'pending';
  if h.rent_mode <> 'equal' then update public.houses set rent_mode = 'equal', rent_split = '{}' where id = p_house; end if;
  perform private.auto_bed(p_house, p_user);
  perform private.touch_layout(p_house);
end $$;

-- leaving a shared house: back to the archived own house if there is one, else a fresh L1
create function private.rehome(p_user uuid) returns uuid
language plpgsql security definer set search_path = public, private as $$
declare h uuid; cur uuid := private.house_of(p_user);
begin
  select id into h from public.houses where owner_id = p_user and archived_at is not null order by created_at desc limit 1;
  if h is null then h := private.new_house(p_user, 1, false);
  else update public.houses set archived_at = null, next_due_at = greatest(next_due_at, now() + make_interval(days => (private.cfg('rent')->>'periodDays')::int)) where id = h;
  end if;
  if cur is not null then perform private.detach_member(cur, p_user, h); end if;
  insert into public.house_members(house_id, user_id, role, can_edit_shared, can_sell_shared, can_use_fund, can_invite) values (h, p_user, 'owner', true, true, true, true);
  update public.user_status set house_id = h where user_id = p_user;
  perform private.auto_bed(h, p_user);
  perform private.touch_layout(h);
  return h;
end $$;

-- ---------- layout application (used by save_layout, move_house, import)
-- p_changes: [{uid, placed, floor, pos:[x,y,z], q, parent, color?}]; parents first is not required.
-- strict: any invalid placement aborts everything; lenient: invalid ones are stored instead (nothing is lost).
create function private.apply_layout(p_house uuid, p_user uuid, p_changes jsonb, p_strict boolean) returns integer
language plpgsql security definer set search_path = public, private as $$
declare ch jsonb; it public.owned_items; err text; moved uuid[] := '{}'; u uuid; bad int := 0; i int; pass int;
begin
  -- 1) permission + ownership for every changed item
  for ch in select * from jsonb_array_elements(p_changes) loop
    u := (ch->>'uid')::uuid;
    select * into it from public.owned_items where uid = u for update;
    if not found or it.house_id is distinct from p_house then raise exception 'ของชิ้นนี้ไม่ได้อยู่ในบ้านนี้'; end if;
    if it.scope = 'personal' and it.owner_id is distinct from p_user then
      -- a personal item may only be carried along when the thing it stands on moves
      if not (ch ? 'carried' and (ch->>'carried')::boolean and (ch->>'parent') is not null
              and exists (select 1 from jsonb_array_elements(p_changes) pc where pc.value->>'uid' = ch->>'parent')
              and (ch->>'color') is null) then
        raise exception 'ไม่มีสิทธิ์แก้ไขของส่วนตัวของสมาชิกคนอื่น' using errcode = '42501';
      end if;
    elsif (it.scope = 'house' or it.fixture_of is not null) and not private.perm(p_house, p_user, 'edit') then
      raise exception 'ไม่มีสิทธิ์จัดของส่วนกลาง' using errcode = '42501';
    end if;
    if it.fixture_of is not null and not coalesce((ch->>'placed')::boolean, true) then raise exception 'ของติดบ้านเก็บไม่ได้'; end if;
    if ch ? 'color' then
      if (ch->>'color') is not null and (ch->>'color') !~ '^#[0-9a-fA-F]{6}$' then raise exception 'สีไม่ถูกต้อง'; end if;
      if (ch->>'color') is distinct from it.color then
        update public.owned_items set color = ch->>'color' where uid = u;
        insert into public.furniture_history(house_id, user_id, item_uid, item_id, action, detail) values (p_house, p_user, u, it.item_id, 'color', jsonb_build_object('color', ch->>'color'));
      end if;
    end if;
  end loop;
  -- 2) stores first (with whatever stands on them)
  for ch in select * from jsonb_array_elements(p_changes) where not coalesce((value->>'placed')::boolean, true) loop
    u := (ch->>'uid')::uuid;
    if exists (select 1 from public.placements where uid = u) then
      perform private.store_tree(p_house, u);
      insert into public.furniture_history(house_id, user_id, item_uid, item_id, action) select p_house, p_user, u, item_id, 'store' from public.owned_items where uid = u;
    end if;
  end loop;
  -- 3) write positions (parents may arrive in any order: two passes)
  for pass in 1..2 loop
    for ch in select * from jsonb_array_elements(p_changes) where coalesce((value->>'placed')::boolean, true) loop
      u := (ch->>'uid')::uuid;
      if (ch->>'parent') is not null and not exists (select 1 from public.placements where uid = (ch->>'parent')::uuid) then
        if pass = 1 then continue; end if;
      end if;
      insert into public.placements(uid, house_id, floor, pos, q, parent)
        values (u, p_house, (ch->>'floor')::int, array[(ch->'pos'->>0)::real, (ch->'pos'->>1)::real, (ch->'pos'->>2)::real], (ch->>'q')::int, nullif(ch->>'parent', '')::uuid)
        on conflict (uid) do update set floor = excluded.floor, pos = excluded.pos, q = excluded.q, parent = excluded.parent;
      if not (u = any(moved)) then moved := moved || u; end if;
    end loop;
  end loop;
  -- 4) validate everything that moved against the final layout
  for i in 1..coalesce(array_length(moved, 1), 0) loop
    err := private.placement_error(p_house, moved[i]);
    if err is not null then
      if p_strict then raise exception 'วางไม่ได้: %', err using errcode = 'P0001'; end if;
      perform private.store_tree(p_house, moved[i]); bad := bad + 1;
    else
      insert into public.furniture_history(house_id, user_id, item_uid, item_id, action, detail)
        select p_house, p_user, moved[i], oi.item_id, 'move', jsonb_build_object('floor', p.floor, 'pos', p.pos, 'q', p.q) from public.owned_items oi join public.placements p on p.uid = oi.uid where oi.uid = moved[i];
    end if;
  end loop;
  return bad;
end $$;

-- ---------- rent
create function private.split_rent(p_house uuid, p_amount integer, p_mode text, p_split jsonb) returns table(user_id uuid, amount integer)
language plpgsql stable security definer set search_path = public as $$
declare ids uuid[]; n int; base int; rest int; i int; v int; total int := 0; ok boolean := true;
begin
  select array_agg(m.user_id order by (m.role = 'owner') desc, m.joined_at, m.user_id) into ids from public.house_members m where m.house_id = p_house;
  n := coalesce(array_length(ids, 1), 0);
  if n = 0 then return; end if;
  if p_mode in ('percent', 'fixed') then
    for i in 1..n loop if not (p_split ? ids[i]::text) then ok := false; end if; end loop;
  end if;
  if p_mode = 'fixed' and ok then
    for i in 1..n loop total := total + (p_split->>ids[i]::text)::int; end loop;
    if total = p_amount then
      for i in 1..n loop user_id := ids[i]; amount := (p_split->>ids[i]::text)::int; return next; end loop;
      return;
    end if;
  elsif p_mode = 'percent' and ok then
    for i in 2..n loop v := floor(p_amount * (p_split->>ids[i]::text)::numeric / 100); total := total + v; end loop;
    user_id := ids[1]; amount := p_amount - total; return next;          -- rounding goes to the owner
    for i in 2..n loop user_id := ids[i]; amount := floor(p_amount * (p_split->>ids[i]::text)::numeric / 100); return next; end loop;
    return;
  end if;
  base := p_amount / n; rest := p_amount - base * n;
  for i in 1..n loop user_id := ids[i]; amount := base + case when i <= rest then 1 else 0 end; return next; end loop;
end $$;

create function private.pay_share(p_bill uuid, p_user uuid, p_payer uuid, p_from text) returns integer
language plpgsql security definer set search_path = public, private as $$
declare sh public.rent_shares; b public.rent_bills;
begin
  select * into b from public.rent_bills where id = p_bill for update;
  select * into sh from public.rent_shares where bill_id = p_bill and user_id = p_user for update;
  if not found then raise exception 'ไม่มียอดที่ต้องจ่าย'; end if;
  if sh.paid_at is not null then return 0; end if;                                    -- idempotent
  if p_from = 'fund' then perform private.apply_fund(b.house_id, p_payer, 'rent', -sh.amount, p_bill::text || ':' || p_user::text, 'ค่าเช่า');
  else perform private.apply_tx(p_user, 'rent', -sh.amount, p_bill::text, 'ค่าเช่า', b.house_id);
  end if;
  update public.rent_shares set paid_at = now(), paid_from = p_from where bill_id = p_bill and user_id = p_user;
  if not exists (select 1 from public.rent_shares where bill_id = p_bill and paid_at is null) then
    update public.rent_bills set status = 'paid' where id = p_bill;
  end if;
  return sh.amount;
end $$;

create function private.accrue(p_house uuid) returns void
language plpgsql security definer set search_path = public, private as $$
declare h public.houses; cfg jsonb := private.cfg('rent'); amt int; bill uuid; s record;
begin
  select * into h from public.houses where id = p_house for update;
  if not found or h.archived_at is not null then return; end if;
  if now() < h.next_due_at - make_interval(days => (cfg->>'noticeDays')::int) then return; end if;
  if exists (select 1 from public.rent_bills where house_id = p_house and status = 'unpaid') then return; end if;
  select rent into amt from public.house_templates where level = h.level;
  insert into public.rent_bills(house_id, amount, due_at, mode) values (p_house, amt, h.next_due_at, h.rent_mode)
    on conflict (house_id, due_at) do nothing returning id into bill;
  -- the next cycle never stacks up after a long absence
  update public.houses set next_due_at = greatest(h.next_due_at + make_interval(days => (cfg->>'periodDays')::int),
    now() + make_interval(days => (cfg->>'periodDays')::int - (cfg->>'noticeDays')::int)) where id = p_house;
  if bill is null then return; end if;
  insert into public.rent_shares(bill_id, user_id, amount) select bill, x.user_id, x.amount from private.split_rent(p_house, amt, h.rent_mode, h.rent_split) x;
  -- auto-pay for members who turned it on and can afford their share
  for s in select rs.user_id, rs.amount from public.rent_shares rs join public.house_members m on m.user_id = rs.user_id and m.house_id = p_house
           join public.wallets w on w.user_id = rs.user_id where rs.bill_id = bill and m.auto_pay and w.coins >= rs.amount loop
    perform private.pay_share(bill, s.user_id, s.user_id, 'personal');
  end loop;
end $$;

-- ======================================================================== RLS (reads only; no write policies at all)
alter table public.catalog_items      enable row level security;
alter table public.house_templates    enable row level security;
alter table public.game_config        enable row level security;
alter table public.chat_filter_words  enable row level security;
alter table public.profiles           enable row level security;
alter table public.wallets            enable row level security;
alter table public.transactions       enable row level security;
alter table public.owned_clothing     enable row level security;
alter table public.focus_sessions     enable row level security;
alter table public.user_status        enable row level security;
alter table public.friend_requests    enable row level security;
alter table public.friendships        enable row level security;
alter table public.blocks             enable row level security;
alter table public.mutes              enable row level security;
alter table public.houses             enable row level security;
alter table public.house_members      enable row level security;
alter table public.owned_items        enable row level security;
alter table public.placements         enable row level security;
alter table public.furniture_history  enable row level security;
alter table public.rent_bills         enable row level security;
alter table public.rent_shares        enable row level security;
alter table public.house_transactions enable row level security;
alter table public.invitations        enable row level security;
alter table public.join_requests      enable row level security;
alter table public.chat_messages      enable row level security;

create policy "config" on public.catalog_items   for select to anon, authenticated using (true);
create policy "config" on public.house_templates for select to anon, authenticated using (true);
create policy "config" on public.game_config     for select to anon, authenticated using (true);
-- profiles: public card (username, name, look) for search; email and wallet live elsewhere
create policy "profile cards" on public.profiles for select to authenticated
  using (not exists (select 1 from public.blocks b where b.blocker = profiles.user_id and b.blocked = auth.uid()));
create policy "own wallet" on public.wallets for select to authenticated using (user_id = auth.uid());
create policy "own tx" on public.transactions for select to authenticated using (user_id = auth.uid());
create policy "own clothing" on public.owned_clothing for select to authenticated using (user_id = auth.uid());
create policy "own focus" on public.focus_sessions for select to authenticated using (user_id = auth.uid());
create policy "status of self friends housemates" on public.user_status for select to authenticated using (
  user_id = auth.uid() or private.are_friends(auth.uid(), user_id)
  or (house_id is not null and house_id = private.house_of(auth.uid())));
create policy "my requests" on public.friend_requests for select to authenticated using (auth.uid() in (from_user, to_user));
create policy "my friendships" on public.friendships for select to authenticated using (auth.uid() in (user_a, user_b));
create policy "my blocks" on public.blocks for select to authenticated using (blocker = auth.uid());
create policy "my mutes" on public.mutes for select to authenticated using (user_id = auth.uid());
create policy "my house" on public.houses for select to authenticated using (id = private.house_of(auth.uid()));
create policy "my house members" on public.house_members for select to authenticated using (house_id = private.house_of(auth.uid()));
create policy "items of my house or mine" on public.owned_items for select to authenticated using (owner_id = auth.uid() or house_id = private.house_of(auth.uid()));
create policy "placements of my house" on public.placements for select to authenticated using (house_id = private.house_of(auth.uid()));
create policy "history of my house" on public.furniture_history for select to authenticated using (house_id = private.house_of(auth.uid()));
create policy "bills of my house" on public.rent_bills for select to authenticated using (house_id = private.house_of(auth.uid()));
create policy "shares of my house" on public.rent_shares for select to authenticated using (
  exists (select 1 from public.rent_bills b where b.id = bill_id and b.house_id = private.house_of(auth.uid())) or user_id = auth.uid());
create policy "fund of my house" on public.house_transactions for select to authenticated using (house_id = private.house_of(auth.uid()));
create policy "my invitations" on public.invitations for select to authenticated using (
  auth.uid() in (inviter_id, invitee_id) or (house_id = private.house_of(auth.uid()) and private.perm(house_id, auth.uid(), 'invite')));
create policy "join requests" on public.join_requests for select to authenticated using (
  user_id = auth.uid() or (house_id = private.house_of(auth.uid()) and private.perm(house_id, auth.uid(), 'invite')));
create policy "chat of my house" on public.chat_messages for select to authenticated using (
  house_id = private.house_of(auth.uid())
  and not exists (select 1 from public.blocks b where b.blocker = auth.uid() and b.blocked = chat_messages.user_id));

-- nobody writes tables directly (Supabase grants table privileges by default; RLS + these revokes close them)
revoke insert, update, delete, truncate on all tables in schema public from anon, authenticated;
revoke all on all tables in schema private from anon, authenticated, public;
revoke execute on all functions in schema private from public, anon, authenticated;

-- house realtime channel (private broadcast/presence): only members of that house may join or send
create policy "house channel read" on realtime.messages for select to authenticated
  using (realtime.topic() = 'house:' || private.house_of(auth.uid())::text);
create policy "house channel write" on realtime.messages for insert to authenticated
  with check (realtime.topic() = 'house:' || private.house_of(auth.uid())::text);
grant usage on schema private to authenticated;   -- policies above call private.* (functions are security definer)
grant execute on function private.house_of(uuid), private.are_friends(uuid, uuid), private.perm(uuid, uuid, text) to authenticated;

-- postgres_changes feeds (RLS still applies per subscriber)
alter publication supabase_realtime add table public.houses, public.house_members, public.owned_items, public.placements,
  public.rent_bills, public.rent_shares, public.house_transactions, public.user_status, public.friend_requests,
  public.friendships, public.invitations, public.join_requests, public.chat_messages, public.wallets, public.profiles;
