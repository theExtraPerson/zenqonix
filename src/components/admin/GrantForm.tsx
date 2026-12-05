"use client";

import { useActionState } from "react";
import { grantAdmin } from "@/app/admin/actions";
import type { ActionResult } from "@/lib/money";

/** Grant admin access by username (server action → qm_admin_grant). */
export function GrantForm() {
  const [state, formAction, pending] = useActionState<ActionResult | null, FormData>(grantAdmin, null);

  return (
    <form action={formAction} className="flex gap-2">
      <input name="username" placeholder="username to promote" required className="input !mt-0" />
      <button
        disabled={pending}
        className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-60"
      >
        {pending ? "…" : "Grant admin"}
      </button>
      {state && !state.ok && <span className="self-center text-[11px] text-danger">{state.error}</span>}
      {state?.ok && <span className="self-center text-[11px] text-success">Granted</span>}
    </form>
  );
}
