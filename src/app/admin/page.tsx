import { getAdminData } from "@/lib/admin";
import { formatUGX } from "@/lib/money";
import { RunPayoutsButton } from "@/components/admin/RunPayoutsButton";

export default async function AdminOverview() {
  const d = await getAdminData();
  if (!d) return <p className="text-muted-foreground">Loading desk…</p>;
  const m = d.metrics;

  const cards = [
    { k: "Members total", v: m.members_total.toLocaleString("en-US") },
    { k: "Members today", v: m.members_today.toLocaleString("en-US") },
    { k: "Active cycles", v: m.active_cycles.toLocaleString("en-US") },
    { k: "Deposits received", v: formatUGX(m.deposits_received) },
    { k: "Withdrawals paid", v: formatUGX(m.withdrawals_paid) },
    { k: "Fees collected", v: formatUGX(m.fees_collected) },
    { k: "Returns paid", v: formatUGX(m.returns_paid) },
    { k: "Commission paid", v: formatUGX(m.commission_paid) },
    { k: "Wallet liability", v: formatUGX(m.wallet_liability) },
  ];

  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-lg font-bold">Metrics</h2>
        <RunPayoutsButton />
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {cards.map((c) => (
          <div key={c.k} className="card p-4">
            <p className="eyebrow">{c.k}</p>
            <p className="numeral text-lg">{c.v}</p>
          </div>
        ))}
      </div>

      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        <section className="card p-4">
          <p className="eyebrow mb-2">Pending deposits</p>
          <p className="numeral text-2xl">{d.deposits.length}</p>
        </section>
        <section className="card p-4">
          <p className="eyebrow mb-2">Pending withdrawals</p>
          <p className="numeral text-2xl">{d.withdrawals.length}</p>
        </section>
      </div>
    </div>
  );
}
