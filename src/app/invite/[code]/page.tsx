import type { Metadata } from "next";
import Link from "next/link";
import { brand } from "@/lib/brand";
import { CopyButton } from "@/components/ui/CopyButton";

/**
 * Public referral landing: /invite/<CODE>.
 * This is the URL members share, so it must render OG tags with the logo and
 * the code itself (crawlers do not follow redirects). The code rides along
 * into the register form, where it is auto-filled.
 */
function normalizeCode(raw: string | undefined) {
  return (raw || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 12);
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ code: string }>;
}): Promise<Metadata> {
  const { code } = await params;
  const c = normalizeCode(code);
  const title = c
    ? `Join ${brand.name} — my invite code is ${c}`
    : `Join ${brand.name}`;
  const description = `${brand.tagline}. Fixed daily returns, instant mobile-money deposits and withdrawals. Sign up with code ${c || "—"} and start earning.`;
  return {
    title,
    description,
    alternates: { canonical: `/invite/${c}` },
    openGraph: {
      title,
      description,
      url: `/invite/${c}`,
      siteName: brand.name,
      locale: "en_UG",
      type: "website",
      images: [
        {
          url: "/brand/logo.jpg",
          width: 1200,
          height: 630,
          alt: `${brand.name} — ${brand.tagline}`,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: ["/brand/logo.jpg"],
    },
  };
}

export default async function InviteLanding({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = await params;
  const c = normalizeCode(code);
  const registerHref = c ? `/register?code=${encodeURIComponent(c)}` : "/register";

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-[420px] flex-col items-center justify-center px-5 py-10 text-center">
      {/* The share card — mirrors the OG preview the link carries */}
      <div className="card w-full overflow-hidden">
        <div className="flex flex-col items-center gap-2 border-b border-border px-5 pb-5 pt-6">
          <img
            src="/brand/logo.jpg"
            alt={brand.name}
            className="h-16 w-16 rounded-2xl object-cover ring-1 ring-border"
          />
          <p className="eyebrow">You&apos;re invited to</p>
          <h1 className="text-2xl font-bold">{brand.name}</h1>
          <p className="text-sm text-muted-foreground">{brand.tagline}</p>
        </div>

        {c && (
          <div className="px-5 pt-5">
            <div className="rounded-xl border border-dashed border-accent/50 bg-card px-4 py-3">
              <p className="eyebrow">Your invite code</p>
              <div className="mt-1 flex items-center justify-center gap-3">
                <p className="numeral text-3xl tracking-widest text-accent">{c}</p>
                <CopyButton value={c} label="Copy code" />
              </div>
              <p className="mt-2 text-xs text-muted-foreground">
                Already filled in for you at sign-up — one tap and you&apos;re in.
              </p>
            </div>
          </div>
        )}

        <ul className="space-y-2 px-5 py-5 text-left text-sm">
          <li className="flex gap-2"><span className="text-success">✓</span> Fixed daily returns at 9PM (21:00 EAT)</li>
          <li className="flex gap-2"><span className="text-success">✓</span> Instant MTN &amp; Airtel mobile-money deposits</li>
          <li className="flex gap-2"><span className="text-success">✓</span> {brand.currency} 500 bonus on every top-up</li>
          <li className="flex gap-2"><span className="text-success">✓</span> Earn L1 {brand.referral.level1Percent}% · L2 {brand.referral.level2Percent}% with your team</li>
        </ul>

        <div className="px-5 pb-5">
          <Link
            href={registerHref}
            className="block w-full rounded-lg bg-primary px-4 py-3 font-semibold text-primary-foreground"
          >
            {c ? "Claim my spot" : "Create account"}
          </Link>
        </div>
      </div>

      <p className="mt-4 text-center text-xs text-muted-foreground">
        Not sure yet?{" "}
        <Link href={c ? `/welcome?code=${encodeURIComponent(c)}` : "/welcome"} className="font-semibold text-accent">
          See how it works
        </Link>{" "}
        · Already a member?{" "}
        <Link href="/login" className="font-semibold text-accent">
          Sign in
        </Link>
      </p>
    </main>
  );
}
