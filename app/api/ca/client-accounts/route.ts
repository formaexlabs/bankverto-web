import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { requestedCAWorkspace } from "@/lib/ca-workspace-request";
import { isUUID } from "@/lib/request-validation";

export async function GET(request: Request) {
  const s = await createClient();
  const {
    data: { user },
  } = await s.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const url = new URL(request.url);
  const clientId = url.searchParams.get("clientId");
  const workspaceId = requestedCAWorkspace(request);
  if (!workspaceId || !isUUID(clientId || "")) {
    return NextResponse.json({ error: "Valid workspace and client required." }, { status: 400 });
  }

  const { data, error } = await s
    .from("ca_client_accounts")
    .select("id, name, institution, account_type, last4, currency, active")
    .eq("workspace_id", workspaceId)
    .eq("client_id", clientId!)
    .eq("active", true)
    .order("created_at");

  if (error) return NextResponse.json({ error: "Could not load client accounts." }, { status: 503 });
  return NextResponse.json({ accounts: data ?? [] });
}

export async function POST(request: Request) {
  const s = await createClient();
  const {
    data: { user },
  } = await s.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = (await request.json().catch(() => null)) as {
    workspaceId?: string;
    clientId?: string;
    name?: string;
    institution?: string;
    accountType?: string;
    last4?: string;
    currency?: string;
  } | null;

  const workspaceId = body?.workspaceId || requestedCAWorkspace(request);
  const clientId = body?.clientId || "";
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  if (!workspaceId || !isUUID(clientId) || !name || name.length > 120) {
    return NextResponse.json({ error: "Valid workspace, client, and account name required." }, { status: 400 });
  }

  const { data, error } = await s
    .from("ca_client_accounts")
    .insert({
      workspace_id: workspaceId,
      client_id: clientId,
      name,
      institution: body?.institution?.trim() || null,
      account_type: body?.accountType || "bank",
      last4: body?.last4?.trim() || null,
      currency: (body?.currency || "INR").toUpperCase(),
    })
    .select("id, name, institution, account_type, last4, currency, active")
    .single();

  if (error) return NextResponse.json({ error: "Could not create client bank account." }, { status: 500 });
  return NextResponse.json({ account: data }, { status: 201 });
}
