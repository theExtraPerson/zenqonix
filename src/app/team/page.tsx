import { redirect } from "next/navigation";
import { getDashboard } from "@/lib/data";
import { AppShell } from "@/components/shell/AppShell";
import { PageHeader } from "@/components/ui/PageHeader";
import { TeamView } from "@/components/team/TeamView";
import { formatUGX } from "@/lib/money";

export default async function TeamPage() {
  const dash = await getDashboard();
  if (!dash) redirect("/login");
  const p = dash.profile;

  return (
    <AppShell name={p.name} referralCode={p.referral_code}>
      <PageHeader title="My team" />

      <section className="balance-hero mb-4 p-5 text-white">
        <p className="numeral text-2xl">{p.team_members} members registered under you</p>
        <p className="mt-1 text-sm text-white/80">
          Level 1 and level 2, including people who have not invested yet.
        </p>
        <div className="mt-4 grid grid-cols-3 gap-2 border-t border-white/20 pt-3 text-center">
          <div>
            <p className="eyebrow text-white/70">Members</p>
            <p className="numeral">{p.team_members}</p>
          </div>
          <div>
            <p className="eyebrow text-white/70">Invested</p>
            <p className="numeral">{formatUGX(p.team_volume)}</p>
          </div>
          <div>
            <p className="eyebrow text-white/70">From team</p>
            <p className="numeral">{formatUGX(p.referral_earned)}</p>
          </div>
        </div>
      </section>

      <p className="mb-4 text-xs text-muted-foreground">
        Level 1 pays {dash.rules.referral_rate_l1}% and level 2 pays {dash.rules.referral_rate_l2}% of every
        successful deposit your referee makes. Commission lands the moment the deposit is confirmed.
      </p>

      <TeamView team={dash.team} rateL1={dash.rules.referral_rate_l1} rateL2={dash.rules.referral_rate_l2} />
    </AppShell>
  );
}
