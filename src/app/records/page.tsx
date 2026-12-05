import { redirect } from "next/navigation";
import { getDashboard } from "@/lib/data";
import { AppShell } from "@/components/shell/AppShell";
import { PageHeader } from "@/components/ui/PageHeader";
import { RecordsView } from "@/components/wallet/RecordsView";

export default async function RecordsPage() {
  const dash = await getDashboard();
  if (!dash) redirect("/login");

  return (
    <AppShell name={dash.profile.name} referralCode={dash.profile.referral_code}>
      <PageHeader title="Records" back="/me" />
      <RecordsView
        transactions={dash.transactions}
        deposits={dash.deposits}
        withdrawals={dash.withdrawals}
      />
    </AppShell>
  );
}
