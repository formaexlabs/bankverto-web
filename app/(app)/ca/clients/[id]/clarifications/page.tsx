import { notFound, redirect } from "next/navigation";
import { loadCAClientHubData } from "@/lib/ca-client-hub";
import CAClientSubNav from "../CAClientSubNav";
import ClarificationsClient from "./ClarificationsClient";

export default async function ClientClarificationsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const hub = await loadCAClientHubData(id);
  if (!hub) redirect("/login");
  if (hub.notFound) notFound();

  const suspenseLedger = hub.tallyProfile?.suspense_ledger || "Suspense A/c";
  const suspenseRows = hub.transactions.filter(
    (t) => !t.ledger_account || t.ledger_account.toLowerCase() === suspenseLedger.toLowerCase() || t.ca_flagged_for_query,
  );

  return (
    <div className="workspace-page">
      <CAClientSubNav
        clientId={id}
        clientName={hub.client.name}
        fyStart={hub.fyStart}
        caRole={hub.caRole}
        counters={hub.counters}
      />
      <ClarificationsClient
        workspaceId={hub.workspaceId}
        clientId={id}
        suspenseRows={suspenseRows}
        ledgers={hub.tallyProfile?.ledgers || []}
        canRoundtrip={hub.features.ca_suspense_roundtrip}
      />
    </div>
  );
}
