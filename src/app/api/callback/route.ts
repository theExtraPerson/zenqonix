import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { verifySignature } from "@/lib/gateway/shashura";

/**
 * POST /api/callback — the signed Shashura `transaction.finalized` webhook.
 * This route has NO session, so it runs through the service-role-only
 * qm_hook_shashura funnel. The signature is verified over the RAW body BEFORE
 * parsing. Settlement is idempotent (payment_events + already-credited cores).
 */
export async function POST(req: Request) {
  const raw = await req.text();
  const signature = req.headers.get("x-shashura-signature");

  if (!verifySignature(raw, signature)) {
    return NextResponse.json({ error: "invalid signature" }, { status: 401 });
  }

  let body: any;
  try {
    body = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: "bad json" }, { status: 400 });
  }

  // Docs payload: {event, environment, tid, external_ref, type: COLLECTION|
  // DISBURSEMENT, status: SUCCESSFUL|FAILED, amount, charge, net_amount, ...}
  const reference: string = body.external_ref ?? body.reference ?? "";
  const tid: string = body.tid ?? body.id ?? "";
  const rawStatus: string = String(body.status ?? body.state ?? "").toUpperCase();
  const status =
    rawStatus === "SUCCESSFUL" || rawStatus === "TS" || rawStatus.includes("SUCCESS") || rawStatus === "COMPLETED"
      ? "success"
      : rawStatus === "FAILED" || rawStatus === "TF" || rawStatus.includes("FAIL") || rawStatus.includes("REVERSE")
        ? "failed"
        : "pending";

  const kind =
    /WD-/.test(reference) || String(body.type ?? "").toUpperCase() === "DISBURSEMENT" ? "withdrawal" : "deposit";

  // Resolve the entity id from the deterministic reference.
  const match = reference.match(/(?:DEP|WD)-([0-9a-fA-F-]{36})/);
  const entityId = match?.[1];
  if (!entityId) return NextResponse.json({ error: "unresolved reference" }, { status: 200 });

  const supabase = createAdminClient();
  const { data, error } = await supabase.rpc("qm_hook_shashura", {
    p_entity_id: entityId,
    p_kind: kind,
    p_status: status,
    p_tid: tid || reference,
    p_net: body.netAmount ?? body.net_amount ?? null,
    p_charge: body.charge ?? body.fee ?? 0,
    p_payload: body,
  });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true, result: data });
}
