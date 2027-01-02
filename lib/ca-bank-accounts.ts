import type { SupabaseClient } from '@supabase/supabase-js';
import { coverageReport, financialYearStart, type StatementCoverage } from './fy-statement-coverage';
import { accountStatementHealth, type AccountStatementHealth } from './account-statement-health';
import { statementBalanceEvidence } from './statement-evidence';

export type CABankAccount = {
  id: string;
  workspace_id: string;
  client_id: string;
  bank_name: string;
  account_number_last4: string | null;
  ifsc_code: string | null;
  account_type: 'current' | 'savings' | 'od_cc' | 'escrow';
  tally_ledger_name: string;
  tally_group: string;
  currency: string;
  opening_balance: string | number | null;
  created_at?: string;
  updated_at?: string;
};

export function matchBankAccountForStatement(
  accounts: CABankAccount[],
  hints: { filename?: string | null; accountLast4?: string | null; ifsc?: string | null; bankName?: string | null; narrationSample?: string[] },
): CABankAccount | null {
  if (!accounts.length) return null;
  const normalizedLast4 = (hints.accountLast4 ?? '').replace(/\D/g, '').slice(-4);
  const normalizedIfsc = (hints.ifsc ?? '').trim().toUpperCase();
  const textCorpus = [
    hints.filename ?? '',
    hints.bankName ?? '',
    ...(hints.narrationSample ?? []).slice(0, 10),
  ]
    .join(' ')
    .toUpperCase();

  // 1. Exact IFSC match
  if (normalizedIfsc) {
    const ifscMatch = accounts.find((a) => (a.ifsc_code ?? '').trim().toUpperCase() === normalizedIfsc);
    if (ifscMatch) return ifscMatch;
  }

  // 2. Exact account last-4 match
  if (normalizedLast4.length === 4) {
    const last4Match = accounts.find(
      (a) => (a.account_number_last4 ?? '').replace(/\D/g, '').slice(-4) === normalizedLast4,
    );
    if (last4Match) return last4Match;
  }

  // 3. Last-4 or IFSC mentioned in filename / narration corpus
  for (const acc of accounts) {
    const accIfsc = (acc.ifsc_code ?? '').trim().toUpperCase();
    if (accIfsc && textCorpus.includes(accIfsc)) return acc;
    const accLast4 = (acc.account_number_last4 ?? '').replace(/\D/g, '').slice(-4);
    if (accLast4.length === 4) {
      const escapedLast4 = accLast4.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      if (new RegExp(`(?<!\\d)${escapedLast4}(?!\\d)`).test(textCorpus)) return acc;
    }
  }

  // 4. Unique bank name match
  const bankMatches = accounts.filter((acc) => {
    const bank = acc.bank_name.trim().toUpperCase();
    return bank.length >= 3 && textCorpus.includes(bank);
  });
  if (bankMatches.length === 1) return bankMatches[0];

  // 5. If client has only one configured bank account, do not auto-bind blindly unless bank name matches
  return null;
}

export async function autoBindDocumentBankAccount(
  db: SupabaseClient,
  workspaceId: string,
  documentId: string,
  hints: { narrationSample?: string[]; bankName?: string | null; accountLast4?: string | null; ifsc?: string | null },
): Promise<{ boundAccountId: string | null; needsMapping: boolean }> {
  const { data: doc } = await db
    .from('documents')
    .select('id, original_filename, bank_account_id, statement_metadata')
    .eq('id', documentId)
    .eq('workspace_id', workspaceId)
    .maybeSingle();

  if (!doc) return { boundAccountId: null, needsMapping: false };
  if (doc.bank_account_id) return { boundAccountId: doc.bank_account_id, needsMapping: false };

  const { data: clientLink } = await db
    .from('client_documents')
    .select('client_id')
    .eq('document_id', documentId)
    .maybeSingle();

  if (!clientLink?.client_id) return { boundAccountId: null, needsMapping: false };

  const { data: accounts } = await db
    .from('ca_client_bank_accounts')
    .select('*')
    .eq('workspace_id', workspaceId)
    .eq('client_id', clientLink.client_id);

  const matched = matchBankAccountForStatement((accounts ?? []) as CABankAccount[], {
    filename: doc.original_filename,
    ...hints,
  });

  if (matched) {
    const nextMeta = {
      ...(doc.statement_metadata && typeof doc.statement_metadata === 'object' ? doc.statement_metadata : {}),
      needs_bank_ledger_mapping: false,
      bound_tally_ledger: matched.tally_ledger_name,
    };
    await db
      .from('documents')
      .update({ bank_account_id: matched.id, statement_metadata: nextMeta })
      .eq('id', documentId)
      .eq('workspace_id', workspaceId);
    return { boundAccountId: matched.id, needsMapping: false };
  }

  const nextMeta = {
    ...(doc.statement_metadata && typeof doc.statement_metadata === 'object' ? doc.statement_metadata : {}),
    needs_bank_ledger_mapping: true,
  };
  await db
    .from('documents')
    .update({ statement_metadata: nextMeta })
    .eq('id', documentId)
    .eq('workspace_id', workspaceId);
  return { boundAccountId: null, needsMapping: true };
}

export type BankAccountHealthSummary = {
  account: CABankAccount;
  health: AccountStatementHealth;
  continuityGaps: Array<{ fromDocId: string; toDocId: string; matches: boolean | null }>;
  missingMonths: string[];
  statementCount: number;
};

export function computeClientBankAccountHealth(
  accounts: CABankAccount[],
  documents: Array<{
    id: string;
    original_filename: string;
    bank_account_id?: string | null;
    status: string;
    review_period_start?: string | null;
    review_period_end?: string | null;
    statement_metadata?: Record<string, unknown> | null;
    source_sha256?: string | null;
  }>,
  fyYear = financialYearStart(),
): BankAccountHealthSummary[] {
  const today = new Date().toISOString().slice(0, 10);
  return accounts.map((account) => {
    const acctDocs = documents.filter((d) => d.bank_account_id === account.id && d.status === 'completed');
    const health = accountStatementHealth(
      acctDocs.map((d) => ({
        id: d.id,
        review_period_start: d.review_period_start ?? null,
        review_period_end: d.review_period_end ?? null,
        statement_metadata: d.statement_metadata ?? null,
      })),
      account.currency || 'INR',
      today,
    );

    const coverageInputs: StatementCoverage[] = acctDocs.map((d) => {
      const meta = d.statement_metadata ?? {};
      const evidence = statementBalanceEvidence(meta);
      return {
        id: d.id,
        filename: d.original_filename,
        accountKey: account.id,
        currency: account.currency || 'INR',
        sha256: d.source_sha256 ?? null,
        start: d.review_period_start ?? evidence.period_start ?? null,
        end: d.review_period_end ?? evidence.period_end ?? null,
        labelled: Boolean(d.review_period_start || evidence.period_start),
        opening: typeof meta.opening_balance === 'string' ? meta.opening_balance : null,
        closing: typeof meta.closing_balance === 'string' ? meta.closing_balance : null,
        balanceVerified: evidence.closing_balance_check !== 'mismatch' && evidence.closing_balance_check !== 'ambiguous',
      };
    });

    const cov = coverageReport(coverageInputs, fyYear);
    const continuityGaps = cov.bridges
      .filter((b) => b.matches === false)
      .map((b) => ({ fromDocId: b.first, toDocId: b.second, matches: b.matches }));

    return {
      account,
      health,
      continuityGaps,
      missingMonths: cov.accounts[0]?.missingMonths ?? health.missingMonths,
      statementCount: acctDocs.length,
    };
  });
}
