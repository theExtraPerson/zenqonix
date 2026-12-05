"use client";

import { useActionState, useState } from "react";
import { adjustWallet } from "@/app/admin/actions";
import type { ActionResult } from "@/lib/money";

export function AdjustForm({ userId, name }: { userId: string; name: string }) {
  const [open, setOpen] = useState(false);
  const [state, formAction, pending] = useActionState<ActionResult | null, FormData>(adjustWallet, null);

  return (
    <div>
      <button onClick={() => setOpen((o) => !o)} className="text-xs font-semibold text-accent">
        {open ? "Close" : "Adjust wallet"}
      </button>
      {open && (
        <form action={formAction} className="mt-2 flex gap-2">
          <input type="hidden" name="user_id" value={userId} />
          <input name="delta" type="number" placeholder={`± for ${name}`} required className="input !mt-0" />
          <input name="reason" placeholder="Reason" required className="input !mt-0" />
          <button
            disabled={pending}
            className="rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground disabled:opacity-60"
          >
            {pending ? "…" : "Apply"}
          </button>
          {state && !state.ok && <span className="text-[11px] text-danger">{state.error}</span>}
          {state?.ok && <span className="text-[11px] text-success">Done</span>}
        </form>
      )}
    </div>
  );
}
