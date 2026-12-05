import { getAdminData } from "@/lib/admin";
import { formatStamp, formatUGX } from "@/lib/money";
import { ActionButton } from "@/components/admin/ActionButton";
import { confirmDeposit, rejectDeposit } from "@/app/admin/actions";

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
            <li key={x.id} className="flex items-center justify-between gap-3 px-4 py-3">
              <div>
                <p className="numeral">{formatUGX(x.amount)}</p>
                <p className="text-xs text-muted-foreground">
                  {x.phone} · {x.network} · {formatStamp(x.created_at)}
                </p>
              </div>
              <div className="flex gap-2">
                <ActionButton action={confirmDeposit} fields={{ id: x.id }} label="Confirm" tone="success" />
                <ActionButton action={rejectDeposit} fields={{ id: x.id, reason: "rejected by admin" }} label="Reject" tone="danger" />
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
