import { getAdminData } from "@/lib/admin";
import { formatStamp } from "@/lib/money";
import { ActionButton } from "@/components/admin/ActionButton";
import { GrantForm } from "@/components/admin/GrantForm";
import { revokeAdmin } from "@/app/admin/actions";

export default async function AdminAdmins() {
  const d = await getAdminData();
  const rows = d?.admins ?? [];

  return (
    <div>
      <h2 className="mb-3 text-lg font-bold">Admins</h2>
      <p className="mb-4 text-sm text-muted-foreground">
        Membership in this list <em>is</em> admin access. Grant by username; you cannot revoke yourself or the
        last remaining admin.
      </p>

      <div className="mb-4">
        <GrantForm />
      </div>

      <ul className="card divide-y divide-border">
        {rows.map((a: any) => (
          <li key={a.user_id} className="flex items-center justify-between gap-3 px-4 py-3">
            <div>
              <p className="font-semibold">{a.name ?? "—"}</p>
              <p className="text-xs text-muted-foreground">
                @{a.username ?? "—"} · granted {formatStamp(a.created_at)}
              </p>
            </div>
            <ActionButton action={revokeAdmin} fields={{ user_id: a.user_id }} label="Revoke" tone="danger" />
          </li>
        ))}
        {rows.length === 0 && <li className="px-4 py-4 text-sm text-muted-foreground">No admins.</li>}
      </ul>
    </div>
  );
}
