-- =============================================================================
-- One-shot catch-up: credit every missed daily return now.
-- Paste into the Supabase SQL editor and run once.
--
-- Uses the 21:00 Africa/Kampala schedule. Day 1 = next 21:00 after activation
-- (same night if they invested before 21:00). Already-paid days (ledger
-- reference EARN-<investment>-<day>) are skipped, so this is safe to re-run.
-- Returns one row: credits issued this run.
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

do $$
declare
  v_rec record;
  v_next timestamptz;
  v_day int;
  v_ref text;
  v_paid integer := 0;
begin
  for v_rec in
    select id, user_id, plan_name, daily_return, duration_days, days_paid, started_at
      from public.investments
     where status = 'active'
       for update
  loop
    while v_rec.days_paid < v_rec.duration_days loop
      v_day := v_rec.days_paid + 1;
      v_next := public.qm_maturity_at(v_rec.started_at, v_day);
      exit when v_next > now();

      v_ref := 'EARN-' || v_rec.id::text || '-' || v_day;

      if not exists (
        select 1 from public.transactions t
         where t.reference = v_ref and t.type = 'earning'
      ) then
        perform public.qm_ledger(
          v_rec.user_id, 'earning', 'in', 'available', v_rec.daily_return,
          'Daily return',
          v_rec.plan_name || ' — day ' || v_day || ' of ' || v_rec.duration_days,
          v_ref
        );
        update public.profiles
           set total_earned = total_earned + v_rec.daily_return
         where user_id = v_rec.user_id;
        v_paid := v_paid + 1;
      end if;

      update public.investments
         set days_paid = v_day,
             last_paid_at = v_next,
             status = case when v_day >= duration_days then 'completed' else 'active' end
       where id = v_rec.id;

      v_rec.days_paid := v_day;
    end loop;
  end loop;

  raise notice 'Missed daily rewards credited: %', v_paid;
end $$;

-- What just landed (this run's window: last few minutes). Inspect as needed:
select t.created_at, p.username, t.label, t.detail, t.amount, t.reference
  from public.transactions t
  join public.profiles p on p.user_id = t.user_id
 where t.type = 'earning'
   and t.created_at > now() - interval '5 minutes'
 order by t.created_at desc;
