import Link from "next/link";
import { redirect } from "next/navigation";
import { getDashboard, isAdmin } from "@/lib/data";
import { AppShell } from "@/components/shell/AppShell";
import { signOut } from "@/app/actions/auth";
import { brand } from "@/lib/brand";
import { formatStamp, formatUGX } from "@/lib/money";

export default async function MePage() {
  const dash = await getDashboard();
  if (!dash) redirect("/login");
  const p = dash.profile;
  const admin = await isAdmin();

  return (
    <AppShell name={p.name} referralCode={p.referral_code}>
      <h1 className="mb-4 text-2xl font-bold">My account</h1>

      {/* Identity */}
      <section className="card mb-4 p-5">
        <div className="flex items-center gap-4">
          <div className="rounded-full bg-gradient-to-tr from-primary to-accent p-[3px]">
            <div className="grid h-14 w-14 place-items-center rounded-full bg-card text-xl font-bold">
              {(p.name || "M").slice(0, 1).toUpperCase()}
            </div>
          </div>
          <div>
            <p className="text-lg font-bold">{p.name}</p>
            <p className="text-sm text-muted-foreground">
              @{p.username ?? "member"} · code {p.referral_code}
            </p>
            <p className="text-xs text-muted-foreground">Joined {formatStamp(p.created_at)}</p>
          </div>
        </div>
        <div className="mt-4">
          <p className="eyebrow">Available balance</p>
          <p className="numeral text-2xl">{formatUGX(p.available_balance)}</p>
        </div>
      </section>

      {/* Money snapshot */}
      <div className="card mb-4 grid grid-cols-2 gap-3 p-4 text-sm">
        <Stat label="Recharge wallet" value={formatUGX(p.recharge_balance)} />
        <Stat label="From products" value={formatUGX(p.total_earned)} />
        <Stat label="From team" value={formatUGX(p.referral_earned)} href="/team" />
        <Stat label="Deposited" value={formatUGX(p.deposited_total)} />
        <Stat label="Withdrawn" value={formatUGX(p.withdrawn_total)} />
        <Stat label="Invested" value={formatUGX(p.total_invested)} />
      </div>

      <div className="mb-4 grid grid-cols-2 gap-3">
        <Link href="/deposit" className="rounded-lg bg-primary px-4 py-3 text-center font-semibold text-primary-foreground">
          Recharge
        </Link>
        <Link href="/withdraw" className="rounded-lg border border-border px-4 py-3 text-center font-semibold">
          Withdraw
        </Link>
      </div>

      {/* Quick jumps */}
      <ul className="card mb-4 divide-y divide-border">
        <Jump href="/orders" title="My products" sub="Progress and returns" />
        <Jump href="/records" title="Records" sub="Wallet, deposits, withdrawals" />
        <Jump href="/invite" title="Invite friends" sub="Your code and link" />
        <Jump href="/about" title={`About ${brand.name}`} sub={`${brand.name} · since ${brand.founded}`} />
        {admin && <Jump href="/admin" title="Admin panel" sub="Manage the platform" />}
      </ul>

      {/* Support */}
      <ul className="card mb-4 divide-y divide-border">
        <a href={brand.support.telegramChannel} target="_blank" rel="noreferrer" className="block px-4 py-3">
          <p className="text-sm font-semibold">Telegram channel</p>
          <p className="text-xs text-muted-foreground">Announcements and updates</p>
        </a>
        <a href={brand.support.telegramSupport} target="_blank" rel="noreferrer" className="block px-4 py-3">
          <p className="text-sm font-semibold">Customer support</p>
          <p className="text-xs text-muted-foreground">{brand.name}</p>
        </a>
      </ul>

      <form action={signOut}>
        <button className="w-full rounded-lg border border-border px-4 py-3 text-sm text-muted-foreground hover:bg-muted">
          Sign out
        </button>
      </form>

      <p className="mt-4 text-center text-xs text-muted-foreground">
        {brand.name} · Founded {brand.founded}
      </p>
    </AppShell>
  );
}

function Stat({ label, value, href }: { label: string; value: string; href?: string }) {
  const inner = (
    <>
      <p className="eyebrow">{label}</p>
      <p className="numeral">{value}</p>
    </>
  );
  return href ? (
    <Link href={href} className="hover:underline">
      {inner}
    </Link>
  ) : (
    <div>{inner}</div>
  );
}

function Jump({ href, title, sub }: { href: string; title: string; sub: string }) {
  return (
    <li>
      <Link href={href} className="block px-4 py-3">
        <p className="text-sm font-semibold">{title}</p>
        <p className="text-xs text-muted-foreground">{sub}</p>
      </Link>
    </li>
  );
}
