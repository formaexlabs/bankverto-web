import type { SupabaseClient } from '@supabase/supabase-js';
import type { CABankAccount } from './ca-bank-accounts';
import { sumDecimals } from './decimal-format';

export type ContraCandidateTransaction = {
  id: string;
  document_id: string;
  bank_account_id: string | null;
  transaction_date: string;
  amount: string;
  direction: 'debit' | 'credit';
  merchant_raw: string | null;
  description: string | null;
  bank_reference?: string | null;
  voucher_type?: string | null;
  paired_transaction_id?: string | null;
  exported_at?: string | null;
};

export type ContraPair = {
  debitTxId: string;
  creditTxId: string;
  fromAccountId: string;
  toAccountId: string;
  fromLedger: string;
  toLedger: string;
  amount: string;
  dateDiffDays: number;
  businessDaysDiff: number;
};

const TRANSFER_INDICATOR_RE = /\b(NEFT|RTGS|IMPS|TRF|TRANSFER|SELF|OWN|CONTRA|INTERNAL|SWEEP|FT|UPI|CHQ|CHEQUE|CLG|CLEARING|INTERBANK|FUND\s+TRANSFER)\b/i;

function businessDaysBetweenMs(ta: number, tb: number): number {
  if (Number.isNaN(ta) || Number.isNaN(tb)) return 999;
  const start = Math.min(ta, tb);
  const end = Math.max(ta, tb);
  if (start === end) return 0;
  let businessDays = 0;
  for (let t = start + 86400000; t <= end; t += 86400000) {
    const day = new Date(t).getUTCDay();
    if (day !== 0 && day !== 6) businessDays++;
  }
  return businessDays;
}

export function businessDaysBetween(a: string, b: string): number {
  return businessDaysBetweenMs(Date.parse(a + 'T00:00:00Z'), Date.parse(b + 'T00:00:00Z'));
}

function normalizeRef(ref: string | null | undefined): string {
  return (ref ?? '').replace(/[^A-Za-z0-9]/g, '').toUpperCase();
}

function normalizeAmount(val: string | number): string {
  return sumDecimals([String(val).replace(/^-/, '')]);
}

export function findContraPairs(
  transactions: ContraCandidateTransaction[],
  accounts: CABankAccount[],
  clientName?: string | null,
): ContraPair[] {
  if (accounts.length < 2) return [];
  const accountById = new Map(accounts.map((a) => [a.id, a]));
  const bankNameUpperById = new Map(accounts.map((a) => [a.id, a.bank_name.trim().toUpperCase()]));
  const normalizedClient = (clientName ?? '').trim().toUpperCase();
  const hasClientName = normalizedClient.length >= 4;

  type NormalizedCandidate = {
    tx: ContraCandidateTransaction;
    acc: CABankAccount;
    bankUpper: string;
    amt: string;
    text: string;
    ref: string;
    dateMs: number;
    hasTransferKeyword: boolean;
    hasClientSelfName: boolean;
  };

  const debits: NormalizedCandidate[] = [];
  const creditsByAmount = new Map<string, NormalizedCandidate[]>();

  for (const t of transactions) {
    if (!t.bank_account_id || t.exported_at || t.paired_transaction_id) continue;
    const acc = accountById.get(t.bank_account_id);
    if (!acc) continue;
    const text = `${t.merchant_raw ?? ''} ${t.description ?? ''}`.toUpperCase();
    const item: NormalizedCandidate = {
      tx: t,
      acc,
      bankUpper: bankNameUpperById.get(acc.id) ?? '',
      amt: normalizeAmount(t.amount),
      text,
      ref: normalizeRef(t.bank_reference),
      dateMs: Date.parse(t.transaction_date + 'T00:00:00Z'),
      hasTransferKeyword: TRANSFER_INDICATOR_RE.test(text),
      hasClientSelfName: hasClientName && text.includes(normalizedClient),
    };
    if (t.direction === 'debit') {
      debits.push(item);
    } else if (t.direction === 'credit') {
      let bucket = creditsByAmount.get(item.amt);
      if (!bucket) {
        bucket = [];
        creditsByAmount.set(item.amt, bucket);
      }
      bucket.push(item);
    }
  }

  const usedCredits = new Set<string>();
  const pairs: ContraPair[] = [];

  for (const debit of debits) {
    const bucket = creditsByAmount.get(debit.amt);
    if (!bucket) continue;

    let bestCredit: NormalizedCandidate | null = null;
    let bestSameRef = false;
    let bestBizDiff = Infinity;
    let bestCalDiff = Infinity;

    for (const credit of bucket) {
      if (usedCredits.has(credit.tx.id)) continue;
      if (credit.tx.bank_account_id === debit.tx.bank_account_id) continue;

      const calDiff = Number.isNaN(debit.dateMs) || Number.isNaN(credit.dateMs)
        ? 999
        : Math.abs(Math.round((debit.dateMs - credit.dateMs) / 86400000));
      // Any span of 6+ calendar days contains at least 4 business days (at most 2 weekend days).
      if (calDiff > 5) continue;
      const bizDiff = businessDaysBetweenMs(debit.dateMs, credit.dateMs);
      if (bizDiff > 3) continue;

      const sameRef = debit.ref.length >= 6 && credit.ref.length >= 6 && debit.ref === credit.ref;
      if (!sameRef) {
        if (debit.ref.length >= 6 && credit.ref.length >= 6) continue;
        const hasTransferKeyword = debit.hasTransferKeyword || credit.hasTransferKeyword;
        const hasCrossAccountDigits =
          Boolean(credit.acc.account_number_last4 && debit.text.includes(credit.acc.account_number_last4)) ||
          Boolean(debit.acc.account_number_last4 && credit.text.includes(debit.acc.account_number_last4));
        const hasCrossBankName =
          (credit.bankUpper.length >= 3 && debit.text.includes(credit.bankUpper)) ||
          (debit.bankUpper.length >= 3 && credit.text.includes(debit.bankUpper));
        const hasClientSelfName = debit.hasClientSelfName || credit.hasClientSelfName;
        if (!hasTransferKeyword && !hasCrossAccountDigits && !hasCrossBankName && !hasClientSelfName) {
          continue;
        }
      }

      const isBetter =
        bestCredit === null ||
        (sameRef !== bestSameRef ? sameRef :
          bizDiff !== bestBizDiff ? bizDiff < bestBizDiff :
          calDiff < bestCalDiff);
      if (isBetter) {
        bestCredit = credit;
        bestSameRef = sameRef;
        bestBizDiff = bizDiff;
        bestCalDiff = calDiff;
      }
    }

    if (bestCredit) {
      usedCredits.add(bestCredit.tx.id);
      pairs.push({
        debitTxId: debit.tx.id,
        creditTxId: bestCredit.tx.id,
        fromAccountId: debit.acc.id,
        toAccountId: bestCredit.acc.id,
        fromLedger: debit.acc.tally_ledger_name,
        toLedger: bestCredit.acc.tally_ledger_name,
        amount: debit.amt,
        dateDiffDays: bestCalDiff,
        businessDaysDiff: bestBizDiff,
      });
    }
  }

  return pairs;
}

export async function runContraAutoPairing(
  db: SupabaseClient,
  workspaceId: string,
  clientId: string,
): Promise<{ pairedCount: number; pairs: ContraPair[] }> {
  const [{ data: accounts }, { data: client }, { data: docs }] = await Promise.all([
    db
      .from('ca_client_bank_accounts')
      .select('*')
      .eq('workspace_id', workspaceId)
      .eq('client_id', clientId),
    db
      .from('ca_clients')
      .select('name')
      .eq('id', clientId)
      .eq('workspace_id', workspaceId)
      .maybeSingle(),
    db
      .from('documents')
      .select('id, bank_account_id, client_documents!inner(client_id)')
      .eq('workspace_id', workspaceId)
      .eq('client_documents.client_id', clientId)
      .not('bank_account_id', 'is', null),
  ]);

  if (!accounts || accounts.length < 2 || !docs?.length) {
    return { pairedCount: 0, pairs: [] };
  }
  const docBankMap = new Map(docs.map((d) => [d.id, d.bank_account_id as string]));

  const { data: txs } = await db
    .from('transactions')
    .select('id, document_id, transaction_date, amount, direction, merchant_raw, description, bank_reference, voucher_type, paired_transaction_id, exported_at')
    .eq('workspace_id', workspaceId)
    .in('document_id', docs.map((d) => d.id))
    .is('exported_at', null)
    .is('paired_transaction_id', null)
    .limit(5000);

  if (!txs?.length) return { pairedCount: 0, pairs: [] };

  const candidates: ContraCandidateTransaction[] = txs.map((t) => ({
    id: t.id,
    document_id: t.document_id,
    bank_account_id: docBankMap.get(t.document_id) ?? null,
    transaction_date: t.transaction_date,
    amount: String(t.amount),
    direction: t.direction as 'debit' | 'credit',
    merchant_raw: t.merchant_raw,
    description: t.description,
    bank_reference: t.bank_reference,
    voucher_type: t.voucher_type,
    paired_transaction_id: t.paired_transaction_id,
    exported_at: t.exported_at,
  }));

  const pairs = findContraPairs(candidates, accounts as CABankAccount[], client?.name ?? null);
  const appliedPairs: ContraPair[] = [];
  for (const pair of pairs) {
    const contraPairId = crypto.randomUUID();
    const { error: pairErr } = await db.rpc('pair_ca_contra_transactions', {
      p_workspace: workspaceId,
      p_client: clientId,
      p_debit_tx: pair.debitTxId,
      p_credit_tx: pair.creditTxId,
      p_contra_pair_id: contraPairId,
    });

    if (!pairErr) {
      appliedPairs.push(pair);
      await Promise.all([
        db.rpc('set_ca_transaction_tally_override', {
          p_workspace: workspaceId,
          p_client: clientId,
          p_transaction: pair.debitTxId,
          p_ledger: pair.toLedger,
          p_voucher: 'Contra',
        }).then(() => undefined, () => undefined),
        db.rpc('set_ca_transaction_tally_override', {
          p_workspace: workspaceId,
          p_client: clientId,
          p_transaction: pair.creditTxId,
          p_ledger: pair.fromLedger,
          p_voucher: 'Contra',
        }).then(() => undefined, () => undefined),
      ]);
    }
  }

  return { pairedCount: appliedPairs.length, pairs: appliedPairs };
}
