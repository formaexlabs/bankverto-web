import Link from "next/link";
import { hasCABulkUpload } from "@/lib/ca-plan-catalog";
import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { getPracticeStatus } from "@/lib/ca-practice-status";
import CAClientsOverviewClient, { type CAClientRow } from "../CAClientsOverviewClient";

export default async function CAWorkspaceClientsPage({
  searchParams,
}: {
  searchParams: Promise<{ workspaceId?: string }>;
}) {
  const supabase = await createClient();
  const [
    {
      data: { user },
    },
    query,
    jar,
    { data: memberships },
  ] = await Promise.all([
    supabase.auth.getUser(),
    searchParams,
    cookies(),
    supabase.rpc("get_user_ca_workspaces"),
  ]);
  if (!user) return null;

  const requested = query.workspaceId || jar.get("bankverto_ca_workspace")?.value;
  const membership = requested
    ? (memberships || []).find((w: { workspace_id: string }) => w.workspace_id === requested)
    : (memberships || []).find((w: { role: string }) => ["owner", "admin"].includes(w.role)) || (memberships || [])[0];

  if (!membership) {
    return (
      <div className="workspace-card">
        <h1 className="caldera-compact-heading ca-mb-12">
          No CA Practice Workspace Yet
        </h1>
        <p className="ca-mb-20">Create a CA workspace to manage clients, 12-month FY strips, and TallyPrime exports.</p>
        <Link href="/workspaces/new" className="capsule-btn capsule-primary">
          Create CA Workspace
        </Link>
      </div>
    );
  }

  const workspaceId = membership.workspace_id;
  const [{ data: clients }, workflow, { data: paygRows }, { data: exportsData }, { data: usageRows }] = await Promise.all([
    supabase
      .from("ca_clients")
      .select("id, name, pan_gstin, default_fy_start")
      .eq("workspace_id", workspaceId)
      .eq("status", "active")
      .order("name"),
    getPracticeStatus(supabase, workspaceId),
    supabase
      .from("payg_credit_ledger")
      .select("remaining_pages,expires_at")
      .eq("workspace_id", workspaceId)
      .gt("pages_delta", 0)
      .gt("remaining_pages", 0)
      .gt("expires_at", new Date().toISOString()),
    supabase.from("exports").select("client_id, created_at").eq("workspace_id", workspaceId).order("created_at", { ascending: false }),
    supabase.rpc("get_ca_workspace_usage", { p_workspace_id: workspaceId }),
  ]);

  const usage = Array.isArray(usageRows) ? usageRows[0] : usageRows;
  const paygBalance = usage?.payg_balance != null
    ? Math.max(0, Number(usage.payg_balance))
    : Math.max(
        0,
        (paygRows || []).reduce((sum: number, row: { remaining_pages?: number | null }) => sum + Number(row.remaining_pages || 0), 0),
      );

  const exportMap = new Map<string, string>();
  for (const exp of exportsData || []) {
    if (exp.client_id && !exportMap.has(exp.client_id)) {
      exportMap.set(exp.client_id, exp.created_at);
    }
  }

  const statusMap = new Map(workflow.rows.map((r) => [r.client_id, r]));

  const rows: CAClientRow[] = (clients || []).map((c: any) => {
    const st = statusMap.get(c.id);
    return {
      id: c.id,
      name: c.name,
      pan_gstin: c.pan_gstin ?? null,
      default_fy_start: c.default_fy_start ?? 2025,
      coverageCount: st?.statements ? Math.min(12, st.statements) : 0,
      reviewCount: st?.review_rows ?? 0,
      suspenseCount: st?.unmapped_rows ?? 0,
      balanceHealth: !st?.statements ? "none" : (st?.open_reconciliation ?? 0) > 0 ? "gaps" : "ok",
      lastExportedAt: exportMap.get(c.id) ?? null,
    };
  });

  return (
    <CAClientsOverviewClient
      workspaceId={workspaceId}
      workspaceName={membership.workspace_name || "CA Practice"}
      planName={usage?.plan_name || "CA Free"}
      pagesUsed={Number(usage?.pages_used ?? 0)}
      pageLimit={Number(usage?.page_limit ?? 25)}
      paygBalance={paygBalance}
      canBulkUpload={await hasCABulkUpload(supabase, user.id, workspaceId)}
      initialClients={rows}
    />
  );
}
