-- =============================================================================
-- Zenqonix Bots — cron.sql
-- Daily credits are scheduled INSIDE the database. qm_pay_due_days() pays every
-- investment whose next 21:00 EAT maturity <= now().
--
-- pg_cron uses UTC. 21:00 Africa/Kampala = 18:00 UTC, so the dedicated job
-- fires at 18:05 UTC. An hourly catch-up job pays any missed night on the next
-- tick instead of losing a day.
--
-- Enable pg_cron in Supabase: Database → Extensions → pg_cron. Without that,
-- NOTHING auto-credits — only the admin "Run daily payouts" button and
-- GET/POST /api/settle (Vercel Cron fallback) will.
-- =============================================================================

create extension if not exists pg_cron;

select cron.unschedule(jobid)
from cron.job
where jobname in ('qm-daily-payout', 'qm-payout-at-2100-eat');

select cron.schedule(
  'qm-payout-at-2100-eat',
  '5 18 * * *',                 -- 21:05 EAT (18:05 UTC)
  $$ select public.qm_pay_due_days(); $$
);

select cron.schedule(
  'qm-daily-payout',
  '0 * * * *',                 -- hourly catch-up
  $$ select public.qm_pay_due_days(); $$
);
