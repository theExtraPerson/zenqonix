import Link from "next/link";
import { getAdminData } from "@/lib/admin";
import { formatStamp, formatUGX } from "@/lib/money";
import { ActionButton } from "@/components/admin/ActionButton";
import { CheckStatus } from "@/components/admin/CheckStatus";
import { checkWithdrawalStatus, disburseWithdrawal, failWithdrawal, payWithdrawal } from "@/app/admin/actions";

export default async function AdminWithdrawals() {
  const d = await getAdminData();
  const rows = d?.withdrawals ?? [];

  return (
    <div>
      <h2 className="mb-3 text-lg font-bold">Withdrawal queue</h2>
      <p className="mb-4 text-sm text-muted-foreground">
        The member&apos;s wallet was held at request time. Choose a settlement route: manual (mark paid after you
        send off-platform) or API (pay via Marz Pay). A failed payout auto-refunds.
      </p>

      {rows.length === 0 ? (
        <p className="card p-6 text-sm text-muted-foreground">No pending withdrawals.</p>
      ) : (
        <ul className="card divide-y divide-border">
          {rows.map((x: any) => (
            <li key={x.id} className="px-4 py-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="numeral font-semibold">{formatUGX(x.amount)}</p>
                  <p className="text-xs text-muted-foreground">
                    {x.member_name ? (
                      <Link href={`/admin/members/${x.user_id}`} className="font-semibold text-accent">
                        {x.member_name}
                      </Link>
                    ) : (
                      <span>Unknown member</span>
                    )}
                    {x.member_username ? ` · @${x.member_username}` : ""} · {x.phone} · {x.network}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Net {formatUGX(x.net_amount)} · fee {formatUGX(x.fee)} · available{" "}
                    {formatUGX(x.member_available ?? 0)}
                  </p>
                  <p className="text-xs text-muted-foreground">{formatStamp(x.created_at)}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <ActionButton
                    action={payWithdrawal}
                    fields={{ id: x.id }}
                    label="Mark paid"
                    tone="muted"
                    confirmText={`Mark ${formatUGX(x.amount)} to ${x.phone} as paid off-platform?`}
                  />
                  <ActionButton
                    action={disburseWithdrawal}
                    fields={{ id: x.id }}
                    label="Pay via Marz Pay"
                    tone="success"
                    confirmText={`Send ${formatUGX(x.net_amount)} to ${x.phone} via Marz Pay now?`}
                  />
                  <ActionButton
                    action={failWithdrawal}
                    fields={{ id: x.id, reason: "rejected by admin" }}
                    label="Fail & refund"
                    tone="danger"
                    confirmText={`Fail this withdrawal and refund ${formatUGX(x.amount)} to the member?`}
                  />
                </div>
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <CheckStatus action={checkWithdrawalStatus} id={x.id} />
                {x.gateway_state && (
                  <span className="text-[11px] text-muted-foreground">gateway: {x.gateway_state}</span>
                )}
                {x.tid && <span className="text-[11px] text-muted-foreground">tid: {String(x.tid).slice(0, 16)}…</span>}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
