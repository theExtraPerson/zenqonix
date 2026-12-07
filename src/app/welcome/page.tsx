import type { Metadata } from "next";
import Link from "next/link";
import { brand } from "@/lib/brand";
import { ThemeToggle } from "@/components/theme/ThemeToggle";

/**
 * Public welcome page — the "what is this?" stop before sign-up.
 * Uses the branding artwork; keeps any referral code in the URL so a
 * shared-link visitor who wanders here still lands prefilled.
 */
export const metadata: Metadata = {
  title: `Welcome to ${brand.name} | ${brand.tagline}`,
  description: `${brand.about.intro} Fixed daily returns, instant mobile-money deposits and withdrawals in Uganda.`,
  openGraph: {
    title: `Welcome to ${brand.name}`,
    description: brand.about.intro,
    url: "/welcome",
    images: [{ url: "/brand/logo.jpg", width: 1200, height: 630, alt: brand.name }],
  },
};

const STEPS = [
  { n: "1", t: "Create your account", d: "Pick a username and password — under a minute." },
  { n: "2", t: "Top up with mobile money", d: "From UGX 5,000 via MTN or Airtel, plus UGX 500 bonus on every deposit." },
  { n: "3", t: "Activate a product", d: "Plans from UGX 5,000, each with a fixed daily return for 20–30 days." },
  { n: "4", t: "Earn at 9PM, invite to earn more", d: "Daily rewards reflect at 21:00 EAT. 10% level 1 and 0.5% level 2 commission on every deposit your referee makes." },
];

export default async function WelcomePage({
  searchParams,
}: {
  searchParams: Promise<{ code?: string }>;
}) {
  const { code } = await searchParams;
  const c = (code || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 12);
  const registerHref = c ? `/register?code=${encodeURIComponent(c)}` : "/register";

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-[520px] flex-col px-4 py-6">
      <div className="mb-4 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <img
            src="/brand/logo.jpg"
            alt={brand.name}
            className="h-9 w-9 rounded-xl object-cover ring-1 ring-border"
          />
          <span className="font-semibold">{brand.name}</span>
        </div>
        <ThemeToggle />
      </div>

      {/* Brand hero */}
      <section className="overflow-hidden rounded-2xl ring-1 ring-border">
        <img
          src="/brand/branding.jpg"
          alt={`${brand.name} branding`}
          className="w-full object-cover"
        />
      </section>

      <h1 className="mt-6 text-2xl font-bold">{brand.tagline}</h1>
      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
        {brand.about.intro}
      </p>

      {/* How it works */}
      <section className="card mt-5 p-5">
        <h2 className="eyebrow mb-3">How it works</h2>
        <ol className="space-y-3">
          {STEPS.map((s) => (
            <li key={s.n} className="flex gap-3 text-sm">
              <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-primary text-xs font-bold text-primary-foreground">
                {s.n}
              </span>
              <div>
                <p className="font-semibold">{s.t}</p>
                <p className="text-muted-foreground">{s.d}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      {/* Features */}
      <section className="mt-4 grid grid-cols-2 gap-3">
        {brand.features.map((f) => (
          <div key={f.title} className="card p-4">
            <p className="text-xl">{f.icon}</p>
            <p className="mt-1 text-sm font-semibold">{f.title}</p>
            <p className="text-xs text-muted-foreground">{f.line}</p>
          </div>
        ))}
      </section>

      {c && (
        <p className="card mt-4 p-3 text-center text-sm">
          Invite code <span className="numeral font-bold text-accent">{c}</span> will be
          applied when you sign up.
        </p>
      )}

      <Link
        href={registerHref}
        className="mt-5 rounded-lg bg-primary px-4 py-3 text-center font-semibold text-primary-foreground"
      >
        {c ? "Sign up with my code" : "Create your account"}
      </Link>
      <p className="mt-3 text-center text-sm text-muted-foreground">
        Already a member?{" "}
        <Link href="/login" className="font-semibold text-accent">
          Sign in
        </Link>{" "}
        ·{" "}
        <Link href="/about" className="font-semibold text-accent">
          About us
        </Link>
      </p>
    </main>
  );
}
