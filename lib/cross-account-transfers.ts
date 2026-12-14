import type { SupabaseClient } from '@supabase/supabase-js';
import { sumDecimals } from './decimal-format';
import { findContraPairs } from './ca-contra-pairing';
import type { CABankAccount } from './ca-bank-accounts';

export type CrossAccountCandidateInput = {
  id: string;
  document_id: string;
  account_id: string | null;
  transaction_date: string;
  amount: string | number;
  direction: 'debit' | 'credit';
  currency?: string | null;
  bank_reference?: string | null;
  merchant_raw?: string | null;
  description?: string | null;
  transaction_label?: string | null;
  paired?: boolean;
};

export type CrossAccountCandidatePair = {
  debitId: string;
  creditId: string;
  debitDate: string;
  creditDate: string;
  debitAccount: string;
  creditAccount: string;
  currency: string;
  amount: string;
  kind: 'transfer' | 'card_settlement';
  evidence: 'shared_reference' | 'transfer_label' | 'amount_date_match';
};

const TRANSFER_OR_CARD_RE =
  /\b(SELF|OWN|TRANSFER|TRF|NEFT|RTGS|IMPS|CONTRA|INTERNAL|SWEEP|CREDIT\s*CARD|CARD\s*BILL|CARD\s*PAYMENT|CC\s*BILL|CRED\s*CLUB|AUTOPAY)\b/i;

function normalizeRef(ref: string | null | undefined): string {
  return (ref ?? '').replace(/[^A-Za-z0-9]/g, '').toUpperCase();
}

function normalizePositiveAmount(val: string | number): string {
  return sumDecimals([String(val).replace(/^-/, '')]);
}

function calendarDaysBetween(a: string, b: string): number {
  const ta = Date.parse(a.slice(0, 10) + 'T00:00:00Z');
  const tb = Date.parse(b.slice(0, 10) + 'T00:00:00Z');
  if (Number.isNaN(ta) || Number.isNaN(tb)) return 999;
  return Math.abs(Math.round((ta - tb) / 86400000));
}

export function findCrossAccountTransferCandidates(params: {
  accounts: Array<{ id: string; name?: string | null; account_type?: string | null }>;
  transactions: CrossAccountCandidateInput[];
  maxWindowDays?: number;
  documentIdFilter?: string;
}): CrossAccountCandidatePair[] {
  const { accounts, transactions, maxWindowDays = 3, documentIdFilter } = params;
  if (accounts.length < 2) return [];

  const accountById = new Map(accounts.map((a) => [a.id, a]));
  const eligible = transactions.filter(
    (t) =>
      !t.paired &&
      t.account_id &&
      accountById.has(t.account_id) &&
      t.currency &&
      t.currency !== 'XXX' &&
      Number(t.amount) > 0,
  );

  const debits = eligible.filter((t) => t.direction === 'debit');
  const credits = eligible.filter((t) => t.direction === 'credit');
  const usedCredits = new Set<string>();
  const pairs: CrossAccountCandidatePair[] = [];

  for (const debit of debits) {
    const debitAcc = accountById.get(debit.account_id!)!;
    const debitAmt = normalizePositiveAmount(debit.amount);
    const debitRef = normalizeRef(debit.bank_reference);
    const debitText = `${debit.transaction_label ?? ''} ${debit.description ?? ''} ${debit.merchant_raw ?? ''}`;

    const matches = credits
      .filter((credit) => {
        if (usedCredits.has(credit.id)) return false;
        if (credit.account_id === debit.account_id) return false;
        if (credit.currency !== debit.currency) return false;
        if (normalizePositiveAmount(credit.amount) !== debitAmt) return false;
        if (documentIdFilter && debit.document_id !== documentIdFilter && credit.document_id !== documentIdFilter) {
          return false;
        }
        const dayDiff = calendarDaysBetween(debit.transaction_date, credit.transaction_date);
        if (dayDiff > maxWindowDays) return false;

        const creditRef = normalizeRef(credit.bank_reference);
        if (debitRef.length >= 6 && creditRef.length >= 6 && debitRef !== creditRef) {
          return false;
        }
        return true;
      })
      .map((credit) => {
        const creditAcc = accountById.get(credit.account_id!)!;
        const creditRef = normalizeRef(credit.bank_reference);
        const sameRef = debitRef.length >= 6 && creditRef.length >= 6 && debitRef === creditRef;
        const creditText = `${credit.transaction_label ?? ''} ${credit.description ?? ''} ${credit.merchant_raw ?? ''}`;
        const hasTransferLabel =
          TRANSFER_OR_CARD_RE.test(debitText) || TRANSFER_OR_CARD_RE.test(creditText);
        const isCardSettlement =
          debitAcc.account_type === 'credit_card' || creditAcc.account_type === 'credit_card';
        const dayDiff = calendarDaysBetween(debit.transaction_date, credit.transaction_date);
        const score = (sameRef ? 100 : 0) + (isCardSettlement ? 20 : 0) + (hasTransferLabel ? 10 : 0) - dayDiff;
        const evidence: CrossAccountCandidatePair['evidence'] = sameRef
          ? 'shared_reference'
          : hasTransferLabel || isCardSettlement
            ? 'transfer_label'
            : 'amount_date_match';
        return { credit, creditAcc, isCardSettlement, evidence, score };
      })
      .sort((a, b) => b.score - a.score);

    const best = matches[0];
    if (!best) continue;

    usedCredits.add(best.credit.id);
    pairs.push({
      debitId: debit.id,
      creditId: best.credit.id,
      debitDate: debit.transaction_date,
      creditDate: best.credit.transaction_date,
      debitAccount: debitAcc.name || 'Account',
      creditAccount: best.creditAcc.name || 'Account',
      currency: debit.currency || 'INR',
      amount: debitAmt,
      kind: best.isCardSettlement ? 'card_settlement' : 'transfer',
      evidence: best.evidence,
    });
  }

  return pairs;
}

export async function getPersonalCrossAccountCandidates(
  supabase: SupabaseClient,
  workspaceId: string,
  opts?: { documentId?: string; from?: string; to?: string },
): Promise<CrossAccountCandidatePair[]> {
  const [{ data: accounts }, { data: docs }] = await Promise.all([
    supabase
      .from('financial_accounts')
      .select('id, name, account_type')
      .eq('workspace_id', workspaceId)
      .eq('active', true),
    supabase
      .from('documents')
      .select('id, financial_account_id')
      .eq('workspace_id', workspaceId)
      .eq('status', 'completed')
      .not('financial_account_id', 'is', null),
  ]);

  if (!accounts || accounts.length < 2 || !docs || docs.length < 2) return [];

  const docAccMap = new Map(docs.map((d) => [d.id, d.financial_account_id as string]));
  const docIds = docs.map((d) => d.id);

  let txQuery = supabase
    .from('transactions')
    .select(
      'id, document_id, transaction_date, amount::text, direction, currency, bank_reference, merchant_raw, description, transaction_label',
    )
    .eq('workspace_id', workspaceId)
    .in('document_id', docIds)
    .not('duplicate_candidate', 'is', true)
    .order('transaction_date', { ascending: false })
    .limit(1000);

  if (opts?.from) txQuery = txQuery.gte('transaction_date', opts.from);
  if (opts?.to) txQuery = txQuery.lte('transaction_date', opts.to);

  const [{ data: txs }, { data: links }] = await Promise.all([
    txQuery,
    supabase.from('transaction_links').select('debit_id, credit_id').eq('workspace_id', workspaceId),
  ]);

  if (!txs || txs.length < 2) return [];

  const linkedIds = new Set<string>();
  for (const l of links ?? []) {
    if (l.debit_id) linkedIds.add(l.debit_id);
    if (l.credit_id) linkedIds.add(l.credit_id);
  }

  const inputs: CrossAccountCandidateInput[] = txs.map((t: any) => ({
    id: t.id,
    document_id: t.document_id,
    account_id: docAccMap.get(t.document_id) ?? null,
    transaction_date: t.transaction_date,
    amount: t.amount,
    direction: t.direction === 'credit' ? 'credit' : 'debit',
    currency: t.currency,
    bank_reference: t.bank_reference,
    merchant_raw: t.merchant_raw,
    description: t.description,
    transaction_label: t.transaction_label,
    paired: linkedIds.has(t.id),
  }));

  return findCrossAccountTransferCandidates({
    accounts,
    transactions: inputs,
    maxWindowDays: 3,
    documentIdFilter: opts?.documentId,
  });
}

export async function getCaDocumentContraCandidateSummary(
  supabase: SupabaseClient,
  workspaceId: string,
  documentId?: string,
): Promise<{ clientId: string | null; count: number }> {
  if (!documentId) return { clientId: null, count: 0 };

  const { data: link } = await supabase
    .from('client_documents')
    .select('client_id')
    .eq('document_id', documentId)
    .maybeSingle();

  const clientId = link?.client_id ?? null;
  if (!clientId) return { clientId: null, count: 0 };

  const [{ data: bankAccounts }, { data: clientDocs }] = await Promise.all([
    supabase
      .from('ca_bank_accounts')
      .select('id, workspace_id, client_id, bank_name, account_number_last4, tally_ledger_name, currency, created_at')
      .eq('workspace_id', workspaceId)
      .eq('client_id', clientId),
    supabase.from('client_documents').select('document_id').eq('client_id', clientId),
  ]);

  if (!bankAccounts || bankAccounts.length < 2 || !clientDocs || clientDocs.length < 2) {
    return { clientId, count: 0 };
  }

  const docIds = clientDocs.map((d) => d.document_id);
  const { data: docs } = await supabase
    .from('documents')
    .select('id, ca_bank_account_id')
    .eq('workspace_id', workspaceId)
    .in('id', docIds)
    .eq('status', 'completed');

  if (!docs || docs.length < 2) return { clientId, count: 0 };
  const docAccMap = new Map(docs.map((d) => [d.id, d.ca_bank_account_id as string | null]));

  const { data: txs } = await supabase
    .from('transactions')
    .select('id, document_id, transaction_date, amount::text, direction, merchant_raw, description, bank_reference, paired_transaction_id, exported_at')
    .eq('workspace_id', workspaceId)
    .in('document_id', docIds)
    .not('duplicate_candidate', 'is', true)
    .limit(1000);

  if (!txs || txs.length < 2) return { clientId, count: 0 };

  const pairs = findContraPairs(
    txs.map((t: any) => ({
      id: t.id,
      document_id: t.document_id,
      bank_account_id: docAccMap.get(t.document_id) ?? null,
      transaction_date: t.transaction_date,
      amount: String(t.amount),
      direction: t.direction === 'credit' ? 'credit' : 'debit',
      merchant_raw: t.merchant_raw,
      description: t.description,
      bank_reference: t.bank_reference,
      paired_transaction_id: t.paired_transaction_id,
      exported_at: t.exported_at,
    })),
    bankAccounts as CABankAccount[],
  );

  const relevantPairs = pairs.filter((p) => {
    const debitDoc = txs.find((t: any) => t.id === p.debitTxId)?.document_id;
    const creditDoc = txs.find((t: any) => t.id === p.creditTxId)?.document_id;
    return debitDoc === documentId || creditDoc === documentId;
  });

  return { clientId, count: relevantPairs.length };
}

export async function scanAndFlagWorkspaceCrossAccountTransfers(
  db: SupabaseClient,
  workspaceId: string,
  documentId: string,
): Promise<number> {
  const { data: ws } = await db
    .from('workspaces')
    .select('workspace_type')
    .eq('id', workspaceId)
    .maybeSingle();

  let count = 0;
  let clientId: string | null = null;
  const scope: 'personal' | 'ca' = ws?.workspace_type === 'ca' ? 'ca' : 'personal';

  if (scope === 'personal') {
    const pairs = await getPersonalCrossAccountCandidates(db, workspaceId, { documentId });
    count = pairs.length;
  } else {
    const summary = await getCaDocumentContraCandidateSummary(db, workspaceId, documentId);
    count = summary.count;
    clientId = summary.clientId;
  }

  const { data: doc } = await db
    .from('documents')
    .select('statement_metadata')
    .eq('id', documentId)
    .eq('workspace_id', workspaceId)
    .maybeSingle();

  const prevMeta =
    doc?.statement_metadata && typeof doc.statement_metadata === 'object'
      ? (doc.statement_metadata as Record<string, unknown>)
      : {};

  await db
    .from('documents')
    .update({
      statement_metadata: {
        ...prevMeta,
        cross_account_candidates: {
          count,
          scope,
          ...(clientId ? { client_id: clientId } : {}),
          scanned_at: new Date().toISOString(),
        },
      },
    })
    .eq('id', documentId)
    .eq('workspace_id', workspaceId);

  return count;
}
