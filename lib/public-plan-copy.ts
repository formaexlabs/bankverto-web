/** Public, independently validated Free-plan fields from the live catalog.
 * Never invent a quota if the catalog is temporarily unavailable.
 */
export type PublicFreePlan = {
  upload_limit: number;
  page_limit: number;
};

export function freePlanFromCatalog(
  rows: unknown,
  code: 'personal_free' | 'ca_free',
): PublicFreePlan | null {
  if (!Array.isArray(rows)) return null;
  const row: unknown = rows.find(item =>
    item && typeof item === 'object'
    && !Array.isArray(item)
    && (item as Record<string, unknown>).code === code,
  );
  if (!row || typeof row !== 'object' || Array.isArray(row)) return null;
  const values = row as Record<string, unknown>;
  const uploads = values.upload_limit;
  const pages = values.page_limit;
  if (typeof uploads !== 'number' || !Number.isSafeInteger(uploads) || uploads < 0
    || typeof pages !== 'number' || !Number.isSafeInteger(pages) || pages < 0) {
    return null;
  }
  return {upload_limit: uploads, page_limit: pages};
}

export function freePlanAllowance(plan: PublicFreePlan | null): string | null {
  if (!plan) return null;
  return `${plan.upload_limit.toLocaleString('en-IN')} uploads · ${plan.page_limit.toLocaleString('en-IN')} pages/month`;
}

export const CA_PLAN_FEATURE_COPY: Record<'ca_solo' | 'ca_practice' | 'ca_firm', string[]> = {
  ca_solo: [
    'Multi-bank / OD account registry per client',
    'Tally Chart of Accounts import (.xml / .xlsx) & group validation',
    'Standard TallyPrime XML & Excel export (Payment / Receipt / Contra)',
    'Client narration rules & live rule preview',
  ],
  ca_practice: [
    'Multi-line split vouchers (Bank Charges + GST, TDS, Loan EMIs)',
    'Cross-bank Contra self-transfer auto-pairing',
    'Client Suspense Excel query export & reply re-import',
  ],
  ca_firm: [
    'Invoice matching & Tally <BILLALLOCATIONS.LIST> export',
    'Maker / Reviewer role gating (Staff vs. Partner approval)',
    'Scheduled exports & full export audit history',
  ],
};
