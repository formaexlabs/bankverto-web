import type {SupabaseClient} from '@supabase/supabase-js';

/** CA plan codes in the canonical billing catalog (public.billing_plans). */
export const CA_PLAN_CODES = ['ca_free', 'ca_solo', 'ca_practice', 'ca_firm'] as const;
export type CAPlanCode = typeof CA_PLAN_CODES[number];

/** Entitlement keys are stored in billing_plans.features and resolved by has_plan_feature. */
export const CA_BULK_UPLOAD_FEATURE = 'ca_bulk_upload';
export const HIGHER_PROCESSING_PRIORITY_FEATURE = 'higher_processing_priority';

export type CAPlanCatalogEntry = {
  code: CAPlanCode;
  name: string;
  features: string[];
  bulkUpload: boolean;
};

/** Annual plan codes share their base plan's identity (ca_solo_annual -> ca_solo). */
export function baseCAPlanCode(code: unknown): CAPlanCode | null {
  if (typeof code !== 'string') return null;
  const base = code.replace(/_annual$/, '');
  return (CA_PLAN_CODES as readonly string[]).includes(base) ? base as CAPlanCode : null;
}

export function isCAPlanCode(code: unknown): boolean {
  return typeof code === 'string' && code.startsWith('ca_');
}

/** Plan names and feature lists come from the catalog rows; nothing is hard-coded here. */
export function parseCAPlanCatalog(rows: unknown): CAPlanCatalogEntry[] {
  if (!Array.isArray(rows)) return [];
  const seen = new Map<CAPlanCode, CAPlanCatalogEntry>();
  for (const row of rows) {
    if (!row || typeof row !== 'object') continue;
    const r = row as Record<string, unknown>;
    const code = baseCAPlanCode(r.code);
    if (!code || String(r.code).endsWith('_annual') || typeof r.name !== 'string' || !r.name.trim()) continue;
    const features = Array.isArray(r.features) ? r.features.filter((f): f is string => typeof f === 'string') : [];
    seen.set(code, {code, name: r.name.trim(), features, bulkUpload: caPlanIncludesBulkUpload(code, features)});
  }
  return CA_PLAN_CODES.flatMap(code => seen.get(code) ?? []);
}

/** Mirrors the SQL inheritance chain for display only; enforcement always calls has_plan_feature. */
export function caPlanIncludesBulkUpload(code: CAPlanCode, features: string[]): boolean {
  if (code === 'ca_free') return false;
  return features.includes(CA_BULK_UPLOAD_FEATURE) || features.some(f => ['all_solo', 'all_practice', 'all_firm'].includes(f));
}

export async function loadCAPlanCatalog(supabase: SupabaseClient): Promise<CAPlanCatalogEntry[]> {
  const {data, error} = await supabase.from('billing_plans').select('code,name,features').in('code', [...CA_PLAN_CODES]).eq('active', true);
  return error ? [] : parseCAPlanCatalog(data);
}

/** Server-side entitlement check. Any failure is "not entitled". */
export async function hasCABulkUpload(supabase: SupabaseClient, userId: string, workspaceId: string): Promise<boolean> {
  if (!userId || !workspaceId) return false;
  try {
    const {data, error} = await supabase.rpc('has_plan_feature', {p_user_id: userId, p_workspace_id: workspaceId, p_feature_key: CA_BULK_UPLOAD_FEATURE});
    return !error && data === true;
  } catch {
    return false;
  }
}

export type CAUpgradeTier = {
  code: CAPlanCode;
  annualCode: string;
  name: string;
  monthly: string | null;
  yearly: string | null;
  hasMonthlyRzpPlan?: boolean;
  hasAnnualRzpPlan?: boolean;
  features: string[];
  featured: boolean;
};

const inr = (paise: unknown) => typeof paise === 'number' && Number.isSafeInteger(paise) && paise > 0 ? `₹${(paise / 100).toLocaleString('en-IN')}` : null;
const count = (value: unknown) => typeof value === 'number' && Number.isSafeInteger(value) && value > 0 ? value.toLocaleString('en-IN') : null;
const FEATURE_LABELS: Record<string, string> = {
  [CA_BULK_UPLOAD_FEATURE]: 'Bulk upload (many statements at once)',
  priority_processing: 'Priority extraction queue',
  [HIGHER_PROCESSING_PRIORITY_FEATURE]: 'Highest-priority extraction queue',
};

const INHERITANCE: Record<string, string> = {all_solo: 'ca_solo', all_practice: 'ca_practice', all_firm: 'ca_firm'};
/** Display-only expansion of the all_* inheritance markers; has_plan_feature stays the source of truth for enforcement. */
function expandCAFeatures(code: string, byCode: Map<string, Record<string, unknown>>, seen = new Set<string>()): Set<string> {
  const out = new Set<string>();
  const row = byCode.get(code);
  if (!row || seen.has(code)) return out;
  seen.add(code);
  const keys = Array.isArray(row.features) ? row.features.filter((f): f is string => typeof f === 'string') : [];
  for (const key of keys) {
    out.add(key);
    const parent = INHERITANCE[key];
    if (parent) for (const inherited of expandCAFeatures(parent, byCode, seen)) out.add(inherited);
  }
  // A paid CA plan always carries the bulk-upload entitlement (the SQL migration stores it on the base plan).
  if (code !== 'ca_free' && keys.some(k => INHERITANCE[k])) out.add(CA_BULK_UPLOAD_FEATURE);
  return out;
}

/** Paid CA tiers for the upgrade screen: names, prices, limits and feature lists all come from billing_plans. */
export function buildCAUpgradeTiers(rows: unknown): CAUpgradeTier[] {
  if (!Array.isArray(rows)) return [];
  const byCode = new Map<string, Record<string, unknown>>();
  for (const row of rows) if (row && typeof row === 'object' && typeof (row as {code?: unknown}).code === 'string') byCode.set((row as {code: string}).code, row as Record<string, unknown>);
  const paid = CA_PLAN_CODES.filter(code => code !== 'ca_free');
  return paid.flatMap((code, index) => {
    const monthly = byCode.get(code);
    if (!monthly || typeof monthly.name !== 'string' || !monthly.name.trim()) return [];
    const annual = byCode.get(`${code}_annual`);
    const features: string[] = [];
    const clients = count(monthly.client_limit), pages = count(monthly.page_limit), uploads = count(monthly.upload_limit);
    if (clients) features.push(`Up to ${clients} active clients`);
    if (pages) features.push(`${pages} pages / month`);
    if (uploads) features.push(`${uploads} uploads / month`);
    const effective = expandCAFeatures(code, byCode);
    for (const key of [CA_BULK_UPLOAD_FEATURE, 'priority_processing', HIGHER_PROCESSING_PRIORITY_FEATURE]) {
      if (!effective.has(key)) continue;
      if (key === 'priority_processing' && effective.has(HIGHER_PROCESSING_PRIORITY_FEATURE)) continue;
      features.push(FEATURE_LABELS[key]);
    }
    return [{
      code,
      annualCode: `${code}_annual`,
      name: monthly.name.trim(),
      monthly: inr(monthly.amount_inr_paise),
      yearly: annual ? inr(annual.amount_inr_paise) : null,
      hasMonthlyRzpPlan: Boolean(typeof monthly.razorpay_plan_id === 'string' && monthly.razorpay_plan_id.trim()),
      hasAnnualRzpPlan: Boolean(annual && typeof annual.razorpay_plan_id === 'string' && annual.razorpay_plan_id.trim()),
      features,
      featured: index === 1,
    }];
  });
}

export async function loadCAUpgradeTiers(supabase: SupabaseClient): Promise<CAUpgradeTier[]> {
  const codes = CA_PLAN_CODES.filter(code => code !== 'ca_free').flatMap(code => [code, `${code}_annual`]);
  const {data, error} = await supabase.from('billing_plans').select('code,name,amount_inr_paise,page_limit,upload_limit,client_limit,features,razorpay_plan_id').in('code', codes).eq('active', true);
  return error ? [] : buildCAUpgradeTiers(data);
}
