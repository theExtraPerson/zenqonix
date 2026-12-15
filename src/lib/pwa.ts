"use client";

/**
 * pwa.ts — the single client-side PWA brain.
 * Captures `beforeinstallprompt` as early as possible (RegisterSW calls
 * initInstallPrompt on mount) into module state, so any component that needs
 * the deferred prompt — the drawer button, the /download page — reads the
 * SAME event and it is never missed or double-captured.
 */

export type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

let deferred: BeforeInstallPromptEvent | null = null;
const subs = new Set<() => void>();
let initialized = false;

function notify() {
  subs.forEach((fn) => fn());
}

/** Attach the window listeners once. Safe to call from any client component. */
export function initInstallPrompt() {
  if (initialized || typeof window === "undefined") return;
  initialized = true;
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferred = e as BeforeInstallPromptEvent;
    notify();
  });
  window.addEventListener("appinstalled", () => {
    deferred = null;
    notify();
  });
}

export function getDeferredPrompt(): BeforeInstallPromptEvent | null {
  return deferred;
}

/** Subscribe to prompt/install changes; returns an unsubscribe function. */
export function subscribeInstallPrompt(fn: () => void): () => void {
  subs.add(fn);
  return () => {
    subs.delete(fn);
  };
}

/** Clear the captured prompt (e.g. after the user chose Dismiss). */
export function clearDeferredPrompt() {
  deferred = null;
  notify();
}

/** Fire the install prompt; MUST be called from a user gesture. */
export async function promptInstall(): Promise<"accepted" | "dismissed" | "unavailable"> {
  if (!deferred) return "unavailable";
  const d = deferred;
  deferred = null;
  notify();
  await d.prompt();
  const choice = await d.userChoice;
  return choice?.outcome ?? "dismissed";
}

export function isStandalone(): boolean {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

/** True when the site is open inside a social in-app browser (no install UI). */
export function isInAppBrowser(): boolean {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent || "";
  return /FBAN|FBAV|Instagram|Line\/|Twitter|WhatsApp|TikTok/i.test(ua);
}

export type Platform = "ios" | "android" | "desktop";

export function detectPlatform(): Platform {
  if (typeof navigator === "undefined") return "desktop";
  const ua = navigator.userAgent || "";
  const ios =
    /iPad|iPhone|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  if (ios) return "ios";
  if (/android/i.test(ua)) return "android";
  return "desktop";
}

/** Share the site (iOS "Add to Home Screen" lives inside the share sheet). */
export async function shareApp(): Promise<"shared" | "cancelled" | "unsupported"> {
  if (typeof navigator === "undefined" || !navigator.share) return "unsupported";
  try {
    await navigator.share({
      title: "Zenqonix Bots",
      text: "Install Zenqonix Bots",
      url: window.location.origin + "/",
    });
    return "shared";
  } catch {
    return "cancelled";
  }
}
