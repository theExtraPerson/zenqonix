-- =============================================================================
-- Zeqonix Bots — migration_001_dec2026.sql (rev 3)
-- Money-rule changes (Dec 2026) for EXISTING databases. The canonical files
-- (schema.sql -> rpc.sql -> admin.sql -> cron.sql) remain the reference and
-- already carry these values for fresh installs; run THIS file on any database
-- that was set up earlier. Idempotent: safe to re-run.
--
-- Changes (final values pinned here, superseding earlier drafts):
--   1. min_deposit         back to 5000 (a rev-2 draft briefly raised it to
--      10000 — this file resets it either way).
--   2. min_withdrawal      5000   (unchanged, pinned here for certainty)
--   3. earnings_mature_at  09:00 -> 21:00 — daily rewards now reflect every
--      day at 21:00 EAT (9PM Kampala). The hourly pg_cron tick in cron.sql
--      needs no change; qm_maturity_at() reads this setting.
--   4. registration_bonus  OFF (0). The 500 UGX bonus is the DEPOSIT bonus
--      (deposit_bonus=500, credited by qm_deposit_credited_core per settled
--      top-up) — NOT a signup bonus. The reversal block (section 4 below)
--      undoes any retro signup credits an earlier draft applied.
--   5. minimum trading balance 5000: NO setting needed — the plans catalogue
--      starts at Zen1 = 5,000 UGX and qm_create_investment() already refuses
--      activation when recharge_balance < plan.amount (INSUFFICIENT_RECHARGE).
--
-- Apply order: AFTER schema.sql + rpc.sql + admin.sql exist on the database.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 1) Live rule values (authority = platform_settings; seeds use
--    on conflict do nothing, so shipped databases kept the old numbers).
-- ---------------------------------------------------------------------------
insert into public.platform_settings (key, value, updated_at) values
  ('min_deposit', '5000', now()),
  ('min_withdrawal', '5000', now()),
  ('earnings_mature_at', '21:00', now()),
  ('registration_bonus', '0', now()),
  ('deposit_bonus', '500', now())
on conflict (key) do update
  set value = excluded.value, updated_at = now();

-- ---------------------------------------------------------------------------
-- 2) Ledger type CHECK — CREATE TABLE IF NOT EXISTS skips constraint changes,
--    so pre-existing databases may be missing registration/deposit bonus types.
-- ---------------------------------------------------------------------------
alter table public.transactions drop constraint if exists transactions_type_check;
alter table public.transactions add constraint transactions_type_check check (type in (
  'deposit','investment','earning','referral','withdrawal',
  'capital_return','registration_bonus','deposit_bonus','checkin_bonus',
  'weekend_cashback','transfer_in','transfer_out',
  'adjustment_credit','adjustment_debit'));

-- ---------------------------------------------------------------------------
-- 3) Backfill profiles for auth users created before handle_new_user existed
--    (orphan rows are what broke dashboard rendering AND referral attribution).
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
-- 4) Reverse any retro signup-bonus credits (only present if the rev-1 draft
--    of this migration was executed). Removes the REG-<user_id> ledger rows
--    and debits exactly those amounts back from available_balance/total_earned.
--    No-op when nothing was credited.
-- ---------------------------------------------------------------------------
do $$
declare r record;
begin
  for r in
    select t.user_id, sum(t.amount) as credited
      from public.transactions t
     where t.type = 'registration_bonus'
       and t.reference like 'REG-%'
     group by t.user_id
  loop
    delete from public.transactions
     where type = 'registration_bonus' and user_id = r.user_id;

    update public.profiles
       set available_balance = greatest(0, available_balance - r.credited),
           total_earned      = greatest(0, total_earned - r.credited),
           updated_at        = now()
     where user_id = r.user_id;
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- Verify:
--   select key, value from platform_settings
--     where key in ('min_deposit','min_withdrawal','earnings_mature_at','registration_bonus','deposit_bonus');
--   select count(*) from transactions where type = 'registration_bonus'; -- 0
-- ---------------------------------------------------------------------------
