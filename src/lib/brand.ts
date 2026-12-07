/**
 * brand.ts — single source of truth for the Zenqonix Bots clone.
 * Name, currency, support links, referral copy and the product catalogue.
 * These values are the CODE FALLBACK only; the live authority is the
 * `platform_settings` row in Supabase (see supabase/admin.sql) which an admin
 * can change without a deploy. Keep the fallbacks in sync with the RPC defaults.
 */

export const brand = {
  name: "Zenqonix Bots",
  shortName: "Zenqonix",
  tagline: "Trade • Earn • Prosper",
  founded: "2026",
  market: "Uganda",
  origin: "Brazil",
  ceo: "Zeno",
  currency: "UGX",
  currencyCode: "UGX",
  locale: "en-UG",
  timezone: "Africa/Kampala",

  support: {
    telegramSupport: "https://t.me/+zzaK-vqwIz05YWI0",
    telegramChannel: "https://t.me/+zzaK-vqwIz05YWI0",
    handle: "@zenqonixbots",
  },

  referral: {
    level1Percent: 10,
    level2Percent: 0.5,
    copy: "Level 1 pays 10% and level 2 pays 0.5% of every successful deposit your referee makes. Commission lands the moment the deposit is confirmed — a signup alone does not pay.",
  },

  about: {
    intro:
      "Zenqonix Bots is a quantitative and qualitative automated crypto-mining platform that helps users earn money through trading by eliminating guesswork.",
    robots:
      "Our trading bots combine algorithmic analysis, market trends and sentiment signals to run automated decisions, so trading becomes systematic instead of something you have to monitor manually.",
    vision: "Create extraordinary millionaires by 2030.",
    mission:
      "Build a team and impact society with transparent, legit and reliable returns.",
  },

  features: [
    { icon: "📈", title: "Smart Trading", line: "Algorithmic decisions, no guesswork" },
    { icon: "🤖", title: "Automated Mining", line: "Bots work around the clock for you" },
    { icon: "🛡", title: "Secure & Reliable", line: "Your funds are protected" },
    { icon: "🌐", title: "Global Platform", line: "Trade and earn from anywhere" },
    { icon: "💰", title: "Earn More", line: "Fixed daily returns you can plan around" },
    { icon: "∞", title: "Long-Term Benefits", line: "Built for lasting growth" },
  ],
} as const;

export type PlanBadge = "TRADE" | "AUTO" | "VIP";

export type Plan = {
  slug: string;
  name: string;
  amount: number;
  daily_return: number;
  duration_days: number;
  badge: PlanBadge;
  weekend_cashback: number; // 0 disables
  sort_order: number;
};

/**
 * The published catalogue (mirrors the Zenqonix products board).
 * TOTAL INCOME = daily_return × duration_days.
 */
export const PLANS: Plan[] = [
  { slug: "zen1", name: "Zen1", amount: 5000,   daily_return: 500,    duration_days: 20, badge: "TRADE", weekend_cashback: 0, sort_order: 1 },
  { slug: "zen2", name: "Zen2", amount: 10000,  daily_return: 1000,   duration_days: 20, badge: "TRADE", weekend_cashback: 0, sort_order: 2 },
  { slug: "zen3", name: "Zen3", amount: 50000,  daily_return: 4200,   duration_days: 21, badge: "TRADE", weekend_cashback: 0, sort_order: 3 },
  { slug: "zen4", name: "Zen4", amount: 100000, daily_return: 8400,   duration_days: 22, badge: "TRADE", weekend_cashback: 0, sort_order: 4 },
  { slug: "zen5", name: "Zen5", amount: 150000, daily_return: 10500,  duration_days: 25, badge: "VIP",  weekend_cashback: 0, sort_order: 5 },
  { slug: "zen6", name: "Zen6", amount: 250000, daily_return: 21400,  duration_days: 26, badge: "VIP",  weekend_cashback: 0, sort_order: 6 },
  { slug: "zen7", name: "Zen7", amount: 350000, daily_return: 31070,  duration_days: 27, badge: "VIP",  weekend_cashback: 0, sort_order: 7 },
  { slug: "zen8", name: "Zen8", amount: 500000, daily_return: 40400,  duration_days: 30, badge: "VIP",  weekend_cashback: 0, sort_order: 8 },
];

/** Derived helpers used across product cards. */
export function totalReturn(p: Pick<Plan, "daily_return" | "duration_days">) {
  return p.daily_return * p.duration_days;
}
export function roiPercent(p: Pick<Plan, "amount" | "daily_return" | "duration_days">) {
  const earn = p.daily_return * p.duration_days - p.amount;
  return Math.round((earn / p.amount) * 100);
}
