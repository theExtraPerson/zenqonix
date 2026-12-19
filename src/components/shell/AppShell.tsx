"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { brand } from "@/lib/brand";
import { ThemeToggle } from "@/components/theme/ThemeToggle";
import { OfflineBanner } from "@/components/pwa/OfflineBanner";
import {
  clearDeferredPrompt,
  getDeferredPrompt,
  initInstallPrompt,
  isInAppBrowser,
  isStandalone,
  subscribeInstallPrompt,
  type BeforeInstallPromptEvent,
} from "@/lib/pwa";

// const TOP_NAV = [
//   { href: "/", label: "Home" },
//   { href: "/deposit", label: "Deposit" },
//   { href: "/withdraw", label: "Withdraw" },
//   { href: "/products", label: "Products" },
//   { href: "/team", label: "Team" },
// ];

const DRAWER_MENU = [
  { href: "/", label: "Dashboard" },
  { href: "/products", label: "Products" },
  { href: "/deposit", label: "Deposit" },
  { href: "/orders", label: "Revenue" },
  { href: "/records", label: "Records" },
  { href: "/withdraw", label: "Withdraw" },
  { href: "/invite", label: "Invite & Earn" },
  { href: "/team", label: "Team" },
];

const DRAWER_MORE = [
  { href: "/download", label: "Download app" },
  { href: "/me", label: "My Profile" },
  { href: "/support", label: "Support" },
  { href: "/about", label: "About" },
];

const TABS = [
  { href: "/", label: "Home", icon: "🏠" },
  { href: "/products", label: "Products", icon: "🛍" },
  { href: "/invite", label: "Invite", icon: "🎁" },
  { href: "/orders", label: "Revenue", icon: "📦" },
  { href: "/mine", label: "Table", icon: "📊" },
];

export function AppShell({
  children,
  name,
  referralCode,
}: {
  children: React.ReactNode;
  name?: string;
  referralCode?: string;
}) {
  const [installed, setInstalled] = useState(false);
  return (
    <ShellInner installed={installed} setInstalled={setInstalled} name={name} referralCode={referralCode}>
      {children}
    </ShellInner>
  );
}

function ShellInner({
  children,
  name,
  referralCode,
  installed,
  setInstalled,
}: {
  children: React.ReactNode;
  name?: string;
  referralCode?: string;
  installed: boolean;
  setInstalled: (v: boolean) => void;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  // The install prompt fires once, early — while the drawer (and its button)
  // is still closed. RegisterSW captures it into module state; here we just
  // mirror it so InstallButton can use it whenever the drawer opens.
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(() =>
    getDeferredPrompt(),
  );

  useEffect(() => {
    initInstallPrompt();
    const unsub = subscribeInstallPrompt(() => setDeferredPrompt(getDeferredPrompt()));
    if (isStandalone()) setInstalled(true);
    return unsub;
  }, []);

  useEffect(() => {
    let active = true;
    let removeChannel: (() => void) | undefined;
    let refreshTimer: ReturnType<typeof setTimeout> | undefined;
    const refresh = () => {
      if (refreshTimer) clearTimeout(refreshTimer);
      // Batch the profile, ledger, and deposit/withdrawal updates committed by
      // one settlement into a single server-component refresh.
      refreshTimer = setTimeout(() => router.refresh(), 150);
    };
    const onFocus = () => refresh();

    async function watchMoney() {
      const { createClient } = await import("@/lib/supabase/client");
      const supabase = createClient();
      const { data } = await supabase.auth.getUser();
      if (!active || !data.user) return;
      const channel = supabase.channel(`member-money-${data.user.id}`);
      for (const table of ["profiles", "transactions", "deposits", "withdrawals"]) {
        channel.on(
          "postgres_changes",
          { event: "*", schema: "public", table, filter: `user_id=eq.${data.user.id}` },
          refresh,
        );
      }
      channel.subscribe();
      removeChannel = () => void supabase.removeChannel(channel);
    }

    void watchMoney();
    window.addEventListener("focus", onFocus);
    return () => {
      active = false;
      window.removeEventListener("focus", onFocus);
      if (refreshTimer) clearTimeout(refreshTimer);
      removeChannel?.();
    };
  }, [router]);

  async function logout() {
    const { createClient } = await import("@/lib/supabase/client");
    const supabase = createClient();
    await supabase.auth.signOut();
    router.replace("/login");
    router.refresh();
  }

  const initials = (name || "M")
    .split(" ")
    .map((s) => s[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-[520px] flex-col">
      {/* Header */}
      <header className="sticky top-0 z-30 flex items-center gap-3 border-b border-border bg-background/90 px-4 py-3 backdrop-blur">
        <button
          type="button"
          aria-label="Menu"
          onClick={() => setMenuOpen(true)}
          className="grid h-9 w-9 place-items-center rounded-lg border border-border bg-card"
        >
          ☰
        </button>
        <Link href="/" aria-label={brand.name} className="min-w-0 flex-1 text-center">
          <h2 className="truncate text-2xl font-extrabold leading-none tracking-tight">
            <span className="text-brand-name">{brand.shortName}</span>{" "}
            <span className="text-brand-bots">Bots</span>
          </h2>
        </Link>
        <ThemeToggle />
      </header>

      <OfflineBanner />

      {/* Drawer */}
      {menuOpen && (
        <div className="fixed inset-0 z-40" role="dialog" aria-modal="true">
          <div className="absolute inset-0 bg-black/50" onClick={() => setMenuOpen(false)} />
          <aside className="absolute left-0 top-0 h-full w-[80%] max-w-[320px] overflow-y-auto border-r border-border bg-card p-4">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <img
                  src="/brand/logo.jpg"
                  alt={brand.name}
                  className="h-9 w-9 rounded-lg object-cover ring-1 ring-border"
                />
                <span className="font-semibold">{brand.name}</span>
              </div>
              <button aria-label="Close menu" onClick={() => setMenuOpen(false)} className="text-muted-foreground">
                ✕
              </button>
            </div>

            <p className="eyebrow mb-2">Menu</p>
            <ul className="mb-4 space-y-1">
              {DRAWER_MENU.map((m) => (
                <li key={m.href + m.label}>
                  <Link
                    href={m.href}
                    onClick={() => setMenuOpen(false)}
                    className={
                      "block rounded-lg px-3 py-2 text-sm " +
                      (pathname === m.href ? "bg-muted font-semibold" : "hover:bg-muted")
                    }
                  >
                    {m.label}
                  </Link>
                </li>
              ))}
            </ul>

            <p className="eyebrow mb-2">More</p>
            <ul className="mb-4 space-y-1">
              {DRAWER_MORE.map((m) => (
                <li key={m.href}>
                  <Link
                    href={m.href}
                    onClick={() => setMenuOpen(false)}
                    className={
                      "block rounded-lg px-3 py-2 text-sm " +
                      (pathname === m.href ? "bg-muted font-semibold" : "hover:bg-muted")
                    }
                  >
                    {m.label}
                  </Link>
                </li>
              ))}
            </ul>

            <div className="space-y-2">
              <InstallButton
                deferred={deferredPrompt}
                installed={installed}
                onInstalled={() => setInstalled(true)}
                onChoiceMade={() => setDeferredPrompt(null)}
              />
              <button
                onClick={logout}
                className="w-full rounded-lg border border-border px-3 py-2 text-sm text-muted-foreground hover:bg-muted"
              >
                Logout
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main */}
      <main className="flex-1 px-4 pb-28 pt-4">{children}</main>

      {/* Floating support */}
      <a
        href={brand.support.telegramSupport}
        target="_blank"
        rel="noreferrer"
        aria-label="Support"
        className="fixed bottom-24 right-4 z-30 grid h-12 w-12 place-items-center rounded-full bg-primary text-xl text-primary-foreground shadow-lg"
      >
        💬
      </a>

      {/* Bottom tab bar */}
      <nav className="fixed bottom-0 left-1/2 z-30 w-full max-w-[520px] -translate-x-1/2 border-t border-border bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur">
        <ul className="grid grid-cols-5">
          {TABS.map((t) => {
            const active = pathname === t.href;
            return (
              <li key={t.href}>
                <Link
                  href={t.href}
                  className={
                    "flex flex-col items-center gap-0.5 py-2 text-[11px] " +
                    (active ? "text-accent" : "text-muted-foreground")
                  }
                >
                  <span className="text-lg leading-none">{t.icon}</span>
                  {t.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
      {/* avatar reference to avoid unused var lint when no profile */}
      <span className="hidden">{referralCode ?? initials}</span>
    </div>
  );
}

function InstallButton({
  deferred,
  installed,
  onInstalled,
  onChoiceMade,
}: {
  deferred: BeforeInstallPromptEvent | null;
  installed: boolean;
  onInstalled: () => void;
  onChoiceMade: () => void;
}) {
  const [hint, setHint] = useState<string | null>(null);

  async function install() {
    if (deferred) {
      await deferred.prompt();
      const choice = await deferred.userChoice;
      if (choice?.outcome === "accepted") onInstalled();
      clearDeferredPrompt();
      onChoiceMade();
      return;
    }

    if (isInAppBrowser()) {
      setHint("Open this site in Chrome or Safari first, then tap Download again to add it to your home screen.");
      return;
    }

    const ua = navigator.userAgent || "";
    const ios = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    if (ios) {
      // iOS has no install prompt API. Opening the share sheet is the step
      // that contains "Add to Home Screen".
      if (navigator.share) {
        try {
          await navigator.share({
            title: brand.name,
            text: `Add ${brand.name} to your home screen`,
            url: window.location.origin + "/",
          });
          setHint('In the share sheet, scroll and tap "Add to Home Screen", then "Add".');
          return;
        } catch {
          // user cancelled share — still show the taps they need
        }
      }
      setHint('Tap the Share button in Safari, then "Add to Home Screen".');
      return;
    }

    if (/android/i.test(ua)) {
      // Android without a captured prompt: exact Chrome menu flow.
      setHint('Tap the ⋮ menu in Chrome → "Install app" or "Add to Home screen" → Install. Or open the Download app page for the full guide.');
      return;
    }

    if (navigator.share) {
      try {
        await navigator.share({
          title: brand.name,
          text: `Install ${brand.name}`,
          url: window.location.origin + "/",
        });
        return;
      } catch {
        /* cancelled */
      }
    }

    setHint('Tap the install icon (⊕) in your browser\'s address bar, or use the browser menu → "Install app".');
  }

  if (installed) return null;
  return (
    <div>
      <button
        type="button"
        onClick={install}
        className="w-full rounded-lg bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground"
      >
        Download app
      </button>
      {hint && (
        <p className="mt-2 rounded-lg bg-muted px-3 py-2 text-xs text-muted-foreground">{hint}</p>
      )}
    </div>
  );
}
