"use client";

import { useActionState, useState } from "react";
import { transferToRecharge } from "@/app/actions/money";
import type { ActionResult } from "@/lib/money";
import { formatUGX } from "@/lib/money";

export function TransferForm({ available }: { available: number }) {
  const [state, formAction, pending] = useActionState<ActionResult | null, FormData>(transferToRecharge, null);
  const [amount, setAmount] = useState(0);

  return (
    <form action={formAction} className="card space-y-4 p-5">
      <div>
        <div className="mb-1 flex items-center justify-between">
          <label className="eyebrow">Amount</label>
          <button type="button" onClick={() => setAmount(Math.floor(available))} className="text-xs font-semibold text-accent">
            Use all
          </button>
        </div>
        <input
          name="amount"
          inputMode="numeric"
          value={amount || ""}
          onChange={(e) => setAmount(Number(e.target.value.replace(/[^0-9]/g, "")))}
          className="numeral w-full rounded-lg border border-border bg-background px-3 py-3 text-xl outline-none focus:ring-2 focus:ring-primary"
        />
      </div>

      {state && !state.ok && <p className="rounded-lg bg-danger/10 px-3 py-2 text-sm text-danger">{state.error}</p>}
      {state?.ok && <p className="rounded-lg bg-success/10 px-3 py-2 text-sm text-success">Transferred to recharge.</p>}

      <button
        type="submit"
        disabled={pending}
        className="w-full rounded-lg bg-primary px-4 py-3 font-semibold text-primary-foreground disabled:opacity-60"
      >
        {pending ? "Transferring…" : "Transfer to recharge"}
      </button>
      <p className="text-xs text-muted-foreground">Available: {formatUGX(available)}</p>
    </form>
  );
}
