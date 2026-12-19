import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { revalidateMemberData } from "@/lib/data";
import { parseCallback, verifySignature } from "@/lib/gateway/marzpay";

/**
 * POST /api/callback — MarzPay collection and disbursement callbacks.
 * Accepts direct callback bodies and dashboard { data: ... } wrappers. HMAC is
 * verified over the RAW body before parsing; the RPC makes retries idempotent.
 */
export async function POST(req: Request) {
  const raw = await req.text();
  const timestamp = req.headers.get("x-marzpay-timestamp");
  const signature = req.headers.get("x-marzpay-signature");

  if (!verifySignature(raw, timestamp, signature)) {
    return NextResponse.json({ error: "invalid signature" }, { status: 401 });
  }

  let body: any;
  try {
    body = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: "bad json" }, { status: 400 });
  }

  const event = parseCallback(body);
  if (!event) return NextResponse.json({ ok: true, result: "IGNORED" });

  const supabase = createAdminClient();
  const { data, error } = await supabase.rpc("qm_hook_marzpay", {
    p_entity_id: event.entityId,
    p_kind: event.kind,
    p_status: event.status,
    p_tid: event.tid,
    p_net: event.net,
    p_charge: event.charge,
    p_payload: event.payload,
  });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  revalidateMemberData();
  return NextResponse.json({ ok: true, result: data });
}
