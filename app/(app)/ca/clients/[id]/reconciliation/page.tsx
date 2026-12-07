import { notFound, redirect } from "next/navigation";
import { loadCAClientHubData } from "@/lib/ca-client-hub";
import CAClientSubNav from "../CAClientSubNav";
import ReconciliationHubClient from "./ReconciliationHubClient";

export default async function ClientReconciliationPage({ params }: { params: Promise<{ id: string }> }) {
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
      <ReconciliationHubClient
        workspaceId={hub.workspaceId}
        clientId={id}
        invoices={hub.invoices}
        accountHealth={hub.accountHealth}
        canBillAllocations={hub.features.ca_invoice_bill_allocations}
      />
    </div>
  );
}
