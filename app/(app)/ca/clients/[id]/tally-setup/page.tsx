import { notFound, redirect } from "next/navigation";
import { loadCAClientHubData } from "@/lib/ca-client-hub";
import CAClientSubNav from "../CAClientSubNav";
import TallySetupClient from "./TallySetupClient";

export default async function TallySetupPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const hub = await loadCAClientHubData(id);
  if (!hub) redirect("/login");
  if (hub.notFound) notFound();

  return (
    <div className="workspace-page">
      <CAClientSubNav
        clientId={id}
        clientName={hub.client.name}
        fyStart={hub.fyStart}
        caRole={hub.caRole}
        counters={hub.counters}
      />
      <TallySetupClient
        workspaceId={hub.workspaceId}
        clientId={id}
        initialProfile={hub.tallyProfile}
        initialRules={hub.rules}
        transactions={hub.transactions}
      />
    </div>
  );
}
