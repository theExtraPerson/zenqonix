import Link from "next/link";
import { Faq } from "@/components/support/Faq";
import { ThemeToggle } from "@/components/theme/ThemeToggle";
import { brand } from "@/lib/brand";

const FAQ = [
  {
    q: "When do my returns arrive?",
    a: "Every day at 9PM (21:00) Kampala/EAT time, for the term of the product you activated. Returns are credited automatically — there is nothing to press.",
  },
  {
    q: "My deposit has not arrived.",
    a: "Deposits are confirmed by mobile money, not by us. If you approved the prompt and the wallet has not moved after a few minutes, open Records and check the deposit status, then contact support with the amount and time.",
  },
  {
    q: "Why is my balance higher than what I can withdraw?",
    a: "A withdrawal you already requested holds its amount until it is paid. That held amount is shown on the withdraw screen and is released if the payout fails.",
  },
  {
    q: "How much is the withdrawal fee?",
    a: "15% of the amount you request. The withdraw screen shows the fee and the exact amount that will reach your phone before you confirm.",
  },
  {
    q: "Can I change who invited me?",
    a: "No. The person whose code you used is recorded once and never changes, which is what keeps commission fair for everyone.",
  },
];

export default function SupportPage() {
  return (
    <div className="mx-auto flex min-h-screen w-full max-w-[520px] flex-col px-4 py-6">
      <div className="mb-4 flex items-center justify-between">
        <Link href="/me" className="text-sm text-muted-foreground">
          ‹ Back
        </Link>
        <ThemeToggle />
      </div>
      <h1 className="mb-2 text-2xl font-bold">Support</h1>
      <p className="mb-4 text-sm text-muted-foreground">
        Our team answers on Telegram. Please include your username and the time of the transaction so we can find
        it quickly.
      </p>

      <div className="mb-6 grid grid-cols-2 gap-3">
        <a
          href={brand.support.telegramSupport}
          target="_blank"
          rel="noreferrer"
          className="rounded-lg bg-primary px-4 py-3 text-center font-semibold text-primary-foreground"
        >
          Support
        </a>
        <a
          href={brand.support.telegramChannel}
          target="_blank"
          rel="noreferrer"
          className="rounded-lg border border-border px-4 py-3 text-center font-semibold"
        >
          Channel
        </a>
      </div>

      <h2 className="mb-2 text-lg font-bold">Common questions</h2>
      <Faq items={FAQ} />
    </div>
  );
}
