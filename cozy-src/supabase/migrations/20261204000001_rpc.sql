-- Phase 3 RPCs: the only way clients change data. Each checks auth.uid() and permissions,
-- runs in one transaction, and is safe to retry (idempotency keys / state checks).

-- ======================================================================== account
create function public.username_available(p_username text) returns boolean
language sql stable security definer set search_path = public as $$
  select p_username ~ '^[a-z0-9_]{3,20}$' and not exists (select 1 from public.profiles where username = lower(p_username))
$$;

-- first sign-in: profile + wallet + an L1 house with the starter room
create function public.create_profile(p_username text, p_display_name text, p_appearance jsonb)
returns uuid language plpgsql security definer set search_path = public, private as $$
declare me uuid := private.uid(); h uuid; un text := lower(trim(p_username));
begin
  if exists (select 1 from public.profiles where user_id = me) then return private.house_of(me); end if;
  if un !~ '^[a-z0-9_]{3,20}$' then raise exception 'ชื่อผู้ใช้ใช้ได้เฉพาะ a-z 0-9 _ ยาว 3-20 ตัว'; end if;
  if exists (select 1 from public.profiles where username = un) then raise exception 'ชื่อผู้ใช้นี้มีคนใช้แล้ว'; end if;
  insert into public.profiles(user_id, username, display_name, appearance)
    values (me, un, coalesce(nullif(left(trim(p_display_name), 24), ''), un), coalesce(p_appearance, '{}'::jsonb));
  insert into public.wallets(user_id) values (me);
  insert into public.user_status(user_id) values (me);
  perform private.apply_tx(me, 'starting_bonus', (private.cfg('starting_coins'))::text::int, 'start', 'เงินเริ่มต้น');
  h := private.new_house(me, 1, true);
  insert into public.house_members(house_id, user_id, role, can_edit_shared, can_sell_shared, can_use_fund, can_invite) values (h, me, 'owner', true, true, true, true);
  update public.user_status set house_id = h where user_id = me;
  perform private.auto_bed(h, me);
  return h;
end $$;

-- appearance: paid styles must be owned
create function public.update_profile(p_display_name text, p_appearance jsonb)
returns void language plpgsql security definer set search_path = public, private as $$
declare me uuid := private.uid(); slot text; style text; cid text;
begin
  foreach slot in array array['hair','top','bottom','shoes','accessory'] loop
    style := case slot when 'hair' then p_appearance->>'hairStyle' else p_appearance->slot->>'style' end;
    cid := slot || ':' || coalesce(style, '');
    if exists (select 1 from public.catalog_items where id = cid and price > 0)
       and not exists (select 1 from public.owned_clothing where user_id = me and item_id = cid) then
      raise exception 'ยังไม่ได้ซื้อ %', cid;
    end if;
  end loop;
  update public.profiles set display_name = coalesce(nullif(left(trim(p_display_name), 24), ''), display_name), appearance = p_appearance where user_id = me;
end $$;

-- one-time: bring the guest (localStorage) save into the new account. Coins are capped because a local save can't be verified.
create function public.import_local_save(p_payload jsonb)
returns jsonb language plpgsql security definer set search_path = public, private as $$
declare me uuid := private.uid(); h uuid := private.house_of(me); pr public.profiles; coins int; cur int; cap int := (private.cfg('import_coin_cap'))::text::int;
  icap int := (private.cfg('import_item_cap'))::text::int; it jsonb; newid uuid; map jsonb := '{}'; changes jsonb := '[]'; pl jsonb; n int := 0; bad int; c text;
begin
  select * into pr from public.profiles where user_id = me for update;
  if pr.local_import_at is not null then raise exception 'นำเข้าข้อมูลเครื่องได้ครั้งเดียว'; end if;
  if (select count(*) from public.house_members where house_id = h) > 1 then raise exception 'นำเข้าได้เฉพาะตอนอยู่บ้านของตัวเองคนเดียว'; end if;
  update public.profiles set local_import_at = now(),
    display_name = coalesce(nullif(left(trim(p_payload->'character'->>'name'), 24), ''), display_name),
    appearance = coalesce(p_payload->'character', appearance) where user_id = me;
  insert into public.owned_clothing(user_id, item_id)
    select me, x from jsonb_array_elements_text(coalesce(p_payload->'owned', '[]')) x where exists (select 1 from public.catalog_items where id = x and kind = 'clothing')
    on conflict do nothing;
  select w.coins into cur from public.wallets w where user_id = me;
  coins := least(cap, greatest(0, coalesce((p_payload->'wallet'->>'coins')::int, 0)));
  if coins > cur then perform private.apply_tx(me, 'import', coins - cur, 'import', 'ย้ายเหรียญจากเครื่องนี้ (สูงสุด ' || cap || ')'); end if;
  -- furniture: the imported room replaces the starter room (starter pieces are the same kind of items)
  if jsonb_array_length(coalesce(p_payload->'items', '[]')) > 0 then
    delete from public.placements where house_id = h and uid in (select uid from public.owned_items where house_id = h and owner_id = me and paid_from = 'template');
    delete from public.owned_items where house_id = h and owner_id = me and paid_from = 'template';
    for it in select * from jsonb_array_elements(p_payload->'items') loop
      exit when n >= icap;
      if it->>'fixtureOf' is not null or not exists (select 1 from public.catalog_items where id = it->>'itemId' and kind <> 'clothing') then continue; end if;
      c := case when (it->>'color') ~ '^#[0-9a-fA-F]{6}$' then it->>'color' else null end;
      insert into public.owned_items(item_id, owner_id, house_id, scope, color, paid_from) values (it->>'itemId', me, h, 'personal', c, 'import') returning uid into newid;
      map := map || jsonb_build_object(it->>'uid', newid); n := n + 1;
    end loop;
    for pl in select * from jsonb_array_elements(coalesce(p_payload->'layout', '[]')) loop
      if not (map ? (pl->>'uid')) then continue; end if;
      changes := changes || jsonb_build_object('uid', map->>(pl->>'uid'), 'placed', true, 'floor', 0, 'pos', pl->'pos', 'q', pl->'q',
        'parent', case when pl->>'parent' is not null and map ? (pl->>'parent') then map->>(pl->>'parent') else null end);
    end loop;
    bad := private.apply_layout(h, me, changes, false);
    perform private.auto_bed(h, me);
    perform private.touch_layout(h);
  end if;
  return jsonb_build_object('coins', greatest(0, coins - cur), 'items', n, 'stored', coalesce(bad, 0));
end $$;

-- ======================================================================== status / presence
-- claim=true: this tab takes control of the character (an older tab sees active=false and stops)
create function public.heartbeat(p_session text, p_claim boolean, p_focus text, p_activity text)
returns jsonb language plpgsql security definer set search_path = public, private as $$
declare me uuid := private.uid(); s text;
begin
  if p_claim then
    insert into private.user_sessions(user_id, session_id) values (me, p_session)
      on conflict (user_id) do update set session_id = excluded.session_id, claimed_at = now();
  end if;
  select session_id into s from private.user_sessions where user_id = me;
  if s is distinct from p_session then return jsonb_build_object('active', false, 'now', now()); end if;
  update public.user_status set last_seen = now(),
    focus_state = case when p_focus in ('idle','focus','break') then p_focus else 'idle' end,
    activity = left(coalesce(p_activity, 'idle'), 24), house_id = private.house_of(me)
  where user_id = me;
  perform private.accrue(private.house_of(me));
  return jsonb_build_object('active', true, 'now', now());
end $$;

-- leaving the page: show offline at once instead of waiting for the timeout
create function public.go_offline(p_session text) returns void
language plpgsql security definer set search_path = public, private as $$
declare me uuid := private.uid();
begin
  if (select session_id from private.user_sessions where user_id = me) is distinct from p_session then return; end if;
  update public.user_status set last_seen = 'epoch' where user_id = me;
end $$;

-- ======================================================================== friends
create function public.search_users(p_query text) returns table(user_id uuid, username text, display_name text, appearance jsonb, is_friend boolean, pending text)
language sql stable security definer set search_path = public, private as $$
  select p.user_id, p.username, p.display_name, p.appearance, private.are_friends(auth.uid(), p.user_id),
    (select case when r.from_user = auth.uid() then 'sent' else 'received' end from public.friend_requests r
      where r.status = 'pending' and auth.uid() in (r.from_user, r.to_user) and p.user_id in (r.from_user, r.to_user) limit 1)
  from public.profiles p
  where auth.uid() is not null and p.user_id <> auth.uid() and length(trim(p_query)) >= 2
    and p.username like lower(replace(replace(trim(p_query), '%', ''), '_', '\_')) || '%'
    and not private.blocked_either(auth.uid(), p.user_id)
  order by p.username limit 20
$$;

create function public.send_friend_request(p_username text) returns uuid
language plpgsql security definer set search_path = public, private as $$
declare me uuid := private.uid(); other uuid; rid uuid; rev uuid;
begin
  select user_id into other from public.profiles where username = lower(trim(p_username));
  if other is null or other = me then raise exception 'ไม่พบผู้เล่นนี้'; end if;
  if private.blocked_either(me, other) then raise exception 'ส่งคำขอถึงผู้เล่นนี้ไม่ได้'; end if;
  if private.are_friends(me, other) then raise exception 'เป็นเพื่อนกันอยู่แล้ว'; end if;
  if (select count(*) from public.friend_requests where from_user = me and status = 'pending') >= (private.cfg('max_pending_requests'))::text::int then
    raise exception 'ส่งคำขอค้างไว้เยอะแล้ว รอเพื่อนตอบก่อนนะ';
  end if;
  -- they already asked me: accept instead
  select id into rev from public.friend_requests where from_user = other and to_user = me and status = 'pending';
  if rev is not null then perform public.respond_friend_request(rev, true); return rev; end if;
  select id into rid from public.friend_requests where from_user = me and to_user = other and status = 'pending';
  if rid is not null then return rid; end if;                                          -- duplicate click
  insert into public.friend_requests(from_user, to_user) values (me, other) returning id into rid;
  return rid;
end $$;

create function public.respond_friend_request(p_id uuid, p_accept boolean) returns void
language plpgsql security definer set search_path = public, private as $$
declare me uuid := private.uid(); r public.friend_requests;
begin
  select * into r from public.friend_requests where id = p_id for update;
  if not found or r.to_user <> me then raise exception 'ไม่พบคำขอ'; end if;
  if r.status <> 'pending' then return; end if;
  update public.friend_requests set status = case when p_accept then 'accepted' else 'rejected' end, responded_at = now() where id = p_id;
  if p_accept then insert into public.friendships(user_a, user_b) values (least(r.from_user, me), greatest(r.from_user, me)) on conflict do nothing; end if;
end $$;

create function public.cancel_friend_request(p_id uuid) returns void
language plpgsql security definer set search_path = public, private as $$
begin
  update public.friend_requests set status = 'cancelled', responded_at = now() where id = p_id and from_user = private.uid() and status = 'pending';
end $$;

create function public.remove_friend(p_user uuid) returns void
language plpgsql security definer set search_path = public, private as $$
declare me uuid := private.uid();
begin
  delete from public.friendships where user_a = least(me, p_user) and user_b = greatest(me, p_user);
end $$;

create function public.block_user(p_user uuid, p_block boolean) returns void
language plpgsql security definer set search_path = public, private as $$
declare me uuid := private.uid();
begin
  if p_user = me then raise exception 'บล็อกตัวเองไม่ได้'; end if;
  if p_block then
    insert into public.blocks(blocker, blocked) values (me, p_user) on conflict do nothing;
    delete from public.friendships where user_a = least(me, p_user) and user_b = greatest(me, p_user);
    update public.friend_requests set status = 'cancelled', responded_at = now() where status = 'pending' and me in (from_user, to_user) and p_user in (from_user, to_user);
    update public.invitations set status = 'cancelled' where status = 'pending' and ((inviter_id = me and invitee_id = p_user) or (inviter_id = p_user and invitee_id = me));
  else
    delete from public.blocks where blocker = me and blocked = p_user;
  end if;
end $$;

create function public.mute_user(p_user uuid, p_mute boolean) returns void
language plpgsql security definer set search_path = public, private as $$
declare me uuid := private.uid();
begin
  if p_mute then insert into public.mutes(user_id, muted_id) values (me, p_user) on conflict do nothing;
  else delete from public.mutes where user_id = me and muted_id = p_user; end if;
end $$;

-- friends with a computed status: online/offline is separate from what they are doing (focus/break)
create function public.list_friends() returns table(user_id uuid, username text, display_name text, appearance jsonb, online boolean,
  focus_state text, in_shared_home boolean, same_house boolean, last_seen timestamptz)
language sql stable security definer set search_path = public, private as $$
  select p.user_id, p.username, p.display_name, p.appearance, private.is_online(p.user_id), coalesce(s.focus_state, 'idle'),
    coalesce((select count(*) > 1 from public.house_members m where m.house_id = s.house_id), false),
    s.house_id is not null and s.house_id = private.house_of(auth.uid()), s.last_seen
  from public.friendships f
  join public.profiles p on p.user_id = case when f.user_a = auth.uid() then f.user_b else f.user_a end
  left join public.user_status s on s.user_id = p.user_id
  where auth.uid() in (f.user_a, f.user_b)
  order by private.is_online(p.user_id) desc, p.display_name
$$;

-- ======================================================================== invitations
create function public.invite_friend(p_user uuid) returns uuid
language plpgsql security definer set search_path = public, private as $$
declare me uuid := private.uid(); h uuid := private.house_of(me); id uuid; cap int; cnt int;
begin
  if not private.perm(h, me, 'invite') then raise exception 'ไม่มีสิทธิ์เชิญคนเข้าบ้าน' using errcode = '42501'; end if;
  if not private.are_friends(me, p_user) then raise exception 'เชิญได้เฉพาะเพื่อน'; end if;
  if private.blocked_either(me, p_user) then raise exception 'เชิญผู้เล่นนี้ไม่ได้'; end if;
  if exists (select 1 from public.house_members where house_id = h and user_id = p_user) then raise exception 'อยู่บ้านนี้อยู่แล้ว'; end if;
  select capacity into cap from public.house_templates t join public.houses x on x.level = t.level where x.id = h;
  select count(*) into cnt from public.house_members where house_id = h;
  if cnt >= cap then raise exception 'บ้านเต็มแล้ว (% คน)', cap; end if;
  update public.invitations set status = 'expired' where house_id = h and invitee_id = p_user and status = 'pending' and expires_at < now();
  select i.id into id from public.invitations i where i.house_id = h and i.invitee_id = p_user and i.status = 'pending';
  if id is not null then return id; end if;                                              -- no duplicate invites
  insert into public.invitations(house_id, inviter_id, invitee_id, expires_at)
    values (h, me, p_user, now() + make_interval(hours => (private.cfg('direct_invite_hours'))::text::int)) returning invitations.id into id;
  return id;
end $$;

create function public.create_invite_code(p_hours integer) returns jsonb
language plpgsql security definer set search_path = public, private as $$
declare me uuid := private.uid(); h uuid := private.house_of(me); c text; mx int := (private.cfg('invite_hours')->>'max')::int; hrs int; id uuid;
begin
  if not private.perm(h, me, 'invite') then raise exception 'ไม่มีสิทธิ์เชิญคนเข้าบ้าน' using errcode = '42501'; end if;
  hrs := greatest(1, least(mx, coalesce(p_hours, (private.cfg('invite_hours')->>'default')::int)));
  loop
    c := upper(substr(translate(encode(extensions.gen_random_bytes(8), 'base64'), '+/=0O1lI', ''), 1, 8));
    exit when length(c) = 8 and not exists (select 1 from public.invitations where code = c);
  end loop;
  insert into public.invitations(house_id, inviter_id, code, expires_at) values (h, me, c, now() + make_interval(hours => hrs)) returning invitations.id into id;
  return jsonb_build_object('id', id, 'code', c, 'expires_at', now() + make_interval(hours => hrs));
end $$;

create function public.cancel_invitation(p_id uuid) returns void
language plpgsql security definer set search_path = public, private as $$
declare me uuid := private.uid(); i public.invitations;
begin
  select * into i from public.invitations where id = p_id for update;
  if not found or not (i.inviter_id = me or private.perm(i.house_id, me, 'invite')) then raise exception 'ไม่พบคำเชิญ'; end if;
  if i.status = 'pending' then update public.invitations set status = 'cancelled' where id = p_id; end if;
end $$;

-- invitee answers a direct invite. From the owner it is pre-approved; from another member the owner still decides.
create function public.respond_invitation(p_id uuid, p_accept boolean) returns text
language plpgsql security definer set search_path = public, private as $$
declare me uuid := private.uid(); i public.invitations; owner uuid;
begin
  select * into i from public.invitations where id = p_id for update;
  if not found or i.invitee_id is distinct from me then raise exception 'ไม่พบคำเชิญ'; end if;
  if i.status <> 'pending' then raise exception 'คำเชิญนี้ใช้ไม่ได้แล้ว (%)', i.status; end if;
  if i.expires_at < now() then update public.invitations set status = 'expired' where id = p_id; raise exception 'คำเชิญหมดอายุแล้ว'; end if;
  if not p_accept then update public.invitations set status = 'rejected' where id = p_id; return 'rejected'; end if;
  select owner_id into owner from public.houses where id = i.house_id;
  if i.inviter_id = owner or not (select require_approval from public.houses where id = i.house_id) then
    perform private.join_house(me, i.house_id);
    update public.invitations set status = 'accepted' where id = p_id;
    return 'joined';
  end if;
  insert into public.join_requests(house_id, user_id, invitation_id) values (i.house_id, me, i.id) on conflict do nothing;
  update public.invitations set status = 'accepted' where id = p_id;
  return 'waiting_owner';
end $$;

-- invite code / link: creates a join request the owner approves (or joins at once if the house doesn't require approval)
create function public.redeem_invite_code(p_code text) returns text
language plpgsql security definer set search_path = public, private as $$
declare me uuid := private.uid(); i public.invitations; cap int; cnt int;
begin
  select * into i from public.invitations where code = upper(trim(p_code)) for update;
  if not found then raise exception 'ไม่พบรหัสเชิญนี้'; end if;
  if i.status <> 'pending' then raise exception 'รหัสเชิญนี้ใช้ไม่ได้แล้ว'; end if;
  if i.expires_at < now() then update public.invitations set status = 'expired' where id = i.id; raise exception 'รหัสเชิญหมดอายุแล้ว'; end if;
  if private.house_of(me) = i.house_id then raise exception 'อยู่บ้านนี้อยู่แล้ว'; end if;
  if private.blocked_either(me, i.inviter_id) then raise exception 'ใช้รหัสนี้ไม่ได้'; end if;
  select capacity into cap from public.house_templates t join public.houses x on x.level = t.level where x.id = i.house_id;
  select count(*) into cnt from public.house_members where house_id = i.house_id;
  if cnt >= cap then raise exception 'บ้านเต็มแล้ว (% คน)', cap; end if;
  if not (select require_approval from public.houses where id = i.house_id) then
    perform private.join_house(me, i.house_id);
    return 'joined';
  end if;
  insert into public.join_requests(house_id, user_id, invitation_id) values (i.house_id, me, i.id) on conflict do nothing;
  return 'waiting_owner';
end $$;

create function public.cancel_join_request(p_id uuid) returns void
language plpgsql security definer set search_path = public, private as $$
begin
  update public.join_requests set status = 'cancelled', decided_at = now() where id = p_id and user_id = private.uid() and status = 'pending';
end $$;

create function public.review_join_request(p_id uuid, p_approve boolean) returns void
language plpgsql security definer set search_path = public, private as $$
declare me uuid := private.uid(); r public.join_requests;
begin
  select * into r from public.join_requests where id = p_id for update;
  if not found then raise exception 'ไม่พบคำขอ'; end if;
  if (select owner_id from public.houses where id = r.house_id) <> me then raise exception 'เฉพาะเจ้าของบ้านอนุมัติได้' using errcode = '42501'; end if;
  if r.status <> 'pending' then return; end if;
  if p_approve then perform private.join_house(r.user_id, r.house_id); end if;
  update public.join_requests set status = case when p_approve then 'approved' else 'rejected' end, decided_at = now() where id = p_id;
end $$;

create function public.leave_house() returns uuid
language plpgsql security definer set search_path = public, private as $$
declare me uuid := private.uid(); h uuid := private.house_of(me);
begin
  if (select role from public.house_members where house_id = h and user_id = me) = 'owner' then raise exception 'เจ้าของบ้านย้ายออกไม่ได้ (บ้านนี้เป็นของคุณ)'; end if;
  if exists (select 1 from public.rent_shares s join public.rent_bills b on b.id = s.bill_id where b.house_id = h and s.user_id = me and s.paid_at is null) then
    raise exception 'จ่ายค่าเช่าส่วนของคุณก่อนย้ายออก';
  end if;
  return private.rehome(me);
end $$;

create function public.remove_member(p_user uuid) returns void
language plpgsql security definer set search_path = public, private as $$
declare me uuid := private.uid(); h uuid := private.house_of(me);
begin
  if (select owner_id from public.houses where id = h) <> me then raise exception 'เฉพาะเจ้าของบ้าน' using errcode = '42501'; end if;
  if p_user = me or not exists (select 1 from public.house_members where house_id = h and user_id = p_user) then raise exception 'ไม่พบสมาชิก'; end if;
  perform private.rehome(p_user);
end $$;

create function public.set_member_permissions(p_user uuid, p_perms jsonb) returns void
language plpgsql security definer set search_path = public, private as $$
declare me uuid := private.uid(); h uuid := private.house_of(me);
begin
  if (select owner_id from public.houses where id = h) <> me then raise exception 'เฉพาะเจ้าของบ้าน' using errcode = '42501'; end if;
  update public.house_members set
    can_edit_shared = coalesce((p_perms->>'edit')::boolean, can_edit_shared), can_sell_shared = coalesce((p_perms->>'sell')::boolean, can_sell_shared),
    can_use_fund = coalesce((p_perms->>'fund')::boolean, can_use_fund), can_invite = coalesce((p_perms->>'invite')::boolean, can_invite)
  where house_id = h and user_id = p_user and role <> 'owner';
end $$;

create function public.set_house_settings(p_require_approval boolean) returns void
language plpgsql security definer set search_path = public, private as $$
declare me uuid := private.uid();
begin
  update public.houses set require_approval = p_require_approval where id = private.house_of(me) and owner_id = me;
end $$;

-- ======================================================================== beds
create function public.set_bed(p_bed uuid) returns void
language plpgsql security definer set search_path = public, private as $$
declare me uuid := private.uid(); h uuid := private.house_of(me); oi public.owned_items;
begin
  if p_bed is not null then
    select o.* into oi from public.owned_items o join public.placements p on p.uid = o.uid join public.catalog_items c on c.id = o.item_id
     where o.uid = p_bed and p.house_id = h and c.is_bed;
    if not found then raise exception 'ไม่ใช่เตียงในบ้านนี้'; end if;
    if oi.scope = 'personal' and oi.owner_id <> me then raise exception 'เป็นเตียงส่วนตัวของสมาชิกคนอื่น' using errcode = '42501'; end if;
    if exists (select 1 from public.house_members where house_id = h and bed_uid = p_bed and user_id <> me) then raise exception 'เตียงนี้มีเจ้าของแล้ว'; end if;
  end if;
  update public.house_members set bed_uid = p_bed where house_id = h and user_id = me;
end $$;

create function public.set_auto_pay(p_on boolean) returns void
language plpgsql security definer set search_path = public, private as $$
begin
  update public.house_members set auto_pay = p_on where user_id = private.uid();
end $$;

-- ======================================================================== economy
create function public.start_focus(p_session uuid, p_task text, p_planned integer) returns void
language plpgsql security definer set search_path = public, private as $$
declare me uuid := private.uid();
begin
  insert into public.focus_sessions(id, user_id, task, planned_min) values (p_session, me, left(coalesce(p_task, ''), 80), p_planned) on conflict (id) do nothing;
  update public.user_status set focus_state = 'focus', last_seen = greatest(last_seen, now() - interval '1 second') where user_id = me;
end $$;

create function public.cancel_focus(p_session uuid) returns void
language plpgsql security definer set search_path = public, private as $$
begin
  update public.focus_sessions set status = 'cancelled', ended_at = now() where id = p_session and user_id = private.uid() and status = 'running';
  update public.user_status set focus_state = 'idle' where user_id = private.uid();
end $$;

-- the reward is computed here from the planned length, and only after that much server time has passed
create function public.complete_focus(p_session uuid) returns integer
language plpgsql security definer set search_path = public, private as $$
declare me uuid := private.uid(); s public.focus_sessions; cfg jsonb := private.cfg('focus_reward'); reward int := 0; m int;
begin
  select * into s from public.focus_sessions where id = p_session and user_id = me for update;
  if not found then raise exception 'ไม่พบรอบโฟกัส'; end if;
  if s.status = 'completed' then return s.coins; end if;
  if s.status = 'cancelled' then raise exception 'รอบนี้ถูกยกเลิกแล้ว'; end if;
  if now() - s.started_at < make_interval(mins => s.planned_min) - interval '10 seconds' then raise exception 'ยังไม่ครบเวลา'; end if;
  m := s.planned_min;
  if m >= (cfg->>'minMinutes')::int then
    reward := m * (cfg->>'perMinute')::int;
    if m >= (cfg->>'longSessionMinutes')::int then reward := reward + round(reward * (cfg->>'longSessionBonusRate')::numeric); end if;
  end if;
  update public.focus_sessions set status = 'completed', ended_at = now(), coins = reward where id = s.id;
  if reward > 0 then perform private.apply_tx(me, 'focus_reward', reward, s.id::text, 'โฟกัส ' || m || ' นาที'); end if;
  update public.user_status set focus_state = 'break' where user_id = me;
  return reward;
end $$;

create function public.buy_clothing(p_item text) returns void
language plpgsql security definer set search_path = public, private as $$
declare me uuid := private.uid(); c public.catalog_items;
begin
  select * into c from public.catalog_items where id = p_item and kind = 'clothing';
  if not found then raise exception 'ไม่พบสินค้า'; end if;
  if exists (select 1 from public.owned_clothing where user_id = me and item_id = c.id) then return; end if;
  if c.price > 0 then perform private.apply_tx(me, 'purchase', -c.price, 'cloth:' || c.id, c.name); end if;
  insert into public.owned_clothing(user_id, item_id) values (me, c.id) on conflict do nothing;
end $$;

-- buy furniture. p_scope: 'personal' (mine) or 'house' (shared). p_pay_from: 'personal' coins or the household 'fund'.
create function public.purchase_item(p_item text, p_intent text, p_scope text, p_pay_from text) returns uuid
language plpgsql security definer set search_path = public, private as $$
declare me uuid := private.uid(); h uuid := private.house_of(me); c public.catalog_items; lvl int; u uuid; sc text := coalesce(p_scope, 'personal'); pf text := coalesce(p_pay_from, 'personal');
begin
  select uid into u from public.owned_items where intent_id = p_intent;
  if u is not null then return u; end if;                                              -- same click delivered twice
  select * into c from public.catalog_items where id = p_item and kind <> 'clothing';
  if not found then raise exception 'ไม่พบสินค้า'; end if;
  select level into lvl from public.houses where id = h;
  if lvl < c.min_level then raise exception 'ต้องอัปเกรดบ้านเป็น Lv.% ก่อน', c.min_level; end if;
  if sc not in ('personal','house') or pf not in ('personal','fund') then raise exception 'ตัวเลือกไม่ถูกต้อง'; end if;
  if pf = 'fund' then
    if not private.perm(h, me, 'fund') then raise exception 'ไม่มีสิทธิ์ใช้เงินกองกลาง' using errcode = '42501'; end if;
    sc := 'house';                                                                     -- bought with house money = house item
    perform private.apply_fund(h, me, 'purchase', -c.price, p_intent, c.name);
  else
    perform private.apply_tx(me, 'purchase', -c.price, p_intent, c.name, h);
  end if;
  insert into public.owned_items(item_id, owner_id, house_id, scope, price_paid, paid_from, intent_id)
    values (c.id, me, h, sc, c.price, pf, p_intent) returning uid into u;
  insert into public.furniture_history(house_id, user_id, item_uid, item_id, action, detail) values (h, me, u, c.id, 'buy', jsonb_build_object('price', c.price, 'from', pf, 'scope', sc));
  perform private.touch_layout(h);
  return u;
end $$;

create function public.sell_item(p_uid uuid) returns integer
language plpgsql security definer set search_path = public, private as $$
declare me uuid := private.uid(); h uuid := private.house_of(me); it public.owned_items; refund int;
begin
  select * into it from public.owned_items where uid = p_uid for update;
  if not found or (it.house_id is distinct from h and it.owner_id is distinct from me) then raise exception 'ไม่พบของชิ้นนี้'; end if;
  if it.fixture_of is not null then raise exception 'ของติดบ้านขายไม่ได้'; end if;
  if it.scope = 'personal' and it.owner_id is distinct from me then raise exception 'ขายของส่วนตัวของคนอื่นไม่ได้' using errcode = '42501'; end if;
  if it.scope = 'house' and not private.perm(h, me, 'sell') then raise exception 'ไม่มีสิทธิ์ขายของส่วนกลาง' using errcode = '42501'; end if;
  if exists (select 1 from public.placements where uid = p_uid) then raise exception 'เก็บเข้าคลังก่อนขาย'; end if;
  refund := floor(it.price_paid * (private.cfg('sell_ratio'))::text::numeric);
  if it.scope = 'house' then perform private.apply_fund(h, me, 'sale', refund, p_uid::text, 'ขายของส่วนกลาง');
  else perform private.apply_tx(me, 'sale', refund, p_uid::text, 'ขายของ', h); end if;
  insert into public.furniture_history(house_id, user_id, item_uid, item_id, action, detail) values (h, me, p_uid, it.item_id, 'sell', jsonb_build_object('refund', refund));
  delete from public.owned_items where uid = p_uid;
  return refund;
end $$;

create function public.set_item_scope(p_uid uuid, p_scope text) returns void
language plpgsql security definer set search_path = public, private as $$
declare me uuid := private.uid(); it public.owned_items;
begin
  select * into it from public.owned_items where uid = p_uid for update;
  if not found or it.owner_id is distinct from me or it.fixture_of is not null or it.paid_from = 'fund' then raise exception 'เปลี่ยนได้เฉพาะของที่คุณซื้อเอง' using errcode = '42501'; end if;
  if p_scope not in ('personal','house') then raise exception 'ตัวเลือกไม่ถูกต้อง'; end if;
  update public.owned_items set scope = p_scope where uid = p_uid;
  insert into public.furniture_history(house_id, user_id, item_uid, item_id, action, detail) values (it.house_id, me, p_uid, it.item_id, 'scope', jsonb_build_object('scope', p_scope));
end $$;

create function public.deposit_fund(p_amount integer, p_intent text) returns void
language plpgsql security definer set search_path = public, private as $$
declare me uuid := private.uid(); h uuid := private.house_of(me);
begin
  if p_amount is null or p_amount <= 0 or p_amount > 100000 then raise exception 'จำนวนไม่ถูกต้อง'; end if;
  if private.apply_tx(me, 'fund_deposit', -p_amount, p_intent, 'ใส่เงินกองกลาง', h) then
    perform private.apply_fund(h, me, 'deposit', p_amount, p_intent, 'ใส่เงินกองกลาง');
  end if;
end $$;

-- ======================================================================== layout
-- the whole Edit Room session is saved at once; a stale version (someone else saved meanwhile) is refused
create function public.save_layout(p_expected_version bigint, p_changes jsonb) returns bigint
language plpgsql security definer set search_path = public, private as $$
declare me uuid := private.uid(); h uuid := private.house_of(me); v bigint;
begin
  select layout_version into v from public.houses where id = h for update;
  if v <> p_expected_version then raise exception 'layout_conflict: มีคนจัดบ้านไปก่อนหน้า โหลดใหม่แล้วลองอีกครั้ง' using errcode = 'P0001'; end if;
  perform private.apply_layout(h, me, coalesce(p_changes, '[]'), true);
  return private.touch_layout(h);
end $$;

-- upgrade / move: the client proposes positions for the new rooms; anything that doesn't fit goes to storage
create function public.move_house(p_level integer, p_pay_from text, p_layout jsonb) returns jsonb
language plpgsql security definer set search_path = public, private as $$
declare me uuid := private.uid(); h uuid := private.house_of(me); x public.houses; t public.house_templates; cost int; cnt int; stored int; intent text;
begin
  select * into x from public.houses where id = h for update;
  if x.owner_id <> me then raise exception 'เฉพาะเจ้าของบ้านย้าย/อัปเกรดบ้านได้' using errcode = '42501'; end if;
  select * into t from public.house_templates where level = p_level;
  if not found or p_level = x.level then raise exception 'เลือกบ้านไม่ถูกต้อง'; end if;
  select count(*) into cnt from public.house_members where house_id = h;
  if cnt > t.capacity then raise exception 'บ้านนี้อยู่ได้ % คน', t.capacity; end if;
  if exists (select 1 from public.rent_bills where house_id = h and status = 'unpaid' and due_at < now()) then raise exception 'จ่ายค่าเช่าที่ค้างก่อนจึงจะย้ายบ้านได้'; end if;
  cost := case when p_level > x.level then t.upgrade_cost else 0 end;
  intent := 'move:' || h || ':' || x.layout_version;
  if cost > 0 then
    if coalesce(p_pay_from, 'personal') = 'fund' then perform private.apply_fund(h, me, 'upgrade', -cost, intent, 'อัปเกรดเป็น ' || t.name);
    else perform private.apply_tx(me, 'house_upgrade', -cost, intent, 'อัปเกรดเป็น ' || t.name, h); end if;
  end if;
  -- old fixtures stay with the old rooms; everything else is stored, then re-placed from the proposal
  delete from public.placements where house_id = h;
  delete from public.owned_items where house_id = h and fixture_of is not null;
  update public.house_members set bed_uid = null where house_id = h;
  update public.houses set level = p_level where id = h;
  perform private.instantiate(h, null, t.fixtures, 'house', t.template_id);
  stored := private.apply_layout(h, me, (select coalesce(jsonb_agg(e.value), '[]') from jsonb_array_elements(coalesce(p_layout, '[]')) e
              where exists (select 1 from public.owned_items oi where oi.uid = (e.value->>'uid')::uuid and oi.house_id = h and oi.fixture_of is null
                and (oi.scope = 'house' or oi.owner_id = me))), false);
  perform private.auto_bed(h, m.user_id) from public.house_members m where m.house_id = h;
  perform private.touch_layout(h);
  return jsonb_build_object('stored', stored, 'cost', cost);
end $$;

-- ======================================================================== rent
create function public.house_tick() returns void
language plpgsql security definer set search_path = public, private as $$
begin perform private.accrue(private.house_of(private.uid())); end $$;

-- p_from 'fund': members allowed to use the fund may pay any member's share from it
create function public.pay_rent(p_bill uuid, p_for_user uuid, p_from text) returns integer
language plpgsql security definer set search_path = public, private as $$
declare me uuid := private.uid(); h uuid := private.house_of(me); target uuid := coalesce(p_for_user, me);
begin
  if not exists (select 1 from public.rent_bills where id = p_bill and house_id = h) then raise exception 'ไม่พบบิล'; end if;
  if coalesce(p_from, 'personal') = 'fund' then
    if not private.perm(h, me, 'fund') then raise exception 'ไม่มีสิทธิ์ใช้เงินกองกลาง' using errcode = '42501'; end if;
    return private.pay_share(p_bill, target, me, 'fund');
  end if;
  if target <> me then raise exception 'จ่ายด้วยเงินส่วนตัวได้เฉพาะส่วนของตัวเอง' using errcode = '42501'; end if;
  return private.pay_share(p_bill, me, me, 'personal');
end $$;

-- owner sets how the NEXT bill is split; bills already issued never change
create function public.set_rent_split(p_mode text, p_split jsonb) returns void
language plpgsql security definer set search_path = public, private as $$
declare me uuid := private.uid(); h uuid := private.house_of(me); amt int; total numeric := 0; m record; n int := 0;
begin
  if (select owner_id from public.houses where id = h) <> me then raise exception 'เฉพาะเจ้าของบ้านตั้งการแบ่งค่าเช่าได้' using errcode = '42501'; end if;
  if p_mode not in ('equal','percent','fixed') then raise exception 'รูปแบบไม่ถูกต้อง'; end if;
  if p_mode <> 'equal' then
    select t.rent into amt from public.houses x join public.house_templates t on t.level = x.level where x.id = h;
    for m in select user_id from public.house_members where house_id = h loop
      if not (p_split ? m.user_id::text) or (p_split->>m.user_id::text)::numeric < 0 then raise exception 'ต้องกำหนดให้สมาชิกทุกคน'; end if;
      total := total + (p_split->>m.user_id::text)::numeric; n := n + 1;
    end loop;
    if (select count(*) from jsonb_object_keys(p_split)) <> n then raise exception 'มีคนที่ไม่ใช่สมาชิกในรายการ'; end if;
    if p_mode = 'percent' and total <> 100 then raise exception 'เปอร์เซ็นต์รวมต้องเท่ากับ 100 (ตอนนี้ %)', total; end if;
    if p_mode = 'fixed' and total <> amt then raise exception 'ยอดรวมต้องเท่ากับค่าเช่า % เหรียญ (ตอนนี้ %)', amt, total; end if;
  end if;
  update public.houses set rent_mode = p_mode, rent_split = case when p_mode = 'equal' then '{}' else p_split end where id = h;
end $$;

-- ======================================================================== chat
create function public.send_chat(p_body text) returns bigint
language plpgsql security definer set search_path = public, private as $$
declare me uuid := private.uid(); h uuid := private.house_of(me); v_body text; rate jsonb := private.cfg('chat_rate'); w text; v_id bigint;
begin
  v_body := regexp_replace(trim(coalesce(p_body, '')), '\s+', ' ', 'g');
  if v_body = '' then raise exception 'พิมพ์ข้อความก่อนนะ'; end if;
  if char_length(v_body) > (private.cfg('chat_max_len'))::text::int then raise exception 'ข้อความยาวเกินไป'; end if;
  perform pg_advisory_xact_lock(hashtext('chat:' || me::text));
  if (select count(*) from public.chat_messages where user_id = me and created_at > now() - make_interval(secs => (rate->>'window_sec')::int)) >= (rate->>'max')::int then
    raise exception 'ส่งเร็วเกินไป รอสักครู่นะ' using errcode = 'P0001';
  end if;
  for w in select word from public.chat_filter_words loop
    v_body := regexp_replace(v_body, '(?i)' || regexp_replace(w, '([.^$*+?()\[\]{}|\\])', '\\\1', 'g'), repeat('*', char_length(w)), 'g');
  end loop;
  if exists (select 1 from public.chat_messages cm where cm.user_id = me and cm.body = v_body and cm.created_at > now() - make_interval(secs => (private.cfg('chat_repeat_sec'))::text::int)) then
    raise exception 'ข้อความซ้ำ (กันสแปม)';
  end if;
  insert into public.chat_messages(house_id, user_id, body) values (h, me, v_body) returning chat_messages.id into v_id;
  return v_id;
end $$;

-- ======================================================================== one-shot snapshot of the current house
create function public.house_snapshot() returns jsonb
language sql stable security definer set search_path = public, private as $$
  with me as (select private.uid() u), hh as (select h.* from public.houses h where h.id = private.house_of((select u from me)))
  select jsonb_build_object(
    'server_now', now(),
    'me', (select u from me),
    'house', (select to_jsonb(hh) from hh),
    'members', coalesce((select jsonb_agg(jsonb_build_object('user_id', m.user_id, 'role', m.role, 'bed_uid', m.bed_uid, 'auto_pay', m.auto_pay,
        'perms', jsonb_build_object('edit', m.can_edit_shared or m.role = 'owner', 'sell', m.can_sell_shared or m.role = 'owner', 'fund', m.can_use_fund or m.role = 'owner', 'invite', m.can_invite or m.role = 'owner'),
        'joined_at', m.joined_at, 'username', p.username, 'display_name', p.display_name, 'appearance', p.appearance, 'character_id', p.character_id,
        'online', private.is_online(m.user_id), 'last_seen', s.last_seen, 'focus_state', s.focus_state, 'activity', s.activity) order by m.joined_at)
      from public.house_members m join public.profiles p on p.user_id = m.user_id left join public.user_status s on s.user_id = m.user_id
      where m.house_id = (select id from hh)), '[]'),
    'items', coalesce((select jsonb_agg(to_jsonb(oi) - 'intent_id') from public.owned_items oi where oi.house_id = (select id from hh) or (oi.owner_id = (select u from me) and oi.scope = 'personal')), '[]'),
    'placements', coalesce((select jsonb_agg(to_jsonb(p)) from public.placements p where p.house_id = (select id from hh)), '[]'),
    'bills', coalesce((select jsonb_agg(jsonb_build_object('id', b.id, 'amount', b.amount, 'due_at', b.due_at, 'issued_at', b.issued_at, 'status', b.status, 'mode', b.mode,
        'shares', (select coalesce(jsonb_agg(jsonb_build_object('user_id', s.user_id, 'amount', s.amount, 'paid_at', s.paid_at, 'paid_from', s.paid_from)), '[]') from public.rent_shares s where s.bill_id = b.id)) order by b.due_at desc)
      from (select * from public.rent_bills where house_id = (select id from hh) order by due_at desc limit 12) b), '[]'),
    'fund_log', coalesce((select jsonb_agg(to_jsonb(t) order by t.created_at desc) from (select * from public.house_transactions where house_id = (select id from hh) order by created_at desc limit 30) t), '[]'),
    'history', coalesce((select jsonb_agg(to_jsonb(f) order by f.id desc) from (select * from public.furniture_history where house_id = (select id from hh) order by id desc limit 30) f), '[]'),
    'wallet', (select to_jsonb(w) - 'user_id' from public.wallets w where w.user_id = (select u from me)),
    'clothing', coalesce((select jsonb_agg(item_id) from public.owned_clothing where user_id = (select u from me)), '[]'),
    'profile', (select to_jsonb(p) from public.profiles p where p.user_id = (select u from me)),
    'template', (select jsonb_build_object('level', t.level, 'rent', t.rent, 'capacity', t.capacity) from public.house_templates t where t.level = (select level from hh))
  )
$$;

create function public.my_transactions(p_limit integer default 50) returns setof public.transactions
language sql stable security definer set search_path = public, private as $$
  select * from public.transactions where user_id = private.uid() order by created_at desc limit least(coalesce(p_limit, 50), 200)
$$;

-- ======================================================================== grants: only signed-in players can call RPCs
revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated;
grant execute on function public.username_available(text) to anon;
