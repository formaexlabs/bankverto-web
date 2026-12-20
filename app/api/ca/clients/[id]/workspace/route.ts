import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { requestedCAWorkspace } from "@/lib/ca-workspace-request";
import { financialYearStart } from "@/lib/fy-statement-coverage";
import { CLIENT_WORKSPACE_SECTIONS, loadClientInvoicesPage, loadClientRulesPage, loadClientTransactionsPage, loadClientWorkspace, loadClientWorkspaceSummary } from "@/lib/ca-client-workspace";
import { isUUID } from "@/lib/request-validation";

export async function GET(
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

  const url = new URL(request.url);
  const fyParam = Number(url.searchParams.get("fy"));
  const fyStart = Number.isInteger(fyParam) && fyParam >= 2020 && fyParam <= 2030 ? fyParam : financialYearStart();

  let workspaceId = requestedCAWorkspace(request);
  if (!workspaceId) {
    const { data: memberships } = await s.rpc("get_user_ca_workspaces");
    const manager = (memberships || []).find((w: { role: string }) => ["owner", "admin"].includes(w.role));
    workspaceId = manager?.workspace_id ?? null;
  }
  if (!workspaceId) return NextResponse.json({ error: "CA workspace not found" }, { status: 404 });

  const { data: client, error: clientErr } = await s
    .from("ca_clients")
    .select("id, name, email, pan_gstin, default_fy_start, status, created_at")
    .eq("workspace_id", workspaceId)
    .eq("id", clientId)
    .maybeSingle();

  if (clientErr || !client) return NextResponse.json({ error: "Client not found" }, { status: 404 });

  const section = url.searchParams.get("section");
  if (section !== null && !(CLIENT_WORKSPACE_SECTIONS as readonly string[]).includes(section)) {
    return NextResponse.json({ error: "Invalid section." }, { status: 400 });
  }
  const pageParam = url.searchParams.get("page");
  if (pageParam !== null && !/^[1-9][0-9]{0,3}$/.test(pageParam)) return NextResponse.json({ error: "Invalid page." }, { status: 400 });
  const page = pageParam ? Number(pageParam) : 1;
  const headers = { "Cache-Control": "private, no-store" };
  const unavailable = () => NextResponse.json({ error: "Client workspace data is unavailable. Retry shortly." }, { status: 503 });

  // Compact summary and each list are separate responses; no request ever carries every row.
  if (section === "summary") {
    const { _docs, ...summary } = await loadClientWorkspaceSummary(s, workspaceId, client, fyStart);
    void _docs;
    return NextResponse.json(summary, { headers });
  }
  if (section === "transactions") {
    const result = await loadClientTransactionsPage(s, workspaceId, clientId, fyStart, page);
    return result ? NextResponse.json({ workspaceId, fyStart, section, ...result }, { headers }) : unavailable();
  }
  if (section === "rules") {
    const result = await loadClientRulesPage(s, workspaceId, page);
    return result ? NextResponse.json({ workspaceId, section, ...result }, { headers }) : unavailable();
  }
  if (section === "invoices") {
    const result = await loadClientInvoicesPage(s, workspaceId, clientId, page);
    return result ? NextResponse.json({ workspaceId, section, ...result }, { headers }) : unavailable();
  }
  return NextResponse.json(await loadClientWorkspace(s, workspaceId, client, fyStart), { headers });
}
