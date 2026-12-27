import type { SupabaseClient } from '@supabase/supabase-js';
import {
  DETECTED_ACCOUNT_VERSION,
  extractIssuerAccountHints,
  extractPreTableHeaderBlock,
  findSuggestedFinancialAccount,
} from './bank-account-detection';

export type PersonalFinancialAccount = {
  id: string;
  name: string;
  institution: string | null;
  account_type: string;
  currency: string;
  last4: string | null;
  active: boolean;
};

const GENERIC_ACCOUNT_WORDS = new Set([
  'BANK',
  'ACCOUNT',
  'SAVINGS',
  'CURRENT',
  'CHECKING',
  'CARD',
  'CREDIT',
  'DEBIT',
  'WALLET',
  'PRIMARY',
  'PERSONAL',
  'MAIN',
  'MY',
]);

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function hasLast4Match(account: PersonalFinancialAccount, corpus: string): boolean {
  const raw = (account.last4 ?? '').trim().toUpperCase();
  if (raw.length < 3) return false;
  const digits = raw.replace(/\D/g, '');
  const suffix = digits.length >= 4 ? digits.slice(-4) : raw;
  if (suffix.length < 3) return false;
  const pattern = new RegExp(`(?:^|[^A-Z0-9])(?:X+|\\*+)?${escapeRegex(suffix)}(?:$|[^A-Z0-9])`, 'i');
  return pattern.test(corpus);
}

function institutionTokens(account: PersonalFinancialAccount): string[] {
  const rawInst = (account.institution ?? '').trim().toUpperCase();
  const tokens: string[] = [];
  if (rawInst.length >= 3) {
    tokens.push(rawInst);
    for (const part of rawInst.split(/[^A-Z0-9]+/)) {
      if (part.length >= 3 && !GENERIC_ACCOUNT_WORDS.has(part)) {
        tokens.push(part);
      }
    }
  }
  if (tokens.length === 0) {
    for (const part of account.name.trim().toUpperCase().split(/[^A-Z0-9]+/)) {
      if (part.length >= 3 && !GENERIC_ACCOUNT_WORDS.has(part)) {
        tokens.push(part);
      }
    }
  }
  return [...new Set(tokens)];
}

function hasInstitutionMatch(account: PersonalFinancialAccount, corpus: string): boolean {
  const tokens = institutionTokens(account);
  if (tokens.length === 0) return false;
  return tokens.some((token) => {
    if (token.includes(' ')) {
      return corpus.includes(token);
    }
    const wordRe = new RegExp(`(?:^|[^A-Z0-9])${escapeRegex(token)}(?:$|[^A-Z0-9])`, 'i');
    return wordRe.test(corpus);
  });
}

export function extractDetectedAccountHints(hints: {
  filename?: string | null;
  headerText?: string | null;
  narrationSample?: string[];
}): { bankName: string | null; last4: string | null } {
  const detected = extractIssuerAccountHints({
    filename: hints.filename,
    headerText: hints.headerText,
  });
  return { bankName: detected.bankName, last4: detected.last4 };
}

export function matchPersonalFinancialAccount(
  accounts: PersonalFinancialAccount[],
  hints: {
    filename?: string | null;
    headerText?: string | null;
    narrationSample?: string[];
    currency?: string | null;
  },
): PersonalFinancialAccount | null {
  const activeAccounts = accounts.filter((a) => a.active);
  if (activeAccounts.length === 0) return null;

  const currency = typeof hints.currency === 'string' ? hints.currency.trim().toUpperCase() : '';
  const scopedAccounts =
    currency && /^[A-Z]{3}$/.test(currency) && currency !== 'XXX'
      ? activeAccounts.filter((a) => a.currency === currency)
      : activeAccounts;
  if (scopedAccounts.length === 0) return null;

  // Issuer-anchored detection: strictly use pre-table header (and filename fallback),
  // never transaction narrations or counterparties.
  const detected = extractIssuerAccountHints({
    filename: hints.filename,
    headerText: hints.headerText,
  });

  if (detected.source === 'ambiguous') return null;

  if (detected.bankName) {
    return findSuggestedFinancialAccount(scopedAccounts, detected.bankName, detected.last4) ?? null;
  }

  // Fallback for non-catalog institution names present strictly in the pre-table header or filename.
  const headerBlock = extractPreTableHeaderBlock(hints.headerText);
  const corpus = [headerBlock, hints.filename ?? ''].join(' ').toUpperCase();
  if (!corpus.trim()) return null;

  const bothMatches = scopedAccounts.filter(
    (a) => hasInstitutionMatch(a, corpus) && hasLast4Match(a, corpus),
  );
  if (bothMatches.length === 1) return bothMatches[0];
  if (bothMatches.length > 1) return null;

  const institutionMatches = scopedAccounts.filter((a) => hasInstitutionMatch(a, corpus));
  if (institutionMatches.length === 1) return institutionMatches[0];

  return null;
}

export async function autoLinkPersonalFinancialAccount(
  db: SupabaseClient,
  workspaceId: string,
  documentId: string,
  hints: {
    filename?: string | null;
    headerText?: string | null;
    narrationSample?: string[];
    currency?: string | null;
  },
): Promise<{ linkedAccountId: string | null; duplicateCount: number }> {
  const [{ data: workspace }, { data: doc }] = await Promise.all([
    db.from('workspaces').select('workspace_type').eq('id', workspaceId).maybeSingle(),
    db
      .from('documents')
      .select('id, original_filename, financial_account_id, statement_metadata')
      .eq('id', documentId)
      .eq('workspace_id', workspaceId)
      .maybeSingle(),
  ]);

  if (!workspace || workspace.workspace_type !== 'personal' || !doc) {
    return { linkedAccountId: null, duplicateCount: 0 };
  }

  const detected = extractDetectedAccountHints({
    filename: hints.filename ?? doc.original_filename,
    headerText: hints.headerText,
    narrationSample: hints.narrationSample,
  });

  try {
    const currentMeta =
      doc.statement_metadata && typeof doc.statement_metadata === 'object' && !Array.isArray(doc.statement_metadata)
        ? (doc.statement_metadata as Record<string, unknown>)
        : {};
    await db
      .from('documents')
      .update({
        statement_metadata: {
          ...currentMeta,
          detected_bank_version: DETECTED_ACCOUNT_VERSION,
          detected_bank_name: detected.bankName,
          detected_account_last4: detected.last4,
        },
      })
      .eq('id', documentId)
      .eq('workspace_id', workspaceId);
  } catch {
    // Best-effort metadata persistence; must not block statement finalization.
  }

  let targetAccountId = doc.financial_account_id as string | null;

  if (!targetAccountId) {
    const { data: accounts } = await db
      .from('financial_accounts')
      .select('id, name, institution, account_type, currency, last4, active')
      .eq('workspace_id', workspaceId)
      .eq('active', true);

    const matched = matchPersonalFinancialAccount((accounts ?? []) as PersonalFinancialAccount[], {
      filename: hints.filename ?? doc.original_filename,
      headerText: hints.headerText,
      currency: hints.currency,
    });

    if (matched) {
      const { error: updateError } = await db
        .from('documents')
        .update({ financial_account_id: matched.id })
        .eq('id', documentId)
        .eq('workspace_id', workspaceId)
        .is('financial_account_id', null);

      if (!updateError) {
        targetAccountId = matched.id;
      }
    }
  }

  let duplicateCount = 0;
  try {
    const { data: dupRes, error: dupErr } = await db.rpc('detect_account_duplicate_transactions', {
      p_document_id: documentId,
      p_account_id: targetAccountId,
    });
    if (!dupErr && typeof dupRes === 'number') {
      duplicateCount = dupRes;
    }
  } catch {
    // Duplicate flagging is best-effort during finalization.
  }

  if (targetAccountId) {
    try {
      await db.rpc('auto_pair_personal_transfers', {
        p_workspace_id: workspaceId,
        p_window_days: 2,
      });
    } catch {
      // Auto-transfer pairing is best-effort during finalization.
    }
  }

  return { linkedAccountId: targetAccountId, duplicateCount };
}

function metadataHeaderText(meta: unknown): string {
  if (!meta || typeof meta !== 'object' || Array.isArray(meta)) return '';
  const m = meta as Record<string, unknown>;
  return [
    m.bank_name,
    m.institution,
    m.account_number,
    m.account_holder,
    m.account_label,
    m.header_text,
    m.currency,
  ]
    .filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
    .join(' ');
}

export async function sweepUnassignedStatementsForAccount(
  db: SupabaseClient,
  workspaceId: string,
  accountId: string,
): Promise<{ linkedCount: number; linkedDocumentIds: string[] }> {
  const [{ data: allAccounts }, { data: unassignedDocs }] = await Promise.all([
    db
      .from('financial_accounts')
      .select('id, name, institution, account_type, currency, last4, active')
      .eq('workspace_id', workspaceId)
      .eq('active', true),
    db
      .from('documents')
      .select('id, original_filename, statement_metadata')
      .eq('workspace_id', workspaceId)
      .is('financial_account_id', null)
      .order('created_at', { ascending: false })
      .limit(100),
  ]);

  const accounts = (allAccounts ?? []) as PersonalFinancialAccount[];
  const targetAccount = accounts.find((a) => a.id === accountId);
  if (!targetAccount || !unassignedDocs?.length) {
    return { linkedCount: 0, linkedDocumentIds: [] };
  }

  const linkedDocumentIds: string[] = [];
  for (const doc of unassignedDocs) {
    const { data: txSample } = await db
      .from('transactions')
      .select('merchant_raw, description, currency')
      .eq('workspace_id', workspaceId)
      .eq('document_id', doc.id)
      .limit(15);

    const narrationSample = (txSample ?? [])
      .flatMap((t) => [t.merchant_raw, t.description])
      .filter((v): v is string => typeof v === 'string' && v.trim().length > 0);
    const sampleCurrency =
      (txSample ?? []).find((t) => typeof t.currency === 'string' && /^[A-Z]{3}$/.test(t.currency) && t.currency !== 'XXX')
        ?.currency ?? null;

    const matched = matchPersonalFinancialAccount(accounts, {
      filename: doc.original_filename,
      headerText: metadataHeaderText(doc.statement_metadata),
      narrationSample,
      currency: sampleCurrency,
    });

    if (matched?.id !== accountId) continue;

    const { error: linkErr } = await db.rpc('set_document_financial_account', {
      p_document_id: doc.id,
      p_account_id: accountId,
    });
    if (!linkErr) {
      linkedDocumentIds.push(doc.id);
    }
  }

  return { linkedCount: linkedDocumentIds.length, linkedDocumentIds };
}
