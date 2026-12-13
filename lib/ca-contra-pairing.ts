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

function daysBetween(a: string, b: string): number {
  const ta = Date.parse(a + 'T00:00:00Z');
  const tb = Date.parse(b + 'T00:00:00Z');
  if (Number.isNaN(ta) || Number.isNaN(tb)) return 999;
  return Math.abs(Math.round((ta - tb) / 86400000));
}

export function businessDaysBetween(a: string, b: string): number {
  const ta = Date.parse(a + 'T00:00:00Z');
  const tb = Date.parse(b + 'T00:00:00Z');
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
  const unexported = transactions.filter(
    (t) => t.bank_account_id && accountById.has(t.bank_account_id) && !t.exported_at && !t.paired_transaction_id,
  );
  const debits = unexported.filter((t) => t.direction === 'debit');
  const credits = unexported.filter((t) => t.direction === 'credit');
  const usedCredits = new Set<string>();
  const pairs: ContraPair[] = [];
  const normalizedClient = (clientName ?? '').trim().toUpperCase();

  for (const debit of debits) {
    const debitAcc = accountById.get(debit.bank_account_id!)!;
    const debitAmt = normalizeAmount(debit.amount);
    const debitText = `${debit.merchant_raw ?? ''} ${debit.description ?? ''}`.toUpperCase();
    const debitRef = normalizeRef(debit.bank_reference);

    const candidates = credits
      .filter((credit) => {
        if (usedCredits.has(credit.id)) return false;
        if (credit.bank_account_id === debit.bank_account_id) return false;
        if (normalizeAmount(credit.amount) !== debitAmt) return false;
        const bizDiff = businessDaysBetween(debit.transaction_date, credit.transaction_date);
        if (bizDiff > 3) return false;

        const creditAcc = accountById.get(credit.bank_account_id!)!;
        const creditText = `${credit.merchant_raw ?? ''} ${credit.description ?? ''}`.toUpperCase();
        const creditRef = normalizeRef(credit.bank_reference);
        const sameRef = debitRef.length >= 6 && creditRef.length >= 6 && debitRef === creditRef;
        if (sameRef) return true;
        if (debitRef.length >= 6 && creditRef.length >= 6 && debitRef !== creditRef) return false;

        const hasTransferKeyword =
          TRANSFER_INDICATOR_RE.test(debitText) || TRANSFER_INDICATOR_RE.test(creditText);
        const hasCrossAccountDigits =
          (creditAcc.account_number_last4 && debitText.includes(creditAcc.account_number_last4)) ||
          (debitAcc.account_number_last4 && creditText.includes(debitAcc.account_number_last4));
        const hasCrossBankName =
          (creditAcc.bank_name.trim().length >= 3 && debitText.includes(creditAcc.bank_name.trim().toUpperCase())) ||
          (debitAcc.bank_name.trim().length >= 3 && creditText.includes(debitAcc.bank_name.trim().toUpperCase()));
        const hasClientSelfName =
          normalizedClient.length >= 4 &&
          (debitText.includes(normalizedClient) || creditText.includes(normalizedClient));

        return hasTransferKeyword || Boolean(hasCrossAccountDigits) || hasCrossBankName || Boolean(hasClientSelfName);
      })
      .map((credit) => {
        const creditRef = normalizeRef(credit.bank_reference);
        const sameRef = debitRef.length >= 6 && creditRef.length >= 6 && debitRef === creditRef;
        const bizDiff = businessDaysBetween(debit.transaction_date, credit.transaction_date);
        const calDiff = daysBetween(debit.transaction_date, credit.transaction_date);
        return { credit, sameRef, bizDiff, calDiff };
      })
      .sort((a, b) => {
        if (a.sameRef !== b.sameRef) return a.sameRef ? -1 : 1;
        if (a.bizDiff !== b.bizDiff) return a.bizDiff - b.bizDiff;
        return a.calDiff - b.calDiff;
      });

    const best = candidates[0];
    if (best) {
      usedCredits.add(best.credit.id);
      const creditAcc = accountById.get(best.credit.bank_account_id!)!;
      pairs.push({
        debitTxId: debit.id,
        creditTxId: best.credit.id,
        fromAccountId: debitAcc.id,
        toAccountId: creditAcc.id,
        fromLedger: debitAcc.tally_ledger_name,
        toLedger: creditAcc.tally_ledger_name,
        amount: debitAmt,
        dateDiffDays: best.calDiff,
        businessDaysDiff: best.bizDiff,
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
  const { data: accounts } = await db
    .from('ca_client_bank_accounts')
    .select('*')
    .eq('workspace_id', workspaceId)
    .eq('client_id', clientId);

  if (!accounts || accounts.length < 2) {
    return { pairedCount: 0, pairs: [] };
  }

  const { data: client } = await db
    .from('ca_clients')
    .select('name')
    .eq('id', clientId)
    .eq('workspace_id', workspaceId)
    .maybeSingle();

  const { data: docs } = await db
    .from('documents')
    .select('id, bank_account_id, client_documents!inner(client_id)')
    .eq('workspace_id', workspaceId)
    .eq('client_documents.client_id', clientId)
    .not('bank_account_id', 'is', null);

  if (!docs?.length) return { pairedCount: 0, pairs: [] };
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
    const { error: debitErr } = await db
      .from('transactions')
      .update({
        voucher_type: 'Contra',
        paired_transaction_id: pair.creditTxId,
        is_contra_secondary: false,
        contra_pair_id: contraPairId,
      })
      .eq('id', pair.debitTxId)
      .eq('workspace_id', workspaceId);

    const { error: creditErr } = await db
      .from('transactions')
      .update({
        voucher_type: 'Contra',
        paired_transaction_id: pair.debitTxId,
        is_contra_secondary: true,
        contra_pair_id: contraPairId,
      })
      .eq('id', pair.creditTxId)
      .eq('workspace_id', workspaceId);

    if (!debitErr && !creditErr) {
      appliedPairs.push(pair);
      await db.rpc('set_ca_transaction_tally_override', {
        p_workspace: workspaceId,
        p_client: clientId,
        p_transaction: pair.debitTxId,
        p_ledger: pair.toLedger,
        p_voucher: 'Contra',
      }).then(() => undefined, () => undefined);
      await db.rpc('set_ca_transaction_tally_override', {
        p_workspace: workspaceId,
        p_client: clientId,
        p_transaction: pair.creditTxId,
        p_ledger: pair.fromLedger,
        p_voucher: 'Contra',
      }).then(() => undefined, () => undefined);
    }
  }

  return { pairedCount: appliedPairs.length, pairs: appliedPairs };
}
