import type { SupabaseClient } from '@supabase/supabase-js';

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

  const corpus = [
    hints.filename ?? '',
    hints.headerText ?? '',
    ...(hints.narrationSample ?? []).slice(0, 15),
  ]
    .join(' ')
    .toUpperCase();

  if (!corpus.trim()) return null;

  // 1. Both institution and last-4 digits match -> highest confidence
  const bothMatches = scopedAccounts.filter(
    (a) => hasInstitutionMatch(a, corpus) && hasLast4Match(a, corpus),
  );
  if (bothMatches.length === 1) return bothMatches[0];
  if (bothMatches.length > 1) return null;

  // 2. Unambiguous 4-digit suffix match
  const last4Matches = scopedAccounts.filter(
    (a) => (a.last4 ?? '').replace(/\D/g, '').length >= 4 && hasLast4Match(a, corpus),
  );
  if (last4Matches.length === 1) return last4Matches[0];
  if (last4Matches.length > 1) return null;

  // 3. Unambiguous institution match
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
      .select('id, original_filename, financial_account_id')
      .eq('id', documentId)
      .eq('workspace_id', workspaceId)
      .maybeSingle(),
  ]);

  if (!workspace || workspace.workspace_type !== 'personal' || !doc) {
    return { linkedAccountId: null, duplicateCount: 0 };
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
      narrationSample: hints.narrationSample,
      currency: hints.currency,
    });

    if (!matched) {
      return { linkedAccountId: null, duplicateCount: 0 };
    }

    const { error: updateError } = await db
      .from('documents')
      .update({ financial_account_id: matched.id })
      .eq('id', documentId)
      .eq('workspace_id', workspaceId)
      .is('financial_account_id', null);

    if (updateError) {
      return { linkedAccountId: null, duplicateCount: 0 };
    }
    targetAccountId = matched.id;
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

  return { linkedAccountId: targetAccountId, duplicateCount };
}
