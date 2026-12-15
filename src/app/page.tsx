import Link from "next/link";
import { redirect } from "next/navigation";
import { getDashboard } from "@/lib/data";
import { AppShell } from "@/components/shell/AppShell";
import { LiveMarkets } from "@/components/home/LiveMarkets";
import { HighlightsCarousel } from "@/components/home/HighlightsCarousel";
import { CheckinStrip } from "@/components/home/CheckinStrip";
import { InstallBanner } from "@/components/pwa/InstallBanner";
import { formatStamp, formatUGX } from "@/lib/money";

const QUICK = [
  { href: "/deposit", label: "Recharge", icon: "↓", highlight: false },
  { href: "/withdraw", label: "Withdraw", icon: "↑", highlight: false },
  { href: "/products", label: "Products", icon: "🛍", highlight: true },
  { href: "/transfer", label: "Transfer", icon: "⇄", highlight: false },
  { href: "/records", label: "Records", icon: "🕘", highlight: false },
  { href: "/orders", label: "Revenue", icon: "📦", highlight: false },
];

export default async function HomePage() {
  const dash = await getDashboard();
  if (!dash) redirect("/login");
  const p = dash.profile;

  const coverage =
    p.recharge_balance + p.available_balance > 0
      ? Math.min(100, Math.round((p.recharge_balance / (p.recharge_balance + p.available_balance)) * 100))
      : 0;

  return (
    <AppShell name={p.name} referralCode={p.referral_code}>
      <p className="mb-3 text-lg">Hello, {(p.name || "Member").split(" ")[0]}</p>

      {/* Balance hero */}
      <section className="balance-hero p-5 text-white">
        <div className="grid grid-cols-2 gap-4">
          <div>
            <p className="eyebrow text-white/70">Recharge</p>
            <p className="numeral text-2xl">{formatUGX(p.recharge_balance)}</p>
            {p.on_hold > 0 && <p className="mt-1 text-xs text-white/70">{formatUGX(p.on_hold)} on hold</p>}
          </div>
          <div className="border-l border-white/20 pl-4">
            <p className="eyebrow text-white/70">Available</p>
            <p className="numeral text-2xl">{formatUGX(p.available_balance)}</p>
          </div>
        </div>
        <div className="mt-4 grid grid-cols-3 gap-2 border-t border-white/20 pt-3 text-center">
          <div>
            <p className="eyebrow text-white/70">Daily</p>
            <p className="numeral">{formatUGX(p.daily_return)}</p>
          </div>
          <div>
            <p className="eyebrow text-white/70">Active</p>
            <p className="numeral">{p.active_cycles}</p>
          </div>
          <div>
            <p className="eyebrow text-white/70">Team</p>
            <Link href="/team" className="numeral underline-offset-2 hover:underline">
              {formatUGX(p.referral_earned)}
            </Link>
          </div>
        </div>
        <div className="mt-3">
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/20">
            <div className="h-full rounded-full bg-gold" style={{ width: `${coverage}%` }} />
          </div>
          <p className="mt-1 text-[11px] text-white/70">Recharge covers {coverage}% of your wallet</p>
        </div>
      </section>

      {/* Quick actions */}
      <nav aria-label="Quick actions" className="mt-5 grid grid-cols-3 gap-3">
        {QUICK.map((q) => (
          <Link key={q.href} href={q.href} className="flex flex-col items-center gap-2">
            <span
              className={
                "grid h-14 w-14 place-items-center rounded-2xl text-2xl " +
                (q.highlight ? "bg-gold text-black" : "border border-border bg-card text-accent")
              }
            >
              {q.icon}
            </span>
            <span className="text-xs font-semibold">{q.label}</span>
          </Link>
        ))}
      </nav>

      <HighlightsCarousel rules={dash.rules} />

      <InstallBanner />

      <CheckinStrip
        claimedToday={dash.checkin.claimed_today}
        streak={dash.checkin.streak}
        bonus={Number(dash.checkin.bonus)}
      />

      <LiveMarkets />

      {/* Recent activity */}
      <section className="card mt-4 p-4">
        <div className="mb-2 flex items-center justify-between">
          <p className="eyebrow">Recent activity</p>
          <Link href="/records" className="text-xs font-semibold text-accent">
            See all
          </Link>
        </div>
        <ul className="divide-y divide-border">
          {dash.transactions.slice(0, 5).map((t) => (
            <li key={t.id} className="flex items-center justify-between py-2.5">
              <div>
                <p className="text-sm font-semibold">{t.label}</p>
                <p className="text-xs text-muted-foreground">{formatStamp(t.created_at)}</p>
              </div>
              <span className={"numeral " + (t.direction === "in" ? "text-success" : "text-danger")}>
                {t.direction === "in" ? "+" : "−"}
                {formatUGX(t.amount)}
              </span>
            </li>
          ))}
          {dash.transactions.length === 0 && (
            <li className="py-3 text-sm text-muted-foreground">No activity yet.</li>
          )}
        </ul>
      </section>

      <p className="mt-4 text-center text-xs text-muted-foreground">
        Returns daily at 9PM (21:00 EAT). Level 1 pays {dash.rules.referral_rate_l1}%, level 2 pays {dash.rules.referral_rate_l2}%.
      </p>
    </AppShell>
  );
}
