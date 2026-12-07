import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * POST /api/settle
 * Runs the daily-credit maturity loop. Scheduled inside the database via
 * pg_cron (see supabase/cron.sql); this route is the manual / external
 * fallback (e.g. a Vercel Cron or a curl). Guarded by a private shared secret.
 * Money moves here are NOT gated by the withdrawal window — the loop just
 * credits due earnings.
 */
export async function POST(req: Request) {
  const secret = process.env.SETTLE_SECRET;
  const provided = req.headers.get("x-settle-secret");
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
  return NextResponse.json({ ok: true, credits: data });
}
