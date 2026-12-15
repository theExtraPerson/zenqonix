-- =============================================================================
-- Zenqonix Bots — migration_003_dec2026.sql (rev 1)
-- ADMIN DESK UPGRADES + DATA HYGIENE, applied to EXISTING databases:
--
--   A. qm_admin_adjust_wallet gains a WALLET parameter, so the desk can credit
--      (or debit) the recharge wallet as well as the available wallet. The old
--      3-arg signature stays as an overload that delegates to 'available', so
--      already-deployed code keeps working until the next deploy.
--
--   B. qm_admin_dashboard queue subqueries now join profiles, so the deposit
--      and withdrawal queues show the member's name/username, plus tid and
--      gateway_state for gateway status checks.
--
--   C. Orphan backfill — auth users with no profile row get one (idempotent).
--      Heals users like diva256@auth.zeqonix.app that predate the trigger.
--
--   D. telegram_handle setting was storing a full URL; pin it back to the
--      @handle form.
--
-- IDEMPOTENT: every statement is safe to re-run. Apply in the Supabase SQL
-- editor AFTER schema.sql/rpc.sql/admin.sql + migration_001/002 exist.
-- Then run scripts/probe-rpcs.cjs and scripts/diagnose.cjs to verify.
-- =============================================================================

begin;

-- ---------------------------------------------------------------------------
-- 1) Wallet-aware admin adjust. p_wallet: 'available' | 'recharge'.
--    Positive credits, negative debits; reason required; overdraw refused.
-- ---------------------------------------------------------------------------
create or replace function public.qm_admin_adjust_wallet(
  p_user_id uuid, p_wallet text, p_delta numeric, p_reason text
)
returns integer language plpgsql security definer set search_path = public as $$
  declare
    v_actor uuid; v_profile profiles%rowtype; v_balance numeric;
  begin
    v_actor := public.qm_admin_guard();
    if p_wallet not in ('available','recharge') then
      raise exception 'INVALID_AMOUNT: Wallet must be available or recharge.';
    end if;
    if p_reason is null or trim(p_reason) = '' then
      raise exception 'INVALID_AMOUNT: A reason is required.';
    end if;

    select * into v_profile from profiles where user_id = p_user_id for update;
    if not found then raise exception 'NOT_FOUND: Member not found.'; end if;

    v_balance := case when p_wallet = 'recharge' then v_profile.recharge_balance
                      else v_profile.available_balance end;
    if p_delta < 0 and v_balance + p_delta < 0 then
      raise exception 'INSUFFICIENT_BALANCE: Debit exceeds the % balance.', p_wallet;
    end if;

    perform public.qm_ledger(p_user_id,
      case when p_delta >= 0 then 'adjustment_credit' else 'adjustment_debit' end,
      case when p_delta >= 0 then 'in' else 'out' end,
      p_wallet, abs(p_delta), 'Adjustment', p_reason, 'ADJ-'||gen_random_uuid()::text);

    perform public.qm_admin_log(v_actor, 'adjust_wallet', 'member', p_user_id::text,
      p_delta::text||' -> '||p_wallet||' — '||p_reason);
    return 1;
  end;
$$;
grant execute on function public.qm_admin_adjust_wallet(uuid,text,numeric,text) to authenticated;

-- Old 3-arg overload delegates to the available wallet (backwards compatible).
create or replace function public.qm_admin_adjust_wallet(
  p_user_id uuid, p_delta numeric, p_reason text
)
returns integer language plpgsql security definer set search_path = public as $$
begin
  return public.qm_admin_adjust_wallet(p_user_id, 'available', p_delta, p_reason);
end;
$$;
grant execute on function public.qm_admin_adjust_wallet(uuid,numeric,text) to authenticated;

-- ---------------------------------------------------------------------------
-- 2) qm_admin_dashboard — queue subqueries join profiles for member identity
--    and expose tid + gateway_state for status checks.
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
      from (select d.id, d.user_id, d.amount, d.phone, d.network, d.status, d.reference, d.tid,
                   d.gateway_state, d.created_at, d.settled_at,
                   p.name as member_name, p.username as member_username
            from deposits d left join profiles p on p.user_id = d.user_id
            where d.status in ('pending','awaiting_pin') order by d.created_at desc limit 50) d),
    'withdrawals', (select coalesce(jsonb_agg(row_to_json(w)::jsonb order by w.created_at desc),'[]'::jsonb)
      from (select w.id, w.user_id, w.amount, w.fee, w.net_amount, w.phone, w.network, w.status,
                   w.reference, w.tid, w.gateway_state, w.created_at,
                   p.name as member_name, p.username as member_username,
                   p.available_balance as member_available
            from withdrawals w left join profiles p on p.user_id = w.user_id
            where w.status in ('pending','processing') order by w.created_at desc limit 50) w),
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
-- 3) Orphan backfill — auth users with no profile row get one. Idempotent;
--    same body as migration_002 section 5 / rpc.sql.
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

-- ---------------------------------------------------------------------------
-- 4) telegram_handle — pin back to the @handle form if a URL got stored.
-- ---------------------------------------------------------------------------
update public.platform_settings
   set value = '@zenqonixbots', updated_at = now()
 where key = 'telegram_handle'
   and value like 'http%';

commit;

-- ---------------------------------------------------------------------------
-- Verify (run after commit):
--   select proname, pg_get_function_identity_arguments(oid)
--     from pg_proc where proname = 'qm_admin_adjust_wallet';  -- 2 overloads
--   select w.reference, w.member_name from (select * from public.qm_admin_dashboard()) ...;  -- as admin
--   select count(*) from auth.users u
--     left join public.profiles p on p.user_id = u.id where p.user_id is null;  -- 0
--   select key, value from public.platform_settings where key = 'telegram_handle';
-- ---------------------------------------------------------------------------
