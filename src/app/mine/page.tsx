import Link from "next/link";
import { redirect } from "next/navigation";
import { getDashboard, getPlans } from "@/lib/data";
import { AppShell } from "@/components/shell/AppShell";
import { formatUGX } from "@/lib/money";

const FEATURES = [
  { icon: "🤖", title: "Automated Mining", line: "Bots trade and mine for you, 24/7" },
  { icon: "📈", title: "Smart Trading", line: "Quantitative + qualitative, no guesswork" },
  { icon: "🛡", title: "Secure & Reliable", line: "Transparent, legit and reliable returns" },
  { icon: "🌐", title: "Global Platform", line: "Trade and earn from anywhere" },
  { icon: "💰", title: "Earn More", line: "Fixed daily returns you can plan around" },
  { icon: "∞", title: "Long-Term Benefits", line: "Built for lasting growth" },
];

export default async function MinePage() {
  const [dash, plans] = await Promise.all([getDashboard(), getPlans()]);
  if (!dash) redirect("/login");

  return (
    <AppShell name={dash.profile.name} referralCode={dash.profile.referral_code}>
      <h1 className="mb-4 text-2xl font-bold">Mine</h1>

      <p className="eyebrow">AI trading</p>
      <h2 className="mb-1 text-lg font-bold">Our trading products</h2>
      <p className="mb-4 text-sm text-muted-foreground">
        Powered by sentiment and algorithmic trading. We use artificial intelligence to analyze market sentiment
        and execute high-precision trades for you, 24/7.
      </p>

      {/* Comparison table */}
      <div className="card mb-5 overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border text-left">
              <th className="eyebrow px-3 py-2">Product</th>
              <th className="eyebrow px-3 py-2 text-right">Price</th>
              <th className="eyebrow px-3 py-2 text-right">Daily</th>
              <th className="eyebrow px-3 py-2 text-right">Days</th>
              <th className="eyebrow px-3 py-2 text-right">Total</th>
            </tr>
          </thead>
          <tbody>
            {plans.map((p) => (
              <tr key={p.slug} className="border-b border-border/60 last:border-0">
                <td className="px-3 py-2 font-semibold">{p.name}</td>
                <td className="px-3 py-2 text-right numeral">{p.amount.toLocaleString("en-US")}</td>
                <td className="px-3 py-2 text-right">{p.daily_return.toLocaleString("en-US")}</td>
                <td className="px-3 py-2 text-right">{p.duration_days}</td>
                <td className="px-3 py-2 text-right numeral text-success">
                  {(p.daily_return * p.duration_days).toLocaleString("en-US")}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Features */}
      <ul className="mb-5 space-y-3">
        {FEATURES.map((f) => (
          <li key={f.title} className="card flex items-center gap-3 p-4">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-muted text-lg">{f.icon}</span>
            <div>
              <p className="text-sm font-semibold">{f.title}</p>
              <p className="text-xs text-muted-foreground">{f.line}</p>
            </div>
          </li>
        ))}
      </ul>

      <div className="card p-5 text-center">
        <p className="numeral text-lg">Invest today</p>
        <p className="mt-1 text-sm text-muted-foreground">And let AI trade for you.</p>
        <Link
          href="/products"
          className="mt-4 inline-block rounded-lg bg-primary px-5 py-2.5 font-semibold text-primary-foreground"
        >
          See trading products
        </Link>
        <p className="mt-3 text-xs text-muted-foreground">Daily income credited at 9PM (21:00 EAT) · {formatUGX(5000)} minimum plan.</p>
      </div>
    </AppShell>
  );
}
