"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { claimCheckin } from "@/app/actions/money";
import { formatUGX } from "@/lib/money";

/** 7-day check-in strip. Claim is replay-safe per platform day (enforced in SQL). */
export function CheckinStrip({
  claimedToday,
  streak,
  bonus,
}: {
  claimedToday: boolean;
  streak: number;
  bonus: number;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  if (bonus <= 0) return null;

  async function onClaim() {
    if (claimedToday || busy) return;
    setBusy(true);
    const res = await claimCheckin();
    setBusy(false);
    if (!res.ok) setMsg(res.error);
    else {
      setMsg(`Claimed ${formatUGX(bonus)}`);
      router.refresh();
    }
  }

  const boxes = Array.from({ length: 7 }, (_, i) => i < (streak % 7 === 0 && streak > 0 ? 7 : streak % 7));

  return (
    <section className="card mt-4 p-4">
      <div className="mb-3 flex items-center justify-between">
        <p className="eyebrow">Daily check-in</p>
        <span className="text-xs text-muted-foreground">Streak {streak}</span>
      </div>
      <div className="mb-3 grid grid-cols-7 gap-1.5">
        {boxes.map((done, i) => (
          <div
            key={i}
            className={
              "grid aspect-square place-items-center rounded-lg text-[10px] font-bold " +
              (done ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground")
            }
          >
            {i + 1}
          </div>
        ))}
      </div>
      <button
        onClick={onClaim}
        disabled={claimedToday || busy}
        className="w-full rounded-lg bg-gold px-4 py-2.5 text-sm font-bold text-black disabled:opacity-50"
      >
        {claimedToday ? "Claimed today" : `Claim ${formatUGX(bonus)}`}
      </button>
      {msg && <p className="mt-2 text-center text-xs text-muted-foreground">{msg}</p>}
    </section>
  );
}
