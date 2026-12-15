"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { isStandalone } from "@/lib/pwa";

/**
 * A small home-page banner pointing at /download. Hidden once the app is
 * installed (standalone mode) so it never nags installed users.
 */
export function InstallBanner() {
  const [show, setShow] = useState(false);

  useEffect(() => {
    setShow(!isStandalone());
  }, []);

  if (!show) return null;
  return (
    <Link
      href="/download"
      className="mt-4 flex items-center justify-between rounded-xl border border-gold/40 bg-gold/10 px-4 py-3"
    >
      <span className="text-sm font-semibold">📲 Get the app — put it on your home screen</span>
      <span className="text-xs font-bold text-gold">Install →</span>
    </Link>
  );
}
