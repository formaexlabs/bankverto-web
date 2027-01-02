import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { financialYearStart } from "@/lib/fy-statement-coverage";
import { loadClientWorkspace } from "@/lib/ca-client-workspace";
import CAClientWorkspaceClient from "./CAClientWorkspaceClient";

export default async function CAClientWorkspacePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id: clientId } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: memberships } = await supabase.rpc("get_user_ca_workspaces");
  const requested = (await cookies()).get("bankverto_ca_workspace")?.value;
  const membership = requested
    ? (memberships || []).find((w: { workspace_id: string }) => w.workspace_id === requested)
    : (memberships || []).find((w: { role: string }) => ["owner", "admin"].includes(w.role)) || (memberships || [])[0];

  if (!membership) return null;
  const workspaceId = membership.workspace_id;

  const { data: client } = await supabase
    .from("ca_clients")
    .select("id, name, email, pan_gstin, default_fy_start, status, created_at")
    .eq("workspace_id", workspaceId)
    .eq("id", clientId)
    .maybeSingle();

  if (!client) {
    return (
      <div className="workspace-card">
        <h1 className="caldera-compact-heading">Client Not Found</h1>
      </div>
    );
  }

  const fyStart = client.default_fy_start ?? financialYearStart();
  // Same loader as the workspace API: compact summary plus the first page of each list.
  const initialData = await loadClientWorkspace(supabase, workspaceId, client, fyStart);

  return (
    <CAClientWorkspaceClient
      clientId={clientId}
      initialData={initialData}
      canManageBankAccounts={["owner", "admin"].includes(membership.role)}
    />
  );
}
