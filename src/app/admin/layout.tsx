import Link from "next/link";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { isAdmin } from "@/lib/data";
import { signOut } from "@/app/actions/auth";

const NAV = [
  { href: "/admin", label: "Overview" },
  { href: "/admin/members", label: "Members" },
  { href: "/admin/deposits", label: "Deposits" },
  { href: "/admin/withdrawals", label: "Withdrawals" },
  { href: "/admin/plans", label: "Plans" },
  { href: "/admin/admins", label: "Admins" },
  { href: "/admin/settings", label: "Settings" },
  { href: "/admin/audit", label: "Audit" },
];

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const admin = await isAdmin();
  if (!admin) redirect("/");

  return (
    <div className="mx-auto min-h-screen w-full max-w-[900px] px-4 py-6">
      <header className="mb-6 flex items-center justify-between">
        <div>
          <p className="eyebrow">Operations desk</p>
          <h1 className="text-2xl font-bold">Zenqonix Admin</h1>
        </div>
        <div className="flex items-center gap-2">
          <Link href="/" className="rounded-lg border border-border px-3 py-2 text-sm">
            App
          </Link>
          <form action={signOut}>
            <button className="rounded-lg border border-border px-3 py-2 text-sm text-muted-foreground">
              Sign out
            </button>
          </form>
        </div>
      </header>

      <nav className="no-scrollbar mb-6 flex gap-2 overflow-x-auto">
        {NAV.map((n) => (
          <Link
            key={n.href}
            href={n.href}
            className="whitespace-nowrap rounded-full border border-border px-3 py-1.5 text-sm hover:bg-card"
          >
            {n.label}
          </Link>
        ))}
      </nav>

      {children}
    </div>
  );
}
