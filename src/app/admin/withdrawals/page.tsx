import { getAdminData } from "@/lib/admin";
import { formatStamp, formatUGX } from "@/lib/money";
import { ActionButton } from "@/components/admin/ActionButton";
import { payWithdrawal, disburseWithdrawal, failWithdrawal } from "@/app/admin/actions";

export default async function AdminWithdrawals() {
  const d = await getAdminData();
  const rows = d?.withdrawals ?? [];

  return (
    <div>
      <h2 className="mb-3 text-lg font-bold">Withdrawal queue</h2>
      <p className="mb-4 text-sm text-muted-foreground">
        The member&apos;s wallet was held at request time. Choose a settlement route: manual (mark paid after you
        send off-platform) or API (pay via Shashura). A failed payout auto-refunds.
      </p>

      {rows.length === 0 ? (
        <p className="card p-6 text-sm text-muted-foreground">No pending withdrawals.</p>
      ) : (
        <ul className="card divide-y divide-border">
          {rows.map((x: any) => (
            <li key={x.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
              <div>
                <p className="numeral">{formatUGX(x.amount)}</p>
                <p className="text-xs text-muted-foreground">
                  Net {formatUGX(x.net_amount)} · fee {formatUGX(x.fee)} · {x.phone}
                </p>
                <p className="text-xs text-muted-foreground">{formatStamp(x.created_at)}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <ActionButton action={payWithdrawal} fields={{ id: x.id }} label="Mark paid" tone="muted" />
                <ActionButton action={disburseWithdrawal} fields={{ id: x.id }} label="Pay via Shashura" tone="success" />
                <ActionButton action={failWithdrawal} fields={{ id: x.id, reason: "rejected by admin" }} label="Fail & refund" tone="danger" />
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
