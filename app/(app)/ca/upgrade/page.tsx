import { createClient } from "@/lib/supabase/server";
import { loadCAUpgradeTiers } from "@/lib/ca-plan-catalog";
import UpgradeClient from "./UpgradeClient";

export const dynamic = "force-dynamic";

export default async function CAUpgradePage() {
  const supabase = await createClient();
  return <UpgradeClient tiers={await loadCAUpgradeTiers(supabase)} />;
}
