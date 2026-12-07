import { notFound, redirect } from "next/navigation";
import { loadCAClientHubData } from "@/lib/ca-client-hub";
import CAClientSubNav from "../CAClientSubNav";
import ExportsCenterClient from "./ExportsCenterClient";

export default async function ClientExportsPage({ params }: { params: Promise<{ id: string }> }) {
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
      <ExportsCenterClient
        workspaceId={hub.workspaceId}
        clientId={id}
        documents={hub.documents}
        bankAccounts={hub.bankAccounts}
        tallyProfile={hub.tallyProfile}
        initialExports={hub.exports}
        counters={hub.counters}
        accountHealth={hub.accountHealth}
        caRole={hub.caRole}
        canMakerReviewer={hub.features.ca_maker_reviewer_workflow}
      />
    </div>
  );
}
