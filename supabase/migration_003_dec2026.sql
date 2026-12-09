-- =============================================================================
-- Zenqonix Bots — migration_003_dec2026.sql
-- Fixes the daily-credit clock so invested products actually pay at 21:00 EAT.
--
-- Bugs this heals:
--   1. qm_maturity_at was declared LANGUAGE sql with DECLARE/BEGIN (invalid).
--      If rpc.sql was applied as written, this function never existed.
--   2. Day 1 used start_date + 1, so a morning activation skipped that night
--      and first paid the following evening. Day 1 is now the next 21:00
--      strictly after started_at (same night if they invested before 21:00).
--   3. pg_cron was hourly UTC only, and often never enabled. This file
--      re-schedules an 18:00 UTC job (21:00 Africa/Kampala) plus the hourly
--      catch-up. Enable the pg_cron extension in the Supabase dashboard first.
--
-- Apply after rpc.sql. Idempotent.
-- =============================================================================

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

-- pg_cron lives in UTC. 21:00 EAT = 18:00 UTC. Hourly catch-up still pays any
-- missed night on the next tick (qm_pay_due_days credits every overdue day).
create extension if not exists pg_cron;

select cron.unschedule(jobid)
from cron.job
where jobname in ('qm-daily-payout', 'qm-payout-at-2100-eat');

select cron.schedule(
  'qm-payout-at-2100-eat',
  '5 18 * * *',
  $$ select public.qm_pay_due_days(); $$
);

select cron.schedule(
  'qm-daily-payout',
  '0 * * * *',
  $$ select public.qm_pay_due_days(); $$
);
