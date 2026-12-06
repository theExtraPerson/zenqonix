import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getDashboard } from "@/lib/data";
import { AppShell } from "@/components/shell/AppShell";
import { PageHeader } from "@/components/ui/PageHeader";
import { CopyButton, ShareButton } from "@/components/ui/CopyButton";
import { brand } from "@/lib/brand";
import { formatUGX } from "@/lib/money";

export default async function InvitePage() {
  const dash = await getDashboard();
  if (!dash) redirect("/login");
  const p = dash.profile;

  const h = await headers();
  const host = h.get("host") || "zeqonix.vercel.app";
  const proto = h.get("x-forwarded-proto") || "https";
  const inviteLink = `${proto}://${host}/invite/${p.referral_code}`;

  return (
    <AppShell name={p.name} referralCode={p.referral_code}>
      <PageHeader title="Invite friends" />

      <section className="card mb-4 p-5">
        <p className="eyebrow">My invite code</p>
        <div className="mt-1 flex items-center justify-between">
          <p className="numeral text-3xl tracking-widest">{p.referral_code}</p>
          <CopyButton value={p.referral_code} />
        </div>

        <p className="eyebrow mt-4">My invite link</p>
        <p className="mt-1 truncate text-sm text-muted-foreground">{inviteLink}</p>
        <div className="mt-2 flex gap-2">
          <ShareButton
            value={inviteLink}
            title={`Join ${brand.name}`}
            text={`Join me on ${brand.name} — use my code ${p.referral_code} when you sign up.`}
          />
          <CopyButton value={inviteLink} label="Copy link" />
        </div>
      </section>

      <section className="card mb-4 p-5">
        <h2 className="mb-3 text-lg font-bold">How commission works</h2>
        <ul className="space-y-3 text-sm">
          <li>
            <p className="font-semibold">L1 — {dash.rules.referral_rate_l1}%</p>
            <p className="text-muted-foreground">
              Paid when someone who used your code successfully activates a product.
            </p>
          </li>
          <li>
            <p className="font-semibold">L2 — {dash.rules.referral_rate_l2}%</p>
            <p className="text-muted-foreground">
              Paid when their invite invests, using that member&apos;s own code.
            </p>
          </li>
        </ul>
        <p className="mt-3 text-xs text-muted-foreground">
          Commission lands in your wallet only after that investment succeeds. A signup or a deposit does not pay
          it.
        </p>
      </section>

      <div className="card mb-4 grid grid-cols-3 gap-2 p-4 text-center text-sm">
        <div>
          <p className="eyebrow">Team size</p>
          <p className="numeral">{p.team_members}</p>
        </div>
        <div>
          <p className="eyebrow">Team volume</p>
          <p className="numeral">{formatUGX(p.team_volume)}</p>
        </div>
        <div>
          <p className="eyebrow">From team</p>
          <p className="numeral text-success">{formatUGX(p.referral_earned)}</p>
        </div>
      </div>

      <Link href="/team" className="card block p-4 text-sm">
        <p className="font-semibold">See my team</p>
        <p className="text-muted-foreground">Both levels, member by member</p>
      </Link>
    </AppShell>
  );
}
