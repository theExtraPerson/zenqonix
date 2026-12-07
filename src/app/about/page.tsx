import Link from "next/link";
import { ThemeToggle } from "@/components/theme/ThemeToggle";
import { brand } from "@/lib/brand";

export default function AboutPage() {
  return (
    <div className="mx-auto flex min-h-screen w-full max-w-[520px] flex-col px-4 py-6">
      <div className="mb-4 flex items-center justify-between">
        <Link href="/me" className="text-sm text-muted-foreground">
          ‹ Back
        </Link>
        <ThemeToggle />
      </div>

      <div className="mb-4 flex flex-col items-center gap-2 text-center">
        <img
          src="/brand/logo.jpg"
          alt={brand.name}
          className="h-16 w-16 rounded-2xl object-cover ring-1 ring-border"
        />
        <h1 className="text-2xl font-bold">About {brand.name}</h1>
        <p className="eyebrow">{brand.tagline}</p>
      </div>

      {/* Brand artwork */}
      <section className="mb-4 overflow-hidden rounded-2xl ring-1 ring-border">
        <img
          src="/brand/branding.jpg"
          alt={`${brand.name} branding`}
          className="w-full object-cover"
        />
      </section>

      <div className="card mb-4 space-y-3 p-5 text-sm leading-relaxed">
        <p>{brand.about.intro}</p>
        <p>{brand.about.robots}</p>
        <p className="text-muted-foreground">
          {brand.about.vision} {brand.about.mission}
        </p>
      </div>

      <div className="card mb-4 space-y-3 p-5 text-sm">
        <div>
          <h2 className="font-bold">Our vision</h2>
          <p className="text-muted-foreground">{brand.about.vision}</p>
        </div>
        <div>
          <h2 className="font-bold">Our mission</h2>
          <p className="text-muted-foreground">{brand.about.mission}</p>
        </div>
      </div>

      <div className="card mb-4 p-5">
        <h2 className="mb-3 font-bold">How earning works</h2>
        <dl className="space-y-2 text-sm">
          <Row k="Daily return" v="Each product pays its listed daily income" />
          <Row k="Term" v="Set on the product, from 20 to 30 days" />
          <Row k="Payout time" v="9PM (21:00 EAT), daily" />
          <Row k="Deposit bonus" v="UGX 500 credited on every deposit" />
          <Row k="Referral commission" v="10% level 1 · 0.5% level 2, on every deposit they make" />
          <Row k="Withdrawals" v="From UGX 5,000, with a 15% fee · 8AM–9AM" />
        </dl>
      </div>

      <div className="card mb-4 p-5">
        <h2 className="mb-3 font-bold">Company</h2>
        <dl className="space-y-2 text-sm">
          <Row k="Registered name" v={brand.name} />
          <Row k="Founded" v={brand.founded} />
          <Row k="Origin" v={brand.origin} />
          <Row k="CEO" v={brand.ceo} />
          <Row k="Market" v="Uganda · UGX · MTN and Airtel mobile money" />
          <Row k="Support" v={brand.name} />
        </dl>
      </div>

      <p className="mb-4 text-center text-sm text-muted-foreground">
        {brand.name} — {brand.tagline}.
      </p>

      <div className="grid grid-cols-2 gap-3">
        <a
          href={brand.support.telegramChannel}
          target="_blank"
          rel="noreferrer"
          className="rounded-lg border border-border px-4 py-3 text-center font-semibold"
        >
          Channel
        </a>
        <a
          href={brand.support.telegramSupport}
          target="_blank"
          rel="noreferrer"
          className="rounded-lg border border-border px-4 py-3 text-center font-semibold"
        >
          Support
        </a>
      </div>
      <Link
        href="/register"
        className="mt-3 rounded-lg bg-primary px-4 py-3 text-center font-semibold text-primary-foreground"
      >
        Create an account
      </Link>
    </div>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="eyebrow shrink-0">{k}</dt>
      <dd className="text-right text-muted-foreground">{v}</dd>
    </div>
  );
}
