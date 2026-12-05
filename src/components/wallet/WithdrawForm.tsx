"use client";

import { useActionState, useState } from "react";
import { createWithdrawal } from "@/app/actions/money";
import type { ActionResult } from "@/lib/money";
import type { MoneyRules } from "@/lib/supabase/config";
import { formatUGX } from "@/lib/money";

export function WithdrawForm({
  rules,
  available,
  open,
}: {
  rules: MoneyRules;
  available: number;
  open: boolean;
}) {
  const [state, formAction, pending] = useActionState<ActionResult | null, FormData>(createWithdrawal, null);
  const [amount, setAmount] = useState(0);

  const fee = Math.round((amount * rules.withdrawal_fee_percent) / 100);
  const net = amount - fee;

  return (
    <form action={formAction} className="card space-y-4 p-5">
      <div className="flex items-center justify-between text-sm">
        <span className="eyebrow">Withdrawal window</span>
        <span className={open ? "text-success" : "text-danger"}>
          {open
            ? `Open now · ${rules.withdrawal_opens_at} – ${rules.withdrawal_closes_at}`
            : `Closed · open ${rules.withdrawal_opens_at} – ${rules.withdrawal_closes_at}`}
        </span>
      </div>

      <div>
        <div className="mb-1 flex items-center justify-between">
          <label className="eyebrow">Amount</label>
          <button
            type="button"
            onClick={() => setAmount(Math.floor(available))}
            className="text-xs font-semibold text-accent"
          >
            Use all
          </button>
        </div>
        <input
          name="amount"
          inputMode="numeric"
          value={amount || ""}
          onChange={(e) => setAmount(Number(e.target.value.replace(/[^0-9]/g, "")))}
          placeholder={String(rules.min_withdrawal)}
          className="numeral w-full rounded-lg border border-border bg-background px-3 py-3 text-xl outline-none focus:ring-2 focus:ring-primary"
        />
        <p className="mt-1 text-xs text-muted-foreground">Minimum {formatUGX(rules.min_withdrawal)}.</p>
      </div>

      <div>
        <label className="eyebrow mb-1 block">Receiving number</label>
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

      <div className="rounded-lg bg-muted p-3 text-sm">
        <div className="flex justify-between">
          <span className="text-muted-foreground">You request</span>
          <span className="numeral">{formatUGX(amount)}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-muted-foreground">Fee ({rules.withdrawal_fee_percent}%)</span>
          <span className="text-danger">−{formatUGX(fee)}</span>
        </div>
        <div className="mt-1 flex justify-between border-t border-border pt-1">
          <span className="font-semibold">You receive</span>
          <span className="numeral text-success">{formatUGX(Math.max(0, net))}</span>
        </div>
      </div>

      <p className="text-xs text-muted-foreground">
        An admin reviews this request and sends the money to your phone.
      </p>

      {state && !state.ok && <p className="rounded-lg bg-danger/10 px-3 py-2 text-sm text-danger">{state.error}</p>}
      {state?.ok && (
        <p className="rounded-lg bg-success/10 px-3 py-2 text-sm text-success">
          Withdrawal requested. It will be paid after review.
        </p>
      )}

      <button
        type="submit"
        disabled={pending || !open}
        className="w-full rounded-lg bg-primary px-4 py-3 font-semibold text-primary-foreground disabled:opacity-60"
      >
        {pending ? "Submitting…" : "Request withdrawal"}
      </button>
    </form>
  );
}
