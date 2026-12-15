"use client";

import { useActionState, useState } from "react";
import { createDeposit } from "@/app/actions/money";
import type { ActionResult } from "@/lib/money";
import type { MoneyRules } from "@/lib/supabase/config";
import { formatUGX } from "@/lib/money";

const QUICK_AMOUNTS = [5000, 10000, 20000, 50000];

export function DepositForm({ rules }: { rules: MoneyRules }) {
  const [state, formAction, pending] = useActionState<ActionResult | null, FormData>(createDeposit, null);
  const [amount, setAmount] = useState(0);
  // Chips must respect the live min/max so nobody taps a doomed amount.
  const chips = QUICK_AMOUNTS.filter(
    (c) => c >= rules.min_deposit && c <= rules.max_deposit,
  );
  if (!chips.includes(rules.min_deposit) && rules.min_deposit <= rules.max_deposit) {
    chips.unshift(rules.min_deposit);
  }

  return (
    <form action={formAction} className="card space-y-4 p-5">
      <div>
        <label className="eyebrow mb-1 block">Amount</label>
        <input
          name="amount"
          inputMode="numeric"
          value={amount || ""}
          onChange={(e) => setAmount(Number(e.target.value.replace(/[^0-9]/g, "")))}
          placeholder={String(rules.min_deposit)}
          className="numeral w-full rounded-lg border border-border bg-background px-3 py-3 text-xl outline-none focus:ring-2 focus:ring-primary"
        />
        <p className="mt-1 text-xs text-muted-foreground">
          Minimum {formatUGX(rules.min_deposit)}. Maximum {formatUGX(rules.max_deposit)}.
        </p>
        <div className="mt-2 flex flex-wrap gap-2">
          {chips.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setAmount(c)}
              className="rounded-full border border-border px-3 py-1 text-xs hover:bg-muted"
            >
              {c.toLocaleString("en-US")}
            </button>
          ))}
        </div>
      </div>

      <div>
        <label className="eyebrow mb-1 block">Mobile money number</label>
        <input
          name="phone"
          required
          inputMode="tel"
          placeholder="07XX XXX XXX"
          className="w-full rounded-lg border border-border bg-background px-3 py-2.5 outline-none focus:ring-2 focus:ring-primary"
        />
        <p className="mt-1 text-xs text-muted-foreground">MTN or Airtel Uganda.</p>
      </div>

      <div>
        <label className="eyebrow mb-1 block">Network</label>
        <select
          name="network"
          className="w-full rounded-lg border border-border bg-background px-3 py-2.5 outline-none focus:ring-2 focus:ring-primary"
        >
          <option value="mtn">MTN MoMo</option>
          <option value="at">Airtel Money</option>
        </select>
      </div>

      {state && !state.ok && <p className="rounded-lg bg-danger/10 px-3 py-2 text-sm text-danger">{state.error}</p>}
      {state?.ok && (
        <p className="rounded-lg bg-success/10 px-3 py-2 text-sm text-success">
          {(state.data as { simulated?: boolean } | undefined)?.simulated
            ? "Deposit recorded — no payment prompt was sent. Send your payment proof to support and your wallet will be credited once it is confirmed."
            : "Approve the mobile money prompt on your phone to complete the top-up."}
        </p>
      )}

      <button
        type="submit"
        disabled={pending}
        className="w-full rounded-lg bg-primary px-4 py-3 font-semibold text-primary-foreground disabled:opacity-60"
      >
        {pending ? "Sending prompt…" : "Deposit now"}
      </button>

      <p className="text-xs text-muted-foreground">
        Deposits are automatic. Your wallet is credited only after the mobile money payment is confirmed.
      </p>
    </form>
  );
}
