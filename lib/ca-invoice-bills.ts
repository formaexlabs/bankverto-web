import type { SupabaseClient } from '@supabase/supabase-js';
import type { AccountingRow } from './accounting';

/** Attaches confirmed invoice bill allocations (<BILLALLOCATIONS.LIST>) to AccountingRow items. */
export async function attachInvoiceBillAllocations(
  s: SupabaseClient,
  workspaceId: string,
  rows: AccountingRow[],
): Promise<AccountingRow[]> {
  if (!rows.length || typeof s.from !== 'function') return rows;
  const txIds = rows.map((r) => r.id);
  const query = s.from('ca_invoice_matches');
  if (!query || typeof query.select !== 'function') return rows;
  let matches: any[] | null = null;
  try {
    const res = await query
      .select('transaction_id, matched_amount, ca_invoices(invoice_number, counterparty_name)')
      .eq('workspace_id', workspaceId)
      .in('transaction_id', txIds);
    matches = res?.data ?? null;
  } catch {
    matches = null;
  }
  if (!Array.isArray(matches) || !matches.length) return rows;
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
