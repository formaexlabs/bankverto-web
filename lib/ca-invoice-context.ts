import 'server-only';
import type {SupabaseClient} from '@supabase/supabase-js';
import type {AccountingRow} from '@/lib/accounting';
import {requestedCAWorkspace} from '@/lib/ca-workspace-request';
import {createClient} from '@/lib/supabase/server';

/** Scoped caller, checked at route layer and again by SECURITY DEFINER RPCs. */
export async function caInvoiceContext(request:Request){
 const s=await createClient();
 const {data:{user}}=await s.auth.getUser();
 if(!user)return null;
 const {data:memberships,error}=await s.rpc('get_user_ca_workspaces');
 if(error||!Array.isArray(memberships))return null;
 const requested=requestedCAWorkspace(request);
 const w=requested?memberships.find(x=>x.workspace_id===requested):
  memberships.find(x=>x.role==='owner'||x.role==='admin');
 if(!w||!['owner','admin'].includes(w.role))return null;
 const {data:manager,error:permissionError}=await s.rpc('is_ca_workspace_manager',{p_workspace_id:w.workspace_id});
 if(permissionError||manager!==true)return null;
 return {s,user,workspaceId:w.workspace_id as string};
}

/** Attaches confirmed invoice bill allocations (<BILLALLOCATIONS.LIST>) to AccountingRow items. */
export async function attachInvoiceBillAllocations(
 s: SupabaseClient,
 workspaceId: string,
 clientId: string,
 rows: AccountingRow[],
): Promise<AccountingRow[]> {
 if (!rows.length) return rows;
 const txIds = rows.map((r) => r.id);
 const { data: matches } = await s
  .from('ca_invoice_matches')
  .select('transaction_id, matched_amount, ca_invoices(invoice_number, counterparty_name)')
  .eq('workspace_id', workspaceId)
  .in('transaction_id', txIds);

 if (!matches?.length) return rows;
 const byTx = new Map<string, { invoiceNumber: string; ledger: string; amount: string }[]>();
 for (const m of matches as any[]) {
  const inv = Array.isArray(m.ca_invoices) ? m.ca_invoices[0] : m.ca_invoices;
  if (!inv?.invoice_number || !inv?.counterparty_name) continue;
  const list = byTx.get(m.transaction_id) ?? [];
  list.push({
   invoiceNumber: String(inv.invoice_number),
   ledger: String(inv.counterparty_name),
   amount: String(m.matched_amount),
  });
  byTx.set(m.transaction_id, list);
 }

 return rows.map((r) => {
  const bills = byTx.get(r.id);
  if (!bills?.length) return r;
  return {
   ...r,
   bill_allocations: [...(r.bill_allocations ?? []), ...bills],
  };
 });
}
