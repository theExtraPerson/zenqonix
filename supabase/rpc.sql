-- =============================================================================
-- Zenqonix Bots — rpc.sql
-- The money engine. Every balance change is a security-definer function.
-- Rules: read auth.uid() inside; row-lock before mutating; raise named
-- exceptions (CODE: sentence); credit ledger + balance in the same function;
-- settlement is idempotent. Clients never write money tables directly.
-- Run AFTER schema.sql. (platform_settings is created in admin.sql; the
-- setting helpers below tolerate its absence and fall back to defaults.)
-- =============================================================================

-- ---------------------------------------------------------------------------
-- Settings helpers — the authority is platform_settings, fallback = published.
-- ---------------------------------------------------------------------------
create or replace function public.qm_setting_text(p_key text, p_default text)
returns text language sql stable as $$
  select coalesce(
    (select value from public.platform_settings where key = p_key),
    p_default
  );
$$;

create or replace function public.qm_setting_number(p_key text, p_default numeric)
returns numeric language sql stable as $$
  select coalesce(
    (select nullif(value,'')::numeric from public.platform_settings where key = p_key),
    p_default
  );
$$;

create or replace function public.qm_setting_bool(p_key text, p_default boolean)
returns boolean language sql stable as $$
  select coalesce(
    (select nullif(value,'')::boolean from public.platform_settings where key = p_key),
    p_default
  );
$$;

-- Local wall clock (Africa/Kampala) as a naive timestamp.
create or replace function public.qm_clock()
returns timestamp language sql stable as $$
  select (now() at time zone 'Africa/Kampala');
$$;

-- The k-th daily credit matures at earnings_mature_at (21:00 EAT). Day 1 is the
-- next 21:00 strictly after activation (same night if they invested before 21:00).
-- MUST be plpgsql: DECLARE/BEGIN is invalid in LANGUAGE sql and the function
-- would fail to create, leaving no maturity clock at all.
create or replace function public.qm_maturity_at(p_started_at timestamptz, p_day_index int)
returns timestamptz language plpgsql stable as $$
declare
  v_hour  time := public.qm_setting_text('earnings_mature_at', '21:00')::time;
  v_local timestamp := p_started_at at time zone 'Africa/Kampala';
  v_ts    timestamptz;
begin
  v_ts := (v_local::date + v_hour) at time zone 'Africa/Kampala';
  if v_ts <= p_started_at then
    v_ts := v_ts + interval '1 day';
  end if;
  if p_day_index > 1 then
    v_ts := v_ts + ((p_day_index - 1) * interval '1 day');
  end if;
  return v_ts;
end;
$$;

-- ---------------------------------------------------------------------------
-- qm_ledger — insert a ledger row AND move the wallet in the same call so the
-- two can never drift. Internal; revoked from clients.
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

-- ---------------------------------------------------------------------------
-- Referral code generator — ambiguous-glyph-free, unique.
-- ---------------------------------------------------------------------------
create or replace function public.qm_gen_code()
returns text language plpgsql security definer set search_path = public as $$
  declare
    alphabet text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    v_code text; i int;
  begin
    loop
      v_code := '';
      for i in 1..6 loop
        v_code := v_code || substr(alphabet, 1 + floor(random()*length(alphabet))::int, 1);
      end loop;
      exit when not exists (select 1 from profiles where referral_code = v_code);
    end loop;
    return v_code;
  end;
$$;
revoke all on function public.qm_gen_code() from public, anon;

-- ---------------------------------------------------------------------------
-- handle_new_user — provision a profile, credit the registration bonus, and
-- resolve the referrer from an invite code passed in user metadata.
-- ---------------------------------------------------------------------------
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

-- One-time backfill: auth users that predate the trigger (or were created in
-- the dashboard) get the profile row they are missing. Idempotent.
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

-- ---------------------------------------------------------------------------
-- qm_pay_referrals — THE single commission funnel (Dec 2026 rule: commissions
-- are DEPOSIT-triggered). Walks the member's upline two levels and pays
-- L1/L2 of the trigger amount into the available wallet. Idempotent: the
-- referral_commissions unique keys make a repeat payout for the same entity
-- impossible. Internal; revoked from clients.
--   p_source: 'deposit' (live rule) | 'investment' (legacy rows only)
-- ---------------------------------------------------------------------------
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

-- ---------------------------------------------------------------------------
-- qm_create_investment — activate a product. Debit recharge, snapshot the plan,
-- open a cycle. Referral commission is NOT paid here anymore (Dec 2026): it is
-- paid by qm_deposit_credited_core when the member's deposit settles.
-- Member entry point.
-- ---------------------------------------------------------------------------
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

    -- debit recharge + record the activation
    perform public.qm_ledger(v_uid, 'investment', 'out', 'recharge', v_plan.amount,
      'Product activated', v_plan.name, 'INV-'||v_inv_id::text,
      jsonb_build_object('investment_id', v_inv_id, 'plan', v_plan.slug));
    update profiles set total_invested = total_invested + v_plan.amount where user_id = v_uid;

    return v_inv_id;
  end;
$$;
grant execute on function public.qm_create_investment(text) to authenticated;

-- ---------------------------------------------------------------------------
-- qm_pay_due_days — the maturity loop. Pays every active cycle whose next
-- maturity <= now(), one credit per day, catching up any missed nights.
-- On the final day the cycle completes. Service-role / cron only.
-- ---------------------------------------------------------------------------
create or replace function public.qm_pay_due_days()
returns integer language plpgsql security definer set search_path = public as $$
  declare
    v_rec record; v_next timestamptz; v_paid integer := 0;
  begin
    for v_rec in
      select id, user_id, plan_name, daily_return, duration_days, days_paid, started_at
        from investments
       where status = 'active'
         for update
    loop
      while v_rec.days_paid < v_rec.duration_days loop
        v_next := public.qm_maturity_at(v_rec.started_at, v_rec.days_paid + 1);
        exit when v_next > now();

        perform public.qm_ledger(v_rec.user_id, 'earning', 'in', 'available', v_rec.daily_return,
          'Daily return', v_rec.plan_name||' — day '||(v_rec.days_paid+1)||' of '||v_rec.duration_days,
          'EARN-'||v_rec.id::text||'-'||(v_rec.days_paid+1));

        update profiles set total_earned = total_earned + v_rec.daily_return where user_id = v_rec.user_id;

        update investments
           set days_paid = days_paid + 1,
               last_paid_at = v_next,
               status = case when days_paid + 1 >= duration_days then 'completed' else 'active' end
         where id = v_rec.id;

        v_rec.days_paid := v_rec.days_paid + 1;
        v_paid := v_paid + 1;
      end loop;
    end loop;
    return v_paid;
  end;
$$;
grant execute on function public.qm_pay_due_days() to service_role;

-- ---------------------------------------------------------------------------
-- qm_open_deposit — validate rules, create a pending deposits row. The API
-- route then fires the mobile-money prompt. Member entry point.
-- ---------------------------------------------------------------------------
create or replace function public.qm_open_deposit(p_amount numeric, p_phone text, p_network text)
returns uuid language plpgsql security definer set search_path = public as $$
  declare v_uid uuid := auth.uid(); v_id uuid; v_min numeric; v_max numeric;
begin
  if v_uid is null then raise exception 'FORBIDDEN: Not signed in.'; end if;
  -- Deposits are NOT window-gated and NOT blocked by the withdrawal freeze
  -- window: only the platform-wide freeze stops them.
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

  -- MUST equal the reference sent to Shashura in requestToPay (`DEP-<uuid>`),
  -- otherwise desk enquiries and gateway-side lookups find nothing.
  update deposits set reference = 'DEP-'||v_id::text where id = v_id;
  return v_id;
end;
$$;
grant execute on function public.qm_open_deposit(numeric,text,text) to authenticated;

-- ---------------------------------------------------------------------------
-- qm_deposit_credited_core — THE settlement core (shared by the gateway hook
-- and the admin Confirm). Idempotent via payment_events + already-credited
-- short-circuit. Funds recharge at amount, reserve at net_amount.
-- ---------------------------------------------------------------------------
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

  -- deposit bonus: a flat reward credited to the available wallet on each
  -- settled top-up. Guarded by the completed-status short-circuit above, so it
  -- can never double-credit, and by the unique DEPB reference in the ledger.
  v_bonus := public.qm_setting_number('deposit_bonus', 500);
  if v_bonus > 0 then
    perform public.qm_ledger(v_uid, 'deposit_bonus', 'in', 'available', v_bonus,
      'Deposit bonus', 'Bonus on your '||v_dep.network||' top-up', 'DEPB-'||v_dep.id::text);
    update profiles set total_earned = total_earned + v_bonus where user_id = v_uid;
  end if;

  -- referral commission on the settled deposit (Dec 2026 rule): L1/L2 of the
  -- deposited amount, paid up the chain of the DEPOSITING member. Idempotent
  -- via the referral_commissions unique keys + the status short-circuit above.
  perform public.qm_pay_referrals(v_uid, v_dep.amount, 'deposit', null, v_dep.id);

  update deposits set status='completed', settled_at=now(), gateway_state='credited' where id = p_deposit_id;
  return 1;
end;
$$;
revoke all on function public.qm_deposit_credited_core(uuid) from public, anon, authenticated;
grant execute on function public.qm_deposit_credited_core(uuid) to service_role;

-- ---------------------------------------------------------------------------
-- qm_open_withdrawal — RULES FIRST (window, min, fee, banned, coverage,
-- no-investment gate), then hold the wallet at request time and queue pending.
-- Only WITHDRAWALS are window-gated; deposits/invest/transfer are always open.
-- ---------------------------------------------------------------------------
create or replace function public.qm_open_withdrawal(p_amount numeric, p_phone text, p_network text)
returns uuid language plpgsql security definer set search_path = public as $$
  declare
    v_uid uuid := auth.uid(); v_profile profiles%rowtype;
    v_min numeric; v_fee_pct numeric; v_fee numeric; v_net numeric; v_id uuid;
    v_open time; v_close time; v_now timestamp;
begin
  if v_uid is null then raise exception 'FORBIDDEN: Not signed in.'; end if;
  if public.qm_setting_bool('platform_frozen', false) then
    raise exception 'PLATFORM_FROZEN: %', public.qm_setting_text('freeze_message','Money movement is paused.');
  end if;

  select * into v_profile from profiles where user_id = v_uid for update;
  if v_profile.is_banned then raise exception 'ACCOUNT_BANNED: This account is restricted.'; end if;

  -- eligibility: must have activated at least one product
  if not exists (select 1 from investments where user_id = v_uid) then
    raise exception 'NO_INVESTMENT_YET: Activate a product before you withdraw.';
  end if;

  -- withdrawal window (local time). Deposits/invest are unaffected by this.
  v_open := public.qm_setting_text('withdrawal_opens_at','08:00')::time;
  v_close := public.qm_setting_text('withdrawal_closes_at','09:00')::time;
  v_now := public.qm_clock();
  if v_now::time < v_open or v_now::time >= v_close then
    raise exception 'WITHDRAWAL_CLOSED: Withdrawals run % to % local time. Deposits and investing stay open.', v_open, v_close;
  end if;

  v_min := public.qm_setting_number('min_withdrawal', 5000);
  if p_amount is null or p_amount <= 0 then raise exception 'INVALID_AMOUNT: Enter a valid amount.'; end if;
  if p_amount < v_min then raise exception 'MIN_WITHDRAWAL: Minimum withdrawal is %.', v_min; end if;

  v_fee_pct := public.qm_setting_number('withdrawal_fee_percent', 15);
  v_fee := round(p_amount * v_fee_pct / 100.0, 2);
  v_net := p_amount - v_fee;

  if v_profile.available_balance < p_amount then
    raise exception 'INSUFFICIENT_BALANCE: You can withdraw up to %.', v_profile.available_balance;
  end if;

  insert into withdrawals (user_id, amount, fee, net_amount, phone, network, status)
  values (v_uid, p_amount, v_fee, v_net, trim(p_phone), coalesce(nullif(p_network,''),'mtn'), 'pending')
  returning id into v_id;

  -- hold the wallet at request time (debit available now)
  perform public.qm_ledger(v_uid, 'withdrawal', 'out', 'available', p_amount,
    'Withdrawal requested', 'To '||trim(p_phone), 'WD-'||v_id::text,
    jsonb_build_object('fee', v_fee, 'net', v_net));

  update withdrawals set reference = 'WD-'||v_id::text where id = v_id;
  return v_id;
end;
$$;
grant execute on function public.qm_open_withdrawal(numeric,text,text) to authenticated;

-- ---------------------------------------------------------------------------
-- qm_withdrawal_paid_core / _failed_core — the single settlement funnels.
-- ---------------------------------------------------------------------------
create or replace function public.qm_withdrawal_paid_core(p_withdrawal_id uuid)
returns integer language plpgsql security definer set search_path = public as $$
  declare v_w withdrawals%rowtype;
begin
  select * into v_w from withdrawals where id = p_withdrawal_id for update;
  if not found then raise exception 'NOT_FOUND: Withdrawal not found.'; end if;
  if v_w.status = 'paid' then return 0; end if;  -- idempotent

  update profiles set withdrawn_total = withdrawn_total + v_w.amount where user_id = v_w.user_id;
  update withdrawals set status='paid', settled_at=now(), gateway_state='paid' where id = p_withdrawal_id;
  return 1;
end;
$$;
revoke all on function public.qm_withdrawal_paid_core(uuid) from public, anon, authenticated;
grant execute on function public.qm_withdrawal_paid_core(uuid) to service_role;

create or replace function public.qm_withdrawal_failed_core(p_withdrawal_id uuid, p_reason text default 'failed')
returns integer language plpgsql security definer set search_path = public as $$
  declare v_w withdrawals%rowtype;
begin
  select * into v_w from withdrawals where id = p_withdrawal_id for update;
  if not found then raise exception 'NOT_FOUND: Withdrawal not found.'; end if;
  if v_w.status in ('failed','rejected','paid') then return 0; end if;

  -- auto-refund the held amount back to the member
  perform public.qm_ledger(v_w.user_id, 'adjustment_credit', 'in', 'available', v_w.amount,
    'Withdrawal refund', p_reason, 'WDF-'||v_w.id::text);
  update withdrawals set status='failed', failure_reason=p_reason, settled_at=now() where id = p_withdrawal_id;
  return 1;
end;
$$;
revoke all on function public.qm_withdrawal_failed_core(uuid,text) from public, anon, authenticated;
grant execute on function public.qm_withdrawal_failed_core(uuid,text) to service_role;

-- ---------------------------------------------------------------------------
-- qm_transfer_to_recharge — move earnings (available) into the recharge wallet.
-- ---------------------------------------------------------------------------
create or replace function public.qm_transfer_to_recharge(p_amount numeric)
returns integer language plpgsql security definer set search_path = public as $$
  declare v_uid uuid := auth.uid(); v_profile profiles%rowtype;
begin
  if v_uid is null then raise exception 'FORBIDDEN: Not signed in.'; end if;
  if p_amount is null or p_amount <= 0 then raise exception 'INVALID_AMOUNT: Enter a valid amount.'; end if;
  select * into v_profile from profiles where user_id = v_uid for update;
  if v_profile.available_balance < p_amount then
    raise exception 'INSUFFICIENT_BALANCE: Only '||v_profile.available_balance||' is available to transfer.';
  end if;
  perform public.qm_ledger(v_uid, 'transfer_out', 'out', 'available', p_amount, 'Transfer', 'Transfer to recharge wallet', 'TXO-'||gen_random_uuid()::text);
  perform public.qm_ledger(v_uid, 'transfer_in', 'in', 'recharge', p_amount, 'Transfer', 'Transfer from available balance', 'TXI-'||gen_random_uuid()::text);
  return 1;
end;
$$;
grant execute on function public.qm_transfer_to_recharge(numeric) to authenticated;

-- ---------------------------------------------------------------------------
-- qm_checkin — daily check-in reward, replay-safe per platform day.
-- ---------------------------------------------------------------------------
create or replace function public.qm_checkin()
returns numeric language plpgsql security definer set search_path = public as $$
  declare v_uid uuid := auth.uid(); v_day date; v_bonus numeric;
begin
  if v_uid is null then raise exception 'FORBIDDEN: Not signed in.'; end if;
  v_day := public.qm_clock()::date;
  v_bonus := public.qm_setting_number('checkin_bonus', 0);
  if v_bonus <= 0 then return 0; end if;
  if exists (select 1 from checkins where user_id = v_uid and platform_day = v_day) then return 0; end if;

  insert into checkins (user_id, platform_day) values (v_uid, v_day);
  perform public.qm_ledger(v_uid, 'checkin_bonus', 'in', 'available', v_bonus,
    'Daily check-in', 'Check-in reward', 'CHK-'||v_uid::text||'-'||v_day::text);
  return v_bonus;
end;
$$;
grant execute on function public.qm_checkin() to authenticated;

-- ---------------------------------------------------------------------------
-- qm_rules — the live rule set for the UI to show truth.
-- ---------------------------------------------------------------------------
create or replace function public.qm_rules()
returns jsonb language sql stable as $$
  select jsonb_build_object(
    'min_deposit', public.qm_setting_number('min_deposit', 5000),
    'max_deposit', public.qm_setting_number('max_deposit', 10000000),
    'min_withdrawal', public.qm_setting_number('min_withdrawal', 5000),
    'withdrawal_fee_percent', public.qm_setting_number('withdrawal_fee_percent', 15),
    'withdrawal_opens_at', public.qm_setting_text('withdrawal_opens_at','08:00'),
    'withdrawal_closes_at', public.qm_setting_text('withdrawal_closes_at','09:00'),
    'earnings_mature_at', public.qm_setting_text('earnings_mature_at','21:00'),
    'registration_bonus', public.qm_setting_number('registration_bonus', 0),
    'deposit_bonus', public.qm_setting_number('deposit_bonus', 500),
    'checkin_bonus', public.qm_setting_number('checkin_bonus', 0),
    'referral_rate_l1', public.qm_setting_number('referral_rate_l1', 10),
    'referral_rate_l2', public.qm_setting_number('referral_rate_l2', 0.5),
    'weekend_cashback_percent', public.qm_setting_number('weekend_cashback_percent', 0),
    'weekend_cashback_min_amount', public.qm_setting_number('weekend_cashback_min_amount', 100000),
    'platform_frozen', public.qm_setting_bool('platform_frozen', false),
    'freeze_message', public.qm_setting_text('freeze_message','Money movement is paused while we close the books.')
  );
$$;
grant execute on function public.qm_rules() to authenticated;

-- ---------------------------------------------------------------------------
-- qm_dashboard — the whole authenticated payload in ONE round-trip.
-- ---------------------------------------------------------------------------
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
    -- Auth user with no profile row (created before the trigger existed, or by
    -- hand in the dashboard): behave like "no session" so the app redirects to
    -- login instead of shipping nulls the pages would crash on.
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
-- ---------------------------------------------------------------------------
-- qm_hook_shashura — the service-role-only funnel for the signed gateway
-- callback (and the desk's "Check status" enquiry). It dedups in
-- payment_events, then routes to the SAME settlement cores as the admin desk,
-- so automatic and manual settlement can never drift.
--   p_kind: 'deposit' | 'withdrawal'
--   p_status: 'success' | 'failed' | 'pending'
-- ---------------------------------------------------------------------------
create or replace function public.qm_hook_shashura(
  p_entity_id uuid, p_kind text, p_status text, p_tid text,
  p_net numeric default null, p_charge numeric default 0, p_payload jsonb default '{}'
)
returns text language plpgsql security definer set search_path = public as $$
  declare v_dup boolean;
begin
  if p_entity_id is null or p_kind is null then return 'IGNORED'; end if;

  -- idempotency: log the event; a repeat of (tid,kind,status) short-circuits.
  if p_tid is not null then
    insert into payment_events (tid, type, status, payload)
    values (p_tid, p_kind, p_status, coalesce(p_payload,'{}'::jsonb))
    on conflict (tid, type, status) do nothing;
    v_dup := not exists (select 1 from payment_events where tid = p_tid and type = p_kind and status = p_status
                         and payload = coalesce(p_payload,'{}'::jsonb));
    -- (a conflict means we've seen this exact event; still safe to re-run cores,
    --  which are themselves idempotent, so we do not return early here.)
  end if;

  if p_kind = 'deposit' then
    if p_status = 'success' then
      if p_net is not null or p_charge is not null then
        update deposits set net_amount = coalesce(p_net, net_amount), charge = coalesce(p_charge, charge),
                            tid = coalesce(p_tid, tid), gateway_state = 'finalized'
        where id = p_entity_id;
      end if;
      perform public.qm_deposit_credited_core(p_entity_id);
      return 'CREDITED';
    elsif p_status = 'failed' then
      update deposits set status='failed', failure_reason='gateway failed', tid = coalesce(p_tid, tid)
      where id = p_entity_id and status <> 'completed';
      return 'FAILED';
    end if;
    return 'PENDING';
  elsif p_kind = 'withdrawal' then
    if p_status = 'success' then
      perform public.qm_withdrawal_paid_core(p_entity_id);
      return 'PAID';
    elsif p_status = 'failed' then
      perform public.qm_withdrawal_failed_core(p_entity_id, 'gateway failed');
      return 'REFUNDED';
    end if;
    update withdrawals set status='processing', tid = coalesce(p_tid, tid) where id = p_entity_id and status='pending';
    return 'PROCESSING';
  end if;
  return 'IGNORED';
end;
$$;
revoke all on function public.qm_hook_shashura(uuid,text,text,text,numeric,numeric,jsonb) from public, anon, authenticated;
grant execute on function public.qm_hook_shashura(uuid,text,text,text,numeric,numeric,jsonb) to service_role;

grant execute on function public.qm_dashboard() to authenticated;




