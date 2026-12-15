# Zenqonix Bots

A UGX "earn" PWA — automated crypto-mining/trading bots with mobile-money
deposits, fixed daily-return products (Zen1–Zen8), two-level referral
commission, and a full operations desk. Built with **Next.js (App Router) +
React + Tailwind + Supabase**, following the architecture in `SKILL.md` and the
branding/rules in `public/brand/`.

**Brand:** Zenqonix Bots · "Trade • Earn • Prosper" · royal blue + gold · origin
Brazil · CEO Zeno.

## Stack

- Next.js 16 (App Router, TypeScript, Turbopack), React 19, Tailwind CSS 4
- Supabase: Postgres + RLS + `security definer` RPCs, Auth (username → `<user>@auth.zeqonix.app`)
- Shashura mobile-money gateway (MTN / Airtel) with a signed webhook
- PWA (installable), dark/light theme

## Money rules (from `public/brand/money_logic.jpg`)

- Minimum trading / deposit: **5,000 UGX**
- Minimum withdrawal: **5,000 UGX** (15% fee)
- **Deposit bonus: 500 UGX** credited to the available wallet on each settled top-up
- Earnings (daily credit) mature at **9PM** (21:00 Africa/Kampala)
- Withdrawal window: **8AM–9AM** only. Deposits, investing and transfers stay open 24/7.
- Referral commission: **Level 1 = 10%, Level 2 = 0.5%** (paid when a downline member's deposit settles)

## Money architecture (see `SKILL.md`)

- **Append-only ledger** (`transactions`) — every balance move is one ledger row.
- **`platform_settings`** is the money-rule authority, read by every RPC
  (`qm_setting_*`) with code/env fallbacks in `src/lib/supabase/config.ts`.
- **Two wallets**: `recharge_balance` (deposits land here, products activate from
  here) and `available_balance` (earnings/referrals/bonus, withdrawable).
- **Daily credit engine**: `qm_pay_due_days()` pays each active cycle's due day
  ("Day N of D") at `earnings_mature_at` (21:00), scheduled by `pg_cron`
  (`supabase/cron.sql`) with `/api/settle` and an admin button as fallback.
- **Window gating (the 503 fix)**: ONLY withdrawals are window-gated
  (08:00–09:00). Deposits, investing and transfers check only the platform freeze.

## Setup

1. `npm install`
2. Copy `.env.example` → `.env.local` and fill in the Supabase keys (gateway/settle
   are optional; without them deposits stay pending for admin Confirm).
3. In Supabase SQL editor, run in order:
   `supabase/schema.sql` → `supabase/rpc.sql` → `supabase/admin.sql` → `supabase/cron.sql`.
   `admin.sql` bootstraps the first admin from the member named `jamie_bondd`.
   Existing databases: run `supabase/migration_001_dec2026.sql`,
   `supabase/migration_002_dec2026.sql`, then `supabase/migration_003_dec2026.sql`
   (wallet-selectable admin credit RPC + dashboard member-name joins + orphan
   profile backfill). Enable **pg_cron** in the Supabase dashboard, and set
   `SETTLE_SECRET` (or `CRON_SECRET`) so Vercel Cron can call `/api/settle` as
   a fallback.
4. `npm run dev` → http://localhost:3000

## Operations

**Vercel env** (production parity with `.env.local`; never only local):
- `SETTLE_SECRET` + `CRON_SECRET` — guard `/api/settle`. The route fails
  closed (503) without a secret. pg_cron (`supabase/cron.sql`) is the primary
  daily-credit scheduler; the Vercel cron (`5 18 * * *` → `/api/settle`) is
  the fallback.
- `SHASHURA_CLIENT_ID`, `SHASHURA_CLIENT_SECRET`, `SHASHURA_TARGET_ENV`,
  `SHASHURA_COUNTRY=UG`, `SHASHURA_WEBHOOK_SECRET`.

**Shashura go-live checklist** (dashboard settings, no code):
1. Settings → Apps: set the callback URL to
   `https://zenqonix.vercel.app/api/callback` (the repo default used to be
   `https://your.app/...` — a placeholder fires webhooks into the void).
2. Confirm `SHASHURA_WEBHOOK_SECRET` in Vercel matches the dashboard value —
   a mismatch makes every callback 401.
3. Confirm `SHASHURA_TARGET_ENV` and the client credentials in Vercel.
4. Verify a sandbox deposit end-to-end (deposit → webhook → auto-credit)
   before switching `SHASHURA_TARGET_ENV=production`.

**Post-migration checks** — after applying SQL in the Supabase editor, run
`node scripts/probe-rpcs.cjs` (RPC existence + guard sanity) and
`node scripts/diagnose.cjs` (ledger, webhook events, orphan auth users).

## Scripts

- `npm run dev` — local dev
- `npm run build` — production build
- `npm start` — serve the production build

## Layout

- `src/app/**` — member screens, auth, admin desk, API routes
- `src/lib/**` — brand, money helpers, Supabase clients, Shashura gateway
- `src/components/**` — shell, UI, admin widgets
- `supabase/**` — SQL: schema, RPC engine, admin, cron
- `public/brand/**` — logo + brand boards (logo, money rules, products, referral)
