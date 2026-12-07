-- =============================================================================
-- Zenqonix Bots — admin.sql
-- platform_settings (the money-rule authority) + admins (membership = admin)
-- + audit log + guard + all admin RPCs + first-admin bootstrap seed.
-- Run AFTER schema.sql and rpc.sql.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- platform_settings — key/value authority read by the qm_setting_* helpers.
-- ---------------------------------------------------------------------------
create table if not exists public.platform_settings (
  key        text primary key,
  value      text not null,
  updated_at timestamptz not null default now()
);

-- Seed defaults (only if absent) so the RPC fallbacks and DB agree.
insert into public.platform_settings (key, value) values
  ('min_deposit','5000'),
  ('max_deposit','10000000'),
  ('min_withdrawal','5000'),
  ('withdrawal_fee_percent','15'),
  ('withdrawal_opens_at','08:00'),
  ('withdrawal_closes_at','09:00'),
  ('earnings_mature_at','21:00'),
  ('registration_bonus','0'),
  ('deposit_bonus','500'),
  ('checkin_bonus','0'),
  ('referral_rate_l1','10'),
  ('referral_rate_l2','0.5'),
  ('weekend_cashback_percent','0'),
  ('weekend_cashback_min_amount','100000'),
  ('platform_frozen','false'),
  ('freeze_message','Money movement is paused while we close the books.'),
  ('telegram_support','https://t.me/+zzaK-vqwIz05YWI0'),
  ('telegram_channel','https://t.me/+zzaK-vqwIz05YWI0'),
  ('telegram_handle','@zenqonixbots')
on conflict (key) do nothing;

-- ---------------------------------------------------------------------------
-- admins — membership in this table IS admin. No role enum on profiles.
-- ---------------------------------------------------------------------------
create table if not exists public.admins (
  user_id    uuid primary key references public.profiles (user_id) on delete cascade,
  granted_by uuid references public.profiles (user_id),
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- admin_audit — the append-only trail of every admin mutation.
-- ---------------------------------------------------------------------------
create table if not exists public.admin_audit (
  id          uuid primary key default gen_random_uuid(),
  actor       uuid not null references public.profiles (user_id),
  action      text not null,
  target_type text,
  target_id   text,
  note        text,
  created_at  timestamptz not null default now()
);
create index if not exists admin_audit_created_idx on public.admin_audit (created_at desc);

-- RLS: settings readable by any signed-in user (the UI shows truth); writes
-- only via definer. admins/audit readable only by admins (via definer views).
alter table public.platform_settings enable row level security;
alter table public.admins            enable row level security;
alter table public.admin_audit       enable row level security;

drop policy if exists settings_read on public.platform_settings;
create policy settings_read on public.platform_settings for select using (auth.uid() is not null);

-- ---------------------------------------------------------------------------
-- qm_is_admin / qm_admin_guard — returns the actor id or raises FORBIDDEN.
-- ---------------------------------------------------------------------------
create or replace function public.qm_is_admin()
returns boolean language sql security definer set search_path = public stable as $$
  select exists (select 1 from admins where user_id = auth.uid());
$$;
revoke all on function public.qm_is_admin() from anon;

create or replace function public.qm_admin_guard()
returns uuid language plpgsql security definer set search_path = public as $$
  declare v_uid uuid := auth.uid();
begin
  if v_uid is null or not exists (select 1 from admins where user_id = v_uid) then
    raise exception 'FORBIDDEN: Admin access required.';
  end if;
  return v_uid;
end;
$$;
revoke all on function public.qm_admin_guard() from anon;

create or replace function public.qm_admin_log(
  p_actor uuid, p_action text, p_target_type text, p_target_id text, p_note text)
returns void language plpgsql security definer set search_path = public as $$
begin
  insert into admin_audit (actor, action, target_type, target_id, note)
  values (p_actor, p_action, p_target_type, p_target_id, p_note);
end;
$$;
revoke all on function public.qm_admin_log(uuid,text,text,text,text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- qm_admin_dashboard — one round-trip for the ops desk metrics + queues.
-- ---------------------------------------------------------------------------
create or replace function public.qm_admin_dashboard()
returns jsonb language plpgsql security definer set search_path = public as $$
  declare v_actor uuid;
begin
  v_actor := public.qm_admin_guard();
  return jsonb_build_object(
    'metrics', jsonb_build_object(
      'members_total',   (select count(*) from profiles),
      'members_today',   (select count(*) from profiles where created_at::date = (now() at time zone 'Africa/Kampala')::date),
      'active_cycles',   (select count(*) from investments where status='active'),
      'deposits_received', (select coalesce(sum(amount),0) from deposits where status='completed'),
      'withdrawals_paid',  (select coalesce(sum(net_amount),0) from withdrawals where status='paid'),
      'fees_collected',    (select coalesce(sum(fee),0) from withdrawals where status='paid'),
      'returns_paid',      (select coalesce(sum(amount),0) from transactions where type='earning' and status='completed'),
      'commission_paid',   (select coalesce(sum(amount),0) from transactions where type='referral' and status='completed'),
      'wallet_liability',  (select coalesce(sum(recharge_balance + available_balance),0) from profiles)
    ),
    'deposits', (select coalesce(jsonb_agg(row_to_json(d)::jsonb order by d.created_at desc),'[]'::jsonb)
      from (select id,user_id,amount,phone,network,status,reference,created_at,settled_at
            from deposits where status in ('pending','awaiting_pin') order by created_at desc limit 50) d),
    'withdrawals', (select coalesce(jsonb_agg(row_to_json(w)::jsonb order by w.created_at desc),'[]'::jsonb)
      from (select id,user_id,amount,fee,net_amount,phone,network,status,reference,created_at
            from withdrawals where status in ('pending','processing') order by created_at desc limit 50) w),
    'plans', (select coalesce(jsonb_agg(row_to_json(p)::jsonb order by p.sort_order),'[]'::jsonb)
      from (select slug,name,amount,daily_return,duration_days,badge,weekend_cashback,is_active,sort_order from plans) p),
    'settings', (select coalesce(jsonb_object_agg(key,value),'{}'::jsonb) from platform_settings),
    'admins', (select coalesce(jsonb_agg(jsonb_build_object('user_id',a.user_id,'name',p.name,'username',p.username,'created_at',a.created_at) order by a.created_at),'[]'::jsonb)
      from admins a join profiles p on p.user_id = a.user_id),
    'audit', (select coalesce(jsonb_agg(row_to_json(x)::jsonb order by x.created_at desc),'[]'::jsonb)
      from (select id,actor,action,target_type,target_id,note,created_at from admin_audit order by created_at desc limit 100) x)
  );
end;
$$;
grant execute on function public.qm_admin_dashboard() to authenticated;

-- ---------------------------------------------------------------------------
-- Members: search, detail, adjust wallet, ban/unban.
-- ---------------------------------------------------------------------------
create or replace function public.qm_admin_search_members(p_q text)
returns jsonb language plpgsql security definer set search_path = public as $$
  declare v_actor uuid;
begin
  v_actor := public.qm_admin_guard();
  return (select coalesce(jsonb_agg(jsonb_build_object(
      'user_id', user_id, 'name', name, 'username', username, 'referral_code', referral_code,
      'recharge_balance', recharge_balance, 'available_balance', available_balance,
      'total_invested', total_invested, 'is_banned', is_banned, 'created_at', created_at) order by created_at desc),'[]'::jsonb)
    from profiles
    where p_q is null or p_q = ''
       or name ilike '%'||p_q||'%'
       or username ilike '%'||p_q||'%'
       or referral_code ilike '%'||p_q||'%'
    limit 50);
end;
$$;
grant execute on function public.qm_admin_search_members(text) to authenticated;

create or replace function public.qm_admin_member_detail(p_user_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
  declare v_actor uuid;
begin
  v_actor := public.qm_admin_guard();
  return jsonb_build_object(
    'profile', (select row_to_json(p)::jsonb from profiles p where p.user_id = p_user_id),
    'investments', (select coalesce(jsonb_agg(row_to_json(i)::jsonb order by i.created_at desc),'[]'::jsonb)
      from investments i where i.user_id = p_user_id),
    'transactions', (select coalesce(jsonb_agg(row_to_json(t)::jsonb order by t.created_at desc),'[]'::jsonb)
      from (select * from transactions where user_id = p_user_id order by created_at desc limit 100) t),
    'downline', (select coalesce(jsonb_agg(jsonb_build_object('user_id',user_id,'name',name,'created_at',created_at) order by created_at desc),'[]'::jsonb)
      from profiles where referred_by = p_user_id)
  );
end;
$$;
grant execute on function public.qm_admin_member_detail(uuid) to authenticated;

-- p_delta is signed: positive credits, negative debits. Reason required.
create or replace function public.qm_admin_adjust_wallet(p_user_id uuid, p_delta numeric, p_reason text)
returns integer language plpgsql security definer set search_path = public as $$
  declare v_actor uuid; v_profile profiles%rowtype; v_wallet text := 'available';
begin
  v_actor := public.qm_admin_guard();
  if p_reason is null or trim(p_reason) = '' then raise exception 'INVALID_AMOUNT: A reason is required.'; end if;
  select * into v_profile from profiles where user_id = p_user_id for update;
  if not found then raise exception 'NOT_FOUND: Member not found.'; end if;
  if p_delta < 0 and v_profile.available_balance + p_delta < 0 then
    raise exception 'INSUFFICIENT_BALANCE: Debit exceeds the available balance.';
  end if;

  perform public.qm_ledger(p_user_id,
    case when p_delta >= 0 then 'adjustment_credit' else 'adjustment_debit' end,
    case when p_delta >= 0 then 'in' else 'out' end,
    v_wallet, abs(p_delta), 'Adjustment', p_reason, 'ADJ-'||gen_random_uuid()::text);

  perform public.qm_admin_log(v_actor, 'adjust_wallet', 'member', p_user_id::text,
    p_delta::text||' — '||p_reason);
  return 1;
end;
$$;
grant execute on function public.qm_admin_adjust_wallet(uuid,numeric,text) to authenticated;

create or replace function public.qm_admin_set_banned(p_user_id uuid, p_banned boolean)
returns integer language plpgsql security definer set search_path = public as $$
  declare v_actor uuid;
begin
  v_actor := public.qm_admin_guard();
  if p_user_id = v_actor then raise exception 'FORBIDDEN: You cannot ban yourself.'; end if;
  update profiles set is_banned = p_banned, updated_at = now() where user_id = p_user_id;
  perform public.qm_admin_log(v_actor, case when p_banned then 'ban' else 'unban' end, 'member', p_user_id::text, null);
  return 1;
end;
$$;
grant execute on function public.qm_admin_set_banned(uuid,boolean) to authenticated;

-- ---------------------------------------------------------------------------
-- Deposit / withdrawal operations (fallback + manual settlement routes).
-- ---------------------------------------------------------------------------
create or replace function public.qm_admin_confirm_deposit(p_deposit_id uuid)
returns integer language plpgsql security definer set search_path = public as $$
  declare v_actor uuid; v int;
begin
  v_actor := public.qm_admin_guard();
  v := public.qm_deposit_credited_core(p_deposit_id);
  perform public.qm_admin_log(v_actor, 'confirm_deposit', 'deposit', p_deposit_id::text, 'credited='||v);
  return v;
end;
$$;
grant execute on function public.qm_admin_confirm_deposit(uuid) to authenticated;

create or replace function public.qm_admin_reject_deposit(p_deposit_id uuid, p_reason text)
returns integer language plpgsql security definer set search_path = public as $$
  declare v_actor uuid;
begin
  v_actor := public.qm_admin_guard();
  update deposits set status='rejected', failure_reason=p_reason where id = p_deposit_id and status <> 'completed';
  perform public.qm_admin_log(v_actor, 'reject_deposit', 'deposit', p_deposit_id::text, p_reason);
  return 1;
end;
$$;
grant execute on function public.qm_admin_reject_deposit(uuid,text) to authenticated;

create or replace function public.qm_admin_pay_withdrawal(p_withdrawal_id uuid)
returns integer language plpgsql security definer set search_path = public as $$
  declare v_actor uuid; v int;
begin
  v_actor := public.qm_admin_guard();
  v := public.qm_withdrawal_paid_core(p_withdrawal_id);
  perform public.qm_admin_log(v_actor, 'pay_withdrawal', 'withdrawal', p_withdrawal_id::text, 'paid='||v);
  return v;
end;
$$;
grant execute on function public.qm_admin_pay_withdrawal(uuid) to authenticated;

create or replace function public.qm_admin_fail_withdrawal(p_withdrawal_id uuid, p_reason text)
returns integer language plpgsql security definer set search_path = public as $$
  declare v_actor uuid; v int;
begin
  v_actor := public.qm_admin_guard();
  v := public.qm_withdrawal_failed_core(p_withdrawal_id, coalesce(p_reason,'rejected by admin'));
  perform public.qm_admin_log(v_actor, 'fail_withdrawal', 'withdrawal', p_withdrawal_id::text, p_reason);
  return v;
end;
$$;
grant execute on function public.qm_admin_fail_withdrawal(uuid,text) to authenticated;

-- ---------------------------------------------------------------------------
-- Plans upsert (existing cycles keep their snapshot).
-- ---------------------------------------------------------------------------
create or replace function public.qm_admin_upsert_plan(
  p_slug text, p_name text, p_amount numeric, p_daily numeric, p_days int,
  p_badge text, p_weekend numeric, p_active boolean, p_sort int)
returns integer language plpgsql security definer set search_path = public as $$
  declare v_actor uuid;
begin
  v_actor := public.qm_admin_guard();
  insert into plans (slug,name,amount,daily_return,duration_days,badge,weekend_cashback,is_active,sort_order)
  values (p_slug,p_name,p_amount,p_daily,p_days,p_badge,p_weekend,p_active,p_sort)
  on conflict (slug) do update set
    name=excluded.name, amount=excluded.amount, daily_return=excluded.daily_return,
    duration_days=excluded.duration_days, badge=excluded.badge,
    weekend_cashback=excluded.weekend_cashback, is_active=excluded.is_active, sort_order=excluded.sort_order;
  perform public.qm_admin_log(v_actor, 'upsert_plan', 'plan', p_slug, p_name);
  return 1;
end;
$$;
grant execute on function public.qm_admin_upsert_plan(text,text,numeric,numeric,int,text,numeric,boolean,int) to authenticated;

-- ---------------------------------------------------------------------------
-- Settings write (money rules + freeze + telegram links).
-- ---------------------------------------------------------------------------
create or replace function public.qm_admin_set_setting(p_key text, p_value text)
returns integer language plpgsql security definer set search_path = public as $$
  declare v_actor uuid;
begin
  v_actor := public.qm_admin_guard();
  insert into platform_settings (key, value, updated_at) values (p_key, p_value, now())
  on conflict (key) do update set value = excluded.value, updated_at = now();
  perform public.qm_admin_log(v_actor, 'set_setting', 'setting', p_key, p_value);
  return 1;
end;
$$;
grant execute on function public.qm_admin_set_setting(text,text) to authenticated;

-- ---------------------------------------------------------------------------
-- Admins: grant by username, revoke (never the last one, never self).
-- ---------------------------------------------------------------------------
create or replace function public.qm_admin_grant(p_username text)
returns uuid language plpgsql security definer set search_path = public as $$
  declare v_actor uuid; v_uid uuid;
begin
  v_actor := public.qm_admin_guard();
  select user_id into v_uid from profiles where lower(username) = lower(p_username);
  if v_uid is null then raise exception 'NOT_FOUND: No member with that username.'; end if;
  insert into admins (user_id, granted_by) values (v_uid, v_actor) on conflict do nothing;
  perform public.qm_admin_log(v_actor, 'grant_admin', 'admin', v_uid::text, p_username);
  return v_uid;
end;
$$;
grant execute on function public.qm_admin_grant(text) to authenticated;

create or replace function public.qm_admin_revoke(p_user_id uuid)
returns integer language plpgsql security definer set search_path = public as $$
  declare v_actor uuid; v_count int;
begin
  v_actor := public.qm_admin_guard();
  if p_user_id = v_actor then raise exception 'FORBIDDEN: You cannot revoke yourself.'; end if;
  select count(*) into v_count from admins;
  if v_count <= 1 then raise exception 'FORBIDDEN: Cannot revoke the last admin.'; end if;
  delete from admins where user_id = p_user_id;
  perform public.qm_admin_log(v_actor, 'revoke_admin', 'admin', p_user_id::text, null);
  return 1;
end;
$$;
grant execute on function public.qm_admin_revoke(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- qm_admin_run_payouts — admin-callable wrapper around the service-only
-- maturity loop (so the desk can trigger the daily credit without a secret).
-- ---------------------------------------------------------------------------
create or replace function public.qm_admin_run_payouts()
returns integer language plpgsql security definer set search_path = public as $$
  declare v_actor uuid; v int;
begin
  v_actor := public.qm_admin_guard();
  v := public.qm_pay_due_days();
  perform public.qm_admin_log(v_actor, 'run_payouts', 'system', null, 'credits='||v);
  return v;
end;
$$;
grant execute on function public.qm_admin_run_payouts() to authenticated;

-- ---------------------------------------------------------------------------
-- Bootstrap the FIRST admin by username. Idempotent; skipped if any admin
-- ---------------------------------------------------------------------------
do $$
  declare v_uid uuid;
begin
  if exists (select 1 from admins) then return; end if;
  select user_id into v_uid from profiles where lower(username) = 'jamie_bondd' limit 1;
  if v_uid is not null then
    insert into admins (user_id) values (v_uid) on conflict do nothing;
  end if;
end $$;
