import { redirect } from "next/navigation";
import { getDashboard } from "@/lib/data";
import { AppShell } from "@/components/shell/AppShell";
import { PageHeader } from "@/components/ui/PageHeader";
import { formatStamp, formatUGX } from "@/lib/money";

export default async function RevenuePage() {
  const dash = await getDashboard();
  if (!dash) redirect("/login");

  const orders = dash.investments;

  return (
    <AppShell name={dash.profile.name} referralCode={dash.profile.referral_code}>
      <PageHeader title="Revenue" back="/me" />

      {orders.length === 0 ? (
        <div className="card p-6 text-center text-sm text-muted-foreground">
          No products yet. Activate one from the Products tab to start earning daily returns.
        </div>
      ) : (
        <div className="space-y-3">
          {orders.map((o) => {
            const paidSoFar = o.days_paid * o.daily_return;
            const pct = Math.min(100, Math.round((o.days_paid / o.duration_days) * 100));
            const done = o.status === "completed";
            return (
              <article key={o.id} className="card p-4">
                <div className="mb-1 flex items-center justify-between">
                  <h3 className="text-lg font-bold">{o.plan_name}</h3>
                  <span
                    className={
                      "rounded-full px-2.5 py-0.5 text-[11px] font-bold " +
                      (done ? "bg-success/20 text-success" : "bg-primary/20 text-accent")
                    }
                  >
                    {done ? "COMPLETED" : "ACTIVE"}
                  </span>
                </div>
                <p className="text-xs text-muted-foreground">Activated {formatStamp(o.started_at)}</p>

                <div className="my-3">
                  <div className="mb-1 flex justify-between text-xs text-muted-foreground">
                    <span>
                      Day {Math.min(o.days_paid, o.duration_days)} of {o.duration_days}
                    </span>
                    <span>{pct}%</span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                    <div className={"h-full rounded-full " + (done ? "bg-success" : "bg-primary")} style={{ width: `${pct}%` }} />
                  </div>
                </div>

                <dl className="grid grid-cols-3 gap-2 text-center text-sm">
                  <div>
                    <dt className="eyebrow">Activated</dt>
                    <dd className="numeral">{formatUGX(o.amount)}</dd>
                  </div>
                  <div>
                    <dt className="eyebrow">Paid so far</dt>
                    <dd className="numeral text-success">{formatUGX(paidSoFar)}</dd>
                  </div>
                  <div>
                    <dt className="eyebrow">Total return</dt>
                    <dd className="numeral">{formatUGX(o.total_return)}</dd>
                  </div>
                </dl>
              </article>
            );
          })}
        </div>
      )}
    </AppShell>
  );
}
