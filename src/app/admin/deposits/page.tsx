import Link from "next/link";
import { getAdminData } from "@/lib/admin";
import { formatStamp, formatUGX } from "@/lib/money";
import { ActionButton } from "@/components/admin/ActionButton";
import { CheckStatus } from "@/components/admin/CheckStatus";
import { checkDepositStatus, confirmDeposit, rejectDeposit } from "@/app/admin/actions";

export default async function AdminDeposits() {
  const d = await getAdminData();
  const rows = d?.deposits ?? [];

  return (
    <div>
      <h2 className="mb-3 text-lg font-bold">Deposit queue</h2>
      <p className="mb-4 text-sm text-muted-foreground">
        Deposits settle automatically via the signed gateway callback. Confirm/Reject here is the fallback for
        bank transfers, dead attempts and amount mismatches.
      </p>

      {rows.length === 0 ? (
        <p className="card p-6 text-sm text-muted-foreground">No pending deposits.</p>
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
                  <p className="text-xs text-muted-foreground">{formatStamp(x.created_at)}</p>
                </div>
                <div className="flex gap-2">
                  <ActionButton
                    action={confirmDeposit}
                    fields={{ id: x.id }}
                    label="Confirm"
                    tone="success"
                    confirmText={`Credit ${formatUGX(x.amount)} to this member's recharge wallet?`}
                  />
                  <ActionButton
                    action={rejectDeposit}
                    fields={{ id: x.id, reason: "rejected by admin" }}
                    label="Reject"
                    tone="danger"
                    confirmText="Reject this deposit? The member will not be credited."
                  />
                </div>
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <CheckStatus action={checkDepositStatus} id={x.id} />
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
