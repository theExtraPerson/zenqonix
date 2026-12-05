import { redirect } from "next/navigation";
import { getDashboard } from "@/lib/data";
import { AppShell } from "@/components/shell/AppShell";
import { PageHeader } from "@/components/ui/PageHeader";
import { DepositForm } from "@/components/wallet/DepositForm";
import { formatUGX } from "@/lib/money";

export default async function DepositPage() {
  const dash = await getDashboard();
  if (!dash) redirect("/login");

  return (
    <AppShell name={dash.profile.name} referralCode={dash.profile.referral_code}>
      <PageHeader title="Recharge" />
      <div className="card mb-4 p-4">
        <p className="eyebrow">Recharge wallet</p>
        <p className="numeral text-2xl">{formatUGX(dash.profile.recharge_balance)}</p>
      </div>
      <DepositForm rules={dash.rules} />
    </AppShell>
  );
}
