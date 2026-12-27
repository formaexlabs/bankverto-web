import { createClient } from "@/lib/supabase/server";
import { loadBillingCatalog, loadPaygBalance } from "@/lib/billing-catalog";
import { loadCAUpgradeTiers } from "@/lib/ca-plan-catalog";
import UpgradeClient from "./UpgradeClient";

export const dynamic = "force-dynamic";

export default async function CAUpgradePage({
  searchParams,
}: {
  searchParams?: Promise<{ workspaceId?: string }>;
}) {
  const supabase = await createClient();
  const params = (await searchParams) ?? {};
  const initialWorkspaceId = typeof params.workspaceId === "string" ? params.workspaceId : undefined;
  const [tiers, catalog, wsListRes] = await Promise.all([
    loadCAUpgradeTiers(supabase),
    loadBillingCatalog(supabase, { family: "ca" }),
    supabase.rpc("get_user_ca_workspaces"),
  ]);

  const wsList = Array.isArray(wsListRes.data) ? wsListRes.data as { workspace_id: string }[] : [];
  const resolvedWsId =
    (initialWorkspaceId && wsList.find((w) => w.workspace_id === initialWorkspaceId)?.workspace_id) ||
    wsList[0]?.workspace_id ||
    null;
  const paygBalance = await loadPaygBalance(supabase, resolvedWsId);

  return (
    <UpgradeClient
      tiers={tiers}
      packs={catalog.packs}
      paygBalance={paygBalance}
      initialWorkspaceId={initialWorkspaceId}
    />
  );
}
