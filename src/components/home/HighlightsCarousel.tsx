"use client";

import { useEffect, useRef, useState } from "react";
import type { MoneyRules } from "@/lib/supabase/config";
import { formatUGX } from "@/lib/money";

/** Slides are built from the live rules so the carousel always shows truth. */
function buildSlides(r: MoneyRules) {
  return [
    { title: "Deposit bonus", body: `Get ${formatUGX(r.deposit_bonus)} credited the moment your deposit lands.`, accent: true },
    { title: "Invite & earn", body: `Level 1 pays ${r.referral_rate_l1}% and level 2 pays ${r.referral_rate_l2}% the moment your referee's deposit lands.` },
    { title: "Daily returns", body: `Every product pays its income daily at ${r.earnings_mature_at}, Kampala time.` },
    { title: "Withdrawals", body: `Open ${r.withdrawal_opens_at}–${r.withdrawal_closes_at}. Fee ${r.withdrawal_fee_percent}%. Deposits & investing never close.` },
    { title: "Automated bots", body: `Quantitative and qualitative trading that removes the guesswork — you just activate and earn.` },
  ];
}

/** Autoplaying highlights carousel with dots and swipe. */
export function HighlightsCarousel({ rules }: { rules: MoneyRules }) {
  const slides = buildSlides(rules);
  const [i, setI] = useState(0);

  useEffect(() => {
    const t = setInterval(() => setI((p) => (p + 1) % slides.length), 4500);
    return () => clearInterval(t);
  }, [slides.length]);

  function onTouch(endX: number, startX: number) {
    const dx = endX - startX;
    if (Math.abs(dx) > 40) setI((p) => (p + (dx < 0 ? 1 : slides.length - 1)) % slides.length);
  }

  // Touch start x — a ref, not a render-scope variable: it is written from
  // event handlers between renders.
  const touchX = useRef(0);

  return (
    <section className="mt-4">
      <div
        className="no-scrollbar overflow-hidden rounded-2xl"
        onTouchStart={(e) => (touchX.current = e.touches[0].clientX)}
        onTouchEnd={(e) => onTouch(e.changedTouches[0].clientX, touchX.current)}
      >
        <div className="flex transition-transform duration-500" style={{ transform: `translateX(-${i * 100}%)` }}>
          {slides.map((s, idx) => (
            <div key={idx} className="w-full shrink-0 px-0.5">
              <div className={"card p-5 " + (s.accent ? "!bg-primary !border-primary text-primary-foreground" : "")}>
                <p className="eyebrow mb-1">{s.title}</p>
                <p className="text-sm leading-relaxed">{s.body}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
      <div className="mt-2 flex justify-center gap-1.5">
        {slides.map((_, idx) => (
          <button
            key={idx}
            aria-label={`Slide ${idx + 1}`}
            onClick={() => setI(idx)}
            className={"h-1.5 rounded-full transition-all " + (idx === i ? "w-5 bg-accent" : "w-1.5 bg-border")}
          />
        ))}
      </div>
    </section>
  );
}
