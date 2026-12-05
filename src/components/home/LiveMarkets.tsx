"use client";

import { useEffect, useState } from "react";

type Coin = { sym: string; name: string; icon: string; color: string; id: string };

const COINS: Coin[] = [
  { sym: "BTC", name: "Bitcoin", icon: "₿", color: "#f7931a", id: "bitcoin" },
  { sym: "ETH", name: "Ethereum", icon: "◆", color: "#627eea", id: "ethereum" },
  { sym: "BNB", name: "BNB", icon: "B", color: "#f0b90b", id: "binancecoin" },
  { sym: "XRP", name: "XRP", icon: "X", color: "#8a94a6", id: "ripple" },
  { sym: "SOL", name: "Solana", icon: "S", color: "#26a17b", id: "solana" },
];

const FALLBACK: Record<string, { price: number; change: number }> = {
  bitcoin: { price: 82577.61, change: -0.53 },
  ethereum: { price: 2500.82, change: -2.58 },
  binancecoin: { price: 742.21, change: -3.42 },
  ripple: { price: 1.4, change: -1.11 },
  solana: { price: 110.27, change: -4.11 },
};

/**
 * Live markets ticker: a real-time clock + continuously updating crypto prices.
 * Pulls CoinGecko when reachable and falls back to the last known snapshot.
 */
export function LiveMarkets() {
  const [clock, setClock] = useState("");
  const [quotes, setQuotes] = useState<Record<string, { price: number; change: number }>>(FALLBACK);

  useEffect(() => {
    const tick = () =>
      setClock(
        new Intl.DateTimeFormat("en-GB", {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
          hour12: false,
          timeZone: "Africa/Kampala",
        }).format(new Date()),
      );
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    let alive = true;
    async function load() {
      try {
        const ids = COINS.map((c) => c.id).join(",");
        const res = await fetch(
          `https://api.coingecko.com/api/v3/simple/price?ids=${ids}&vs_currencies=usd&include_24hr_change=true`,
        );
        if (!res.ok) return;
        const json = await res.json();
        if (!alive) return;
        setQuotes((prev) => {
          const next = { ...prev };
          for (const c of COINS) {
            const row = json[c.id];
            if (row?.usd != null) next[c.id] = { price: row.usd, change: row.usd_24h_change ?? prev[c.id]?.change ?? 0 };
          }
          return next;
        });
      } catch {
        /* keep fallback */
      }
    }
    load();
    const t = setInterval(load, 20000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, []);

  return (
    <section className="card mt-4 overflow-hidden">
      <header className="flex items-center justify-between px-4 py-3">
        <div className="flex items-center gap-2">
          <span className="pulse-dot inline-block h-2 w-2 rounded-full bg-success" />
          <span className="font-semibold">Live markets</span>
        </div>
        <span className="numeral text-sm text-muted-foreground">{clock}</span>
      </header>
      <ul className="divide-y divide-border">
        {COINS.map((c) => {
          const q = quotes[c.id] ?? { price: 0, change: 0 };
          const up = q.change >= 0;
          return (
            <li key={c.id} className="flex items-center gap-3 px-4 py-3">
              <span
                className="grid h-9 w-9 place-items-center rounded-full text-sm font-bold text-white"
                style={{ background: c.color }}
              >
                {c.icon}
              </span>
              <div className="flex-1">
                <div className="font-semibold leading-tight">
                  {c.sym}
                  <span className="text-muted-foreground">/USDT</span>
                </div>
                <div className="text-xs text-muted-foreground">{c.name}</div>
              </div>
              <div className="text-right">
                <div className="numeral">${q.price.toLocaleString("en-US", { maximumFractionDigits: 2 })}</div>
                <div className={"text-xs " + (up ? "text-success" : "text-danger")}>
                  {up ? "+" : ""}
                  {q.change.toFixed(2)}%
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
