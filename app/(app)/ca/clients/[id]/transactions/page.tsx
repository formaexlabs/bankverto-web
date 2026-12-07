import { notFound, redirect } from "next/navigation";
import { loadCAClientHubData } from "@/lib/ca-client-hub";
import CAClientSubNav from "../CAClientSubNav";
import TransactionsWorkbenchClient from "./TransactionsWorkbenchClient";

export default async function ClientTransactionsPage({ params }: { params: Promise<{ id: string }> }) {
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
      <TransactionsWorkbenchClient
        workspaceId={hub.workspaceId}
        clientId={id}
        initialTransactions={hub.transactions}
        ledgers={hub.tallyProfile?.ledgers || []}
        bankAccounts={hub.bankAccounts}
        canSplitVouchers={hub.features.ca_split_vouchers}
        canContraPair={hub.features.ca_contra_auto_pairing}
        caRole={hub.caRole}
      />
    </div>
  );
}
