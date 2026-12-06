import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { isUUID } from "@/lib/request-validation";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const s = await createClient();
  const {
    data: { user },
  } = await s.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id: clientId } = await params;
  if (!isUUID(clientId)) return NextResponse.json({ error: "Invalid client ID" }, { status: 400 });

  const body = (await request.json().catch(() => null)) as {
    workspaceId?: string;
    transactionId?: string;
    ledger?: string | null;
    voucherType?: string | null;
  } | null;

  if (!body?.workspaceId || !isUUID(body.workspaceId) || !body?.transactionId || !isUUID(body.transactionId)) {
    return NextResponse.json({ error: "Invalid override payload." }, { status: 400 });
  }

  const { error } = await s.rpc("set_ca_transaction_tally_override", {
    p_workspace: body.workspaceId,
    p_client: clientId,
    p_transaction: body.transactionId,
    p_ledger: body.ledger ? body.ledger.trim() : null,
    p_voucher: body.voucherType || null,
  });

  if (error) {
    return NextResponse.json({ error: error.message || "Could not save Tally override." }, { status: 400 });
  }
  return NextResponse.json({ ok: true });
}
