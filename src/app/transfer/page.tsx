import { redirect } from "next/navigation";
import { getDashboard } from "@/lib/data";
import { AppShell } from "@/components/shell/AppShell";
import { PageHeader } from "@/components/ui/PageHeader";
import { TransferForm } from "@/components/wallet/TransferForm";
import { formatUGX } from "@/lib/money";

export default async function TransferPage() {
  const dash = await getDashboard();
  if (!dash) redirect("/login");
  const p = dash.profile;

  return (
    <AppShell name={p.name} referralCode={p.referral_code}>
      <PageHeader title="Transfer" />

      <div className="mb-4 grid grid-cols-2 gap-3">
        <div className="card p-4">
          <p className="eyebrow">Available</p>
          <p className="numeral text-xl">{formatUGX(p.available_balance)}</p>
        </div>
        <div className="card p-4">
          <p className="eyebrow">Recharge</p>
          <p className="numeral text-xl">{formatUGX(p.recharge_balance)}</p>
        </div>
      </div>

      <p className="mb-4 text-sm text-muted-foreground">
        Move earnings into the recharge wallet. Products are activated from recharge. Withdrawals stay on the
        available balance.
      </p>

      <TransferForm available={p.available_balance} />
    </AppShell>
  );
}
