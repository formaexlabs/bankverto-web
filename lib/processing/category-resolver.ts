import {CANONICAL_CATEGORIES} from '../transaction-intelligence.mjs';
import {categoryNameFromSlug,categorySlug} from '../semantic-enrichment.mjs';

export type WorkspaceCategory = {
  id: string;
  name: string;
  kind: string | null;
  workspace_id?: string | null;
};

export const EXTRA_CANONICAL_CATEGORIES = [
  {id: 31, name: 'Business Purchases', kind: 'expense'},
  {id: 32, name: 'Office & Packaging Supplies', kind: 'expense'},
  {id: 33, name: 'Personal Transfer', kind: 'transfer'},
  {id: 34, name: 'Suspense / Party Ledger', kind: 'transfer'},
] as const;

export const FULL_CANONICAL_CATEGORIES = [
  ...CANONICAL_CATEGORIES,
  ...EXTRA_CANONICAL_CATEGORIES.filter(
    (extra) => !CANONICAL_CATEGORIES.some((c) => c.name === extra.name),
  ),
] as const;

const DIRECTION_COMPATIBLE_KINDS: Record<'debit' | 'credit', Set<string>> = {
  debit: new Set(['expense', 'transfer']),
  credit: new Set(['income', 'transfer']),
};

export function normalizeCategoryKey(value: string): string {
  return String(value ?? '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

const FRIENDLY_AND_TALLY_ALIASES: Record<string, {debit?: string; credit?: string; any?: string}> = {
  'taxes and statutory': {any: 'Taxes & Government'},
  'payroll and statutory': {debit: 'Taxes & Government', credit: 'Salary & Payroll'},
  'duties and taxes': {any: 'Taxes & Government'},
  'direct taxes': {any: 'Taxes & Government'},
  'indirect taxes': {any: 'Taxes & Government'},
  'statutory payments': {any: 'Taxes & Government'},
  gst: {any: 'Taxes & Government'},
  tds: {any: 'Taxes & Government'},
  'payroll salary': {debit: 'Salary & Payroll', credit: 'Salary & Payroll'},
  salary: {any: 'Salary & Payroll'},
  wages: {any: 'Salary & Payroll'},
  'salaries and wages': {any: 'Salary & Payroll'},
  'bank charges': {any: 'Fees & Charges'},
  'bank charges and fees': {any: 'Fees & Charges'},
  'bank fee': {any: 'Fees & Charges'},
  penalties: {any: 'Fees & Charges'},
  'sms charges': {any: 'Fees & Charges'},
  'loan and emi': {any: 'Loans & EMIs'},
  'loans and emi': {any: 'Loans & EMIs'},
  'loans liability': {any: 'Loans & EMIs'},
  'internal contra transfer': {any: 'Transfers'},
  'contra transfer': {any: 'Transfers'},
  contra: {any: 'Transfers'},
  'self transfer': {any: 'Transfers'},
  'sweep transfer': {any: 'Transfers'},
  'transport and fuel': {any: 'Transport'},
  fuel: {any: 'Transport'},
  logistics: {any: 'Transport'},
  'logistics and transport': {any: 'Transport'},
  'healthcare and medical': {any: 'Healthcare'},
  medical: {any: 'Healthcare'},
  pharmacy: {any: 'Healthcare'},
  'groceries and supplies': {any: 'Groceries'},
  provisions: {any: 'Groceries'},
  'materials and maintenance': {any: 'Home & Maintenance'},
  'repairs and maintenance': {any: 'Home & Maintenance'},
  'building materials': {any: 'Home & Maintenance'},
  'office and packaging supplies': {any: 'Office & Packaging Supplies'},
  'office supplies': {any: 'Office & Packaging Supplies'},
  'printing and stationery': {any: 'Office & Packaging Supplies'},
  'stationery and printing': {any: 'Office & Packaging Supplies'},
  'software and telecom': {any: 'Software & SaaS'},
  'it and software': {any: 'Software & SaaS'},
  telecom: {any: 'Software & SaaS'},
  'internet and telecom': {any: 'Software & SaaS'},
  saas: {any: 'Software & SaaS'},
  'professional fees': {any: 'Professional Services'},
  'legal and professional': {any: 'Professional Services'},
  'audit fees': {any: 'Professional Services'},
  consultancy: {any: 'Professional Services'},
  'retail and merchandise': {any: 'Shopping'},
  merchandise: {any: 'Shopping'},
  'business purchases': {debit: 'Business Purchases', credit: 'Business & Client Receipts'},
  'trade vendors': {debit: 'Business Purchases', credit: 'Business & Client Receipts'},
  'business purchases trade vendors': {debit: 'Business Purchases', credit: 'Business & Client Receipts'},
  'purchase accounts': {debit: 'Business Purchases', credit: 'Refunds & Reversals'},
  purchases: {debit: 'Business Purchases', credit: 'Refunds & Reversals'},
  'direct expenses': {any: 'Business Purchases'},
  'sundry creditors': {debit: 'Business Purchases', credit: 'Refunds & Reversals'},
  'sundry debtors': {credit: 'Business & Client Receipts', debit: 'Personal Transfer'},
  'sales accounts': {credit: 'Business & Client Receipts', debit: 'Refunds & Reversals'},
  'direct incomes': {credit: 'Business & Client Receipts'},
  'indirect incomes': {credit: 'Income'},
  'indirect expenses': {any: 'Other'},
  'general expenses': {any: 'Other'},
  'personal transfer': {any: 'Personal Transfer'},
  'p2p transfer': {any: 'Personal Transfer'},
  'suspense party ledger': {any: 'Suspense / Party Ledger'},
  'suspense a c': {any: 'Suspense / Party Ledger'},
  'party ledger': {any: 'Suspense / Party Ledger'},
  suspense: {any: 'Suspense / Party Ledger'},
  'cash in hand': {debit: 'Cash & ATM', credit: 'Cash Deposits'},
  'bank accounts': {any: 'Transfers'},
  'bank od a c': {any: 'Loans & EMIs'},
  'interest income': {credit: 'Interest Income', debit: 'Fees & Charges'},
  'interest credited': {credit: 'Interest Income'},
  'food and dining': {any: 'Food & Dining'},
  'tax and government': {any: 'Taxes & Government'},
};

function isDirectionCompatible(kind: string | null | undefined, direction?: 'debit' | 'credit'): boolean {
  if (!direction || !kind) return true;
  return DIRECTION_COMPATIBLE_KINDS[direction].has(kind);
}

export function resolveCategoryName(
  input: string | null | undefined,
  direction?: 'debit' | 'credit',
  workspaceCategories?: WorkspaceCategory[],
): string | null {
  const raw = String(input ?? '').trim();
  if (!raw) return null;

  const normalized = normalizeCategoryKey(raw);
  const catalogue = workspaceCategories?.length
    ? workspaceCategories.map((c) => ({name: c.name, kind: c.kind || 'transfer'}))
    : FULL_CANONICAL_CATEGORIES;

  // 1. Exact workspace/canonical match first (prefer workspace category when name matches)
  const exact = catalogue.find(
    (item) => normalizeCategoryKey(item.name) === normalized && isDirectionCompatible(item.kind, direction),
  );
  if (exact) return exact.name;

  // 2. Semantic slug / alias resolution via semantic-enrichment
  const slugCandidate = categoryNameFromSlug(categorySlug(raw), FULL_CANONICAL_CATEGORIES);
  if (slugCandidate) {
    const entry = FULL_CANONICAL_CATEGORIES.find((c) => c.name === slugCandidate);
    if (entry && isDirectionCompatible(entry.kind, direction)) {
      const inWorkspace = catalogue.find((c) => normalizeCategoryKey(c.name) === normalizeCategoryKey(entry.name));
      return inWorkspace ? inWorkspace.name : entry.name;
    }
  }

  // 3. Comprehensive Indian & CA Tally alias mapping
  const aliasEntry = FRIENDLY_AND_TALLY_ALIASES[normalized];
  if (aliasEntry) {
    const picked = (direction && aliasEntry[direction]) || aliasEntry.any;
    if (picked) {
      const matched = catalogue.find(
        (item) => normalizeCategoryKey(item.name) === normalizeCategoryKey(picked) && isDirectionCompatible(item.kind, direction),
      );
      if (matched) return matched.name;
      // Fallback if target canonical wasn't seeded yet (e.g., Personal Transfer -> Transfers)
      if (picked === 'Personal Transfer' || picked === 'Suspense / Party Ledger') {
        const transferFallback = catalogue.find((item) => item.name === 'Transfers');
        if (transferFallback) return transferFallback.name;
      }
      if (picked === 'Business Purchases' || picked === 'Office & Packaging Supplies') {
        const otherFallback = catalogue.find((item) => item.name === 'Shopping') || catalogue.find((item) => item.name === 'Other');
        if (otherFallback) return otherFallback.name;
      }
    }
  }

  return null;
}

export function resolveCategoryId(
  input: string | null | undefined,
  direction: 'debit' | 'credit',
  workspaceCategories: WorkspaceCategory[],
): WorkspaceCategory | null {
  if (!workspaceCategories?.length) return null;
  const resolvedName = resolveCategoryName(input, direction, workspaceCategories);
  if (resolvedName) {
    const key = normalizeCategoryKey(resolvedName);
    const workspaceOwned = workspaceCategories.find(
      (c) => c.workspace_id && normalizeCategoryKey(c.name) === key && isDirectionCompatible(c.kind, direction),
    );
    if (workspaceOwned) return workspaceOwned;
    const systemOwned = workspaceCategories.find(
      (c) => normalizeCategoryKey(c.name) === key && isDirectionCompatible(c.kind, direction),
    );
    if (systemOwned) return systemOwned;
  }

  // Fallback check if resolvedName mapped to a canonical category that wasn't seeded
  const rawNormalized = normalizeCategoryKey(String(input ?? ''));
  if (!rawNormalized) return null;
  return (
    workspaceCategories.find(
      (c) => normalizeCategoryKey(c.name) === rawNormalized && isDirectionCompatible(c.kind, direction),
    ) ?? null
  );
}

export async function ensureDefaultCategories(
  db: any,
  workspaceId?: string | null,
): Promise<WorkspaceCategory[]> {
  const {data: existing, error} = await db
    .from('categories')
    .select('id,name,kind,workspace_id')
    .is('workspace_id', null);

  if (!error && Array.isArray(existing)) {
    const existingKeys = new Set(existing.map((c: any) => normalizeCategoryKey(c.name)));
    const missing = FULL_CANONICAL_CATEGORIES.filter(
      (c) => !existingKeys.has(normalizeCategoryKey(c.name)),
    );
    if (missing.length > 0) {
      await db
        .from('categories')
        .insert(missing.map((c) => ({workspace_id: null, name: c.name, kind: c.kind})))
        .then(() => undefined, () => undefined);
    }
  }

  let query = db.from('categories').select('id,name,kind,workspace_id').order('name');
  if (workspaceId) {
    query = query.or(`workspace_id.is.null,workspace_id.eq.${workspaceId}`);
  } else {
    query = query.is('workspace_id', null);
  }
  const {data: loaded, error: loadError} = await query;
  if (loadError) {
    throw new Error(`categories_load_failed:${loadError.message || 'unknown'}`);
  }
  return (loaded ?? []) as WorkspaceCategory[];
}
