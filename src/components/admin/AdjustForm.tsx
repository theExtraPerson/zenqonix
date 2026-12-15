"use client";

import { useActionState, useEffect, useState } from "react";
import { adjustWallet } from "@/app/admin/actions";
import { formatUGX, type ActionResult } from "@/lib/money";

const QUICK = [5000, 10000, 50000];

/**
 * Admin wallet adjustment: pick a wallet (available/recharge), enter a signed
 * amount (negative = debit), give a reason, review, then confirm. The review
 * step makes accidental money movement hard.
 */
export function AdjustForm({ userId, name }: { userId: string; name: string }) {
  const [open, setOpen] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [wallet, setWallet] = useState<"available" | "recharge">("available");
  const [delta, setDelta] = useState<number | null>(null);
  const [reason, setReason] = useState("");
  const [state, formAction, pending] = useActionState<ActionResult | null, FormData>(adjustWallet, null);

  // Close and reset after a successful adjustment.
  useEffect(() => {
    if (state?.ok) {
      const t = setTimeout(() => {
        setOpen(false);
        setConfirming(false);
        setDelta(null);
        setReason("");
      }, 900);
      return () => clearTimeout(t);
    }
  }, [state]);

  const credit = (delta ?? 0) >= 0;
  const abs = Math.abs(delta ?? 0);

  return (
    <div>
      <button onClick={() => setOpen((o) => !o)} className="text-xs font-semibold text-accent">
        {open ? "Close" : "Adjust wallet"}
      </button>

      {open && !confirming && (
        <div className="mt-2 space-y-2">
          <div className="flex flex-wrap gap-2">
            <select
              value={wallet}
              onChange={(e) => setWallet(e.target.value as "available" | "recharge")}
              className="input !mt-0 !py-1.5 text-xs"
              aria-label="Wallet"
            >
              <option value="available">Available wallet</option>
              <option value="recharge">Recharge wallet</option>
            </select>
            <input
              type="number"
              inputMode="numeric"
              placeholder="± amount"
              value={delta ?? ""}
              onChange={(e) => setDelta(e.target.value === "" ? null : Number(e.target.value))}
              className="input !mt-0 w-28 !py-1.5 text-xs"
            />
            <input
              placeholder="Reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="input !mt-0 flex-1 !py-1.5 text-xs"
            />
            <button
              type="button"
              disabled={!delta || abs <= 0 || reason.trim() === ""}
              onClick={() => setConfirming(true)}
              className="rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground disabled:opacity-50"
            >
              Review
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            {QUICK.map((q) => (
              <span key={q} className="flex gap-1">
                <button
                  type="button"
                  onClick={() => setDelta((d) => (d ?? 0) + q)}
                  className="rounded-full border border-border px-2.5 py-0.5 text-[11px] text-success hover:bg-muted"
                >
                  +{q.toLocaleString("en-US")}
                </button>
                <button
                  type="button"
                  onClick={() => setDelta((d) => (d ?? 0) - q)}
                  className="rounded-full border border-border px-2.5 py-0.5 text-[11px] text-danger hover:bg-muted"
                >
                  −{q.toLocaleString("en-US")}
                </button>
              </span>
            ))}
          </div>
        </div>
      )}

      {open && confirming && (
        <form action={formAction} className="mt-2 rounded-lg border border-border p-3">
          <input type="hidden" name="user_id" value={userId} />
          <input type="hidden" name="wallet" value={wallet} />
          <input type="hidden" name="delta" value={delta ?? 0} />
          <input type="hidden" name="reason" value={reason} />
          <p className="text-xs">
            {credit ? "Credit" : "Debit"}{" "}
            <span className={credit ? "font-bold text-success" : "font-bold text-danger"}>
              {formatUGX(abs)}
            </span>{" "}
            {wallet === "recharge" ? "to the recharge wallet" : "to the available wallet"} of{" "}
            <span className="font-bold">{name}</span> — reason: <span className="italic">{reason}</span>
          </p>
          <div className="mt-2 flex items-center gap-2">
            <button
              type="submit"
              disabled={pending}
              className="rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground disabled:opacity-60"
            >
              {pending ? "Applying…" : "Confirm"}
            </button>
            <button
              type="button"
              onClick={() => setConfirming(false)}
              className="rounded-lg border border-border px-3 py-1.5 text-xs text-muted-foreground"
            >
              Back
            </button>
            {state && !state.ok && <span className="text-[11px] text-danger">{state.error}</span>}
            {state?.ok && <span className="text-[11px] text-success">Done — wallet updated</span>}
          </div>
        </form>
      )}
    </div>
  );
}
