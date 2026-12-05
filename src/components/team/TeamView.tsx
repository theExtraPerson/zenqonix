"use client";

import { useState } from "react";
import { formatStamp, formatUGX } from "@/lib/money";
import type { TeamMemberRow } from "@/lib/types";

export function TeamView({ team, rateL1, rateL2 }: { team: TeamMemberRow[]; rateL1: number; rateL2: number }) {
  const [level, setLevel] = useState<1 | 2>(1);
  const rows = team.filter((m) => m.level === level);

  const l1 = team.filter((m) => m.level === 1);
  const l2 = team.filter((m) => m.level === 2);
  const investedInLevel = rows.reduce((s, m) => s + Number(m.invested_amount), 0);
  const earnedInLevel = rows.reduce((s, m) => s + Number(m.commission), 0);

  return (
    <div>
      <div className="mb-3 grid grid-cols-2 gap-2">
        <button
          onClick={() => setLevel(1)}
          className={
            "rounded-xl border p-3 text-left " +
            (level === 1 ? "border-primary bg-primary/10" : "border-border")
          }
        >
          <p className="text-sm font-semibold">Level 1 · {rateL1}%</p>
          <p className="text-xs text-muted-foreground">{l1.length} members</p>
        </button>
        <button
          onClick={() => setLevel(2)}
          className={
            "rounded-xl border p-3 text-left " +
            (level === 2 ? "border-primary bg-primary/10" : "border-border")
          }
        >
          <p className="text-sm font-semibold">Level 2 · {rateL2}%</p>
          <p className="text-xs text-muted-foreground">{l2.length} members</p>
        </button>
      </div>

      <div className="card mb-3 grid grid-cols-3 gap-2 p-3 text-center text-sm">
        <div>
          <p className="eyebrow">Members</p>
          <p className="numeral">{rows.length}</p>
        </div>
        <div>
          <p className="eyebrow">They invested</p>
          <p className="numeral">{formatUGX(investedInLevel)}</p>
        </div>
        <div>
          <p className="eyebrow">{rateL1}% earned</p>
          <p className="numeral text-success">{formatUGX(earnedInLevel)}</p>
        </div>
      </div>

      <ul className="card divide-y divide-border">
        {rows.map((m) => (
          <li key={m.user_id + m.level} className="flex items-center gap-3 px-4 py-3">
            <span className="grid h-9 w-9 place-items-center rounded-full bg-muted text-sm font-bold">
              {(m.name || "?").slice(0, 1).toUpperCase()}
            </span>
            <div className="flex-1">
              <p className="text-sm font-semibold">{m.name}</p>
              <p className="text-xs text-muted-foreground">
                code {m.referral_code} · Joined {formatStamp(m.joined_at)}
              </p>
            </div>
            <div className="text-right">
              <p className="numeral text-sm">{m.invested_amount > 0 ? formatUGX(m.invested_amount) : "—"}</p>
              <p className={"text-[11px] " + (m.status === "active" ? "text-success" : "text-muted-foreground")}>
                {m.status === "active" ? `+${formatUGX(m.commission)}` : "Awaiting"}
              </p>
            </div>
          </li>
        ))}
        {rows.length === 0 && <li className="px-4 py-4 text-sm text-muted-foreground">No members at this level yet.</li>}
      </ul>
    </div>
  );
}
