"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { brand } from "@/lib/brand";
import { ThemeToggle } from "@/components/theme/ThemeToggle";

const TOP_NAV = [
  { href: "/", label: "Home" },
  { href: "/deposit", label: "Deposit" },
  { href: "/withdraw", label: "Withdraw" },
  { href: "/products", label: "Products" },
  { href: "/team", label: "Team" },
];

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
  const pathname = usePathname();
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => setMenuOpen(false), [pathname]);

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
        <Link href="/" aria-label={brand.name} className="shrink-0">
          <img src="/brand/logo.jpg" alt={brand.name} className="h-8 w-8 rounded-lg object-cover ring-1 ring-border" />
        </Link>
        <nav className="no-scrollbar flex flex-1 items-center gap-4 overflow-x-auto text-sm">
          {TOP_NAV.map((t) => (
            <Link
              key={t.href}
              href={t.href}
              className={
                "whitespace-nowrap " +
                (pathname === t.href ? "font-semibold text-accent" : "text-muted-foreground")
              }
            >
              {t.label}
            </Link>
          ))}
        </nav>
        <ThemeToggle />
      </header>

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
              <InstallButton />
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

function InstallButton() {
  const [deferred, setDeferred] = useState<any>(null);
  const [installed, setInstalled] = useState(false);

  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setDeferred(e);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    if (window.matchMedia("(display-mode: standalone)").matches) setInstalled(true);
    return () => window.removeEventListener("beforeinstallprompt", onPrompt);
  }, []);

  async function install() {
    if (!deferred) {
      // iOS / already-installed fallback
      alert("To install: open your browser menu and choose “Add to Home Screen”.");
      return;
    }
    deferred.prompt();
    await deferred.userChoice;
    setDeferred(null);
    setInstalled(true);
  }

  if (installed) return null;
  return (
    <button
      onClick={install}
      className="w-full rounded-lg bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground"
    >
      Download app
    </button>
  );
}
