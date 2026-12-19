-- MarzPay gateway replacement.
-- Run after migration_003_dec2026.sql on an existing database. Renaming keeps
-- the original function body, ownership, and settlement/idempotency behavior.
-- New installations already get qm_hook_marzpay from rpc.sql.

do $migration$
begin
  if to_regprocedure('public.qm_hook_shashura(uuid,text,text,text,numeric,numeric,jsonb)') is not null
     and to_regprocedure('public.qm_hook_marzpay(uuid,text,text,text,numeric,numeric,jsonb)') is null then
    alter function public.qm_hook_shashura(uuid,text,text,text,numeric,numeric,jsonb)
      rename to qm_hook_marzpay;
  end if;

  if to_regprocedure('public.qm_hook_marzpay(uuid,text,text,text,numeric,numeric,jsonb)') is not null then
    revoke all on function public.qm_hook_marzpay(uuid,text,text,text,numeric,numeric,jsonb)
      from public, anon, authenticated;
    grant execute on function public.qm_hook_marzpay(uuid,text,text,text,numeric,numeric,jsonb)
      to service_role;
  end if;
end
$migration$;
