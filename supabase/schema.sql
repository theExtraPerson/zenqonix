-- =============================================================================
-- Zenqonix Bots — schema.sql
-- Data model: six money tables + queues + referral + check-in.
-- Append-only ledger; RLS on every table; money writes happen ONLY in rpc.sql.
-- Run this first, then rpc.sql, then admin.sql.
-- =============================================================================

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------------
-- profiles — one row per auth user, provisioned by the handle_new_user trigger.
-- Two wallets mirror the clone:
--   recharge_balance  -> deposits land here; products activate from here.
--   available_balance -> earnings + referral + bonus land here; withdrawable.
-- ---------------------------------------------------------------------------
create table if not exists public.profiles (
  user_id          uuid primary key references auth.users (id) on delete cascade,
  name             text not null default 'Member',
  username         text unique,
  referral_code    text unique not null,
  referred_by      uuid references public.profiles (user_id),
  recharge_balance numeric(14,2) not null default 0 check (recharge_balance >= 0),
  available_balance numeric(14,2) not null default 0 check (available_balance >= 0),
  total_invested   numeric(14,2) not null default 0,
  total_earned     numeric(14,2) not null default 0,
  referral_earned  numeric(14,2) not null default 0,
  deposited_total  numeric(14,2) not null default 0,
  withdrawn_total  numeric(14,2) not null default 0,
  is_banned        boolean not null default false,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create index if not exists profiles_referred_by_idx on public.profiles (referred_by);
create index if not exists profiles_username_idx on public.profiles (lower(username));

-- ---------------------------------------------------------------------------
-- plans — the product catalogue. Retired via is_active so history resolves.
-- ---------------------------------------------------------------------------
create table if not exists public.plans (
  slug             text primary key,
  name             text not null,
  amount           numeric(14,2) not null check (amount > 0),
  daily_return     numeric(14,2) not null check (daily_return > 0),
  duration_days    integer not null check (duration_days > 0),
  badge            text not null default 'TRADE',
  weekend_cashback numeric(14,2) not null default 0,
  is_active        boolean not null default true,
  sort_order       integer not null default 0,
  created_at       timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- investments — one row per activated cycle. Snapshot the plan so later admin
-- edits never rewrite live cycles. Progress is days_paid / duration_days.
-- ---------------------------------------------------------------------------
create table if not exists public.investments (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null references public.profiles (user_id) on delete cascade,
  plan_slug       text not null,
  plan_name       text not null,
  amount          numeric(14,2) not null,
  daily_return    numeric(14,2) not null,
  duration_days   integer not null,
  total_return    numeric(14,2) not null,
  days_paid       integer not null default 0,
  last_paid_at    timestamptz,
  status          text not null default 'active' check (status in ('active','completed')),
  started_at      timestamptz not null default now(),
  ends_at         timestamptz not null,
  created_at      timestamptz not null default now()
);
create index if not exists investments_user_idx on public.investments (user_id, status);
create index if not exists investments_due_idx on public.investments (status, last_paid_at);

-- ---------------------------------------------------------------------------
-- transactions — the append-only ledger. Single source of truth for "what
-- happened". direction is derived from type but stored for cheap reads.
-- ---------------------------------------------------------------------------
create table if not exists public.transactions (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles (user_id) on delete cascade,
  type        text not null check (type in (
                'deposit','investment','earning','referral','withdrawal',
                'capital_return','registration_bonus','deposit_bonus','checkin_bonus',
                'weekend_cashback','transfer_in','transfer_out',
                'adjustment_credit','adjustment_debit')),
  direction   text not null check (direction in ('in','out')),
  wallet      text not null default 'available' check (wallet in ('recharge','available')),
  amount      numeric(14,2) not null check (amount >= 0),
  status      text not null default 'completed' check (status in ('pending','completed','rejected')),
  label       text not null default '',
  detail      text not null default '',
  reference   text unique,
  meta        jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now()
);
create index if not exists transactions_user_idx on public.transactions (user_id, created_at desc);
create index if not exists transactions_status_idx on public.transactions (status, created_at);

-- ---------------------------------------------------------------------------
-- deposits — collection queue (mobile money). Credited via the gateway hook.
-- ---------------------------------------------------------------------------
create table if not exists public.deposits (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references public.profiles (user_id) on delete cascade,
  amount        numeric(14,2) not null check (amount > 0),
  phone         text not null,
  network       text not null default 'mtn',
  status        text not null default 'pending' check
                  (status in ('pending','awaiting_pin','completed','failed','rejected')),
  tid           text,
  reference     text unique,
  gateway_state text,
  charge        numeric(14,2) not null default 0,
  net_amount    numeric(14,2),
  failure_reason text,
  settled_at    timestamptz,
  created_at    timestamptz not null default now()
);
create index if not exists deposits_user_idx on public.deposits (user_id, created_at desc);
create index if not exists deposits_status_idx on public.deposits (status, created_at);

-- ---------------------------------------------------------------------------
-- withdrawals — disbursement queue. Wallet held at request time; admin settles.
-- ---------------------------------------------------------------------------
create table if not exists public.withdrawals (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references public.profiles (user_id) on delete cascade,
  amount         numeric(14,2) not null check (amount > 0),
  fee            numeric(14,2) not null default 0,
  net_amount     numeric(14,2) not null default 0,
  phone          text not null,
  network        text not null default 'mtn',
  status         text not null default 'pending' check
                   (status in ('pending','processing','paid','failed','rejected')),
  tid            text,
  reference      text unique,
  gateway_state  text,
  failure_reason text,
  settled_at     timestamptz,
  created_at     timestamptz not null default now()
);
create index if not exists withdrawals_user_idx on public.withdrawals (user_id, created_at desc);
create index if not exists withdrawals_status_idx on public.withdrawals (status, created_at);

-- ---------------------------------------------------------------------------
-- payment_events — every callback/poll logged here first. The unique key makes
-- settlement idempotent (a retry or a poll racing a callback settles once).
-- ---------------------------------------------------------------------------
create table if not exists public.payment_events (
  id         uuid primary key default gen_random_uuid(),
  tid        text not null,
  type       text not null,           -- 'deposit' | 'withdrawal'
  status     text not null,           -- gateway status string
  payload    jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique (tid, type, status)
);

-- ---------------------------------------------------------------------------
-- referral_commissions — one row per payout. Commissions are DEPOSIT-triggered
-- (Dec 2026 rule): the referee's settled top-up pays L1/L2. investment_id
-- stays for legacy activation-triggered rows. Exactly one entity per row;
-- unique (entity, beneficiary, level) => cannot pay twice.
-- ---------------------------------------------------------------------------
create table if not exists public.referral_commissions (
  id            uuid primary key default gen_random_uuid(),
  investment_id uuid references public.investments (id) on delete cascade,
  deposit_id    uuid references public.deposits (id) on delete cascade,
  user_id       uuid not null references public.profiles (user_id) on delete cascade,
  beneficiary   uuid not null references public.profiles (user_id) on delete cascade,
  level         smallint not null check (level in (1,2)),
  rate          numeric(6,4) not null,
  amount        numeric(14,2) not null,
  created_at    timestamptz not null default now(),
  constraint referral_commissions_entity_check
    check ((investment_id is not null) <> (deposit_id is not null)),
  constraint referral_commissions_investment_uniq unique (investment_id, beneficiary, level),
  constraint referral_commissions_deposit_uniq unique (deposit_id, beneficiary, level)
);
create index if not exists referral_beneficiary_idx on public.referral_commissions (beneficiary, level);
create index if not exists referral_deposit_idx on public.referral_commissions (deposit_id);

-- ---------------------------------------------------------------------------
-- checkins — daily check-in reward, replay-safe per platform day.
-- ---------------------------------------------------------------------------
create table if not exists public.checkins (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles (user_id) on delete cascade,
  platform_day date not null,
  created_at timestamptz not null default now(),
  unique (user_id, platform_day)
);

-- =============================================================================
-- SEED the catalogue. on conflict keeps ids stable; is_active retires old rows.
-- =============================================================================
insert into public.plans (slug,name,amount,daily_return,duration_days,badge,weekend_cashback,is_active,sort_order) values
  ('zen1','Zen1',5000,500,20,'TRADE',0,true,1),
  ('zen2','Zen2',10000,1000,20,'TRADE',0,true,2),
  ('zen3','Zen3',50000,4200,21,'TRADE',0,true,3),
  ('zen4','Zen4',100000,8400,22,'TRADE',0,true,4),
  ('zen5','Zen5',150000,10500,25,'VIP',0,true,5),
  ('zen6','Zen6',250000,21400,26,'VIP',0,true,6),
  ('zen7','Zen7',350000,31070,27,'VIP',0,true,7),
  ('zen8','Zen8',500000,40400,30,'VIP',0,true,8)
on conflict (slug) do update
  set name = excluded.name,
      amount = excluded.amount,
      daily_return = excluded.daily_return,
      duration_days = excluded.duration_days,
      badge = excluded.badge,
      weekend_cashback = excluded.weekend_cashback,
      is_active = excluded.is_active,
      sort_order = excluded.sort_order;

-- Retire any legacy catalogue rows (e.g. old qm*) not in the Zenqonix board.
update public.plans
   set is_active = false
 where slug not in ('zen1','zen2','zen3','zen4','zen5','zen6','zen7','zen8');

-- =============================================================================
-- ROW LEVEL SECURITY — read your own rows; NO direct writes from clients.
-- All money mutations go through security-definer RPCs (rpc.sql).
-- =============================================================================
alter table public.profiles            enable row level security;
alter table public.plans               enable row level security;
alter table public.investments         enable row level security;
alter table public.transactions        enable row level security;
alter table public.deposits            enable row level security;
alter table public.withdrawals         enable row level security;
alter table public.payment_events      enable row level security;
alter table public.referral_commissions enable row level security;
alter table public.checkins            enable row level security;

-- plans: public read of the active catalogue.
drop policy if exists plans_read on public.plans;
create policy plans_read on public.plans for select using (is_active);

-- profiles: read own.
drop policy if exists profiles_read on public.profiles;
create policy profiles_read on public.profiles for select using (auth.uid() = user_id);

-- investments / transactions / deposits / withdrawals / commissions / checkins: own rows.
drop policy if exists investments_read on public.investments;
create policy investments_read on public.investments for select using (auth.uid() = user_id);

drop policy if exists transactions_read on public.transactions;
create policy transactions_read on public.transactions for select using (auth.uid() = user_id);

drop policy if exists deposits_read on public.deposits;
create policy deposits_read on public.deposits for select using (auth.uid() = user_id);

drop policy if exists withdrawals_read on public.withdrawals;
create policy withdrawals_read on public.withdrawals for select using (auth.uid() = user_id);

drop policy if exists commissions_read on public.referral_commissions;
create policy commissions_read on public.referral_commissions for select using (auth.uid() = beneficiary);

drop policy if exists checkins_read on public.checkins;
create policy checkins_read on public.checkins for select using (auth.uid() = user_id);

-- NOTE: no insert/update/delete policies on the money tables. Clients never
-- write them directly; only security-definer RPCs (which run as the owner) do.

-- Realtime reads use the same member-only SELECT policies. The app subscribes
-- to these rows to refresh open wallet/history screens after settlement.
do $setup$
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
  end if;
end
$setup$;
