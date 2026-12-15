import Link from "next/link";
import { notFound } from "next/navigation";
import { memberDetail } from "@/lib/admin";
import { formatStamp, formatUGX } from "@/lib/money";
import { AdjustForm } from "@/components/admin/AdjustForm";
import { ActionButton } from "@/components/admin/ActionButton";
import { setBanned } from "@/app/admin/actions";

export default async function AdminMemberDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const d = await memberDetail(id);
  if (!d?.profile) notFound();

  const p = d.profile;
  const investments = d.investments ?? [];
  const transactions = d.transactions ?? [];
  const downline = d.downline ?? [];

  return (
    <div>
      <Link href="/admin/members" className="text-xs font-semibold text-accent">
        ← All members
      </Link>

      <div className="card mt-3 p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold">
              {p.name} {p.is_banned && <span className="text-xs text-danger">· banned</span>}
            </h2>
            <p className="text-xs text-muted-foreground">
              @{p.username ?? "—"} · code {p.referral_code} · joined {formatStamp(p.created_at)}
            </p>
          </div>
          <ActionButton
            action={setBanned}
            fields={{ user_id: p.user_id, banned: p.is_banned ? "false" : "true" }}
            label={p.is_banned ? "Unban" : "Ban"}
            tone={p.is_banned ? "success" : "danger"}
            confirmText={p.is_banned ? `Unban ${p.name}?` : `Ban ${p.name}? They lose access to everything.`}
          />
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
          <div className="rounded-lg bg-muted p-3">
            <p className="eyebrow">Recharge</p>
            <p className="numeral font-semibold">{formatUGX(p.recharge_balance)}</p>
          </div>
          <div className="rounded-lg bg-muted p-3">
            <p className="eyebrow">Available</p>
            <p className="numeral font-semibold">{formatUGX(p.available_balance)}</p>
          </div>
          <div className="rounded-lg bg-muted p-3">
            <p className="eyebrow">Invested</p>
            <p className="numeral font-semibold">{formatUGX(p.total_invested)}</p>
          </div>
          <div className="rounded-lg bg-muted p-3">
            <p className="eyebrow">Earned</p>
            <p className="numeral font-semibold">{formatUGX(p.total_earned)}</p>
          </div>
          <div className="rounded-lg bg-muted p-3">
            <p className="eyebrow">Deposited</p>
            <p className="numeral font-semibold">{formatUGX(p.deposited_total)}</p>
          </div>
          <div className="rounded-lg bg-muted p-3">
            <p className="eyebrow">Withdrawn</p>
            <p className="numeral font-semibold">{formatUGX(p.withdrawn_total)}</p>
          </div>
        </div>

        <div className="mt-4">
          <AdjustForm userId={p.user_id} name={p.name} />
        </div>
      </div>

      <div className="card mt-4 p-4">
        <p className="eyebrow mb-2">Active & recent products</p>
        {investments.length === 0 ? (
          <p className="text-sm text-muted-foreground">No products activated.</p>
        ) : (
          <ul className="divide-y divide-border">
            {investments.slice(0, 10).map((i: any) => (
              <li key={i.id} className="flex items-center justify-between py-2 text-sm">
                <div>
                  <p className="font-semibold">{i.plan_name}</p>
                  <p className="text-xs text-muted-foreground">
                    {i.status} · day {i.days_paid}/{i.duration_days} · started {formatStamp(i.started_at)}
                  </p>
                </div>
                <span className="numeral">{formatUGX(i.amount)}</span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="card mt-4 p-4">
        <p className="eyebrow mb-2">Recent transactions</p>
        {transactions.length === 0 ? (
          <p className="text-sm text-muted-foreground">No transactions.</p>
        ) : (
          <ul className="divide-y divide-border">
            {transactions.slice(0, 15).map((t: any) => (
              <li key={t.id} className="flex items-center justify-between py-2 text-sm">
                <div>
                  <p className="font-semibold">{t.label}</p>
                  <p className="text-xs text-muted-foreground">
                    {t.type} · {t.reference} · {formatStamp(t.created_at)}
                  </p>
                </div>
                <span className={"numeral " + (t.direction === "in" ? "text-success" : "text-danger")}>
                  {t.direction === "in" ? "+" : "−"}
                  {formatUGX(t.amount)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="card mt-4 p-4">
        <p className="eyebrow mb-2">Direct team ({downline.length})</p>
        {downline.length === 0 ? (
          <p className="text-sm text-muted-foreground">No one invited yet.</p>
        ) : (
          <ul className="divide-y divide-border">
            {downline.map((m: any) => (
              <li key={m.user_id} className="flex items-center justify-between py-2 text-sm">
                <Link href={`/admin/members/${m.user_id}`} className="font-semibold text-accent">
                  {m.name}
                </Link>
                <span className="text-xs text-muted-foreground">{formatStamp(m.created_at)}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
