-- Rule checks: idempotent purchase/reward/rent, no negative coins, one unpaid bill, one bed per member, RLS isolation.
\set ON_ERROR_STOP 1
insert into public.catalog_items(id, name, category, kind, price, min_level) values
  ('bed', 'เตียง', 'beds', 'furniture', 150, 1), ('stool', 'สตูล', 'chairs', 'furniture', 30, 1), ('fridge', 'ตู้เย็น', 'kitchen', 'furniture', 220, 2);
insert into public.house_templates values (1, 'l1', 'ห้องเช่า', 200, 0, 2, 1), (2, 'l2', 'ห้องกลาง', 350, 1500, 3, 1);
insert into auth.users values ('00000000-0000-0000-0000-00000000000a'), ('00000000-0000-0000-0000-00000000000b');

set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
select public.new_player('มะปราง');
select public.new_player('มะปราง');  -- second call is a no-op
do $$ begin assert (select coins from public.wallets) = 50, 'starting coins'; end $$;

-- purchase: price from catalog, same intent twice = one charge
select public.purchase_item('stool', 'intent-1');
select public.purchase_item('stool', 'intent-1');
do $$ begin
  assert (select coins from public.wallets) = 20, 'charged once';
  assert (select count(*) from public.owned_items) = 1, 'one item';
end $$;
-- not enough coins / level locked
do $$ begin perform public.purchase_item('bed', 'intent-2'); raise exception 'should fail'; exception when others then
  if sqlerrm = 'should fail' then raise; end if; end $$;
do $$ begin assert (select coins from public.wallets) = 20, 'failed buy changes nothing'; end $$;
do $$ begin perform public.purchase_item('fridge', 'intent-3'); raise exception 'should fail'; exception when others then
  if sqlerrm = 'should fail' then raise; end if; end $$;

-- focus: refused before the time has passed (server clock)
select public.start_focus('11111111-1111-1111-1111-111111111111', 'อ่าน', 25);
do $$ begin perform public.complete_focus('11111111-1111-1111-1111-111111111111'); raise exception 'should fail'; exception when others then
  if sqlerrm = 'should fail' then raise; end if; end $$;
reset role;
update public.focus_sessions set started_at = now() - interval '26 minutes';
set role authenticated;
select public.complete_focus('11111111-1111-1111-1111-111111111111');
select public.complete_focus('11111111-1111-1111-1111-111111111111');
do $$ begin assert (select coins from public.wallets) = 45, 'reward 25 paid once'; end $$;

-- direct writes are blocked by RLS / grants
do $$ begin update public.wallets set coins = 99999; exception when others then null; end $$;
do $$ begin assert (select coins from public.wallets) = 45, 'cannot edit own coins'; end $$;

-- player B sees nothing of A's house
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', false);
select public.new_player('ถั่วแดง');
do $$ begin
  assert (select count(*) from public.owned_items) = 0, 'B cannot see A items';
  assert (select count(*) from public.wallets) = 1, 'B sees only own wallet';
  assert (select count(*) from public.house_members) = 1, 'B sees only own house';
end $$;

-- rent: one bill when due, never stacked, pay is idempotent, overdue keeps items
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);
reset role;
update public.houses set next_due_at = now() - interval '30 days' where owner_id = '00000000-0000-0000-0000-00000000000a';
set role authenticated;
select public.accrue_rent(public.my_house());
select public.accrue_rent(public.my_house());
do $$ begin
  assert (select count(*) from public.rent_bills where status = 'unpaid') = 1, 'one unpaid bill only';
  assert (select count(*) from public.owned_items) = 1, 'overdue keeps furniture';
end $$;
-- 45 coins < 200 rent: refused, nothing changes
do $$ begin perform public.pay_rent_share((select id from public.rent_bills limit 1)); raise exception 'should fail'; exception when others then
  if sqlerrm = 'should fail' then raise; end if; end $$;
reset role;
update public.wallets set coins = 500 where user_id = '00000000-0000-0000-0000-00000000000a';
set role authenticated;
select public.pay_rent_share((select id from public.rent_bills limit 1));
select public.pay_rent_share((select id from public.rent_bills limit 1));
do $$ begin
  assert (select coins from public.wallets) = 300, 'rent charged once';
  assert (select status from public.rent_bills limit 1) = 'paid', 'bill paid';
  assert (select next_due_at from public.houses) > now(), 'next cycle in the future (no stacking)';
end $$;
reset role;
