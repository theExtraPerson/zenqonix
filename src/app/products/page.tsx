import Link from "next/link";
import { redirect } from "next/navigation";
import { getDashboard, getPlans } from "@/lib/data";
import { AppShell } from "@/components/shell/AppShell";
import { ActivateButton } from "@/components/products/ActivateButton";
import { formatUGX } from "@/lib/money";
import type { InvestmentRow } from "@/lib/types";

function Progress({ inv }: { inv: InvestmentRow }) {
  const pct = Math.min(100, Math.round((inv.days_paid / inv.duration_days) * 100));
  const done = inv.status === "completed";
  return (
    <div className="mt-3">
      <div className="mb-1 flex justify-between text-xs text-muted-foreground">
        <span>
          Day {Math.min(inv.days_paid, inv.duration_days)} of {inv.duration_days}
        </span>
        <span>{done ? "Completed" : `${pct}%`}</span>
      </div>
      <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
        <div className={"h-full rounded-full " + (done ? "bg-success" : "bg-primary")} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

export default async function ProductsPage() {
  const [dash, plans] = await Promise.all([getDashboard(), getPlans()]);
  if (!dash) redirect("/login");
  const p = dash.profile;
  const active = dash.investments.filter((i) => i.status === "active");
  const completed = dash.investments.filter((i) => i.status === "completed");

  return (
    <AppShell name={p.name} referralCode={p.referral_code}>
      <div className="mb-4">
        <p className="eyebrow">Products</p>
        <h1 className="text-2xl font-bold">Trading products</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Daily income at 9PM · deposits and withdrawals are automatic
        </p>
      </div>

      {/* Active plan hero */}
      {active.length > 0 ? (
        <section className="balance-hero mb-4 p-5 text-white">
          <p className="eyebrow text-white/70">Your active plan</p>
          <p className="numeral text-xl">{active[0].plan_name}</p>
          <div className="mt-2 text-sm text-white/80">
            Paying {formatUGX(active[0].daily_return)} daily · {active.length} cycle{active.length > 1 ? "s" : ""} running
          </div>
          <div className="mt-2 rounded-xl bg-black/20 p-3">
            <Progress inv={active[0]} />
          </div>
        </section>
      ) : (
        <section className="card mb-4 p-5">
          <p className="text-sm text-muted-foreground">
            You have no active plan yet. Activate a product below to start earning daily returns at 9PM.
          </p>
        </section>
      )}

      {/* Product shelf */}
      <div className="space-y-3">
        {plans.map((plan) => {
          const total = Number(plan.daily_return) * plan.duration_days;
          return (
            <article key={plan.slug} className="card p-4">
              <div className="mb-2 flex items-center justify-between">
                <h3 className="text-lg font-bold">{plan.name}</h3>
                <span
                  className={
                    "rounded-full px-2.5 py-0.5 text-[11px] font-bold " +
                    (plan.badge === "AUTO" || plan.badge === "VIP" ? "bg-gold text-black" : "bg-muted text-muted-foreground")
                  }
                >
                  {plan.badge}
                </span>
              </div>
              <p className="eyebrow mb-2">Activate</p>
              <dl className="grid grid-cols-2 gap-y-1.5 text-sm">
                <dt className="text-muted-foreground">Price</dt>
                <dd className="text-right numeral">{formatUGX(plan.amount)}</dd>
                <dt className="text-muted-foreground">Days</dt>
                <dd className="text-right">{plan.duration_days}</dd>
                <dt className="text-muted-foreground">Daily at 9PM</dt>
                <dd className="text-right">{formatUGX(plan.daily_return)}</dd>
                <dt className="text-muted-foreground">Total return</dt>
                <dd className="text-right numeral text-success">{formatUGX(total)}</dd>
              </dl>
              {Number(plan.weekend_cashback) > 0 && (
                <p className="mt-2 text-xs text-muted-foreground">
                  Weekend cashback: {formatUGX(plan.weekend_cashback)}
                </p>
              )}
              <div className="mt-3">
                <ActivateButton slug={plan.slug} label="Start investing now" />
              </div>
            </article>
          );
        })}
      </div>

      {/* Open cycles */}
      {active.length > 0 && (
        <section className="mt-6">
          <h2 className="mb-2 text-lg font-bold">Your cycles</h2>
          <div className="space-y-3">
            {active.map((inv) => (
              <article key={inv.id} className="card p-4">
                <div className="flex items-center justify-between">
                  <h3 className="font-bold">{inv.plan_name}</h3>
                  <Link href="/orders" className="text-xs font-semibold text-accent">
                    Details
                  </Link>
                </div>
                <p className="mt-1 text-sm text-muted-foreground">
                  Paid {formatUGX(inv.days_paid * inv.daily_return)} of {formatUGX(inv.total_return)}
                </p>
                <Progress inv={inv} />
                <p className="mt-2 text-[11px] text-muted-foreground">
                  Early exit returns only unpaid capital; earned days are kept.
                </p>
              </article>
            ))}
          </div>
        </section>
      )}

      {completed.length > 0 && (
        <p className="mt-4 text-center text-xs text-muted-foreground">
          {completed.length} completed cycle{completed.length > 1 ? "s" : ""} ·{" "}
          <Link href="/orders" className="text-accent">
            view revenue
          </Link>
        </p>
      )}
    </AppShell>
  );
}
