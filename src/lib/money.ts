import { brand } from "@/lib/brand";

/** Format a whole-UGX amount with thousands separators, e.g. UGX 1,212,000 */
export function formatUGX(value: number | string): string {
  const n = typeof value === "string" ? Number(value) : value;
  const safe = Number.isFinite(n) ? Math.round(n) : 0;
  return `${brand.currency} ${safe.toLocaleString("en-US")}`;
}

export function formatNumber(value: number | string): string {
  const n = typeof value === "string" ? Number(value) : value;
  return (Number.isFinite(n) ? n : 0).toLocaleString("en-US");
}

/** Format a timestamp like the clone: "07 Nov 2026, 10:21" (Africa/Kampala). */
export function formatStamp(iso: string | Date | null | undefined): string {
  if (!iso) return "—";
  const d = typeof iso === "string" ? new Date(iso) : iso;
  if (Number.isNaN(d.getTime())) return "—";
  const date = new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: brand.timezone,
  }).format(d);
  const time = new Intl.DateTimeFormat("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: brand.timezone,
  }).format(d);
  return `${date}, ${time}`;
}

/**
 * Map a Postgres raised message ("CODE: friendly sentence") to a clean UI
 * message. The RPCs raise named exceptions so the code before the colon is a
 * stable key; anything unmapped falls back to the sentence after the colon.
 */
const FRIENDLY: Record<string, string> = {
  INSUFFICIENT_BALANCE: "You don't have enough available balance for that.",
  INSUFFICIENT_RECHARGE: "Your recharge wallet doesn't cover this. Deposit first.",
  MIN_DEPOSIT: "That amount is below the minimum deposit.",
  MAX_DEPOSIT: "That amount is above the maximum deposit.",
  MIN_WITHDRAWAL: "That amount is below the minimum withdrawal.",
  WITHDRAWAL_CLOSED: "Withdrawals are closed right now. Deposits and investing stay open.",
  PLATFORM_FROZEN: "Money movement is paused while we close the books. Please try again shortly.",
  ACCOUNT_BANNED: "This account is restricted. Contact support.",
  NO_INVESTMENT_YET: "Activate a product before you withdraw.",
  DUPLICATE_REFERENCE: "That payment was already processed.",
  ALREADY_SETTLED: "That payment has already been credited.",
  FORBIDDEN: "You don't have access to that action.",
  NOT_FOUND: "We couldn't find that record.",
  INVALID_AMOUNT: "Enter a valid amount.",
  INVALID_PLAN: "That product is no longer available.",
  PIN_REQUIRED: "Approve the mobile money prompt to continue.",
  INVALID_CODE: "That invite code isn't valid.",
  USERNAME_TAKEN: "That username is taken. Try another.",
  WEAK_PASSWORD: "Use at least 6 characters for your password.",
  // Mobile-money and MarzPay gateway failure codes.
  MARZPAY_INSUFFICIENT_BALANCE: "The Marz Pay merchant wallet doesn't have enough funds for this payout.",
  INVALID_PHONE_NUMBER: "Enter a valid mobile money number.",
  SERVICE_NOT_SUBSCRIBED: "This payment service isn't enabled on the Marz Pay account yet.",
  SERVICE_NOT_AVAILABLE: "This payment service is currently unavailable.",
  PENDING_WITHDRAWAL_EXISTS: "Another Marz Pay payout is still processing. Wait for it to finish.",
  GATEWAY_CONFIG: "The payment gateway isn't fully configured. Contact support.",
  INSUFFICIENT_FUNDS: "The mobile money account doesn't have enough funds.",
  WRONG_PIN: "The wrong PIN was entered. Please try again.",
  CANCELLED_BY_USER: "You cancelled the payment prompt. Start the deposit again.",
  TIMED_OUT: "The payment prompt expired. Start the deposit again.",
  LIMIT_EXCEEDED: "That amount exceeds your mobile money limit. Try a smaller amount.",
  ACCOUNT_ERROR: "Your mobile money account couldn't be reached. Contact support.",
  PROVIDER_ERROR: "The mobile network is having trouble. Please try again.",
};

export function friendlyError(raw: string): string {
  if (!raw) return "Something went wrong. Please try again.";
  const idx = raw.indexOf(":");
  const code = (idx >= 0 ? raw.slice(0, idx) : raw).trim().toUpperCase();
  if (FRIENDLY[code]) return FRIENDLY[code];
  // fall back to the human sentence after the colon, else the raw text
  return idx >= 0 ? raw.slice(idx + 1).trim() : raw;
}

export type ActionResult<T = unknown> =
  | { ok: true; data?: T }
  | { ok: false; error: string };

/**
 * Whether the WITHDRAWAL window is currently open in Africa/Kampala.
 * Only withdrawals are window-gated — deposits, investing and transfers are
 * always open. `HH:MM` compare on local minutes-of-day.
 */
export function isWithdrawalWindowOpen(
  opensAt: string,
  closesAt: string,
  now: Date = new Date(),
): boolean {
  const parts = new Intl.DateTimeFormat("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: brand.timezone,
  }).format(now);
  const [h, m] = parts.split(":").map(Number);
  const mins = h * 60 + m;
  const toMin = (s: string) => {
    const [hh, mm] = s.split(":").map(Number);
    return hh * 60 + mm;
  };
  const open = toMin(opensAt);
  const close = toMin(closesAt);
  return mins >= open && mins < close;
}