import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { revalidateMemberData } from "@/lib/data";

/**
 * GET|POST /api/settle
 * Runs the daily-credit maturity loop. Primary schedule is pg_cron
 * (supabase/cron.sql). This route is the Vercel Cron / curl fallback.
 * Vercel Cron is a GET with Authorization: Bearer CRON_SECRET.
 * Money moves here are NOT gated by the withdrawal window.
 */
async function settle(req: Request) {
  const secret = process.env.SETTLE_SECRET || process.env.CRON_SECRET;
  const provided =
    req.headers.get("x-settle-secret") ||
    req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");

  // Fail CLOSED: with no secret configured, this money-moving endpoint must
  // not run at all — use the admin desk's qm_admin_run_payouts() instead.
  if (!secret) {
    return NextResponse.json({ error: "SETTLE_SECRET is not configured" }, { status: 503 });
  }
  if (provided !== secret) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const supabase = createAdminClient();
  const { data, error } = await supabase.rpc("qm_pay_due_days");
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  revalidateMemberData();
  return NextResponse.json({ ok: true, credits: data });
}

export async function GET(req: Request) {
  return settle(req);
}

export async function POST(req: Request) {
  return settle(req);
}
