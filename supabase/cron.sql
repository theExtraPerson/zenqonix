-- =============================================================================
-- Zeqonix Bots — cron.sql
-- The daily credit is scheduled INSIDE the database (Vercel Cron is deprecated).
-- qm_pay_due_days() pays every investment whose next maturity <= now(), so an
-- hourly tick reliably lands the 21:00 (9PM EAT) credit and catches up any
-- missed night. Requires the pg_cron extension (enable it in Supabase Database ->
-- Extensions). /api/settle remains the manual / external fallback.
-- =============================================================================

create extension if not exists pg_cron;

-- Unschedule first so re-running is idempotent.
select cron.unschedule('qm-daily-payout')
where exists (select 1 from cron.job where jobname = 'qm-daily-payout');

select cron.schedule(
  'qm-daily-payout',
  '0 * * * *',                 -- every hour, on the hour
  $$ select public.qm_pay_due_days(); $$
);
