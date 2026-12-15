"use client";

import { useEffect, useState } from "react";

/**
 * A slim banner that appears when the device loses its connection, so users
 * never stare at a silently stale/blank app. The service worker serves a
 * cached copy; this explains what they are seeing.
 */
export function OfflineBanner() {
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    const update = () => setOffline(!navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);

  if (!offline) return null;
  return (
    <div className="bg-gold/15 px-4 py-2 text-center text-xs font-semibold text-gold">
      You&apos;re offline — showing saved data. Reconnect to update your wallet.
    </div>
  );
}
