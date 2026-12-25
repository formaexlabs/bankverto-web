import { createClient } from "@/lib/supabase/server";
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
  return <UpgradeClient tiers={await loadCAUpgradeTiers(supabase)} initialWorkspaceId={initialWorkspaceId} />;
}
