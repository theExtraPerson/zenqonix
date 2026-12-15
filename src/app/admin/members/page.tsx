import Link from "next/link";
import { searchMembers } from "@/lib/admin";
import { formatUGX } from "@/lib/money";
import { ActionButton } from "@/components/admin/ActionButton";
import { AdjustForm } from "@/components/admin/AdjustForm";
import { setBanned } from "@/app/admin/actions";

export default async function AdminMembers({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q = "" } = await searchParams;
  const rows = await searchMembers(q);

  return (
    <div>
      <h2 className="mb-3 text-lg font-bold">Members</h2>

      <form className="mb-4 flex gap-2">
        <input name="q" defaultValue={q} placeholder="Search name, username or code" className="input !mt-0" />
        <button className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground">Search</button>
      </form>

      <ul className="card divide-y divide-border">
        {rows.map((m: any) => (
          <li key={m.user_id} className="px-4 py-3">
            <div className="flex items-center justify-between">
              <div>
                <p className="font-semibold">
                  <Link href={`/admin/members/${m.user_id}`} className="text-accent">
                    {m.name}
                  </Link>{" "}
                  {m.is_banned && <span className="text-xs text-danger">· banned</span>}
                </p>
                <p className="text-xs text-muted-foreground">
                  @{m.username ?? "—"} · code {m.referral_code}
                </p>
                <p className="text-xs text-muted-foreground">
                  Recharge {formatUGX(m.recharge_balance)} · Available {formatUGX(m.available_balance)} · Invested{" "}
                  {formatUGX(m.total_invested)}
                </p>
              </div>
              <ActionButton
                action={setBanned}
                fields={{ user_id: m.user_id, banned: m.is_banned ? "false" : "true" }}
                label={m.is_banned ? "Unban" : "Ban"}
                tone={m.is_banned ? "success" : "danger"}
              />
            </div>
            <div className="mt-2">
              <AdjustForm userId={m.user_id} name={m.name} />
            </div>
          </li>
        ))}
        {rows.length === 0 && <li className="px-4 py-4 text-sm text-muted-foreground">No members found.</li>}
      </ul>
    </div>
  );
}
