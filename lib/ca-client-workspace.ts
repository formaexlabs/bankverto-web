import type {SupabaseClient} from '@supabase/supabase-js';
import {coverageReport} from '@/lib/fy-statement-coverage';
import {CA_CLIENT_TX_SELECT, mapCAClientTransaction} from '@/lib/ca-client-transactions';

/** Page sizes for the client workspace. Each list is paged independently of the summary. */
export const CLIENT_WORKSPACE_PAGE_SIZE = {transactions: 100, rules: 50, invoices: 50} as const;
export const CLIENT_WORKSPACE_SECTIONS = ['summary', 'transactions', 'rules', 'invoices'] as const;
export type ClientWorkspaceSection = typeof CLIENT_WORKSPACE_SECTIONS[number];
export type WorkspaceClient = {id: string; name: string; email?: string | null; pan_gstin?: string | null; default_fy_start?: number | null; status?: string; created_at?: string};
const missingRpc = (error: {code?: string} | null | undefined) => ['PGRST202', '42883'].includes(String(error?.code));
const DOC_SELECT = 'document_id, documents(id, original_filename, status, page_count, source_sha256, source_deleted_at, ca_client_account_id, bank_account_id, review_period_start, review_period_end, statement_metadata, created_at)';

type Db = SupabaseClient;
type Page<T> = {items: T[]; total: number; page: number; pageSize: number};

async function clientDocuments(s: Db, clientId: string) {
  const {data} = await s.from('client_documents').select(DOC_SELECT).eq('client_id', clientId);
  return (data || []).map((row: any) => row.documents).filter(Boolean) as any[];
}

/** Exact per-document first and last transaction date from SQL, never from a sample of rows. */
async function documentBounds(s: Db, workspaceId: string, clientId: string, docIds: string[]) {
  const bounds = new Map<string, {min: string; max: string}>();
  if (!docIds.length) return bounds;
  const {data, error} = await s.rpc('get_ca_client_document_bounds', {p_workspace: workspaceId, p_client: clientId});
  if (!error && Array.isArray(data)) {
    for (const row of data) if (row.document_id && row.min_date && row.max_date) bounds.set(row.document_id, {min: row.min_date, max: row.max_date});
    return bounds;
  }
  if (!missingRpc(error)) return bounds;
  // Migration not applied yet: two index-backed single-row lookups per document instead of scanning rows.
  await Promise.all(docIds.slice(0, 200).map(async id => {
    const base = () => s.from('transactions').select('transaction_date').eq('workspace_id', workspaceId).eq('document_id', id).not('transaction_date', 'is', null).limit(1);
    const [lo, hi] = await Promise.all([base().order('transaction_date', {ascending: true}), base().order('transaction_date', {ascending: false})]);
    const min = lo.data?.[0]?.transaction_date, max = hi.data?.[0]?.transaction_date;
    if (min && max) bounds.set(id, {min, max});
  }));
  return bounds;
}

export async function loadClientTransactionsPage(s: Db, workspaceId: string, clientId: string, fyStart: number, page: number, docs?: any[]): Promise<Page<any> | null> {
  const documents = docs ?? await clientDocuments(s, clientId);
  const pageSize = CLIENT_WORKSPACE_PAGE_SIZE.transactions;
  if (!documents.length) return {items: [], total: 0, page, pageSize};
  const docIds = documents.map(d => d.id);
  const scoped = (q: any) => q.eq('workspace_id', workspaceId).in('document_id', docIds).gte('transaction_date', `${fyStart}-04-01`).lte('transaction_date', `${fyStart + 1}-03-31`);
  const from = (page - 1) * pageSize;
  const [rows, count, overrides] = await Promise.all([
    scoped(s.from('transactions').select(CA_CLIENT_TX_SELECT)).order('transaction_date', {ascending: false}).order('statement_sequence', {ascending: false, nullsFirst: false}).order('id', {ascending: false}).range(from, from + pageSize - 1),
    scoped(s.from('transactions').select('id', {count: 'exact', head: true})),
    s.from('ca_transaction_tally_overrides').select('transaction_id, ledger_account, voucher_type_override').eq('workspace_id', workspaceId).eq('client_id', clientId),
  ]);
  if (rows.error || count.error || typeof count.count !== 'number' || overrides.error) return null;
  const overrideMap = new Map((overrides.data || []).map((o: any) => [o.transaction_id, o]));
  const docMap = new Map(documents.map(d => [d.id, d]));
  return {items: (rows.data || []).map((t: any) => mapCAClientTransaction(t, overrideMap.get(t.id), docMap.get(t.document_id))), total: count.count, page, pageSize};
}

export async function loadClientRulesPage(s: Db, workspaceId: string, page: number): Promise<Page<any> | null> {
  const pageSize = CLIENT_WORKSPACE_PAGE_SIZE.rules, from = (page - 1) * pageSize;
  const {data, count, error} = await s.from('ca_rules').select('*', {count: 'exact'}).eq('workspace_id', workspaceId).order('created_at', {ascending: false}).order('id', {ascending: false}).range(from, from + pageSize - 1);
  return error || typeof count !== 'number' ? null : {items: data || [], total: count, page, pageSize};
}

export async function loadClientInvoicesPage(s: Db, workspaceId: string, clientId: string, page: number): Promise<Page<any> | null> {
  const pageSize = CLIENT_WORKSPACE_PAGE_SIZE.invoices, from = (page - 1) * pageSize;
  const {data, count, error} = await s.from('ca_invoices').select('*', {count: 'exact'}).eq('workspace_id', workspaceId).eq('client_id', clientId).order('invoice_date', {ascending: false}).order('id', {ascending: false}).range(from, from + pageSize - 1);
  return error || typeof count !== 'number' ? null : {items: data || [], total: count, page, pageSize};
}

/** Compact summary: no transaction, rule or invoice rows. Counts and ledger totals are SQL aggregates. */
export async function loadClientWorkspaceSummary(s: Db, workspaceId: string, client: WorkspaceClient, fyStart: number) {
  const clientId = client.id;
  const [allClients, accounts, bankAccounts, docs, tallyProfile, exportsList, ruleCount, invoiceCount, ledger] = await Promise.all([
    s.from('ca_clients').select('id, name').eq('workspace_id', workspaceId).eq('status', 'active').order('name'),
    s.from('ca_client_accounts').select('*').eq('workspace_id', workspaceId).eq('client_id', clientId).eq('active', true).order('created_at'),
    s.from('ca_client_bank_accounts').select('id, workspace_id, client_id, bank_name, account_number_last4, ifsc_code, account_type, tally_ledger_name, tally_group, currency, opening_balance, created_at, updated_at').eq('workspace_id', workspaceId).eq('client_id', clientId).order('created_at'),
    clientDocuments(s, clientId),
    s.from('ca_tally_profiles').select('*').eq('workspace_id', workspaceId).eq('client_id', clientId).maybeSingle(),
    s.from('exports').select('id, format, status, created_at, row_count').eq('workspace_id', workspaceId).eq('client_id', clientId).order('created_at', {ascending: false}).limit(10),
    s.from('ca_rules').select('id', {count: 'exact', head: true}).eq('workspace_id', workspaceId),
    s.from('ca_invoices').select('id', {count: 'exact', head: true}).eq('workspace_id', workspaceId).eq('client_id', clientId),
    s.rpc('get_ca_client_ledger_summary', {p_workspace: workspaceId, p_client: clientId, p_from: `${fyStart}-04-01`, p_to: `${fyStart + 1}-03-31`}),
  ]);
  const bounds = await documentBounds(s, workspaceId, clientId, docs.map(d => d.id));
  const coverage = coverageReport(docs.map(d => {
    const b = bounds.get(d.id);
    return {
      id: d.id, filename: d.original_filename, accountKey: d.bank_account_id || d.ca_client_account_id || 'default', bank_account_id: d.bank_account_id || null,
      currency: d.statement_metadata?.currency || 'INR', sha256: d.source_sha256 || null,
      start: d.review_period_start || d.statement_metadata?.period_start || b?.min || null,
      end: d.review_period_end || d.statement_metadata?.period_end || b?.max || null,
      labelled: d.status === 'completed', opening: d.statement_metadata?.opening_balance || null, closing: d.statement_metadata?.closing_balance || null,
      balanceVerified: d.statement_metadata?.net_change_check === 'matched',
    };
  }), fyStart);
  return {
    workspaceId, fyStart, client, clients: allClients.data || [], accounts: accounts.data || [], bankAccounts: bankAccounts.data || [],
    documents: docs, coverage, tallyProfile: tallyProfile.data || null, exports: exportsList.data || [],
    counts: {rules: ruleCount.count ?? null, invoices: invoiceCount.count ?? null},
    // null when the summary migration is not applied yet; the UI then labels figures as loaded-page only.
    ledger: ledger.error || !ledger.data ? null : ledger.data,
    _docs: docs,
  };
}

/** Summary plus the first page of each list: what the page needs to render without further requests. */
export async function loadClientWorkspace(s: Db, workspaceId: string, client: WorkspaceClient, fyStart: number) {
  const {_docs, ...summary} = await loadClientWorkspaceSummary(s, workspaceId, client, fyStart);
  const [tx, rules, invoices] = await Promise.all([
    loadClientTransactionsPage(s, workspaceId, client.id, fyStart, 1, _docs),
    loadClientRulesPage(s, workspaceId, 1),
    loadClientInvoicesPage(s, workspaceId, client.id, 1),
  ]);
  return {
    ...summary,
    transactions: tx?.items ?? [], rules: rules?.items ?? [], invoices: invoices?.items ?? [],
    counts: {transactions: tx?.total ?? null, rules: rules?.total ?? summary.counts.rules, invoices: invoices?.total ?? summary.counts.invoices},
    pages: {transactions: 1, rules: 1, invoices: 1},
    pageSizes: {...CLIENT_WORKSPACE_PAGE_SIZE},
    listsAvailable: Boolean(tx && rules && invoices),
  };
}
