-- =============================================================================
-- Zenqonix Bots — migration_002_dec2026.sql (rev 1)
-- THE TWO RULE CHANGES OF DEC 2026, applied to EXISTING databases:
--
--   A. REFERRAL COMMISSION IS DEPOSIT-TRIGGERED.
--      Old rule: L1/L2 paid the instant the referee ACTIVATED a product
--      (qm_create_investment). New rule: L1/L2 of the deposited amount pay
--      the moment the referee's deposit SETTLSES (qm_deposit_credited_core).
--      Activation no longer pays. The 10%/0.5% rates keep living in
--      platform_settings (referral_rate_l1 / referral_rate_l2).
--      => referral_commissions gains deposit_id; investment_id becomes
--         nullable (legacy rows keep their provenance); one payout per
--         (entity, beneficiary, level) enforced by unique keys.
--
--   B. BRAND SPELLING IS "ZENQONIX", EVERYWHERE.
--      Ledger copy and function bodies that shipped as "Zeqonix Bots" are
--      corrected (cosmetic UPDATEs below + new function bodies).
--
-- Also carries forward, pinned so a stale database self-heals (mirrors
-- migration_001 which was skipped on some deployments):
--   earnings_mature_at = 21:00, registration_bonus = 0, deposit_bonus = 500,
--   min_deposit = 5000, min_withdrawal = 5000,
--   deposits.reference = 'DEP-<uuid>' (MUST equal the ref sent to Shashura).
--
-- IDEMPOTENT: every statement is safe to re-run. Apply in the Supabase SQL
-- editor AFTER schema.sql/rpc.sql/admin.sql exist on the database. Then run
-- cron.sql (hourly pg_cron tick) if it has never been applied.
-- =============================================================================

begin;

-- ---------------------------------------------------------------------------
-- 1) Money-rule authority — pin the live values (seeds use on conflict do
--    nothing, so drifted databases never self-corrected without this).
-- ---------------------------------------------------------------------------
insert into public.platform_settings (key, value, updated_at) values
  ('earnings_mature_at', '21:00', now()),
  ('registration_bonus', '0', now()),
  ('deposit_bonus', '500', now()),
  ('min_deposit', '5000', now()),
  ('min_withdrawal', '5000', now()),
  ('referral_rate_l1', '10', now()),
  ('referral_rate_l2', '0.5', now())
on conflict (key) do update
  set value = excluded.value, updated_at = now();

-- ---------------------------------------------------------------------------
-- 2) referral_commissions — deposit-triggered payouts need a deposit anchor.
-- ---------------------------------------------------------------------------
alter table public.referral_commissions add column if not exists
  deposit_id uuid references public.deposits (id) on delete cascade;

alter table public.referral_commissions alter column investment_id drop not null;

-- Drop whatever unique constraints exist (names differ across install eras),
-- then re-add the canonical named ones.
do $$
declare c record;
begin
  for c in
    select con.conname
      from pg_constraint con
      join pg_class cls on cls.oid = con.conrelid
     where cls.relname = 'referral_commissions'
       and con.connamespace = 'public'::regnamespace
       and con.contype = 'u'
  loop
    execute format('alter table public.referral_commissions drop constraint %I', c.conname);
  end loop;
end $$;

alter table public.referral_commissions
  add constraint referral_commissions_investment_uniq unique (investment_id, beneficiary, level),
  add constraint referral_commissions_deposit_uniq unique (deposit_id, beneficiary, level);

alter table public.referral_commissions drop constraint if exists referral_commissions_entity_check;
alter table public.referral_commissions
  add constraint referral_commissions_entity_check
  check ((investment_id is not null) <> (deposit_id is not null));

create index if not exists referral_deposit_idx on public.referral_commissions (deposit_id);

-- ---------------------------------------------------------------------------
-- 3) Brand sweep inside stored data (ledger detail strings).
-- ---------------------------------------------------------------------------
update public.transactions
   set detail = replace(detail, 'Welcome to Zeqonix Bots', 'Welcome to Zenqonix Bots')
 where detail like '%Zeqonix%';

-- ---------------------------------------------------------------------------
-- 4) The engine — canonical bodies (identical to supabase/rpc.sql).
--    qm_ledger first: everything below funnels through it.
-- ---------------------------------------------------------------------------
create or replace function public.qm_ledger(
  p_user_id uuid, p_type text, p_direction text, p_wallet text,
  p_amount numeric, p_label text, p_detail text, p_reference text, p_meta jsonb default '{}'
) returns uuid language plpgsql security definer set search_path = public as $$
  declare v_id uuid;
begin
  insert into transactions (user_id, type, direction, wallet, amount, status, label, detail, reference, meta)
  values (p_user_id, p_type, p_direction, p_wallet, p_amount, 'completed', p_label, p_detail, p_reference, coalesce(p_meta,'{}'::jsonb))
  returning id into v_id;

  update profiles
     set recharge_balance = recharge_balance + case when p_wallet='recharge' and p_direction='in'  then p_amount
                                                    when p_wallet='recharge' and p_direction='out' then -p_amount else 0 end,
         available_balance = available_balance + case when p_wallet='available' and p_direction='in'  then p_amount
                                                      when p_wallet='available' and p_direction='out' then -p_amount else 0 end,
         updated_at = now()
   where user_id = p_user_id;

  return v_id;
end;
$$;
revoke all on function public.qm_ledger(uuid,text,text,text,numeric,text,text,text,jsonb) from public, anon, authenticated;

-- 4a) Registration trigger — Zenqonix copy + settings-driven bonus.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
  declare
    v_code text;
    v_ref_uuid uuid;
    v_bonus numeric;
    v_name text;
    v_username text;
    v_invite text;
  begin
    v_name := coalesce(new.raw_user_meta_data->>'name', 'Member');
    v_username := nullif(new.raw_user_meta_data->>'username','');
    v_invite := nullif(new.raw_user_meta_data->>'referral_code','');

    if v_username is not null and exists (select 1 from profiles where lower(username)=lower(v_username)) then
      raise exception 'USERNAME_TAKEN: That username is taken.';
    end if;

    v_code := public.qm_gen_code();

    if v_invite is not null then
      select user_id into v_ref_uuid from profiles where referral_code = v_invite;
      if v_ref_uuid is null then raise exception 'INVALID_CODE: That invite code is not valid.'; end if;
    end if;

    insert into profiles (user_id, name, username, referral_code, referred_by)
    values (new.id, v_name, v_username, v_code, v_ref_uuid);

    v_bonus := public.qm_setting_number('registration_bonus', 0);
    if v_bonus > 0 then
      perform public.qm_ledger(new.id, 'registration_bonus', 'in', 'available', v_bonus,
        'Registration bonus', 'Welcome to Zenqonix Bots', 'REG-'||new.id::text);
      update profiles set total_earned = total_earned + v_bonus where user_id = new.id;
    end if;

    return new;
  end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 4b) THE commission funnel — deposit-triggered, idempotent.
create or replace function public.qm_pay_referrals(
  p_member uuid, p_base numeric, p_source text,
  p_investment uuid default null, p_deposit uuid default null
)
returns integer language plpgsql security definer set search_path = public as $$
  declare
    v_name text; v_ref1 uuid; v_ref2 uuid;
    v_rate1 numeric; v_rate2 numeric;
    v_pct1 text; v_pct2 text;
    v_amt1 numeric; v_amt2 numeric;
    v_entity uuid := coalesce(p_deposit, p_investment);
    v_paid integer := 0;
  begin
    if p_base is null or p_base <= 0 or v_entity is null then return 0; end if;
    select name, referred_by into v_name, v_ref1 from profiles where user_id = p_member;
    if v_ref1 is null then return 0; end if;

    v_rate1 := public.qm_setting_number('referral_rate_l1', 10) / 100.0;
    v_rate2 := public.qm_setting_number('referral_rate_l2', 0.5) / 100.0;
    v_pct1 := trim(trailing '.' from trim(trailing '0' from (v_rate1 * 100)::text));
    v_pct2 := trim(trailing '.' from trim(trailing '0' from (v_rate2 * 100)::text));

    -- level 1
    v_amt1 := round(p_base * v_rate1, 2);
    if v_amt1 > 0 then
      insert into referral_commissions (investment_id, deposit_id, user_id, beneficiary, level, rate, amount)
      values (p_investment, p_deposit, p_member, v_ref1, 1, v_rate1, v_amt1)
      on conflict do nothing;
      if found then  -- found=false means the (entity,beneficiary,level) row already existed
        perform public.qm_ledger(v_ref1, 'referral', 'in', 'available', v_amt1,
          'Team commission',
          'Level 1 ('||v_pct1||'%) — '||coalesce(v_name,'member')||' '||p_source,
          'REFD-'||v_entity::text||'-1');
        update profiles set referral_earned = referral_earned + v_amt1 where user_id = v_ref1;
        v_paid := v_paid + 1;
      end if;
    end if;

    -- level 2
    select referred_by into v_ref2 from profiles where user_id = v_ref1;
    if v_ref2 is not null then
      v_amt2 := round(p_base * v_rate2, 2);
      if v_amt2 > 0 then
        insert into referral_commissions (investment_id, deposit_id, user_id, beneficiary, level, rate, amount)
        values (p_investment, p_deposit, p_member, v_ref2, 2, v_rate2, v_amt2)
        on conflict do nothing;
        if found then
          perform public.qm_ledger(v_ref2, 'referral', 'in', 'available', v_amt2,
            'Team commission',
            'Level 2 ('||v_pct2||'%) — '||coalesce(v_name,'member')||' '||p_source,
            'REFD-'||v_entity::text||'-2');
          update profiles set referral_earned = referral_earned + v_amt2 where user_id = v_ref2;
          v_paid := v_paid + 1;
        end if;
      end if;
    end if;

    return v_paid;
  end;
$$;
revoke all on function public.qm_pay_referrals(uuid,numeric,text,uuid,uuid) from public, anon, authenticated;

-- 4c) Activation — no longer pays commission (rule A).
create or replace function public.qm_create_investment(p_slug text)
returns uuid language plpgsql security definer set search_path = public as $$
  declare
    v_uid uuid := auth.uid();
    v_profile profiles%rowtype;
    v_plan plans%rowtype;
    v_inv_id uuid;
    v_frozen boolean;
  begin
    if v_uid is null then raise exception 'FORBIDDEN: Not signed in.'; end if;
    v_frozen := public.qm_setting_bool('platform_frozen', false);
    if v_frozen then raise exception 'PLATFORM_FROZEN: Money movement is paused while we close the books.'; end if;

    select * into v_profile from profiles where user_id = v_uid for update;
    if not found then raise exception 'NOT_FOUND: Profile missing.'; end if;
    if v_profile.is_banned then raise exception 'ACCOUNT_BANNED: This account is restricted.'; end if;

    select * into v_plan from plans where slug = p_slug and is_active;
    if not found then raise exception 'INVALID_PLAN: That product is no longer available.'; end if;

    if v_profile.recharge_balance < v_plan.amount then
      raise exception 'INSUFFICIENT_RECHARGE: Deposit to your recharge wallet to activate this product.';
    end if;

    insert into investments (user_id, plan_slug, plan_name, amount, daily_return, duration_days, total_return, ends_at)
    values (v_uid, v_plan.slug, v_plan.name, v_plan.amount, v_plan.daily_return, v_plan.duration_days,
            v_plan.daily_return * v_plan.duration_days,
            public.qm_maturity_at(now(), v_plan.duration_days))
    returning id into v_inv_id;

    perform public.qm_ledger(v_uid, 'investment', 'out', 'recharge', v_plan.amount,
      'Product activated', v_plan.name, 'INV-'||v_inv_id::text,
      jsonb_build_object('investment_id', v_inv_id, 'plan', v_plan.slug));
    update profiles set total_invested = total_invested + v_plan.amount where user_id = v_uid;

    return v_inv_id;
  end;
$$;
grant execute on function public.qm_create_investment(text) to authenticated;

-- 4d) Deposit open — reference MUST equal the ref sent to Shashura.
create or replace function public.qm_open_deposit(p_amount numeric, p_phone text, p_network text)
returns uuid language plpgsql security definer set search_path = public as $$
  declare v_uid uuid := auth.uid(); v_id uuid; v_min numeric; v_max numeric;
begin
  if v_uid is null then raise exception 'FORBIDDEN: Not signed in.'; end if;
  if public.qm_setting_bool('platform_frozen', false) then
    raise exception 'PLATFORM_FROZEN: Money movement is paused while we close the books.';
  end if;
  if exists (select 1 from profiles where user_id = v_uid and is_banned) then
    raise exception 'ACCOUNT_BANNED: This account is restricted.';
  end if;

  v_min := public.qm_setting_number('min_deposit', 5000);
  v_max := public.qm_setting_number('max_deposit', 10000000);
  if p_amount is null or p_amount <= 0 then raise exception 'INVALID_AMOUNT: Enter a valid amount.'; end if;
  if p_amount < v_min then raise exception 'MIN_DEPOSIT: Minimum deposit is %', v_min; end if;
  if p_amount > v_max then raise exception 'MAX_DEPOSIT: Maximum deposit is %', v_max; end if;
  if p_phone is null or length(trim(p_phone)) < 9 then raise exception 'INVALID_AMOUNT: Enter a valid mobile money number.'; end if;

  insert into deposits (user_id, amount, phone, network, status)
  values (v_uid, p_amount, trim(p_phone), coalesce(nullif(p_network,''),'mtn'), 'pending')
  returning id into v_id;

  update deposits set reference = 'DEP-'||v_id::text where id = v_id;
  return v_id;
end;
$$;
grant execute on function public.qm_open_deposit(numeric,text,text) to authenticated;

-- 4e) Settlement core — deposit lands, bonus credits, TEAM EARNS (rule A).
create or replace function public.qm_deposit_credited_core(p_deposit_id uuid)
returns integer language plpgsql security definer set search_path = public as $$
  declare v_dep deposits%rowtype; v_uid uuid; v_bonus numeric;
begin
  select * into v_dep from deposits where id = p_deposit_id for update;
  if not found then raise exception 'NOT_FOUND: Deposit not found.'; end if;
  if v_dep.status = 'completed' then return 0; end if;  -- idempotent

  v_uid := v_dep.user_id;
  update profiles set deposited_total = deposited_total + v_dep.amount where user_id = v_uid;
  perform public.qm_ledger(v_uid, 'deposit', 'in', 'recharge', v_dep.amount,
    'Deposit', 'Mobile money '||v_dep.network, 'DEPC-'||v_dep.id::text,
    jsonb_build_object('net_amount', v_dep.net_amount, 'charge', v_dep.charge));

  v_bonus := public.qm_setting_number('deposit_bonus', 500);
  if v_bonus > 0 then
    perform public.qm_ledger(v_uid, 'deposit_bonus', 'in', 'available', v_bonus,
      'Deposit bonus', 'Bonus on your '||v_dep.network||' top-up', 'DEPB-'||v_dep.id::text);
    update profiles set total_earned = total_earned + v_bonus where user_id = v_uid;
  end if;

  -- referral commission on the settled deposit (rule A).
  perform public.qm_pay_referrals(v_uid, v_dep.amount, 'deposit', null, v_dep.id);

  update deposits set status='completed', settled_at=now(), gateway_state='credited' where id = p_deposit_id;
  return 1;
end;
$$;
revoke all on function public.qm_deposit_credited_core(uuid) from public, anon, authenticated;
grant execute on function public.qm_deposit_credited_core(uuid) to service_role;

-- 4f) Dashboard — team status now tracks SETTLED DEPOSITS (rule A), not
--     activations: a member is "active" for commission once they fund up.
create or replace function public.qm_dashboard()
returns jsonb language plpgsql security definer set search_path = public as $$
  declare
    v_uid uuid := auth.uid();
    v_profile profiles%rowtype;
    v_on_hold numeric;
    v_daily numeric;
    v_active integer;
    v_team_members integer;
    v_team_volume numeric;
    v_invested integer;
    v_checkin_claimed boolean;
    v_streak integer;
    v_day date;
  begin
    if v_uid is null then return '{}'::jsonb; end if;
    select * into v_profile from profiles where user_id = v_uid;
    if v_profile.user_id is null then return '{}'::jsonb; end if;

    select coalesce(sum(amount),0) into v_on_hold from withdrawals
      where user_id = v_uid and status in ('pending','processing');

    select coalesce(sum(daily_return),0), count(*) into v_daily, v_active
      from investments where user_id = v_uid and status = 'active';

    select count(*) into v_invested from investments where user_id = v_uid;

    select count(*) into v_team_members from profiles where referred_by = v_uid;
    select coalesce(sum(amount),0) into v_team_volume from investments i
      join profiles p on p.user_id = i.user_id where p.referred_by = v_uid;

    v_day := public.qm_clock()::date;
    select exists(select 1 from checkins where user_id = v_uid and platform_day = v_day) into v_checkin_claimed;
    select count(*) into v_streak from checkins where user_id = v_uid;

    return jsonb_build_object(
      'profile', jsonb_build_object(
        'user_id', v_profile.user_id,
        'name', v_profile.name,
        'username', v_profile.username,
        'referral_code', v_profile.referral_code,
        'created_at', v_profile.created_at,
        'recharge_balance', v_profile.recharge_balance,
        'available_balance', v_profile.available_balance,
        'on_hold', v_on_hold,
        'total_invested', v_profile.total_invested,
        'total_earned', v_profile.total_earned,
        'referral_earned', v_profile.referral_earned,
        'deposited_total', v_profile.deposited_total,
        'withdrawn_total', v_profile.withdrawn_total,
        'active_cycles', v_active,
        'daily_return', v_daily,
        'team_members', v_team_members,
        'team_volume', v_team_volume,
        'can_withdraw', (v_invested > 0)
      ),
      'investments', (select coalesce(jsonb_agg(jsonb_build_object(
          'id', id, 'plan_slug', plan_slug, 'plan_name', plan_name, 'amount', amount,
          'daily_return', daily_return, 'duration_days', duration_days, 'total_return', total_return,
          'days_paid', days_paid, 'last_paid_at', last_paid_at, 'status', status,
          'started_at', started_at, 'ends_at', ends_at, 'created_at', created_at) order by created_at desc), '[]'::jsonb)
        from investments where user_id = v_uid),
      'transactions', (select coalesce(jsonb_agg(jsonb_build_object(
          'id', id, 'type', type, 'direction', direction, 'amount', amount, 'status', status,
          'label', label, 'detail', detail, 'reference', reference, 'created_at', created_at) order by created_at desc), '[]'::jsonb)
        from (select * from transactions where user_id = v_uid order by created_at desc limit 50) t),
      'deposits', (select coalesce(jsonb_agg(jsonb_build_object(
          'id', id, 'amount', amount, 'phone', phone, 'network', network, 'status', status,
          'reference', reference, 'created_at', created_at, 'settled_at', settled_at) order by created_at desc), '[]'::jsonb)
        from (select * from deposits where user_id = v_uid order by created_at desc limit 30) d),
      'withdrawals', (select coalesce(jsonb_agg(jsonb_build_object(
          'id', id, 'amount', amount, 'fee', fee, 'net_amount', net_amount, 'phone', phone,
          'status', status, 'created_at', created_at, 'settled_at', settled_at) order by created_at desc), '[]'::jsonb)
        from (select * from withdrawals where user_id = v_uid order by created_at desc limit 30) w),
      'team', (select coalesce(jsonb_agg(jsonb_build_object(
          'user_id', p.user_id, 'name', p.name, 'referral_code', p.referral_code,
          'level', lvl, 'joined_at', p.created_at, 'invested_amount', inv,
          'commission', com, 'status', case when dep > 0 then 'active' else 'awaiting' end) order by p.created_at desc), '[]'::jsonb)
        from (
          select p1.user_id, p1.name, p1.referral_code, p1.created_at, 1::smallint as lvl,
                 coalesce((select sum(amount) from investments i where i.user_id = p1.user_id),0) as inv,
                 coalesce((select sum(amount) from deposits d where d.user_id = p1.user_id and d.status = 'completed'),0) as dep,
                 coalesce((select sum(amount) from referral_commissions c where c.beneficiary = v_uid and c.user_id = p1.user_id and c.level = 1),0) as com
            from profiles p1 where p1.referred_by = v_uid
          union all
          select p2.user_id, p2.name, p2.referral_code, p2.created_at, 2::smallint as lvl,
                 coalesce((select sum(amount) from investments i where i.user_id = p2.user_id),0) as inv,
                 coalesce((select sum(amount) from deposits d where d.user_id = p2.user_id and d.status = 'completed'),0) as dep,
                 coalesce((select sum(amount) from referral_commissions c where c.beneficiary = v_uid and c.user_id = p2.user_id and c.level = 2),0) as com
            from profiles p2
            join profiles m on m.user_id = p2.referred_by
            where m.referred_by = v_uid
        ) p),
      'rules', public.qm_rules(),
      'checkin', jsonb_build_object(
        'claimed_today', v_checkin_claimed,
        'streak', v_streak,
        'bonus', public.qm_setting_number('checkin_bonus', 0))
    );
  end;
$$;
grant execute on function public.qm_dashboard() to authenticated;

-- ---------------------------------------------------------------------------
-- 5) Backfill profiles for orphaned auth users (heals referral attribution;
--    a deposit by an orphan could never pay a commission without this).
-- ---------------------------------------------------------------------------
insert into public.profiles (user_id, name, username, referral_code, referred_by)
select
  u.id,
  coalesce(nullif(u.raw_user_meta_data->>'name',''), 'Member'),
  nullif(u.raw_user_meta_data->>'username',''),
  'ZQ' || substr(upper(replace(u.id::text,'-','')), 1, 6),
  (select p.user_id from public.profiles p
    where p.referral_code = nullif(u.raw_user_meta_data->>'referral_code',''))
from auth.users u
left join public.profiles p on p.user_id = u.id
where p.user_id is null
on conflict do nothing;

-- Legacy hygiene: any activation-triggered commission rows from the OLD rule
-- stay valid (investment_id set, deposit_id null). Nothing is reversed here —
-- the old rule never reached production settlement, so referral_commissions
-- is expected to be empty. If a future audit finds legacy rows to unwind,
-- delete the REF-<inv>-<level> ledger rows and debit referral_earned /
-- available_balance exactly like migration_001 section 4 does for REG rows.

commit;

-- ---------------------------------------------------------------------------
-- Verify (run after commit):
--   select key, value from platform_settings
--     where key in ('earnings_mature_at','registration_bonus','deposit_bonus',
--                   'referral_rate_l1','referral_rate_l2');
--   select column_name, is_nullable from information_schema.columns
--    where table_name='referral_commissions' and column_name in ('investment_id','deposit_id');
--   select conname from pg_constraint where conrelid = 'public.referral_commissions'::regclass;
--   select count(*) from transactions where detail like '%Zeqonix%';  -- 0
--
-- Smoke test (as an admin via the desk): create a deposit, Confirm it, then:
--   select * from referral_commissions where deposit_id is not null;
--   select * from transactions where type='referral' order by created_at desc limit 5;
-- ---------------------------------------------------------------------------
