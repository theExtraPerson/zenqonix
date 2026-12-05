"use client";

import { useState } from "react";
import { formatStamp, formatUGX } from "@/lib/money";
import type { DepositRow, TxnRow, WithdrawalRow } from "@/lib/types";

type Tab = "wallet" | "deposits" | "withdrawals";

export function RecordsView({
  transactions,
  deposits,
  withdrawals,
}: {
  transactions: TxnRow[];
  deposits: DepositRow[];
  withdrawals: WithdrawalRow[];
}) {
  const [tab, setTab] = useState<Tab>("wallet");

  const tabs: { id: Tab; label: string }[] = [
    { id: "wallet", label: "Wallet" },
    { id: "deposits", label: "Deposits" },
    { id: "withdrawals", label: "Withdrawals" },
  ];

  return (
    <div>
      <div className="mb-4 flex gap-2">
        {tabs.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={
              "rounded-full px-4 py-1.5 text-sm " +
              (tab === t.id ? "bg-primary text-primary-foreground" : "border border-border text-muted-foreground")
            }
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "wallet" && (
        <ul className="card divide-y divide-border">
          {transactions.map((t) => (
            <li key={t.id} className="flex items-center justify-between px-4 py-3">
              <div>
                <p className="text-sm font-semibold">{t.label}</p>
                <p className="text-xs text-muted-foreground">
                  {t.detail} · {formatStamp(t.created_at)}
                </p>
              </div>
              <span className={"numeral " + (t.direction === "in" ? "text-success" : "text-danger")}>
                {t.direction === "in" ? "+" : "−"}
                {formatUGX(t.amount)}
              </span>
            </li>
          ))}
          {transactions.length === 0 && <li className="px-4 py-4 text-sm text-muted-foreground">Nothing yet.</li>}
        </ul>
      )}

      {tab === "deposits" && (
        <ul className="card divide-y divide-border">
          {deposits.map((d) => (
            <li key={d.id} className="flex items-center justify-between px-4 py-3">
              <div>
                <p className="text-sm font-semibold">Deposit · {d.network.toUpperCase()}</p>
                <p className="text-xs text-muted-foreground">{formatStamp(d.created_at)}</p>
              </div>
              <div className="text-right">
                <span className="numeral text-success">{formatUGX(d.amount)}</span>
                <p className="text-[11px] uppercase text-muted-foreground">{d.status}</p>
              </div>
            </li>
          ))}
          {deposits.length === 0 && <li className="px-4 py-4 text-sm text-muted-foreground">No deposits yet.</li>}
        </ul>
      )}

      {tab === "withdrawals" && (
        <ul className="card divide-y divide-border">
          {withdrawals.map((w) => (
            <li key={w.id} className="flex items-center justify-between px-4 py-3">
              <div>
                <p className="text-sm font-semibold">Withdrawal</p>
                <p className="text-xs text-muted-foreground">{formatStamp(w.created_at)}</p>
              </div>
              <div className="text-right">
                <span className="numeral text-danger">−{formatUGX(w.amount)}</span>
                <p className="text-[11px] uppercase text-muted-foreground">{w.status}</p>
              </div>
            </li>
          ))}
          {withdrawals.length === 0 && (
            <li className="px-4 py-4 text-sm text-muted-foreground">No withdrawals yet.</li>
          )}
        </ul>
      )}
    </div>
  );
}
