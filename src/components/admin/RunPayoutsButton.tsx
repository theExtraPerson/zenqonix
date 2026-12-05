"use client";

import { useState } from "react";
import { runPayouts } from "@/app/admin/actions";

export function RunPayoutsButton() {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  async function go() {
    setBusy(true);
    const res = await runPayouts();
    setBusy(false);
    setMsg(res.ok ? "Payout loop ran." : res.error);
  }
  return (
    <div className="flex items-center gap-2">
      <button
        onClick={go}
        disabled={busy}
        className="rounded-lg bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-60"
      >
        {busy ? "Running…" : "Run daily payouts"}
      </button>
      {msg && <span className="text-xs text-muted-foreground">{msg}</span>}
    </div>
  );
}
