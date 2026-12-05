import { getAdminData } from "@/lib/admin";
import { formatStamp } from "@/lib/money";

const ACTION_LABEL: Record<string, string> = {
  confirm_deposit: "Confirmed deposit",
  reject_deposit: "Rejected deposit",
  pay_withdrawal: "Paid withdrawal",
  fail_withdrawal: "Failed withdrawal",
  adjust_wallet: "Adjusted wallet",
  ban: "Banned member",
  unban: "Unbanned member",
  upsert_plan: "Saved plan",
  set_setting: "Changed setting",
  grant_admin: "Granted admin",
  revoke_admin: "Revoked admin",
  run_payouts: "Ran payouts",
};

export default async function AdminAudit() {
  const d = await getAdminData();
  const rows = d?.audit ?? [];

  return (
    <div>
      <h2 className="mb-3 text-lg font-bold">Audit trail</h2>
      <p className="mb-4 text-sm text-muted-foreground">
        Append-only log of every admin mutation. Newest first, capped at the last 100 events.
      </p>

      {rows.length === 0 ? (
        <p className="card p-6 text-sm text-muted-foreground">No admin actions recorded yet.</p>
      ) : (
        <ul className="card divide-y divide-border">
          {rows.map((x: any) => (
            <li key={x.id} className="px-4 py-3">
              <div className="flex items-center justify-between gap-3">
                <p className="text-sm font-semibold">{ACTION_LABEL[x.action] ?? x.action}</p>
                <p className="whitespace-nowrap text-xs text-muted-foreground">{formatStamp(x.created_at)}</p>
              </div>
              <p className="text-xs text-muted-foreground">
                {x.target_type ? `${x.target_type}` : ""}
                {x.target_id ? ` · ${String(x.target_id).slice(0, 8)}` : ""}
                {x.note ? ` · ${x.note}` : ""}
              </p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
