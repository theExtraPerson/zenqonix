"use client";

import { useEffect } from "react";
import { initInstallPrompt } from "@/lib/pwa";

export function RegisterSW() {
  useEffect(() => {
    // Capture beforeinstallprompt as early as possible (single shared
    // listener) so the install button on any page always has the event.
    initInstallPrompt();
    if (!("serviceWorker" in navigator)) return;
    navigator.serviceWorker
      .register("/sw.js", { updateViaCache: "none" })
      .catch(() => {});
  }, []);
  return null;
}
