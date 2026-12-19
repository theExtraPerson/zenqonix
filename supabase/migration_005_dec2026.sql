-- Enable member-owned money rows for Supabase Realtime. AppShell subscribes
-- with the member's authenticated anon-key session and existing SELECT RLS,
-- then refreshes qm_dashboard as soon as a settlement commits.

do $migration$
declare
  v_table text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach v_table in array array['profiles', 'transactions', 'deposits', 'withdrawals'] loop
      if not exists (
        select 1 from pg_publication_tables
        where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = v_table
      ) then
        execute format('alter publication supabase_realtime add table public.%I', v_table);
      end if;
    end loop;
  else
    raise warning 'supabase_realtime publication is unavailable; enable it in the Supabase dashboard';
  end if;
end
$migration$;
