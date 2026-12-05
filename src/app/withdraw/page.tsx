import { redirect } from "next/navigation";
import { getDashboard } from "@/lib/data";
import { AppShell } from "@/components/shell/AppShell";
import { PageHeader } from "@/components/ui/PageHeader";
import { WithdrawForm } from "@/components/wallet/WithdrawForm";
import { formatUGX, isWithdrawalWindowOpen } from "@/lib/money";

export default async function WithdrawPage() {
  const dash = await getDashboard();
  if (!dash) redirect("/login");
  const p = dash.profile;
  const open = isWithdrawalWindowOpen(dash.rules.withdrawal_opens_at, dash.rules.withdrawal_closes_at);

  return (
    <AppShell name={p.name} referralCode={p.referral_code}>
      <PageHeader title="Withdraw" />

      <div className="card mb-4 p-4">
        <p className="eyebrow">Available to withdraw</p>
        <p className="numeral text-2xl">{formatUGX(p.available_balance)}</p>
        {p.on_hold > 0 && (
          <p className="mt-1 text-xs text-muted-foreground">
            {formatUGX(p.on_hold)} is held by a withdrawal already in progress.
          </p>
        )}
      </div>

      {!p.can_withdraw ? (
        <div className="card p-5 text-sm">
          <p className="font-semibold">Activate a product before you withdraw.</p>
          <p className="mt-1 text-muted-foreground">
            A deposit bonus or referral credit can&apos;t be cashed out until you fund a plan. Once you
            invest, withdrawals unlock permanently.
          </p>
        </div>
      ) : (
        <WithdrawForm rules={dash.rules} available={p.available_balance} open={open} />
      )}
    </AppShell>
  );
}
